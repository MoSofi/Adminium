// SPDX-License-Identifier: MIT
/**
 * Installed-app data layer over `/api/v1/apps`
 * (`apps/server/src/routes/apps/`).
 *
 * Shapes mirror the server's Zod replies (`routes/apps/schema.ts`) — the
 * copied-mirror convention: change both together.
 *
 * ── BROWSING IS NOT FETCHING (b G8-D3) ──────────────────────────────── `GET
 * /apps/catalog` reads the app store plus whatever the last refresh of the
 * online app catalog cached; it never reaches the network on its own. Refresh,
 * download and update are separate, explicit actions, and the two that fetch
 * are JOBS the page follows to the end.
 */
import { queryOptions } from '@tanstack/react-query';

import type { DesiredColumn, SchemaPlan } from '../remap/design/types.js';
import { ApiError, api, csrfHeaders, installOptions } from '../../app/api.js';
import type { PublicApiMissing } from '../public-api/publicSurfaceApi.js';
import type { SurfaceSide } from './hostedAppsApi.js';
import { sampleDataUrl, type SampleCount, type SampleOwnerKind } from './sampleDataStatus.js';

/** Mirrors the plan's `personalStatusPages`: each text in every language the package has. */
export interface PersonalStatusPage {
  page: string;
  title: Record<string, string>;
  shows: { label: Record<string, string>; column: string }[];
}

export interface InstalledAppSide {
  side: SurfaceSide;
  prefix: string;
  /** False = the bundle predates the toolkit; blended placement unavailable. */
  navAvailable: boolean;
  /** Its mapped host when it has one, else its prefix. Absent from an older server. */
  openUrl?: string;
  /** `on`, switched `off`, or the whole app `disabled`. Absent from an older server. */
  state?: 'on' | 'off' | 'disabled';
}

/** One thing a folder app's manifest dropped that holds data. */
export interface AppRemovalChange {
  /** `narrow` is a column that holds less than it did: counted, never changed in the database. */
  kind: 'table' | 'column' | 'narrow';
  table: string;
  /** The real table in the database. */
  tableName: string;
  column?: string;
  rows: number;
  detail?: string;
}

/** Answer a folder app's removal: `accept` drops the data, declining keeps it out of the app. */
export function answerAppRemoval(key: string, accept: boolean) {
  return api.post<{ key: string; accepted: boolean; dropped: { tables: string[]; columns: string[] }; kept: string[] }>(
    `/api/v1/project/apps/${encodeURIComponent(key)}/removals`,
    { accept },
  );
}

/**
 * A folder app's public access where a person allows it (a server whose
 * project has no config file): what the app asks for, what is open, and what
 * waits for a yes. Mirrors `folderAccessReply`.
 */
export interface FolderAccessView {
  key: string;
  decides: 'person' | 'config' | 'dev';
  /** Whether what waits may be allowed here: where a person decides, and where the config said yes to an earlier version. Absent from an older server. */
  mayAllow?: boolean;
  /** Null for an app that asks the public API for nothing. */
  publicAccess: {
    /** A live key of the app's own serves it now. */
    open: boolean;
    /** How many things a yes would add now. */
    waiting: number;
    /** As an update's check lists it: an entry is `held` when it is open now, and waits otherwise. */
    access: NonNullable<AppInstallPlan['publicAccess']>;
    /** Entries open now that the app would show or take more through. */
    wider: PublicWideningRow[];
    /** Entries of an earlier version that this one has no more: open as they were until the yes, or closed, with why. Absent from an older server. */
    replaced?: {
      open: NonNullable<AppInstallPlan['publicAccess']>['endpoints'];
      closed: (NonNullable<AppInstallPlan['publicAccess']>['endpoints'][number] & { why: 'sign-in' | 'doubt' | 'taken-out' })[];
    };
    /** Names this list: sent back with the yes. */
    checksum: string;
    /** After a yes: what the server still left out, each with why. */
    skipped?: { ref: string; reason: string }[];
  } | null;
}

export const folderAccessKey = (key: string) => ['app-folder-access', key] as const;

export function folderAccessQuery(key: string) {
  return queryOptions({
    queryKey: folderAccessKey(key),
    queryFn: () => api.get<FolderAccessView>(`/api/v1/project/apps/${encodeURIComponent(key)}/public-access`),
  });
}

/** Allow the list `checksum` names, or take the app's public access back. */
export function answerFolderAccess(key: string, answer: { allow: true; checksum: string } | { allow: false }) {
  return api.post<FolderAccessView>(`/api/v1/project/apps/${encodeURIComponent(key)}/public-access`, answer);
}

export interface InstalledApp {
  key: string;
  version: string;
  /** Which install the row is: the same app may be installed once per database. Absent from an older server. */
  installId?: string;
  /** Its address slug: `''` for the install that owns the plain addresses. */
  slug?: string;
  /** `key`, or `key~slug` for a later install: its page's name. */
  address?: string;
  /** The database it is installed on, by name. */
  connectionName?: string | null;
  /** The manifest's display name. */
  name?: string;
  /** A self-made app's icon: a lucide name from the pinned set. */
  icon?: string;
  /** A self-made app's file: where and when it was made. */
  madeAt?: { label: string | null; savedAt: string; adminiumVersion: string };
  /** A later install of an app whose screens know one database: its screens open for the first install only. */
  screensFirstOnly?: true;
  source: string;
  /**
   * Set for an app that runs from the project folder: `here` while
   * `apps/<key>/` is in the project, `gone` once it was removed (the app stays
   * installed until it is uninstalled). Absent for a package, and from an older server.
   */
  folder?: {
    state: 'here' | 'gone';
    /** The folder's newest manifest was not applied, and why; the app runs as it was. */
    notApplied?: { stage: string; message: string };
    /** What the folder's manifest no longer declares that holds data; nothing of it was dropped. */
    removals?: AppRemovalChange[];
  };
  installedAt: number;
  connectionId: string | null;
  /**
   * This copy's update moved its version and stopped part way: from, to, and
   * the step it stopped at (null when unknown). The same update finishes it.
   * Absent otherwise, and from an older server.
   */
  unfinishedUpdate?: { from: string; to: string; stage: string | null };
  sides: InstalledAppSide[];
  /** The app has a phone app for customers: served to nobody, with a key of its own. Absent otherwise, and from an older server. */
  phone?: true;
  /** A site app: its customer side is a site drawn from its published copy. Absent otherwise, and from an older server. */
  site?: true;
  /** Who the manifest says made it; `local` is an app made on this install. Absent from an older server. */
  publisher?: { id: string; name: string };
  /**
   * Installed, but nothing of it is on this server, so none of it is served: a
   * redeploy on a host with no disk keeps the row and loses the files. `sides`
   * is empty then too, but an empty list reads as "no frontends".
   */
  missing: boolean;
  /** `installing` is an install that stopped part way. Absent from an older server. */
  status?: 'installing' | 'installed' | 'disabled' | 'error';
  /**
   * Set when the app is prefixed now and this install's tables still carry
   * their plain names: the prefix they would get, and how many. Absent
   * otherwise, and from an older server.
   */
  oldTableNames?: { prefix: string; count: number };
}

export interface AppListReply {
  apps: InstalledApp[];
  /** Uploaded but never installed — an interrupted install, resumable. */
  staged: { key: string; version: string }[];
}

export const APPS_QUERY_KEY = ['installed-apps'] as const;

export function installedAppsQuery() {
  return queryOptions({
    queryKey: APPS_QUERY_KEY,
    queryFn: () => api.get<AppListReply>('/api/v1/apps'),
  });
}

