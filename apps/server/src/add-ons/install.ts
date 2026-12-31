// SPDX-License-Identifier: MIT
/**
 * Installing, upgrading and attaching an add-on — ONE body, two doors.
 *
 * `POST /add-ons` (Studio → Add-ons) and `POST /apps/install` (an app that
 * needs an add-on) both install add-ons. Two copies of the install would be two
 * places for the checks to drift apart — the staged tree re-verified, the full
 * validator, the declared hosts, the plan, the tables before the meta row — so
 * both routes call these functions, and so do upgrade and the attach route.
 *
 * ─── What an attach is checked against ─────────────────────────────────────
 *
 * Mounting an add-on on a host runs its code against that host's data, so an
 * attach — at install, by the attach route, or by an app install — asks:
 *
 *  - does the add-on SAY it attaches there (`attaches[].app`, or `*`);
 *  - does the host's version fall inside the add-on's `attaches[].range` —
 *    only for an add-on whose own floor is above 0.3.0 (see
 *    {@link RANGES_ENFORCED_ABOVE});
 *  - can every `records:<table>` scope it asks for reach a table the host
 *    declares (the validator's SCOPE_OUT_OF_RANGE, given the host's tables);
 *  - are its tables in the host's database — attaching creates nothing.
 *
 * ─── The tables go where the app is ────────────────────────────────────────
 *
 * With an app, the add-on's tables are created in the APP's connection, named
 * explicitly: the app's row may not exist yet for the target to infer it from,
 * and "the only connection" is the wrong answer on an instance with two.
 */
import { NO_PACKAGE_REVIEWS, type PackageReviews } from './package-review.js';
import { pagesAreGated } from './page-gate.js';
import { ledgersOf } from '../ledgers/rules.js';
import {
  compareSemver,
  installsLikeAnApp,
  isAddOnManifest,
  planInstall,
  postedCopyMisfits,
  prefixFor,
  satisfiesSemverRange,
  validateManifest,
  type AddOnManifest,
  type InstallPlan,
  type Manifest,
} from '@adminium/manifest';
import { SERVER_SCOPE, appTablesRepo, auditRepo, inIdOrder, manifestsRepo, readJson, settingsRepo, type AttachTarget, type InstalledManifest, type MetaDb } from '@adminium/meta';

import { addOnGrantsWider, widerWords, type AddOnGrantWider } from './grants-wider.js';
import { personalStatusPages } from '../status/personal.js';
import { refusePublicWider, type PublicWidening } from './public-wider.js';
import { refuseTablesClosed, tablesClosedBy, type TableClosed } from './tables-closed.js';
import { refuseUnbuiltManifest } from '../crud/unbuilt-rules.js';
import { refuseMissingPointPlaces } from '../points/places.js';
import { packageReader } from '../translations/packages.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { addOnIsServerWide, MAX_INSTALLS_PER_KEY, resolveInstall, slugForInstall } from '../installs/resolve.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import type { InstallPlanDto } from '../routes/add-ons/schema.js';
import { DECIDER_CONTRACTS, deciderGate } from './decide.js';
import type { HostSettled, InstallActor, InstallCore, InstallHost } from './install-core.js';
import { needsOf } from './needs.js';
import type { AddOnSchemaTarget } from './schema-target.js';
import type { AddOnStore } from './store.js';
import { APP_VERSION } from '../version.js';
import { fitProblem } from '@adminium/skin-kit';

/** The host a stock deployment's own pages hang off — the dashboard's rail. */
export const DASHBOARD_HOST = 'dashboard';

/**
 * Attach ranges are ENFORCED only for an add-on whose own floor is above this.
 *
 * Every add-on published before this server declared `range: "^1.0.0"` against
 * apps that are all at 0.x — ranges were parsed and never checked, so nothing
 * noticed. Enforcing them now would refuse every published add-on on the very
 * apps it was written for. An add-on built for this server (its floor says so)
 * wrote its ranges knowing they are checked; older ones stay advisory.
 */
export const RANGES_ENFORCED_ABOVE = '0.3.0';

export interface AddOnInstallerDeps {
  meta: MetaDb;
  store: AddOnStore;
  credentialCrypto: { encrypt(v: string): string; decrypt(v: string): string };
  schemaTarget?: AddOnSchemaTarget | undefined;
  rebuildRuntime?: (() => Promise<void>) | undefined;
  /** The operator's check of uploaded packages; absent, nothing is held. */
  packageReviews?: PackageReviews | undefined;
  /**
   * Tests only: the words this server refuses a manifest for. Production
   * reads the server's own list (`crud/unbuilt-rules.ts`).
   */
  unbuiltWords?: Readonly<Record<string, string>> | undefined;
  /**
   * Installing "like an app" (an add-on that keeps tables of its own, with
   * pages, roles and rules): the app install service, bound late. Absent or
   * null, an add-on that needs it is refused, by name.
   */
  core?: (() => InstallCore | null) | undefined;
  /** A reviews add-on's totals, worked out again from its published reviews once it is installed or updated (`reviews/recount.ts`). */
  recountReviews?: ((connectionId: string, addOnKey: string) => Promise<void>) | undefined;
  /** Told when an install answers whether maps are shown, so the answer counts at once. */
  mapsAnswered?: (() => void) | undefined;
  /**
   * A landing pages add-on's stored pages, moved to the format the version
   * writes (`landing/move-pages.ts`): the `data` stage of an update and of an
   * install over kept tables. Absent, nothing moves.
   */
  movePages?: ((install: { id: string; key: string; connectionId: string; manifest: AddOnManifest }, actor: { id: string | null; label: string; kind?: 'user' | 'system' | undefined }) => Promise<unknown>) | undefined;
}

/** Who did it, for the audit rows. */
export interface Actor {
  id: string | null;
  label: string;
  /** `system` when no person stands behind it. A user when absent. */
  kind?: 'user' | 'system' | undefined;
  /** Whether they may open the row-ceiling door a schema edit can need. No when absent. */
  superAdmin?: (() => Promise<boolean>) | undefined;
  /** Whether they hold a permission; yes when absent (a caller with no permission layer). */
  can?: ((permission: string) => Promise<boolean>) | undefined;
}

/** A host as the attach checks see it; `version` and `tables` are null for the dashboard. */
export interface HostApp {
  key: string;
  version: string | null;
  /** The table refs its manifest declares, or null when it is not an app. */
  tables: readonly string[] | null;
  connectionId: string | null;
  /** The skin contract its customer side speaks; null when it takes none, absent when unknown. */
  skinContract?: string | null;
  /** Its name as its manifest says it, for refusals an owner reads; absent when unknown. */
  name?: string | null;
  /** Its manifest, for what it says of the add-on's rows (`postedCopyMisfits`); absent when unknown. */
  document?: Manifest | null;
}

/** Why an add-on may not be mounted on a host. */
export interface HostProblem {
  code: 'ATTACH_NOT_DECLARED' | 'ADD_ON_RANGE' | 'SKIN_CONTRACT' | 'PEOPLE_NOT_REACHED';
  table: string;
  message: string;
}

/**
 * What an app hands of its people to these add-ons while they do not say which of their rows then hold them
 * (`holdsPeople`): erasing somebody would pass those rows by, so the two are not put together.
 */
export function peopleNotReached(app: Manifest | null, addOns: readonly AddOnManifest[]): { addOn: string; message: string }[] {
  if (app === null || app.kind !== 'app') return [];
  return postedCopyMisfits(app, (key) => {
    const addOn = addOns.find((one) => one.key === key);
    return addOn === undefined ? null : { name: addOn.name, ledgers: ledgersOf(addOn) };
  }).map((one) => ({ addOn: addOns.find((addOn) => addOn.key === one.addOn)?.name ?? one.addOn, message: one.message }));
}

/**
 * The refusal to switch an add-on back on at an app that by now hands it
 * people it does not reach, or null. While it was off nothing was handed
 * over, so the app could be updated beside it; on again, it would keep
 * somebody after they are removed.
 */
export function switchOnRefusal(installed: InstalledManifest, host: InstalledManifest | null): AppError | null {
  const read = validateManifest(installed.document);
  if (host === null || !read.ok || !isAddOnManifest(read.manifest)) return null;
  const unreached = peopleNotReached(host.document as Manifest | null, [read.manifest])[0];
  if (unreached === undefined) return null;
  return new AppError(409, 'PEOPLE_NOT_REACHED', `${unreached.message}. Update ${unreached.addOn} first, then switch it on.`, { addOn: installed.row.manifestKey, app: host.row.manifestKey, version: installed.row.version });
}

/** An add-on plan, with the attach checks folded in. */
export interface AddOnPlanned {
  plan: InstallPlan;
  dto: InstallPlanDto;
  /** For an add-on that installs like an app: what the plan was made against, and its identity. */
  connectionId?: string | undefined;
  checksum?: string | undefined;
}

/**
 * The FULL validator over a stored or staged add-on document.
 *
 * `validateManifest` adds the policy layer a schema parse does not: the
 * publisher gate and `FRONTEND_SECRET_LEAK` (a `publicSettings` entry naming a
 * secret). Given hosts, it also bounds the add-on's scopes by their tables.
 */
export function parseAddOnDocument(
  document: unknown,
  key: string,
  hosts: readonly HostApp[] = [],
  /**
   * The words a manifest is refused for; the server's own list when absent.
   * `installed`: the document is one this server already installed, so the
   * question was asked then and is not asked again.
   */
  unbuiltWords?: Readonly<Record<string, string>> | 'installed',
): { manifest: AddOnManifest; warnings: string[] } {
  // A word this server reads and does not run yet: refused whole, never installed in part.
  if (unbuiltWords !== 'installed') refuseUnbuiltManifest(document, `"${key}"`, APP_VERSION, unbuiltWords);
  const hostTables = tablesOfHosts(hosts);
  const result = validateManifest(document, {
    // Every host this check knows: the ones being attached, and the dashboard.
    knownAppKeys: [DASHBOARD_HOST, ...hosts.map((host) => host.key)],
    incoming: unbuiltWords !== 'installed',
    ...(hostTables === undefined ? {} : { hostTables }),
  });
  if (!result.ok) {
    /*
     * AN UNKNOWN TARGET IS ADVICE HERE, NOT A REFUSAL. Every published add-on
     * names app keys an instance usually does not have (`printing`, `maker`,
     * `hr`); an attach to a host it does name is already checked by
     * `declares`. Every other issue refuses.
     */
    const refusing = result.issues.filter((issue) => issue.code !== 'ATTACH_TARGET_UNKNOWN');
    if (refusing.length > 0) {
      throw new ValidationFailedError(`The manifest for "${key}" is not a valid add-on manifest here.`, {
        issues: refusing,
      });
    }
    const parsed = validateManifest(document);
    if (!parsed.ok || !isAddOnManifest(parsed.manifest)) {
      throw new ValidationFailedError(`The manifest for "${key}" is not a valid add-on manifest.`, {
        issues: parsed.ok ? [] : parsed.issues,
      });
    }
    return {
      manifest: parsed.manifest,
      warnings: result.issues.map((issue) => `${issue.path}: ${issue.message}`),
    };
  }
  if (!isAddOnManifest(result.manifest)) {
    throw new ValidationFailedError(`"${key}" is an app manifest, not an add-on.`);
  }
  return { manifest: result.manifest, warnings: [] };
}

/** The table refs every app host declares, or undefined when no host is an app. */
function tablesOfHosts(hosts: readonly HostApp[]): string[] | undefined {
  const apps = hosts.filter((host) => host.tables !== null);
  if (apps.length === 0) return undefined;
  return [...new Set(apps.flatMap((host) => host.tables ?? []))];
}

