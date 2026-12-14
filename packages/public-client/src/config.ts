// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CUSTOMER SIDE'S CONFIG, written once (`@adminiumjs/public-client/config`):
 * where a customer page finds its server and its browser key.
 *
 * A hosted customer surface needs no key baked at build time: Adminium serves
 * `surface-config.json` beside the bundle, with the newest live key bound to
 * the app, so rotating a key is a reload, never a rebuild. The document is
 * exactly as public as the bundle that fetches it.
 *
 * The order, and why:
 *
 *   1. A baked base URL and key win outright. A standalone build bakes them,
 *      and an operator who pinned a key keeps exactly what they pinned.
 *   2. A hosted customer build fetches the document from its own mount,
 *      worked out from the build's base and the page's path (an instance and
 *      a mapped domain answer with their own keys). Never a relative fetch:
 *      that resolves against the page's URL, wrong on any deep screen.
 *   3. Neither: null, and the app draws its not-connected screen. Never a
 *      silent demo, and never a throw at boot.
 *
 * The app passes in what it baked (`import.meta.env` is the app's, not this
 * package's) and the checks for what only it knows the shape of (its looks,
 * its pages).
 */

import { readSurfaceConfig, surfaceOf, type ServedSurface } from './gate.js';

/** What the build baked in: both set, or the served document is asked. */
export interface BakedConnection {
  baseUrl?: string | undefined;
  publishableKey?: string | undefined;
}

/** The customer side's config, checked. `Look` and `Pages` are the app's own types. */
export interface CustomerConfig<Look = never, Pages = never> {
  /** Absolute origin to call, never empty once resolved. */
  baseUrl: string;
  publishableKey: string;
  /** The app's tables' real names by their short ones, when Adminium named them at install. */
  tables?: Record<string, string>;
  /** The app's other browser keys, by what they open (a shared link's own key). */
  publicKeys?: Record<string, string>;
  /** The add-ons on for this install, by key, each with the browser keys of its own (none when it has none). */
  addOns?: Record<string, { keys: Record<string, string> }>;
  /** Handed only to a staff member rehearsing the site in test mode: the token their writes carry. */
  rehearsal?: { csrfToken: string };
  /** The install's own skin package entry, as it came: the skin kit checks it before anything is drawn. */
  skin?: unknown;
  /** A built-in look a preview or throwaway server names for this page load, as the app's check read it. */
  look?: Look;
  /** Where the install's live Landing pages are read, as the app's check read them. */
  pages?: Pages;
  /** The customer surface the page was served for: who may open it, and whether it is open. */
  surface?: ServedSurface;
}

export interface CustomerConfigOptions<Look = never, Pages = never> {
  /** The build's baked base URL and key (`VITE_ADMINIUM_API_BASE_URL`, `VITE_ADMINIUM_PUBLISHABLE_KEY`). */
  baked: BakedConnection;
  /** Whether this is a hosted build's customer side: only that one asks for the document. */
  hosted: boolean;
  /** The build's own base (`import.meta.env.BASE_URL`, `/apps/<key>/customer/`). */
  base: string;
  /** The page's path, to find an instance or a mapped domain. Defaults to the page's own; none keeps `base`. */
  pathname?: string | undefined;
  /** What a served `baseUrl: ""` means. Defaults to the page's own origin. */
  origin?: string | undefined;
  /** Asked of the document after `?` (`pages=2`: name Landing pages in the site format). */
  query?: string | undefined;
  fetch?: typeof fetch | undefined;
  /** The app's check of the `look` entry: its own look, or null for one it does not have. */
  look?: ((value: unknown) => Look | null) | undefined;
  /** The app's check of the `pages` entry: where to read them, or null. */
  pages?: ((value: unknown) => Pages | null) | undefined;
  /** Hears the whole document once it is one, before the key is checked (the app's name, its served words). */
  onDocument?: ((doc: Readonly<Record<string, unknown>>) => void) | undefined;
}

/**
 * The customer config: the baked pair, else the served document for a hosted
 * customer build; `"closed"` for a surface Adminium closed with nothing to
 * serve (`503 SURFACE_CLOSED`, said, not a failure); null for anything else.
 */
