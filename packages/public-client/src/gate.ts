// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CUSTOMER SURFACE'S GATE, written once (`@adminiumjs/public-client/gate`,
 * from Adminium 0.3.91).
 *
 * One install of an app can serve several customer surfaces: the shop's open
 * site, a site for signed-in customers, one for customers the shop invited.
 * They share one customer build; `surface-config.json` says which surface the
 * page was served for (`surface`), and Adminium holds its audience on every
 * request. The page only has to draw the right screen:
 *
 *   - closed (the owner switched the surface off, or its key was taken back):
 *     "This site is closed", with the legal pages;
 *   - sign in (a surface for signed-in customers, or for those the shop
 *     invited): the page's own sign-in, with a word of why;
 *   - not invited (signed in, but not on the surface's list): who is signed in
 *     (`client.signedInAs()`), a way to reach the shop, and a way to sign in
 *     with another address.
 *
 * What this module gives an app, so it draws only its screens:
 *
 *   - `readSurfaceConfig(url)`: the served config, `"closed"` for a surface
 *     Adminium closed with nothing to serve (`503 SURFACE_CLOSED`), or null;
 *     `surfaceOf(config.surface)` reads the surface entry.
 *   - `createGate()`: the gate the page is behind now, as a small store
 *     (`now`, `set`, `subscribe`; React's `useSyncExternalStore` reads it),
 *     and the ears every refusal reaches (`gate.ears`): hand
 *     `onSurfaceRefused: gate.refused` to `createPublicClient`, or wrap a
 *     fetch of the page's own with `listenForSurface(fetch, gate.ears)`.
 *   - `drawnView(view, gate, open, screens)`: the screen to draw, the one
 *     asked for or the gate's; `OPEN_PAST_GATE` is the usual list of the
 *     screens a gated page still draws (the legal pages; and the sign-in where
 *     the visitor may yet sign in).
 *   - `leaveForHome(home, path)`: the safe way to another surface's address,
 *     when a sign-in link (or its code) for that surface was used here and
 *     refused having spent nothing (`409 SURFACE_ELSEWHERE`).
 *
 * Apps that carry their own `gate.ts` keep working; this is the same, shared.
 * Browser; no dependency.
 */

/** Why Adminium keeps the customer surface from this visitor, as its public API refuses. */
export type Gate = 'sign-in' | 'not-member' | 'closed';

/** The customer surface the page was served for, as `surface-config.json` names it. */
export interface ServedSurface {
  /** Stable: `main` is the install's own surface. */
  id: string;
  /** The owner's name for it; null for `main`. */
  name: string | null;
  audience: 'open' | 'signed-in' | 'group';
  /** False while the owner has it switched off: only what every surface keeps open answers. */
  open: boolean;
  /** The host its mail links name, or null. */
  primary: string | null;
}

/** A surface id as Adminium writes one (`main`, `members`). */
const SURFACE_ID = /^[a-z][a-z0-9-]{0,31}$/;
const AUDIENCES: readonly ServedSurface['audience'][] = ['open', 'signed-in', 'group'];

/**
 * The config's `surface` entry, checked, or null for none or one the page
 * cannot read (it is then drawn as it always was: one surface, open to all).
 * Its name and host are the owner's, so only text is taken.
 */
export function surfaceOf(value: unknown): ServedSurface | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const { id, name, audience, open, primary } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !SURFACE_ID.test(id) || typeof open !== 'boolean') return null;
  if (typeof audience !== 'string' || !(AUDIENCES as readonly string[]).includes(audience)) return null;
  const words = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  return { id, name: words(name), audience: audience as ServedSurface['audience'], open, primary: words(primary) };
}

/** The gate a served surface puts the page behind before anything is asked: closed while it is switched off. */
export const gateOfSurface = (surface: ServedSurface | null): Gate | null => (surface !== null && !surface.open ? 'closed' : null);