export interface CatalogApp {
  key: string;
  /** The version on disk, or for a catalog-only row the version it offers. */
  version: string;
  name: string;
  description: string;
  categories: string[];
  publisher: string;
  capabilities: string[];
  sides: SurfaceSide[];
  installed: boolean;
  /** Set when a DIFFERENT version is installed than the one on disk. */
  installedVersion: string | null;
  /** False = the package's manifest could not be read; shown so it can be discarded. */
  readable: boolean;
  /** `disk`: in the app store. `catalog`: offered online only, so installing downloads first. */
  source: 'disk' | 'catalog';
  state: 'installed' | 'staged' | 'available' | 'missing';
  /** For an installed app: the newest version above it this server can take. */
  updateTo: string | null;
  /** True when `updateTo` is already on disk, so updating needs no download. */
  updateStaged: boolean;
  /** A catalog release this server is too old for, and the version it needs. */
  needsNewerAdminium: { version: string; minAdminiumVersion: string } | null;
  /** A newer release on disk that cannot update the installed version in place (its `updatesFrom` leaves it out). */
  cannotUpdate?: { version: string; updatesFrom: string } | null;
  /** The owner's own copy: `app` takes no update at all, `customer` serves the owner's customer screens. Absent from an older server. */
  forked?: 'app' | 'customer' | null;
  /** `coming-soon`: listed by the site, nothing to download yet. */
  availability?: 'installable' | 'coming-soon' | undefined;
  /** The catalogue's icon, as SVG path data; null when only the disk knows the row. */
  iconPaths?: string[] | null | undefined;
  lastUpdatedAt?: string | null | undefined;
  /** The add-ons its catalogue release requires, by key. */
  requiresAddOns?: string[] | undefined;
}

export interface AppCatalogReply {
  apps: CatalogApp[];
  /** When the online app catalog was last cached; null when never. */
  catalogFetchedAt: number | null;
  /** Network features AND the app catalog switch. */
  onlineEnabled: boolean;
  /** The list is being fetched right now: the page reads again until it is not. */
  refreshing?: boolean;
}

export const APP_CATALOG_QUERY_KEY = ['app-catalog'] as const;

export function appCatalogQuery() {
  return queryOptions({
    queryKey: APP_CATALOG_QUERY_KEY,
    queryFn: () => api.get<AppCatalogReply>('/api/v1/apps/catalog'),
  });
}

/**
 * The online app catalog's switch — its own, never the add-on one (48 R2).
 *
 * Returns the EFFECTIVE state: `ADMINIUM_NETWORK_FEATURES=off` vetoes the
 * setting, and `vetoed` is how the page explains a switch that did not move.
 */
export function setAppCatalogEnabled(
  enabled: boolean,
): Promise<{ onlineEnabled: boolean; vetoed: boolean }> {
  return api.put<{ onlineEnabled: boolean; vetoed: boolean }>('/api/v1/apps/catalog', { enabled });
}

/** Fetch the online app catalog again. A job; follow it with {@link followAppJob}. */
export function refreshAppCatalog(): Promise<{ jobId: string }> {
  return api.post<{ jobId: string }>('/api/v1/apps/catalog/refresh');
}

/**
 * Download one catalog release into the app store. A job; follow it with
 * {@link followAppJob}. The server checks the bytes against the catalog's own
 * fingerprint, and refuses at once a release this server is too old for.
 */
export function downloadApp(key: string, version: string): Promise<{ jobId: string }> {
  return api.post<{ jobId: string }>('/api/v1/apps/download', { key, version });
}

/**
 * Move an installed app to the newest version already on disk. Same
 * row, same connection; new tables are created and a table short of columns
 * refuses the update.
 */
export function updateApp(
  key: string,
  /** The check the operator saw for the new version: its checksum, what they chose, and their say on its public access. */
  checked?: UpdateAnswers,
  /** Which copy: the database it is installed on. Absent for a key installed once. */
  connectionId?: string | null,
): Promise<{ app: InstalledAppResult; from: string; to: string; pruned: string[] }> {
  const copy = connectionId === undefined || connectionId === null ? '' : `?connectionId=${encodeURIComponent(connectionId)}`;
  return api.post<{ app: InstalledAppResult; from: string; to: string; pruned: string[] }>(
    `/api/v1/apps/${encodeURIComponent(key)}/update${copy}`,
    checked,
  );
}

/** What an update sends of its check: the plan's checksum, the answers, and the says on what it adds. Mirrors `updateAppBody`. */
export interface UpdateAnswers {
  planChecksum?: string;
  choices?: InstallAnswers['choices'];
  shares?: InstallAnswers['shares'];
  pages?: InstallAnswers['pages'];
  existing?: InstallAnswers['existing'];
  instance?: InstallAnswers['instance'];
  instanceHosts?: InstallAnswers['instanceHosts'];
  publicAccess?: boolean;
  roleTables?: boolean;
  roleGrants?: boolean;
  /** The add-ons the new version needs, updated ("Update it too"), installed or connected with it. */
  addOns?: AddOnChoice[];
  /** The check's "Allow it" on the endpoints the version would widen for the visitors already using them. */
  publicWider?: boolean;
  /** The check's list of tables an add-on's new version keeps from roles that reach them today, or opens to them, was seen: its mark. */
  tablesClosed?: string;
}

/**
 * The details of a 409 `APP_UPDATE_INCOMPLETE`: the step the update stopped
 * at, the version it came from and the one it goes to. The same update sent
 * again finishes it.
 */
export interface UpdateStoppedDetails {
  stage: string;
  from: string;
  to: string;
  cause: string;
}

/** One table the rename to the app's prefix moves. */
export interface PrefixRename {
  ref: string;
  from: string;
  to: string;
}

/** Every table an old install would rename, and the schema editor's plan for it. */
export interface RenameTablesPreview {
  prefix: string;
  connectionId: string;
  tables: PrefixRename[];
  plan: SchemaPlan;
}

/** What renaming to the prefix would do. Writes nothing. */
export function planRenameTables(key: string, install: string | null = null): Promise<RenameTablesPreview> {
  return api.post<RenameTablesPreview>(`/api/v1/apps/${encodeURIComponent(key)}/rename-tables/plan`, undefined, installOptions(install));
}

/** Run the reviewed rename. A database that changed since answers 409 `SCHEMA_DRIFT`. */
export function renameTables(
  key: string,
  checksum: string,
  install: string | null = null,
): Promise<{ prefix: string; renamed: PrefixRename[]; changeId: string }> {
  return api.post<{ prefix: string; renamed: PrefixRename[]; changeId: string }>(
    `/api/v1/apps/${encodeURIComponent(key)}/rename-tables`,
    { checksum },
    installOptions(install),
  );
}

// ── One app's own settings page ─────────────────────────────────────────────

/** Mirrors `appSettingsReply`. */
export interface AppSettingsView {
  key: string;
  /** The operator's own name, or null for the app's. */
  name: string | null;
  placement: 'internal' | 'external';
  connectionId: string | null;
  off: SurfaceSide[];
  values: Record<string, unknown>;
  /** This app's mapped hosts. */
  domains: Record<string, { side: SurfaceSide; instance?: string }>;
  declared: {
    key: string;
    type: 'string' | 'number' | 'boolean' | 'enum' | 'file' | 'json';
    enum?: string[];
    min?: number;
    max?: number;
    label?: string;
    help?: string;
  }[];
  /** The add-ons the app names, each with its state and source. Absent for an app that names none. */
  addOns?: AppAddOnRow[];
  /** For an app whose customer side calls the public API: whether it is on, and whether the install made the app's access. */
  publicAccess?: {
    apiOn: boolean;
    granted: boolean;
    /** What the server's environment lacks for its own pages to call the API: with any, the switch alone serves nothing. Absent from an older server. */
    missing?: PublicApiMissing[];
    /**
     * For an app of the project folder: who allows its public access on this
     * server. `person`: someone who may manage API keys, on this page.
     * `config`: `adminium.config.ts`. `dev`: `adminium dev` gives it as the
     * folder declares it. Absent for an app installed from a package, and
     * from an older server.
     */
    decides?: 'person' | 'config' | 'dev';
  };
}

