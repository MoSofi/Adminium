// SPDX-License-Identifier: MIT
/**
 * The staff config: what Adminium serves beside a hosted staff bundle
 * (`surface-config.json`), read once at boot.
 *
 * It says which database the app is in, its real table names, the venue's
 * zone and money, the app's settings, who is signed in and the token their
 * writes carry, so the screens need neither the dashboard's bootstrap nor its
 * connections list, which a screens-only person may not read.
 *
 * Every field is optional on the wire: an older Adminium, an unbound surface
 * and a person not signed in each leave some out. A missing field parses to
 * null or empty and never blocks boot.
 *
 * `kit` in this document is Adminium's own screen parts (`/assets/kit/`), not
 * this package.
 */
import { INSTALL_HEADER, isSameOriginPath } from './session.js';

/** What the staff config says, parsed. */
export interface StaffConfig {
  connectionId: string | null;
  /**
   * This install of the app. One app may be installed once per database, and
   * each install's sides are served their own config naming it; every call
   * says it back (`X-Adminium-Install`). Null from an Adminium older than
   * installs per database: then nothing is sent.
   */
  installId: string | null;
  /**
   * The install's address part: `''` for the first install, the slug for a
   * later one. On a mapped domain the path cannot say it. Null when the server
   * does not say.
   */
  slug: string | null;
  /** What the operator renamed the app to; null when they did not. */
  appName: string | null;
  /** The app's tables, short name to real name. */
  tables: Record<string, string>;
  settings: Record<string, unknown>;
  timezone: string | null;
  timezoneSource: string | null;
  serverTimezone: string | null;
  currency: string | null;
  /**
   * The server's clock when the config was answered (ISO): a screen keeps the
   * difference and builds "today" from it, never from the device's clock.
   */
  now: string | null;
  user: { id: string; name: string; email: string } | null;
  csrfToken: string | null;
  /**
   * A role this person holds needs a second factor they have not set up (Adminium 0.4.0-rc.17, an app role's
   * `secondFactor`): until they do, it opens these screens and grants nothing else. Send them to set one up
   * (`POST /api/v1/auth/2fa/enroll` with their password, then `/activate`). False from an earlier Adminium.
   */
  secondFactorNeeded: boolean;
  /**
   * The app's staff-bound browser keys this person may use, by purpose (a
   * kiosk's). A key opens nothing without this same person's sign-in beside
   * it, so it is a handle, not a credential.
   */
  publicKeys: Record<string, string>;
  /**
   * What this person may do with the app's tables (by short name) and the
   * app's roles they hold, so a screen can leave out a button whose write
   * would be refused. Null when the server does not say: then every button
   * shows, and the server refuses what it refuses.
   */
  access: StaffAccess | null;
  /**
   * The add-ons attached to this app and switched on, by key. Empty when none
   * is, or when the server does not say: then a feature that needs one stays off.
   */
  addOns: Record<string, StaffAddOn>;
  /** The app's tables (by short name) another installed app uses too, with those apps' keys. */
  sharedTables: Record<string, string[]>;
  /** The app's parts switched on or off for this install; null when the server does not say. */
  modules: Record<string, boolean> | null;
  /** The language this person chose in Adminium (BCP 47); null when none is known. */
  locale: string | null;
  dir: 'ltr' | 'rtl' | null;
  /** Their light or dark look; null when the server does not say. */
  theme: ThemePreference | null;
  /** Where Adminium's kit is, for the parts a screen draws with it; null when this server has none. */
  kit: StaffKit | null;
  /** Whether maps are on and where they come from; null when the server does not say. */
  maps: StaffMaps | null;
  /**
   * Whether the app takes payments, and what this person may do with them.
   * Null when the server does not say: an app that needs a firm answer writes
   * `config.payments ?? PAYMENTS_OFF`.
   */
  payments: StaffPayments | null;
  /**
   * The routes of this side that open again without a signal, and the tables
   * whose rows they may keep (the manifest's `offline`). Null when the side
   * says none, when the operator switched it off, and for a sign-in that is
   * not kept on its device: then nothing is kept (`openStaff`).
   */
  offline: StaffOffline | null;
}

export interface StaffOffline {
  /** Paths of this side; each covers what lies below it. */
  routes: string[];
  /** The app's tables, by their short names. */
  reads: string[];
  hours: number;
  rows: number;
}