/** The public API's refusals for a customer surface's own reason, and the gate each draws. */
export const SURFACE_REFUSALS: Readonly<Record<string, Gate>> = {
  SURFACE_SIGN_IN_REQUIRED: 'sign-in',
  SURFACE_NOT_MEMBER: 'not-member',
  SURFACE_CLOSED: 'closed',
};

/** The gate a refusal's code draws, or null for any other code. */
export const gateOfCode = (code: unknown): Gate | null => (typeof code === 'string' && Object.hasOwn(SURFACE_REFUSALS, code) ? (SURFACE_REFUSALS[code] ?? null) : null);

/** Whether an error (a `PublicApiError`, or anything with a `code`) is a refusal for the surface's own reason. */
export const isSurfaceRefusal = (error: unknown): boolean => gateOfCode((error as { code?: unknown } | null)?.code) !== null;

// ── the served config ────────────────────────────────────────────────────────

/**
 * Whether a reply is the config's answer for a surface Adminium closed with
 * nothing to serve (its key taken back, its host's surface gone):
 * `503 SURFACE_CLOSED`, said, not a failure.
 */
export async function isClosedAnswer(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try {
    const body = (await res.clone().json()) as { error?: { code?: unknown } } | null;
    return body?.error?.code === 'SURFACE_CLOSED';
  } catch {
    return false;
  }
}

/**
 * The served config (`<base>surface-config.json`, never from a cache: a key
 * rotated must land on reload), as the plain object it is; `"closed"` for a
 * surface Adminium closed with nothing to serve; null when there is none (a
 * network failure, an HTML fallback from a server that predates the route,
 * anything that is no object). The app reads its own fields from it.
 */