// ── The add-ons an app names ────────────────────────────────────────────────

/** A text in every language the app speaks, keyed by tag (`en-US`). */
export type ManifestWords = Record<string, string>;

/** One app that uses an add-on, and how. Mirrors the server's `appNeedWire`. */
export interface AppNeed {
  app: string;
  appName: string;
  /** `installed`, `disabled` or `installing` — a switched-off app still holds its need. */
  status: string;
  need: 'requires' | 'feature' | 'suggests';
  range: string | null;
  features: { id: string; label: ManifestWords }[];
}

/**
 * One add-on the app names, resolved against this server. Mirrors
 * `appAddOnRow` (`apps/server/src/routes/apps/schema.ts`). `state` and
 * `source` are apart because the screen shows both: "Installed · v1.1.0 ·
 * Comes with Adminium".
 */
export interface AppAddOnRow {
  key: string;
  name: string;
  need: 'requires' | 'feature' | 'suggests';
  range: string;
  reason: ManifestWords;
  /** Ticked on the check: always when required, as the manifest says when suggested. */
  checked: boolean;
  features: { id: string; label: ManifestWords }[];
  state: 'attached' | 'installed' | 'outdated' | 'absent' | 'unavailable';
  source: 'bundled' | 'catalog' | 'upload' | null;
  installedVersion: string | null;
  offeredVersion: string | null;
  satisfiesRange: boolean;
  /** Whether the offered version's bytes are on this server; false means "download it first". */
  staged: boolean;
  enabled: boolean;
  /** What installing the app does to it: null (nothing), attach, install or update. */
  action: 'attach' | 'install' | 'update' | null;
  /** The other apps that use it. */
  usedBy: AppNeed[];
  /** Its own install plan (install or update). Absent from the settings read. */
  plan?: AppAddOnPlan | null;
  problems: { code: string; message: string }[];
  /** Connected here at a version the app may not leave as it is: why, when its update is not asked for. */
  leftBehind?: { code: string; message: string };
  /** Switched off here, and refused at the switch beside this version until it is updated: why. It holds nothing up. */
  updateBeforeOn?: { code: string; message: string };
}

/** An add-on's own install plan, as its consent reads it. */
export interface AppAddOnPlan {
  addOnKey: string;
  version: string;
  installable: boolean;
  touchesData: boolean;
  create: { ref: string; columns: { ref: string; type: string }[] }[];
  reuse: { ref: string; missingColumns: string[] }[];
  problems: { code: string; message: string; table: string; column?: string }[];
  requiresSchemaChange: boolean;
  personalStatusPages?: PersonalStatusPage[];
  /** Its pages show maps, and nobody has said yet whether this server shows them. */
  maps?: true;
}

/** What the install did to the add-ons — the done line. */
export interface AddOnsDone {
  installed: { key: string; name: string; version: string }[];
  updated: { key: string; name: string; from: string; to: string }[];
  attached: { key: string; name: string; version: string }[];
}

/** The app's documents that wait for an update of the add-on that is to draw them (it does not draw their kind yet). */
export interface DocumentsWaiting {
  waiting: { kind: string; table: string; addOn: string; addOnName: string; name: string; reason: string }[];
}

/** What the install body says about one add-on: install or connect it at `version`, and update it when ticked. */
/** One thing an entry would newly let a visitor do, beside columns and methods. Mirrors the server's `changes[]`. */
export interface PublicWideningChange {
  /** `set`, `signin`, `limits`, `open`…: a kind this dashboard does not know is said as something new. */
  kind: string;
  /** The word of the entry that changed. */
  word: string;
  columns?: string[];
  values?: string[];
  /** Where it changed, when not on the entry itself. */
  in?: string;
}

/** One table an add-on's new version keeps from roles that reach it today, and what each loses. Mirrors the server's `tablesClosed[]`. */
export interface TableClosedRow {
  addOn: string;
  addOnName: string;
  /** Its short name in the add-on, and its name in the database. */
  table: string;
  name: string;
  /** The version no longer keeps it: these roles reach it from then on. */
  opens?: true;
  roles: { id: string; name: string; actions: string[]; people: number; keys: number }[];
}

/** One public endpoint an update would widen for the visitors already using it. Mirrors the server's `publicWider[]`. */
export interface PublicWideningRow {
  ref: string;
  /** Whose entry it is: the app, or an add-on. */
  owner: string;
  /** Columns it would newly show. */
  columns: string[];
  /** Methods it would newly take. */
  methods: string[];
  /** Columns visitors could newly fill or change. Absent: none, and from an older server. */
  writes?: string[];
  /** A filter, or a limit on what may be written, loosened. */
  rows: boolean;
  /** Everything else that would be wider, a change at a time. Absent: nothing, and from an older server. */
  changes?: PublicWideningChange[];
  /** The table it serves, by its manifest's short name. Absent for a status page, and from an older server. */
  table?: string;
  /** Each widening in words. */
  reasons: string[];
}

export interface AddOnChoice {
  key: string;
  version: string;
  update?: boolean;
}

/** Mirrors `appOverviewReply`. */
export interface AppOverview {
  key: string;
  connection: { id: string; name: string; engine: string } | null;
  /** What this install put here. Absent from an older server. */
  added?: { pages: number; emailTemplates: number; scheduledReports: number; roles: number };
  /** `sample-ledger`: Adminium's list of the sample rows it added (listed last). `before`: it was here before the app. */
  tables: { ref: string; table: string; state: string; role?: 'app' | 'sample-ledger'; rows: number | null; before?: true }[];
  activity: { action: string; at: number; actor: string; subject?: string }[];
}

/**
 * Every one-install read is keyed by the install as well as the key: two
 * copies of an app on two databases are two pages, and one's answer is never
 * the other's. `null` is a server that names none (one install per key).
 */
export const appSettingsKey = (key: string, install: string | null = null) => ['app-settings', key, install] as const;
export const appOverviewKey = (key: string, install: string | null = null) => ['app-overview', key, install] as const;

export function appSettingsQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: appSettingsKey(key, install),
    queryFn: () => api.get<AppSettingsView>(`/api/v1/apps/${encodeURIComponent(key)}/settings`, installOptions(install)),
  });
}

export function appOverviewQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: appOverviewKey(key, install),
    queryFn: () => api.get<AppOverview>(`/api/v1/apps/${encodeURIComponent(key)}/overview`, installOptions(install)),
  });
}

// ── After you install ───────────────────────────────────────────────────────

/** Mirrors `afterInstallReply`'s item. */
export interface AfterInstallEntry {
  id: string;
  kind: 'webhook' | 'address' | 'document' | 'delivery' | 'recipients' | 'payment-key' | 'bank-account' | 'payments-switch' | 'sender' | 'system-grant' | 'outbound' | string;
  item: string;
  field: string;
  /** What it points at, by name; null when it is gone. */
  name: string | null;
  /** Ticked, or seen done. */
  done: boolean;
  doneBy: { id: string; name: string } | null;
  doneAt: number | null;
  /** The server sees it done without anybody ticking it. */
  seen: boolean;
  /** The permission it needs. */
  right: string;
  canTick: boolean;
  link: { to: 'automation' | 'email-templates' | 'reports' | 'roles' | 'payments' | 'documents' | 'settings'; id?: string } | null;
}

export interface AfterInstallList {
  items: AfterInstallEntry[];
  /** Put away once everything was done. */
  hidden: boolean;
}

export const afterInstallKey = (key: string, install: string | null = null) => ['app-after-install', key, install] as const;

export function afterInstallQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: afterInstallKey(key, install),
    queryFn: () => api.get<AfterInstallList>(`/api/v1/apps/${encodeURIComponent(key)}/after-install`, installOptions(install)),
  });
}

/** Tick one item off, or back on. Only someone who holds its right may. */
export function tickAfterInstall(key: string, id: string, done: boolean, install: string | null = null): Promise<AfterInstallList> {
  return api.put<AfterInstallList>(`/api/v1/apps/${encodeURIComponent(key)}/after-install/${encodeURIComponent(id)}`, { done }, installOptions(install));
}

