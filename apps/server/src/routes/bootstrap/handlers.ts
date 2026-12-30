// SPDX-License-Identifier: MIT
/**
 * `GET /api/v1/bootstrap` handler — deliberately thin: one query per
 * concern, no fan-out beyond what the shell needs on a cold load.
 *
 * - session user + role slugs via the existing auth plumbing;
 * - preference axes resolved server-side (`userPrefsRepo.resolve`);
 * - nav tree from enabled `adminium_pages` rows bucketed into the five fixed
 *   groups (rows land in M4 Wave B generation — an empty tree is valid);
 * - `version` (server build) + `configVersion` (max page `updatedAt`) so the
 *   client can drop stale caches on WS `config-changed`.
 * - nav rows are permission-filtered server-side: non-super-admins only see
 * pages their roles hold a `page:<id>:view` grant for — the same grant `GET
 * /pages/:pageId` enforces, so the nav never links to a 403.
 * - `llm.enabled` mirrors the provider config: true once an admin has set
 * `llm.provider` in Settings → AI, the same check `resolveProviderClient`
 * makes before a direct run.
 */
import { mayKeep, offlinePagesOn } from '../../offline/switch.js';
import { visibleWorkspaces } from '../../workspaces/visibility.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { keyedFallback, labelEdits, type LabelEdits, labelIn, NO_EDITS, packageScope } from '../../i18n/label-for.js';
import type { FastifyRequest } from 'fastify';
import {
  inIdOrder,
  pagesRepo,
  readBool,
  readJson,
  rolesRepo,
  settingsRepo,
  SYSTEM_ACTION_KEYS,
  userPrefsRepo,
  type MetaDb,
  type PageNavRow,
  type SystemActionKey,
  type User,
} from '@adminium/meta';
import { DEFAULT_NAV_GROUP } from '@adminium/add-on-contracts';
import { addOnManifestSchema, isSidePath, navLinkSchema, type AddOnManifest, type NavLink, type NavLinkScreen } from '@adminium/manifest';

import { appsSwitchedOn, mayOpenAddOnPage, pagesAreGated, pagesOnDashboard } from '../../add-ons/page-gate.js';

import { screensOnlyError } from '../../apps/screens-only.js';
import { UnauthorizedError } from '../../errors.js';
import { addOnSettingsGrantHeld } from '../../rbac/add-on-grant.js';
import { loadAppParts, partIsOn, partsOfOwner } from '../../rbac/app-parts.js';
import { parseGrant, PERMISSIONS } from '../../rbac/permissions.js';
import { studioConfig } from '../../ai-studio/config.js';
import { getPrincipal } from '../../rbac/principal.js';
import { grantKeyOf, installsOf } from '../../installs/resolve.js';
import { installReachOf } from '../../installs/reach.js';
import { SUPER_ADMIN_SLUG, type PermissionSet } from '../../rbac/resolver.js';
import { MAPS_OFF } from '../../geo/map-policy.js';
import type { AuthContext } from '../../plugins/auth.js';
import { csrfSigningKey, issueCsrfToken } from '../../security/csrf.js';
import { toUserView } from '../auth/handlers.js';
import { APP_VERSION } from '../../version.js';
import { YOUR_DATABASE_STATUS } from '../../project/your-database-state.js';
import { YOURS_KEY } from '../../connections/no-app-tables.js';
import { textAppGrants } from '../../sms/threads/permission.js';
import { legalAppGrants } from '../../rbac/permissions.js';
import { resolveLabel, SURFACES_URL_ROOT, type HostedSurface } from '../../cli/surfaces-root.js';
import { hiddenNavRows } from './nav-requires.js';
import {
  addressForMount,
  addressKey,
  appNameOf,
  appNameOverrideOf,
  availabilityOf,
  instancesOf,
  staffPlacementOf,
  type SurfaceSettings,
  NO_SURFACE_SETTINGS,
} from '../../surfaces/settings.js';
import {
  NAV_GROUP_KEYS,
  type BootstrapAddOnGroup,
  type BootstrapAddOnNav,
  type BootstrapAddOnPage,
  type BootstrapAppSection,
  type BootstrapHostedApp,
  type BootstrapNavItem,
  type BootstrapNavTree,
  type BootstrapReply,
  type BootstrapUnavailableApp,
  type NavGroupKey,
} from './schema.js';

function principal(request: FastifyRequest): User {
  if (request.user === null) throw new UnauthorizedError('UNAUTHENTICATED');
  return request.user;
}

/**
 * The -item-4 token for this request's session. `requireAuth` guarantees a
 * session here — an API-key principal never reaches this handler — so there is
 * no null case to model on the wire. The key is derived per call rather than
 * cached on `AuthContext`: HKDF is microseconds and this runs once per cold
 * load, which is cheaper than another field to keep in sync.
 */
function csrfTokenFor(ctx: AuthContext, request: FastifyRequest): string {
  const sessionId = request.session?.id;
  if (sessionId === undefined) throw new UnauthorizedError('UNAUTHENTICATED');
  return issueCsrfToken(csrfSigningKey(ctx.env.ADMINIUM_SECRET), sessionId);
}

/**
 * Every `system:` action the session holds, as meta's dotted keys — through
 * `request.can`, so the answer is the one the route guards will give
 * (super-admin bypass included) rather than a second reading of the matrix.
 * The set is resolved once per request, so this is N set lookups, not N
 * queries. Empty on a harness mounted without the rbac plugin, the same honest
 * default `assistant.allowed` takes.
 */
async function heldSystemActions(request: FastifyRequest): Promise<SystemActionKey[]> {
  if (typeof request.can !== 'function') return [];
  const held: SystemActionKey[] = [];
  for (const key of SYSTEM_ACTION_KEYS) {
    const [area, verb] = key.split('.') as [string, string];
    if (await request.can(`system:${area}:${verb}`)) held.push(key);
  }
  return held;
}

/**
 * Whether a permission set could bring a file in to some table of one of
 * `writable`: the connections that are neither paused nor read-only. A Super
 * Admin can once there is one; anybody else needs a table grant whose action
 * is `import` (or every action) on one of them, by name or by a wildcard.
 *
 * Read off the resolved grants, so a table of a part that is off, which the
 * resolver leaves nobody a write on, is not counted either. It asks no
 * database and reads no schema: the route judges the table chosen.
 */
export function canImportSomewhere(set: Pick<PermissionSet, 'superAdmin' | 'grants'>, writable: ReadonlySet<string>): boolean {
  if (writable.size === 0) return false;
  if (set.superAdmin) return true;
  for (const grant of set.grants) {
    const parsed = parseGrant(grant);
    if (parsed === null || parsed.kind !== 'table') continue;
    if (parsed.action !== 'import' && parsed.action !== '*') continue;
    if (parsed.connectionId === '*' || writable.has(parsed.connectionId)) return true;
  }
  return false;
}

/**
 * Whether a permission set could take a file out of some table of one of
 * `live`: the connections that are not paused (a read-only one exports fine).
 * A Super Admin can, and so can a holder of `system:exports:manage`, whose page
 * lists everyone's exports; anybody else needs a table grant whose action is
 * `export` (or every action) on one of them, by name or by a wildcard. The
 * rail offers "Data exports" unless this is false (V28: a helper with no
 * export right saw it). Read off the resolved grants, like `canImportSomewhere`.
 */
export function canExportSomewhere(set: Pick<PermissionSet, 'superAdmin' | 'grants'>, live: ReadonlySet<string>): boolean {
  if (set.superAdmin) return true;
  for (const grant of set.grants) {
    const parsed = parseGrant(grant);
    if (parsed === null) continue;
    if (parsed.kind === 'system' && parsed.area === 'exports' && parsed.verb === 'manage') return true;
    if (parsed.kind !== 'table') continue;
    if (parsed.action !== 'export' && parsed.action !== '*') continue;
    if (parsed.connectionId === '*' || live.has(parsed.connectionId)) return true;
  }
  return false;
}

/**
 * Buckets page rows into the five fixed groups; empty groups are omitted.
 * `connections` (id → name + currency) annotates every item with its owning
 * connection so multi-connection sidebars can label generated groups
 * unambiguously and money cells format in the connection's own currency;
 * with zero/one connection clients render flat.
 *
 * `hidden` carries the enabled rows with NO group (follow-up): Studio's
 * "Hide from sidebar" and the generated cascade-child default both project
 * to a null `nav_group`, and the client still needs these pages — for
 * `/p/<slug>` URLs, palette landings, and record-page related-tab specs
 * and cross-links. Disabled rows appear in neither list.
 *
 * `paused` is the THIRD bucket (meta wave 0019): every page of a connection an
 * operator paused, whatever its group. It is separate from `hidden` rather
 * than folded into it because the two lists answer different questions and
 * only one of them is a listing.
 *
 *   nav     — what the sidebar draws.
 *   hidden  — not drawn, but still ENUMERABLE: the palette skips it, yet
 *             record-page related tabs read its column specs and cross-link
 *             to its slugs. A hidden page is a live page you cannot see.
 *   paused  — enumerable by NOTHING. A paused source is off, so its pages
 *             must not appear in the rail, be offered by the palette, or be
 *             linked to from another page's related tab.
 *
 * They still travel to the client, and that is the point of the bucket: a
 * bookmark or an already-open tab pointed at `/p/<slug>` resolves through this
 * list alone and lands on "This connection is paused" instead of a 404, which
 * is the difference between an explanation and a mystery.
 *
 * `pausedConnectionIds` is passed in rather than read here because this
 * function takes rows, not a database.
 */