export async function readSurfaceConfig(url: string, fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)): Promise<Record<string, unknown> | 'closed' | null> {
  try {
    const res = await fetchImpl(url, { cache: 'no-store' });
    if (!res.ok) return (await isClosedAnswer(res)) ? 'closed' : null;
    const doc: unknown = await res.json();
    return doc !== null && typeof doc === 'object' && !Array.isArray(doc) ? (doc as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// ── what the page hears ──────────────────────────────────────────────────────

/** What the page hears of its surface from Adminium's answers. */
export interface SurfaceEars {
  /** A request refused for the surface's own reason. */
  refused(gate: Gate): void;
  /** A sign-in link (or its code) for another surface, refused here having spent nothing: that surface's address. */
  elsewhere?(home: string): void;
}

function addressOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

/**
 * A fetch that listens for what Adminium says of the surface: a refusal for the
 * surface's own reason, read from the answer itself (so it is heard whatever
 * reads the answer next), and the address a sign-in link for another surface
 * is refused with. The answer goes on untouched. For a page's own fetches; the
 * public client says the same through its `onSurfaceRefused` option.
 */
export function listenForSurface(base: typeof fetch, ears: SurfaceEars): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await base(input, init);
    try {
      if (res.status !== 401 && res.status !== 403 && res.status !== 409) return res;
      if (typeof res.clone !== 'function') return res;
      const body = (await res.clone().json()) as { error?: { code?: unknown; params?: { home?: unknown } } } | null;
      const code = body?.error?.code;
      if (res.status === 409) {
        const home = body?.error?.params?.home;
        if (code === 'SURFACE_ELSEWHERE' && typeof home === 'string' && home !== '' && /\/public\/claim\/link\/verify(?:[?#]|$)/.test(addressOf(input))) ears.elsewhere?.(home);
        return res;
      }
      const gate = gateOfCode(code);
      if (gate !== null) ears.refused(gate);
    } catch {
      // not an answer the page can read: whoever reads it next says what it was
    }
    return res;
  }) as typeof fetch;
}

// ── the screen drawn ─────────────────────────────────────────────────────────

/**
 * The screens a gated page still draws, by the usual names: the legal pages on
 * every surface; and where the visitor may yet sign in, the sign-in. An app
 * whose screens are named otherwise (or that keeps more open, such as a
 * "Cancel a contract" door every surface keeps) writes its own list.
 */
export const OPEN_PAST_GATE: Readonly<Record<Gate, readonly string[]>> = {
  closed: ['legal'],
  'sign-in': ['legal', 'signin'],
  'not-member': ['legal', 'signin'],
};

/**
 * The screen the page draws: the one asked for, or the gate's while the
 * visitor may not see it. Behind the sign-in gate that is the page's own
 * sign-in (`screens.signIn`, with a word of why); behind the others, the
 * gate's own screen (`screens.gate`).
 */
export function drawnView<V extends string>(
  view: V,
  gate: Gate | null,
  open: Readonly<Record<Gate, readonly string[]>> = OPEN_PAST_GATE,
  screens: { signIn: V; gate: V } = { signIn: 'signin' as V, gate: 'gate' as V },
): V {
  if (gate === null || open[gate].includes(view)) return view;
  return gate === 'sign-in' ? screens.signIn : screens.gate;
}

// ── the safe leave ───────────────────────────────────────────────────────────

/** The page's way to another surface's address: the browser's own navigation (a test stands in for it). */
export const leaving = {
  to: (url: string): void => window.location.assign(url),
};

/**
 * Go to another customer surface's address (`home`, as Adminium refused a
 * sign-in link or its code with it, having spent nothing), with `path` after
 * it (`c#<token>`, where the same link opens; a page where the same code is
 * typed): true when the page is leaving. An address that is no `http(s)` URL,
 * carries a user or password, or is the very place the page already is, is
 * stayed on. Pass Adminium's own answer (`PublicApiError.elsewhere.home`),
 * never an address typed or read from the page's own.
 */
export function leaveForHome(home: string | null | undefined, path = '', here: Pick<Location, 'origin' | 'pathname'> = window.location): boolean {
  if (typeof home !== 'string' || home === '') return false;
  let url: URL;
  try {
    url = new URL(home);
  } catch {
    return false;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username !== '' || url.password !== '') return false;
  const base = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  if (url.origin === here.origin && `${here.pathname}/`.startsWith(base)) return false;
  leaving.to(`${url.origin}${base}${path.replace(/^\/+/, '')}`);
  return true;
}

// ── the gate the page is behind now ──────────────────────────────────────────

export interface GateStore {
  /** The gate the page is behind, or null for none. */
  now: () => Gate | null;
  /** Put the page behind a gate (the config said so, or Adminium refused for the surface's reason), or take it away. */
  set: (gate: Gate | null) => void;
  /** Called on every move; returns the way to stop. */
  subscribe: (listener: () => void) => () => void;
  /**
   * A refusal heard: the gate moves to it, but closed is the last word
   * (nothing a visitor does opens a closed surface). Hand it to the public
   * client as `onSurfaceRefused`.
   */
  refused: (gate: Gate) => void;
  /** Where a sign-in link for another surface sends the page (set once the page knows the link's code). */
  whenElsewhere: (handler: ((home: string) => void) | null) => void;
  /** The ears for `listenForSurface`: `refused` above, and the handler `whenElsewhere` set. */
  ears: SurfaceEars;
}

/**
 * The gate as a small store, one per page. `useSyncExternalStore(gate.subscribe,
 * gate.now, () => null)` draws again when it moves.
 */
export function createGate(initial: Gate | null = null): GateStore {
  let current: Gate | null = initial;
  let onElsewhere: ((home: string) => void) | null = null;
  const listeners = new Set<() => void>();
  const set = (gate: Gate | null): void => {
    if (gate === current) return;
    current = gate;
    for (const listener of [...listeners]) listener();
  };
  const refused = (gate: Gate): void => {
    if (current !== 'closed') set(gate);
  };
  return {
    now: () => current,
    set,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refused,
    whenElsewhere: (handler) => {
      onElsewhere = handler;
    },
    ears: { refused, elsewhere: (home) => onElsewhere?.(home) },
  };
}