/** Put the finished list away (or show it again). Refused while anything is open. */
export function hideAfterInstall(key: string, hidden: boolean, install: string | null = null): Promise<AfterInstallList> {
  return api.put<AfterInstallList>(`/api/v1/apps/${encodeURIComponent(key)}/after-install/hidden`, { hidden }, installOptions(install));
}

// ── The look and languages a self-made app's file brought ───────────────────

export type LookGroup = 'logo' | 'colours' | 'languages' | 'wordings' | 'systemEmails' | 'settings';

/** Mirrors `appLookReply`. */
export interface AppLook {
  appliedAt: number;
  logo: boolean;
  colours: boolean;
  languages: string[];
  wordings: number;
  systemEmails: number;
  settings: number;
  changed: LookGroup[];
  canUndo: boolean;
}

export const appLookKey = (key: string, install: string | null = null) => ['app-look', key, install] as const;

export function appLookQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: appLookKey(key, install),
    queryFn: () => api.get<{ look: AppLook | null }>(`/api/v1/apps/${encodeURIComponent(key)}/look`, installOptions(install)),
  });
}

/** Put back what this server had before the file's look and languages. */
export function undoAppLook(key: string, install: string | null = null): Promise<{ restored: string[]; kept: string[] }> {
  return api.post<{ restored: string[]; kept: string[] }>(`/api/v1/apps/${encodeURIComponent(key)}/look/undo`, undefined, installOptions(install));
}

// ── An app's own screens as a file ──────────────────────────────────────────

/** Mirrors `editableReply`: whether "Make it editable here" is offered, and why not. */
export interface EditableState {
  state: 'offered' | 'refused' | 'none';
  reason?: 'NO_PROJECT' | 'FOLDER_EXISTS' | 'SEVERAL_INSTALLS' | 'FROM_FOLDER';
  folder: string;
  installs?: number;
  /** The app still takes its publisher's updates: the confirm says what stops. Absent from an older server. */
  catalog?: true;
  /** Its customer side takes a skin package: the confirm offers one first. */
  skins?: true;
}

export const editableKey = (key: string, install: string | null = null) => ['app-editable', key, install] as const;

export function editableQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: editableKey(key, install),
    queryFn: () => api.get<EditableState>(`/api/v1/apps/${encodeURIComponent(key)}/editable`, installOptions(install)),
  });
}

/** Copy the file's source into this server's project folder; the app comes from the folder from then on. */
export function makeEditable(key: string, install: string | null = null): Promise<{ key: string; folder: string }> {
  return api.post<{ key: string; folder: string }>(`/api/v1/apps/${encodeURIComponent(key)}/editable`, undefined, installOptions(install));
}

export { packProjectApp, packedFileUrl, type PackedAppFile } from '../../apps/appFilesApi.js';

// ── An own copy ─────────────────────────────────────────────────────────────

/** Why an own copy is not offered. Mirrors `FORK_REFUSALS` (`routes/apps/forks.ts`). */
export type ForkRefusal = 'OFF_BY_OPERATOR' | 'FORK_SUPER_ADMIN' | 'FORK_SEVERAL_INSTALLS' | 'FORK_OWN_APP' | 'FORK_NO_CUSTOMER_SIDE' | 'FORK_UNFINISHED' | 'ALREADY_FORKED';
export type ForkKind = 'app' | 'customer';

/** One install's own copy: what is offered, what was made, and what the publisher released since. Mirrors `forkStateReply`. */
export interface ForkState {
  key: string;
  /** The words to type: the app's name. */
  name: string;
  version: string;
  offer: Record<ForkKind, { allowed: boolean; reason?: ForkRefusal }>;
  app: { at: number; byLabel: string; version: string } | null;
  customer: {
    at: number;
    byLabel: string;
    version: string;
    build: { at: number; byLabel: string; bytes: number; files: number; integrity: string; served: boolean } | null;
  } | null;
  changes: { version: string; line: string | null; security: boolean }[];
  repo: string | null;
}

export const forkKey = (key: string, install: string | null = null) => ['app-fork', key, install] as const;

export function forkQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: forkKey(key, install),
    queryFn: () => api.get<ForkState>(`/api/v1/apps/${encodeURIComponent(key)}/fork`, installOptions(install)),
  });
}

/** Make the copy: the whole app detached in place, or its customer screens. `confirm` is the app's name, typed. */
export function makeFork(key: string, kind: ForkKind, confirm: string, install: string | null = null) {
  return api.post<Pick<ForkState, 'key' | 'app' | 'customer'>>(`/api/v1/apps/${encodeURIComponent(key)}/fork`, { kind, confirm }, installOptions(install));
}

/**
 * Upload the owner's build of the customer screens: the `.tgz` `npm pack`
 * makes of a folder holding `customer/`. A raw body, as an app's upload is,
 * with its own CSRF header.
 */
export async function uploadCustomerBuild(key: string, file: File | Blob, install: string | null = null): Promise<{ key: string; integrity: string; bytes: number; files: number }> {
  const response = await fetch(`/api/v1/apps/${encodeURIComponent(key)}/fork/customer-build`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/octet-stream', ...csrfHeaders(), ...(installOptions(install)?.headers ?? {}) },
    body: file,
  });
  const body = (await response.json().catch(() => null)) as ({ key: string; integrity: string; bytes: number; files: number } & { error?: { code?: unknown; message?: unknown; details?: unknown } }) | null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof body?.error?.code === 'string' ? body.error.code : 'UPLOAD_FAILED',
      typeof body?.error?.message === 'string' ? body.error.message : `Upload failed with status ${String(response.status)}.`,
      null,
      body?.error?.details,
    );
  }
  if (body === null) throw new Error('The server returned nothing.');
  return body;
}

// ── Sample data ─────────────────────────────────────────────────────────────

// The status read is its own small module: the page route's loader starts it beside the page document.
export { sampleDataKey, sampleDataQuery, type SampleCount, type SampleDataStatus, type SampleOwnerKind } from './sampleDataStatus.js';

export interface SampleRemovePlan {
  tables: SampleCount[];
  /** Sample records your own records use: they stay. */
  kept: { ref: string; label: string | null; title: string | null; usedBy: number }[];
  /** Sample records you changed since they were added. */
  changed: { ref: string; label: string | null; title: string | null; columns: string[] }[];
  /** What goes of trying the app's payments out, by name (the first hundred); absent from a server that does not say it. */
  tried?: { ref: string; title: string }[];
  total: number;
  /** Adminium is still writing rows of this sample: what would be kept cannot be told yet. */
  moving?: boolean;
}

/**
 * Queue the add; the job writes every record or none. `addOns` (an app's add
 * only) names the add-ons the same install put in: each one's own sample is
 * added after the app's, so the app's rows that point at it are not left
 * waiting for a second step on another screen.
 */
export function addSampleData(key: string, kind: SampleOwnerKind = 'app', addOns: readonly string[] = [], install: string | null = null): Promise<{ jobId: string }> {
  return api.post<{ jobId: string }>(sampleDataUrl(key, kind), kind === 'app' && addOns.length > 0 ? { addOns } : undefined, installOptions(install));
}

/** What a removal would take and keep, read fresh each time the dialog opens. */
export function sampleRemovePlanQuery(key: string, kind: SampleOwnerKind = 'app', install: string | null = null) {
  return queryOptions({
    queryKey: [kind === 'add-on' ? 'add-on-sample-remove-plan' : 'app-sample-remove-plan', key, install] as const,
    queryFn: () => api.post<SampleRemovePlan>(`${sampleDataUrl(key, kind)}/remove-plan`, undefined, installOptions(install)),
    staleTime: 0,
    gcTime: 0,
  });
}