export interface StaffPayments {
  /** Someone who manages payments switched the app on. */
  on: boolean;
  /** Customers can pay online right now. */
  online: boolean;
  /** This person is rehearsing. */
  test: boolean;
  /** They may give money back. */
  refund: boolean;
}

/** Payments as a screen reads them when the server says nothing: all off. */
export const PAYMENTS_OFF: Readonly<StaffPayments> = Object.freeze({ on: false, online: false, test: false, refund: false });

export interface StaffKit {
  /** The mount contract's number: a screen mounts only the one it was built for. */
  contract: number;
  /** The file to import, an absolute same-origin path. */
  entry: string;
  /** The kit's style sheets, same-origin paths, the one every part stands on first. */
  styles: string[];
}

export interface StaffMaps {
  enabled: boolean;
  /** The map server's address; null when maps use none. */
  server: string | null;
  /** Whether routes along roads may be asked. */
  routing: boolean;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface StaffAddOn {
  version: string | null;
  /** The settings the add-on marks for a browser (never a secret). */
  settings: Record<string, unknown>;
  /** Its own tables' real names here, by its short names; empty when the server does not say. */
  tables: Record<string, string>;
}

export type TableAction = 'read' | 'create' | 'update' | 'delete';

export interface StaffAccess {
  tables: Record<string, TableAction[]>;
  roles: { slug: string; name: string }[];
}

/** The top-level fields `parseStaffConfig` reads. */
export const PARSED_KEYS = [
  'connectionId',
  'installId',
  'slug',
  'appName',
  'tables',
  'settings',
  'timezone',
  'timezoneSource',
  'serverTimezone',
  'currency',
  'now',
  'user',
  'csrfToken',
  'secondFactorNeeded',
  'publicKeys',
  'access',
  'addOns',
  'sharedTables',
  'modules',
  'locale',
  'dir',
  'theme',
  'kit',
  'maps',
  'payments',
  'offline',
] as const satisfies readonly (keyof StaffConfig)[];

/**
 * The top-level fields the parser leaves to the app, which reads them from the
 * document in `onDocument`: the words people changed and the server's own
 * languages, which the app's words reader takes whole.
 */
export const PASSED_THROUGH_KEYS = ['translations', 'languages'] as const;

const ACTIONS: readonly TableAction[] = ['read', 'create', 'update', 'delete'];

/** A same-origin script or sheet path: one leading `/`, then nothing but a built file's alphabet. */
const KIT_SCRIPT = /^\/[A-Za-z0-9/_.-]+\.js$/;
const KIT_SHEET = /^\/[A-Za-z0-9/_.-]+\.css$/;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Only the non-empty string values of a map. */
function names(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record(value)).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''),
  );
}

function paymentsOf(value: unknown): StaffPayments | null {
  if (!isRecord(value)) return null;
  return { on: value.on === true, online: value.online === true, test: value.test === true, refund: value.refund === true };
}

