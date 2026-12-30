// SPDX-License-Identifier: MIT
/**
 * Bootstrap query + types: the one round trip that primes the shell — session
 * user, resolved preference axes, the nav tree, and version/configVersion
 * stamps. Held under `['bootstrap']` with `staleTime: Infinity`; WS
 * `config-changed` invalidates it (app/ws.ts).
 *
 * SYNC NOTE: these shapes mirror the Zod reply schema in
 * `apps/server/src/routes/bootstrap/schema.ts` (the dashboard imports server
 * types type-only-or-copied per the matrix — until an
 * `@adminium/server/api-types` subpath ships, this is the copied mirror).
 * Change both together.
 */
// The narrow subpath, deliberately: the barrel makes the whole package
// statically reachable from this module, and this module is in the entry
// chunk. See the note in the package's `nav-groups.ts`.
import { BUILTIN_NAV_GROUP_KEYS } from '@adminium/add-on-contracts/nav-groups';
import { queryOptions } from '@tanstack/react-query';
import type { Accent, Density, Dir, ThemePref } from '@adminium/tokens';
import type { Locale } from '@adminium/ui';

import { api, ApiError, setCsrfToken } from './api.js';
import type { OwnDatabaseInfo } from './capabilities.js';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  status: 'active' | 'invited' | 'suspended';
  totpEnabled: boolean;
  lastLoginAt: number | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * The five built-in sidebar groups, in rail order.
 *
 * RE-EXPORTED FROM `@adminium/add-on-contracts` (51b), which is where an add-on
 * manifest's `nav.group` is validated against them. One list: a key the
 * manifest accepts and the rail does not know is a page that installs and never
 * appears. Generated pages still live in these five and nowhere else; an
 * add-on's own group rides `addOnNav.groups`, not this type.
 */
export const NAV_GROUP_KEYS = BUILTIN_NAV_GROUP_KEYS;
export type NavGroupKey = (typeof NAV_GROUP_KEYS)[number];

/**
 * A rail row an add-on contributes, and a group it brought for one (51b).
 *
 * `labelKey` + `fallback` rather than a resolved string, the shape a generated
 * nav item already has: the server renders no add-on bundles, so it has the
 * manifest's English fallback and nothing else. Until the add-on's own
 * catalogue is merged into the client's i18n, `t()` returns that fallback.
 */
export interface AddOnNavPage {
  addOnKey: string;
  ref: string;
  labelKey: string;
  fallback: string;
  /** lucide icon name (kebab-case). */
  icon: string;
  /** The module path inside the add-on's package (`pages[].client`). */
  client: string;
  /** Built-in or add-on-declared; resolved server-side (`library` by default). */
  group: string;
  order: number;
  adminOnly: boolean;
  detail: boolean;
  /** Drawn in its add-on's own section: the shared groups do not draw it again. Absent from an older server. */
  inSection?: boolean;
  /** No place in the rail: listed so a link to it knows this reader may open it. Absent from an older server. */
  unlisted?: boolean;
  /**
   * The copy this row opens: `<key>` or `<key>~<slug>`. An add-on installed on
   * two databases has a row per copy the reader reaches. Absent on a row drawn
   * in its add-on's own section, and from an older server.
   */
  address?: string;
  /** That copy's install: every call the page makes to its add-on names it. */
  installId?: string;
  connectionId?: string | null;
  /** The copy's database, by name (null for one kept once per server). */
  connectionName?: string | null;
  /** The page opens again without a signal, and what a phone may keep for it. Absent on every other page, and while the switch is off. */
  offline?: { reads: string[]; hours: number; rows: number };
}

/** Where a page row opens: its copy's address, else the add-on's key. */
export function addOnPageAddress(page: Pick<AddOnNavPage, 'addOnKey' | 'address'>): string {
  return page.address ?? page.addOnKey;
}

export interface AddOnNavGroup {
  key: string;
  labelKey: string;
  fallback: string;
  order: number;
  addOnKey: string;
}

export interface AddOnNav {
  groups: AddOnNavGroup[];
  pages: AddOnNavPage[];
}