/** What a nav item needs from its owning connection row. */
export interface NavConnection {
  name: string;
  currency: string | null;
}

/**
 * The title a page is listed under: a manifest page's translation into the
 * reader's language while the operator has not renamed it, else
 * the stored title.
 */
export function navTitleOf(row: Pick<PageNavRow, 'title' | 'manifestTitle'>, locale: string): string {
  const manifest = row.manifestTitle;
  if (manifest === null || manifest === undefined || row.title !== manifest.from) return row.title;
  return manifest.titles[bcp47(locale)] ?? languageMatch(manifest.titles, locale) ?? row.title;
}

/** Another region of the reader's language, when their exact tag is absent. */
function languageMatch(titles: Readonly<Record<string, string>>, locale: string): string | undefined {
  const language = bcp47(locale).split('-')[0]!.toLowerCase();
  for (const [tag, text] of Object.entries(titles)) {
    if (tag.split('-')[0]!.toLowerCase() === language) return text;
  }
  return undefined;
}

export function buildNavTree(
  rows: readonly PageNavRow[],
  connections: ReadonlyMap<string, NavConnection> = new Map(),
  pausedConnectionIds: ReadonlySet<string> = new Set(),
  /** The reader's locale, either spelling; picks a manifest page's translated title. */
  locale: string = 'en-US',
  /** Keys of apps an operator switched off. */
  disabledApps: ReadonlySet<string> = new Set(),
  /** Keys of the installed, switched-on apps — and add-ons — with a section: their pages go there. */
  sectionApps: ReadonlySet<string> = new Set(),
  /** Which of those keys are add-ons: a page of one says so, and names no app. */
  addOnKeys: ReadonlySet<string> = new Set(),
): {
  nav: BootstrapNavTree;
  hidden: BootstrapNavItem[];
  paused: BootstrapNavItem[];
  disabledApp: BootstrapNavItem[];
  /** App key → its pages, each with the group its manifest named (null: none). */
  appItems: Map<string, { group: string | null; item: BootstrapNavItem }[]>;
  configVersion: number;
} {
  let configVersion = 0;
  const buckets = new Map<NavGroupKey, BootstrapNavItem[]>();
  const hidden: BootstrapNavItem[] = [];
  const paused: BootstrapNavItem[] = [];
  const disabledApp: BootstrapNavItem[] = [];
  const appItems = new Map<string, { group: string | null; item: BootstrapNavItem }[]>();

  for (const row of rows) {
    // Every page row advances the config stamp, nav-visible or not.
    if (row.updatedAt > configVersion) configVersion = row.updatedAt;
    if (!readBool(row.isEnabled)) continue;
    const item: BootstrapNavItem = {
      pageId: row.id,
      slug: row.slug,
      labelKey: `nav.${row.slug}`,
      fallback: navTitleOf(row, locale),
      icon: row.icon ?? 'file',
      order: row.navOrder,
      connectionId: row.connectionId,
      connectionName:
        row.connectionId === null ? null : (connections.get(row.connectionId)?.name ?? null),
      currency: row.connectionId === null ? null : (connections.get(row.connectionId)?.currency ?? null),
      sourceTable: row.sourceTable,
      appKey: row.appKey != null && addOnKeys.has(row.appKey) ? null : (row.appKey ?? null),
      addOnKey: row.appKey != null && addOnKeys.has(row.appKey) ? row.appKey : null,
      // Kept off the sidebar by its app: listed with the section, drawn by nothing in the rail.
      ...(row.appOffRail === true ? { offRail: true as const } : {}),
      ...(row.board === true ? { board: true as const } : {}),
      // Kept in the Analytics place (its Boards, or its Overview) rather than in the rail.
      ...(row.place == null ? {} : { place: row.place }),
    };
    // A switched-off app's pages are off too, whatever their connection.
    if (row.appKey != null && disabledApps.has(row.appKey)) {
      disabledApp.push(item);
      continue;
    }
    // The pause outranks the group: a paused page is not hidden, it is off.
    if (row.connectionId !== null && pausedConnectionIds.has(row.connectionId)) {
      paused.push(item);
      continue;
    }
    // An installed app's page lives in the app's own section, wherever its
    // row was filed — an operator's edit included.
    if (row.appKey != null && sectionApps.has(row.appKey)) {
      const list = appItems.get(row.appKey) ?? [];
      list.push({ group: row.appGroup ?? null, item });
      appItems.set(row.appKey, list);
      continue;
    }
    const group = (NAV_GROUP_KEYS as readonly string[]).includes(row.navGroup ?? '')
      ? (row.navGroup as NavGroupKey)
      : null;
    // A board kept in the Analytics place is opened from there, whatever group its row was filed in.
    if (group === null || row.place != null) {
      hidden.push(item);
      continue;
    }
    const items = buckets.get(group) ?? [];
    items.push(item);
    buckets.set(group, items);
  }

  const groups = NAV_GROUP_KEYS.flatMap((key) => {
    const items = buckets.get(key);
    if (items === undefined || items.length === 0) return [];
    items.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
    return [{ key, items }];
  });
  hidden.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  paused.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  disabledApp.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

  return { nav: { groups }, hidden, paused, disabledApp, appItems, configVersion };
}

/**
 * App key → the slugs of its pages whose feature is unmet here, each with the
 * feature and the add-ons it still needs. A feature is met when every add-on
 * it requires is installed, attached to the app and switched on there.
 */

/** A workspace tile's letters: the first of its first two words, else its first two. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word.length > 0);
  const letters = words.length >= 2 ? `${[...words[0]!][0]!}${[...words[1]!][0]!}` : [...(words[0] ?? '?')].slice(0, 2).join('');
  return letters.toLocaleUpperCase();
}

export async function unmetFeaturePages(
  ctx: { meta: MetaDb },
  apps: readonly { manifestKey: string; manifest: unknown; id?: string; address?: string }[],
): Promise<Map<string, Map<string, { feature: string; needs: string[] }>>> {
  const out = new Map<string, Map<string, { feature: string; needs: string[] }>>();
  for (const app of apps) {
    const document = readJson<{
      addOns?: { features?: { id?: unknown; requires?: unknown }[] };
      pages?: { ref?: unknown; feature?: unknown }[];
    } | null>(app.manifest);
    const pages = (document?.pages ?? []).filter(
      (page): page is { ref: string; feature: string } => typeof page.ref === 'string' && typeof page.feature === 'string',
    );
    if (pages.length === 0) continue;
    const attached = new Set(
      (
        await ctx.meta.db
          .selectFrom('adminium_manifest_attachments as a')
          .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
          .select('m.manifestKey as key')
          .where('a.attachedTo', '=', app.manifestKey)
          // The add-ons attached to THIS install: each copy of an app on its own database has its own.
          .where((eb) => (app.id === undefined ? eb.val(true) : eb('a.hostInstall', '=', app.id)))
          .where('a.disabledAt', 'is', null)
          .where('m.kind', '=', 'add-on')
          .where('m.status', '=', 'installed')
          .execute()
      ).map((row: { key: string }) => row.key),
    );
    const slugs = new Map<string, { feature: string; needs: string[] }>();
    for (const page of pages) {
      const feature = (document?.addOns?.features ?? []).find((candidate) => candidate.id === page.feature);
      const requires = Array.isArray(feature?.requires) ? feature.requires.filter((key): key is string => typeof key === 'string') : [];
      // A feature the manifest does not describe is not one this server can
      // judge met; the page is withheld rather than shown working.
      const needs = feature === undefined ? [page.feature] : requires.filter((key) => !attached.has(key));
      if (needs.length > 0) slugs.set(page.ref, { feature: page.feature, needs });
    }
    if (slugs.size > 0) out.set(app.address ?? app.manifestKey, slugs);
  }
  return out;
}

/*
 * The two manifest reads below sort ids alone and fetch the documents after:
 * a sort that carries the manifests fails on MySQL once one document is
 * larger than its sort buffer (`inIdOrder`), and this route runs on every
 * dashboard load.
 */

/**
 * The add-ons whose pages are on the dashboard (`pagesOnDashboard`): switched
 * on for it, or, made for certain apps only, switched on for one of them
 * while it is installed. By key, with their manifests.
 */