/** `offline` only whole: a part of it that can't be read keeps nothing. */
function offlineOf(value: unknown): StaffOffline | null {
  if (!isRecord(value)) return null;
  const strings = (list: unknown): string[] => (Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string') : []);
  const { hours, rows } = value;
  const routes = strings(value.routes).filter((route) => route.startsWith('/') && !route.startsWith('//'));
  if (routes.length === 0 || typeof hours !== 'number' || typeof rows !== 'number' || !(hours > 0) || !(rows > 0)) return null;
  return { routes, reads: strings(value.reads), hours, rows };
}

/** `kit` only with a contract number and a same-origin script; its sheets only as same-origin paths. */
function kitOf(value: unknown): StaffKit | null {
  const k = record(value);
  const entry = text(k.entry);
  if (typeof k.contract !== 'number' || entry === null || !KIT_SCRIPT.test(entry) || entry.startsWith('//')) return null;
  // A list, or one name alone as the first kits wrote it.
  const named: unknown[] = Array.isArray(k.styles) ? k.styles : [k.styles];
  const styles = named.filter((sheet): sheet is string => typeof sheet === 'string' && KIT_SHEET.test(sheet) && !sheet.startsWith('//'));
  return { contract: k.contract, entry, styles };
}

function mapsOf(value: unknown): StaffMaps | null {
  if (!isRecord(value)) return null;
  return { enabled: value.enabled === true, server: text(value.server), routing: value.routing === true || text(value.routing) !== null };
}

function themeOf(value: unknown): ThemePreference | null {
  return value === 'system' || value === 'light' || value === 'dark' ? value : null;
}

function accessOf(value: unknown): StaffAccess | null {
  if (!isRecord(value)) return null;
  const tables: Record<string, TableAction[]> = {};
  for (const [ref, actions] of Object.entries(record(value.tables))) {
    if (!Array.isArray(actions)) continue;
    tables[ref] = ACTIONS.filter((action) => actions.includes(action));
  }
  const roles = (Array.isArray(value.roles) ? value.roles : []).flatMap((role) => {
    const r = record(role);
    const slug = text(r.slug);
    return slug === null ? [] : [{ slug, name: text(r.name) ?? slug }];
  });
  return { tables, roles };
}

/** The attached add-ons as the server lists them; anything else is dropped rather than guessed at. */
function addOnsOf(value: unknown): Record<string, StaffAddOn> {
  const out: Record<string, StaffAddOn> = {};
  for (const [key, entry] of Object.entries(record(value))) {
    if (!isRecord(entry)) continue;
    out[key] = { version: text(entry.version), settings: record(entry.settings), tables: names(entry.tables) };
  }
  return out;
}

function sharedTablesOf(value: unknown): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(record(value))
      .map(([ref, keys]) => [ref, Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string') : []] as const)
      .filter(([, keys]) => keys.length > 0),
  );
}

function modulesOf(value: unknown): Record<string, boolean> | null {
  if (!isRecord(value)) return null;
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'));
}

/** What `extend` is told beside the document: the base the config was asked at. */
export interface ExtendContext {
  base: string;
}

export interface ParseOptions<Extra extends object> {
  /**
   * Given the raw document before it is parsed: where an app hands the served
   * words to its words reader, or takes the operator's name for the app.
   */
  onDocument?: (doc: Record<string, unknown>) => void;
  /** Fields of the app's own, read from the same document, merged into the result. */
  extend?: (doc: Record<string, unknown>, context: ExtendContext) => Extra;
  /** The base the document was read at, for `extend`; `/` when not given. */
  base?: string;
}

/** The staff config in a served document; null when it is not an object. */
export function parseStaffConfig(doc: unknown): StaffConfig | null;
export function parseStaffConfig<Extra extends object>(doc: unknown, options: ParseOptions<Extra>): (StaffConfig & Extra) | null;
export function parseStaffConfig<Extra extends object>(doc: unknown, options: ParseOptions<Extra> = {}): (StaffConfig & Extra) | null {
  if (!isRecord(doc)) return null;
  options.onDocument?.(doc);
  const user = record(doc.user);
  const userId = text(user.id);
  const config: StaffConfig = {
    connectionId: text(doc.connectionId),
    installId: text(doc.installId),
    slug: typeof doc.slug === 'string' ? doc.slug : null,
    appName: text(doc.appName),
    tables: names(doc.tables),
    settings: record(doc.settings),
    timezone: text(doc.timezone),
    timezoneSource: text(doc.timezoneSource),
    serverTimezone: text(doc.serverTimezone),
    currency: text(doc.currency),
    now: text(doc.now),
    user: userId === null ? null : { id: userId, name: text(user.name) ?? '', email: text(user.email) ?? '' },
    // Empty on a document kept on the phone: it holds none, and says so (`offline/side.ts`).
    csrfToken: doc.csrfToken === '' ? '' : text(doc.csrfToken),
    secondFactorNeeded: doc.secondFactorNeeded === true,
    publicKeys: names(doc.publicKeys),
    access: accessOf(doc.access),
    addOns: addOnsOf(doc.addOns),
    sharedTables: sharedTablesOf(doc.sharedTables),
    modules: modulesOf(doc.modules),
    locale: text(doc.locale),
    dir: doc.dir === 'rtl' || doc.dir === 'ltr' ? doc.dir : null,
    theme: themeOf(doc.theme),
    kit: kitOf(doc.kit),
    maps: mapsOf(doc.maps),
    payments: paymentsOf(doc.payments),
    offline: offlineOf(doc.offline),
  };
  const extra = options.extend?.(doc, { base: options.base ?? '/' });
  return { ...config, ...extra } as StaffConfig & Extra;
}

/**
 * The served config document at `base` as it is, either side, or null when
 * none answers. An older server answers the path with the app's index page,
 * which is not JSON: that reads as none too. Only a path on this origin is
 * asked.
 */
export async function fetchSurfaceDocument(
  base: string,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<Record<string, unknown> | null> {
  if (!isSameOriginPath(base)) return null;
  const at = base.endsWith('/') ? base : `${base}/`;
  try {
    const res = await send(`${at}surface-config.json`, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return null;
    const doc: unknown = await res.json();
    return isRecord(doc) ? doc : null;
  } catch {
    return null;
  }
}

/**
 * Where to ask for the config document: the app's own mount, instance included.
 *
 * The baked base names the app and side (`/apps/clients/staff/`); an instance
 * inserts a slug before the side. A mapped domain serves the app at `/`, and
 * its config lives at `/` too: it is the only thing that can say which
 * instance the host is for, as the bundle never sees the domain map. Any other
 * baked base is kept.
 */
export function configBase(bakedBase: string, pathname: string): string {
  const baked = bakedBase.endsWith('/') ? bakedBase : `${bakedBase}/`;
  const b = baked.split('/').filter((p) => p !== '');
  if (b.length !== 3 || b[0] !== 'apps') return baked;
  const [, appKey, side] = b;
  const parts = pathname.split('/').filter((p) => p !== '');
  const [root, app, slug, foundSide] = parts;

  // The app's own mount, or a deep link under it.
  if (root === 'apps' && app === appKey && slug === side) return baked;

  // An instance mount: the slug sits before the side.
  if (
    parts.length >= 4 &&
    root === 'apps' &&
    app === appKey &&
    foundSide === side &&
    slug !== undefined &&
    slug !== 'staff' &&
    slug !== 'customer'
  ) {
    return `/apps/${appKey}/${slug}/${side}/`;
  }

  // A mapped domain.
  if (root !== 'apps') return '/';

  return baked;
}

export interface LoadStaffConfigOptions<Extra extends object> extends Omit<ParseOptions<Extra>, 'base'> {
  /** Whether this is a hosted staff build. Anything else asks nothing and answers null. */
  hosted: boolean;
  /**
   * The base the app was built with (`/apps/<key>/staff/`), or the config
   * base itself. Asked as it is unless `pathname` is given.
   */
  base: string;
  /**
   * The page's path (`location.pathname`): the config is asked at
   * `configBase(base, pathname)`, so a later install reads its own config, not
   * the first one's. `null` asks at `base` exactly (a test that names the base).
   */
  pathname: string | null;
  /** The sender; the global `fetch` when not given. */
  fetch?: typeof fetch;
}

/** The whole staff config, or null outside a hosted staff build or when none answers. */
export async function loadStaffConfig<Extra extends object = Record<never, never>>(
  options: LoadStaffConfigOptions<Extra>,
): Promise<(StaffConfig & Extra) | null> {
  if (!options.hosted) return null;
  const base = options.pathname === null ? options.base : configBase(options.base, options.pathname);
  const doc = await fetchSurfaceDocument(base, options.fetch);
  if (doc === null) return null;
  try {
    return parseStaffConfig<Extra>(doc, {
      base,
      ...(options.onDocument === undefined ? {} : { onDocument: options.onDocument }),
      ...(options.extend === undefined ? {} : { extend: options.extend }),
    });
  } catch {
    // An app's own reader that throws on an odd document must not stop the screens booting.
    return null;
  }
}

/**
 * A sender that says which install each call is from, for the calls that go
 * round the session transport (a file's bytes, a panel's code); the transport
 * says it itself. With no id (an Adminium older than installs per database)
 * the sender is unchanged.
 */
export function withInstall(send: typeof fetch, installId: string | null | undefined): typeof fetch {
  if (typeof installId !== 'string' || installId === '') return send;
  return (input, init) => {
    // A Request carries its own headers; init's win over them, as fetch does.
    const own = typeof Request !== 'undefined' && input instanceof Request ? headerRecord(input.headers) : {};
    return send(input, { ...init, headers: { ...own, ...headerRecord(init?.headers), [INSTALL_HEADER]: installId } });
  };
}

/** Headers as a plain record, whichever of the three shapes they came in. */
function headerRecord(headers: HeadersInit | undefined): Record<string, string> {
  if (headers === undefined) return {};
  if (headers instanceof Headers || Array.isArray(headers)) return Object.fromEntries(new Headers(headers).entries());
  return { ...headers };
}