/** Whether the add-on says it attaches to `host`. */
export function declaresHost(manifest: AddOnManifest, host: string): boolean {
  return manifest.addOn.attaches.some((target) => target.app === '*' || target.app === host);
}

/**
 * Why `manifest` may not attach to an app at `version`, or null.
 *
 * The entries naming the app itself decide; only when none does, a `*` entry's
 * range does. A range that does not parse is out of range, never "any".
 */
export function attachRangeRefusal(manifest: AddOnManifest, host: { key: string; version: string | null }): string | null {
  if (host.version === null) return null;
  if (compareSemver(manifest.compatibility.minAdminiumVersion, RANGES_ENFORCED_ABOVE) <= 0) return null;
  const named = manifest.addOn.attaches.filter((target) => target.app === host.key);
  const entries = named.length > 0 ? named : manifest.addOn.attaches.filter((target) => target.app === '*');
  const ranges = entries.flatMap((target) => (target.range === undefined ? [] : [target.range]));
  if (ranges.length === 0 || ranges.some((range) => satisfiesSemverRange(host.version!, range))) return null;
  return (
    `${manifest.name} ${manifest.version} works with ${host.key} ${ranges.join(' or ')}, ` +
    `and ${host.key} is ${host.version}.`
  );
}

/**
 * The hosts an add-on attaches to, as the checks need them: an installed app
 * from its row, an app not installed yet from `given`, the dashboard as is.
 */
export async function hostsFor(
  deps: Pick<AddOnInstallerDeps, 'meta' | 'credentialCrypto'>,
  keys: readonly string[],
  given: readonly HostApp[] = [],
  /** The database the add-on is for: each host is its install there. Absent, a key installed once is that install. */
  connectionId?: string | null,
): Promise<HostApp[]> {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const out: HostApp[] = [];
  for (const key of keys) {
    const known = given.find((host) => host.key === key);
    if (known !== undefined) {
      out.push(known);
      continue;
    }
    const all = (await manifests.listByKey(key)).filter((one) => one.row.kind === 'app');
    const row = connectionId === undefined || connectionId === null ? (all.length === 1 ? all[0]! : null) : (all.find((one) => one.row.scopeKey === connectionId) ?? null);
    if (row === null) {
      out.push({ key, version: null, tables: null, connectionId: null });
      continue;
    }
    out.push(hostOfApp(row));
  }
  return out;
}

/** An installed app row as a host. */
export function hostOfApp(row: InstalledManifest): HostApp {
  const document = row.document as Manifest | null;
  const frontends = (document as { frontends?: readonly { side: string; skin?: { contract?: unknown } }[] } | null)?.frontends ?? [];
  const customer = frontends.find((frontend) => frontend.side === 'customer');
  return {
    key: row.row.manifestKey,
    version: row.row.version,
    tables: (document?.requiredSchema?.tables ?? []).map((table) => table.ref),
    connectionId: row.row.connectionId,
    skinContract: typeof customer?.skin?.contract === 'string' ? customer.skin.contract : null,
    name: nameOfManifest(document),
    document,
  };
}

/** A manifest's name as an owner reads it: the text, or its US English (else first) wording. */
function nameOfManifest(document: unknown): string | null {
  const name = (document as { name?: unknown } | null)?.name;
  if (typeof name === 'string') return name.trim() === '' ? null : name.trim();
  if (name === null || typeof name !== 'object') return null;
  const words = name as Record<string, unknown>;
  const one = typeof words['en-US'] === 'string' ? words['en-US'] : Object.values(words).find((v): v is string => typeof v === 'string');
  return typeof one === 'string' && one.trim() !== '' ? one.trim() : null;
}

/** Why a skin can't go on an app whose served build speaks no skin contract: the app and its version, and what to do. */
export function takesNoSkin(host: Pick<HostApp, 'key' | 'version' | 'name'>): string {
  const app = [host.name ?? host.key, host.version ?? ''].filter((part) => part !== '').join(' ');
  return `${app} takes no skin: update the app first.`;
}

/** The hosts to attach at install: the ones asked for, and the dashboard when the add-on has pages. */
export function hostsToAttach(manifest: AddOnManifest, attachTo: readonly string[]): string[] {
  const hosts = [...new Set(attachTo)];
  /*
   * AN ADD-ON WITH PAGES IS MOUNTED ON THE DASHBOARD TOO. Its pages reach the
   * rail only through a `dashboard` attachment; installed without one, the
   * page was declared, listed nowhere and unreachable — the Studio install
   * attached to nothing at all.
   */
  if ((manifest.addOn.pages ?? []).length > 0 && !hosts.includes(DASHBOARD_HOST) && declaresHost(manifest, DASHBOARD_HOST)) {
    hosts.push(DASHBOARD_HOST);
  }
  return hosts;
}

/** The plan as the consent dialog reads it, the attach checks among its problems. */
function toDto(manifest: AddOnManifest, plan: InstallPlan, extra: readonly HostProblem[], warnings: readonly string[], asksMaps: boolean): InstallPlanDto {
  const personal = personalStatusPages(manifest);
  return {
    addOnKey: plan.addOnKey,
    version: plan.version,
    installable: plan.installable,
    touchesData: plan.touchesData,
    create: plan.create.map((t) => ({
      ref: t.ref,
      columns: t.columns.map((c) => ({ ref: c.ref, type: c.type })),
    })),
    reuse: plan.reuse.map((t) => ({ ref: t.ref, missingColumns: t.missingColumns })),
    references: plan.references,
    problems: [
      ...plan.problems.map((p) => ({
        code: p.code as string,
        message: p.message,
        table: p.table,
        ...(p.column === undefined ? {} : { column: p.column }),
      })),
      ...extra.map((p) => ({ code: p.code as string, message: p.message, table: p.table })),
    ],
    requiresSchemaChange: plan.create.length > 0 || plan.reuse.some((t) => t.missingColumns.length > 0),
    ...(plan.names === undefined ? {} : { names: plan.names }),
    ...(warnings.length === 0 ? {} : { warnings: [...warnings] }),
    // The status pages that show personal data to whoever holds a link: said before anyone agrees.
    ...(personal.length === 0 ? {} : { personalStatusPages: personal }),
    ...(asksMaps ? { maps: true as const } : {}),
  };
}

/**
 * What stands in the way of mounting `manifest` on these hosts: a host it does
 * not say it works with, or one outside its (enforced) attach range. Pure.
 */
export function hostProblems(manifest: AddOnManifest, hosts: readonly HostApp[]): HostProblem[] {
  const problems: HostProblem[] = [];
  for (const host of hosts) {
    if (!declaresHost(manifest, host.key)) {
      problems.push({
        code: 'ATTACH_NOT_DECLARED',
        table: host.key,
        message: `${manifest.name} does not say it works with "${host.key}".`,
      });
      continue;
    }
    const outOfRange = attachRangeRefusal(manifest, host);
    if (outOfRange !== null) problems.push({ code: 'ADD_ON_RANGE', table: host.key, message: outOfRange });
    // A skin fits the contract the app's customer side speaks: same major, minor no higher.
    const skin = (manifest.addOn as { skin?: { of: { contract: string } } }).skin;
    if (skin !== undefined && host.skinContract !== undefined) {
      const misfit = host.skinContract === null ? takesNoSkin(host) : fitProblem(`${manifest.name}`, host.skinContract, skin.of.contract);
      if (misfit !== null) problems.push({ code: 'SKIN_CONTRACT', table: host.key, message: misfit });
    }
    for (const { message } of peopleNotReached(host.document ?? null, [manifest])) problems.push({ code: 'PEOPLE_NOT_REACHED', table: host.key, message });
  }
  return problems;
}

/** Whether installing this package asks if maps are shown: it shows maps, and nobody has answered for this server yet. */
export async function mapsUnanswered(meta: MetaDb, manifest: Manifest): Promise<boolean> {
  return (manifest.kind === 'app' || manifest.kind === 'add-on') && manifest.maps === true && (await settingsRepo(meta).get('maps.enabled')) === null;
}

/**
 * What installing `manifest` on these hosts would do, with the attach checks
 * as plan problems — so the consent dialog and an app's install check both
 * show a refusal before anyone agrees to anything.
 */
export async function planAddOn(
  deps: Pick<AddOnInstallerDeps, 'meta' | 'schemaTarget' | 'core'>,
  manifest: AddOnManifest,
  input: { attachTo: readonly string[]; hosts?: readonly HostApp[]; connectionId?: string | undefined; warnings?: readonly string[]; updating?: string | undefined },
): Promise<AddOnPlanned> {
  // Asked at an install, never at an update, as an app's maps are.
  const asksMaps = input.updating === undefined && (await mapsUnanswered(deps.meta, manifest));
  // An add-on that installs like an app is planned the way an app is: on one connection, under its own prefix.
  if (installsLikeAnApp(manifest)) {
    const core = deps.core?.() ?? null;
    if (core === null || input.connectionId === undefined) {
      throw new ValidationFailedError(
        core === null
          ? `"${manifest.key}" keeps tables of its own, which this instance cannot install: nothing that installs an app is wired into the add-on installer here.`
          : `"${manifest.key}" keeps tables of its own: say which database it is installed in.`,
        { code: core === null ? 'ADD_ON_DDL_REQUIRED' : 'ADD_ON_SCHEMA_CONNECTION' },
      );
    }
    const planned = await core.planFor(manifest, input.connectionId, input.updating);
    const extra = hostProblems(manifest, input.hosts ?? []);
    const plan: InstallPlan = { ...planned.plan, installable: planned.plan.installable && extra.length === 0 };
    return { plan, dto: toDto(manifest, plan, extra, input.warnings ?? [], asksMaps), connectionId: input.connectionId, checksum: planned.dto.checksum };
  }
  // An add-on that declares no tables reads no database, and so is never asked which.
  const declares = (manifest.requiredSchema?.tables ?? []).length > 0;
  const tables = declares ? ((await deps.schemaTarget?.read(input.attachTo, input.connectionId)) ?? []) : [];
  const pure = planInstall(manifest, { tables });
  const extra = hostProblems(manifest, input.hosts ?? []);
  const plan: InstallPlan = { ...pure, installable: pure.installable && extra.length === 0 };
  return { plan, dto: toDto(manifest, plan, extra, input.warnings ?? [], asksMaps) };
}

/** Reads and re-verifies a staged package, then parses its manifest. */
export async function addOnManifestFromStore(
  deps: Pick<AddOnInstallerDeps, 'store' | 'unbuiltWords'> & Partial<Pick<AddOnInstallerDeps, 'meta' | 'credentialCrypto'>>,
  key: string,
  version: string,
  hosts: readonly HostApp[] = [],
): Promise<{ manifest: AddOnManifest; warnings: string[]; document: unknown }> {
  try {
    // The TOCTOU close: the tree is checked against the per-file pin recorded
    // at unpack before anything reads it.
    await deps.store.verifyTree(key, version);
  } catch (error) {
    const reason = (error as { reason?: string }).reason ?? 'UNKNOWN';
    if (reason === 'TREE_MISSING') {
      throw new NotFoundError(
        `No verified package for "${key}@${version}" is staged on this instance. ` +
          'Download it from the catalog, or upload its tarball, before installing.',
      );
    }
    throw new ValidationFailedError(
      `The staged package for "${key}@${version}" no longer matches the bytes that were ` +
        'verified when it was downloaded, so it will not be installed.',
      { reason },
    );
  }
  const bytes = await deps.store.readFile(key, version, 'manifest.json');
  let document: unknown;
  try {
    document = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new ValidationFailedError(`The manifest in "${key}@${version}" is not readable JSON.`);
  }
  const parsed = parseAddOnDocument(document, key, hosts, deps.unbuiltWords);
  await refuseMissingPointPlaces(`"${key}@${version}"`, parsed.manifest.points, packageReader((k, v, path) => deps.store.readFile(k, v, path), key, version));
  // Pages behind a permission each (an add-on from before the floor has none to share).
  if (deps.meta !== undefined && deps.credentialCrypto !== undefined && pagesAreGated(parsed.manifest)) {
    const clash = pageRefClash(
      parsed.manifest,
      (await manifestsRepo(deps.meta, deps.credentialCrypto).list('add-on')).map((other) => ({ key: other.row.manifestKey, document: other.document })),
    );
    if (clash !== null) throw new ValidationFailedError(clash, { code: 'ADD_ON_PAGE_REF_TAKEN' });
  }
  return { ...parsed, document };
}