export interface SampleRemoved {
  removed: number;
  kept: number;
  /** Which records stayed (the first hundred), and why; absent from a server that does not say it. */
  stayed?: { ref: string; label: string | null; title: string | null; why: 'used' | 'changed' | 'linked'; usedBy?: number; columns?: string[] }[];
  byTable: Record<string, number>;
  later: boolean;
}

export function removeSampleData(
  key: string,
  keepChanged: boolean,
  kind: SampleOwnerKind = 'app',
  install: string | null = null,
): Promise<SampleRemoved> {
  return api.post(`${sampleDataUrl(key, kind)}/remove`, { keepChanged }, installOptions(install));
}

/** Change only what is sent. */
export function patchAppSettings(
  key: string,
  change: Partial<Pick<AppSettingsView, 'name' | 'placement' | 'connectionId' | 'off' | 'values'>>,
  install: string | null = null,
): Promise<AppSettingsView> {
  return api.patch<AppSettingsView>(`/api/v1/apps/${encodeURIComponent(key)}/settings`, change, installOptions(install));
}

/** Switch the whole app off, or back on. Nothing is deleted either way. */
export function setAppEnabled(
  key: string,
  enabled: boolean,
  install: string | null = null,
): Promise<{ key: string; status: 'installing' | 'installed' | 'disabled' | 'error' }> {
  return api.post(`/api/v1/apps/${encodeURIComponent(key)}/${enabled ? 'enable' : 'disable'}`, undefined, installOptions(install));
}

/** This app's hosts, all of them. Other apps' hosts are untouched. */
export function putAppDomains(
  key: string,
  domains: Record<string, { side: SurfaceSide; instance?: string }>,
  install: string | null = null,
): Promise<{ domains: Record<string, { side: SurfaceSide; instance?: string }> }> {
  return api.put(`/api/v1/apps/${encodeURIComponent(key)}/domains`, { domains }, installOptions(install));
}

/** Mirrors the jobs route's view of a download or refresh. */
export interface AppJobView {
  id: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  progress: { pct: number; step?: string | null; message?: string | null } | null;
  lastError: string | null;
}

/** Poll cadence while a job runs. Exported so a suite can shorten it. */
export const APP_JOB_POLL_MS = 400;

/**
 * Follow a job to the end, reporting progress; resolves on success and throws
 * the job's own error otherwise.
 *
 * Polled rather than socket-subscribed, as the add-ons page does it: nothing to
 * tear down when the page unmounts mid-download, and testable without a socket.
 * Without following it, the page said "done" the moment a download was merely
 * QUEUED.
 */
export async function followAppJob(
  jobId: string,
  options: {
    onProgress: (progress: { pct: number; message: string | null }) => void;
    /** The sentence to throw when the job failed without saying why. */
    failed: string;
    pollMs?: number;
  },
): Promise<void> {
  for (;;) {
    const { data: job } = await api.get<{ data: AppJobView }>(
      `/api/v1/jobs/${encodeURIComponent(jobId)}`,
    );
    options.onProgress({ pct: job.progress?.pct ?? 0, message: job.progress?.message ?? null });
    if (job.status === 'succeeded') return;
    if (job.status === 'failed' || job.status === 'cancelled') {
      throw new Error(job.lastError ?? options.failed);
    }
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? APP_JOB_POLL_MS));
  }
}

export interface StagedApp {
  /** Read from the bundle's own manifest, never supplied by the operator. */
  key: string;
  version: string;
  /** The manifest's display name. */
  name: string;
  files: number;
  integrity: string;
  sides: SurfaceSide[];
  /** Who the manifest says made it; `local` is an app made on this install. Absent from an older server. */
  publisher?: { id: string; name: string };
  /**
   * Where the file goes (one version per app, a copy per database):
   * `install` — the key is installed nowhere; `update` — newer than every
   * copy, which it updates one review each; `install-another` — the same
   * version, for a database without a copy. Absent from an older server and
   * for an app picked off the shelf, which read as `install`.
   */
  route?: 'install' | 'update' | 'install-another';
  /** The copies already installed, each on its database. */
  installs?: StagedInstall[];
  /** The databases with no copy of the key yet. */
  databasesFree?: number;
}

/** One copy of an app already installed, as the upload's reply lists it. */
export interface StagedInstall {
  installId: string;
  connectionId: string | null;
  connectionName: string;
  slug: string;
  version: string;
  status: string;
}

/** The publisher id of an app made on the install it runs on. */
export const LOCAL_PUBLISHER_ID = 'local';

/**
 * The sha512 of a file, in Subresource-Integrity spelling (`sha512-<base64>`).
 *
 * ── WHAT THIS HASH IS AND IS NOT WORTH ─────────────────────────────────────
 *
 * Computed here, it is SELF-REFERENTIAL: the same bytes produce the hash and
 * the upload, so it proves nothing about where the file came from. The server
 * says as much, and it is exactly why the hardened unpack runs unconditionally
 * rather than being skippable for a trusted source.
 *
 * It is still the right default, because the alternative is asking every
 * operator to paste a hash by hand for a file they just picked off their own
 * disk. An operator who HAS an independent one — every release publishes it —
 * can paste it, and then the check is real end to end: their value is what
 * gets sent, and the server's constant-time compare is what fails.
 */
export async function sha512Of(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-512', await file.arrayBuffer());
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return `sha512-${btoa(binary)}`;
}

/**
 * Upload a built surface bundle.
 *
 * Only the bytes and their hash go up. Which app they are — its key and
 * version — is read by the server from the bundle's own `manifest.json` and
 * comes back in the reply, which is what every later step addresses.
 *
 * Not routed through `api`, which is JSON-only: the route takes the bundle as a
 * raw body. A hand-rolled `fetch` means a hand-rolled CSRF header — without it
 * every upload 403s.
 */