export interface NavItem {
  pageId: string;
  /** The install whose page or entry this is (an app or add-on installed once per database). Absent from an older server. */
  installId?: string;
  /**
   * The workspaces of the item's database this person sees: absent while the
   * server has none, or on an item of no database; empty for a database in
   * no workspace ("Other databases").
   */
  workspaceIds?: string[];
  slug: string;
  labelKey: string;
  fallback: string;
  /** lucide icon name (kebab-case). */
  icon: string;
  badge?: 'unread-count' | 'pending-count';
  order: number;
  /**
   * Owning connection: with 2+ connections the sidebar sub-labels items by
   * connection display name. Optional — older fixtures omit it.
   */
  connectionId?: string | null;
  connectionName?: string | null;
  /**
   * The owning connection's ISO-4217 currency. Optional for fixtures
   * predating it; the server always sends it (null when unset, which is what
   * keeps the money cells on their historical `USD` fallback).
   */
  currency?: string | null;
  /**
   * The page envelope's `source.table` — feeds {@link slugForTable} so
   * record pages can cross-link related rows to the page that shows their
   * table. Optional for fixtures predating it; the server always sends it
   * (null for source-less pages).
   */
  sourceTable?: string | null;
  /** The installed app whose page this is. Optional for fixtures predating it. */
  appKey?: string | null;
  /** The installed add-on whose page this is; such a page names no app. */
  addOnKey?: string | null;
  /** A page that is the add-on's own code: it opens at the add-on's page route, and has no slug. */
  addOnPage?: { key: string; ref: string };
  /** An app's page its manifest keeps off the sidebar: it opens by its address and is found by search, and the rail leaves it out. */
  offRail?: true;
  /** A page of figures (`page-dashboard`): a board, listed in the Analytics place. */
  board?: true;
  /** Kept in the Analytics place (its Boards, or a database's Overview) rather than in the rail. */
  place?: 'analytics' | 'overview';
  /**
   * An entry of an app's section that is not a page: where it opens. It has no
   * slug. `document` is an address the dashboard does not draw (a staff side
   * on its own address): it opens as a new document.
   */
  link?: { href: string; document: boolean };
}

export interface NavTree {
  groups: Array<{ key: NavGroupKey; items: NavItem[] }>;
}

type PrefSource = 'system' | 'global' | 'user';

/** server-resolved axes + per-axis provenance. */
export interface ResolvedPrefs {
  theme: ThemePref;
  accent: Accent;
  density: Density;
  locale: Locale;
  dir: Dir;
  source: { theme: PrefSource; accent: PrefSource; density: PrefSource; locale: PrefSource; dir: PrefSource };
}

/**
 * One row of a blended app's sidebar section.
 *
 * `label` arrives already resolved to this session's locale — the build emits
 * all eight into `surface.json` and the server picks one, so nothing here has
 * to know about the app's own i18n.
 */
export interface HostedNavItem {
  id: string;
  /** Path under `/a/<appKey>/`, no leading slash. May be empty (the root). */
  path: string;
  label: string;
  /** lucide icon name; absent means the sidebar's neutral glyph. */
  icon?: string;
  /** A lens within the surface — its own row, not a permission. */
  persona?: string;
}

/** A hosted app blended into this dashboard's sidebar. */
export interface HostedApp {
  appKey: string;
  /** Instance slug when this section is an extra tenant; absent on the app's
   * own. */
  instance?: string;
  label: string;
  items: HostedNavItem[];
}

/** One built project file. */
export interface ProjectClientFile {
  url: string;
  /** Subresource-integrity value, `sha384-…`. */
  integrity: string;
}

export interface ProjectClientEntry {
  module: ProjectClientFile;
  /** Every chunk the module imports, directly or not. */
  imports: ProjectClientFile[];
  styles: ProjectClientFile[];
}

export interface ProjectClientPage extends ProjectClientEntry {
  slug: string;
}

export interface ProjectClientWidget extends ProjectClientEntry {
  /** `project.<file name>`. */
  id: string;
  kind: 'cell' | 'card';
  title: string | null;
}

export interface BootstrapProject {
  /** Database key from `adminium.config.ts` → connection id. */
  databases: Record<string, string>;
  /** Null where project code never loads (the desktop app). */
  client: {
    /** Changes with every build of the pages and widgets. */
    digest: string;
    pages: ProjectClientPage[];
    widgets: ProjectClientWidget[];
  } | null;
}

/** A workspace this person sees: a named group of the server's databases. */
export interface BootstrapWorkspace {
  id: string;
  name: string;
  /** Up to two letters for its tile. */
  initials: string;
  position: number;
  connectionIds: string[];
}