/** Every page ref a stored add-on document declares: its generated pages and its code pages. */
function pageRefsOf(document: unknown): string[] {
  const doc = (document ?? {}) as { pages?: unknown; addOn?: { pages?: unknown } };
  const refs = (list: unknown): string[] => (Array.isArray(list) ? list.flatMap((page) => (typeof (page as { ref?: unknown } | null)?.ref === 'string' ? [(page as { ref: string }).ref] : [])) : []);
  return [...refs(doc.pages), ...refs(doc.addOn?.pages)];
}

/**
 * Why an add-on's pages cannot live beside the add-ons installed here, or
 * null. A page is opened by a permission that names its REF alone, and a ref
 * is held to its add-on's key by its beginning (`inventory`, `inventory-…`).
 * So two add-ons whose keys begin alike — `inventory` and `inventory-pro` —
 * could each name `inventory-pro-stock`: a role of one would then open the
 * other's page, and removing one would take the other's grants with it.
 * Refused: a ref another installed add-on has, and a ref that falls under
 * another installed add-on's key, either way round.
 */
export function pageRefClash(manifest: { key: string; pages?: readonly { ref: string }[] | undefined; addOn: { pages?: readonly { ref: string }[] | undefined } }, installed: readonly { key: string; document: unknown }[]): string | null {
  const under = (ref: string, key: string): boolean => ref === key || ref.startsWith(`${key}-`);
  const mine = [...(manifest.pages ?? []), ...(manifest.addOn.pages ?? [])].map((page) => page.ref);
  for (const other of installed) {
    if (other.key === manifest.key) continue;
    const theirs = pageRefsOf(other.document);
    const same = mine.find((ref) => theirs.includes(ref));
    if (same !== undefined) return `"${manifest.key}" has a page "${same}", and so has "${other.key}", which is installed here: a page's name opens it, so two add-ons cannot share one.`;
    // Only keys that begin alike can reach into each other: the longer key's pages are all under the shorter one's too.
    const reaches = other.key.startsWith(`${manifest.key}-`) ? mine.find((ref) => under(ref, other.key)) : undefined;
    if (reaches !== undefined) return `"${manifest.key}" has a page "${reaches}", a name that belongs to "${other.key}", which is installed here: a role of one add-on would open the other's page.`;
    const reached = manifest.key.startsWith(`${other.key}-`) ? theirs.find((ref) => under(ref, manifest.key)) : undefined;
    if (reached !== undefined) return `"${other.key}", which is installed here, has a page "${reached}" — a name that belongs to "${manifest.key}": a role of one add-on would open the other's page.`;
  }
  return null;
}

/** Refuse, by name, what a plan says stands in the way. */
function refuseUnlessInstallable(
  key: string,
  plan: { problems: readonly { code: string; message: string; table: string }[]; installable: boolean },
  verb: 'installed' | 'attached' | 'updated',
): void {
  const range = plan.problems.find((problem) => problem.code === 'ADD_ON_RANGE');
  if (range !== undefined) {
    throw new AppError(409, 'ADD_ON_RANGE', range.message, { addOn: key, app: range.table, problems: plan.problems });
  }
  const undeclared = plan.problems.filter((problem) => problem.code === 'ATTACH_NOT_DECLARED').map((p) => p.table);
  if (undeclared.length > 0) {
    throw new ValidationFailedError(`"${key}" does not declare that it attaches to ${undeclared.join(', ')}.`, {
      refused: undeclared,
    });
  }
  if (!plan.installable) {
    throw new ValidationFailedError(`"${key}" cannot be ${verb} on this instance.`, { problems: plan.problems });
  }
}

export interface InstallAddOnInput {
  key: string;
  version: string;
  attachTo: readonly string[];
  /** The app hosts not installed yet (an app install in progress), as the checks need them. */
  hosts?: readonly HostApp[];
  /** Where its tables go; absent, the target infers it from the hosts. */
  connectionId?: string | undefined;
  /** The `checksum` of the plan the person looked at; a database that moved since answers `SCHEMA_DRIFT`. */
  planChecksum?: string | undefined;
  /** The server the install runs in: its log, and how open dashboards are told. A quiet one when absent. */
  host?: InstallHost | undefined;
  actor: Actor;
  /** How the audit row says it arrived. */
  via?: string;
  /** Whether what it opens publicly is allowed: its own link key, and its entries on the key of each app it is attached to. Nothing is opened when absent. */
  publicAccess?: boolean | undefined;
  /** The answer to the plan's `maps`: whether maps are shown on this server. Shown when absent; read only by the first package that asks. */
  maps?: boolean | undefined;
  /** `caller`: an app's own install or update is doing this and settles its own key a moment later. */
  settle?: 'caller' | undefined;
}

/** The say an add-on's public step is run under: allowed, or the reason nothing new is opened. */
function consentOf(publicAccess: boolean | undefined): true | { refusal: string } {
  return publicAccess === true ? true : { refusal: 'not allowed: send "publicAccess": true to allow it' };
}

/** Opening something publicly was asked for by someone who may not hand out API keys: refused before anything moves. Nobody is assumed to. */
async function refuseUnlessMayOpen(actor: Actor, publicAccess: boolean | undefined, key: string): Promise<void> {
  if (publicAccess !== true) return;
  if ((await actor.can?.(PERMISSIONS.apiKeysManage)) === true) return;
  throw new ForbiddenError(`"${key}" asks for public access, which only someone who may manage API keys can allow. Go on without public access, or ask someone who can.`);
}

/** Whoever settles an app's key for an add-on: nobody is assumed to hold a permission. */
function settler(actor: Actor): InstallActor {
  return { id: actor.id, label: actor.label, kind: actor.kind, superAdmin: actor.superAdmin ?? (() => Promise.resolve(false)), can: actor.can ?? (() => Promise.resolve(false)) };
}

/** The apps among an add-on's hosts: the dashboard has no key to settle. */
const appHosts = (hosts: readonly string[]): string[] => hosts.filter((host) => host !== DASHBOARD_HOST);

/** Whether settling changed or left out anything: an add-on with no public side says nothing of it in a reply. */
const saysSomething = (settled: SettledByApp): boolean => Object.values(settled).some((app) => app.granted.length + app.withdrawn.length + app.skipped.length + (app.roleTables?.length ?? 0) > 0);

/** One app's key after the add-on moved, as the reply says it. */
type SettledByApp = Record<string, { granted: string[]; withdrawn: string[]; skipped: { ref: string; reason: string }[]; /** What the app's roles hold of the add-on's tables now, and what was left out, by name. */ roleTables?: HostSettled['roleTables'] }>;

async function settleHosts(
  core: InstallCore,
  input: { addOnKey: string; apps: readonly string[]; connectionId: string; publicAccess: boolean | undefined; actor: Actor; host?: InstallHost | undefined; addOn?: { manifest: AddOnManifest; names: Readonly<Record<string, string>> } | null },
): Promise<SettledByApp> {
  const out: SettledByApp = {};
  for (const appKey of appHosts(input.apps)) {
    const settled = await core.settleHost({
      addOnKey: input.addOnKey,
      appKey,
      connectionId: input.connectionId,
      publicAccess: input.publicAccess === true,
      actor: settler(input.actor),
      host: input.host,
      ...(input.addOn === undefined ? {} : { addOn: input.addOn }),
    });
    out[appKey] = { ...settled.publicAccess, ...(settled.roleTables === null || settled.roleTables.length === 0 ? {} : { roleTables: settled.roleTables }) };
  }
  return out;
}

/** Where an add-on install is for, its address, and the host installs it attaches to. */
export interface AddOnPlace {
  scopeKey: string;
  slug: string;
  /** The install of the key already in this scope (a stopped install to finish, or a refusal). */
  existing: InstalledManifest | null;
  attach: AttachTarget[];
}

/**
 * EVERY ADD-ON INSTALLS PER DATABASE, tables or not, on its host install's
 * database (or the one chosen), unless it is kept once per server. One
 * version runs on a server: a second install on another database is the same
 * version. The first install of a key owns the bare addresses; a later one
 * gets a slug from its database's name.
 */
export async function placeAddOnInstall(
  deps: Pick<AddOnInstallerDeps, 'meta' | 'credentialCrypto'>,
  manifest: AddOnManifest,
  input: { version: string; connectionId: string | null; attachTo: readonly string[] },
): Promise<AddOnPlace> {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const hostInstalls = (await Promise.all(input.attachTo.map((key) => manifests.listByKey(key)))).flat().filter((one) => one.row.kind === 'app');
  let scopeKey: string;
  if (addOnIsServerWide(manifest)) scopeKey = SERVER_SCOPE;
  else if (input.connectionId !== null) scopeKey = input.connectionId;
  else {
    const databases = [...new Set(hostInstalls.map((one) => one.row.scopeKey).filter((scope) => scope !== SERVER_SCOPE))];
    if (databases.length > 1) {
      // Each by the name the person gave it, as every other list of databases to choose from says it.
      const named = new Map((await deps.meta.db.selectFrom('adminium_connections').select(['id', 'name']).where('id', 'in', databases).execute()).map((row) => [row.id, row.name] as const));
      throw new AppError(409, 'ADD_ON_SCHEMA_CONNECTION', `The apps "${manifest.name}" attaches to are installed on several databases. Choose the one it is for.`, {
        connections: databases.map((id) => ({ id, name: named.get(id) ?? id })).sort((a, b) => a.name.localeCompare(b.name)),
      });
    }
    scopeKey = databases[0] ?? SERVER_SCOPE;
  }
  const existing = await manifests.findInScope(manifest.key, scopeKey);
  const others = (await manifests.listByKey(manifest.key)).filter((one) => one.row.id !== existing?.row.id);
  const otherVersion = others.find((one) => one.row.version !== input.version);
  if (otherVersion !== undefined) {
    throw new ConflictError(
      `"${manifest.name}" runs version ${otherVersion.row.version} on another database. Every copy of an add-on runs one version: update every copy, or install ${otherVersion.row.version} here.`,
      'CONFLICT',
      { reason: 'ONE_VERSION_PER_APP', installed: otherVersion.row.version, connectionId: otherVersion.row.scopeKey === SERVER_SCOPE ? null : otherVersion.row.scopeKey },
    );
  }
  if (existing === null && others.length >= MAX_INSTALLS_PER_KEY) {
    throw new ValidationFailedError(`"${manifest.name}" is installed on ${others.length} databases, the most one add-on may be.`);
  }
  const connectionName = async (): Promise<string> =>
    scopeKey === SERVER_SCOPE ? 'server' : ((await deps.meta.db.selectFrom('adminium_connections').select('name').where('id', '=', scopeKey).executeTakeFirst())?.name ?? 'db');
  const slug = existing !== null ? existing.row.instanceSlug : others.length === 0 ? '' : slugForInstall(await connectionName(), new Set(others.map((one) => one.row.instanceSlug)));
  // Each host is its install on this database; a server-wide add-on attaches to the host's first install.
  const attach = input.attachTo.map((key): AttachTarget => {
    const copies = hostInstalls.filter((one) => one.row.manifestKey === key);
    const host = scopeKey === SERVER_SCOPE ? copies.find((one) => one.row.instanceSlug === '') : copies.find((one) => one.row.scopeKey === scopeKey);
    return { key, hostInstall: host?.row.id ?? '' };
  });
  return { scopeKey, slug, existing, attach };
}