export async function dashboardAddOnManifests(
  meta: MetaDb,
): Promise<{ id: string; manifestKey: string; version: string; manifest: unknown; connectionId: string | null; address: string }[]> {
  const attachments = await meta.db
    .selectFrom('adminium_manifest_attachments as a')
    .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
    .select(['m.id as id', 'm.manifestKey as key', 'a.attachedTo as attachedTo', 'a.disabledAt as disabledAt'])
    .where('m.kind', '=', 'add-on')
    .where('m.status', '=', 'installed')
    .execute();
  if (attachments.length === 0) return [];
  const appsOn = await appsSwitchedOn(meta);
  const byId = new Map<string, { key: string; attachments: { attachedTo: string; disabledAt: unknown }[] }>();
  for (const row of attachments) {
    const held = byId.get(row.id) ?? { key: row.key, attachments: [] };
    held.attachments.push({ attachedTo: row.attachedTo, disabledAt: row.disabledAt });
    byId.set(row.id, held);
  }
  const order = [...byId.entries()]
    .filter(([, held]) => pagesOnDashboard(held.attachments, appsOn))
    .sort(([, a], [, b]) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(([id]) => id);
  if (order.length === 0) return [];
  const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'version', 'manifest', 'connectionId', 'instanceSlug']).where('id', 'in', order).execute();
  // `address` names the install as its pages' route does: the key, or `<key>~<slug>` for a later copy.
  return inIdOrder(order, rows).map((row) => ({ id: row.id, manifestKey: row.manifestKey, version: row.version, manifest: row.manifest, connectionId: row.connectionId ?? null, address: addressKey(row.manifestKey, row.instanceSlug) }));
}

/**
 * The add-on installs whose settings a reader keeps through the per-add-on
 * grant (`addOn:<key>:settings`, or `addOn:<key>~<slug>:settings` for a later
 * install), as `PUT /add-ons/:key/settings` honours it: an install with
 * something to set (a setting that is no secret, or a settings panel of its
 * own), and the grant held for it now (`addOnSettingsGrantHeld`: an app's
 * role only while that app's install has the add-on connected and switched
 * on). `key` is the install's address, and `connectionName` its database's
 * name (null for a copy kept once per server). Nobody who manages add-ons is
 * told of any: the add-ons page is theirs.
 */
