// SPDX-License-Identifier: MIT
/**
 * Screen and URL, for every hosted surface.
 *
 * The apps route by STATE: a `View` union and a `SCREENS` record switched on
 * the store's view. Adminium serves `index.html` for any deep path under a
 * surface, so without this a reload lands on the home screen and no link to a
 * screen can be shared. The same mechanism serves a path-hosted surface, a
 * mapped domain and the dashboard's frame: one mechanism, three placements.
 *
 * `replaceState`, never `pushState`. Pushing would give the surface its own
 * history stack inside the dashboard's, so one Back press would walk the
 * frame's history instead of leaving the app. Un-embedded, a state-routed app
 * has no "back" to honour, so a history entry per screen gives a Back button
 * that seems to do nothing. The dashboard owns the real history entry.
 *
 * The app's nav and its store are passed in, never imported: every app's store
 * is its own module. The base Vite baked in (`import.meta.env.BASE_URL`) is
 * passed in as `bakedBase` too, because this module must run outside Vite.
 *
 * The nav TYPES live here and nowhere else in the kit, DOM-free, so the Vite
 * plugin can import them into a config that has no DOM lib.
 */

/** One navigable screen, as both the emitter and the runtime see it. */
export interface SurfaceNavEntry<View extends string = string> {
  /** Stable id. Also the sidebar item's key: never renamed casually. */
  id: string;
  /**
   * Path under the surface's base, WITHOUT a leading slash: `invoices`,
   * `orders/open`. Relative because the base differs per placement
   * (`/apps/clients/staff/` path-hosted, `/` on a mapped domain, `/a/clients/`
   * as the dashboard sees it), and only a relative path reads the same in all.
   */
  path: string;
  /** The app's own view id this path selects. */
  view: View;
  /** lucide icon NAME, kebab-case, never an imported component: the emitter runs in the Vite config. */
  icon?: string;
  /** Which side this screen belongs to. The emitter writes one file per side and filters on this. */
  side: 'staff' | 'customer';
  /** A lens within the side, deliberately not a permission. Renders as a separate sidebar item. */
  persona?: string;
  /**
   * The app's own right a reader must hold to be offered this row in
   * Adminium's sidebar, as a manifest role grants it (`table:@settings:update`,
   * or from Adminium 0.3.91 also a write of one column). An older Adminium
   * ignores it. The screen still opens by its address.
   */
  requires?: string;
}

/**
 * A screen reached by a path that carries ONE parameter: `pages/<address>`.
 *
 * A nav entry names a whole path, so a page at `pages/our-story` matches none,
 * or, given a `pages` entry, was rewritten to `pages` with its address dropped
 * and a reload lost the page. A parameter entry keeps the rest of the path as
 * the screen's own value, checked against `rest` (one segment, never a `/`),
 * and writes it back. It has no sidebar row, so `surface.json` never offers it.
 */
export interface SurfaceParamEntry<View extends string = string> {
  id: string;
  /** The path before the parameter, without slashes: `pages`. */
  path: string;
  view: View;
  side: 'staff' | 'customer';
  /** What the parameter may be (the whole segment, decoded). */
  rest: RegExp;
}

/** Everything the runtime needs to place itself. */
export interface UrlSyncOptions<View extends string> {
  nav: readonly SurfaceNavEntry<View>[];
  /** The build's side: only entries on this side are reachable. Null reaches both. */
  side: 'staff' | 'customer' | null;
  /**
   * The base the build baked in: the app passes `import.meta.env.BASE_URL`.
   * Read against the live pathname, never trusted on its own (`surfaceBase`).
   */
  bakedBase: string;
  /** Apply a view to the app's store, with a parameter entry's value. */
  go: (view: View, rest?: string) => void;
  /** Read the app's current view. */
  current: () => View;
  /** The screens a path with one parameter reaches (`pages/<address>`). */
  params?: readonly SurfaceParamEntry<View>[];
  /** The current screen's parameter, or null when it has none. */
  currentRest?: () => string | null;
  /** Told after every reflected change: the bridge's `navigate` hook. */
  onPath?: (path: string) => void;
}

/**
 * The surface's base path, read from where the page actually is.
 *
 * Vite bakes an ABSOLUTE base into the bundle (`--base=/apps/clients/staff/`),
 * and that string is the same in every build, including one Adminium serves
 * at `/` on a mapped domain, where it is WRONG. So the baked base is used only
 * when it is a prefix of the live pathname; an instance mount comes next; `/`
 * otherwise (the mapped-domain case).
 */
export function surfaceBase(pathname: string, bakedBase: string): string {
  const baked = bakedBase.endsWith('/') ? bakedBase : `${bakedBase}/`;
  if (baked !== '/' && (pathname === baked.slice(0, -1) || pathname.startsWith(baked))) {
    return baked;
  }
  const instance = instanceBase(baked, pathname);
  if (instance !== null) return instance;
  return '/';
}

/**
 * The base of an INSTANCE mount (the same app over a second database at
 * `/apps/<appKey>/<slug>/<side>/`), or null when this is not one.
 *
 * The baked base names the app and the side; the live pathname supplies the
 * slug between them. Without this the app would read `apps/clients/berlin/…`
 * as a path under `/` and navigate itself off its own mount. `staff` and
 * `customer` are refused as a slug: that is how the plain mount is spelled.
 */
export function instanceBase(bakedBase: string, pathname: string): string | null {
  const baked = bakedBase.split('/').filter((p) => p !== '');
  if (baked.length !== 3 || baked[0] !== 'apps') return null;
  const [, appKey, side] = baked;
  const parts = pathname.split('/').filter((p) => p !== '');
  if (parts.length < 4) return null;
  const [root, app, slug, foundSide] = parts;
  if (root !== 'apps' || app !== appKey || foundSide !== side) return null;
  if (slug === undefined || slug === 'staff' || slug === 'customer') return null;
  return `/apps/${appKey}/${slug}/${side}/`;
}