/**
 * Install a staged add-on: verify, check, create its tables, then the meta row.
 *
 * The DDL runs BEFORE the meta row is written: a multi-table install cannot be
 * one transaction on MySQL, so a failure halfway leaves real tables and nothing
 * registered, and every create is `IF NOT EXISTS` — a retry completes it.
 */
export async function installAddOn(
  deps: AddOnInstallerDeps,
  input: InstallAddOnInput,
): Promise<{ installed: InstalledManifest; plan: InstallPlanDto; created: string[]; reused?: string[]; connectionId?: string | null; written?: Readonly<Record<string, unknown>> }> {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const { key, version } = input;
  // Uploaded bytes the server's operator has not passed are not installed (`package-review.ts`).
  await (deps.packageReviews ?? NO_PACKAGE_REVIEWS).refuseHeld('add-on', key, version);

  // Read once to learn the hosts it adds; the document is then checked
  // against those hosts' tables.
  const first = await addOnManifestFromStore(deps, key, version);
  const attachTo = hostsToAttach(first.manifest, input.attachTo);
  // Where its tables are, when it declares any: asked once, kept on its row and on a record per table.
  const ownsTables = (first.manifest.requiredSchema?.tables ?? []).length > 0;
  const connectionId = input.connectionId ?? (ownsTables && !installsLikeAnApp(first.manifest) ? ((await deps.schemaTarget?.resolve?.({ ownsTables, attachTo })) ?? null) : null);
  // The database it is for, and its address there: one install per database (or one per server).
  const place = await placeAddOnInstall(deps, first.manifest, { version, connectionId: installsLikeAnApp(first.manifest) ? (input.connectionId ?? null) : connectionId, attachTo });
  const existing = place.existing;
  // An install that stopped part way left its row `installing`: the same call finishes it (below).
  if (existing !== null && !(existing.row.kind === 'add-on' && existing.row.status === 'installing' && existing.row.version === version)) {
    throw new ConflictError(`"${key}" is already installed${place.scopeKey === SERVER_SCOPE ? '' : ' on this database'}. Uninstall it there first, or update it instead.`);
  }
  const hosts = await hostsFor(deps, attachTo, input.hosts, place.scopeKey === SERVER_SCOPE ? null : place.scopeKey);
  const { manifest, warnings } = parseAddOnDocument(first.document, key, hosts, deps.unbuiltWords);
  if (manifest.key !== key) {
    throw new ValidationFailedError(`The staged package declares key "${manifest.key}", not "${key}".`);
  }
  if (installsLikeAnApp(manifest)) return installLikeAnApp(deps, input, { manifest, warnings, attachTo, hosts, resumed: existing, place });
  if (existing !== null) throw new ConflictError(`"${key}" is already installed on this database. Uninstall it there first, or update it instead.`);

  const { plan: rawPlan, dto: plan } = await planAddOn(deps, manifest, {
    attachTo,
    hosts,
    connectionId: connectionId ?? undefined,
    warnings,
  });
  refuseUnlessInstallable(key, plan, 'installed');

  // A table that EXISTS but is missing columns the add-on needs is refused:
  // altering a table the operator already owns is their conversation to have.
  const incomplete = plan.reuse.filter((t) => t.missingColumns.length > 0);
  if (incomplete.length > 0) {
    throw new ValidationFailedError(
      `"${key}" needs columns that tables in this database do not have. Adding columns to ` +
        'tables you already own is not something an install will do.',
      { code: 'ADD_ON_COLUMNS_REQUIRED', incomplete },
    );
  }

  let created: string[] = [];
  if (plan.create.length > 0) {
    if (deps.schemaTarget === undefined) {
      throw new ValidationFailedError(
        `"${key}" needs tables this instance cannot create, because no data source is ` +
          'wired into the add-on installer here.',
        { code: 'ADD_ON_DDL_REQUIRED', create: plan.create.map((t) => t.ref) },
      );
    }
    ({ created } = await deps.schemaTarget.apply(rawPlan, manifest, attachTo, connectionId ?? undefined));
  }

  const installed = await manifests.install({
    manifestKey: key,
    version,
    kind: 'add-on',
    source: 'marketplace',
    document: manifest,
    connectionId,
    scopeKey: place.scopeKey,
    instanceSlug: place.slug,
    installedBy: input.actor.id,
    attachTo: place.attach,
  });
  // One record per table it declares: made here, or found and taken as it is.
  if (connectionId !== null) {
    const records = appTablesRepo(deps.meta);
    for (const table of manifest.requiredSchema?.tables ?? []) {
      const made = created.includes(table.ref);
      await records.record({ appKey: key, manifestId: installed.row.id, connectionId, ref: table.ref, tableName: table.ref, owned: made, state: made ? 'created' : 'adopted', prefix: null });
    }
    // The key Adminium makes for each of its tables, filled on every create that sends none.
    await deps.core?.()?.writeRules(manifest, connectionId, input.actor.id);
  }

  await auditRepo(deps.meta).append({
    actorKind: input.actor.kind ?? 'user',
    actorId: input.actor.id,
    actorLabel: input.actor.label,
    category: 'add-on',
    action: 'add-on.installed',
    changes: {
      after: {
        key,
        version,
        attachTo,
        tables: plan.reuse.map((t) => t.ref),
        created,
        ...(connectionId === null ? {} : { connectionId }),
        ...(input.via === undefined ? {} : { via: input.via }),
      },
    },
  });
  await answerMaps(deps, manifest, input);
  await deps.rebuildRuntime?.();
  return { installed, plan, created, connectionId };
}

/**
 * Maps, asked once for the whole server by the first package that shows them:
 * shown unless the installer said no. An add-on an app brings along answers
 * only when the person was asked: an app's update that adds one asks nothing,
 * and leaves the question for the server's settings.
 */
async function answerMaps(deps: AddOnInstallerDeps, manifest: AddOnManifest, input: InstallAddOnInput): Promise<void> {
  if (input.maps === undefined && input.settle === 'caller') return;
  if (!(await mapsUnanswered(deps.meta, manifest))) return;
  await settingsRepo(deps.meta).set('maps.enabled', input.maps ?? true, { updatedBy: input.actor.id });
  deps.mapsAnswered?.();
}

/** Whether a package ships code that decides inside a save: its install goes through that code's gate. */
function decides(manifest: AddOnManifest): boolean {
  return (manifest.addOn.provides ?? []).some((provided) => DECIDER_CONTRACTS[provided.contract] !== undefined);
}

/**
 * AN ADD-ON THAT INSTALLS LIKE AN APP: its own tables, under its own prefix,
 * in one database, with a record per table.
 *
 * The row is written FIRST, as `installing`, so a failure part way leaves a
 * record of what was started and the same call finishes it: nothing is rolled
 * back (a multi-table install cannot be one transaction on MySQL). Only when
 * every step is done does the row say `installed`, and only then is its code
 * loaded.
 */