/** The server's workspaces this person sees, and how the menu shows them. */
export interface BootstrapWorkspaces {
  workspaces: BootstrapWorkspace[];
  /** The databases in no workspace, when this person sees that group; null when there is none for them. */
  otherDatabases: string[] | null;
  /** For everyone on the server: one workspace at a time, or all in one menu. */
  workspaceView: 'one' | 'all';
  /** Where a new tab starts: the workspace this person chose last, while they still see it. */
  lastWorkspaceId: string | null;
  /** They manage connections, and so workspaces. */
  manage: boolean;
  /** The engine of each database the groups hold, by connection id. Absent from an older server. */
  engines?: Record<string, string>;
}

export interface BootstrapData {
  user: SessionUser;
  /**
   * The server's workspaces this person sees. Absent while the server has
   * none: the menu is then exactly the one it always was.
   */
  workspaces?: BootstrapWorkspaces;
  roles: string[];
  /**
   * The `system:` actions this session holds, as dotted keys (`users.manage`).
   * Every key for a super-admin. Read through {@link holdsSystemAction}, which
   * is what decides whether a rail row or a destructive button is OFFERED; the
   * server still checks every request itself.
   *
   * Optional only so fixtures predating it keep typechecking; the server
   * always sends it (the field is required in the Zod reply schema).
   */
  systemActions?: string[];
  /**
   * Enabled pages exist that this session may not view. What an empty rail
   * says depends on it: "connect a database" is wrong once one is connected.
   * Optional for fixtures predating it; the server always sends it.
   */
  pagesWithheld?: boolean;
  /**
   * Any database is connected. An empty home says "no pages yet" then, not
   * "connect a database". Optional for fixtures predating it; the server
   * always sends it.
   */
  hasConnections?: boolean;
  /**
   * Whether this person could bring a file in to at least one table now: the
   * menu offers "Import data" unless this is false. A hint only; the import
   * itself is judged by the server for the table chosen. Absent from an older
   * server, which is read as "offer it", as before.
   */
  canImport?: boolean | undefined;
  /**
   * The apps whose customers' texts this person reads, or answers too, by an
   * app role (`texts:<app>:read|reply`); the console-wide keys are
   * `texts.read` and `texts.reply` in `systemActions`. Discovery only. Absent
   * from an older server, which is read as none.
   */
  textApps?: { app: string; may: 'read' | 'reply' }[] | undefined;
  /** The app installs whose legal texts this person writes through an app role (`legal:<install>:edit`). */
  legalApps?: string[] | undefined;
  /**
   * Whether this person could export from at least one table, or manages
   * everyone's exports: the menu offers "Data exports" unless this is false.
   * A hint only, read as `canImport` is; absent from an older server.
   */
  canExport?: boolean | undefined;
  prefs: ResolvedPrefs;
  nav: NavTree;
  version: string;
  configVersion: number;
  llm: { enabled: boolean };
  /**
   * Whether this session may open the page assistant — the only thing a host
   * page knows before the modal's chunk loads, and therefore what decides
   * whether its button renders at all.
   *
   * Optional here only so fixtures predating the field keep typechecking; the
   * server always sends it (the field is required in the Zod reply schema).
   * Read through {@link assistantAllowed} rather than directly, so no call
   * site has to repeat the `?? false`.
   */
  assistant?: { allowed: boolean; name: string };
  /**
   * Whether an add-on's page may offer Adminium Studio: Studio is on for this
   * server and this person holds `ai.make`. Optional only for fixtures
   * predating it; absent reads as no.
   */
  studio?: { allowed: boolean };
  /**
   * The session-bound CSRF token every mutating call echoes in
   * `x-adminium-csrf`. Optional here only so fixtures predating it keep
   * typechecking; the server always sends it (the field is required in the
   * Zod reply schema).
   */
  csrfToken?: string;
  /**
   * Hosted apps blended into the sidebar.
   *
   * Optional here only so fixtures predating the field keep typechecking; the
   * server always sends it, as `[]` on the overwhelming majority of instances.
   * Read through {@link hostedAppsOf} rather than directly, so no call site has
   * to repeat the `?? []`.
   */
  hostedApps?: HostedApp[];
  /**
   * Each installed app's own section: its pages under its groups, and its
   * staff screens. Optional for fixtures predating it; read through
   * {@link appSectionsOf}.
   */
  appSections?: AppSection[];
  /**
   * Rail rows contributed by installed, enabled add-ons (51b). Optional for the
   * same reason as the fields around it — fixtures predating it — and read
   * through {@link addOnNavOf}.
   */
  addOnNav?: AddOnNav;
  /**
   * The add-ons whose settings this reader keeps through the per-add-on grant
   * (`addOn:<key>:settings`) without managing add-ons: the rail links each
   * one's settings screen. Absent from an older server, and when there is none.
   * `key` is the copy's address (`<key>~<slug>` for a later copy on another
   * database); `connectionName` is that database's name (null for a copy kept
   * once per server; absent from a server older than this dashboard).
   */
  addOnSettings?: { key: string; name: string; connectionName?: string | null }[];
  /**
   * Pages hidden from the sidebar but alive (follow-up): Studio's "Hide from
   * sidebar" and the generated cascade-child default both land pages here.
   * Same shape as nav items, no group. Everything that RESOLVES pages — the
   * `/p/$slug` loader, topbar titles, record-page related tabs — reads {@link
   * findPageBySlug} / {@link slugForTable}, which consult this list too;
   * everything that LISTS pages (sidebar, palette Navigate, G-chords) stays
   * on the nav tree, which is the entire point of hiding. Optional only so
   * fixtures predating it keep typechecking; the server always sends it.
   */
  hiddenPages?: NavItem[];
  /**
   * Pages whose connection an operator PAUSED (meta wave 0019).
   *
   * Not a third flavour of `hiddenPages`, and the difference is the whole
   * reason it is its own field: a hidden page is still ENUMERABLE — related
   * tabs read its column specs, cross-links resolve its slug — while a paused
   * page must be enumerable by nothing, because the source behind it is off.
   *
   * So exactly one caller reads it: {@link findPageBySlug}, which answers a
   * URL somebody already has. A bookmark or a tab left open when the pause
   * landed resolves through here and renders the `connection-paused` state
   * instead of a 404 — the page has not gone, its database has. Nothing that
   * OFFERS a page (sidebar, palette, related tabs, {@link slugForTable}) may
   * consult it.
   */
  pausedPages?: NavItem[];
  /**
   * Installed apps whose staff screens this dashboard does not carry, and why.
   * Read by `/a/$appKey` only, so a link to one says "switched off" or "opens
   * on its own" instead of a 404. Absent from an older server.
   */
  unavailableApps?: UnavailableApp[];
  /**
   * Pages of a switched-off app — like {@link pausedPages}, offered by nothing
   * and read only by the page route, which shows the switched-off state.
   */
  disabledAppPages?: NavItem[];
  /**
   * Pages of an app whose feature waits on an add-on it does not have here —
   * in no sidebar, read only by the page route, which says what the page needs
   * instead of a 404. Absent when there are none, and from an older server.
   */
  featurePages?: FeaturePage[];
  /**
   * Pages of a part of an app that its owner switched off — in no sidebar,
   * read only by the page route, which says so instead of a 404. Absent when
   * there are none, and from an older server.
   */
  partOffPages?: NavItem[];
  /** Every role the reader holds is of a part of an app that is switched off: nothing is on for them. */
  partsOff?: true;
  /**
   * Whether maps are shown and from where. `server` is the map server's
   * origin, null whenever maps are off (the operator, the desktop app or
   * Settings → Maps said no): draw no map then. `routing` says whether a
   * route between stops may follow roads. Absent from an older server.
   */
  maps?: { enabled: boolean; server: string | null; routing: boolean };
  /**
   * The project folder this server runs, absent on every other server. Read
   * through `project/client.ts`.
   */
  project?: BootstrapProject;
  /** While the server's operator has hidden every public page: their reason. Studio says so (`studio/OperatorHiddenStrip.tsx`). */
  publicPagesHidden?: { reason: string | null };
  /**
   * Only on a server somebody operates for its owner: this browser's own errors are given to it (`app/browserErrors.ts`),
   * and Settings has Error reports. `helpUrl`, for a Super Admin alone: where they ask the operator for help.
   */
  operated?: { helpUrl: string | null };
  /**
   * The user's own database (an operator project's `yours`): where it is and how it is doing, for the trial strip
   * (`trial/TrialStrips.tsx`). `editUrl` is where it is changed (adminium.app's account page), or null.
   */
  ownDatabase?: OwnDatabaseInfo & { host: string; label: string; editUrl: string | null; connectionId: string | null };
}