export async function uploadApp(
  file: File | Blob,
  input: { expectedSha512: string },
): Promise<StagedApp> {
  const query = new URLSearchParams(input);
  const response = await fetch(`/api/v1/apps/upload?${query.toString()}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      accept: 'application/json',
      'content-type': 'application/octet-stream',
      ...csrfHeaders(),
    },
    body: file,
  });
  const body = (await response.json().catch(() => null)) as
    | (StagedApp & { error?: { code?: unknown; message?: unknown; details?: unknown } })
    | null;
  if (!response.ok) {
    // An ApiError, so a refusal's reason and details (which database has which version) reach the screen.
    throw new ApiError(
      response.status,
      typeof body?.error?.code === 'string' ? body.error.code : 'UPLOAD_FAILED',
      typeof body?.error?.message === 'string'
        ? body.error.message
        : `Upload failed with status ${String(response.status)}.`,
      null,
      body?.error?.details,
    );
  }
  if (body === null) throw new Error('The server returned nothing.');
  return body;
}

export interface PlannedTable {
  ref: string;
  columns: { ref: string; type: string }[];
}

export interface AppInstallPlan {
  key: string;
  version: string;
  installable: boolean;
  touchesData: boolean;
  create: PlannedTable[];
  reuse: { ref: string; missingColumns: string[] }[];
  references: {
    fromTable: string;
    fromColumn: string;
    to: string;
    resolution: 'internal' | 'host' | 'unresolved';
  }[];
  /** `addOn`: on `PEOPLE_NOT_REACHED` only, the add-on's name. `connectionId`: on `ONE_VERSION_PER_APP` only, the database another copy of the app (on another version) is on. */
  problems: { code: string; message: string; table: string; column?: string; connectionId?: string; addOn?: string }[];
  requiresSchemaChange: boolean;
  /**
   * The columns reused tables are missing, as plan 35's `addColumns` edit —
   * offered to the operator instead of a dead-end `COLUMNS_REQUIRED`. Absent
   * from a server older than the offer.
   */
  missingColumnsEdit?: MissingColumnsEdit;
  /**
   * The manifest's pages that will arrive without a table, or with one that
   * cannot back them. Never a refusal. Absent from an older server.
   */
  pageWarnings?: { page: string; code: string; message: string; table?: string }[];
  /**
   * The manifest's rules the install skips because they would show a column
   * a table it reuses keeps from readers. Never a refusal. Absent when none.
   */
  ruleWarnings?: { table: string; column: string; message: string }[];
  /** The app ships sample data, added once it is installed. Absent from an older server. */
  sampleData?: boolean;
  /** The parts of the app its owner switches on and off. Absent for an app with none. */
  modules?: PlanModule[];
  /** Beside `modules`: the roles and the rules of no part, for the Parts card's counts. Absent from an older server. */
  whole?: PlanWhole;
  /** The app shows maps and nobody has said yet whether this install shows them: the check asks. */
  maps?: boolean;
  /**
   * What the app's customer screens may do through the public API, made at
   * install unless declined. Absent when the app asks for none.
   */
  publicAccess?: {
    endpoints: {
      ref: string;
      table: string;
      methods: string[];
      select: string[];
      writable: string[];
      claim: string[] | null;
      /** `availability` answers free or full per slot, never a row. Absent from an older server. */
      kind?: 'records' | 'availability';
      /** A guest's create here is confirmed by email. Absent from an older server. */
      confirms?: boolean;
      /** Answered by a later release: listed, not made now. */
      pending: boolean;
      issues: string[];
      /**
       * An update's check: the app's key holds this already, gets it once
       * allowed, keeps it as it is (a change its key may not take), or was
       * taken back and is not made again. Absent for an install.
       */
      onUpdate?: 'held' | 'granted' | 'kept' | 'withheld';
    }[];
    /** An update's check: what visitors use now that closes with it unless this access is allowed, with the methods that end. */
    closes?: { ref: string; table: string; methods: string[]; select: string[]; writable: string[]; claim: string[] | null; kind?: 'records' | 'availability'; confirms?: boolean; pending: boolean; issues: string[] }[];
    /**
     * An update's check: the app's keys this version turns from a staff
     * screen's into a shared link's, whose token alone opens what they read.
     */
    opensWithoutStaff?: string[];
    /** An update's check, for an app with a phone side: its phone app has a key, would be given one, or the operator took it back. */
    phoneKey?: 'held' | 'made' | 'withheld';
    /** `reason`: `NO_EMAIL_CONFIRM` only, why the confirmation mail cannot go (`no-mail-server`, `not-https`, `network-off`, …). */
    warnings: { code: string; message: string; reason?: string }[];
    /** Making the app's key needs the API keys permission. */
    canGrant: boolean;
  };
  /**
   * The plan's identity, read from the live database. Sent back with the
   * install, which refuses with 409 `SCHEMA_DRIFT` when the database changed
   * in between. Absent from an older server.
   */
  checksum?: string;
  /**
   * Each table's class, what installing does with it, what the check step
   * offers, and the safe edits a table the app uses as it is needs. Absent
   * from an older server.
   */
  tables?: PlannedAppTable[];
  /** Short name → real table. Absent from an older server. */
  names?: Record<string, string>;
  /**
   * Per shape the app declares (`menu@1`), the installed apps whose tables of
   * it this app may use as its own: the check's "Use {app}'s menu" or "Keep a
   * separate menu". Absent when no other app here has them.
   */
  shareOffers?: ShareOffer[];
  /** The add-ons the app names, each with its state, source and own plan. Absent for an app that names none. */
  addOns?: AppAddOnRow[];
  /**
   * An update's check: the public endpoints (the app's, or an add-on's it
   * updates or serves) the new version would widen for the visitors already
   * using them. The update saves them only with `publicWider: true`. Absent
   * when none would widen, and from an older server.
   */
  publicWider?: PublicWideningRow[];
  /** The tables an add-on moved with the app keeps from roles that reach them today, or opens to them, and the mark a yes to this list carries. Absent when none, and from an older server. */
  tablesClosed?: TableClosedRow[];
  tablesClosedMark?: string;
  /** The documents this version opens to customers in fewer states of their row than the running one. Absent when none, and from an older server. */
  documentsNarrowed?: { kind: string; table: string; name: string }[];
  /**
   * The add-on settings the app's roles would be given (`addOn:<key>:settings`),
   * shown before anyone agrees: those settings are shared by every app the
   * add-on serves. Absent when none, and from an older server.
   */
  addOnGrants?: { role: string; roleName: string; addOn: string; grant: 'settings'; added?: true }[];
  /**
   * The roles that would find, download and erase a person's data (`privacy:@:people`).
   * `added`, on an update's check: the running version's role was not given it, and the update asks first.
   */
  privacyGrants?: { role: string; roleName: string; added?: true }[];
  /** The status pages that show personal data to whoever holds a record's link. Absent when none, and from an older server. */
  personalStatusPages?: PersonalStatusPage[];
  /** The roles that would refund the app's own online payments (`payments:@:refund`), each ticked on the check. */
  refundGrants?: { role: string; roleName: string; added?: true }[];
  /** The roles that would invite and suspend the app's staff (`people:@:manage`). `added`, on an update's check: as above. */
  peopleGrants?: { role: string; roleName: string; added?: true }[];
  /** The roles that would make the accountant's leave report (`leave:@:report`). `added`, on an update's check: as above. */
  leaveReportGrants?: { role: string; roleName: string; added?: true }[];
  /** The roles that would write and publish the install's legal texts (`legal:@:edit`). `added`, on an update's check: as above. */
  legalGrants?: { role: string; roleName: string; added?: true }[];
  /** The roles that would hold a right on the app's own labels, one entry per role and right. */
  shippingGrants?: { role: string; roleName: string; action: 'book' | 'cancel' | 'customs'; added?: true }[];
  /** An update's check: whom the version lets record payments by hand who could not before, table by table. */
  recordByAdded?: { table: string; by: 'anyone' | 'refund' | 'roles'; roleNames: string[] }[];
  /** The roles that would do more at the desk than answer a ticket, one entry per role and right. */
  deskGrants?: { role: string; roleName: string; action: 'assign' | 'merge' | 'release' | 'macros' | 'reports' | 'settings' | 'intake'; added?: true }[];
  /**
   * What each role would hold of the tables of the add-ons the app names, with
   * the columns of each action, cut to each add-on's own words. Absent when
   * none, and from an older server.
   */
  roleTables?: PlanRoleTable[];
  /**
   * The app's pages whose address a page here already has: each is answered
   * in `pages` — replace one nobody edited, rename the one here, or skip the
   * app's. Absent when there is none.
   */
  pageClashes?: PageClash[];
  /** A self-made file: "Made at {label} on {date}, Adminium {version}". */
  madeAt?: { label: string | null; savedAt: string; adminiumVersion: string };
  /** What the owner fills in once it is installed, each by kind, the file's entry and its field. */
  afterInstall?: AfterInstallItem[];
  /** The parts only a self-made file carries, counted. */
  savedParts?: { reports: number; invoiceLayouts: number; scheduledReports: number; payments: boolean };
  /** A self-made file's deployment-wide part, applied only when ticked. Absent for a file without one. */
  instance?: InstancePart;
  /**
   * An update to a version without the deployment-wide part: what the running
   * one wrote over the server that the update puts back, by kind and item
   * (never a value). Only a settings manager may run it (`canRestore`).
   */
  instanceRestore?: { needs: string; canRestore: boolean; values: { kind: 'setting' | 'word' | 'email' | 'locale'; item: string }[] };
}

/** One page of the app whose address a page here already has. Mirrors `plan.pageClashes[]`. */
export interface PageClash {
  /** The address both pages want (`/p/<page>`). */
  page: string;
  /** The title of the page here. */
  title: string;
  holder: 'yours' | 'generated' | 'orphan';
  /** Nobody edited the page here since it was made: only then can it be replaced. */
  untouched: boolean;
  offers: ('replace' | 'rename-existing' | 'skip')[];
  action: 'replace' | 'rename-existing' | 'skip' | 'undecided';
  renameTo?: string;
}

export type AfterInstallKind = 'webhook' | 'address' | 'document' | 'delivery' | 'recipients' | 'payment-key' | 'bank-account' | 'payments-switch' | 'sender' | 'system-grant' | 'outbound';

/** One thing the owner fills in after the install. Mirrors `plan.afterInstall[]`. */
export interface AfterInstallItem {
  kind: AfterInstallKind;
  /** The file's entry: a rule's key, a schedule's key, `<table>/<kind>` of a document, a payment way, a mail's key, a role's key. */
  item: string;
  field: string;
}

/** A self-made file's deployment-wide part, as the review shows it. Mirrors `plan.instance`. */
export interface InstancePart {
  /** The permission applying it needs. */
  needs: string;
  settings: { key: string; from: unknown; to: unknown }[];
  files: { setting: string; file: string; replaces: boolean }[];
  languages: { on: string[]; off: string[] };
  wording: { changed: number; same: number };
  systemEmails: InstanceEmail[];
  left: { item: string; reason: string }[];
}

/** One edited system email of the deployment-wide part. */
export interface InstanceEmail {
  /** `<key>/<locale>`: what `instanceHosts` is keyed by. */
  id: string;
  key: string;
  locale: string;
  subject: { from: string; to: string } | null;
  preheaderChanged: boolean;
  footerChanged: boolean;
  blocks: { added: string[]; removed: string[]; changed: string[] };
  /** Every link host it holds: each is ticked on its own, and an email with one unticked is left out. */
  hosts: string[];
  /** Per host: the placeholders a link to it carries, filled in when the mail is sent. Absent from an older server. */
  carried?: Record<string, string[]>;
}

/** One role's hold on one of an add-on's tables, as the check shows it (mirrors the server's `roleTables`). */
export interface PlanRoleTable {
  /** Another app's role, named when an add-on this install or update brings a newer version of gives it more of its tables. Absent: this app's. */
  app?: string;
  appName?: string;
  role: string;
  roleName: string;
  addOn: string;
  table: string;
  /** What the role will hold. */
  actions: string[];
  /** The columns each action reaches; absent, every column. */
  readable?: string[];
  writable?: string[];
  creatable?: string[];
  /** What the app asks for and the role will not get. */
  narrowed?: { actions: string[]; readable?: string[]; writable?: string[]; creatable?: string[] };
  skipped?: string;
  /** The add-on is not on this server: what the app asks, before the add-on's own words cut it. */
  unchecked?: true;
  /** An update's check: what this version's role holds that the running one's did not (`*`: every column). */
  wider?: { actions: string[]; columns: string[] };
}

export type TableClass = 'new' | 'own-leftover' | 'shared' | 'taken';
export type TableAction = 'create' | 'reuse' | 'share' | 'rename-existing' | 'undecided';
export type TableOffer = 'reuse' | 'share' | 'separate' | 'rename-existing' | 'alt-prefix';

/** Mirrors one entry of the server's plan `shareOffers`. */
export interface ShareOffer {
  shape: string;
  /** The app whose tables the plan uses (`share`), or the one recommended (`separate`). */
  with: string;
  withName: string;
  /** Every app whose tables could be used, the recommended (first installed) one first. */
  candidates: { key: string; name: string }[];
  action: 'share' | 'separate';
  /** `with`'s real tables of the shape. */
  tables: string[];
  /** The columns sharing adds to `with`'s tables. */
  addColumns: { table: string; column: string }[];
}

/** Mirrors one entry of the server's plan `tables`. */
export interface PlannedAppTable {
  /** The manifest's short name. */
  ref: string;
  /** The real table: prefixed, recorded, or the short name itself. */
  table: string;
  class: TableClass;
  action: TableAction;
  offers: TableOffer[];
  /** Why using a taken table as it is would not work, for a person. */
  reuseRefusal?: string;
  /** The columns that stop reuse (each required, never filled by the app). Absent from an older server: `reuseRefusal` alone. */
  reuseRequires?: string[];
  renameExistingTo?: string;
  /** For a shared table: the key of the app whose table it is, and that app's name. */
  sharedWith?: string;
  sharedWithName?: string;
  /** The shape the app declares the table with (`menu@1`). */
  shape?: string;
  /** From an earlier install that used the table it found rather than making it. */
  adopted?: true;
  edits: {
    kind: 'add-column' | 'widen' | 'set-identity' | 'drop-not-null' | 'enum-values' | 'add-unique' | 'add-index' | 'add-link' | 'drop-unique';
    column: string;
    from?: string;
    to?: string;
    values?: string[];
    /** `add-unique`: the columns it must be unique together with; `drop-unique`: the ones it no longer is. */
    with?: string[];
    /** `add-unique` of a set, `add-index`: the rule's own name. */
    name?: string;
  }[];
  blocked: { column: string; reason: string }[];
  columns: { ref: string; type: string }[];
}

/** What the operator decided on the check step. Sent with the plan and the install. */
export interface InstallAnswers {
  /** By short name: what to do with a table whose name is taken. */
  choices?: Record<string, { action: 'reuse' } | { action: 'share' } | { action: 'rename-existing'; to: string }>;
  /** A different prefix for all of the app's tables. */
  altPrefix?: string;
  /** By shape (`menu@1`): use another installed app's tables of it, or keep separate ones. */
  shares?: Record<string, { action: 'share'; with: string } | { action: 'separate' }>;
  /** By the app page's address: what to do where a page here already has it. */
  pages?: Record<string, { action: 'replace' } | { action: 'rename-existing'; to: string } | { action: 'skip' }>;
  /** `use`: every table of the app that is here already is used as it is, all at once. Never a rename. */
  existing?: 'use';
  /** The deployment-wide part's tick: applied over this whole server only when true. */
  instance?: boolean;
  /** Per edited system email (`id`): the link hosts ticked. An email with one unticked is left out. */
  instanceHosts?: Record<string, string[]>;
}

/** Mirrors the server's `MissingColumnsEdit` (`apps/server/src/apps/missing-columns.ts`). */
export interface MissingColumnsEdit {
  addColumns: { table: string; column: DesiredColumn }[];
  values: { table: string; column: string; values: string[] }[];
  blocked: { table: string; column: string; reason: 'foreign-key' | 'primary-key' | 'unsupported-type' }[];
}

/** What installing would do. Writes nothing — safe to call on every step-in. */
export function planApp(
  input: {
    key: string;
    version: string;
    connectionId: string;
    /** The add-ons the install would bring, by key: the plan is of the app as it would stand with them. */
    addOns?: string[];
  } & InstallAnswers,
): Promise<{ plan: AppInstallPlan }> {
  return api.post<{ plan: AppInstallPlan }>('/api/v1/apps/plan', input);
}

export interface InstalledAppResult extends InstalledApp {
  schema?: { created: string[]; reused: string[] };
  /** The manifest's pages, as the install wrote them. Absent from an older server. */
  pages?: { created: string[]; recomposed: string[]; kept: string[] };
  /** The public endpoints saved, and the guests' key if one was made. */
  publicAccess?: {
    endpoints: string[];
    keyId: string | null;
    skipped: { ref: string; reason: string }[];
    /** What an update gave the app's live keys, by purpose. */
    granted?: Record<string, string[]>;
  };
  /** The add-ons installed, updated or connected with the app. Absent for an app that names none. */
  addOns?: AddOnsDone;
  /** The app's documents that wait for an add-on update. Absent when none waits, and from an older server. */
  documents?: DocumentsWaiting;
}

/**
 * The details of a 409 `APP_INSTALL_INCOMPLETE`: the step the install stopped
 * at, the tables it made before that, and the database's own words. Sending
 * the same install again finishes from there.
 */
export interface InstallStoppedDetails {
  stage: 'tables' | 'introspect' | 'pages' | 'finish' | string;
  table: string | null;
  created: string[];
  pending: string[];
  cause: string;
  /** What the add-on steps did before the stop: kept, and not redone by "Try again". */
  addOns?: AddOnsDone;
}

export function installApp(
  input: {
    key: string;
    version: string;
    connectionId?: string;
    /** The `checksum` of the plan the operator reviewed. */
    planChecksum?: string;
    /** False declines the public access the app asks for. */
    publicAccess?: boolean;
    /** The roles (by slug) unticked on the check: not given the app's refund right. */
    refundsUnticked?: string[];
    /** The rights on the app's labels unticked on the check, by role and right: those are not given. */
    shippingUnticked?: { role: string; action: 'book' | 'cancel' | 'customs' }[];
    /** The add-ons to install, connect or update with the app. */
    addOns?: AddOnChoice[];
    /** The parts of the app to start with, by id; one left out starts as the app says. */
    modules?: Record<string, boolean>;
    /** Whether maps are shown on this install, when the check asked. */
    maps?: boolean;
    /** The check showed what an add-on this install updates gives other apps' roles more of its tables, and the operator allows it. */
    roleTables?: boolean;
  } & InstallAnswers,
): Promise<InstalledAppResult> {
  return api.post<InstalledAppResult>('/api/v1/apps/install', input);
}

/**
 * Remove bytes that were uploaded and never installed.
 *
 * Refused for the version that IS installed — that path is uninstall, which
 * stops surfaces answering and asks for the key back first.
 */
export function discardStagedApp(
  key: string,
  version: string,
): Promise<{ key: string; version: string; discarded: boolean }> {
  return api.delete<{ key: string; version: string; discarded: boolean }>(
    `/api/v1/apps/staged/${key}/${version}`,
  );
}

/** Mirrors `uninstallPlanReply`: what an uninstall removes and keeps. */
export interface UninstallPlan {
  key: string;
  pages: { removed: { slug: string; title: string }[]; kept: { slug: string; title: string }[] };
  keys: number;
  endpoints: number;
  /** Deleting a role takes its members' membership and hard-deletes its `adm_sk_` keys. */
  roles: { slug: string; name: string; members: number; apiKeys: number }[];
  /** `sharedWith`: the other installed apps that use the table too (a shared menu); it is never dropped. */
  tables: { table: string; droppable: boolean; sharedWith?: { key: string; name: string }[] }[];
  hosts: string[];
  /** The app's sample rows in tables another app uses too: they stay. Absent when none. */
  sharedSampleRows?: number;
  /** Column rules the app wrote that are still as it wrote them. Absent from an older server. */
  rules?: number;
  /** Discarding data is Super Admin's alone. */
  canDropTables: boolean;
  /** The add-ons connected to the app: they stay installed, only their link to it goes. */
  addOns?: { key: string; name: string; version: string }[];
  /** What its deployment-wide part wrote over the server, put back; `canRestore` false refuses the uninstall. Absent when none. */
  instance?: { values: number; canRestore: boolean };
}

export function uninstallPlanQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: ['app-uninstall-plan', key, install] as const,
    queryFn: () => api.get<UninstallPlan>(`/api/v1/apps/${encodeURIComponent(key)}/uninstall-plan`, installOptions(install)),
    staleTime: 0,
    gcTime: 0,
  });
}

/**
 * Uninstall. `dropTables` deletes the tables the app made (nothing it found
 * or shares), and needs the app's key typed back as `confirmKey`.
 */
export function uninstallApp(
  key: string,
  options: { dropTables?: boolean; confirmKey?: string } = {},
  install: string | null = null,
): Promise<{ key: string; uninstalled: boolean; dropped?: string[] }> {
  return api.delete<{ key: string; uninstalled: boolean; dropped?: string[] }>(
    `/api/v1/apps/${encodeURIComponent(key)}`,
    options.dropTables === true ? options : undefined,
    installOptions(install),
  );
}

/**
 * The `CREATE TABLE` a planned table would produce, for the preview
 * (`Marketplace.dc.html`'s DDL block).
 *
 * ILLUSTRATIVE, AND SAID SO IN THE UI. The server emits the real DDL through
 * `install-ddl.ts`, per dialect, with foreign keys and enum checks this does
 * not reproduce. Rendering the server's own statement would mean shipping the
 * emitter to the browser or adding a route that returns SQL strings; the comp
 * asks for a shape an operator can read before consenting, and this is that
 * shape built from the plan the server actually returned.
 */
export function ddlPreview(table: PlannedTable): string {
  const width = Math.max(...table.columns.map((column) => column.ref.length), 0);
  const body = table.columns
    .map((column) => `  ${column.ref.padEnd(width)}  ${column.type}`)
    .join(',\n');
  return `CREATE TABLE ${table.ref} (\n${body}\n);`;
}

// ── The parts of an app ─────────────────────────────────────────────────────

/** One part of an app, as the install check offers it. */
export interface PlanModule {
  id: string;
  label: ManifestWords;
  default: 'on' | 'off' | 'always';
  /** How it stands on an app already installed. */
  on?: boolean;
  /** The add-ons its feature needs, by key. */
  needs: string[];
  /** Its tables are not made by this install: they are when the add-on it waits for is connected. */
  leftOut: boolean;
  tables: string[];
  roles: string[];
  /** How many of the app's rules are of this part. Absent from an older server. */
  rules?: number;
}

/** The app's roles with the parts each is of (none: offered whatever is on), and its rules of no part. */
export interface PlanWhole {
  roles: { name: string; parts: string[] }[];
  rules: number;
}

/** One part of an installed app, as its page shows it. */
export interface AppPart {
  id: string;
  label: string;
  default: 'on' | 'off' | 'always';
  /** The owner's switch. */
  switch: boolean;
  /** Whether it is on now: its switch, and every add-on it needs connected. */
  on: boolean;
  waiting: { key: string; name: string }[];
  /** Every add-on it is built on, connected or not. Absent from an older server. */
  needs?: { key: string; name: string }[];
  leftOut: boolean;
  pages: number;
  tables: number;
  rules: number;
  roles: { slug: string; name: string; members: number }[];
}

/** What switching a part off would stop. */
export interface AppPartOpen {
  id: string;
  label: string;
  open: { table: string; label: string; rows: number }[];
  rules: number;
  pages: number;
  stranded: number;
}

export const appPartsKey = (key: string, install: string | null = null) => ['app-parts', key, install] as const;

export function appPartsQuery(key: string, install: string | null = null) {
  return queryOptions({
    queryKey: appPartsKey(key, install),
    queryFn: () => api.get<{ parts: AppPart[] }>(`/api/v1/apps/${encodeURIComponent(key)}/parts`, installOptions(install)),
  });
}

export function fetchAppPartOpen(key: string, part: string, install: string | null = null): Promise<AppPartOpen> {
  return api.get<AppPartOpen>(`/api/v1/apps/${encodeURIComponent(key)}/parts/${encodeURIComponent(part)}/open`, installOptions(install));
}

export function setAppPart(key: string, part: string, on: boolean, install: string | null = null): Promise<{ parts: AppPart[] }> {
  return api.put<{ parts: AppPart[] }>(`/api/v1/apps/${encodeURIComponent(key)}/parts/${encodeURIComponent(part)}`, { on }, installOptions(install));
}

/** What Studio says of a site app (`GET /api/v1/sites/:app`): whether it is published, what anyone can see, where its forms go. */
export interface SiteFacts {
  published: boolean;
  rev: number | null;
  anyone: { table: string; columns: string[] }[];
  formsInto: { table: string }[];
}

export const siteFactsKey = (key: string) => ['site-facts', key] as const;

export function siteFactsQuery(key: string) {
  return queryOptions({
    queryKey: siteFactsKey(key),
    queryFn: () => api.get<SiteFacts>(`/api/v1/sites/${encodeURIComponent(key)}`),
  });
}