async function installLikeAnApp(
  deps: AddOnInstallerDeps,
  input: InstallAddOnInput,
  ctx: { manifest: AddOnManifest; warnings: string[]; attachTo: string[]; hosts: readonly HostApp[]; resumed: InstalledManifest | null; place: AddOnPlace },
): Promise<{ installed: InstalledManifest; plan: InstallPlanDto; created: string[]; reused: string[]; connectionId: string; written: Readonly<Record<string, unknown>> }> {
  const { manifest, attachTo, hosts } = ctx;
  const { key, version } = input;
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const core = deps.core?.() ?? null;
  if (core === null || deps.schemaTarget?.resolve === undefined) {
    throw new ValidationFailedError(`"${key}" keeps tables of its own, which this instance cannot install: nothing that installs an app is wired into the add-on installer here.`, {
      code: 'ADD_ON_DDL_REQUIRED',
    });
  }
  // The database: the one a stopped install chose, else the one named, else the one that can be worked out.
  const connectionId = ctx.resumed?.row.connectionId ?? (await deps.schemaTarget.resolve({ ownsTables: true, attachTo, connectionId: input.connectionId }));
  if (connectionId === null) {
    throw new ValidationFailedError(`"${key}" needs tables, and this instance has no database connection to create them in. Connect a data source first.`, { code: 'ADD_ON_NO_CONNECTION' });
  }
  if (ctx.resumed !== null && input.connectionId !== undefined && input.connectionId !== connectionId) {
    throw new ConflictError(`An install of "${key}" was started in another database and has not finished. Finish it there, or uninstall it first.`);
  }
  // Its tables are on one database, and that is the database it is for: its address and host installs there.
  const placed = ctx.place.scopeKey === connectionId ? ctx.place : await placeAddOnInstall(deps, manifest, { version, connectionId, attachTo });
  // A stopped install found only once its database is known (none was named) is finished by this call, as one found before.
  const resumed = ctx.resumed ?? (placed.existing !== null && placed.existing.row.kind === 'add-on' && placed.existing.row.status === 'installing' && placed.existing.row.version === version ? placed.existing : null);
  if (resumed === null && placed.existing !== null) {
    throw new ConflictError(`"${key}" is already installed on this database. Uninstall it there first, or update it instead.`);
  }

  const planned = await planAddOn(deps, manifest, { attachTo, hosts, connectionId, warnings: ctx.warnings });
  refuseUnlessInstallable(key, planned.dto, 'installed');
  if (input.planChecksum !== undefined && planned.checksum !== undefined && input.planChecksum !== planned.checksum) {
    throw new AppError(409, 'SCHEMA_DRIFT', `The database changed since "${key}" was checked. Check again, then install.`, { addOn: key, connectionId });
  }
  await refuseUnlessMayOpen(input.actor, input.publicAccess, key);

  const records = appTablesRepo(deps.meta);
  let stage: 'tables' | 'writers' | 'seeds' | 'data' | 'finish' = 'tables';
  const created: string[] = [];
  let reused: string[] = [];
  let written: Readonly<Record<string, unknown>> = {};
  const who: InstallActor = {
    id: input.actor.id,
    label: input.actor.label,
    kind: input.actor.kind,
    superAdmin: input.actor.superAdmin ?? (() => Promise.resolve(false)),
    can: input.actor.can ?? (() => Promise.resolve(true)),
  };
  const where: InstallHost = input.host ?? { log: { info: () => undefined, warn: () => undefined } };
  let installed = resumed;
  const work = async (): Promise<InstalledManifest> => {
    const row =
      installed ??
      (await manifests.install({
        manifestKey: key,
        version,
        kind: 'add-on',
        source: 'marketplace',
        document: manifest,
        connectionId,
        scopeKey: connectionId,
        instanceSlug: placed.slug,
        status: 'installing',
        installedBy: input.actor.id,
        attachTo: placed.attach,
      }));
    installed = row;
    // A reinstall takes back the records an uninstall released; then each table is recorded BEFORE it is made.
    await records.attach(connectionId, key, row.row.id);
    const checked = await core.checkedPlan(key, manifest, connectionId, 'installed', input.planChecksum);
    // Over tables an earlier install left, which version's is not known: all this one works out is looked through afterwards.
    const kept = (checked.plan.tables ?? []).filter((table) => table.action === 'reuse');
    const added = kept.flatMap((table) => table.edits.flatMap((edit) => (edit.kind === 'add-column' ? [`${table.ref}.${edit.column}`] : [])));
    if (kept.length > 0) await core.workedOut.due({ installId: row.row.id, key, before: null, after: manifest, added });
    const pending = new Map<string, string>();
    const prefix = manifest.requiredSchema?.prefixed === true ? prefixFor(key) : null;
    const applied = await core.applyTables(
      checked,
      manifest,
      connectionId,
      { superAdmin: await who.superAdmin(), createdBy: input.actor.id },
      {
        afterRenames: async () => {
          for (const [ref, id] of await core.recordTables({ key, manifest, rowId: row.row.id, connectionId, checked, prefix })) pending.set(ref, id);
        },
        onCreated: async (ref) => {
          created.push(ref);
          const id = pending.get(ref);
          if (id !== undefined) await records.setState(id, 'created');
        },
      },
    );
    reused = applied.reused;
    // The list of its sample rows, kept with its tables when it was removed, is taken back with them: the
    // sample is then still the sample — it can be removed, and is not offered a second time over itself.
    const keptList = (await records.forInstall(connectionId, key)).find((record) => record.role === 'sample-ledger' && record.state === 'released');
    if (keptList !== undefined && ((await deps.schemaTarget?.holders?.([keptList.tableName], [connectionId])) ?? []).some((holder) => holder.id === connectionId)) {
      await records.record({ appKey: key, manifestId: row.row.id, connectionId, ref: keptList.ref, tableName: keptList.tableName, owned: keptList.owned, state: 'created', role: 'sample-ledger', prefix: keptList.prefix });
    }
    /*
     * What it declares beside its tables, in the order an app's are written:
     * option lists and rules, pages, roles, emails. Strict: one that cannot be
     * written stops the install here, to be finished by the same call.
     */
    stage = 'writers';
    // Its endpoints are saved whoever installs it — a stored endpoint no key holds answers nothing; its own link key only on the caller's say.
    written = (await core.writePages(who, where, manifest, row.row.id, connectionId, input.actor.id, true, checked.plan.names ?? {}, true, consentOf(input.publicAccess))) ?? {};
    /*
     * The rows its tables start with, and its one settings row: after the
     * rules, so each row gets its table's own defaults, numbers and codes;
     * into empty tables only, so finishing a stopped install adds none twice.
     */
    stage = 'seeds';
    if ((manifest.seeds ?? []).length > 0 || manifest.addOn.settingsTable !== undefined) {
      const seeded = await core.writeSeeds({
        actor: who,
        manifest,
        connectionId,
        names: checked.plan.names ?? {},
        readFile: async (path) => (await deps.store.readVerifiedFile(key, version, path)).bytes,
      });
      written = { ...written, seeds: seeded.written, seedsKept: seeded.kept };
    }
    // Pages kept from before (an install over kept tables) move to the format this version writes.
    stage = 'data';
    await deps.movePages?.({ id: row.row.id, key, connectionId, manifest }, { id: input.actor.id, label: input.actor.label, kind: input.actor.kind });
    stage = 'finish';
    await manifests.setStatus(row.row.id, 'installed');
    // Loaded before any save is let back in: the next one runs this version's code.
    await deps.rebuildRuntime?.();
    // What it prints for its own rows: made now that its own code is loaded. Never what stops an install.
    try {
      const documents = await core.makeDocuments(manifest, connectionId, input.actor.id);
      if (documents !== undefined) written = { ...written, documents };
    } catch (error) {
      where.log.warn({ err: error, addOn: key }, 'the add-on is installed, but its document profiles were not made');
    }
    // Its reviews' totals, from the published reviews. Never what stops an install.
    try {
      await deps.recountReviews?.(connectionId, key);
    } catch (error) {
      where.log.warn({ err: error, addOn: key }, 'the add-on is installed, but its reviews\' totals were not worked out again');
    }
    return { ...row, row: { ...row.row, status: 'installed' } };
  };

  try {
    // Code that decides inside a save is not asked anything while its tables are being made.
    installed = decides(manifest) ? await deciderGate(key).write(work, { mark: false }) : await work();
  } catch (error) {
    if (installed === null) throw error;
    const pending = (await records.forInstall(connectionId, key)).filter((record) => record.state === 'pending').map((record) => record.ref);
    await auditRepo(deps.meta).append({
      actorKind: input.actor.kind ?? 'user',
      actorId: input.actor.id,
      actorLabel: input.actor.label,
      category: 'add-on',
      action: 'add-on.install-failed',
      changes: { after: { key, version, connectionId, stage, created, pending } },
    });
    throw new AppError(
      409,
      'ADD_ON_INSTALL_INCOMPLETE',
      `"${key}" was not installed completely: it stopped at the ${stage} stage. Nothing was undone; install it again to finish.`,
      { addOn: key, version, stage, created, pending, cause: error instanceof AppError ? { code: error.code, message: error.message } : { message: error instanceof Error ? error.message : String(error) } },
    );
  }

  // The rows an earlier install left, with the saves let back in. Nothing to do on tables made new.
  if (reused.length > 0) await core.workedOut.fill(installed.row.id);
  await auditRepo(deps.meta).append({
    actorKind: input.actor.kind ?? 'user',
    actorId: input.actor.id,
    actorLabel: input.actor.label,
    category: 'add-on',
    action: 'add-on.installed',
    changes: {
      after: { key, version, attachTo, connectionId, tables: reused, created, ...(resumed === null ? {} : { resumed: true }), ...(input.via === undefined ? {} : { via: input.via }) },
    },
  });
  await answerMaps(deps, manifest, input);
  // Each app it is attached to: its key gains the add-on's entries only on the caller's say.
  if (input.settle !== 'caller') {
    const settled = await settleHosts(core, { addOnKey: key, apps: attachTo, connectionId, publicAccess: input.publicAccess, actor: input.actor, host: input.host });
    if ((manifest.publicAccess ?? []).length > 0 || saysSomething(settled)) written = { ...written, publicAccessByApp: settled };
  }
  return { installed, plan: planned.dto, created, reused, connectionId, written };
}

/**
 * Why moving `key` to `to` would break an app that relies on it, or null:
 * an attached app outside the new version's attach range (enforced floors
 * only), or an app whose `addOns.requires` range the new version leaves.
 */
export async function upgradeRangeRefusal(
  deps: Pick<AddOnInstallerDeps, 'meta' | 'credentialCrypto'>,
  manifest: AddOnManifest,
  attachedTo: readonly string[],
  /**
   * Hosts as they WILL be (an app being updated to a new version), and the app
   * whose own new manifest already chose this version — its stored needs are
   * the old version's and would refuse the very update it asks for.
   */
  opts: { hosts?: readonly HostApp[]; except?: string | undefined } = {},
): Promise<AppError | null> {
  for (const host of await hostsFor(deps, attachedTo, opts.hosts)) {
    const outOfRange = attachRangeRefusal(manifest, host);
    if (outOfRange !== null) {
      return new AppError(409, 'ADD_ON_RANGE', outOfRange, { addOn: manifest.key, app: host.key, version: manifest.version });
    }
    const unreached = peopleNotReached(host.document ?? null, [manifest])[0];
    if (unreached !== undefined) return new AppError(409, 'PEOPLE_NOT_REACHED', `${unreached.message}.`, { addOn: manifest.key, app: host.key, version: manifest.version });
  }
  for (const need of await needsOf(deps.meta, manifest.key)) {
    if (need.app === opts.except) continue;
    if (need.need !== 'requires' || need.range === null) continue;
    if (satisfiesSemverRange(manifest.version, need.range)) continue;
    return new AppError(
      409,
      'ADD_ON_RANGE',
      `${need.appName} works with ${manifest.name} ${need.range}, so ${manifest.version} would break it. ` +
        `Update ${need.appName} first.`,
      { addOn: manifest.key, app: need.app, range: need.range, version: manifest.version },
    );
  }
  /*
   * A SHAPE VERSION AN APP IS BUILT ON STAYS. An app pins `invoice@1`; a new
   * add-on version may bring `invoice@2` beside it, never instead of it, while
   * any installed app — switched off or part-installed included — still pins
   * it. Only that app's own update moves the pin.
   */
  const offered = new Set(
    (manifest.addOn as { shapes?: { name?: unknown; version?: unknown }[] }).shapes?.flatMap((shape) =>
      typeof shape.name === 'string' && typeof shape.version === 'number' ? [`${manifest.key}/${shape.name}@${String(shape.version)}`] : [],
    ) ?? [],
  );
  // Ids sorted, rows fetched after: a sort carrying the manifests fails on MySQL (`inIdOrder`).
  const order = (
    await deps.meta.db.selectFrom('adminium_manifests').select('id').where('kind', '=', 'app').orderBy('manifestKey', 'asc').execute()
  ).map((row) => row.id);
  const apps =
    order.length === 0
      ? []
      : inIdOrder(order, await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'manifest']).where('id', 'in', order).execute());
  for (const app of apps) {
    if (app.manifestKey === opts.except) continue;
    const document = readJson<{ name?: unknown; requiredSchema?: { tables?: { ref?: unknown; builtOn?: unknown }[] } } | null>(app.manifest);
    for (const table of document?.requiredSchema?.tables ?? []) {
      if (typeof table.builtOn !== 'string' || !table.builtOn.startsWith(`${manifest.key}/`) || offered.has(table.builtOn)) continue;
      const appName = typeof document?.name === 'string' ? document.name : app.manifestKey;
      return new AppError(
        409,
        'ADD_ON_SHAPE_IN_USE',
        `${manifest.name} ${manifest.version} no longer has "${table.builtOn.slice(manifest.key.length + 1)}", which ${appName} is built on. ` +
          `Update ${appName} first.`,
        { addOn: manifest.key, app: app.manifestKey, shape: table.builtOn, version: manifest.version },
      );
    }
  }
  return null;
}

export interface UpdateAddOnInput {
  key: string;
  to?: string | undefined;
  actor: Actor;
  via?: string;
  /** Hosts as they will be once the caller is done (an app install or update in progress). */
  hosts?: readonly HostApp[];
  /** The app whose own install asks for this version (see {@link upgradeRangeRefusal}). */
  except?: string | undefined;
  /**
   * False: keep the earlier versions on disk. An app's install or update
   * that upgrades an add-on keeps them until it has finished, so an update
   * that stops part way can still be put back.
   */
  prune?: boolean;
  /**
   * `refuse`: a version that would change tables is not applied (the old
   * upgrade door). `apply`, the default: an add-on that keeps tables of its
   * own gets what the version adds to them.
   */
  schema?: 'apply' | 'refuse' | undefined;
  /** Whether what the version adds publicly is allowed: its link key, and its new entries on each attached app's key. What it dropped goes either way. */
  publicAccess?: boolean | undefined;
  /** `caller`: an app's own install or update is doing this and settles its own key a moment later. */
  settle?: 'caller' | undefined;
  /** The `checksum` of the plan the person looked at; a database that moved since answers `SCHEMA_DRIFT`. */
  planChecksum?: string | undefined;
  /** The answer to "which database holds its tables", when an add-on installed before that was recorded is found in several. */
  connectionId?: string | undefined;
  /** The install to update, when the key has several (one per database): each is updated on its own. */
  installId?: string | undefined;
  /** The server the update runs in: its log, and how open dashboards are told. A quiet one when absent. */
  host?: InstallHost | undefined;
  /**
   * The operator's say on what the version gives apps' roles MORE of the
   * add-on's tables (its `appGrants` widened): only `true` allows it; without
   * it such an update is refused (422 `ROLE_TABLES_WIDER`) before anything moves.
   */
  roleTables?: boolean | undefined;
  /**
   * The operator's say on what the version would widen for the keys already
   * using its public endpoints (a column an app's guests now see): only
   * `true` allows it; without it such an update is refused (422
   * `PUBLIC_WIDER`) before anything moves.
   */
  publicWider?: boolean | undefined;
  /**
   * The mark of the list of tables the operator was shown (`tablesClosedMark`):
   * those the version keeps from roles that reach them today, or opens to
   * them. Without it, or with another list's, such an update is refused
   * (422 `TABLES_CLOSED`) before anything moves.
   */
  tablesClosed?: string | undefined;
}