async function settingsKeptByGrant(meta: MetaDb, request: FastifyRequest, permissions: PermissionSet | null): Promise<{ key: string; name: string; connectionName: string | null }[]> {
  if (permissions === null || permissions.superAdmin) return [];
  const named = new Set(
    [...permissions.grants].flatMap((grant) => {
      const key = /^addOn:([a-z][a-z0-9-]{1,79})(?:~[a-z0-9-]+)?:settings$/.exec(grant)?.[1];
      return key === undefined ? [] : [key];
    }),
  );
  if (named.size === 0) return [];
  if (typeof request.can === 'function' && (await request.can(PERMISSIONS.manifestsManage))) return [];
  const viewer = getPrincipal(request);
  if (viewer === null) return [];
  const installs = installsOf(meta);
  const out: { key: string; name: string; connectionName: string | null }[] = [];
  // The database each copy is on, by name: two copies of one add-on are two rows the reader tells apart.
  let names: Map<string, string> | null = null;
  const nameOf = async (scopeKey: string): Promise<string | null> => {
    names ??= new Map((await meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
    return names.get(scopeKey) ?? null;
  };
  for (const key of [...named].sort()) {
    for (const install of await installs.listByKey(key)) {
      if (install.row.kind !== 'add-on' || install.row.status !== 'installed') continue;
      const parsed = addOnManifestSchema.safeParse(install.document);
      if (!parsed.success) continue;
      const manifest = parsed.data;
      const somethingToSet = (manifest.settings ?? []).some((setting) => setting.secret !== true) || (manifest.addOn.slots ?? []).some((slot) => slot.slot === 'settings.add-on.panel');
      if (!somethingToSet || !(await addOnSettingsGrantHeld(meta, viewer, install))) continue;
      out.push({ key: grantKeyOf(install.row), name: manifest.name, connectionName: await nameOf(install.row.scopeKey) });
    }
  }
  return out;
}

/**
 * The installed apps, one row per install, with their manifests: the same app
 * on two databases is two sections. `address` names the install as the rail
 * does: the key for the one with the bare addresses, `<key>~<slug>` else.
 */
export async function installedAppManifests(
  meta: MetaDb,
): Promise<{ manifestKey: string; version: string; manifest: unknown; id: string; address: string; connectionId: string | null }[]> {
  const order = (
    await meta.db
      .selectFrom('adminium_manifests')
      .select('id')
      .where('kind', '=', 'app')
      .where('status', '=', 'installed')
      .orderBy('manifestKey', 'asc')
      .execute()
  ).map((row) => row.id);
  if (order.length === 0) return [];
  const rows = await meta.db
    .selectFrom('adminium_manifests')
    .select(['id', 'manifestKey', 'version', 'manifest', 'instanceSlug', 'connectionId'])
    .where('id', 'in', order)
    .execute();
  return inIdOrder(order, rows).map(({ id, manifestKey, version, manifest, instanceSlug, connectionId }) => ({
    manifestKey,
    version,
    manifest,
    id,
    address: addressKey(manifestKey, instanceSlug),
    connectionId,
  }));
}

/** An installed app, as its section needs it. */
export interface SectionApp {
  /** The install's address: the app key, or `<key>~<slug>` for a later install. */
  key: string;
  /** The app's key, for what is the same on every copy (its surfaces, its files). */
  appKey?: string | undefined;
  /** The install, and the database it is for. */
  installId?: string | undefined;
  connectionId?: string | null | undefined;
  /** The address slug; `''` for the bare install. */
  slug?: string | undefined;
  version: string;
  /** The manifest's own name. */
  name: string;
  navGroups: readonly { key: string; label: Readonly<Record<string, string>>; order: number }[];
  /** The entries of its section that are not pages, as its manifest wrote them and the schema read them. */
  navLinks?: readonly NavLink[] | undefined;
}

/** The entries of an app's section that are not pages, read off its stored manifest: an entry the schema refuses is left out. */
export function navLinksOf(document: unknown): NavLink[] {
  const links = (document as { navLinks?: unknown } | null)?.navLinks;
  if (!Array.isArray(links)) return [];
  return links.flatMap((link) => {
    const parsed = navLinkSchema.safeParse(link);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * The address of a dashboard screen narrowed to one app. The key is the
 * installed row's, never a word of the manifest's; the screens read it as a
 * filter over what the reader could already list.
 */
const SCREEN_OF: Record<NavLinkScreen, { href: (appKey: string) => string; permission: string }> = {
  automations: { href: (appKey) => `/automations?app=${encodeURIComponent(appKey)}`, permission: PERMISSIONS.automationsManage },
  'email-templates': { href: (appKey) => `/email-templates?app=${encodeURIComponent(appKey)}`, permission: PERMISSIONS.settingsManage },
  settings: { href: (appKey) => `/studio/apps/${encodeURIComponent(appKey)}`, permission: PERMISSIONS.manifestsManage },
};

/**
 * Each app's entries that are not pages, for one reader: the entry of a
 * dashboard screen for somebody who may open that screen, the entry of the
 * staff side for somebody who may open the side while it is served, and none
 * of a part that is off. Each as a rail item with the group its manifest names.
 */
export async function buildNavLinkItems(input: {
  apps: readonly SectionApp[];
  can: (permission: string) => Promise<boolean>;
  /** The apps whose staff screens this reader may open. */
  mayOpenStaff: ReadonlySet<string>;
  /** Where each app's staff side opens, and whether in the dashboard's frame; absent for a side that is not served. */
  staffBase: (appKey: string) => { url: string; document: boolean } | null;
  /** Whether a part of the install `app` is on: each copy answers to its own switches. */
  partIsOn: (app: SectionApp, module: string | undefined) => boolean;
  locale: string;
  /** The words people changed for each install, by its key ({@link SectionApp.key}). */
  edits?: ReadonlyMap<string, LabelEdits> | undefined;
}): Promise<Map<string, { group: string | null; item: BootstrapNavItem }[]>> {
  const out = new Map<string, { group: string | null; item: BootstrapNavItem }[]>();
  for (const app of input.apps) {
    for (const link of app.navLinks ?? []) {
      if (!input.partIsOn(app, link.module)) continue;
      let target: { href: string; document: boolean } | null = null;
      if ('screen' in link.to) {
        const screen = SCREEN_OF[link.to.screen];
        if (await input.can(screen.permission)) target = { href: screen.href(app.key), document: false };
      } else if (input.mayOpenStaff.has(app.key)) {
        const base = input.staffBase(app.key);
        // The path is read again here: a stored manifest is data, and only a path under the side is joined to it.
        const path = link.to.path === undefined ? '' : isSidePath(link.to.path) ? link.to.path.slice(1) : null;
        if (base !== null && path !== null) target = { href: `${base.url}${path}`, document: base.document };
      }
      if (target === null) continue;
      const list = out.get(app.key) ?? [];
      list.push({
        group: link.nav.group,
        item: {
          pageId: `link:${link.ref}`,
          slug: '',
          labelKey: `nav.link.${app.key}.${link.ref}`,
          fallback: labelIn(input.edits?.get(app.key) ?? NO_EDITS, link.label, input.locale, `link:${link.ref}`) ?? link.label['en-US'] ?? link.ref,
          icon: link.nav.icon,
          order: link.nav.order,
          // The install's own database: the entry belongs to that copy of the app.
          connectionId: app.connectionId ?? null,
          ...(app.installId === undefined ? {} : { installId: app.installId }),
          connectionName: null,
          currency: null,
          sourceTable: null,
          appKey: app.key,
          addOnKey: null,
          link: target,
        },
      });
      out.set(app.key, list);
    }
  }
  return out;
}

/**
 * Each installed app's own section: its pages under its manifest's groups
 * (the ungrouped ones — its Overview — first, with no heading), and its staff
 * screens. Those are the hosted section's rows when the staff side lives in
 * the dashboard, or a link to where it opens on its own. An app with neither
 * pages nor staff screens has no section.
 */
export function buildAppSections(input: {
  apps: readonly SectionApp[];
  appItems: ReadonlyMap<string, readonly { group: string | null; item: BootstrapNavItem }[]>;
  hosted: readonly BootstrapHostedApp[];
  surfaces: readonly HostedSurface[];
  settings: SurfaceSettings;
  locale: string;
  /** `https:` or `http:`, for a mapped staff domain. */
  protocol: string;
  /** The apps whose staff screens this reader may open (`app:<key>:staff`); absent, all. */
  mayOpenStaff?: ReadonlySet<string> | undefined;
  /** The staff rows each install's reader is not offered (`nav-requires.ts`), by install address. */
  hiddenNav?: ReadonlyMap<string, ReadonlySet<string>> | undefined;
  /** Each app's entries that are not pages, as this reader gets them ({@link buildNavLinkItems}). */
  links?: ReadonlyMap<string, readonly { group: string | null; item: BootstrapNavItem }[]> | undefined;
  /** The words people changed for each install, by its key ({@link SectionApp.key}). */
  edits?: ReadonlyMap<string, LabelEdits> | undefined;
}): BootstrapAppSection[] {
  const out: BootstrapAppSection[] = [];
  for (const app of input.apps) {
    // Pages and the entries that are not pages, in one order: an entry sits among the pages of its group.
    const pages = [...(input.appItems.get(app.key) ?? []), ...(input.links?.get(app.key) ?? [])].sort(
      (a, b) => a.item.order - b.item.order || (a.item.slug || a.item.pageId).localeCompare(b.item.slug || b.item.pageId),
    );
    const declared = [...app.navGroups].sort((a, b) => a.order - b.order);
    const known = new Set(declared.map((group) => group.key));
    const groups: BootstrapAppSection['groups'] = [];
    const loose = pages.filter((page) => page.group === null || !known.has(page.group)).map((page) => page.item);
    if (loose.length > 0) groups.push({ key: '', label: null, items: loose });
    for (const group of declared) {
      const items = pages.filter((page) => page.group === group.key).map((page) => page.item);
      if (items.length > 0) groups.push({ key: group.key, label: labelIn(input.edits?.get(app.key) ?? NO_EDITS, group.label, input.locale, `group:${group.key}`) ?? group.key, items });
    }

    // The install's own staff screens: the bare mount, or (a later install) its instance.
    const appKey = app.appKey ?? app.key;
    const hosted = input.hosted.find((entry) => entry.appKey === appKey && (entry.instance ?? '') === (app.slug ?? ''));
    let staff: BootstrapAppSection['staff'] = null;
    const mayOpen = input.mayOpenStaff === undefined || input.mayOpenStaff.has(app.key);
    if (!mayOpen) {
      // No staff entry for someone who may not open the screens.
    } else if (hosted !== undefined) {
      staff = { placement: 'internal', items: hosted.items };
    } else {
      const surface = input.surfaces.find((entry) => entry.appKey === appKey && entry.side === 'staff');
      if (
        surface !== undefined &&
        staffPlacementOf(input.settings, app.key) === 'external' &&
        availabilityOf(input.settings, app.key, 'staff') === 'ok'
      ) {
        const hostOf = (instance: string | undefined): string | undefined =>
          Object.entries(input.settings.domains).find(
            ([, target]) => target.appKey === appKey && target.side === 'staff' && target.instance === instance,
          )?.[0];
        const host = hostOf(app.slug === undefined || app.slug === '' ? undefined : app.slug);
        staff = {
          placement: 'external',
          url:
            host !== undefined
              ? `${input.protocol}://${host}/`
              : app.slug === undefined || app.slug === ''
                ? `${surface.prefix}/`
                : `${SURFACES_URL_ROOT}/${appKey}/${app.slug}/staff/`,
          // Named for the palette, which opens each one at the app's address.
          items: (surface.manifest?.nav ?? []).filter((item) => input.hiddenNav?.get(app.key)?.has(item.id) !== true).map((item) => ({
            id: item.id,
            path: item.path,
            label: resolveLabel(item.labels, input.locale, input.edits?.get(app.key) ?? NO_EDITS, `nav:${item.id}`),
            ...(item.icon === undefined ? {} : { icon: item.icon }),
            ...(item.persona === undefined ? {} : { persona: item.persona }),
          })),
          // An extra instance opens on its own address too: its host, else
          // the slugged mount `parseInstancePath` reads.
          // The bare install's extra instances; a later install's own address is its section's url.
          instances: (app.slug === undefined || app.slug === '' ? instancesOf(input.settings, appKey) : [])
            .filter((instance) => addressForMount(input.settings, appKey, instance.slug) === appKey)
            .map((instance) => {
              const own = hostOf(instance.slug);
              return {
                slug: instance.slug,
                url: own === undefined ? `${SURFACES_URL_ROOT}/${appKey}/${instance.slug}/staff/` : `${input.protocol}://${own}/`,
              };
            }),
        };
      }
    }
    if (groups.length === 0 && staff === null) continue;
    out.push({
      appKey: app.key,
      ...(app.installId === undefined ? {} : { installId: app.installId }),
      ...(app.connectionId === undefined ? {} : { connectionId: app.connectionId }),
      label: hosted?.label ?? appNameOf(input.settings, app.key, app.name),
      version: app.version,
      groups,
      staff,
    });
  }
  return out;
}

/**
 * The sidebar sections a blended app contributes.
 *
 * Three filters, each of which drops a surface for a different reason worth
 * distinguishing when something does not appear:
 *
 *   side !== 'staff'   a customer surface is for a customer. It is never in
 *                      the operator's sidebar, whatever its placement.
 *   placement external the operator chose to keep the app on its own. Studio
 *                      shows it as attached; the dashboard does not carry it.
 *   manifest === null  the build predates the toolkit (or wrote nothing this
 *                      server can read). NOT an error — the surface still
 *                      serves at `/apps/<key>/staff/`; only the blend is
 *                      unavailable, and Studio says exactly that rather than
 *                      rendering an empty section here.
 *
 * An app with a manifest but ZERO nav entries is also dropped: a labelled
 * heading with nothing under it is a dead end in the rail, and the surface is
 * still reachable at its own URL.
 */
export function buildHostedApps(
  surfaces: readonly HostedSurface[],
  settings: SurfaceSettings,
  locale: string,
  /** The words people changed for each app, by its key: its nav and its name read as they wrote them. */
  edits?: ReadonlyMap<string, LabelEdits>,
): BootstrapHostedApp[] {
  const out: BootstrapHostedApp[] = [];
  for (const surface of surfaces) {
    if (surface.side !== 'staff') continue;
    if (staffPlacementOf(settings, surface.appKey) !== 'internal') continue;
    // Switched off, whole or staff side: no section. `unavailableApps` says why.
    if (availabilityOf(settings, surface.appKey, 'staff') !== 'ok') continue;
    const manifest = surface.manifest;
    if (manifest === null || manifest.nav.length === 0) continue;
    const changed = edits?.get(surface.appKey);
    const items = manifest.nav.map((item) => ({
      id: item.id,
      path: item.path,
      label: resolveLabel(item.labels, locale, changed ?? NO_EDITS, `nav:${item.id}`),
      ...(item.icon === undefined ? {} : { icon: item.icon }),
      ...(item.persona === undefined ? {} : { persona: item.persona }),
    }));
    // The operator's name for the app beats the one it was built with, and the
    // sidebar is the most visible place that has to agree with the app's own
    // chrome — both resolve through `appNameOf`.
    const label = appNameOf(settings, surface.appKey, resolveLabel(manifest.appLabels, locale, changed ?? NO_EDITS));
    out.push({ appKey: surface.appKey, label, items });
    /*
     * ONE SECTION PER INSTANCE — the shape the dashboard's own pages
     * have always had, where two connections simply make two sets. The nav
     * ITEMS are identical because it is the same app; only the database behind
     * them differs, so the slug is what the heading has to carry.
     */
    for (const instance of instancesOf(settings, surface.appKey)) {
      // An instance a later install owns answers as that install: its own switch, its own name.
      const address = addressForMount(settings, surface.appKey, instance.slug);
      if (address !== surface.appKey && availabilityOf(settings, address, 'staff') !== 'ok') continue;
      const own = address === surface.appKey ? null : appNameOverrideOf(settings, address);
      out.push({
        appKey: surface.appKey,
        instance: instance.slug,
        label: own ?? `${label} · ${instance.slug}`,
        items,
      });
    }
  }
  return out;
}

/**
 * The installed apps whose staff screens the dashboard does not carry, and
 * why — so `/a/<key>` can say "switched off" or "opens on its own" instead of
 * a 404 that explains nothing. A staff surface only: a customer side is never
 * in the operator's dashboard.
 */
export function buildUnavailableApps(
  surfaces: readonly HostedSurface[],
  settings: SurfaceSettings,
  locale: string,
  /** The words people changed for each app, by its key: its name reads as they wrote it. */
  edits?: ReadonlyMap<string, LabelEdits>,
): BootstrapUnavailableApp[] {
  const out: BootstrapUnavailableApp[] = [];
  for (const surface of surfaces) {
    if (surface.side !== 'staff') continue;
    const availability = availabilityOf(settings, surface.appKey, 'staff');
    const external = staffPlacementOf(settings, surface.appKey) === 'external';
    if (availability === 'ok' && !external) continue;
    const own = surface.manifest === null ? '' : resolveLabel(surface.manifest.appLabels, locale, edits?.get(surface.appKey) ?? NO_EDITS);
    const label = appNameOf(settings, surface.appKey, own === '' ? null : own);
    out.push(
      availability === 'ok'
        ? { appKey: surface.appKey, label, reason: 'external', href: `${surface.prefix}/` }
        : { appKey: surface.appKey, label, reason: availability },
    );
  }
  return out;
}

/**
 * The rail rows an installed add-on contributes (51b).
 *
 * PURE, over the rows the caller read, for the same reason `buildNavTree` is:
 * what goes wrong here is ordering and grouping, and neither needs a database
 * to reproduce.
 *
 * Three rules worth stating, because each is a decision rather than a detail:
 *
 *  - **A manifest that does not parse contributes NOTHING, and does not throw.**
 *    An add-on can be installed, then upgraded past this server, then rolled
 *    back; a rail that 500s on one bad row takes the whole dashboard with it.
 *    The add-on is still listed in Studio, where its version is the answer.
 *  - **Rows sort by `order`, then by add-on key**, so two add-ons landing in
 *    Library at the same order do not swap places between boots.
 *  - **Nothing here drops an "empty" group, and that is deliberate.** A filter
 *    for it was written and removed: the manifest schema refuses a declared
 *    group no page uses, and the page that justifies one necessarily has `nav`
 *    (the rule keys on `p.nav?.group`), so a parsed manifest can never reach
 *    this function with an orphaned group. The empty-heading case IS reachable,
 *    but one layer up — a group whose every page is `adminOnly` renders a
 *    heading with no rows for a viewer who is not an admin — so the rail is
 *    where it is handled, over the rows it is actually about to draw.
 */
export function buildAddOnNav(
  /** Each install on the dashboard; two copies of one add-on (one per database) are two rows. */
  installed: readonly { document: unknown; address?: string | undefined; installId?: string | undefined; connectionId?: string | null | undefined }[],
  /**
   * Whether this reader may open a page that is kept behind its own
   * permission (`page:<ref>:view`). Asked only for an add-on built for a
   * server that installs it like an app; an earlier add-on's pages are open to
   * anybody signed in, as they always were. Absent: everything may be opened.
   */
  mayOpen: (ref: string) => boolean = () => true,
  /**
   * The reader's language. A title or a group's label the add-on wrote in it
   * (`titles`, `labels`) is handed over as the text to show: the dashboard's
   * catalogue holds no add-on's key, so what it is given is what it draws.
   */
  locale: string = 'en-US',
  /**
   * Which copies of an add-on installed on several databases this reader
   * reaches (by install id), and each database's name. Absent: every copy,
   * named by nothing.
   */
  copies: { reaches: (installId: string) => boolean; connectionName: (connectionId: string) => string | null } = { reaches: () => true, connectionName: () => null },
  /** Whether this reader's device may keep the pages that say `offline` (`offline/switch.ts`). */
  keeps = false,
): BootstrapAddOnNav {
  const pages: BootstrapAddOnPage[] = [];
  const declared: BootstrapAddOnGroup[] = [];
  // Each add-on's copies, in the order the rows came: the first parsed row speaks for the package (one version per server).
  const byKey = new Map<string, { manifest: AddOnManifest; rows: (typeof installed)[number][] }>();
  for (const row of installed) {
    const parsed = addOnManifestSchema.safeParse(row.document);
    if (!parsed.success) continue;
    const held = byKey.get(parsed.data.key);
    if (held === undefined) byKey.set(parsed.data.key, { manifest: parsed.data, rows: [row] });
    else held.rows.push(row);
  }

  for (const [addOnKey, { manifest, rows }] of byKey) {
    const gated = pagesAreGated(manifest);
    const sectionGroups = addOnSectionGroups(manifest);
    const several = rows.length > 1;
    // Two copies, two rows of each page: one per copy the reader reaches, each opening its own copy.
    const reached = several ? rows.filter((row) => row.installId === undefined || copies.reaches(row.installId)) : rows;
    // Its database is named only to tell two copies apart, and only of a copy the reader reaches: one copy names none.
    const copyOf = (row: (typeof rows)[number]): Partial<BootstrapAddOnPage> => ({
      ...(row.address === undefined ? {} : { address: row.address }),
      ...(row.installId === undefined ? {} : { installId: row.installId }),
      ...(!several || row.connectionId === undefined ? {} : { connectionId: row.connectionId, connectionName: row.connectionId === null ? null : copies.connectionName(row.connectionId) }),
    });

    for (const page of manifest.addOn.pages ?? []) {
      // A page kept behind a permission is not told to a reader who lacks it: no row, and no link to it either.
      if (gated && !mayOpen(page.ref)) continue;
      const inSection = page.nav?.group !== undefined && sectionGroups.has(page.nav.group);
      const row: BootstrapAddOnPage = {
        addOnKey,
        ref: page.ref,
        labelKey: page.title.key,
        fallback: keyedFallback(page.titles, locale) ?? page.title.fallback,
        icon: page.icon,
        client: page.client,
        group: page.nav?.group ?? DEFAULT_NAV_GROUP,
        order: page.nav?.order ?? 0,
        adminOnly: page.nav?.adminOnly ?? false,
        detail: page.detail ?? false,
        inSection,
        // No place in the rail: listed so a link to it knows the reader may open it, and drawn nowhere.
        unlisted: page.nav === undefined,
        // Only a page behind its own permission: a phone keeps the code of a page nobody else is served.
        ...(keeps && gated && page.offline !== undefined ? { offline: page.offline } : {}),
      };
      // In its add-on's own section, each copy's section links it by that copy's address: one row speaks for them all.
      if (inSection) pages.push(row);
      else if (!several) pages.push({ ...row, ...copyOf(rows[0]!) });
      else for (const copy of reached) pages.push({ ...row, ...copyOf(copy) });
    }

    for (const group of manifest.addOn.navGroups ?? []) {
      declared.push({
        key: group.key,
        labelKey: group.label.key,
        fallback: keyedFallback(group.labels, locale) ?? group.label.fallback,
        order: group.order,
        addOnKey,
      });
    }
  }

  pages.sort((a, b) => a.order - b.order || a.addOnKey.localeCompare(b.addOnKey) || a.ref.localeCompare(b.ref) || (a.address ?? '').localeCompare(b.address ?? ''));

  // A group whose every page sits in its add-on's own section heads nothing in the shared rail.
  const used = new Set(pages.filter((page) => !page.inSection && !page.unlisted).map((page) => page.group));
  const groups = declared
    .filter((group) => used.has(group.key) || !pages.some((page) => page.group === group.key))
    // First declarer owns the label: two add-ons may ask for one group, which
    // is the feature working. `enabledForHost` orders by key, so the winner is
    // stable rather than whichever row the database returned first.
    .filter((group, i, all) => all.findIndex((other) => other.key === group.key) === i)
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));

  return { groups, pages };
}

/** The groups of an add-on's own section a page of its code may sit in: named by both its lists of groups. */
function addOnSectionGroups(manifest: { navGroups?: readonly { key: string }[] | undefined; addOn: { navGroups?: readonly { key: string }[] | undefined } }): Set<string> {
  const own = new Set((manifest.addOn.navGroups ?? []).map((group) => group.key));
  return new Set((manifest.navGroups ?? []).map((group) => group.key).filter((key) => own.has(key)));
}

/**
 * Each add-on's own section: its generated pages and the pages of its code
 * that name one of its section's groups, in one order (by `order`, then ref).
 * The groups are the manifest's top-level `navGroups`, whose labels win; a
 * generated page that names none comes first, under no heading. An add-on
 * with nothing to draw has no section. Its pages of code that name a
 * built-in group stay in the shared rail, where they always were.
 */
export function buildAddOnSections(input: {
  /** Each install: its id and the database it is for, when the caller knows them (the menu files the section under that database). */
  /** `address` is the install's (`<key>~<slug>` for a later copy): the section and its pages of code are named by it. */
  addOns: readonly { key: string; version: string; document: unknown; installId?: string | undefined; connectionId?: string | null | undefined; address?: string | undefined }[];
  appItems: ReadonlyMap<string, readonly { group: string | null; item: BootstrapNavItem }[]>;
  /** The pages of code this reader is told about, as `buildAddOnNav` listed them. */
  codePages: readonly BootstrapAddOnPage[];
  locale: string;
  /** The words people changed for each install, by its address (`<key>~<slug>` for a later copy). */
  edits?: ReadonlyMap<string, LabelEdits> | undefined;
}): BootstrapAppSection[] {
  const out: BootstrapAppSection[] = [];
  const copiesOf = (key: string): number => input.addOns.filter((other) => other.key === key).length;
  for (const addOn of input.addOns) {
    const parsed = addOnManifestSchema.safeParse(addOn.document);
    if (!parsed.success) continue;
    const manifest = parsed.data;
    const address = addOn.address ?? addOn.key;
    const declared = [...(manifest.navGroups ?? [])].sort((a, b) => a.order - b.order);
    const known = new Set(declared.map((group) => group.key));
    // With two copies of the add-on, each section holds the pages generated on its own database.
    const own = (item: BootstrapNavItem): boolean => copiesOf(addOn.key) < 2 || typeof addOn.connectionId !== 'string' || item.connectionId === null || item.connectionId === addOn.connectionId;
    const rows: { group: string | null; item: BootstrapNavItem }[] = [
      ...(input.appItems.get(addOn.key) ?? []).filter((row) => own(row.item)),
      ...input.codePages
        .filter((page) => page.addOnKey === addOn.key && page.inSection)
        .map((page) => ({
          group: page.group,
          item: {
            pageId: page.ref,
            slug: '',
            labelKey: page.labelKey,
            fallback: page.fallback,
            icon: page.icon,
            order: page.order,
            connectionId: null,
            connectionName: null,
            currency: null,
            sourceTable: null,
            appKey: null,
            addOnKey: addOn.key,
            addOnPage: { key: address, ref: page.ref },
          } satisfies BootstrapNavItem,
        })),
    ].sort((a, b) => a.item.order - b.item.order || (a.item.addOnPage?.ref ?? a.item.slug).localeCompare(b.item.addOnPage?.ref ?? b.item.slug));
    const groups: BootstrapAppSection['groups'] = [];
    const loose = rows.filter((row) => row.group === null || !known.has(row.group)).map((row) => row.item);
    if (loose.length > 0) groups.push({ key: '', label: null, items: loose });
    for (const group of declared) {
      const items = rows.filter((row) => row.group === group.key).map((row) => row.item);
      if (items.length > 0) groups.push({ key: group.key, label: labelIn(input.edits?.get(address) ?? NO_EDITS, group.label, input.locale, `group:${group.key}`) ?? group.key, items });
    }
    if (groups.length === 0) continue;
    out.push({
      kind: 'add-on',
      appKey: address,
      ...(addOn.installId === undefined ? {} : { installId: addOn.installId }),
      ...(addOn.connectionId === undefined ? {} : { connectionId: addOn.connectionId }),
      label: manifest.name,
      version: addOn.version,
      groups,
      staff: null,
    });
  }
  return out;
}

export async function bootstrapHandler(
  ctx: AuthContext,
  request: FastifyRequest,
): Promise<BootstrapReply> {
  const user = principal(request);

  /*
   * The blended-app sections. Read through `request.server` rather than
   * `AuthContext` because they are a property of what this INSTANCE serves, not
   * of the session — and `hasDecorator` because minimal test harnesses mount
   * this route without the surfaces plugin, where the answer is simply "none".
   */
  // A model named only in the environment counts too: it is what the assistant then uses.
  const environmentModel = request.server.hasDecorator('aiConnections') ? (await request.server.aiConnections.default()) !== null : false;
  const hasSurfaces = request.server.hasDecorator('surfaces');
  const surfaceSettings = hasSurfaces ? request.server.surfaceSettings : null;

  // Someone whose every role opens only an app's screens is sent there instead.
  let permissions: PermissionSet | null = null;
  if (request.server.hasDecorator('rbac') && request.apiKeyPrincipal == null) {
    const set = await request.server.rbac.resolve(request);
    if (set.screensOnly !== null) {
      throw screensOnlyError((await surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS, set.screensOnly, request);
    }
    permissions = set;
  }
  // The project folder, when the server runs one. Same request-time read, for
  // the same reason: this route is registered before it exists.
  const projectClient = request.server.hasDecorator('projectClient') ? request.server.projectClient : null;

  const [roles, prefs, pageRows, connectionRows, llmProvider, assistantName, placements, project, addOns, appRows] =
    await Promise.all([
    rolesRepo(ctx.meta).rolesForUser(user.id),
    userPrefsRepo(ctx.meta).resolve(user.id),
    // Shared query path with the generator wave (pagesRepo).
    pagesRepo(ctx.meta).navRows(),
    // Display names, the pause flag and the display currency — no DSN material
    // , so no crypto needed. `disabledAt` decides whether this
    // connection's pages reach the sidebar at all (meta wave 0019);
    // `currency` is what money cells format with; `readOnly` is for
    // `canImport`, with the pause.
    ctx.meta.db
      .selectFrom('adminium_connections')
      .select(['id', 'name', 'disabledAt', 'currency', 'readOnly', 'engine', 'projectKey'])
      .execute(),
    // `llm.enabled` = a provider is configured — the same
    // `llm.provider` row `resolveProviderClient` gates direct runs
    // on.
    settingsRepo(ctx.meta).get('llm.provider'),
    // What the assistant is called. Read for every session, not only one
    // that may open it: the value is an instance's own naming, and the
    // branch would save one settings read out of the eight above.
    settingsRepo(ctx.meta).get('assistant.name'),
    surfaceSettings?.read() ?? Promise.resolve(NO_SURFACE_SETTINGS),
    projectClient?.bootstrap() ?? Promise.resolve(null),
    /*
     * Read straight off the tables rather than through `manifestsRepo`, which
     * takes a `CredentialCrypto` this route has no business holding: the rail
     * needs manifest DOCUMENTS, never a credential. `adminium_connections`
     * above is read the same way, for the same reason.
     */
    dashboardAddOnManifests(ctx.meta),
    // The installed apps, switched on: each gets its own section.
    installedAppManifests(ctx.meta),
  ]);

  /*
   * PAGES OF A FEATURE THAT IS NOT THERE. An app's page may name a `feature`
   * that works only with certain add-ons; while any of them is not attached
   * to the app (and switched on for it), the page leaves the sidebar and is
   * listed apart, saying which add-ons it needs.
   */
  const unmet = await unmetFeaturePages(ctx, appRows);
  /*
   * ONE SECTION PER INSTALL. A page of an app belongs to the install on its
   * own database: its rail key is that install's address (the app key for
   * the bare install, `<key>~<slug>` for a later one).
   */
  const addressOn = new Map(appRows.map((row) => [`${row.manifestKey}|${row.connectionId ?? ''}`, row.address] as const));
  const installOfAddress = new Map(appRows.map((row) => [row.address, row.id] as const));
  const addressed = (key: string | null | undefined, connectionId: string | null | undefined): string | null | undefined =>
    key == null ? key : (addressOn.get(`${key}|${connectionId ?? ''}`) ?? key);

  // Permission filter: drop rows the caller may not view. The
  // per-request `request.can` cache resolves the permission set once;
  // super-admins bypass inside it. The `typeof` guard mirrors routes/pages —
  // minimal harnesses mount this route without the rbac plugin.
  const visibleRows = (
    typeof request.can === 'function'
      ? await (async () => {
          const rows: PageNavRow[] = [];
          for (const row of pageRows) {
            if (await request.can(`page:${row.id}:view`)) rows.push(row);
          }
          return rows;
        })()
      : [...pageRows]
  ).map((row): PageNavRow => (row.appKey == null ? row : { ...row, appKey: addressed(row.appKey, row.connectionId) ?? null }));

  const pausedConnectionIds = new Set(
    connectionRows.filter((row) => row.disabledAt !== null).map((row) => row.id),
  );

  // configVersion must track ALL rows (a permission change is not a config
  // change, and a hidden page's regeneration still bumps the stamp).
  const { configVersion } = buildNavTree(pageRows);
  const disabledApps = new Set(
    Object.entries(placements.statuses)
      .filter(([, status]) => status === 'disabled')
      .map(([key]) => key),
  );
  const sectionApps: SectionApp[] = appRows.map((row) => {
    const document = readJson<{ name?: unknown; navGroups?: unknown }>(row.manifest) ?? {};
    const navGroups = Array.isArray(document.navGroups)
      ? (document.navGroups as SectionApp['navGroups'][number][]).filter(
          (group) => typeof group?.key === 'string' && typeof group.label === 'object' && group.label !== null,
        )
      : [];
    return {
      key: row.address,
      appKey: row.manifestKey,
      installId: row.id,
      connectionId: row.connectionId,
      slug: row.address === row.manifestKey ? '' : row.address.slice(row.manifestKey.length + 1),
      version: row.version,
      name: typeof document.name === 'string' ? document.name : row.manifestKey,
      navGroups,
      navLinks: navLinksOf(document),
    };
  });
  /*
   * The add-ons with a section of their own: each one installed like an app
   * (its floor says so) that is switched on for the dashboard. Which pages of
   * its code this reader may open is asked once, here.
   */
  const addOnDocuments = addOns.map((row) => ({ key: row.manifestKey, version: row.version, document: readJson(row.manifest), installId: row.id, connectionId: row.connectionId, address: row.address }));
  const sectionAddOns = addOnDocuments.filter((row) => {
    const parsed = addOnManifestSchema.safeParse(row.document);
    return parsed.success && pagesAreGated(parsed.data);
  });
  const openCodePages = new Set<string>();
  for (const row of sectionAddOns) {
    const parsed = addOnManifestSchema.safeParse(row.document);
    if (!parsed.success) continue;
    for (const page of parsed.data.addOn.pages ?? []) {
      if (typeof request.can !== 'function' || (await mayOpenAddOnPage((permission) => request.can(permission), parsed.data, page.ref))) openCodePages.add(page.ref);
    }
  }
  /*
   * AN ADD-ON ON TWO DATABASES is two copies, and a page of its code opens
   * one of them: the rail lists it once per copy this reader reaches (as the
   * routes that copy answers decide it), each naming its install and its
   * database. Asked only of a key with several copies.
   */
  const reachedCopies = new Set<string>();
  const copiesByKey = new Map<string, string[]>();
  for (const row of addOnDocuments) copiesByKey.set(row.key, [...(copiesByKey.get(row.key) ?? []), row.installId]);
  const several = [...copiesByKey.values()].filter((ids) => ids.length > 1).flat();
  if (several.length > 0) {
    const reaches = installReachOf(ctx.meta, request);
    const installs = installsOf(ctx.meta);
    for (const id of several) {
      const install = await installs.findById(id);
      if (install !== null && (await reaches(install))) reachedCopies.add(id);
    }
  }
  const connectionNameOf = new Map(connectionRows.map((row) => [row.id, row.name] as const));
  const addOnNav = buildAddOnNav(addOnDocuments, (ref) => openCodePages.has(ref), prefs.locale, {
    reaches: (installId) => reachedCopies.has(installId),
    connectionName: (connectionId) => connectionNameOf.get(connectionId) ?? null,
  }, mayKeep(request) && (await offlinePagesOn(ctx.meta)));
  const addOnSettings = await settingsKeptByGrant(ctx.meta, request, permissions);
  const addOnKeys = new Set(sectionAddOns.map((row) => row.key));
  const withheld = visibleRows.filter((row) => row.appKey != null && unmet.get(row.appKey)?.has(row.slug) === true);
  /*
   * PAGES OF A PART THAT IS OFF. An app's owner switches its parts on and
   * off; a page of one that is off leaves the sidebar and is listed apart,
   * so a bookmark lands on "this part is switched off".
   */
  const appParts = await loadAppParts(ctx.meta, [...new Set(visibleRows.flatMap((row) => (row.appKey != null && row.appModule != null ? [row.appKey.split('~')[0]!] : [])))]);
  const partOff = visibleRows.filter(
    (row) => !withheld.includes(row) && row.appKey != null && !partIsOn(appParts.get(installOfAddress.get(row.appKey) ?? row.appKey), row.appModule),
  );
  const { nav, hidden, paused, disabledApp, appItems } = buildNavTree(
    visibleRows.filter((row) => !withheld.includes(row) && !partOff.includes(row)),
    new Map(connectionRows.map((row) => [row.id, { name: row.name, currency: row.currency }])),
    pausedConnectionIds,
    prefs.locale,
    disabledApps,
    new Set([...sectionApps.map((app) => app.key), ...addOnKeys]),
    addOnKeys,
  );
  /*
   * Whose staff screens this reader may open: without `app:<key>:staff`, an
   * app contributes no staff rows and no "open" link, only its pages.
   */
  // The words people changed for each staff side's app, every install's: the sidebar carries one set of nav per app.
  const hostedEdits = hasSurfaces
    ? new Map(await Promise.all([...new Set(request.server.surfaces.filter((surface) => surface.side === 'staff').map((surface) => surface.appKey))].map(async (appKey) => [appKey, await labelEdits(ctx.meta, packageScope('app', appKey), appKey, prefs.locale)] as const)))
    : undefined;
  const everyHosted = hasSurfaces ? buildHostedApps(request.server.surfaces, placements, prefs.locale, hostedEdits) : [];
  const mayOpenStaff = new Set<string>();
  for (const key of new Set([...everyHosted.map((entry) => entry.appKey), ...sectionApps.map((entry) => entry.key)])) {
    if (typeof request.can !== 'function' || (await request.can(`app:${key}:staff`))) mayOpenStaff.add(key);
  }
  // Each hosted entry answers as its install: a later install's instance by its own grant.
  for (const entry of everyHosted) {
    const address = addressForMount(placements, entry.appKey, entry.instance ?? null);
    if (address !== entry.appKey && !mayOpenStaff.has(address) && (typeof request.can !== 'function' || (await request.can(`app:${address}:staff`)))) mayOpenStaff.add(address);
  }
  /*
   * The rows a staff side keeps for those who hold one of its rights
   * (`requires`): worked out per install, on that install's database.
   */
  const staffSurfaces = hasSurfaces ? request.server.surfaces.filter((entry) => entry.side === 'staff' && (entry.manifest?.nav ?? []).some((item) => item.requires !== undefined)) : [];
  const hiddenNav = await hiddenNavRows(
    ctx.meta,
    sectionApps
      .filter((app) => mayOpenStaff.has(app.key))
      .flatMap((app) => {
        const surface = staffSurfaces.find((entry) => entry.appKey === (app.appKey ?? app.key));
        return surface === undefined ? [] : [{ install: { address: app.key, appKey: surface.appKey, connectionId: app.connectionId ?? null }, items: surface.manifest?.nav ?? [] }];
      }),
    async (permission) => typeof request.can !== 'function' || (await request.can(permission)),
    permissions,
  );
  const hostedApps = everyHosted
    .filter((entry) => mayOpenStaff.has(addressForMount(placements, entry.appKey, entry.instance ?? null)))
    .map((entry) => {
      const hidden = hiddenNav.get(addressForMount(placements, entry.appKey, entry.instance ?? null));
      return hidden === undefined ? entry : { ...entry, items: entry.items.filter((item) => !hidden.has(item.id)) };
    });
  /*
   * THE ENTRIES THAT ARE NOT PAGES (`navLinks`). Each opens a place this
   * server names: a dashboard screen narrowed to the app, for somebody who may
   * open that screen, or the app's staff side, for somebody who may open it.
   */
  // The words people changed for each app, read once per install for this reader.
  const edits = new Map(await Promise.all(sectionApps.map(async (app) => [app.key, await labelEdits(ctx.meta, packageScope('app', app.appKey ?? app.key), app.key, prefs.locale)] as const)));
  const linkParts = await loadAppParts(ctx.meta, [...new Set(sectionApps.filter((app) => (app.navLinks ?? []).some((link) => link.module !== undefined)).map((app) => app.appKey ?? app.key))]);
  const links = await buildNavLinkItems({
    apps: sectionApps,
    can: async (permission) => typeof request.can !== 'function' || (await request.can(permission)),
    mayOpenStaff,
    staffBase: (appKey) => {
      if (availabilityOf(placements, appKey, 'staff') !== 'ok') return null;
      // Inside the dashboard's frame while the side is hosted there; else on its own address, the mapped host first.
      if (hostedApps.some((entry) => entry.appKey === appKey && entry.instance === undefined)) return { url: `/a/${appKey}/`, document: false };
      const surface = hasSurfaces ? request.server.surfaces.find((entry) => entry.appKey === appKey && entry.side === 'staff') : undefined;
      if (surface === undefined) return null;
      const host = Object.entries(placements.domains).find(([, target]) => target.appKey === appKey && target.side === 'staff' && target.instance === undefined)?.[0];
      return { url: host === undefined ? `${surface.prefix}/` : `${request.protocol}://${host}/`, document: true };
    },
    partIsOn: (app, module) => partIsOn(partsOfOwner(linkParts, app.appKey ?? app.key, { installId: app.installId ?? null, connectionId: app.connectionId ?? null }), module),
    locale: prefs.locale,
    edits,
  });
  // A harness that mounts this route without the core plugin shows no map.
  const maps = request.server.hasDecorator('maps') ? await request.server.maps.read() : MAPS_OFF;

  const appSections = [
    ...buildAppSections({
      apps: sectionApps,
      appItems,
      hosted: hostedApps,
      surfaces: hasSurfaces ? request.server.surfaces : [],
      settings: placements,
      locale: prefs.locale,
      protocol: request.protocol,
      mayOpenStaff,
      hiddenNav,
      links,
      edits,
    }),
    // After the apps: an add-on is what an app is extended with.
    ...buildAddOnSections({
      addOns: sectionAddOns,
      appItems,
      codePages: addOnNav.pages,
      locale: prefs.locale,
      edits: new Map(await Promise.all(sectionAddOns.map(async (addOn) => [addOn.address ?? addOn.key, await labelEdits(ctx.meta, packageScope('add-on', addOn.key), addOn.address ?? addOn.key, prefs.locale)] as const))),
    }),
  ];
  /*
   * THE WORKSPACES THIS PERSON SEES: a page of one of its databases, or the
   * staff screens of an install on one, or they manage connections. Read off
   * what this bootstrap already worked out: the pages they may view, and the
   * installs whose screens they may open.
   */
  const seen = await visibleWorkspaces(ctx.meta, async (permission) => typeof request.can !== 'function' || (await request.can(permission as never)), {
    pageConnections: visibleRows.map((row) => row.connectionId),
    installConnections: sectionApps.filter((entry) => mayOpenStaff.has(entry.key)).map((entry) => entry.connectionId ?? null),
  });
  const visibleIds = new Set(seen.all.filter((workspace) => workspace.visible).map((workspace) => workspace.id));
  const lastChosen = (await userPrefsRepo(ctx.meta).get(user.id))?.workspaceId ?? null;
  /*
   * Of a workspace they see, only the databases they reach: the others are
   * not theirs to be told of, not even by id. Every database the menu
   * has a row of is one they reach, so each row still sits in its workspace.
   */
  const inMenu = new Set<string>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(collect);
    if (value === null || typeof value !== 'object') return;
    const connectionId = (value as Record<string, unknown>)['connectionId'];
    if (typeof connectionId === 'string') inMenu.add(connectionId);
    for (const child of Object.values(value)) collect(child);
  };
  if (seen.reached !== null) {
    collect(nav);
    collect(appSections);
  }
  const reachable = (ids: readonly string[]): string[] => (seen.reached === null ? [...ids] : ids.filter((id) => seen.reached!.has(id) || inMenu.has(id)));
  const shownWorkspaces = seen.all.filter((workspace) => workspace.visible).map((workspace) => ({ ...workspace, connectionIds: reachable(workspace.connectionIds) }));
  const shownOther = seen.otherVisible && seen.otherDatabases !== null ? reachable(seen.otherDatabases) : null;
  const shownDatabases = new Set([...shownWorkspaces.flatMap((workspace) => workspace.connectionIds), ...(shownOther ?? [])]);
  const workspacesBlock =
    seen.all.length === 0
      ? undefined
      : {
          workspaces: shownWorkspaces.map((workspace) => ({ id: workspace.id, name: workspace.name, initials: initialsOf(workspace.name), position: workspace.position, connectionIds: workspace.connectionIds })),
          otherDatabases: shownOther,
          workspaceView: await settingsRepo(ctx.meta).get('ui.workspaceView'),
          lastWorkspaceId: lastChosen !== null && visibleIds.has(lastChosen) ? lastChosen : null,
          manage: seen.manages,
          // The engine of each database the groups above hold, for the menu's "3 databases · Postgres".
          engines: Object.fromEntries(connectionRows.filter((row) => shownDatabases.has(row.id)).map((row) => [row.id, row.engine] as const)),
        };
  // Every item of a database says which of this person's workspaces hold it; an app's page, which install it is.
  if (workspacesBlock !== undefined || sectionApps.length > 0) {
    const holders = new Map<string, string[]>();
    for (const workspace of workspacesBlock?.workspaces ?? []) for (const id of workspace.connectionIds) holders.set(id, [...(holders.get(id) ?? []), workspace.id]);
    const installOf = new Map(sectionApps.map((entry) => [entry.key, entry.installId] as const));
    const stamp = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(stamp);
        return;
      }
      if (value === null || typeof value !== 'object') return;
      const item = value as Record<string, unknown>;
      if (typeof item['pageId'] === 'string' && 'connectionId' in item) {
        const connectionId = item['connectionId'];
        if (workspacesBlock !== undefined && typeof connectionId === 'string') item['workspaceIds'] = holders.get(connectionId) ?? [];
        const install = typeof item['appKey'] === 'string' ? installOf.get(item['appKey']) : undefined;
        if (install !== undefined && item['installId'] === undefined) item['installId'] = install;
        return;
      }
      for (const child of Object.values(item)) stamp(child);
    };
    stamp(nav);
    stamp(appSections);
  }
  return {
    data: {
      user: toUserView(user),
      ...(workspacesBlock === undefined ? {} : { workspaces: workspacesBlock }),
      roles: roles.map((role) => role.slug),
      systemActions: await heldSystemActions(request),
      pagesWithheld: pageRows.some(
        (row) => readBool(row.isEnabled) && !visibleRows.some((visible) => visible.id === row.id),
      ),
      hasConnections: connectionRows.length > 0,
      // A harness mounted without the rbac plugin resolves nobody's grants: "no" is the honest answer there.
      canImport:
        permissions !== null &&
        canImportSomewhere(permissions, new Set(connectionRows.filter((row) => row.disabledAt === null && !readBool(row.readOnly)).map((row) => row.id))),
      canExport:
        permissions !== null &&
        canExportSomewhere(permissions, new Set(connectionRows.filter((row) => row.disabledAt === null).map((row) => row.id))),
      // The apps whose customers' texts this person reads (or answers) without the console-wide keys.
      textApps: permissions === null ? [] : [...textAppGrants(permissions.grants)].map(([app, may]) => ({ app, may })).sort((a, b) => a.app.localeCompare(b.app)),
      // The installs whose legal texts this person writes through an app role, without the privacy action.
      legalApps: permissions === null ? [] : legalAppGrants(permissions.grants),
      prefs,
      nav,
      version: APP_VERSION,
      configVersion,
      llm: { enabled: (typeof llmProvider === 'string' && llmProvider.length > 0) || environmentModel },
      // The same `typeof` guard the page filter above uses: a minimal harness
      // mounts this route without the rbac plugin, and "no assistant" is the
      // honest answer there rather than a crash.
      assistant: {
        allowed: typeof request.can === 'function' ? await request.can(PERMISSIONS.assistantUse) : false,
        name: assistantName,
      },
      // Adminium Studio for an add-on's page: on for this server, and this person may make content with it.
      studio: { allowed: studioConfig(ctx.env) !== null && typeof request.can === 'function' ? await request.can(PERMISSIONS.aiMake) : false },
      csrfToken: csrfTokenFor(ctx, request),
      hostedApps,
      addOnNav,
      ...(addOnSettings.length === 0 ? {} : { addOnSettings }),
      hiddenPages: hidden,
      pausedPages: paused,
      unavailableApps: hasSurfaces
        ? buildUnavailableApps(request.server.surfaces, placements, prefs.locale, hostedEdits)
        : [],
      disabledAppPages: disabledApp,
      ...(withheld.length === 0
        ? {}
        : {
            featurePages: [
              ...buildNavTree(withheld, new Map(), new Set(), prefs.locale, new Set(), new Set(withheld.map((row) => row.appKey!))).appItems.values(),
            ]
              .flat()
              .map(({ item }) => ({ ...item, ...unmet.get(item.appKey!)!.get(item.slug)! })),
          }),
      ...(partOff.length === 0
        ? {}
        : {
            partOffPages: [...buildNavTree(partOff, new Map(), new Set(), prefs.locale, new Set(), new Set(partOff.map((row) => row.appKey!))).appItems.values()].flat().map(({ item }) => item),
          }),
      // Every role the person holds is of a part that is off: said plainly, in place of an empty dashboard.
      ...(request.rbacResolution?.partsOff === true ? { partsOff: true as const } : {}),
      appSections,
      maps: { enabled: maps.enabled, server: maps.server, routing: maps.routing },
      ...(project === null ? {} : { project }),
      // The server's operator has hidden every public page: Studio says so, with their reason (`operator/holds.ts`).
      ...publicPagesHiddenOf(request),
      // Who runs this server may be asked for help, by its Super Admins alone.
      ...(request.server.errorReports == null
        ? {}
        : { operated: { helpUrl: roles.some((role) => role.slug === SUPER_ADMIN_SLUG) ? (ctx.env.ADMINIUM_OPERATOR_HELP_URL ?? null) : null } }),
      ...ownDatabaseOf(ctx.env, connectionRows.find((row) => row.projectKey === YOURS_KEY)?.id ?? null),
    },
  };
}

/**
 * Where the user's own database's settings are changed: adminium.app's account page, at the origin of the trial's
 * Upgrade address (`ADMINIUM_TRIAL_UPGRADE_URL`, which the operator points at the same site). Null without one (the
 * hosted profile): the strip then names the database and links nowhere.
 */
export function ownDatabaseEditUrl(upgradeUrl: string | undefined): string | null {
  if (upgradeUrl === undefined) return null;
  try {
    return new URL('/account/', upgradeUrl).toString();
  } catch {
    return null;
  }
}

function ownDatabaseOf(env: AuthContext['env'], connectionId: string | null): { ownDatabase?: NonNullable<BootstrapReply['data']['ownDatabase']> } {
  const state = YOUR_DATABASE_STATUS.current();
  if (state === null) return {};
  return {
    ownDatabase: {
      host: state.host,
      label: state.label,
      state: state.state,
      reason: state.reason,
      readOnly: state.readOnly,
      editUrl: ownDatabaseEditUrl(env.ADMINIUM_TRIAL_UPGRADE_URL),
      connectionId,
    },
  };
}

function publicPagesHiddenOf(request: FastifyRequest): { publicPagesHidden?: { reason: string | null } } {
  const hold = request.server.hasDecorator('operatorHolds') ? request.server.operatorHolds.publicPages() : null;
  return hold === null || !hold.hidden ? {} : { publicPagesHidden: { reason: hold.reason } };
}