/**
 * The `system:` keys the dashboard gates on. A closed union so a misspelt key
 * is a compile error rather than a control that silently never renders; the
 * spellings are meta's `SYSTEM_ACTION_KEYS` (the dashboard may not import
 * meta, so this is a subset copy — add a key here when a surface starts
 * gating on it).
 */
export type SystemAction =
  | 'users.manage'
  | 'roles.manage'
  | 'settings.manage'
  | 'connections.manage'
  | 'automations.manage'
  | 'api-keys.manage'
  | 'manifests.manage'
  | 'audit.read'
  | 'files.manage'
  | 'storage.manage'
  | 'pages.manage'
  | 'schema.ddl'
  | 'schema.remap'
  | 'llm.run'
  | 'project.read'
  | 'designer.use'
  | 'payments.manage'
  | 'payments.refund'
  | 'payments.view'
  | 'shipping.manage'
  | 'sms.manage'
  | 'texts.read'
  | 'texts.reply'
  | 'privacy.manage'
  | 'privacy.people'
  | 'privacy.records'
  | 'analytics.view'
  | 'translations.manage'
  | 'translations.ai'
  | 'reviews.delete'
  | 'ai.make'
  | 'books.read'
  | 'books.manage';

/**
 * Does this session hold `system:<action>`? What the dashboard asks before it
 * OFFERS something — a rail row, a Delete button — so a person is not shown a
 * control whose only possible outcome is a 403.
 *
 * A reply without the list (a fixture predating the field) falls back to the
 * old role test: Admin and Super Admin were offered every admin surface. The
 * payments keys never come from that guess: they move money, the Admin role
 * is not seeded with them, and a server that sends no list has no payments.
 * Nor does the privacy key: it reads a person's data past every limit, the
 * Admin role is not seeded with it, and a server that sends no list has none.
 * Nor does `sms.manage`: its key spends the business's money. Nor do the
 * texts keys: a customer's text can say anything, and only the Super Admin
 * holds them unless they are granted on purpose. Nor does `analytics.view`: no
 * built-in role but the Super Admin is seeded with it. Nor do the books keys:
 * a server that sends no list has no books.
 */