export interface UpdateAddOnResult {
  installed: InstalledManifest;
  from: string;
  to: string;
  pruned: string[];
  /** For an add-on that keeps tables of its own: where they are, what this update made, and what its writers wrote. */
  connectionId?: string | null;
  created?: string[];
  reused?: string[];
  written?: Readonly<Record<string, unknown>>;
}

/** What an update is from and to, re-hashed and re-checked: an update cannot carry past the checks what an install could not. */
async function updateTarget(deps: AddOnInstallerDeps, input: Pick<UpdateAddOnInput, 'key' | 'to' | 'hosts' | 'except' | 'installId' | 'connectionId'>) {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const { key } = input;
  // One install: named, or the key's only one (several and none named answers which).
  const installed = await resolveInstall(manifests, key, { installId: input.installId, connectionId: input.installId === undefined ? input.connectionId : undefined }, { kind: 'add-on' });
  if (installed === null || installed.row.kind !== 'add-on') throw new NotFoundError(`"${key}" is not installed${input.connectionId === undefined ? '' : ' on that database'}.`);

  const from = installed.row.version;
  const newer = (await deps.store.versions(key)).filter((candidate) => compareSemver(candidate, from) > 0);
  /*
   * AN UPDATE THAT STOPPED PART WAY is finished by the same call. Its row
   * says `updating`; when it stopped after the version moved, the version to
   * finish is the one the row already carries, and there is none newer.
   */
  const resumed = installed.row.status === 'updating' && (input.to === undefined ? newer.length === 0 : input.to === from);
  const to = resumed ? from : input.to === undefined ? newer[0] : newer.find((candidate) => candidate === input.to);
  if (to === undefined) {
    throw new NotFoundError(
      input.to === undefined
        ? `No newer version of "${key}" is staged. Download one first.`
        : `"${key}" ${input.to} is not staged here as a version newer than ${from}. Download it first.`,
    );
  }

  const attachedTo = installed.attachments.map((a) => a.attachedTo);
  const hosts = await hostsFor(deps, attachedTo, input.hosts, installed.row.scopeKey === SERVER_SCOPE ? null : installed.row.scopeKey);
  const { manifest } = await addOnManifestFromStore(deps, key, to, hosts);
  if (manifest.key !== key) {
    throw new ValidationFailedError(`The staged package declares key "${manifest.key}", not "${key}".`);
  }

  // A new version may have DROPPED a host this instance has it mounted on.
  const declared = new Set(manifest.addOn.attaches.map((a) => a.app));
  const orphaned = declared.has('*') ? [] : attachedTo.filter((host) => !declared.has(host));
  if (orphaned.length > 0) {
    throw new ValidationFailedError(
      `"${key}" ${to} no longer attaches to ${orphaned.join(', ')}, which this instance ` +
        'has it mounted on.',
      { orphaned, declared: [...declared] },
    );
  }

  const broken = await upgradeRangeRefusal(deps, manifest, attachedTo, { hosts, except: input.except });
  if (broken !== null) throw broken;
  return { manifests, installed, from, to, manifest, attachedTo, hosts, resumed };
}

/**
 * WHAT THE VERSION GIVES APPS' ROLES MORE OF THE ADD-ON'S TABLES: for each
 * app it is attached to, each role's hold under the running version's words
 * and under the new one's (`appGrants`), and what the new one holds more.
 * An update that stopped after its version moved compares a version with
 * itself, and finds nothing.
 */
async function grantsWiderOnUpdate(deps: AddOnInstallerDeps, input: { key: string; before: unknown; after: AddOnManifest; apps: readonly string[] }): Promise<AddOnGrantWider[]> {
  // The document the running version was installed from: already checked when it was.
  const before = input.before as Manifest | null;
  if (before === null || typeof before !== 'object' || !isAddOnManifest(before)) return [];
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const apps: Manifest[] = [];
  for (const appKey of appHosts(input.apps)) {
    // key-wide: one version per app on a server, so any copy's document has the roles.
    const found = (await manifests.listByKey(appKey)).find((one) => one.row.kind === 'app');
    if (found === undefined || found.document === null) continue;
    apps.push(found.document as Manifest);
  }
  return addOnGrantsWider(apps, input.key, before, input.after);
}

/** Refused unless allowed: a version that lets apps' roles do more with the add-on's tables is the operator's call, never an update's side effect. */
function refuseWiderUnlessAllowed(key: string, from: string, to: string, wider: readonly AddOnGrantWider[], allowed: boolean | undefined): void {
  if (wider.length === 0 || allowed === true) return;
  throw new ValidationFailedError(
    `"${key}" ${to} lets apps' roles do more with its tables than ${from} did: ${wider.map(widerWords).join('; ')}. ` +
      'Check the update and allow it ("roleTables": true), or keep the running version.',
    { reason: 'ROLE_TABLES_WIDER', roleTables: wider.map(widerEntry) },
  );
}

/** One widened grant, as a refusal and a check list it. */
const widerEntry = (entry: AddOnGrantWider) => ({ app: entry.app, appName: entry.appName, role: entry.role, roleName: entry.roleName, addOn: entry.addOn, table: entry.table, actions: entry.actions, ...(entry.readable === undefined ? {} : { readable: entry.readable }), ...(entry.writable === undefined ? {} : { writable: entry.writable }), ...(entry.creatable === undefined ? {} : { creatable: entry.creatable }), wider: entry.wider });

/**
 * What an update would do, before it does it: the plan of the version's
 * tables against the database the add-on lives in, and that plan's identity.
 * Writes nothing.
 */
export async function planAddOnUpdate(
  deps: AddOnInstallerDeps,
  input: Pick<UpdateAddOnInput, 'key' | 'to' | 'hosts' | 'except' | 'installId' | 'connectionId'>,
): Promise<{
  plan: InstallPlanDto;
  from: string;
  to: string;
  connectionId: string | null;
  checksum?: string | undefined;
  manifest: AddOnManifest;
  roleTables: ReturnType<typeof widerEntry>[];
  /** What the version would widen for the keys already using its endpoints: the update gives it only when allowed. */
  publicWider: PublicWidening[];
  /** The tables the version keeps from roles that reach them today: the update goes on only when that was seen. */
  tablesClosed: TableClosed[];
}> {
  const target = await updateTarget(deps, input);
  const { manifest, attachedTo, hosts, installed } = target;
  // What the version gives apps' roles more of its tables: shown on the check, given only when allowed.
  const roleTables = (await grantsWiderOnUpdate(deps, { key: input.key, before: installed.document, after: manifest, apps: attachedTo })).map(widerEntry);
  if (!installsLikeAnApp(manifest)) {
    return {
      plan: (await planAddOn(deps, manifest, { attachTo: attachedTo, updating: installed.row.id, ...(installed.row.connectionId === null ? {} : { connectionId: installed.row.connectionId }) })).dto,
      from: target.from,
      to: target.to,
      connectionId: installed.row.connectionId,
      manifest,
      roleTables,
      // A version that keeps no tables has no public side, and closes none.
      publicWider: [],
      tablesClosed: [],
    };
  }
  const connectionId = installed.row.connectionId ?? (await deps.schemaTarget?.resolve?.({ ownsTables: true, attachTo: attachedTo })) ?? null;
  if (connectionId === null) {
    throw new ValidationFailedError(`"${input.key}" needs tables, and this instance has no database connection to create them in. Connect a data source first.`, { code: 'ADD_ON_NO_CONNECTION' });
  }
  const planned = await planAddOn(deps, manifest, { attachTo: attachedTo, hosts, connectionId, warnings: [], updating: installed.row.id });
  const core = deps.core?.() ?? null;
  const names = { ...(planned.dto.names ?? {}), ...(await appTablesRepo(deps.meta).realNames(connectionId, input.key)) };
  const publicWider = core === null ? [] : await core.publicWiderOf({ manifest, connectionId, names });
  const tablesClosed = await tablesClosedBy(deps.meta, { before: installed.document as Manifest | null, after: manifest, connectionId });
  return { plan: planned.dto, from: target.from, to: target.to, connectionId, checksum: planned.checksum, manifest, roleTables, publicWider, tablesClosed };
}

/**
 * Update an installed add-on to a newer staged version, in place: the hosts it
 * is mounted on and the credential it was given survive it.
 *
 * An add-on that keeps tables of its own gets what the version adds to them
 * — new tables, new columns, indexes — and then what it declares beside them,
 * the way an app's update does: what the owner changed (a page, a rule, a
 * role's reach) is kept. While it runs its row says `updating`, so nothing
 * asks its code anything; a stop leaves it so, and the same call finishes.
 */
