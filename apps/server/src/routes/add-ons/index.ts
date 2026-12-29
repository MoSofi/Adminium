// SPDX-License-Identifier: MIT
/**
 * `/api/v1/add-ons` — install, list, enable/disable and uninstall
 * (audit rows).
 *
 * ─── This is what un-reserved `manifests.manage` ───────────────────────────
 *
 * `RESERVED_SYSTEM_ACTION_KEYS`'s own docblock says to move a key out of the
 * reserved list "in the same change that lands its first enforcement point".
 * These routes are that point. Deliberately NOT `settings.manage`, which
 * originally specified: installing an add-on runs its server half in this
 * process, and that is not the same authority as changing a workspace
 * setting.
 *
 * `GET` is the exception and is only `authenticated` — it is the list a HOST
 * reads on every page load in connected mode, so gating it behind an admin
 * permission would mean no ordinary user could see an add-on's surface. It
 * carries no secret to make that safe (see `schema.ts`).
 *
 * AUTHENTICATED IS NOT NOTHING, and for a fortnight it was: neither `GET` route
 * carried a `preHandler` at all, and this server has no ambient auth hook — a
 * route that names no guard has none. Found by the round trip; the two routes
 * now say `app.requireAuth` where they previously only said so in prose.
 * `add-on-routes.test.ts` asserts every route's guard from the live route table
 * rather than from a list, so a route added without one fails there.
 *
 * ─── Install takes a staged package, never a manifest body ─────────────────
 *
 * `POST` was amended to take a `{ key, version }`
 * reference into the on-disk store. The bytes are already verified against
 * an independent hash — the bundled pin, the catalog row's ledger value, or
 * the operator's own — and the tree is RE-VERIFIED here against its
 * unpack-time pin before a single byte is parsed — the data volume is
 * shared, writable state, so install never re-trusts bare disk bytes. A
 * route that accepted a manifest document would be a route that installs
 * code nobody checked.
 *
 * ─── The DDL runs BEFORE the meta row is written ───────────────────────────
 *
 * `applyInstall` creates the tables a plan says to create, through
 * `deps.schemaTarget`. The ordering is deliberate and is the shape MySQL's lack
 * of transactional DDL leaves available: a multi-table install cannot be one
 * transaction, so the tables go first and the manifest row goes last. A failure
 * halfway leaves real tables and nothing registered — and every create is `IF
 * NOT EXISTS`, so retrying completes the install rather than colliding with it.
 * The reverse order would leave an add-on registered against tables that are
 * not there.
 *
 * Two things install still REFUSES rather than does:
 *
 *  - **Adding columns to a table that already exists** (`ADD_ON_COLUMNS_REQUIRED`).
 *    Creating a table an add-on asked for is one conversation; altering one the
 *    operator already owns is a different one, and it is theirs to have.
 *  - **Creating anything with no data source wired in** (`ADD_ON_DDL_REQUIRED`),
 *    which is the composition without a `schemaTarget`. An add-on that brings
 *    no tables still installs there completely.
 *
 * ─── After changing this file ──────────────────────────────────────────────
 *
 * OpenAPI is generated from `dist`, so the order is: build → `pnpm openapi` →
 * commit the spec. Running `pnpm openapi` first silently writes a spec one
 * build behind, and only `openapi-check` catches it.
 */

import { PAYMENT_PROVIDER_CONTRACT, SLOT_REGISTRY, sourceConsentLines } from '@adminium/add-on-contracts';
import {
  LOCAL_KEY_PREFIX,
  LOCAL_PUBLISHER_ID,
  compareSemver,
  installsLikeAnApp,
  isAddOnManifest,
  prefixFor,
  validateManifest,
  type AddOnManifest,
} from '@adminium/manifest';
import {
  SERVER_SCOPE,
  SecretSettingRefused,
  addOnSettingsRepo,
  connectionTenantConfig,
  appTablesRepo,
  auditRepo,
  manifestsRepo,
  settingsRepo,
  userPrefsRepo,
  type InstalledManifest,
  type MetaDb,
  type PackageReview,
  jobsRepo,
} from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { installReachOf } from '../../installs/reach.js';
import { rememberInstall, rememberedInstall, requireInstall, resolveInstall, selectorOf } from '../../installs/resolve.js';