const NEVER_GUESSED: ReadonlySet<SystemAction> = new Set<SystemAction>(['payments.manage', 'payments.refund', 'payments.view', 'shipping.manage', 'sms.manage', 'texts.read', 'texts.reply', 'privacy.manage', 'privacy.people', 'privacy.records', 'analytics.view', 'books.read', 'books.manage']);

export function holdsSystemAction(bootstrap: BootstrapData, action: SystemAction): boolean {
  if (bootstrap.systemActions === undefined) {
    if (NEVER_GUESSED.has(action)) return false;
    return bootstrap.roles.some((role) => role === 'admin' || role === 'super-admin');
  }
  return bootstrap.systemActions.includes(action);
}

/** May this session open the page assistant? See the field's note. */
export function assistantAllowed(bootstrap: BootstrapData): boolean {
  return bootstrap.assistant?.allowed ?? false;
}

/**
 * What the assistant is called here. The fallback is the shipped default,
 * which is what a fixture predating the field describes anyway — and a button
 * labelled *Ask* with nothing after it is worse than one naming the default.
 */
export function assistantName(bootstrap: BootstrapData): string {
  const name = bootstrap.assistant?.name ?? '';
  return name === '' ? 'Milo' : name;
}

/** The blended apps, never undefined — see the field's note. */
export function hostedAppsOf(bootstrap: BootstrapData): HostedApp[] {
  return bootstrap.hostedApps ?? [];
}

/** An installed app's own sidebar section. */
export interface AppSection {
  /** An add-on's section; `appKey` is then the add-on's key. */
  kind?: 'add-on';
  appKey: string;
  /** The install the section is: the same app may be installed once per database. Absent from an older server. */
  installId?: string;
  /** The database the install is for; null for one kept once per server. Absent from an older server. */
  connectionId?: string | null;
  label: string;
  version: string;
  /** The first group's label is null when it holds the app's ungrouped pages. */
  groups: { key: string; label: string | null; items: NavItem[] }[];
  staff:
    | null
    | { placement: 'internal'; items: HostedNavItem[] }
    | {
        placement: 'external';
        url: string;
        /** The screens, each at `url` + its path (the palette lists them). */
        items?: HostedNavItem[];
        /** Each extra instance's own address. */
        instances?: { slug: string; url: string }[];
      };
}