export async function resolveCustomerConfig<Look = never, Pages = never>(
  opts: CustomerConfigOptions<Look, Pages>,
): Promise<CustomerConfig<Look, Pages> | 'closed' | null> {
  const { baseUrl: bakedUrl, publishableKey: bakedKey } = opts.baked;
  if (typeof bakedUrl === 'string' && bakedUrl !== '' && typeof bakedKey === 'string' && bakedKey !== '') {
    return { baseUrl: bakedUrl, publishableKey: bakedKey };
  }
  if (!opts.hosted) return null;

  const here = typeof location === 'undefined' ? null : location;
  const pathname = opts.pathname ?? here?.pathname;
  // The same customer bundle serves the app's mount and each instance's, and each answers with its own database's key.
  const base = pathname === undefined ? opts.base : configBase(opts.base, pathname);
  const query = opts.query === undefined || opts.query === '' ? '' : `?${opts.query}`;
  const doc = await readSurfaceConfig(`${base}surface-config.json${query}`, opts.fetch ?? globalThis.fetch.bind(globalThis));
  if (doc === null || doc === 'closed') return doc;
  try {
    opts.onDocument?.(doc);
    const key = doc.publishableKey;
    if (typeof key !== 'string' || key === '') return null;
    // `""` means this same origin, settled here once so no screen works it out again.
    const served = doc.baseUrl;
    const baseUrl = typeof served === 'string' && served !== '' ? served : (opts.origin ?? here?.origin);
    if (baseUrl === undefined || baseUrl === '') return null;
    const tables = namesOf(doc.tables);
    const publicKeys = namesOf(doc.publicKeys);
    const addOns = addOnsOf(doc.addOns);
    const rehearsal = doc.rehearsal as { csrfToken?: unknown } | null | undefined;
    const csrfToken = typeof rehearsal?.csrfToken === 'string' && rehearsal.csrfToken !== '' ? rehearsal.csrfToken : null;
    const skin = doc.skin;
    const look = opts.look === undefined ? null : opts.look(doc.look);
    const pages = opts.pages === undefined ? null : opts.pages(doc.pages);
    const surface = surfaceOf(doc.surface);
    return {
      baseUrl,
      publishableKey: key,
      ...(tables === null ? {} : { tables }),
      ...(publicKeys === null ? {} : { publicKeys }),
      ...(addOns === null ? {} : { addOns }),
      ...(csrfToken === null ? {} : { rehearsal: { csrfToken } }),
      ...(skin === undefined || skin === null ? {} : { skin }),
      ...(look === null ? {} : { look }),
      ...(pages === null ? {} : { pages }),
      ...(surface === null ? {} : { surface }),
    };
  } catch {
    // An app's own hook or check that threw: not configured, never a thrown boot.
    return null;
  }
}

/**
 * Where to ask for the config: the app's own mount, instance included.
 *
 * The baked base names the app and side (`/apps/pos/customer/`); an instance
 * inserts a slug before the side. A mapped domain serves the app at `/`, and
 * only its own `/surface-config.json` knows which instance the host is for.
 * The app kit's staff side carries the same function; both are held to
 * `test/fixtures/config-base-vectors.json`.
 */
function configBase(bakedBase: string, pathname: string): string {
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

  // A mapped domain: its config lives at its root, never at the baked `/apps/…` (that is the app's own database).
  if (root !== 'apps') return '/';

  return baked;
}

/** A map of names to non-empty strings (`tables`, `publicKeys`, an add-on's keys), or null; anything else is ignored. */
function namesOf(value: unknown): Record<string, string> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [short, real] of Object.entries(value as Record<string, unknown>)) {
    if (typeof real === 'string' && real !== '') out[short] = real;
  }
  return Object.keys(out).length === 0 ? null : out;
}

/** The add-ons the document lists, each with its own keys (none when it hands none), or null. */
function addOnsOf(value: unknown): Record<string, { keys: Record<string, string> }> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, { keys: Record<string, string> }> = {};
  for (const [key, addOn] of Object.entries(value as Record<string, unknown>)) {
    if (addOn === null || typeof addOn !== 'object') continue;
    out[key] = { keys: namesOf((addOn as { keys?: unknown }).keys) ?? {} };
  }
  return Object.keys(out).length === 0 ? null : out;
}