export async function updateAddOn(deps: AddOnInstallerDeps, input: UpdateAddOnInput): Promise<UpdateAddOnResult> {
  const { key } = input;
  const target = await updateTarget(deps, input);
  const { manifests, from, to, manifest, attachedTo, hosts, resumed } = target;
  // Uploaded bytes the server's operator has not passed: the version that is live stays live. A resumed update already moved.
  if (!resumed) await (deps.packageReviews ?? NO_PACKAGE_REVIEWS).refuseHeld('add-on', key, to);
  const likeApp = installsLikeAnApp(manifest);
  /*
   * WHAT THE VERSION GIVES APPS' ROLES MORE OF ITS TABLES (`appGrants`
   * widened) is the operator's call, as it is on an app's own update: refused
   * before anything moves unless the call allows it.
   */
  // The app whose own install or update brings this version along judges its own roles by its new version, before anything moved.
  const judged = attachedTo.filter((app) => app !== input.except);
  refuseWiderUnlessAllowed(key, from, to, await grantsWiderOnUpdate(deps, { key, before: target.installed.document, after: manifest, apps: judged }), input.roleTables);
  // An add-on installed before its tables were recorded: where it lives is found out now, before the version moves.
  const adopted = await adoptAddOnTables(deps, { installed: target.installed, manifest, prefer: hosts.map((host) => host.connectionId ?? null), connectionId: input.connectionId, actor: input.actor });
  const installed = adopted === target.installed.row.connectionId ? target.installed : { ...target.installed, row: { ...target.installed.row, connectionId: adopted } };
  // …and the tables it would take from roles that reach them today: nobody loses one without the owner being told.
  refuseTablesClosed(`"${key}" ${to}`, await tablesClosedBy(deps.meta, { before: installed.document as Manifest | null, after: manifest, connectionId: installed.row.connectionId }), input.tablesClosed);

  if (!likeApp || input.schema === 'refuse') {
    const { dto: upgradePlan } = likeApp
      ? await planAddOn(deps, manifest, { attachTo: attachedTo, hosts, connectionId: installed.row.connectionId ?? undefined, warnings: [], updating: installed.row.id })
      : // Planned where its tables are known to be; an add-on with none, or not found anywhere, is planned as it always was.
        await planAddOn(deps, manifest, { attachTo: attachedTo, updating: installed.row.id, ...(installed.row.connectionId === null ? {} : { connectionId: installed.row.connectionId }) });
    if (!upgradePlan.installable || upgradePlan.requiresSchemaChange) {
      throw new ValidationFailedError(`"${key}" ${to} cannot be applied to this instance.`, {
        problems: upgradePlan.problems,
        requiresSchemaChange: upgradePlan.requiresSchemaChange,
      });
    }
  }
  if (!likeApp) {
    await manifests.setVersion(installed.row.id, { version: to, document: manifest });
    const plain = deps.core?.() ?? null;
    // The key Adminium makes for each of its tables: written again, so an install from before such keys were filled gets them now.
    if (plain !== null && installed.row.connectionId !== null) await plain.writeRules(manifest, installed.row.connectionId, input.actor.id);
    // A version that keeps no tables has no public side: whatever an earlier one opened is taken back.
    if (plain !== null && installed.row.connectionId !== null && ((installed.document as { publicAccess?: unknown[] } | null)?.publicAccess ?? []).length > 0) {
      await settleHosts(plain, { addOnKey: key, apps: attachedTo, connectionId: installed.row.connectionId, publicAccess: false, actor: input.actor, host: input.host, addOn: null });
      await plain.settleAddOnPublic({ manifest, connectionId: installed.row.connectionId, names: {}, actor: settler(input.actor) });
    }
    // Older directories are pruned only AFTER the upgrade verified, so a failure
    // anywhere above leaves the running version on disk — and, for an upgrade
    // made by an app's update, only once that whole update is done.
    const pruned = input.prune === false ? [] : await pruneOlderVersions(deps, key, to);
    await auditRepo(deps.meta).append({
      actorKind: input.actor.kind ?? 'user',
      actorId: input.actor.id,
      actorLabel: input.actor.label,
      category: 'add-on',
      action: 'add-on.upgraded',
      changes: { after: { key, from, to, pruned, ...(input.via === undefined ? {} : { via: input.via }) } },
    });
    await deps.rebuildRuntime?.();
    return { installed: (await manifests.findById(installed.row.id))!, from, to, pruned };
  }

  const core = deps.core?.() ?? null;
  if (core === null || deps.schemaTarget?.resolve === undefined) {
    throw new ValidationFailedError(`"${key}" keeps tables of its own, which this instance cannot update: nothing that installs an app is wired into the add-on installer here.`, { code: 'ADD_ON_DDL_REQUIRED' });
  }
  const connectionId = installed.row.connectionId ?? (await deps.schemaTarget.resolve({ ownsTables: true, attachTo: attachedTo }));
  if (connectionId === null) {
    throw new ValidationFailedError(`"${key}" needs tables, and this instance has no database connection to create them in. Connect a data source first.`, { code: 'ADD_ON_NO_CONNECTION' });
  }
  const planned = await planAddOn(deps, manifest, { attachTo: attachedTo, hosts, connectionId, warnings: [], updating: installed.row.id });
  refuseUnlessInstallable(key, planned.dto, 'updated');
  if (input.planChecksum !== undefined && planned.checksum !== undefined && input.planChecksum !== planned.checksum) {
    throw new AppError(409, 'SCHEMA_DRIFT', `The database changed since "${key}" was checked. Check again, then update.`, { addOn: key, connectionId });
  }
  await refuseUnlessMayOpen(input.actor, input.publicAccess, key);
  /*
   * WHAT THE VERSION WOULD WIDEN FOR THE KEYS ALREADY USING ITS ENDPOINTS is
   * the operator's call too: refused before anything moves unless allowed.
   */
  const names = { ...(planned.dto.names ?? {}), ...(await appTablesRepo(deps.meta).realNames(connectionId, key)) };
  const wider = await core.publicWiderOf({ manifest, connectionId, names });
  refusePublicWider(`"${key}" ${to}`, wider, input.publicWider, (await input.actor.can?.(PERMISSIONS.apiKeysManage)) === true);

  const records = appTablesRepo(deps.meta);
  const who: InstallActor = {
    id: input.actor.id,
    label: input.actor.label,
    kind: input.actor.kind,
    superAdmin: input.actor.superAdmin ?? (() => Promise.resolve(false)),
    can: input.actor.can ?? (() => Promise.resolve(true)),
  };
  const where: InstallHost = input.host ?? { log: { info: () => undefined, warn: () => undefined } };
  let stage: 'tables' | 'writers' | 'seeds' | 'data' | 'finish' = 'tables';
  const created: string[] = [];
  let reused: string[] = [];
  let written: Readonly<Record<string, unknown>> = {};
  let pruned: string[] = [];
  const before = installed.row.status;
  const hadBefore = new Set(((installed.document as { requiredSchema?: { tables?: { ref?: unknown }[] } } | null)?.requiredSchema?.tables ?? []).map((table) => table.ref));
  const broughtByThisVersion = new Set((manifest.requiredSchema?.tables ?? []).map((table) => table.ref).filter((ref) => !hadBefore.has(ref)));

  const work = async (): Promise<void> => {
    if (installed.row.connectionId === null) {
      // Kept for the server until now, it becomes the install of the database its tables are on.
      if (installed.row.scopeKey === SERVER_SCOPE && !addOnIsServerWide(manifest)) {
        if ((await manifests.findInScope(key, connectionId)) !== null) {
          throw new ConflictError(`"${key}" is installed on that database already. Update that copy, or uninstall one of the two first.`);
        }
        await manifests.moveToDatabase(installed.row.id, connectionId);
      } else await manifests.setConnection(installed.row.id, connectionId);
    }
    await records.attach(connectionId, key, installed.row.id);
    const checked = await core.checkedPlan(key, manifest, connectionId, 'updated', input.planChecksum, installed.row.id);
    const pending = new Map<string, string>();
    const prefix = manifest.requiredSchema?.prefixed === true ? prefixFor(key) : null;
    const applied = await core.applyTables(
      checked,
      manifest,
      connectionId,
      { superAdmin: await who.superAdmin(), createdBy: input.actor.id },
      {
        afterRenames: async () => {
          for (const [ref, id] of await core.recordTables({ key, manifest, rowId: installed.row.id, connectionId, checked, prefix })) pending.set(ref, id);
        },
        onCreated: async (ref) => {
          created.push(ref);
          const id = pending.get(ref);
          if (id !== undefined) await records.setState(id, 'created');
        },
      },
    );
    reused = applied.reused;
    stage = 'writers';
    written =
      (await core.writePages(who, where, manifest, installed.row.id, connectionId, input.actor.id, true, checked.plan.names ?? {}, true, consentOf(input.publicAccess), false, true, undefined, new Map(wider.map((entry) => [entry.ref, entry.reasons])))) ?? {};
    /*
     * Starting rows only for the tables THIS version brings: a table the
     * version before already had is the owner's by now, empty or not. Read
     * from what the row still says is installed — the version moves last —
     * so an update that stopped and is taken up again answers the same. The
     * settings row only while its table holds none.
     */
    stage = 'seeds';
    if ((manifest.seeds ?? []).length > 0 || manifest.addOn.settingsTable !== undefined) {
      const seeded = await core.writeSeeds({
        actor: who,
        manifest,
        connectionId,
        names: checked.plan.names ?? {},
        readFile: async (path) => (await deps.store.readVerifiedFile(key, to, path)).bytes,
        only: broughtByThisVersion,
      });
      written = { ...written, seeds: seeded.written, seedsKept: seeded.kept };
    }
    // Its stored pages move to the format this version writes, before the version does: a stop is taken up again.
    stage = 'data';
    await deps.movePages?.({ id: installed.row.id, key, connectionId, manifest }, { id: input.actor.id, label: input.actor.label, kind: input.actor.kind });
    // What it works out that the version before did not, written down while the version before is still known.
    await core.workedOut.due({ installId: installed.row.id, key, before: installed.document, after: manifest });
    // The version moves last: everything it needs is there, and until now a stop could be taken up from the top.
    stage = 'finish';
    await manifests.setVersion(installed.row.id, { version: to, document: manifest });
    pruned = input.prune === false ? [] : await pruneOlderVersions(deps, key, to);
    await manifests.setStatus(installed.row.id, 'installed');
    await deps.rebuildRuntime?.();
    try {
      const documents = await core.makeDocuments(manifest, connectionId, input.actor.id);
      if (documents !== undefined) written = { ...written, documents };
    } catch (error) {
      where.log.warn({ err: error, addOn: key }, 'the add-on is updated, but its document profiles were not brought up to date');
    }
    // Its reviews' totals, from the published reviews. Never what stops an update.
    try {
      await deps.recountReviews?.(connectionId, key);
    } catch (error) {
      where.log.warn({ err: error, addOn: key }, 'the add-on is updated, but its reviews\' totals were not worked out again');
    }
  };

  // Other processes read the row: from here until the end nothing asks this add-on's code anything.
  await manifests.setStatus(installed.row.id, 'updating');
  try {
    // Code that decides inside a save waits for the saves in flight, and none starts while its tables change.
    const deciding = decides(manifest) || (isAddOnManifest(installed.document as never) && decides(installed.document as AddOnManifest));
    if (deciding) await deciderGate(key).write(work, { mark: false });
    else await work();
  } catch (error) {
    // The saves in flight did not finish in time: nothing moved, so the row goes back to what it said.
    if (error instanceof ConflictError && error.code === 'WRITE_CONFLICT') {
      if (!resumed) await manifests.setStatus(installed.row.id, before as 'installed');
      throw error;
    }
    await auditRepo(deps.meta).append({
      actorKind: input.actor.kind ?? 'user',
      actorId: input.actor.id,
      actorLabel: input.actor.label,
      category: 'add-on',
      action: 'add-on.update-failed',
      changes: { after: { key, from, to, connectionId, stage, created } },
    });
    throw new AppError(
      409,
      'ADD_ON_UPDATE_INCOMPLETE',
      `"${key}" was not updated completely: it stopped at the ${stage} stage. Nothing was undone; update it again to finish.`,
      { addOn: key, stage, from, to, created, cause: error instanceof AppError ? { code: error.code, message: error.message } : { message: error instanceof Error ? error.message : String(error) } },
    );
  }

  // For the rows already there, with the saves let back in: each works out its own row, and the fill the others.
  await core.workedOut.fill(installed.row.id);
  await auditRepo(deps.meta).append({
    actorKind: input.actor.kind ?? 'user',
    actorId: input.actor.id,
    actorLabel: input.actor.label,
    category: 'add-on',
    action: 'add-on.upgraded',
    changes: { after: { key, from, to, pruned, connectionId, created, ...(resumed ? { resumed: true } : {}), ...(input.via === undefined ? {} : { via: input.via }) } },
  });
  /*
   * Its public side, now the version is the one installed: what it dropped
   * leaves every app's key and its own link key whoever updates it; what it
   * adds goes on an app's key only on the caller's say. Then the endpoints it
   * no longer declares go.
   */
  /*
   * Every app it is attached to, whether or not either version says it has a
   * public side (the cost of asking is a read). Inside an app's own update
   * nobody said any app may gain anything, so every one of them — the app
   * that is updating too, which gives its own key what it allows a moment
   * later — is only ever narrowed here.
   */
  const byCaller = input.settle === 'caller';
  const settled = await settleHosts(core, { addOnKey: key, apps: attachedTo, connectionId, publicAccess: byCaller ? false : input.publicAccess, actor: input.actor, host: input.host });
  const hadPublic = ((installed.document as { publicAccess?: unknown[] } | null)?.publicAccess ?? []).length > 0;
  const hasPublic = (manifest.publicAccess ?? []).length > 0 || hadPublic;
  if (hasPublic || saysSomething(settled)) written = { ...written, publicAccessByApp: settled };
  const realNames = await records.realNames(connectionId, key);
  const removed = await core.settleAddOnPublic({ manifest, connectionId, names: realNames, actor: settler(input.actor) });
  if (hasPublic || removed.removed.length + removed.kept.length > 0) written = { ...written, publicAccessRemoved: removed };
  return { installed: (await manifests.findById(installed.row.id))!, from, to, pruned, connectionId, created, reused, written };
}