export function appSectionsOf(bootstrap: BootstrapData): AppSection[] {
  return bootstrap.appSections ?? [];
}

/** Every page the sections list that is opened by its slug: an add-on's page of its own code is not one. */
export function appPagesOf(bootstrap: BootstrapData): NavItem[] {
  return appSectionsOf(bootstrap).flatMap((section) => section.groups.flatMap((group) => group.items.filter((item) => item.addOnPage === undefined && item.link === undefined)));
}

/** The add-on rail rows and groups, never undefined — see the field's note. */
export function addOnNavOf(bootstrap: BootstrapData): AddOnNav {
  return bootstrap.addOnNav ?? { groups: [], pages: [] };
}

/** Whether this person may open any board: the Analytics place is offered to them. */
export function hasBoard(bootstrap: BootstrapData): boolean {
  return [...flattenNav(bootstrap.nav), ...appPagesOf(bootstrap), ...hiddenPagesOf(bootstrap)].some((item) => item.board === true);
}

/** The hidden pages, never undefined — see the field's note. */
export function hiddenPagesOf(bootstrap: BootstrapData): NavItem[] {
  return bootstrap.hiddenPages ?? [];
}

/** An installed app the dashboard does not show, and why. */
export interface UnavailableApp {
  appKey: string;
  label: string;
  reason: 'app-disabled' | 'side-off' | 'external';
  /** Where it opens on its own, for `external`. */
  href?: string;
}

/** A page withheld until its feature's add-ons are here: the feature, and the add-on keys it still needs. */
export type FeaturePage = NavItem & { feature: string; needs: string[] };

/** Whether a page belongs to a switched-off app — see the field's note. */
export function isDisabledAppPage(bootstrap: BootstrapData, slug: string): boolean {
  return (bootstrap.disabledAppPages ?? []).some((item) => item.slug === slug);
}

/** The paused-connection pages, never undefined — see the field's note. */
export function pausedPagesOf(bootstrap: BootstrapData): NavItem[] {
  return bootstrap.pausedPages ?? [];
}

/**
 * A blended app by its `$appKey` route param, or null — the `/a/$appKey`
 * route's resolver.
 *
 * The param is `<appKey>` for the app's own section or `<appKey>~<instance>`
 * for an extra tenant (`appKeyParam` in the sidebar). It used to be compared
 * whole against `appKey`, which never carries the suffix, so every instance's
 * link was a 404.
 */
export function hostedAppByKey(bootstrap: BootstrapData, param: string): HostedApp | null {
  const at = param.indexOf('~');
  const appKey = at === -1 ? param : param.slice(0, at);
  const instance = at === -1 ? undefined : param.slice(at + 1);
  return (
    hostedAppsOf(bootstrap).find((app) => app.appKey === appKey && app.instance === instance) ?? null
  );
}

/**
 * Which nav item a path is inside — longest match, the same rule the app's own
 * router uses, so the sidebar highlight and the framed screen never disagree.
 *
 * Lives HERE, not beside the frame that also uses it, for one measured reason:
 * `SidebarNav` is in the entry chunk and `AppSurfacePage` is lazy, so importing
 * this from there would drag the page, the frame and everything they import
 * back into the synchronous set — silently undoing the laziness the
 * entry-budget gate exists to enforce. A pure function over the bootstrap shape
 * belongs in the bootstrap module anyway.
 *
 * A path under NO item resolves to null. That is normal: the nav is what the
 * sidebar offers, not an allow-list of what the app may show, and a detail
 * screen the app does not list still renders.
 */
export function activeHostedItem(app: HostedApp, path: string): HostedNavItem | null {
  let best: HostedNavItem | null = null;
  for (const item of app.items) {
    if (item.path !== path && !path.startsWith(`${item.path}/`)) continue;
    if (best === null || item.path.length > best.path.length) best = item;
  }
  return best;
}