import { addOnPagePermission, appsSwitchedOn, mayOpenAddOnPage, pageFileType, pageFolderOf, pagesAreGated, pagesOnDashboard } from '../../add-ons/page-gate.js';
import { panelOpen, panelsOn } from '../../add-ons/record-panels.js';
import type { TabInstalls } from '../../add-ons/record-tabs.js';
import { factsViewFor } from '../pages/column-facts.js';
import { tablesClosedMark } from '../../add-ons/tables-closed.js';
import { addOnUninstallPlan, uninstallAddOn } from '../../add-ons/uninstall.js';
import { packageNames } from '../../apps/names.js';
import { createSampleDataService, enqueueSampleAdd, removeSampleOrLater, findSampleOwner, sampleAddUnderway, type SampleDataDeps } from '../../apps/sample-data.js';
import { appJobReply, sampleRemoveBody, sampleRemovePlanReply, sampleRemoveReply, sampleStatusReply } from '../apps/schema.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  AddOnCatalogError,
  CATALOG_ENABLED_SETTING,
  catalogSchema,
  isCurrentCatalogFormat,
  type DisplayFacts,
  lenientMinimum,
  meetsMinimum,
  pickLocalized,
  type CatalogClient,
} from '../../add-ons/catalog.js';
import { fitProblem, KIT_VERSION } from '@adminium/skin-kit';
import { readSkinsCache, writeSkinsCache } from '../../skins/catalog.js';
import { refuseTemplateUpload } from '../../templates/upload-refusal.js';
import { customerSurfacesOf } from '../../surfaces/customer-surfaces.js';
import { addOnHttpClientFor } from '../../add-ons/egress.js';
import {
  addOnManifestFromStore,
  attachAddOn,
  hostsFor,
  hostsToAttach,
  installAddOn,
  parseAddOnDocument,
  planAddOn,
  planAddOnUpdate,
  switchOnRefusal,
  updateAddOn,
  upgradeAddOn,
  type Actor,
  type AddOnInstallerDeps,
  DASHBOARD_HOST,
} from '../../add-ons/install.js';
import { DECIDER_CONTRACTS, deciderTrusted } from '../../add-ons/decide.js';
import { heldDto, NO_PACKAGE_REVIEWS, reviewDto, type PackageReviews } from '../../add-ons/package-review.js';
import { trustSources } from '../../add-ons/decider-trust.js';
import { servedContract, skinBlockOf, skinVerdict } from '../../skins/state.js';
import type { InstallCore } from '../../add-ons/install-core.js';
import { needsByAddOn, needsOf, type AppNeed } from '../../add-ons/needs.js';
import {
  AddOnOAuthError,
  createOAuthFlowStore,
  exchangeAuthorizationCode,
  type OAuthConnect,
  type OAuthFlowStore,
} from '../../add-ons/oauth.js';
import { VOUCHED_CONTRACTS, packageVouched, type AddOnRuntimeState } from '../../add-ons/runtime.js';
import type { AddOnSchemaTarget } from '../../add-ons/schema-target.js';
import { packageIsInStore } from '../../add-ons/store.js';
import type { AddOnStore, StagedPackage } from '../../add-ons/store.js';
import { refusalReason, uploadRefusalMessage } from '../../add-ons/upload-refusal.js';
import {
  downloadableFromCache,
  enqueueAddOnDownload,
  CATALOG_REFRESH_KIND,
  enqueueCatalogRefresh,
} from '../../jobs/add-on-acquire.js';
import { audited, auditExempt } from '../../audit/coverage.js';
import { attachAppDocuments, suggestedDocuments } from '../../documents/app-documents.js';
import { ForbiddenError, AddOnUntrustedError, AppError, ConflictError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { policyOf } from '../../trial/refuse.js';
import { settingValueIssues } from '../../apps/settings-values.js';
import { addOnSettingsGrantHeld } from '../../rbac/add-on-grant.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { refuseOwnCode, refuseOwnCodeHook, refuseServerParts } from '../../trial/own-code.js';
import { getPrincipal } from '../../rbac/principal.js';
import { APP_VERSION } from '../../version.js';
import { isRetiredAddOn } from '../../add-ons/retired.js';
import { pinnedAddress, pinTag } from '../../offline/files.js';
import { speaksForSources } from '../../lead-sources/state.js';
import { declaresShippingCarrier, isShippingCarrier } from '../../shipping/shop.js';
import { registerSourceRoutes } from './sources.js';
import {
  addOnBundleParams,
  addOnBundleQuery,
  addOnPageBundleParams,
  addOnPageFileParams,
  addOnPanelBundleParams,
  addOnPanelBundleQuery,
  addOnKeyParams,
  addOnListReply,
  catalogBrowseReply,
  catalogSettingsBody,
  catalogSettingsReply,
  completeOAuthBody,
  connectAddOnBody,
  connectAddOnReply,
  discardStagedReply,
  disconnectAddOnReply,
  downloadAddOnBody,
  downloadAddOnReply,
  refreshCatalogReply,
  skinsQuery,
  skinsReply,
  everyInstallBody,
  everyInstallParams,
  everyInstallReply,
  useSkinBody,
  useSkinReply,
  stagedPackageReply,
  stagedParams,
  startOAuthBody,
  startOAuthReply,
  upgradeAddOnReply,
  updateAddOnBody,
  upgradeAddOnBody,
  updateAddOnPlanBody,
  updateAddOnPlanReply,
  updateAddOnReply,
  uploadAddOnQuery,
  installAddOnBody,
  installAddOnReply,
  installPlanReply,
  planAddOnBody,
  patchAddOnBody,
  patchAddOnReply,
  uninstallAddOnReply,
  uninstallAddOnBody,
  uninstallAddOnPlanReply,
  type AddOnDto,
  addOnSettingsBody,
  addOnSettingsReply,
  attachAddOnBody,
  attachAddOnReply,
  skinStateReply,
} from './schema.js';

/** Sideload cap: the largest first-party dist is ~300 KB (own sizing). */
export const UPLOAD_BODY_LIMIT = 32 * 1024 * 1024;

export interface AddOnRoutesDeps {
  meta: MetaDb;
  store: AddOnStore;
  /**
   * The catalog client, for the two routes that may reach the network. Optional
   * so a composition without one still serves everything else — an instance
   * that can only ever use the bundled set is a supported configuration, not a
   * degraded one.
   */
  catalog?: CatalogClient | undefined;
  /** Encrypt/decrypt closures over `ADMINIUM_SECRET`; routes never see the key. */
  credentialCrypto: { encrypt(v: string): string; decrypt(v: string): string };
  /**
   * The database an add-on's tables are planned against and created in.
   *
   * Injected rather than reached for: planning must work on an instance with no
   * connection at all (an add-on that touches no data installs there happily),
   * and a route that demanded a live introspection would refuse that case.
   * Absent entirely, every plan sees an empty database and any install needing
   * tables is refused rather than half-applied.
   */
  schemaTarget?: AddOnSchemaTarget | undefined;
  /** Injectable only so a test can drive an expired or unknown state. */
  oauthFlows?: OAuthFlowStore | undefined;
  /**
   * Rebuild the add-on runtime after install, upgrade, enable/disable and
   * uninstall.
   *
   * `runtime.ts` has claimed this since wave 26 and `compose.ts` built the
   * state exactly once, at boot — so a provider installed at 10am was
   * unreachable until the process restarted, round trip could never have
   * passed. Optional because a route-only test topology composes no runtime
   * at all; absent, the routes behave as they did before.
   */
  rebuildRuntime?: (() => Promise<void>) | undefined;
  /** An add-on answers again on a connection (switched on, connected to an app): the rows that waited for it are asked for. */
  answersAgain?: ((connectionId: string) => Promise<void>) | undefined;
  /** Settings of an add-on were saved: the names of the ones that moved, never what they hold. */
  settingsSaved?: ((saved: { addOn: string; keys: readonly string[]; by: { id: string; name: string } }) => Promise<void>) | undefined;
  /** The operator's check of uploaded packages (`add-ons/package-review.ts`); absent, nothing is held. */
  packageReviews?: PackageReviews | undefined;
  /** Installing an add-on "like an app": the app install service, bound late (`add-ons/install-core.ts`). */
  core?: (() => InstallCore | null) | undefined;
  /** Tests only: the words this server refuses a manifest for (`AddOnInstallerDeps.unbuiltWords`). */
  unbuiltWords?: Readonly<Record<string, string>> | undefined;
  /** A landing pages add-on's stored pages, moved to the format its new version writes (`AddOnInstallerDeps.movePages`). */
  movePages?: AddOnInstallerDeps['movePages'];
  /** Told when an install answers whether maps are shown (`AddOnInstallerDeps.mapsAnswered`). */
  mapsAnswered?: AddOnInstallerDeps['mapsAnswered'];
  /**
   * The add-on runtime as it stands, read AFTER a rebuild: connecting an add-on
   * to an installed app makes the app's documents that add-on draws, and only
   * a loaded provider says which kinds it draws. Absent, as in a route-only
   * test topology, no document is made.
   */
  runtime?: (() => AddOnRuntimeState | null) | undefined;
  /**
   * The half of uninstall that is 34's. Called INSIDE the uninstall
   * handler, before the manifest row goes, so no job can be enqueued for a
   * provider that is already gone.
   */
  /** One install of an add-on is going: what the server keeps for that install goes with it. */
  onAddOnRemoved?: ((install: InstalledManifest) => Promise<void>) | undefined;
  /**
   * The keys of the add-ons this server's host provides (`ADMINIUM_OPERATOR_ADD_ONS`,
   * `add-ons/operator.ts`), read now: an admin may switch their pages off, never uninstall them.
   * Absent, there are none.
   */
  operatorAddOns?: (() => Promise<ReadonlySet<string>>) | undefined;
  /** What adds and removes an add-on's own sample data; absent, an add-on offers none here. */
  sampleData?: SampleDataDeps | undefined;
  /** Tests only; production checks declared minimums against the running version. */
  serverVersion?: string | undefined;
  /**
   * What a record panel's code is served by: what is installed, and whether
   * the signed-in reader reaches one row of a table (their read of it and
   * their row limits, as the data routes judge). Absent: no panel's code is
   * served by anybody.
   */
  panels?: { installs: () => Promise<TabInstalls>; rowReached(request: FastifyRequest, connectionId: string, tableId: string, row: string): Promise<boolean> } | undefined;
}

/** The add-on block of a validated manifest, narrowed for reading. */
type AddOnBlock = AddOnManifest['addOn'];

/** The slots drawn on an app's staff screens: the staff side's, and those of both sides. */
const STAFF_SLOTS: ReadonlySet<string> = new Set(SLOT_REGISTRY.filter((slot) => slot.surface === 'staff' || slot.surface === 'both').map((slot) => slot.id));

/**
 * The FULL validator, not just the schema parse.
 *
 * `addOnManifestSchema.safeParse` checks the SHAPE. `validateManifest` adds the
 * policy layer, and two of its rules are the reason this wave exists:
 *
 * - **The publisher gate**. `allowThirdPartyPublishers` stays off, so a manifest
 *  whose `publisher.id` is not `adminium` is refused. It is a policy control
 *  rather than a supply-chain one — the field is inside the package — but it is
 *  the control the rulings name, and a schema parse does not run it.
 *  - **`FRONTEND_SECRET_LEAK`** (acceptance #7): `publicSettings` may never name
 *    a `secret: true` setting. That is the rule standing between a credential
 *    and a browser, and it is enforced here on the real installed manifest
 *    rather than only in the add-on repo's own CI.
 */
function parseManifest(document: unknown, key: string): AddOnManifest {
  const result = validateManifest(document);
  if (!result.ok) {
    throw new ValidationFailedError(
      `The stored manifest for "${key}" is not a valid add-on manifest.`,
      { issues: result.issues },
    );
  }
  if (!isAddOnManifest(result.manifest)) {
    throw new ValidationFailedError(`"${key}" is an app manifest, not an add-on.`);
  }
  return result.manifest;
}

/**
 * An add-on manifest out of an uploaded package's bytes, or a refusal.
 *
 * The same FULL validator `parseManifest` runs on a stored manifest, so the
 * publisher gate and `FRONTEND_SECRET_LEAK` refuse a package at the upload,
 * where the file was chosen, instead of after it has been staged. Its own
 * function because the package has no name to put in a refusal until this has
 * read one.
 */
function uploadedManifest(bytes: Buffer, serverVersion: string): AddOnManifest {
  let document: unknown;
  try {
    document = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new ValidationFailedError(
      'This package carries no readable `manifest.json` at its root.',
      { reason: 'MANIFEST_MISSING' },
    );
  }
  // A template is remixed in the Designer, never uploaded as an add-on: said as that, before any other rule.
  refuseTemplateUpload(document);
  // A part that would run on the server, where the operator takes uploads without one only: said as that, before any other rule.
  refuseServerParts((document as { addOn?: unknown } | null)?.addOn, DECIDER_CONTRACTS);
  const result = validateManifest(document, { incoming: true });
  if (!result.ok) {
    // A NEWER ADD-ON, NOT A BROKEN ONE: a manifest using a field this server
    // does not know yet fails the strict parse, and its own floor says why.
    const minimum = lenientMinimum(document);
    if (minimum !== null && !meetsMinimum(minimum, serverVersion)) {
      const key = typeof (document as { key?: unknown }).key === 'string' ? (document as { key: string }).key : null;
      throw new ValidationFailedError(
        `${key === null ? 'This add-on' : `"${key}"`} needs Adminium ${minimum} or later; this server is ` +
          `${serverVersion}. Upgrade Adminium before uploading it.`,
        { reason: 'REQUIRES_NEWER_ADMINIUM', minAdminiumVersion: minimum, serverVersion },
      );
    }
    throw new ValidationFailedError('The manifest in this package is not a valid add-on manifest.', {
      issues: result.issues,
    });
  }
  if (!isAddOnManifest(result.manifest)) {
    throw new ValidationFailedError(
      `"${result.manifest.key}" is an app, not an add-on. Install it from Admin → Hosted apps.`,
      { reason: 'WRONG_KIND' },
    );
  }
  return result.manifest;
}

/**
 * Turn an OAuth refusal into the 422 it always was.
 *
 * `AddOnOAuthError` is a plain `Error`, so an unmapped one reaches the handler
 * as `INTERNAL` and renders a 500. Every one of its six reasons is a
 * client-visible, actionable condition — a manifest that points its authorize
 * URL at a host it never declared, a state nobody started, a flow that expired,
 * a provider that answered without a token — and not one of them is a fault in
 * this server.
 *
 * [Found 2026-08-31 by the round trip, on `import-canva`.] A 500 is not a
 * cosmetic mis-labelling here: it tells an operator to look at their server
 * logs for a problem that is in an add-on's manifest, and it puts a real
 * refusal in the bucket monitoring pages.
 */
function asOAuthRefusal(error: unknown): never {
  if (error instanceof AddOnOAuthError) {
    throw new ValidationFailedError(error.message, { code: error.reason });
  }
  throw error;
}

/** 409 `ADD_ON_REQUIRED_BY`: the apps that cannot run without the add-on, named. */
function requiredByError(key: string, requiring: readonly AppNeed[], verb: 'removed' | 'switched off'): AppError {
  const names = requiring.map((need) => need.appName);
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
  return new AppError(
    409,
    'ADD_ON_REQUIRED_BY',
    `"${key}" can’t be ${verb}: ${list} ${names.length === 1 ? 'needs' : 'need'} it. ` +
      `Uninstall ${names.length === 1 ? 'that app' : 'those apps'} first.`,
    { addOn: key, apps: requiring.map((need) => ({ app: need.app, name: need.appName, status: need.status })) },
  );
}

export function addOnRoutes(deps: AddOnRoutesDeps): FastifyPluginAsyncZod {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const reviews = deps.packageReviews ?? NO_PACKAGE_REVIEWS;
  /** Connection names, for a refusal that lists a key's installs. */
  const connectionNames = async (): Promise<Map<string, string>> =>
    new Map((await deps.meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
  /**
   * The ONE install of an add-on a request means: the `X-Adminium-Install`
   * header or `?connectionId=`, else the key's only install. Several and
   * nothing naming which answers 409 `APP_INSTALL_AMBIGUOUS`; none, 404.
   */
  const addOnInstallOf = (request: FastifyRequest, key: string): Promise<InstalledManifest> =>
    requireInstall(manifests, key, selectorOf(request), { kind: 'add-on', connectionNames, reaches: installReachOf(deps.meta, request) });
  /**
   * What is the same for every copy of an add-on (its package: one version per
   * server), with every copy: what each has attached is its own, so its pages
   * are on the dashboard while any copy's are.
   */
  const addOnPackageOf = async (key: string): Promise<{ document: unknown; version: string; copies: InstalledManifest[] } | null> => {
    const copies = (await manifests.listByKey(key)).filter((one) => one.row.kind === 'add-on');
    const first = copies.at(0);
    return first === undefined ? null : { document: first.document, version: first.row.version, copies };
  };
  /** Whether an add-on's pages are on the dashboard: on any copy, by what that copy is attached to. */
  const anyCopyOnDashboard = async (copies: readonly InstalledManifest[]): Promise<boolean> => {
    const appsOn = await appsSwitchedOn(deps.meta);
    return copies.some((copy) => pagesOnDashboard(copy.attachments, appsOn));
  };
  const serverVersion = deps.serverVersion ?? APP_VERSION;
  // One store per composed server: in memory, single-use, short-lived, bounded
  // (see `add-ons/oauth.ts` on why, and on the multi-process limitation).
  const oauthFlows: OAuthFlowStore = deps.oauthFlows ?? createOAuthFlowStore();

  /**
   * The SRI value a host pins a bundle to.
   *
   * Derived from the sha256 the store recorded at unpack rather than
   * recomputed: the hash is "recorded at install and checked on
   * read", and one hash used for both is the only shape where what a host pins
   * and what the server will serve cannot drift apart.
   */
  function sriFor(sha256Hex: string): string {
    return `sha256-${Buffer.from(sha256Hex, 'hex').toString('base64')}`;
  }

  /**
   * Distinct client paths the manifest declares, in first-declared order.
   *
   * Slot fills AND page modules (51a): this list is both what the bundle route
   * will serve and what the install report hashes, so a page whose module is
   * missing from it is a 404 at mount — the page would be declared, listed in
   * the rail, and unservable.
   */
  function bundlePathsOf(block: AddOnBlock): string[] {
    return [
      ...new Set([
        ...(block.slots ?? []).map((slot) => slot.client),
        ...(block.pages ?? []).map((page) => page.client),
      ]),
    ];
  }

  /**
   * What `/bundle/*` serves. For an add-on that keeps its pages behind a
   * permission each, only its slot fills: a page's code has its own address,
   * which asks for the page's permission. For every other add-on, slot fills
   * and pages alike, as before.
   */
  function openBundlePathsOf(manifest: AddOnManifest): string[] {
    if (!pagesAreGated(manifest)) return bundlePathsOf(manifest.addOn);
    // Never a file a page or a panel is built into, whatever else names it: the manifest check refuses the pair, and this is the second line.
    const gated = new Set([...(manifest.addOn.pages ?? []).map((page) => page.client), ...(manifest.addOn.panels ?? []).map((panel) => panel.client)]);
    return [...new Set((manifest.addOn.slots ?? []).map((slot) => slot.client))].filter((path) => !gated.has(path));
  }

  /**
   * The files that fill a place on an app's staff screens: a slot of the
   * staff side, or of both sides. What somebody who opens only those screens
   * (a print shop's counter) is told of and served: their screens draw these
   * and nothing else of an add-on's code by its list (a record panel has its
   * own address, for one row).
   */
  function staffSlotFilesOf(manifest: AddOnManifest): Set<string> {
    const open = new Set(openBundlePathsOf(manifest));
    return new Set(
      (manifest.addOn.slots ?? [])
        .filter((fill) => STAFF_SLOTS.has(fill.slot) && open.has(fill.client) && !(manifest.addOn.panels ?? []).some((panel) => panel.client === fill.client))
        .map((fill) => fill.client),
    );
  }

  /** Every file a host may be told to load, with its address: one per slot file, and — behind a permission — one per page. */
  function bundleEntriesOf(manifest: AddOnManifest): { path: string; url: string; ref?: string; panel?: string }[] {
    const open = openBundlePathsOf(manifest)
      // A panel's file is served behind its own gates only, on an add-on from before too.
      .filter((path) => !(manifest.addOn.panels ?? []).some((panel) => panel.client === path))
      .map((path) => ({ path, url: `/api/v1/add-ons/${manifest.key}/bundle/${path}` }));
    const panels = (manifest.addOn.panels ?? []).map((panel) => ({ path: panel.client, url: `/api/v1/add-ons/${manifest.key}/panels/${panel.id}/bundle`, panel: panel.id }));
    if (!pagesAreGated(manifest)) return [...open, ...panels];
    return [...open, ...(manifest.addOn.pages ?? []).map((page) => ({ path: page.client, url: `/api/v1/add-ons/${manifest.key}/pages/${page.ref}/bundle`, ref: page.ref })), ...panels];
  }

  /** One file of an installed package, re-hashed against the pin recorded when it was unpacked. */
  /**
   * An add-on held for the operator's check (installed before the check was
   * switched on, restored, or put back): its code reaches only the install's
   * admins, who may look at it before the check passes. Anyone else is told
   * it is not there.
   */
  async function refuseHeldCode(request: FastifyRequest, key: string, version: string): Promise<void> {
    if ((await reviews.held('add-on', key, version)) === null) return;
    if (typeof request.can === 'function' && (await request.can(PERMISSIONS.manifestsManage))) return;
    throw new NotFoundError(`"${key}" is being checked by the server's operator.`, { reason: 'PACKAGE_UNDER_REVIEW' });
  }

  async function sendBundle(reply: FastifyReply, key: string, version: string, file: string, askedPin?: string): Promise<FastifyReply> {
    let bytes: Buffer;
    let sha256: string;
    try {
      // "Checked on read": the bytes are re-hashed against the pin
      // recorded at unpack, so a package edited on the data volume after
      // install is refused rather than served into a host page.
      ({ bytes, sha256 } = await deps.store.readVerifiedFile(
        key,
        version,
        file,
      ));
    } catch {
      throw new ValidationFailedError(
        `The installed bundle for "${key}" no longer matches the bytes that were verified ` +
          'when it was installed, so it will not be served.',
      );
    }

    return reply
      .header('content-type', 'text/javascript; charset=utf-8')
      .header('x-adminium-integrity', sriFor(sha256))
      // Kept only under an address that names these very bytes (`?v=`, the
      // pin the list hands out): a new version is a new address, so nothing
      // stale is ever kept, and a host that fetches the file to hash it and
      // then imports it asks once. Private: it is served to who is signed in.
      // Any other address is asked again each time, as before: the bytes are
      // pinned to the installed version's hash, so a stale copy would fail
      // the pin rather than run.
      .header('cache-control', askedPin !== undefined && askedPin === pinTag(sha256) ? 'private, max-age=31536000, immutable' : 'no-cache')
      .send(bytes);
  }

  /** Which of a package's code nobody vouches for: code that decides inside a save, or other code Adminium imports. */
  type UntrustedPart = 'decides' | 'runs';

  /**
   * The code of a staged package that runs only from a package Adminium vouches for, while nobody vouches for these
   * bytes: `decides` for code that decides inside a save; `runs` for any other code Adminium imports (a contract's
   * provider, an event's server half); null when it carries none, or its bytes are vouched for.
   */
  async function untrustedCodeOf(staged: { key: string; version: string; tree: { integrity: string } }): Promise<UntrustedPart | null> {
    let block: { provides?: unknown; events?: unknown } | undefined;
    try {
      block = (JSON.parse((await deps.store.readFile(staged.key, staged.version, 'manifest.json')).toString('utf8')) as { addOn?: { provides?: unknown; events?: unknown } }).addOn;
    } catch {
      return null;
    }
    const provides = Array.isArray(block?.provides) ? (block.provides as unknown[]) : [];
    const contractOf = (entry: unknown) => String((entry as { contract?: unknown } | null)?.contract);
    const decides = provides.some((entry) => DECIDER_CONTRACTS[contractOf(entry)] !== undefined);
    const runs =
      provides.some((entry) => VOUCHED_CONTRACTS.has(contractOf(entry))) ||
      (Array.isArray(block?.events) && (block.events as unknown[]).some((entry) => typeof (entry as { server?: unknown } | null)?.server === 'string'));
    if (!decides && !runs) return null;
    if (deciderTrusted({ key: staged.key, version: staged.version, integrity: staged.tree.integrity }, await trustSources(deps.meta))) return null;
    return decides ? 'decides' : 'runs';
  }

  /** The same question of a package already in the store: what a plan and an install say of it, so the upload is not the only place that does. */
  async function codeWillNotRun(key: string, version: string): Promise<{ codeWillNotRun?: true; providerWillNotRun?: true; formsWillNotServe?: true }> {
    try {
      const tree = await deps.store.verifyTree(key, version);
      const part = await untrustedCodeOf({ key, version, tree });
      return {
        ...(part === 'decides' ? { codeWillNotRun: true as const } : {}),
        ...(part === 'runs' ? { providerWillNotRun: true as const } : {}),
        ...((await formsUnvouched({ key, version, tree })) ? { formsWillNotServe: true as const } : {}),
      };
    } catch {
      // A tree that does not verify is the install's own refusal, not this note's.
      return {};
    }
  }

  /**
   * A package that declares forms, from a source nobody vouches for: it
   * installs, and its forms answer "not available" to every stranger
   * (`forms/vouched.ts`), so the person is told now.
   */
  async function formsUnvouched(staged: { key: string; version: string; tree: { integrity: string } }): Promise<boolean> {
    let forms: unknown;
    try {
      forms = (JSON.parse((await deps.store.readFile(staged.key, staged.version, 'manifest.json')).toString('utf8')) as { addOn?: { forms?: unknown } }).addOn?.forms;
    } catch {
      return false;
    }
    if (forms === undefined || forms === null) return false;
    return !deciderTrusted({ key: staged.key, version: staged.version, integrity: staged.tree.integrity }, await trustSources(deps.meta));
  }

  function actorOf(request: FastifyRequest): Actor {
    return {
      id: request.user?.id ?? null,
      label: request.user?.email ?? 'unknown',
      // A server with no permission layer (a test topology) has no Super Admin to ask about.
      superAdmin: async () => {
        const server = request.server as { rbac?: { resolve?: (r: FastifyRequest) => Promise<{ superAdmin: boolean }> } };
        return typeof server.rbac?.resolve === 'function' ? (await server.rbac.resolve(request)).superAdmin : false;
      },
      // Asked only before something is opened to the public: with no permission layer to ask, the answer is no.
      can: async (permission) => typeof request.can === 'function' && (await request.can(permission as never)),
    };
  }

  /** What the add-on would open publicly, for a check: its entries, what each app would gain, its link key. */
  async function publicPlanOf(request: FastifyRequest, manifest: AddOnManifest, connectionId: string, apps: readonly string[]) {
    const core = installer.core?.() ?? null;
    if (core === null || (manifest.publicAccess ?? []).length === 0) return undefined;
    const prefix = manifest.requiredSchema?.prefixed === true ? prefixFor(manifest.key) : '';
    const names = {
      ...Object.fromEntries((manifest.requiredSchema?.tables ?? []).map((table) => [table.ref, `${prefix}${table.ref}`])),
      ...(await appTablesRepo(deps.meta).realNames(connectionId, manifest.key)),
    };
    const actor = actorOf(request);
    return core.addOnPublicAccessOf({
      manifest,
      connectionId,
      names,
      apps,
      actor: { id: actor.id, label: actor.label, superAdmin: actor.superAdmin ?? (() => Promise.resolve(false)), can: actor.can ?? (() => Promise.resolve(false)) },
    });
  }

  /**
   * What installing a staged package would make, and where: for an add-on
   * that keeps tables of its own the database is worked out as the install
   * works it out (or asked for, 409), and the plan carries its identity.
   */
  async function planOf(input: { key: string; version: string; attachTo: readonly string[]; connectionId?: string | undefined; request: FastifyRequest }) {
    const first = await addOnManifestFromStore(installer, input.key, input.version);
    const attachTo = hostsToAttach(first.manifest, input.attachTo);
    const hosts = await hostsFor(installer, attachTo);
    const { manifest, warnings } = parseAddOnDocument(first.document, input.key, hosts, installer.unbuiltWords);
    const untrusted = await codeWillNotRun(input.key, input.version);
    if (!installsLikeAnApp(manifest)) return { plan: (await planAddOn(installer, manifest, { attachTo, hosts, connectionId: input.connectionId, warnings })).dto, ...untrusted };
    const connectionId = (await installer.schemaTarget?.resolve?.({ ownsTables: true, attachTo, connectionId: input.connectionId })) ?? null;
    if (connectionId === null) {
      throw new ValidationFailedError(`"${input.key}" needs tables, and this instance has no database connection to create them in. Connect a data source first.`, { code: 'ADD_ON_NO_CONNECTION' });
    }
    const planned = await planAddOn(installer, manifest, { attachTo, hosts, connectionId, warnings });
    const connection = await deps.meta.db.selectFrom('adminium_connections').select('name').where('id', '=', connectionId).executeTakeFirst();
    const publicAccess = await publicPlanOf(input.request, manifest, connectionId, attachTo);
    return {
      plan: planned.dto,
      ...untrusted,
      ...(publicAccess === undefined ? {} : { publicAccess }),
      connectionId,
      connectionName: connection?.name ?? null,
      ...(planned.checksum === undefined ? {} : { checksum: planned.checksum }),
      makes: {
        pages: [
          ...(manifest.pages ?? []).map((page) => ({ ref: page.ref, title: page.title.fallback })),
          ...(manifest.addOn.pages ?? []).map((page) => ({ ref: page.ref, title: page.title.fallback })),
        ],
        roles: (manifest.roles ?? []).map((role) => ({ key: role.key, name: role.name })),
        lists: Object.keys(manifest.optionLists ?? {}),
        documents: (manifest.documents ?? []).length,
        seeds: (manifest.seeds ?? []).length > 0 || manifest.addOn.settingsTable !== undefined,
      },
    };
  }

  /**
   * The documents of installed apps the add-on was just connected to — made
   * here, not left for the app's next update. Run after the runtime rebuild,
   * which is what knows the kinds the add-on draws; run whether or not the
   * connection changed, so connecting again mends an app connected before.
   * Only the documents that need THIS add-on, and only the ones missing: what
   * an operator changed or deleted is theirs.
   */
  /**
   * The parts of the apps an add-on was just connected to that waited for
   * it: put in, each app applied again from its own package. Done here, once
   * the add-on stands installed and connected, never from inside its install.
   */
  async function putInWaitingParts(request: FastifyRequest, hosts: readonly string[]): Promise<void> {
    const core = installer.core?.() ?? null;
    if (core === null) return;
    const actor = actorOf(request);
    for (const appKey of hosts) {
      if (appKey === DASHBOARD_HOST) continue;
      await core.putInParts({
        appKey,
        actor: { id: actor.id, label: actor.label, superAdmin: actor.superAdmin ?? (() => Promise.resolve(false)), can: actor.can ?? (() => Promise.resolve(false)) },
        host: { log: request.log, ...(request.server.hasDecorator('realtime') ? { publish: (channel, event, payload) => request.server.realtime.publish(channel, event, payload) } : {}) },
      });
    }
  }

  async function makeAppDocuments(request: FastifyRequest, addOnKey: string, hosts: readonly string[], install?: InstalledManifest): Promise<void> {
    if (deps.runtime === undefined || hosts.length === 0) return;
    // The hosts are their installs on the add-on install's database.
    const connectionId = install === undefined || install.row.scopeKey === 'server' ? null : install.row.scopeKey;
    const made = await attachAppDocuments({ meta: deps.meta, addOnKey, hosts, runtime: deps.runtime, createdBy: request.user?.id ?? null, connectionId });
    for (const { app, result } of made) {
      if (result.skipped.length + result.waiting.length + result.refused.length === 0) continue;
      request.log.info({ app, skipped: result.skipped, waiting: result.waiting, refused: result.refused }, 'app document profiles skipped');
    }
  }

  /** The documents of other installed add-ons that suggest this one, made where they were missing: after the runtime knows what it draws. */
  async function makeSuggestedDocuments(request: FastifyRequest, addOnKey: string): Promise<void> {
    if (deps.runtime === undefined) return;
    try {
      for (const { owner, result } of await suggestedDocuments({ meta: deps.meta, addOnKey, runtime: deps.runtime, createdBy: request.user?.id ?? null })) {
        if (result.made.length + result.skipped.length + result.refused.length === 0) continue;
        request.log.info({ owner, made: result.made.length, skipped: result.skipped, refused: result.refused }, 'documents an add-on was waiting for');
      }
    } catch (error) {
      // The add-on is installed by now: what could not be made is made by the next arrival or update.
      request.log.warn({ err: error, addOn: addOnKey }, 'the documents other add-ons were waiting for could not be made');
    }
  }

  /** The app needs a reply carries, in the wire shape. */
  function needsDto(needs: readonly AppNeed[]) {
    return needs.map((need) => ({
      app: need.app,
      appName: need.appName,
      status: need.status,
      need: need.need,
      range: need.range,
      features: need.features.map((feature) => ({ id: feature.id, label: { ...feature.label } })),
    }));
  }

  /** The host's own add-ons, by key: none when the host names no folder. */
  const operatorKeys = async (): Promise<ReadonlySet<string>> => (await deps.operatorAddOns?.()) ?? new Set<string>();

  /** `named`: what the apps are called, read once for a whole list; for those who manage add-ons, like `usedBy`. */
  async function toDto(installed: InstalledManifest, usedBy?: readonly AppNeed[], named?: Readonly<Record<string, string>>): Promise<AddOnDto> {
    const names = named ?? (await packageNames(deps.meta));
    const manifest = parseManifest(installed.document, installed.row.manifestKey);
    const block: AddOnBlock = manifest.addOn;
    // `credentialStatus` deliberately, not `getCredential`: a LIST must never
    // decrypt anything.
    const credential = await manifests.credentialStatus(installed.row.id);
    const copy = { installId: installed.row.id, connectionId: installed.row.scopeKey === SERVER_SCOPE ? null : installed.row.scopeKey, slug: installed.row.instanceSlug };
    const connectionName =
      copy.connectionId === null ? null : ((await deps.meta.db.selectFrom('adminium_connections').select('name').where('id', '=', copy.connectionId).executeTakeFirst())?.name ?? null);
    return {
      key: manifest.key,
      name: manifest.name,
      version: installed.row.version,
      ...copy,
      connectionName,
      connectKind: block.connect.kind,
      connectAccounts: block.connect.accounts !== undefined,
      connected: credential !== null,
      // The one disk read in this DTO. Without it the list is a pure meta read
      // and cannot tell a running add-on from one a redeploy erased.
      missing: !(await packageIsInStore(deps.store, {
        key: manifest.key,
        version: installed.row.version,
      })),
      // What the last load left out of this add-on's code, so the page says it rather than only the server's log.
      notLoaded: (deps.runtime?.()?.problems ?? []).filter((problem) => problem.addOnKey === manifest.key).map((problem) => ({ reason: problem.reason, contract: problem.contract ?? null })),
      // An upload from before O18 under another publisher's name, with bytes nobody vouches for: kept, and said.
      // (A catalogue download records its hash since 0.3.18 and the build's own are pinned, so an unvouched one came from a file.)
      // The host's own: installed at each boot, never uninstalled here.
      ...((await operatorKeys()).has(manifest.key) ? { providedByHost: true as const } : {}),
      ...(manifest.publisher.id !== LOCAL_PUBLISHER_ID &&
      !(await packageVouched(deps.store, await trustSources(deps.meta), manifest.key, installed.row.version))
        ? { uploadedNotLocal: true as const }
        : {}),
      // Held for the server operator's check: visitors are not served it, and its code reaches only this server's admins.
      ...(await (async () => {
        const held = await reviews.held('add-on', manifest.key, installed.row.version);
        return held === null ? {} : { review: heldDto(held) };
      })()),
      ...((): { skin?: { app: string; contract: string } } => {
        const skin = skinBlockOf(installed.document);
        return skin === null ? {} : { skin: { app: skin.of.app, contract: skin.of.contract } };
      })(),
      connectionExpiresAt: credential?.expiresAt ?? null,
      attachments: installed.attachments.map((a) => ({
        attachedTo: a.attachedTo,
        ...(names[a.attachedTo] === undefined ? {} : { name: names[a.attachedTo] }),
        enabled: a.disabledAt === null,
        ...copy,
        hostInstall: a.hostInstall,
      })),
      // Both optional in the schema: an add-on may fill no slot (a data pack
      // the host reads through a typed surface) or provide no contract.
      slots: (block.slots ?? []).map((s) => ({
        slot: s.slot,
        client: s.client,
        order: s.order ?? 0,
      })),
      provides: (block.provides ?? []).map((p) => ({ contract: p.contract, version: p.version })),
      networkAllow: block.network?.allow ?? [],
      // An add-on with sources: the hosts each source may contact, as the install consent lists them.
      ...((block.sources ?? []).length === 0 ? {} : { sources: sourceConsentLines(block) }),
      /*
       * The manifest's declaration, flattened for a form that has to render
       * every variant with one component. `enum`'s options come across because
       * only the manifest knows them; everything else the form derives from
       * `type`.
       */
      settings: (manifest.settings ?? []).map((setting) => ({
        key: setting.key,
        type: setting.type,
        required: setting.required ?? false,
        secret: setting.secret ?? false,
        label: setting.label ?? null,
        help: (setting as { help?: { key: string; fallback: string } }).help ?? null,
        options: setting.type === 'enum' ? [...(setting.enum ?? [])] : [],
      })),
      // The stored NON-SECRET half. A secret is written through connect and
      // read back never, so nothing here can carry one.
      settingValues: await addOnSettingsRepo(deps.meta).valuesForInstall(installed.row.id),
      // The zone its database counts days in, for a settings control of its own that names a day.
      ...((block.slots ?? []).some((s) => s.slot === 'settings.add-on.panel')
        ? { timezone: (installed.row.connectionId === null ? null : await connectionTenantConfig(deps.meta, installed.row.connectionId))?.timezone ?? 'UTC' }
        : {}),
      /*
       * THE PIN, NOT THE BYTES — and one drifted file does not take the list
       * down with it.
       *
       * This used to call `readVerifiedFile` per bundle: a full read plus a
       * fresh sha256, on the route a host calls on EVERY page load, only to
       * discard the bytes and return the hash the pin already recorded. Worse
       * than the cost, `AddOnStoreError` is a plain `Error` rather than an
       * `AppError`, so a single tampered or truncated file rendered as a 500
       * INTERNAL and took the whole list with it — every add-on, every user,
       * and every reply that goes through `toDto` (install, upgrade, connect,
       * patch). "Somebody edited a package on the data volume" is the one
       * signal exists to raise, and it was arriving as an internal fault.
       *
       * Now the integrity value comes from the pin, and a bundle whose pin
       * cannot be read is reported as an integrity of `null` for that ONE
       * bundle. "Checked on read" is unchanged where it matters: the bundle
       * route still re-hashes the bytes it serves.
       */
      hostApi: manifest.addOn.hostApi === 2 ? 2 : 1,
      bundles: (
        await Promise.all(
          bundleEntriesOf(manifest).map(async ({ path, url, ref, panel }) => {
            try {
              const sha256 = await deps.store.pinnedSha256(
                manifest.key,
                installed.row.version,
                path,
              );
              // A slot file's address names its bytes, so it may be kept (`sendBundle`); a page's and a panel's are asked each time.
              // A page a phone may keep has its bytes named too: a browser that remembers what the phone's copy answered would run the old version under the same address.
              const kept = ref !== undefined && (manifest.addOn.pages ?? []).some((page) => page.ref === ref && page.offline !== undefined);
              const at = kept || (ref === undefined && panel === undefined) ? pinnedAddress(url, sha256) : url;
              return { path, url: at, integrity: sriFor(sha256), ...(ref === undefined ? {} : { ref }), ...(panel === undefined ? {} : { panel }) };
            } catch {
              return null;
            }
          }),
        )
      ).filter((bundle): bundle is { path: string; url: string; integrity: string; ref?: string; panel?: string } => bundle !== null),
      usedBy: needsDto(usedBy ?? (await needsOf(deps.meta, manifest.key))),
    };
  }

  /** The installer's dependencies: the same ones for every door that installs. */
  const installer = {
    meta: deps.meta,
    store: deps.store,
    credentialCrypto: deps.credentialCrypto,
    schemaTarget: deps.schemaTarget,
    rebuildRuntime: deps.rebuildRuntime,
    packageReviews: reviews,
    core: deps.core,
    unbuiltWords: deps.unbuiltWords,
    movePages: deps.movePages,
    mapsAnswered: deps.mapsAnswered,
  };

  /** The connect block of an oauth2 manifest, narrowed. */
  function connectOf(manifest: AddOnManifest): OAuthConnect {
    const connect = manifest.addOn.connect;
    if (connect.authorizeUrl === undefined || connect.tokenUrl === undefined) {
      // The validator requires both on an `oauth2` connect, so reaching
      // this means an installed manifest predates that rule.
      throw new ValidationFailedError(
        `"${manifest.key}" declares an OAuth connect without both endpoint URLs.`,
      );
    }
    return {
      authorizeUrl: connect.authorizeUrl,
      tokenUrl: connect.tokenUrl,
      ...(connect.scopes === undefined ? {} : { scopes: connect.scopes }),
    };
  }

  /** Installed + oauth2, or a refusal that says which of the two failed. */
  async function oauthContextFor(request: FastifyRequest, key: string) {
    const installed = await addOnInstallOf(request, key);
    const manifest = parseManifest(installed.document, key);
    if (manifest.addOn.connect.kind !== 'oauth2') {
      throw new ValidationFailedError(
        `"${key}" does not connect over OAuth — its connect kind is ` +
          `"${manifest.addOn.connect.kind}".`,
      );
    }
    // People connect their own accounts through the connect door, and the registration is saved on its own route.
    if (manifest.addOn.connect.accounts !== undefined) {
      throw new ValidationFailedError(`"${key}" keeps an account per person. Save its app registration, then connect from its connected accounts.`, { reason: 'accounts' });
    }
    return { installed, manifest };
  }

  /**
   * Stages an uploaded package under the identity its own manifest declares.
   *
   * The key and version come out of `manifest.json`, read by the store from the
   * verified in-memory unpack before a byte is written, so the package lands
   * under exactly the key its bundle URLs and its install will use. A caller's
   * `asserted` key or version is only checked against it.
   */
  async function stageUpload(
    asserted: { key?: string | undefined; version?: string | undefined },
    tarball: Uint8Array,
    expectedIntegrity: string,
    userId: string | null,
    userLabel: string,
  ): Promise<{ staged: StagedPackage; name: string; review: PackageReview | null }> {
    // The catalogue and the image's bundle only, while the operator keeps uploads off (`trial/own-code.ts`).
    refuseOwnCode('packageUploads');
    // Each upload the operator checks costs the check: a day's are capped.
    await reviews.refuseOverCap();
    // Read before the unpack: `identify` is synchronous, and decides before a byte is written.
    const trust = await trustSources(deps.meta);
    const installedVersions = new Set((await manifests.list('add-on')).map((one) => `${one.row.manifestKey}@${one.row.version}`));
    // While the operator checks uploads, the bytes of each installed version: other bytes under it would replace what is live.
    const installedBytes = new Map<string, string | null>();
    if (reviews.on) {
      for (const id of installedVersions) {
        const at = id.lastIndexOf('@');
        installedBytes.set(id, await reviews.integrityOf('add-on', id.slice(0, at), id.slice(at + 1)));
      }
    }
    // An object, not a `let`: TypeScript cannot see an assignment made inside
    // the callback, and would read a `let` as never assigned below it.
    const read: { manifest?: AddOnManifest } = {};
    let staged: StagedPackage;
    try {
      staged = await deps.store.stage({
        tarball,
        expectedIntegrity,
        identify: (bytes) => {
          const manifest = uploadedManifest(bytes, serverVersion);
          read.manifest = manifest;
          if (asserted.key !== undefined && asserted.key !== manifest.key) {
            throw new ValidationFailedError(
              `The package was uploaded as "${asserted.key}" but its manifest declares "${manifest.key}".`,
              { reason: 'KEY_MISMATCH' },
            );
          }
          if (asserted.version !== undefined && asserted.version !== manifest.version) {
            throw new ValidationFailedError(
              `The package was uploaded as version ${asserted.version} but its manifest declares ${manifest.version}.`,
              { reason: 'VERSION_MISMATCH' },
            );
          }
          /*
           * THE FLOOR, ON THE PATH THAT HAS NO CATALOG.
           *
           * A minimum only the catalogue checks is not a minimum — the same
           * release arrives here as a file, and this is the path an operator
           * reaches for precisely when the catalogue has said no. The manifest
           * is the authority either way: the feed row only copies what this
           * document declares, so refusing on the document refuses the
           * identical fact one step closer to the bytes.
           *
           * LAST OF THE THREE, and the order is deliberate. A caller who
           * asserted the wrong key or version has not established that they
           * meant this package at all, so "you uploaded a different add-on"
           * is the correction to give them; "this needs a newer Adminium" is
           * only true of a package they meant to send.
           */
          /*
           * OTHER BYTES UNDER A VERSION THAT IS LIVE. The store would replace the
           * installed tree in place, so what visitors are served would change
           * before the operator's check. While uploads are checked, a new
           * package takes a new version; the same bytes (a put-back) still pass.
           */
          const live = installedBytes.get(`${manifest.key}@${manifest.version}`);
          if (live !== undefined && live !== expectedIntegrity) {
            throw new AppError(409, 'CONFLICT', `"${manifest.key}" ${manifest.version} is installed with other bytes. Give the new package a new version, so the installed one stays live while it is checked.`, {
              reason: 'VERSION_INSTALLED',
              key: manifest.key,
              version: manifest.version,
            });
          }
          const minimum = manifest.compatibility.minAdminiumVersion;
          if (!meetsMinimum(minimum, serverVersion)) {
            throw new ValidationFailedError(
              `"${manifest.key}" ${manifest.version} needs Adminium ${minimum} or later; this ` +
                `server is ${serverVersion}. Upgrade Adminium before uploading it.`,
              { reason: 'REQUIRES_NEWER_ADMINIUM', minAdminiumVersion: minimum, serverVersion },
            );
          }
          /*
           * AN UPLOAD IS `local`, WITH A `local-` KEY. A file can claim
           * any key and any publisher, so an upload that says `adminium` could
           * take a catalogue add-on's key. It keeps that identity only when
           * Adminium vouches for these very bytes (the build's own, the
           * catalogue's, or a developer's key outside production), or when it
           * is a version installed here being put back after a redeploy lost
           * its files, so what was installed keeps working. Decided here,
           * before a byte is written: a refused upload replaces nothing.
           */
          if (manifest.publisher.id !== LOCAL_PUBLISHER_ID) {
            const vouched = deciderTrusted({ key: manifest.key, version: manifest.version, integrity: expectedIntegrity }, trust);
            const putBack = installedVersions.has(`${manifest.key}@${manifest.version}`);
            if (!vouched && !putBack) {
              throw new ValidationFailedError(
                `"${manifest.key}" says its publisher is "${manifest.publisher.id}", and Adminium can't vouch for these bytes. ` +
                  `An add-on you upload carries the publisher "${LOCAL_PUBLISHER_ID}" and a key that starts "${LOCAL_KEY_PREFIX}" ` +
                  `(for example "${LOCAL_KEY_PREFIX}${manifest.key.replace(/^local-/, '')}"); a catalogue add-on installs from the catalogue.`,
                { reason: 'UPLOAD_NOT_LOCAL', key: manifest.key, version: manifest.version },
              );
            }
          }
          return { key: manifest.key, version: manifest.version };
        },
      });
    } catch (error) {
      const reason = refusalReason(error);
      await auditRepo(deps.meta).append({
        actorKind: 'user',
        actorId: userId,
        actorLabel: userLabel,
        category: 'add-on',
        action: reason === 'INTEGRITY_MISMATCH' ? 'add-on.verify-refused' : 'add-on.unpack-refused',
        changes: {
          after: {
            // What is known of the package, which may be nothing: a refused
            // hash or archive is refused before the manifest is read.
            key: read.manifest?.key ?? asserted.key ?? null,
            version: read.manifest?.version ?? asserted.version ?? null,
            source: 'upload',
            reason,
            bytes: tarball.byteLength,
          },
        },
      });
      // A manifest refusal is already a sentence about this package.
      if (error instanceof AppError) throw error;
      throw new ValidationFailedError(uploadRefusalMessage(error, 'add-on package'), { reason });
    }

    await auditRepo(deps.meta).append({
      actorKind: 'user',
      actorId: userId,
      actorLabel: userLabel,
      category: 'add-on',
      action: 'add-on.staged',
      changes: {
        after: {
          key: staged.key,
          version: staged.version,
          source: 'upload',
          integrity: staged.tree.integrity,
          files: Object.keys(staged.tree.files).length,
        },
      },
    });
    // Held for the operator's check where it is on: a row, told to the operator, or the pass the same bytes had.
    const review = await reviews.recordUpload({ kind: 'add-on', key: staged.key, version: staged.version, sha512: staged.tree.integrity, userId });
    // Always set here: `identify` ran, or the stage above threw.
    return { staged, name: read.manifest?.name ?? staged.key, review };
  }

  return async (app) => {
    // Raw tarball bodies, this plugin's scope only. There is no
    // `@fastify/multipart` in this server and adding one for a single route
    // would be a new dependency on the RCE path; the established idiom for a
    // binary upload here is a scoped parser plus a route-scoped `bodyLimit`
    // (`routes/imports`).
    app.addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer' },
      (_request, body, done) => {
        done(null, body);
      },
    );

    app.get(
      '/add-ons/catalog',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { response: { 200: catalogBrowseReply } },
      },
      async (request) => {
        // NEVER fetches inline. Browsing is a disk read: the bundled set
        // plus whatever the last refresh cached. That is what makes the page
        // work identically on an air-gapped install, and what stops a page load
        // from becoming an outbound call nobody asked for.
        //
        // The prefs read is the one addition and it is a META read, not
        // a network one: the feed carries eight locales per row and the server
        // projects ONE, so the reply keeps a single string per field instead of
        // an 8x multiplier the browser would discard seven-eighths of.
        const [installedList, stagedKeys, cached, prefs] = await Promise.all([
          manifests.list('add-on'),
          deps.store.keys(),
          deps.store.readCatalogCache(),
          userPrefsRepo(deps.meta).resolve(request.user?.id ?? null),
        ]);
        const locale = prefs.locale;

        /*
         * Each key's OLDEST copy: an add-on installed once per database is
         * updated copy by copy, and while any copy is behind the row still
         * offers the newer version, so an update that stopped half way can
         * be taken up again from this page.
         */
        const installed = new Map<string, string>();
        for (const m of installedList) {
          const seen = installed.get(m.row.manifestKey);
          if (seen === undefined || compareSemver(m.row.version, seen) < 0) installed.set(m.row.manifestKey, m.row.version);
        }
        const staged = new Map<string, string>();
        /*
         * Every version on disk per key, not only the newest: an installed row
         * is missing when THAT version is absent, which a newest-only map
         * cannot tell apart from a key whose other version happens to be here.
         * This is `packageIsInStore`'s question asked in bulk — one `versions`
         * call per key rather than one per installed row — and it must stay
         * the same question.
         */
        const onDisk = new Map<string, readonly string[]>();
        for (const key of stagedKeys) {
          const versions = await deps.store.versions(key);
          onDisk.set(key, versions);
          const newest = versions[0];
          if (newest !== undefined) staged.set(key, newest);
        }

        /*
         * The cached feed is parsed BEFORE the staged loop, not after, because
         * D3 makes it the preferred tagline source for rows that are already on
         * disk: a bundled add-on's own `description` is one English string,
         * while the feed has the same line in eight languages. Air-gapped
         * installs have no cache and fall through to the manifest, which is the
         * case that stops the card being blank where it matters most.
         */
        // A cache in an earlier feed format (a server upgraded from 0.2.8 or
        // before still holds its last v1 feed) counts as no cache: its rows are
        // not offered, and `catalogFetchedAt` below says "never" so the page
        // asks for a refresh instead of showing a fetch time for a list it hid.
        const parsedCatalog =
          cached === null || !isCurrentCatalogFormat(cached.document)
            ? null
            : catalogSchema.safeParse(cached.document);
        const feed = new Map(
          parsedCatalog?.success === true
            ? parsedCatalog.data.addOns.map((entry) => [entry.key, entry] as const)
            : [],
        );

        const rows = new Map<string, (typeof entries)[number]>();
        const entries: Array<{
          key: string;
          name: string;
          version: string;
          source: 'bundled' | 'catalog';
          state: 'installed' | 'staged' | 'available' | 'missing';
          upgradeTo: string | null;
          needsNewerAdminium: { version: string; minAdminiumVersion: string } | null;
          tagline: string | null;
          categories: string[];
          connectKind: 'none' | 'api-key' | 'oauth2';
          availability: 'installable' | 'coming-soon';
          author: string | null;
          monogram: string | null;
          lastUpdatedAt: string | null;
        }> = [];

        /** What the catalog shows beside a row's name, or nothing it knows. */
        const displayOf = (listed: DisplayFacts | undefined) => ({
          author: listed?.author ?? null,
          monogram: listed?.monogram ?? null,
          lastUpdatedAt: listed?.lastUpdatedAt ?? null,
        });

        /**
         * A feed row this server is too old for, or null.
         *
         * LISTED, NOT HIDDEN. Dropping such a row would leave an operator
         * searching for an add-on the site advertises and finding nothing,
         * with no way to learn that the answer is "upgrade Adminium". Saying
         * which version it needs turns a mystery into a decision — the app
         * shelf's ruling, applied to the same question.
         */
        function blockedBy(
          entry: { version: string; minAdminiumVersion: string },
        ): { version: string; minAdminiumVersion: string } | null {
          return meetsMinimum(entry.minAdminiumVersion, serverVersion)
            ? null
            : { version: entry.version, minAdminiumVersion: entry.minAdminiumVersion };
        }

        // Everything on disk first: it needs no network to be true. A retired add-on is listed only where it is installed (`retired.ts`).
        for (const [key, version] of staged) {
          if (isRetiredAddOn(key) && !installed.has(key)) continue;
          let name = key;
          let described: string | null = null;
          let categories: string[] = [];
          let connectKind: 'none' | 'api-key' | 'oauth2' = 'none';
          try {
            const document = JSON.parse(
              (await deps.store.readFile(key, version, 'manifest.json')).toString('utf8'),
            ) as {
              name?: string;
              // `i18nMessageSchema` — a catalog key plus its English fallback.
              // The server renders no bundles, so the fallback is what it has.
              description?: { fallback?: string };
              categories?: string[];
              addOn?: { connect?: { kind?: 'none' | 'api-key' | 'oauth2' } };
            };
            name = document.name ?? key;
            described = document.description?.fallback ?? null;
            categories = document.categories ?? [];
            connectKind = document.addOn?.connect?.kind ?? 'none';
          } catch {
            // A staged tree we cannot read a name out of is still worth listing
            // by key — hiding it would leave bytes on disk nothing accounts for.
          }
          const current = installed.get(key);
          const listed = feed.get(key);
          const row = {
            key,
            name,
            version: current ?? version,
            source: 'bundled' as const,
            state: (current === undefined ? 'staged' : 'installed') as 'staged' | 'installed',
            upgradeTo:
              current !== undefined && compareSemver(version, current) > 0 ? version : null,
            // Filled by the feed pass below, which is the only thing that
            // knows a version this server cannot take. A package already on
            // disk got here through a download or an upload, and both of
            // those refuse a floor above this server.
            needsNewerAdminium: null,
            // D3's order: the feed's localized line, else this tree's own.
            tagline: pickLocalized(listed?.tagline, locale) ?? described,
            categories: categories.length > 0 ? categories : (listed?.categories ?? []),
            connectKind,
            availability: 'installable' as const,
            ...displayOf(listed),
          };
          entries.push(row);
          rows.set(key, row);
        }

        // Then anything the last refresh offered that is not already accounted
        // for. `source: 'catalog'` is the honest label: these need the network.
        // Only while the list is on: a list someone switched off is not shown from
        // what was fetched before (the Apps page has always read it so).
        const online = (await deps.catalog?.isEnabled()) ?? false;
        for (const entry of online ? feed.values() : []) {
          if (isRetiredAddOn(entry.key) && !installed.has(entry.key)) continue;
          const blocked = blockedBy(entry);
          const existing = rows.get(entry.key);
          if (existing === undefined) {
            const current = installed.get(entry.key);
            // A newer release, offered only when this server can take it.
            // `upgradeTo` is what the Upgrade button acts on, so pointing it
            // at a version the download route refuses would be an action that
            // cannot succeed; the refusal goes in `needsNewerAdminium`, which
            // is a sentence rather than a button.
            const newer = current !== undefined && compareSemver(entry.version, current) > 0;
            entries.push({
              key: entry.key,
              // This used to read `entry.name['en_US']` — a key the feed
              // has never carried — so every row here was labelled with its own
              // slug. `pickLocalized` reaches `en` for six locales and `zh-cn`
              // / `zh-tw` for the other two.
              name: pickLocalized(entry.name, locale) ?? entry.key,
              version: current ?? entry.version,
              source: 'catalog',
              state: current === undefined ? 'available' : 'installed',
              upgradeTo: newer && blocked === null ? entry.version : null,
              // For a row with nothing installed the blocked release IS the
              // row; for an installed one it is the upgrade it cannot take.
              needsNewerAdminium: current === undefined || newer ? blocked : null,
              tagline: pickLocalized(entry.tagline, locale),
              categories: entry.categories,
              connectKind: entry.connect.kind,
              availability: 'installable',
              ...displayOf(entry),
            });
            continue;
          }
          // Already on disk, but the catalog may know a newer version.
          const current = installed.get(entry.key) ?? existing.version;
          if (compareSemver(entry.version, current) > 0) {
            if (blocked === null) existing.upgradeTo = entry.version;
            // A blocked release no newer than one already on disk and usable
            // is not news — the operator has a version to move to either way.
            else if (
              existing.upgradeTo === null ||
              compareSemver(entry.version, existing.upgradeTo) > 0
            ) {
              existing.needsNewerAdminium = blocked;
            }
          }
        }

        /*
         * LISTED, NOT DOWNLOADABLE: an add-on the site marks coming soon, or
         * one whose every release needs a newer Adminium. A row of its own
         * when nothing here knows the key — the card says which it is instead
         * of offering an Install the download route refuses; for an add-on
         * already here, a too-new release is the upgrade it cannot take.
         */
        const unavailable = online && parsedCatalog?.success === true ? parsedCatalog.data.unavailable : [];
        for (const listed of unavailable) {
          const existing = rows.get(listed.key) ?? entries.find((entry) => entry.key === listed.key);
          const blocked =
            listed.availability === 'too-new' && listed.version !== null && listed.minAdminiumVersion !== null
              ? { version: listed.version, minAdminiumVersion: listed.minAdminiumVersion }
              : null;
          if (existing !== undefined) {
            if (blocked !== null && compareSemver(blocked.version, existing.version) > 0 && existing.needsNewerAdminium === null) {
              existing.needsNewerAdminium = blocked;
            }
            continue;
          }
          entries.push({
            key: listed.key,
            name: pickLocalized(listed.name, locale) ?? listed.key,
            version: listed.version ?? '',
            source: 'catalog',
            state: 'available',
            upgradeTo: null,
            needsNewerAdminium: blocked,
            tagline: pickLocalized(listed.tagline, locale),
            categories: listed.categories,
            connectKind: 'none',
            availability: listed.availability === 'coming-soon' ? 'coming-soon' : 'installable',
            ...displayOf(listed),
          });
        }

        /*
         * INSTALLED, BUT NOT HERE. Both loops above start from bytes — what is
         * on disk, then what the last feed refresh cached — so an installed
         * add-on whose files a redeploy wiped reached this point either
         * labelled `installed` (if the feed happened to carry it) or not at all
         * (every uploaded add-on, and every install with no cached feed). The
         * meta store is the only witness that it was ever installed, so this
         * pass is the one that reads from it.
         */
        for (const [key, version] of installed) {
          if ((onDisk.get(key) ?? []).includes(version)) continue;
          const fromFeed = feed.get(key);
          const listed = rows.get(key) ?? entries.find((entry) => entry.key === key);
          if (listed !== undefined) {
            listed.state = 'missing';
            listed.version = version;
            // Nothing to upgrade TO when there is nothing here to upgrade.
            listed.upgradeTo = null;
            // Re-stated for what this row now is. Whatever the feed pass
            // decided was about an UPGRADE from a version that turns out not
            // to be here; the only question left is whether the release the
            // feed offers can be downloaded back at all.
            listed.needsNewerAdminium = fromFeed === undefined ? null : blockedBy(fromFeed);
            continue;
          }
          entries.push({
            key,
            name: pickLocalized(fromFeed?.name, locale) ?? key,
            version,
            source: fromFeed === undefined ? 'bundled' : 'catalog',
            state: 'missing',
            upgradeTo: null,
            // Re-acquiring is this row's only action, and it is a download —
            // so a feed row above this server's floor must say so here too,
            // or the button is one the download route will refuse.
            needsNewerAdminium: fromFeed === undefined ? null : blockedBy(fromFeed),
            tagline: pickLocalized(fromFeed?.tagline, locale),
            categories: fromFeed?.categories ?? [],
            connectKind: fromFeed?.connect.kind ?? 'none',
            availability: 'installable',
            ...displayOf(fromFeed),
          });
        }

        entries.sort((a, b) => (a.key < b.key ? -1 : 1));
        return {
          // The Update button downloads first what only the catalog has.
          addOns: entries.map((entry) => ({ ...entry, upgradeStaged: entry.upgradeTo !== null && (onDisk.get(entry.key) ?? []).includes(entry.upgradeTo) })),
          catalogFetchedAt: parsedCatalog?.success === true ? (cached?.fetchedAt ?? null) : null,
          onlineEnabled: online,
          // The list is being asked for now (the server just started, or someone pressed "Check for newer"): the page reads again.
          refreshing: online && (await jobsRepo(deps.meta).active(CATALOG_REFRESH_KIND)) !== null,
          // Uploads the server's operator refused lately, with its words: the page tells the admin why they are gone.
          ...(reviews.on ? { refusedUploads: (await reviews.recentRefusals()).filter((one) => one.kind === 'add-on').map(({ key, version, reason, decidedAt }) => ({ key, version, reason, decidedAt })) } : {}),
        };
      },
    );

    app.put(
      '/add-ons/catalog',
      {
        /*
         * `manifests.manage`, NOT `settings.manage` — the separation, in one route.
         *
         * This is a settings-registry boolean and every other one lives under
         * `/settings/*`, which is gated on `settings.manage`. Putting it there
         * would hand the switch that decides whether this deployment talks to a
         * package registry to everyone who can rename the workspace, and would
         * undo the un-reserving that wave did on purpose.
         */
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { body: catalogSettingsBody, response: { 200: catalogSettingsReply } },
      },
      async (request) => {
        const settings = settingsRepo(deps.meta);
        const before = (await settings.get(CATALOG_ENABLED_SETTING)) === true;
        const { enabled } = request.body;
        await settings.set(CATALOG_ENABLED_SETTING, enabled, {
          updatedBy: request.user?.id ?? null,
        });

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.catalog-toggled',
          changes: { before: { onlineEnabled: before }, after: { onlineEnabled: enabled } },
        });

        /*
         * The EFFECTIVE state, which is not always what was asked for. An
         * environment veto outranks the stored setting, and the reply says so
         * rather than letting the page render a switch that silently disagrees
         * with what the server will actually do.
         */
        const allowed = deps.catalog?.networkFeaturesAllowed() ?? false;
        return { onlineEnabled: enabled && allowed, vetoed: enabled && !allowed };
      },
    );

    /*
     * THE SKINS CATALOG (`skins/catalog.ts`): what Studio's Skins view lists.
     * Fetched when someone opens Skins (`?refresh=true`) or when no list is
     * kept, behind the add-on catalogue's own switches; the kept list is what
     * a skin's download is checked against. `?app=` keeps the skins for those
     * apps; the list kept is always the whole one.
     */
    app.get(
      '/add-ons/skins',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { querystring: skinsQuery, response: { 200: skinsReply } },
      },
      async (request) => {
        const apps = (request.query.app ?? '').split(',').map((a) => a.trim()).filter((a) => a !== '');
        const online = (await deps.catalog?.isEnabled()) ?? false;
        let catalog = await readSkinsCache(deps.store);
        let refusal: string | null = null;
        if (online && deps.catalog?.fetchSkins !== undefined && (request.query.refresh === 'true' || catalog === null)) {
          try {
            catalog = await deps.catalog.fetchSkins([]);
            await writeSkinsCache(deps.store, catalog);
          } catch (error) {
            refusal = error instanceof AddOnCatalogError ? error.reason : 'UNKNOWN';
          }
        }
        const forApps = <T extends { app: unknown }>(rows: readonly T[], appOf: (row: T) => string) => (apps.length === 0 ? [...rows] : rows.filter((row) => apps.includes(appOf(row))));
        // Each app's installs (shops), and the database each reads: which shops have a skin is read from its copies there.
        const surfaceSettings = request.server.hasDecorator('surfaceSettings') ? (request.server.surfaceSettings ?? undefined) : undefined;
        const current = surfaceSettings === undefined ? null : await surfaceSettings.read();
        const installsOf = (appKey: string) => Object.keys(current?.installs ?? {}).filter((address) => address === appKey || address.startsWith(`${appKey}~`)).sort();
        // Each skin's fit against what this server serves (one build per app, N16), and what of it is installed here.
        const speaks = new Map<string, Awaited<ReturnType<typeof request.server.servedSkinContractOf>>>();
        const skins = [];
        for (const skin of forApps(catalog?.skins ?? [], (s) => s.app.key)) {
          if (!speaks.has(skin.app.key)) speaks.set(skin.app.key, request.server.hasDecorator('servedSkinContractOf') ? await request.server.servedSkinContractOf(skin.app.key) : null);
          const contract = speaks.get(skin.app.key) ?? null;
          const why: 'NO_APP' | 'CONTRACT' | null = contract === null ? 'NO_APP' : (fitProblem("the skin's contract", contract.contract, skin.app.contract) === null && fitProblem('the kit', KIT_VERSION, contract.kit) === null ? null : 'CONTRACT');
          const copies = (await manifests.listByKey(skin.key)).filter((one) => one.row.status === 'installed');
          const installed = [...new Set(copies.map((one) => one.row.version))];
          // A shop has it when its database holds a copy (one database: every shop of the app does).
          const shops = copies.length === 0 ? [] : installsOf(skin.app.key).filter((address) => {
            const connectionId = current?.installs?.[address]?.connectionId ?? null;
            return connectionId === null || copies.some((one) => one.row.connectionId === connectionId);
          });
          skins.push({ ...skin, fit: { fits: why === null, speaks: contract?.contract ?? null, why }, installed, shops });
        }
        return {
          online,
          fetchedAt: catalog?.fetchedAt ?? null,
          refusal,
          skins,
          withdrawn: forApps(catalog?.withdrawn ?? [], (w) => w.app),
          everyInstall: await settingsRepo(deps.meta).get('skins.everyInstall'),
          installs: Object.fromEntries([...new Set([...skins.map((skin) => skin.app.key), ...apps])].map((appKey) => [appKey, installsOf(appKey)])),
        };
      },
    );

    /*
     * "USE ON…": a skin package on chosen installs of its app, in one call.
     * Skins install per database, so for each install it is installed into
     * that install's database where it isn't yet, then attached there, and it
     * becomes that install's own choice (`skins.installChoice`): what its
     * surfaces set to "Same as the install" wear. A surface's own pick stays
     * the surfaces page's (`PUT …/customer-surfaces`).
     * The package must be staged (uploaded, or downloaded from the catalog).
     */
    app.post(
      '/add-ons/skins/:key/use',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: useSkinBody, response: { 200: useSkinReply } },
      },
      async (request) => {
        const { key } = request.params;
        const { version } = request.body;
        let document: unknown = null;
        try {
          document = JSON.parse((await deps.store.readFile(key, version, 'manifest.json')).toString('utf8')) as unknown;
        } catch {
          // key-wide: one version of a package is every copy's document.
          document = (await manifests.listByKey(key)).find((one) => one.row.version === version)?.document ?? null;
        }
        const block = document === null ? null : skinBlockOf(document);
        if (block === null) throw new NotFoundError(`No skin package ${key}@${version} is on this server: download or upload it first.`, { key, version });
        const appKey = block.of.app;
        const surfaceSettings = request.server.hasDecorator('surfaceSettings') ? (request.server.surfaceSettings ?? undefined) : undefined;
        const current = surfaceSettings === undefined ? null : await surfaceSettings.read();
        const results: { address: string; change: 'installed' | 'attached' | 'enabled' | 'unchanged' }[] = [];
        const addresses = request.body.installs === 'all' ? Object.keys(current?.installs ?? {}).filter((address) => address === appKey || address.startsWith(`${appKey}~`)).sort() : request.body.installs;
        for (const address of addresses) {
          if (address !== appKey && !address.startsWith(`${appKey}~`)) throw new ValidationFailedError(`${address} is not an install of ${appKey}, which ${key} is for.`, { reason: 'OTHER_APP', address });
          const install = current?.installs?.[address];
          if (install === undefined) throw new NotFoundError(`${address} is not installed here.`, { address });
          const connectionId = install.connectionId ?? undefined;
          const present = (await manifests.listByKey(key)).find((one) => one.row.status === 'installed' && (connectionId === undefined || one.row.connectionId === connectionId));
          if (present === undefined) {
            await installAddOn(installer, { key, version, attachTo: [appKey], connectionId, actor: actorOf(request), host: { log: request.log } });
            results.push({ address, change: 'installed' });
          } else {
            const { change } = await attachAddOn(installer, { key, host: appKey, connectionId, actor: actorOf(request) });
            results.push({ address, change: change ?? 'unchanged' });
          }
        }
        // It is each shop's own choice now: its surfaces that follow the shop wear it, whatever was attached before.
        const choices = await settingsRepo(deps.meta).get('skins.installChoice');
        const next = { ...choices };
        for (const address of addresses) {
          const installId = current?.installs?.[address]?.id;
          if (installId !== undefined) next[installId] = key;
        }
        await settingsRepo(deps.meta).set('skins.installChoice', next, { updatedBy: request.user?.id ?? null, at: Date.now() });
        return { key, version, app: appKey, installs: results };
      },
    );

    /*
     * THE EVERY-INSTALL SWITCH: one skin worn by every install of an app, on
     * each surface that follows its install; a surface with its own pick
     * keeps it (`skinPackageOf` reads it at serve time; nothing stored per
     * install changes). Needs both manifests and settings: it changes every
     * partner's shop. The reply and the audit entry list exactly what it
     * changes: the installs, and the surfaces it does not reach.
     */
    app.put(
      '/add-ons/skins/every-install/:appKey',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: everyInstallParams, body: everyInstallBody, response: { 200: everyInstallReply } },
      },
      async (request) => {
        if (!(await request.can(PERMISSIONS.settingsManage))) throw new ForbiddenError('Choosing a skin for every install also needs the server settings permission.', 'FORBIDDEN', { reason: 'NO_SETTINGS_ACCESS' });
        const { appKey } = request.params;
        const settings = settingsRepo(deps.meta);
        const all = await settings.get('skins.everyInstall');
        const before = all[appKey] ?? null;
        const next = { ...all };
        if (request.body.skin === null) delete next[appKey];
        else {
          const { key, version } = request.body.skin;
          const installedSomewhere = (await manifests.listByKey(key)).some((one) => one.row.version === version && one.row.status === 'installed' && one.row.kind === 'add-on');
          let document: unknown = null;
          try {
            document = JSON.parse((await deps.store.readFile(key, version, 'manifest.json')).toString('utf8')) as unknown;
          } catch {
            document = null;
          }
          const block = !installedSomewhere || document === null ? null : skinBlockOf(document);
          if (block === null || block.of.app !== appKey) throw new NotFoundError(`No installed skin ${key}@${version} for ${appKey} is on this server.`, { key, version });
          next[appKey] = { key, version };
        }
        await settings.set('skins.everyInstall', next, { updatedBy: request.user?.id ?? null, at: Date.now() });
        // What it reaches: each install of the app, and each surface; one with its own pick keeps it.
        const surfaceSettings = request.server.hasDecorator('surfaceSettings') ? (request.server.surfaceSettings ?? undefined) : undefined;
        surfaceSettings?.invalidate?.();
        const current = surfaceSettings === undefined ? null : await surfaceSettings.read();
        const addresses = Object.keys(current?.installs ?? {}).filter((address) => address === appKey || address.startsWith(`${appKey}~`)).sort();
        const installs = addresses.map((address) => {
          const surfaces = current === null ? [] : customerSurfacesOf(current, address);
          return {
            address,
            follows: surfaces.filter((surface) => surface.skin === undefined).map((surface) => surface.id),
            keeps: surfaces.filter((surface) => surface.skin !== undefined).map((surface) => ({ id: surface.id, skin: surface.skin ?? null })),
          };
        });
        await app.rbac.audit(request, { category: 'system', action: 'skins.every-install', changes: { before: { appKey, skin: before }, after: { appKey, skin: next[appKey] ?? null, installs } } });
        return { appKey, skin: next[appKey] ?? null, installs };
      },
    );

    app.post(
      '/add-ons/catalog/refresh',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('worker') },
        schema: { response: { 200: refreshCatalogReply } },
      },
      async (request) => {
        // The typed refusal asks for. Checked HERE as well as inside the
        // job so an operator pressing the button gets an answer, rather than a
        // job that silently reports "disabled" into a log they are not reading.
        if (deps.catalog === undefined || !(await deps.catalog.isEnabled())) {
          throw new ValidationFailedError(
            'The online add-on catalog is off. The add-ons bundled with this build are ' +
              'available without it.',
            { code: 'CATALOG_DISABLED' },
          );
        }
        const job = await enqueueCatalogRefresh(deps.meta, {
          userId: request.user?.id ?? undefined,
        });
        return { jobId: job.id };
      },
    );

    app.post(
      '/add-ons/download',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('worker') },
        schema: { body: downloadAddOnBody, response: { 200: downloadAddOnReply } },
      },
      async (request) => {
        if (deps.catalog === undefined || !(await deps.catalog.isEnabled())) {
          throw new ValidationFailedError(
            'The online add-on catalog is off, so nothing can be downloaded. Upload the ' +
              'package instead, or switch the catalog on.',
            { code: 'CATALOG_DISABLED' },
          );
        }

        const { key, version } = request.body;
        /*
         * The cached row and the minimum it declares, checked before a job
         * exists, so the page is told at once instead of watching a job fail.
         * The job checks both again: the cache may be refreshed in between.
         */
        let entry;
        try {
          entry = await downloadableFromCache({ meta: deps.meta, store: deps.store }, key, version);
        } catch (error) {
          if (error instanceof AddOnCatalogError) {
            throw new ValidationFailedError(error.message, { code: error.reason });
          }
          throw error;
        }
        if (!meetsMinimum(entry.minAdminiumVersion, serverVersion)) {
          throw new ValidationFailedError(
            `"${key}" ${version} needs Adminium ${entry.minAdminiumVersion} or later; this ` +
              `server is ${serverVersion}. Upgrade Adminium to install it.`,
            {
              code: 'REQUIRES_NEWER_ADMINIUM',
              minAdminiumVersion: entry.minAdminiumVersion,
              serverVersion,
            },
          );
        }

        // Enqueued through the repo, NEVER through `POST /jobs`: the kind is
        // internal-only because its integrity value comes from the cached
        // catalog, and a caller who could hand-craft the payload would be
        // choosing their own.
        const job = await enqueueAddOnDownload(deps.meta, {
          key,
          version,
          userId: request.user?.id ?? undefined,
        });
        return { jobId: job.id };
      },
    );

    app.post(
      '/add-ons/upload',
      {
        /*
         * `onRequest` AS WELL AS `preHandler`, and the phase is the point.
         *
         * Fastify parses the body BEFORE `preValidation` and `preHandler`, so
         * `manifests.manage` below — and the global CSRF check — both run with
         * up to 32 MB already buffered from a caller nobody has authenticated.
         * `onRequest` fires before the parser, so an anonymous request is
         * refused at the headers rather than after the bytes.
         *
         * It does not replace the RBAC guard: this one only asks whether there
         * is a session, and installing an add-on needs a good deal more than
         * that. It is the cheap half, in the only phase where cheap is
         * available.
         */
        // Then the operator's word, still before the body: an upload refused is not buffered first.
        onRequest: [app.requireAuth, refuseOwnCodeHook('packageUploads')],
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        bodyLimit: UPLOAD_BODY_LIMIT,
        schema: { querystring: uploadAddOnQuery, response: { 200: stagedPackageReply } },
      },
      async (request) => {
        // D4: sideload is a first-class source, not an escape hatch. It runs
        // the IDENTICAL verify-then-hardened-unpack path as a download — one
        // code path for bundled, downloaded and uploaded packages — so an
        // air-gapped operator gets the same guarantees, not a softer set.
        const body = request.body;
        if (!Buffer.isBuffer(body) || body.byteLength === 0) {
          throw new ValidationFailedError(
            'Send the package as a raw `application/octet-stream` body — the add-on’s .tgz, ' +
              'as downloaded from https://downloads.adminium.dev.',
          );
        }
        const { key, version, expectedSha512 } = request.query;
        const { staged, name, review } = await stageUpload(
          { key, version },
          new Uint8Array(body),
          expectedSha512,
          request.user?.id ?? null,
          request.user?.email ?? 'unknown',
        );
        // key-wide: whether this version is the one installed, on any database (one version per server).
        const installed = (await manifests.listByKey(staged.key)).find((one) => one.row.version === staged.version) ?? null;
        if (installed !== null && installed.row.version === staged.version) {
          await deps.rebuildRuntime?.();
        }
        /*
         * A PACKAGE WHOSE CODE WOULD DECIDE INSIDE A SAVE, FROM A FILE. Nothing
         * vouches for these bytes (they are not the build's own, and the
         * catalogue did not name them), so the code will not run. The package
         * is KEPT — it can still be installed, with that code left out — and
         * the person is told now rather than at the first refused save.
         */
        const untrusted = await untrustedCodeOf(staged);
        if (untrusted === 'decides') throw new AddOnUntrustedError(staged.key, staged.version);
        return {
          key: staged.key,
          version: staged.version,
          name,
          files: Object.keys(staged.tree.files).length,
          integrity: staged.tree.integrity,
          // Any other code nobody vouches for: stored and installable, and said in the reply, as the plan says it.
          ...(untrusted === 'runs' ? { providerWillNotRun: true as const } : {}),
          // Held for the operator's check: installable once it passes.
          ...(review === null ? {} : { review: reviewDto(review) }),
        };
      },
    );

    app.delete(
      '/add-ons/staged/:key/:version',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: stagedParams, response: { 200: discardStagedReply } },
      },
      async (request) => {
        const { key, version } = request.params;
        // Declining to install must not be a dead end: downloaded bytes
        // an operator decided against should be removable without installing
        // them first. Refusing to discard an INSTALLED version is the one
        // guard — that path is uninstall, which has different consequences and
        // a different confirm.
        // key-wide: installed at this version on any database is installed.
        const installed = (await manifests.listByKey(key)).find((one) => one.row.version === version) ?? null;
        if (installed !== null && installed.row.version === version) {
          throw new ConflictError(
            `"${key}@${version}" is installed, not merely staged. Uninstall it instead.`,
          );
        }
        await deps.store.removeVersion(key, version);
        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.deleted',
          changes: { after: { key, version, staged: true } },
        });
        return { key, version, discarded: true };
      },
    );

    app.post(
      '/add-ons/:key/upgrade',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: upgradeAddOnBody, response: { 200: upgradeAddOnReply } },
      },
      async (request) => {
        // Re-validate, re-check `attaches`, re-hash. An upgrade is NOT a
        // reinstall — the hosts it is mounted on and the credential it was
        // given both survive it, which is why it is a version bump on the
        // existing row rather than an uninstall/install pair. The body is the
        // installer's, shared with an app install's "update it too".
        // One install at a time: each copy of an add-on is updated (and reviewed) on its own.
        const target = await addOnInstallOf(request, request.params.key);
        const { installed, from, to, pruned } = await upgradeAddOn(installer, {
          key: request.params.key,
          installId: target.row.id,
          actor: actorOf(request),
          roleTables: request.body?.roleTables,
          tablesClosed: request.body?.tablesClosed,
        });
        // The new version may draw a document another add-on has been waiting for (a purchase order): made now, as at an install.
        await makeSuggestedDocuments(request, request.params.key);
        // …or one an app it is connected to has been waiting for (a kind the old version did not draw).
        await makeAppDocuments(request, request.params.key, installed.attachments.map((attachment) => attachment.attachedTo), installed);
        return { addOn: await toDto(installed), from, to, pruned };
      },
    );

    app.post(
      '/add-ons/:key/update/plan',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        // A check: it reads the database and writes nothing.
        config: { audit: auditExempt('a plan of what an update would change; nothing is written') },
        schema: { params: addOnKeyParams, body: updateAddOnPlanBody, response: { 200: updateAddOnPlanReply } },
      },
      async (request) => {
        const install = await addOnInstallOf(request, request.params.key);
        const { plan, from, to, connectionId, checksum, manifest, roleTables, publicWider, tablesClosed } = await planAddOnUpdate(installer, { key: request.params.key, to: request.body.to, installId: install.row.id });
        const attached = install.attachments.map((attachment) => attachment.attachedTo);
        const publicAccess = connectionId === null ? undefined : await publicPlanOf(request, manifest, connectionId, attached);
        return {
          plan,
          from,
          to,
          connectionId,
          ...(checksum === undefined ? {} : { checksum }),
          ...(publicAccess === undefined ? {} : { publicAccess }),
          ...(roleTables.length === 0 ? {} : { roleTables }),
          ...(publicWider.length === 0 ? {} : { publicWider }),
          ...(tablesClosed.length === 0 ? {} : { tablesClosed, tablesClosedMark: tablesClosedMark(tablesClosed) }),
        };
      },
    );

    app.post(
      '/add-ons/:key/update',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: updateAddOnBody, response: { 200: updateAddOnReply } },
      },
      async (request) => {
        /*
         * The update that may change the add-on's own tables: what the
         * version adds to them, then its pages, roles and rules as an app's
         * update writes them. The old `/upgrade` stays the door that never
         * touches a table.
         */
        // One install at a time: each copy of an add-on is updated (and reviewed) on its own.
        const target = await addOnInstallOf(request, request.params.key);
        const { installed, from, to, pruned, connectionId, created, reused, written } = await updateAddOn(installer, {
          key: request.params.key,
          installId: target.row.id,
          to: request.body.to,
          planChecksum: request.body.planChecksum,
          connectionId: request.body.connectionId,
          publicAccess: request.body.publicAccess,
          roleTables: request.body.roleTables,
          publicWider: request.body.publicWider,
          tablesClosed: request.body.tablesClosed,
          actor: actorOf(request),
          host: {
            log: request.log,
            ...(request.server.hasDecorator('realtime') ? { publish: (channel, event, payload) => request.server.realtime.publish(channel, event, payload) } : {}),
          },
        });
        // A version that draws a kind another add-on was waiting for: made now, not at that add-on's next update.
        await makeSuggestedDocuments(request, request.params.key);
        // A version an app's part was waiting for (the one before was out of the app's range): the part is put in.
        await putInWaitingParts(request, installed.attachments.map((attachment) => attachment.attachedTo));
        // …and a document of an app it is connected to that waited for a version drawing its kind: made now.
        await makeAppDocuments(request, request.params.key, installed.attachments.map((attachment) => attachment.attachedTo), installed);
        const { pages, rules, roles, outbox, documents, seeds, seedsKept, publicAccess, publicAccessByApp, publicAccessRemoved } = written ?? {};
        return {
          addOn: await toDto(installed),
          from,
          to,
          pruned,
          ...(connectionId === undefined ? {} : { connectionId }),
          ...(created === undefined ? {} : { schema: { created, reused: reused ?? [] } }),
          ...(written === undefined ? {} : { pages, rules, roles, outbox, documents, seeds, seedsKept, publicAccess, publicAccessByApp, publicAccessRemoved }),
        };
      },
    );

    app.get(
      '/add-ons',
      {
        /*
         * AUTHENTICATED, not `manifests.manage` — this is the list a HOST reads
         * on every page load, and it carries no secret.
         *
         * [The guard was MISSING until 2026-08-31, found by the round trip on
         * its first real run.] The comment that stood here said "Authenticated"
         * and no `preHandler` said so, and nothing caught it: `compose.ts` has
         * no ambient auth hook — every route in this server guards itself — so
         * a docblock was the entire control. Anonymous, the reply named every
         * installed add-on, its version, WHETHER IT IS CONNECTED, the exact
         * hosts each one may contact, and the URL of every bundle. That is a
         * map of an operator's integrations handed to anyone who asked, and it
         * is exactly the class of defect D6 says a green suite cannot find.
         */
        preHandler: app.requireAuth,
        schema: { response: { 200: addOnListReply } },
      },
      async (request) => {
        /*
         * WHO USES WHAT is for those who manage add-ons: this list is read by
         * every signed-in person (a host reads it on each page load), and the
         * apps an instance runs, with their status, are not theirs to map.
         * Everyone else gets an empty list. One read of every app's needs for
         * the whole list, not one per row.
         */
        const mayManage = typeof request.can !== 'function' || (await request.can(PERMISSIONS.manifestsManage));
        const installs = await manifests.list('add-on');
        if (mayManage) {
          const needs = await needsByAddOn(deps.meta);
          const names = await packageNames(deps.meta);
          return { addOns: await Promise.all(installs.map((installed) => toDto(installed, needs.get(installed.row.manifestKey) ?? [], names))) };
        }
        /*
         * A copy names its database (its connection id, its slug). Someone who
         * does not manage add-ons is told only of the copies on databases they
         * reach (and of those kept once per server), as every list that names
         * an install; and a copy's settings values only where they may change
         * them.
         */
        const reaches = installReachOf(deps.meta, request);
        const principal = getPrincipal(request);
        /*
         * Someone who opens only an app's own screens (a print shop's counter)
         * is told only of the add-ons connected to their apps, and of no other
         * app they are connected to: what a screen of theirs needs to know
         * (that DHL is there, so "Book a collection" shows), and nothing of
         * the rest of the server.
         */
        const set = request.server.hasDecorator('rbac') ? await request.server.rbac.resolve(request) : null;
        const screensOnly = set?.screensOnly ?? null;
        // Their copies of their apps, where their roles name them: a copy of the same app on another database is not theirs.
        // An attachment that names no copy (made before an app could have two) is the app's, as it always was.
        const copies = set?.screensOnlyInstalls ?? [];
        const ofTheirs = (attachment: { attachedTo: string; hostInstall?: string | undefined }): boolean =>
          screensOnly !== null && screensOnly.includes(attachment.attachedTo) && (copies.length === 0 || (attachment.hostInstall ?? '') === '' || copies.includes(attachment.hostInstall ?? ''));
        const theirs = (installed: InstalledManifest): boolean => screensOnly === null || installed.attachments.some(ofTheirs);
        const reached = (await Promise.all(installs.map(async (installed) => ((await reaches(installed)) && theirs(installed) ? installed : null)))).filter((installed): installed is InstalledManifest => installed !== null);
        return {
          addOns: await Promise.all(
            reached.map(async (installed) => {
              const whole = await toDto(installed, [], {});
              const addOn = screensOnly === null ? whole : { ...whole, attachments: whole.attachments.filter(ofTheirs) };
              const settingsHeld = principal !== null && (await addOnSettingsGrantHeld(deps.meta, principal, installed));
              // A page kept behind a permission is named only to who may open it, and a panel's only to who holds its permission (its route asks the rest).
              const listed = parseManifest(installed.document, installed.row.manifestKey);
              const open = await Promise.all(
                addOn.bundles.map(async (bundle) => (bundle.ref === undefined || (await mayOpenAddOnPage((permission) => request.can(permission), listed, bundle.ref))) && (bundle.panel === undefined || (await request.can(addOnPagePermission(bundle.panel))))),
              );
              // A screen of theirs is told that the add-on is there, never what its settings hold, whatever their role may change.
              // And only of the code their screens draw from the list: a slot fill of the staff side. A page is the dashboard's.
              const staffFiles = screensOnly === null ? null : staffSlotFilesOf(listed);
              const drawn = (bundle: { path: string; ref?: string | undefined; panel?: string | undefined }): boolean =>
                staffFiles === null || (bundle.ref === undefined && bundle.panel === undefined && staffFiles.has(bundle.path));
              return { ...addOn, settingValues: settingsHeld && screensOnly === null ? addOn.settingValues : {}, bundles: addOn.bundles.filter((bundle, index) => open[index] && drawn(bundle)) };
            }),
          ),
        };
      },
    );

    /*
     * A SHOP'S OWN SKIN PACKAGE, per shop it is attached to: whether that shop wears it, and when it doesn't,
     * why, with the place in the package and the reason, as the server works
     * it out each time the shop's config is served.
     */
    app.get(
      '/add-ons/:key/skin',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: addOnKeyParams, response: { 200: skinStateReply } },
      },
      async (request) => {
        const copies = (await manifests.listByKey(request.params.key)).filter((one) => one.row.kind === 'add-on');
        if (copies.length === 0) throw new NotFoundError(`"${request.params.key}" is not installed.`);
        const shops: { app: string; hostInstall: string; slug: string; connectionId: string | null; enabled: boolean; wears: boolean; speaks: string | null; problems: { path: string; message: string }[] }[] = [];
        let wants: string | null = null;
        let of: string | null = null;
        for (const copy of copies) {
          const block = skinBlockOf(copy.document);
          if (block === null) throw new NotFoundError(`"${request.params.key}" is not a skin package.`);
          wants = block.of.contract;
          of = block.of.app;
          for (const attachment of copy.attachments) {
            const surface = app.surfaceForUrl(`/apps/${attachment.attachedTo}/customer/`);
            const contract = surface === null || surface.side !== 'customer' ? null : await servedContract(surface.root);
            const verdict = await skinVerdict(deps.store, { key: copy.row.manifestKey, version: copy.row.version, document: copy.document }, attachment.attachedTo, contract);
            const host = attachment.hostInstall === '' ? null : await manifests.findById(attachment.hostInstall);
            shops.push({
              app: attachment.attachedTo,
              hostInstall: attachment.hostInstall,
              slug: host?.row.instanceSlug ?? '',
              connectionId: copy.row.scopeKey === SERVER_SCOPE ? null : copy.row.scopeKey,
              enabled: attachment.disabledAt === null,
              wears: attachment.disabledAt === null && verdict?.ok === true,
              speaks: verdict?.speaks ?? null,
              problems: verdict?.problems ?? [],
            });
          }
        }
        // The shops it could still be given: an attachment that names no install holds for the app's shops on its copy's database.
        const installs = (request.server.hasDecorator('surfaceSettings') ? await request.server.surfaceSettings?.read() : undefined)?.installs ?? {};
        const free = Object.keys(installs)
          .filter((address) => address === of || address.startsWith(`${of ?? ''}~`))
          .filter((address) => {
            const { id, connectionId } = installs[address]!;
            return !shops.some((shop) => shop.app === of && (shop.hostInstall === '' ? shop.connectionId === null || shop.connectionId === connectionId : shop.hostInstall === id));
          })
          .sort();
        return { key: request.params.key, wants: wants ?? '', free, shops };
      },
    );

    app.get(
      '/add-ons/:key/plan',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: addOnKeyParams, response: { 200: installPlanReply } },
      },
      async (request) => {
        // The consent dialog's document, computed from the staged package
        // BEFORE anything is installed — which is the whole point of a plan.
        const versions = await deps.store.versions(request.params.key);
        const version = versions[0];
        if (version === undefined) {
          throw new NotFoundError(
            `No package for "${request.params.key}" is staged on this instance.`,
          );
        }
        return planOf({ key: request.params.key, version, attachTo: [], request });
      },
    );

    app.post(
      '/add-ons/plan',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        // A check: it reads the database and writes nothing.
        config: { audit: auditExempt('a plan of what an install would make; nothing is written') },
        schema: { body: planAddOnBody, response: { 200: installPlanReply } },
      },
      async (request) => {
        const version = request.body.version ?? (await deps.store.versions(request.body.key))[0];
        if (version === undefined) throw new NotFoundError(`No package for "${request.body.key}" is staged on this instance.`);
        return planOf({ key: request.body.key, version, attachTo: request.body.attachTo, connectionId: request.body.connectionId, request });
      },
    );

    app.post(
      '/add-ons',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { body: installAddOnBody, response: { 200: installAddOnReply } },
      },
      async (request) => {
        const { key, version, attachTo } = request.body;
        /*
         * The shared install: verify, check the hosts it is mounted on
         * (declared, in range, its scopes within their tables), plan, create
         * its tables, then the meta row — the same body an app install runs
         * for the add-ons it needs. An add-on with pages is mounted on the
         * dashboard as well, or its page would reach no rail.
         */
        const { installed, plan, created, reused, connectionId, written } = await installAddOn(installer, {
          key,
          version,
          attachTo,
          connectionId: request.body.connectionId,
          planChecksum: request.body.planChecksum,
          publicAccess: request.body.publicAccess,
          maps: request.body.maps,
          actor: actorOf(request),
          host: {
            log: request.log,
            ...(request.server.hasDecorator('realtime') ? { publish: (channel, event, payload) => request.server.realtime.publish(channel, event, payload) } : {}),
          },
        });
        await putInWaitingParts(request, attachTo);
        await makeAppDocuments(request, key, attachTo, installed);
        // …and the documents other add-ons were waiting for it to draw.
        await makeSuggestedDocuments(request, key);
        const { pages, rules, roles, outbox, documents, seeds, seedsKept, publicAccess, publicAccessByApp } = written ?? {};
        return {
          addOn: await toDto(installed),
          plan,
          ...(await codeWillNotRun(key, installed.row.version)),
          connectionId: connectionId ?? null,
          schema: { created, reused: reused ?? plan.reuse.map((table) => table.ref) },
          ...(written === undefined ? {} : { pages, rules, roles, outbox, documents, seeds, seedsKept, publicAccess, publicAccessByApp }),
        };
      },
    );

    app.post(
      '/add-ons/:key/attachments',
      {
        /*
         * `manifests.manage`, like install: mounting an add-on on another host
         * runs its code against that host's data.
         */
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: attachAddOnBody, response: { 200: attachAddOnReply } },
      },
      async (request) => {
        const { installed, change, publicAccess } = await attachAddOn(installer, {
          key: request.params.key,
          host: request.body.app,
          connectionId: request.body.connectionId ?? selectorOf(request).connectionId,
          installId: selectorOf(request).installId,
          publicAccess: request.body.publicAccess,
          actor: actorOf(request),
        });
        await putInWaitingParts(request, [request.body.app]);
        if (installed.row.connectionId !== null) await deps.answersAgain?.(installed.row.connectionId);
        await makeAppDocuments(request, request.params.key, [request.body.app], installed);
        return { addOn: await toDto(installed), change, ...(publicAccess === undefined ? {} : { publicAccess }) };
      },
    );

    app.get(
      '/add-ons/:key/bundle/*',
      {
        // Inside `/api/v1`, DELIBERATELY — writes the path as
        // `/add-ons/<key>/client.js`, outside the API namespace. Everything
        // outside `/api/` in this server is invisible to all three route
        // ratchets (schema, audit coverage, OpenAPI) and inherits no rate
        // limiting. Since the URL is SERVED in the list reply rather than
        // hardcoded by a host, its shape is free — so it goes where the
        // guarantees are. The `*` wildcard carries the nested path
        // (`dist/client.js`), which a `:file` param cannot hold.
        //
        // [Corrected 2026-08-31.] What stood here said being inside `/api/`
        // meant inheriting "the auth hook". THERE IS NO SUCH HOOK — every route
        // in this server guards itself — so this one served an add-on's client
        // bundle to anybody who asked. A browser sends cookies with a
        // same-origin module request, so the guard costs a connected host
        // nothing: hosted mode is the only mode that reads this, and it has a
        // session by construction.
        preHandler: app.requireAuth,
        schema: { params: addOnBundleParams, querystring: addOnBundleQuery },
      },
      async (request, reply) => {
        const { key } = request.params;
        const file = request.params['*'];

        // One package per key, whichever install asks: a script tag sends no header.
        const installed = await addOnPackageOf(key);
        if (installed === null) throw new NotFoundError(`"${key}" is not installed.`);
        const manifest = parseManifest(installed.document, key);

        // The path must be one the MANIFEST declares, not merely one that
        // exists in the package. Checked before the store sees it, so a request
        // for `package.json` or a stray file is a 404 rather than a served
        // byte — the store's containment check is the second line, not the
        // first.
        // And for an add-on that keeps its pages behind a permission, not a page's code: that has its own address.
        if (!openBundlePathsOf(manifest).includes(file)) {
          throw new NotFoundError(`"${key}" does not ship a bundle at "${file}".`);
        }
        // Somebody who opens only an app's screens is served what those screens draw: a fill of a staff-side slot.
        // A harness that mounts this route with no permission layer has nobody to hold to it.
        const set = typeof request.can === 'function' && request.server.hasDecorator('rbac') && request.apiKeyPrincipal == null ? await request.server.rbac.resolve(request) : null;
        if (set !== null && set.screensOnly !== null && !staffSlotFilesOf(manifest).has(file)) {
          throw new ForbiddenError(`"${file}" of "${key}" fills nothing on your app's screens.`, 'FORBIDDEN', { addOn: key });
        }
        await refuseHeldCode(request, key, installed.version);
        return sendBundle(reply, key, installed.version, file, request.query.v);
      },
    );

    app.get(
      '/add-ons/:key/pages/:ref/bundle',
      {
        // Signed in, and then the page's own permission — asked below, once the page is known.
        preHandler: app.requireAuth,
        schema: { params: addOnPageBundleParams },
      },
      async (request, reply) => {
        const { key, ref } = request.params;
        const installed = await addOnPackageOf(key);
        if (installed === null) throw new NotFoundError(`"${key}" is not installed.`);
        const manifest = parseManifest(installed.document, key);
        const page = (manifest.addOn.pages ?? []).find((candidate) => candidate.ref === ref);
        if (page === undefined) throw new NotFoundError(`"${key}" has no page "${ref}".`);
        // Not on the dashboard (switched off there, or every app it serves is off), the page is not there for anybody: its rail entry is gone, and so is its code.
        if (pagesAreGated(manifest) && !(await anyCopyOnDashboard(installed.copies))) {
          throw new NotFoundError(`"${key}" has no page "${ref}".`);
        }
        /*
         * THE GATE. The code of a page is the page: whoever is handed it can
         * run it. A server with no permission layer answers as it does for
         * every other page (yes); an add-on from before has no permission to
         * ask for.
         */
        if (pagesAreGated(manifest) && typeof request.can === 'function' && !(await mayOpenAddOnPage((permission) => request.can(permission), manifest, ref))) {
          throw new ForbiddenError(`You may not open the page "${ref}".`, 'FORBIDDEN', { page: ref });
        }
        await refuseHeldCode(request, key, installed.version);
        return sendBundle(reply, key, installed.version, page.client);
      },
    );

    /*
     * A FILE SHIPPED BESIDE A PAGE'S CODE: a font or a picture the page
     * fetches (the Customiser's starter fonts), from the folder its code is
     * in (`dist/pages/` for `dist/pages/customiser.js`) or below it. Behind
     * the page's own gates, as its code is; only the kinds of file a page
     * draws with, served as what they are and never as a script; pinned like
     * the code (a file not verified at unpack is refused).
     */
    app.get(
      '/add-ons/:key/pages/:ref/files/*',
      {
        preHandler: app.requireAuth,
        schema: { params: addOnPageFileParams },
      },
      async (request, reply) => {
        const { key, ref } = request.params;
        const asked = request.params['*'];
        // key-wide: one version of an add-on's pages is served (one bundle per key), as for its bundle above.
        const installed = await addOnPackageOf(key);
        if (installed === null) throw new NotFoundError(`"${key}" is not installed.`);
        const manifest = parseManifest(installed.document, key);
        const page = (manifest.addOn.pages ?? []).find((candidate) => candidate.ref === ref);
        if (page === undefined) throw new NotFoundError(`"${key}" has no page "${ref}".`);
        if (pagesAreGated(manifest) && !(await anyCopyOnDashboard(installed.copies))) {
          throw new NotFoundError(`"${key}" has no page "${ref}".`);
        }
        if (pagesAreGated(manifest) && typeof request.can === 'function' && !(await mayOpenAddOnPage((permission) => request.can(permission), manifest, ref))) {
          throw new ForbiddenError(`You may not open the page "${ref}".`, 'FORBIDDEN', { page: ref });
        }
        const folder = pageFolderOf(page.client);
        const type = pageFileType(asked);
        // A plain path below the page's folder: no step up, no empty or dot step, no back-slash; and a kind a page draws with.
        const plain = asked.split('/').every((step) => step !== '' && step !== '.' && step !== '..' && !step.includes('\\'));
        if (!plain || type === undefined) throw new NotFoundError(`"${key}" ships no file "${asked}" for the page "${ref}".`);
        await refuseHeldCode(request, key, installed.version);
        let bytes: Buffer;
        try {
          ({ bytes } = await deps.store.readVerifiedFile(key, installed.version, `${folder}${asked}`));
        } catch {
          throw new NotFoundError(`"${key}" ships no file "${asked}" for the page "${ref}".`);
        }
        return reply
          .header('content-type', type)
          .header('x-content-type-options', 'nosniff')
          // A picture opened on its own runs nothing: an SVG's scripts stay asleep.
          .header('content-security-policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
          .header('cache-control', 'no-cache')
          .send(bytes);
      },
    );

    /*
     * A RECORD PANEL'S CODE, for one record. The code of a panel is the panel:
     * whoever is handed it can run it, so it is served only as the record
     * page shows it — the add-on installed and, on an app's table, attached
     * to that app and switched on for it; the table linking into the panel's
     * table — and only to a reader who (1) reaches that row of the table,
     * (2) holds a grant on the panel's table, and (3) holds the panel's own
     * permission. Pinned like a page's: the bytes are hashed again against
     * the pin recorded when the package was unpacked.
     */
    app.get(
      '/add-ons/:key/panels/:id/bundle',
      {
        preHandler: app.requireAuth,
        schema: { params: addOnPanelBundleParams, querystring: addOnPanelBundleQuery },
      },
      async (request, reply) => {
        const { key, id } = request.params;
        const { connection, table, row } = request.query;
        const missing = () => new NotFoundError(`"${key}" has no panel "${id}" here.`);
        if (deps.panels === undefined) throw missing();
        const view = await factsViewFor(deps.meta, connection);
        if (view === null) throw missing();
        let on;
        try {
          on = panelsOn(await deps.panels.installs(), view, table).find((candidate) => candidate.addOn === key && candidate.panel.id === id);
        } catch {
          // A table this connection does not have: no panel is on it.
          throw missing();
        }
        if (on === undefined) throw missing();
        const can = (permission: string): Promise<boolean> => (typeof request.can === 'function' ? request.can(permission) : Promise.resolve(true));
        // (1) The row, as the reader reaches it: a row they do not reach is a row that is not there.
        if (!(await can(`table:${connection}:${table}:read`)) || !(await deps.panels.rowReached(request, connection, table, row))) throw missing();
        // (2) and (3): a grant on the panel's table, and the panel's own permission.
        if (!(await panelOpen(can, connection, on))) throw new ForbiddenError(`You may not open the panel "${id}".`, 'FORBIDDEN', { panel: id });
        await refuseHeldCode(request, key, on.version);
        return sendBundle(reply, key, on.version, on.panel.client);
      },
    );

    app.post(
      '/add-ons/:key/connect',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: addOnKeyParams,
          body: connectAddOnBody,
          response: { 200: connectAddOnReply },
        },
      },
      async (request) => {
        const { key } = request.params;
        const installed = await addOnInstallOf(request, key);
        const manifest = parseManifest(installed.document, key);
        const kind = manifest.addOn.connect.kind;

        // A payment service keeps a test set and a live set of keys, saved
        // field by field and checked as they are saved, by a signed-in person
        // who may manage payments. This form saves one set in one call with
        // `manifests.manage`, so it is refused here and done in Payments.
        if ((manifest.addOn.provides ?? []).some((entry) => entry.contract === PAYMENT_PROVIDER_CONTRACT)) {
          throw new ValidationFailedError(`"${key}" is a payment service. Set it up in Admin → Payments.`, {
            reason: 'payments',
          });
        }
        // A lead source add-on keeps one key per source, each saved, removed
        // and checked on its own; this form saves every secret in one call.
        if (speaksForSources(manifest)) {
          throw new ValidationFailedError(`"${key}" keeps a key for each of its sources. Set up its sources on its own Sources screen.`, { reason: 'sources' });
        }
        // A carrier's key spends the shop's money and receives its customers' addresses, so it is checked as it is saved,
        // by a signed-in person who may manage shipping. This form takes an API key and checks nothing.
        if (isShippingCarrier(manifest)) {
          throw new ValidationFailedError(`"${key}" is a delivery carrier. Connect it in its app's shipping settings.`, { reason: 'shipping' });
        }

        if (kind === 'none') {
          // Not an error the caller can fix by sending different values, so it
          // says what IS true rather than what is missing.
          throw new ValidationFailedError(
            `"${key}" needs no connection — it declares connect kind "none" and works as soon ` +
              'as it is enabled.',
          );
        }
        if (kind === 'oauth2') {
          throw new ValidationFailedError(
            `"${key}" connects over OAuth. Start the flow at ` +
              `POST /add-ons/${key}/connect/oauth/start instead.`,
            { connectKind: kind },
          );
        }

        // The manifest decides which fields a credential has. Anything else is
        // refused rather than stored: a credential store that accepts whatever
        // it is sent is one nobody can audit, and a typo'd key would otherwise
        // sit there forever looking like a configured secret.
        const secretKeys = (manifest.settings ?? [])
          .filter((setting) => setting.secret === true)
          .map((setting) => setting.key);
        const supplied = Object.keys(request.body.credentials);
        const unknown = supplied.filter((name) => !secretKeys.includes(name));
        const missing = secretKeys.filter((name) => !supplied.includes(name));
        if (unknown.length > 0 || missing.length > 0) {
          throw new ValidationFailedError(
            `The credentials for "${key}" do not match what its manifest declares.`,
            { expected: secretKeys, unknown, missing },
          );
        }

        await manifests.setCredential(installed.row.id, {
          kind: 'api-key',
          secret: request.body.credentials,
        });

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.connected',
          // The FIELD NAMES, never the values — this row exists to say a
          // connection was made, not to record the secret a second time in a
          // table with different retention.
          changes: { after: { key, connectKind: kind, fields: secretKeys } },
        });

        const after = await manifests.findById(installed.row.id);
        return { addOn: await toDto(after!) };
      },
    );

    app.post(
      '/add-ons/:key/connect/oauth/start',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: addOnKeyParams,
          body: startOAuthBody,
          response: { 200: startOAuthReply },
        },
      },
      async (request) => {
        const { key } = request.params;
        const { manifest } = await oauthContextFor(request, key);
        // A carrier's credential is saved at its own door, checked, and by nobody else.
        if (isShippingCarrier(manifest)) {
          throw new ValidationFailedError(`"${key}" is a delivery carrier. Connect it in its app's shipping settings.`, { reason: 'shipping' });
        }
        let authorizeUrl: string;
        let state: string;
        try {
          ({ authorizeUrl, state } = oauthFlows.start({
            addOnKey: key,
            connect: connectOf(manifest),
            allow: manifest.addOn.network?.allow ?? [],
            clientId: request.body.clientId,
            clientSecret: request.body.clientSecret,
            redirectUri: request.body.redirectUri,
          }));
        } catch (error) {
          asOAuthRefusal(error);
        }

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.oauth-started',
          // The client ID identifies the registration and is not a secret; the
          // SECRET is never written to a row, here or anywhere.
          changes: { after: { key, clientId: request.body.clientId } },
        });

        return { authorizeUrl, state };
      },
    );

    app.post(
      '/add-ons/:key/connect/oauth/complete',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: addOnKeyParams,
          body: completeOAuthBody,
          response: { 200: connectAddOnReply },
        },
      },
      async (request) => {
        const { key } = request.params;
        const { installed, manifest } = await oauthContextFor(request, key);

        // Single-use: taking the flow removes it, so a replayed code is inert.
        const flow = oauthFlows.take(request.body.state);
        if (flow === null || flow.addOnKey !== key) {
          throw new ValidationFailedError(
            'That authorization has expired or does not belong to this add-on. Start again.',
            { code: 'UNKNOWN_STATE' },
          );
        }

        const result = await exchangeAuthorizationCode({
          // The SAME guarded client an add-on's own calls use, so the token
          // endpoint is held to one allow-list enforced in one place.
          http: addOnHttpClientFor(deps.meta, manifest, { policy: policyOf(app) }),
          connect: connectOf(manifest),
          allow: manifest.addOn.network?.allow ?? [],
          addOnKey: key,
          flow,
          code: request.body.code,
        }).catch(asOAuthRefusal);

        await manifests.setCredential(installed.row.id, {
          kind: 'oauth2',
          secret: result.envelope,
          expiresAt: result.expiresAt,
          scopes: result.scopes,
        });

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.connected',
          changes: {
            after: { key, connectKind: 'oauth2', scopes: result.scopes, expiresAt: result.expiresAt },
          },
        });

        const after = await manifests.findById(installed.row.id);
        return { addOn: await toDto(after!) };
      },
    );

    app.delete(
      '/add-ons/:key/connect',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, response: { 200: disconnectAddOnReply } },
      },
      async (request) => {
        const { key } = request.params;
        const installed = await addOnInstallOf(request, key);
        // A payment service's keys are removed in Payments, by someone who may manage payments,
        // so its setup page never shows a key as checked that is gone.
        // Read, never required: a stored manifest that no longer validates is still disconnected,
        // as it always was; only one that parses and names the payment contract is sent to Payments.
        const read = validateManifest(installed.document);
        const provides = read.ok && isAddOnManifest(read.manifest) ? (read.manifest.addOn.provides ?? []) : [];
        if (provides.some((entry) => entry.contract === PAYMENT_PROVIDER_CONTRACT)) {
          throw new ValidationFailedError(`"${key}" is a payment service. Remove its keys in Admin → Payments.`, { reason: 'payments' });
        }
        if (read.ok && isAddOnManifest(read.manifest) && speaksForSources(read.manifest)) {
          throw new ValidationFailedError(`"${key}" keeps a key for each of its sources. Remove them on its own Sources screen.`, { reason: 'sources' });
        }
        // Removed at its own door, which first asks whether a booking still depends on it.
        if (declaresShippingCarrier(installed.document)) {
          throw new ValidationFailedError(`"${key}" is a delivery carrier. Remove its key in its app's shipping settings.`, { reason: 'shipping' });
        }

        // A registration people are connected through: they are disconnected first, each with what that undoes at the provider.
        if (read.ok && isAddOnManifest(read.manifest) && read.manifest.addOn.connect.accounts !== undefined) {
          const held = await deps.meta.db.selectFrom('adminium_connected_accounts').select('id').where('manifestId', '=', installed.row.id).limit(1).execute();
          if (held.length > 0) throw new ValidationFailedError(`"${key}" still has connected accounts. Disconnect them first.`, { reason: 'accounts' });
        }

        // And the whole of it: ONE delete, against a table that holds only
        // secrets. Nothing here touches the data source, the manifest row or
        // its attachments — which is what makes "disconnecting keeps your data"
        // a property of the code rather than of a promise.
        const credentialsDeleted = await manifests.deleteCredential(installed.row.id);

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.disconnected',
          changes: { after: { key, credentialsDeleted, tablesKept: true } },
        });

        return { key, credentialsDeleted, tablesKept: true };
      },
    );

    app.patch(
      '/add-ons/:key',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: addOnKeyParams,
          body: patchAddOnBody,
          response: { 200: patchAddOnReply },
        },
      },
      async (request) => {
        const installed = await addOnInstallOf(request, request.params.key);

        /*
         * SWITCHED OFF UNDER AN APP THAT REQUIRES IT — refused, for that app's
         * attachment only: every other app's switch stays free. A switched-off
         * app still holds its requirement; only uninstalling it releases it.
         */
        const host = request.body.attachedTo;
        const needs = (await needsOf(deps.meta, request.params.key, installed.row.scopeKey)).filter((need) => need.app === host);
        if (!request.body.enabled) {
          const requiring = needs.filter((need) => need.need === 'requires');
          if (requiring.length > 0) throw requiredByError(request.params.key, requiring, 'switched off');
        }

        // The host installs it is attached to under that key (one, but for a server-wide add-on on several databases).
        const attached = installed.attachments.filter((attachment) => attachment.attachedTo === host);
        const targets = attached.map((attachment) => ({ key: host, hostInstall: attachment.hostInstall }));
        // Off while the app moved on, it may not reach the people the app hands it now: asked before it comes on again.
        const comingOn = request.body.enabled ? attached.filter(({ hostInstall, disabledAt }) => disabledAt !== null && hostInstall !== '') : [];
        const refusedOn = async (): Promise<AppError | null> => {
          for (const { hostInstall } of comingOn) {
            const refused = switchOnRefusal(installed, await manifests.findById(hostInstall));
            if (refused !== null) return refused;
          }
          return null;
        };
        const refusedBefore = await refusedOn();
        if (refusedBefore !== null) throw refusedBefore;
        const toggle = async (enabled: boolean, at?: number): Promise<boolean> => {
          let any = false;
          for (const target of targets) any = (await manifests.setAttachmentEnabled(installed.row.id, target, enabled, at)) || any;
          return any;
        };
        const changed = await toggle(
          request.body.enabled,
        );
        if (!changed) {
          throw new NotFoundError(
            `"${request.params.key}" is not attached to "${request.body.attachedTo}".`,
          );
        }
        // The app may have been updated in between. Asked once more: an update that comes later finds it on, and asks itself.
        const refusedAfter = await refusedOn();
        if (refusedAfter !== null) {
          for (const { hostInstall, disabledAt } of comingOn) await manifests.setAttachmentEnabled(installed.row.id, { key: host, hostInstall }, false, disabledAt!);
          throw refusedAfter;
        }

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: request.body.enabled ? 'add-on.enabled' : 'add-on.disabled',
          changes: {
            after: { key: request.params.key, attachedTo: request.body.attachedTo },
          },
        });

        /*
         * The app's key, FIRST and before the reply: switched off, the
         * add-on's entries are off it now, whoever switched it — and when that
         * cannot be done the request fails. Switched on, they go back only on
         * the caller's say, and only when they may manage API keys.
         */
        const core = installer.core?.() ?? null;
        const where = installed.row.connectionId;
        const publicEntries = ((installed.document as { publicAccess?: unknown[] } | null)?.publicAccess ?? []).length > 0;
        const actor = actorOf(request);
        const settled =
          core === null || where === null || host === DASHBOARD_HOST
            ? undefined
            : await core
                .settleHost({
                  addOnKey: request.params.key,
                  appKey: host,
                  connectionId: where,
                  publicAccess: request.body.enabled && request.body.publicAccess === true,
                  actor: { id: actor.id, label: actor.label, superAdmin: actor.superAdmin ?? (() => Promise.resolve(false)), can: actor.can ?? (() => Promise.resolve(false)) },
                  host: { log: request.log },
                })
                .catch(async (error: unknown) => {
                  // Its entries could not be taken off the app's key: it is not left reading as off while they still answer.
                  // Put back on, the request fails as it must, and the same request sent again does the whole of it.
                  if (!request.body.enabled) await toggle(true);
                  throw error;
                });
        // Enable/disable changes which providers resolve, so the runtime is
        // rebuilt here too — an add-on switched off must stop rendering
        // immediately, not at the next restart.
        await deps.rebuildRuntime?.();
        // Switched back on: the app's documents it draws, if the app was
        // installed while it was off. Switched off, they stay and are off.
        if (request.body.enabled) await makeAppDocuments(request, request.params.key, [request.body.attachedTo], installed);
        // …and a part of the app that waited for this add-on is put in.
        if (request.body.enabled) await putInWaitingParts(request, [host]);
        // …and the rows saved while it was off are worked out.
        if (request.body.enabled && where !== null) await deps.answersAgain?.(where);

        const after = await manifests.findById(installed.row.id);
        const features = request.body.enabled ? [] : needs.filter((need) => need.need === 'feature');
        return { addOn: await toDto(after!), ...(features.length === 0 ? {} : { features: needsDto(features) }), ...(settled?.roleTables === undefined || settled.roleTables === null || settled.roleTables.length === 0 ? {} : { roleTables: settled.roleTables }), ...(settled === undefined || (!publicEntries && settled.publicAccess.withdrawn.length === 0) ? {} : { publicAccess: settled.publicAccess }) };
      },
    );

    /*
     * THE SETTINGS, AND NOTHING ELSE. `manifests.manage` also installs,
     * upgrades and removes add-ons — code that runs in this process — so a
     * person who only keeps an add-on's letterhead up to date holds the
     * per-add-on grant `addOn:<key>:settings` instead (an app role may carry
     * it). Checked for THIS key: the grant for one add-on edits no other —
     * and an app role's grant counts only while that app has the add-on
     * connected and switched on (see `rbac/add-on-grant.ts`).
     */
    const manifestsGuard = app.rbac.require(PERMISSIONS.manifestsManage);
    async function settingsGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
      const { key } = request.params as { key: string };
      const mayManage = typeof request.can === 'function' && (await request.can(PERMISSIONS.manifestsManage));
      const principal = getPrincipal(request);
      const holdsGrant = async (install: InstalledManifest): Promise<boolean> => principal !== null && (await addOnSettingsGrantHeld(deps.meta, principal, install));
      /*
       * The install FIRST, from the request's selector; then that install's
       * grant. No fallback to another install. With several and none named,
       * the choice lists only the copies whose settings this person keeps.
       */
      const selector = selectorOf(request);
      const install = await resolveInstall(manifests, key, selector, { kind: 'add-on', connectionNames, reaches: async (one) => mayManage || (await holdsGrant(one)) });
      if (install === null) {
        // Several copies and none of them theirs: the refusal of somebody who may not, never a list.
        if (!mayManage && (await manifests.listByKey(key)).filter((one) => one.row.kind === 'add-on').length > 1) await manifestsGuard(request, reply);
        throw new NotFoundError(`${key} is not installed${selector.connectionId === undefined ? '' : ' on that database'}.`);
      }
      rememberInstall(request, install);
      if (mayManage || (await holdsGrant(install))) return;
      await manifestsGuard(request, reply);
    }

    app.put(
      '/add-ons/:key/settings',
      {
        preHandler: [app.requireAuth, settingsGuard],
        config: { audit: audited('rbac') },
        schema: {
          params: addOnKeyParams,
          body: addOnSettingsBody,
          response: { 200: addOnSettingsReply },
        },
      },
      async (request) => {
        /*
         * THE NON-SECRET HALF. A credential goes through CONNECT, into the
         * encrypted table; this writes the values an add-on's settings panel
         * edits and a renderer reads back in clear.
         *
         * The repo refuses a key the manifest marks `secret`, which is the
         * enforcement point — not this route. There is more than one writer
         * (this PUT, the installer's defaults, a future import), and a rule
         * enforced at one door is a rule with three doors.
         */
        const { key } = request.params;
        const installed = rememberedInstall(request) ?? (await addOnInstallOf(request, key));
        const manifest = parseManifest(installed.document, installed.row.manifestKey);

        /*
         * EVERY VALUE AGAINST ITS DECLARATION, whoever saves it: text is text,
         * an enum one of its values, a number in its bounds, nothing too large,
         * and no key the add-on does not declare. These values are shared by
         * every app the add-on serves, and read by renderers and browsers.
         * A secret key is left to the repo, which refuses it by name.
         */
        const secrets = new Set((manifest.settings ?? []).filter((setting) => setting.secret === true).map((setting) => setting.key));
        const issues = settingValueIssues(
          manifest.settings ?? [],
          Object.fromEntries(Object.entries(request.body.values).filter(([name]) => !secrets.has(name))),
          { unknown: 'refuse' },
        );
        if (issues.length > 0) {
          throw new ValidationFailedError(issues.map((issue) => issue.message).join(' '), {
            code: 'SETTING_INVALID',
            issues,
          });
        }

        let saved;
        try {
          saved = await addOnSettingsRepo(deps.meta).patch(
            { manifestId: installed.row.id, addOnKey: key },
            request.body.values,
            (manifest.settings ?? []).map((setting) => ({
              key: setting.key,
              secret: setting.secret ?? false,
            })),
            { updatedBy: request.user?.id ?? null },
          );
        } catch (error) {
          if (error instanceof SecretSettingRefused) {
            throw new ValidationFailedError(
              `These settings are a credential and are set by connecting, not here: ${error.keys.join(', ')}.`,
              { code: 'SECRET_SETTING_REFUSED', keys: error.keys },
            );
          }
          throw error;
        }

        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.email ?? 'unknown',
          category: 'add-on',
          action: 'add-on.settings-changed',
          // The KEYS that moved, never the values: a settings row can hold a
          // letterhead, an address, a customer-facing sentence.
          changes: { after: { key, keys: Object.keys(request.body.values) } },
        });

        const by = request.user;
        // They are saved: whoever listens says no more to it than a line in the log.
        if (by !== undefined && by !== null) await deps.settingsSaved?.({ addOn: key, keys: Object.keys(request.body.values), by: { id: by.id, name: by.name || by.email } }).catch((error: unknown) => request.log.warn({ err: error, addOn: key }, 'add-on settings: saved, and somebody could not be told of it'));

        return { key, values: saved.values, updatedAt: saved.updatedAt };
      },
    );

    // A lead source add-on's Sources: each source's key, switch and caps, behind the same settings guard (`./sources.ts`).
    registerSourceRoutes(app, {
      meta: deps.meta,
      manifests,
      runtime: deps.runtime ?? (() => null),
      settingsGuard,
      connectionNames,
      policy: () => policyOf(app),
      networkFeatures: () => deps.catalog?.networkFeaturesAllowed() ?? true,
    });

    /*
     * AN ADD-ON'S OWN SAMPLE DATA: the four routes an app has, for an add-on
     * that keeps tables of its own. Same service, same job, same replies —
     * the rows come from the add-on's package and go into its own tables.
     */
    const samples = deps.sampleData === undefined ? null : createSampleDataService(deps.sampleData);
    // The install the request names (the header, or ?connectionId=), else the key's only one.
    async function sampleOwnerOf(request: FastifyRequest, key: string) {
      const found = await findSampleOwner(deps.meta, key, 'add-on', selectorOf(request));
      if (found === null) throw new NotFoundError(`"${key}" is not installed.`);
      return found;
    }

    app.get(
      '/add-ons/:key/sample-data',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: addOnKeyParams, response: { 200: sampleStatusReply } },
      },
      async (request) => {
        const target = await sampleOwnerOf(request, request.params.key);
        if (samples === null) return { offered: false, loaded: false, total: 0, addedAt: null, tables: [], available: null };
        const stored = await samples.status(target);
        // Loaded once its own add has finished, as an app's is.
        const status = stored.loaded && (await sampleAddUnderway(deps.meta, target)) ? { ...stored, loaded: false } : stored;
        return { ...status, available: status.offered && !status.loaded ? await samples.addPreview(target) : null };
      },
    );

    app.post(
      '/add-ons/:key/sample-data',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, response: { 200: appJobReply } },
      },
      // A job, as an app's is; the bundle is checked here first, so a refusal is this request's answer.
      async (request) => {
        const target = await sampleOwnerOf(request, request.params.key);
        if (samples === null) throw new NotFoundError(`"${target.key}" ships no sample data.`, { reason: 'NO_SAMPLE_DATA' });
        await samples.addPreview(target);
        const userId = request.user?.id ?? null;
        const job = await enqueueSampleAdd(deps.meta, {
          key: target.key,
          installId: target.manifestId,
          kind: 'add-on',
          locale: (await userPrefsRepo(deps.meta).resolve(userId)).locale,
          userId,
          userLabel: request.user?.email ?? 'unknown',
        });
        return { jobId: job.id };
      },
    );

    app.post(
      '/add-ons/:key/sample-data/remove-plan',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: auditExempt('a preview of removing the sample data; it reads the sample rows and changes nothing. The removal it precedes is audited.') },
        schema: { params: addOnKeyParams, response: { 200: sampleRemovePlanReply } },
      },
      async (request) => {
        const target = await sampleOwnerOf(request, request.params.key);
        if (samples === null) return { tables: [], kept: [], changed: [], tried: [], total: 0, moving: false };
        return samples.removePreview(target);
      },
    );

    app.post(
      '/add-ons/:key/sample-data/remove',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: sampleRemoveBody, response: { 200: sampleRemoveReply } },
      },
      async (request) => {
        const target = await sampleOwnerOf(request, request.params.key);
        if (deps.sampleData === undefined) return { removed: 0, kept: 0, stayed: [], byTable: {}, later: false };
        return removeSampleOrLater(deps.sampleData, target, { keepChanged: request.body.keepChanged, userId: request.user?.id ?? null, userLabel: request.user?.email ?? 'unknown' });
      },
    );

    app.get(
      '/add-ons/:key/uninstall-plan',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: addOnKeyParams, response: { 200: uninstallAddOnPlanReply } },
      },
      async (request) => {
        // What the dialog says before anybody confirms: what goes, what stays, what may be dropped, and what stands in the way.
        const install = await addOnInstallOf(request, request.params.key);
        const plan = await addOnUninstallPlan(installer, request.params.key, { installId: install.row.id });
        const requiring = (await needsOf(deps.meta, request.params.key, install.row.scopeKey)).filter((need) => need.need === 'requires');
        return { ...plan, requiredBy: requiring.map((need) => ({ app: need.app, name: need.appName })) };
      },
    );

    app.delete(
      '/add-ons/:key',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: addOnKeyParams, body: uninstallAddOnBody, response: { 200: uninstallAddOnReply } },
      },
      async (request) => {
        const { key } = request.params;
        const installed = await addOnInstallOf(request, key);

        // THE HOST'S OWN: put back at the next boot whatever is done here, so not removed at all. Its page can be switched off.
        if ((await operatorKeys()).has(key)) {
          throw new AppError(409, 'ADD_ON_FROM_HOST', `"${key}" is provided by your host, who installs it on every start: it can’t be uninstalled here. You can switch its page off instead.`, { addOn: key });
        }

        /*
         * NOT FROM UNDER AN APP THAT REQUIRES IT. Every app row counts —
         * switched off, or an install that stopped part way — because each
         * will look for it again. An app that only uses it for a feature does
         * not stop the removal; the reply names the features that stop.
         */
        const needs = await needsOf(deps.meta, key, installed.row.scopeKey);
        const requiring = needs.filter((need) => need.need === 'requires');
        if (requiring.length > 0) throw requiredByError(key, requiring, 'removed');
        const features = needs.filter((need) => need.need === 'feature');
        // The skin the server chose for every install of an app keeps its last copy: switch it off first.
        const chosenFor = Object.entries(await settingsRepo(deps.meta).get('skins.everyInstall')).filter(([, chosen]) => chosen.key === key).map(([appKey]) => appKey);
        if (chosenFor.length > 0 && (await manifests.listByKey(key)).filter((one) => one.row.status === 'installed').length <= 1) {
          throw new AppError(409, 'SKIN_FOR_EVERY_INSTALL', `"${key}" is the skin every install of ${chosenFor.join(', ')} wears. Switch "Use on every install" off in Skins first.`, { apps: chosenFor });
        }

        /*
         * The shared removal. For an add-on that keeps tables of its own:
         * everything it declared beside them goes the way an app's does, its
         * tables stay unless a Super Admin asks otherwise, and the row leaves
         * `installed` first. For every other add-on, as before: its row, its
         * credentials (by cascade) and its package — NOTHING touches the
         * data source.
         *
         * `onAddOnRemoved` runs BEFORE the row goes: a document profile
         * disabled after it would leave a window in which a write could
         * enqueue a render for a provider that no longer exists.
         */
        const done = await uninstallAddOn(installer, {
          key,
          installId: installed.row.id,
          dropTables: request.body?.dropTables,
          confirmKey: request.body?.confirmKey,
          actor: actorOf(request),
          beforeRowGoes: async () => deps.onAddOnRemoved?.(installed),
        });
        return {
          key,
          tablesKept: done.dropped.length === 0,
          packageRemoved: done.packageRemoved,
          ...(features.length === 0 ? {} : { features: needsDto(features) }),
          ...(done.likeApp ? { removed: done.removed, kept: done.kept, dropped: done.dropped } : {}),
        };
      },
    );
  };
}