/** The path under the base, no leading slash. `""` at the base itself. */
export function pathUnderBase(pathname: string, base: string): string {
  if (!pathname.startsWith(base)) return '';
  return pathname.slice(base.length).replace(/^\/+|\/+$/g, '');
}

/**
 * The entry a path selects, or null.
 *
 * Longest match wins, so `orders/open` beats `orders`. An unknown path is null
 * rather than a guess: the app keeps the screen it booted with, which beats a
 * 404 the app has no route for.
 */
export function entryForPath<V extends string>(
  nav: readonly SurfaceNavEntry<V>[],
  path: string,
): SurfaceNavEntry<V> | null {
  let best: SurfaceNavEntry<V> | null = null;
  for (const entry of nav) {
    if (entry.path !== path && !path.startsWith(`${entry.path}/`)) continue;
    if (best === null || entry.path.length > best.path.length) best = entry;
  }
  return best;
}

/**
 * The parameter entry a path selects, with its value, or null: exactly
 * `<entry.path>/<one segment>`, the segment decoded and held to the entry's
 * rule. Anything deeper, empty or undecodable is no match.
 */
export function paramForPath<V extends string>(
  params: readonly SurfaceParamEntry<V>[],
  path: string,
): { entry: SurfaceParamEntry<V>; rest: string } | null {
  for (const entry of params) {
    if (!path.startsWith(`${entry.path}/`)) continue;
    const raw = path.slice(entry.path.length + 1);
    if (raw === '' || raw.includes('/')) continue;
    let rest: string;
    try {
      rest = decodeURIComponent(raw);
    } catch {
      continue;
    }
    if (entry.rest.test(rest)) return { entry, rest };
  }
  return null;
}

/** The path a parameter entry's screen reflects to, or null when the view has no parameter entry. */
export function pathForParam<V extends string>(
  params: readonly SurfaceParamEntry<V>[],
  view: V,
  rest: string | null,
): string | null {
  if (rest === null) return null;
  const entry = params.find((p) => p.view === view && p.rest.test(rest));
  return entry === undefined ? null : `${entry.path}/${encodeURIComponent(rest)}`;
}

/** The path a view reflects to, or null when the view is not navigable. */
export function pathForView<V extends string>(
  nav: readonly SurfaceNavEntry<V>[],
  view: V,
): string | null {
  return nav.find((entry) => entry.view === view)?.path ?? null;
}

export interface UrlSync {
  /** Apply a path (from the URL on boot, or from the host over the bridge). */
  applyPath: (path: string) => void;
  /** Reflect the app's current view into the URL. Idempotent. */
  reflect: () => void;
  /** The base this surface is being served under. */
  base: string;
  /**
   * Where the app is NOW, as a path under the base: what the host is told in
   * the `hello`, so a deep-loaded frame hands the dashboard its own URL
   * instead of being reset to the app's home screen.
   */
  path: () => string;
  /** Stop reflecting. */
  detach: () => void;
}

/**
 * Wire the two directions up and take the first reading.
 *
 * The store subscription stays the app's: it passes `current`, and calls
 * `reflect` from its own subscriber.
 */
export function attachUrlSync<V extends string>(opts: UrlSyncOptions<V>): UrlSync {
  const nav = opts.nav.filter((entry) => opts.side === null || entry.side === opts.side);
  const params = (opts.params ?? []).filter((entry) => opts.side === null || entry.side === opts.side);
  const base = surfaceBase(window.location.pathname, opts.bakedBase);
  let last: string | null = null;
  let live = true;

  /**
   * The one place the address bar is written, `replaceState` only. A write
   * that would give the URL already showing is skipped, so the boot call
   * (which applies the path taken FROM the URL) adds no history entry.
   */
  const write = (path: string): void => {
    last = path;
    const next = `${base}${path}${window.location.search}`;
    if (next === `${window.location.pathname}${window.location.search}`) return;
    window.history.replaceState(window.history.state, '', next);
  };

  /**
   * Apply a path that came from OUTSIDE: the URL on boot, or the host.
   *
   * It writes the URL as well as changing the screen. Embedded, the host's
   * `host:set` moves the app while the FRAME's own URL still points at the
   * previous screen, and the frame's URL is what a reload restores.
   *
   * It does NOT call `onPath`: the host asked for this move, and telling it
   * what it just said is a wasted round trip.
   */
  const applyPath = (path: string): void => {
    const param = paramForPath(params, path);
    if (param !== null) {
      write(`${param.entry.path}/${encodeURIComponent(param.rest)}`);
      opts.go(param.entry.view, param.rest);
      return;
    }
    const entry = entryForPath(nav, path);
    // An unknown path leaves the app where it is (see `entryForPath`).
    if (entry === null) return;
    write(entry.path);
    opts.go(entry.view);
  };

  /** Reflect a screen change the APP made, and tell the host about it. */
  const reflect = (): void => {
    if (!live) return;
    const view = opts.current();
    const path = pathForParam(params, view, opts.currentRest?.() ?? null) ?? pathForView(nav, view);
    // A view with no nav entry (a detail screen, an overlay) keeps the
    // section's path, which is what a reload should restore.
    if (path === null || path === last) return;
    write(path);
    opts.onPath?.(path);
  };

  const booted = pathUnderBase(window.location.pathname, base);
  applyPath(booted);

  return {
    applyPath,
    reflect,
    base,
    // `last` once a known path was applied or reflected; the raw boot path
    // otherwise, so an unknown deep link is reported as it arrived.
    path: () => last ?? booted,
    detach: () => {
      live = false;
    },
  };
}