/** Never retry auth failures — they mean "go to /login", not "try harder". */
function retryBootstrap(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function bootstrapQuery() {
  return queryOptions({
    queryKey: ['bootstrap'] as const,
    staleTime: Infinity,
    retry: retryBootstrap,
    queryFn: () => readBootstrap(),
  });
}

/** The session, asked of the server. With `person`, its token is taken only when it is theirs: a page drawn for them must not send with somebody else's. */
export async function readBootstrap(signal?: AbortSignal, person?: string): Promise<BootstrapData> {
  const { data } = await api.get<{ data: BootstrapData }>('/api/v1/bootstrap', signal && { signal });
  // The single writer of the CSRF holder every mutating call site reads
  // (app/api.ts). Here rather than in a component because the four call
  // sites that bypass `api` are not inside the React tree's data flow,
  // and because this read is the one thing guaranteed to run before the
  // shell can mutate anything.
  setCsrfToken(person === undefined || data.user.id === person ? (data.csrfToken ?? null) : null);
  return data;
}

/** All nav items in group order — palette/Navigate, G-chords, 404 chips. */
export function flattenNav(nav: NavTree): NavItem[] {
  return nav.groups.flatMap((group) => group.items);
}

export function findNavItemBySlug(nav: NavTree, slug: string): NavItem | null {
  return flattenNav(nav).find((item) => item.slug === slug) ?? null;
}

/**
 * A page by slug — nav items first, then hidden pages. This is the RESOLUTION
 * helper (the `/p/$slug` loader, topbar titles, record bindings): a page
 * hidden from the sidebar still answers its URL, still titles its tab, and
 * still lends its column specs to a parent's related tab. Listing surfaces
 * keep using {@link findNavItemBySlug} — offering hidden pages in the rail or
 * the palette would un-hide them.
 *
 * Paused pages resolve here too, and LAST. Nothing offers them any more, so
 * the only way to arrive at one is to already hold its URL — a bookmark, or a
 * tab that was open when the pause landed. Refusing to resolve it would turn
 * "your admin switched this database off" into "no such page", which sends the
 * reader looking for a page that is sitting right where they left it.
 */
export function findPageBySlug(bootstrap: BootstrapData, slug: string): NavItem | null {
  return (
    findNavItemBySlug(bootstrap.nav, slug) ??
    appPagesOf(bootstrap).find((item) => item.slug === slug) ??
    hiddenPagesOf(bootstrap).find((item) => item.slug === slug) ??
    pausedPagesOf(bootstrap).find((item) => item.slug === slug) ??
    null
  );
}

/**
 * The slug of the page showing `table` on `connectionId`, or null: record
 * pages link related-tab rows to the page that shows their table; a table
 * with no page renders un-linked (honest degradation, no dead affordance).
 * Hidden pages count — a cascade-owned child's page IS its rows' record-page
 * home even though the sidebar does not list it. First match wins on the
 * (rare) duplicate — nav order is the user-facing precedence, and nav beats
 * hidden.
 */
export function slugForTable(
  bootstrap: BootstrapData,
  connectionId: string | null,
  table: string,
): string | null {
  // A linear scan, deliberately: the nav holds tens of items, callers fire on
  // clicks and tab activations, and this module is in the ENTRY set — map
  // machinery and a WeakMap cache cost real ratcheted bytes to save nothing
  // measurable (check-entry-budget).
  for (const item of [...flattenNav(bootstrap.nav), ...appPagesOf(bootstrap), ...hiddenPagesOf(bootstrap)]) {
    if ((item.sourceTable ?? null) === table && (item.connectionId ?? null) === connectionId) {
      return item.slug;
    }
  }
  return null;
}

/**
 * `/` redirect target: the first Workspace nav item, else the first item
 * anywhere; `null` when the nav is empty (zero connections → the
 * `empty-no-sources` home state until `/welcome` lands in Wave B). A page
 * kept off the rail is never where somebody lands: it opens by its address
 * (an add-on's settings page, reached from the add-on's own screen).
 */
export function defaultPageSlug(nav: NavTree, appPages: readonly NavItem[] = []): string | null {
  const onRail = (items: readonly NavItem[]) => items.filter((item) => item.offRail !== true);
  const workspace = nav.groups.find((group) => group.key === 'workspace');
  // An instance whose only pages are an app's opens on the app's first.
  const first = onRail(workspace?.items ?? [])[0] ?? onRail(flattenNav(nav))[0] ?? onRail(appPages)[0];
  return first?.slug ?? null;
}

/**
 * `/` redirect target when no page with a slug is there to land on: the
 * first add-on screen the rail lists (a person who holds only an add-on's
 * roles, such as its manager). `null` when there is none.
 */
export function defaultAddOnPage(addOnNav: AddOnNav): { key: string; ref: string } | null {
  const first = [...addOnNav.pages].filter((page) => page.unlisted !== true).sort((a, b) => a.order - b.order)[0];
  return first === undefined ? null : { key: addOnPageAddress(first), ref: first.ref };
}