/**
 * The old upgrade door: a newer version in place, and never a change to a
 * table. A version that would change one is refused; `updateAddOn` applies it.
 */
export async function upgradeAddOn(deps: AddOnInstallerDeps, input: Omit<UpdateAddOnInput, 'schema' | 'planChecksum' | 'host'>): Promise<{ installed: InstalledManifest; from: string; to: string; pruned: string[] }> {
  const { installed, from, to, pruned } = await updateAddOn(deps, { ...input, schema: 'refuse' });
  return { installed, from, to, pruned };
}

/**
 * WHERE AN ADD-ON INSTALLED BEFORE ITS TABLES WERE RECORDED LIVES.
 *
 * The add-ons released before made their tables and wrote down neither the
 * database nor the tables. The first time one is updated or connected to an
 * app, that is found out — by looking, never at boot: the database that holds
 * every table it declares, under their plain names. One such database: it is
 * written on the add-on's row, and each table recorded as one the add-on
 * found and took (nothing proves it made them, so nothing ever offers to drop
 * them). Several: the person is asked which (`ADD_ON_SCHEMA_CONNECTION`), and
 * `connectionId` is the answer. None: nothing is recorded.
 *
 * Answers the database, or null. An add-on that already has both, or keeps
 * no tables, is answered at once and asked nothing.
 */
export async function adoptAddOnTables(
  deps: AddOnInstallerDeps,
  input: { installed: InstalledManifest; manifest: AddOnManifest; prefer: readonly (string | null)[]; connectionId?: string | undefined; actor: Actor },
): Promise<string | null> {
  const { installed, manifest } = input;
  const key = installed.row.manifestKey;
  const tables = (manifest.requiredSchema?.tables ?? []).map((table) => table.ref);
  if (tables.length === 0) return installed.row.connectionId;
  const records = appTablesRepo(deps.meta);
  if (installed.row.connectionId !== null && (await records.forInstall(installed.row.connectionId, key)).length > 0) return installed.row.connectionId;
  if (deps.schemaTarget?.holders === undefined) return installed.row.connectionId;
  if (manifest.requiredSchema?.prefixed === true) {
    /*
     * A version under its own prefix of an add-on whose earlier version kept
     * plain names and was installed before tables were recorded: nothing says
     * its rows are in those plain tables, so the update would make empty
     * prefixed ones beside them and read those. Adminium moves no rows and
     * renames no table of an add-on's, so such an update is refused, by the
     * names of the tables it would leave behind.
     */
    const before = installed.document as { requiredSchema?: { prefixed?: unknown; tables?: { ref?: unknown }[] } } | null;
    const bare = before?.requiredSchema?.prefixed === true ? [] : (before?.requiredSchema?.tables ?? []).map((table) => table.ref).filter((ref): ref is string => typeof ref === 'string');
    if (bare.length > 0) {
      const prefer = [...new Set([installed.row.connectionId, ...input.prefer].filter((id): id is string => id !== null))];
      const holders = await deps.schemaTarget.holders(bare, prefer);
      if (holders.length > 0) {
        throw new AppError(
          409,
          'ADD_ON_BARE_TABLES',
          `"${key}" keeps its rows in ${bare.join(', ')}, and version ${manifest.version} keeps its tables under its own prefix. ` +
            'Adminium does not move rows or rename an add-on\'s tables, so this update would leave them behind: keep the version you have.',
          { tables: bare, connections: holders },
        );
      }
    }
    // An add-on that keeps its tables under its own prefix was recorded at its install; there is nothing to look for.
    return installed.row.connectionId;
  }

  const prefer = [...new Set([installed.row.connectionId, ...input.prefer].filter((id): id is string => id !== null))];
  const holders = await deps.schemaTarget.holders(tables, prefer);
  if (holders.length === 0) return installed.row.connectionId;
  const chosen = holders.length === 1 ? holders[0] : holders.find((holder) => holder.id === (input.connectionId ?? installed.row.connectionId));
  if (chosen === undefined) {
    throw new AppError(409, 'ADD_ON_SCHEMA_CONNECTION', `More than one database holds the tables of "${key}". Choose the one it uses.`, { connections: holders });
  }
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  if (installed.row.connectionId !== chosen.id) await manifests.setConnection(installed.row.id, chosen.id);
  for (const ref of tables) {
    await records.record({ appKey: key, manifestId: installed.row.id, connectionId: chosen.id, ref, tableName: ref, owned: false, state: 'adopted', prefix: null });
  }
  await auditRepo(deps.meta).append({
    actorKind: input.actor.kind ?? 'user',
    actorId: input.actor.id,
    actorLabel: input.actor.label,
    category: 'add-on',
    action: 'add-on.connection-recorded',
    changes: { after: { key, connectionId: chosen.id, tables } },
  });
  return chosen.id;
}

/** Remove the versions of `key` on disk older than `keep`; the ones removed. */
export async function pruneOlderVersions(deps: Pick<AddOnInstallerDeps, 'store' | 'meta' | 'credentialCrypto'>, key: string, keep: string): Promise<string[]> {
  const pruned: string[] = [];
  // A version an install still names stays: an update of every copy moves them one at a time.
  const named = new Set((await manifestsRepo(deps.meta, deps.credentialCrypto).listByKey(key)).map((one) => one.row.version));
  for (const old of await deps.store.versions(key)) {
    if (compareSemver(old, keep) >= 0 || named.has(old)) continue;
    await deps.store.removeVersion(key, old);
    pruned.push(old);
  }
  return pruned;
}

/**
 * Mount an installed add-on on one more host, or switch it back on there.
 * Idempotent: attached and on already is no change.
 */
export async function attachAddOn(
  deps: AddOnInstallerDeps,
  input: {
    key: string;
    host: string;
    hostApp?: HostApp | undefined;
    actor: Actor;
    via?: string;
    /** See {@link adoptAddOnTables}. Also the database whose install of the add-on and of the host are meant. */ connectionId?: string | undefined;
    /** The add-on's install, when the key has several. */
    installId?: string | undefined;
    /** Whether the app's key may gain the add-on's public entries. Nothing is given when absent. */
    publicAccess?: boolean | undefined;
    /** `caller`: an app's own install or update is attaching it and settles its own key a moment later. */
    settle?: 'caller' | undefined;
  },
): Promise<{ installed: InstalledManifest; change: 'attached' | 'enabled' | null; publicAccess?: SettledByApp[string] | undefined }> {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const installed = await resolveInstall(manifests, input.key, { installId: input.installId, connectionId: input.installId === undefined ? input.connectionId : undefined }, { kind: 'add-on' });
  if (installed === null || installed.row.kind !== 'add-on') throw new NotFoundError(`"${input.key}" is not installed${input.connectionId === undefined ? '' : ' on that database'}.`);
  /*
   * AN ATTACHMENT JOINS TWO INSTALLS ON ONE DATABASE. The host is its install
   * on the add-on's database; only a server-wide add-on may attach to an
   * install on any database (the one named, else the host's first install).
   */
  const serverWide = installed.row.scopeKey === SERVER_SCOPE;
  const hostDatabase = serverWide ? (input.connectionId ?? null) : installed.row.scopeKey;
  const hostCopies = (await manifests.listByKey(input.host)).filter((one) => one.row.kind === 'app');
  const hostInstall =
    input.host === DASHBOARD_HOST
      ? null
      : hostDatabase === null
        ? (hostCopies.find((one) => one.row.instanceSlug === '') ?? null)
        : (hostCopies.find((one) => one.row.scopeKey === hostDatabase) ?? null);
  if (input.host !== DASHBOARD_HOST && hostInstall === null && hostCopies.length > 0 && input.hostApp === undefined) {
    throw new ValidationFailedError(`"${input.host}" is not installed on the database this ${installed.document === null ? 'add-on' : 'add-on'} is for. An add-on attaches to an app on its own database.`, {
      code: 'ADD_ON_OTHER_DATABASE',
    });
  }
  const target = { key: input.host, hostInstall: hostInstall?.row.id ?? '' };
  const hosts = await hostsFor(deps, [input.host], input.hostApp === undefined ? [] : [input.hostApp], hostInstall?.row.scopeKey ?? hostDatabase);
  const host = hosts[0]!;
  // A host is the dashboard or an app this server has; a link to a key
  // nothing answers to would wait there for whatever is installed under it.
  if (host.key !== DASHBOARD_HOST && host.tables === null) {
    throw new NotFoundError(`"${input.host}" is not an app installed here.`);
  }
  const { manifest } = parseAddOnDocument(installed.document, input.key, hosts, 'installed');
  const problems = hostProblems(manifest, hosts);
  refuseUnlessInstallable(input.key, { problems, installable: problems.length === 0 }, 'attached');

  // Installed before its tables were recorded: where it lives is found out now, starting with this app's database.
  await adoptAddOnTables(deps, { installed, manifest, prefer: [host.connectionId ?? null], connectionId: input.connectionId, actor: input.actor });

  /*
   * ATTACHING CREATES NOTHING. An add-on whose tables live in another app's
   * database would be mounted on a host where its tables are not; say so
   * rather than let its first write fail.
   */
  if ((manifest.requiredSchema?.tables ?? []).length > 0 && host.connectionId !== null) {
    const { plan } = await planAddOn(deps, manifest, { attachTo: [input.host], connectionId: host.connectionId });
    if (plan.create.length > 0) {
      throw new ValidationFailedError(
        `${manifest.name}’s tables are not in the database "${input.host}" reads, so it cannot be connected ` +
          'to it. Install it against that database instead.',
        { code: 'ADD_ON_OTHER_DATABASE', missing: plan.create.map((t) => t.ref) },
      );
    }
  }

  const existing = installed.attachments.find((a) => a.attachedTo === input.host && a.hostInstall === target.hostInstall);
  let change: 'attached' | 'enabled' | null = null;
  if (existing === undefined) {
    await manifests.attach(installed.row.id, target);
    change = 'attached';
  } else if (existing.disabledAt !== null) {
    await manifests.setAttachmentEnabled(installed.row.id, target, true);
    change = 'enabled';
  }
  if (change !== null) {
    await auditRepo(deps.meta).append({
      actorKind: 'user',
      actorId: input.actor.id,
      actorLabel: input.actor.label,
      category: 'add-on',
      action: change === 'attached' ? 'add-on.attached' : 'add-on.enabled',
      changes: {
        after: { key: input.key, installId: installed.row.id, attachedTo: input.host, hostInstall: target.hostInstall, ...(input.via === undefined ? {} : { via: input.via }) },
      },
    });
    await deps.rebuildRuntime?.();
  }
  const after = (await manifests.findById(installed.row.id))!;
  // The app's key: asked again on an attach that changed nothing, so the say can be given later.
  const core = deps.core?.() ?? null;
  const where = after.row.connectionId;
  if (input.settle !== 'caller' && core !== null && where !== null && input.host !== DASHBOARD_HOST) {
    const settled = await settleHosts(core, { addOnKey: input.key, apps: [input.host], connectionId: where, publicAccess: input.publicAccess, actor: input.actor });
    if ((manifest.publicAccess ?? []).length > 0 || saysSomething(settled)) return { installed: after, change, publicAccess: settled[input.host] };
  }
  return { installed: after, change };
}
