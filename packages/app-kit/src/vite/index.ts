// SPDX-License-Identifier: MIT
/**
 * The Vite plugin every app's `vite.config.ts` uses: the build flags, the
 * hosted dev proxy, and the two files a build writes beside `index.html`
 * (`surface.json` for Adminium's sidebar, `demo.json` for the website's card).
 *
 * Typed STRUCTURALLY, with no import from `vite`, at run time or in the types:
 * some apps carry a second Vite under vitest, and `tsc -b` refuses a plugin
 * typed by the other copy. The config is also typechecked with no DOM lib, so
 * nothing here reaches a browser type.
 *
 *   plugins: [react(), adminiumApp({ emit: { surface: { … }, demo: { … } } })]
 *
 * The app keeps no `define` of its own: the plugin refuses one that names a
 * flag it defines, since Vite's merge would quietly pick a winner.
 */
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { DEMO_JSON_VERSION, DEMO_LOCALES, type DemoFrame, type DemoLabels } from '../demo/demo-types.js';
import type { DemoDocument } from '../demo/index.js';
import type { SurfaceNavEntry } from '../url.js';

type Env = Readonly<Record<string, string | undefined>>;

// ── build flags ──────────────────────────────────────────────────────────────

/** The three flags every app's `src/surface.ts` reads. */
export const ADMINIUM_FLAGS = [
  'VITE_ADMINIUM_SURFACE_SIDE',
  'VITE_ADMINIUM_API_BASE_URL',
  'VITE_ADMINIUM_PUBLISHABLE_KEY',
] as const;

/** Where a hosted build's flags always read `""`, whatever the machine says. */
const NEVER_IN_A_HOSTED_BUILD: readonly string[] = ['VITE_ADMINIUM_API_BASE_URL', 'VITE_ADMINIUM_PUBLISHABLE_KEY'];

export interface FlagOptions {
  /**
   * The app's own flags (`VITE_ADMINIUM_LINK_KEY`, `VITE_ADMINIUM_ORDER_KEY`).
   * Each is blanked in a hosted build unless named in `hostedFlags`.
   */
  flags?: readonly string[];
  /**
   * Of `flags`, the ones a hosted build keeps: only a flag that is no address
   * and no key. The API base and the publishable key can never be kept.
   */
  hostedFlags?: readonly string[];
}

/**
 * The `define` block: every flag, ALWAYS, even when unset.
 *
 * Vite replaces `import.meta.env` with an object holding only the variables it
 * loaded, so an UNSET one compiles to a property lookup no minifier folds, and
 * code meant for one build ships in another (the demo bundle once carried the
 * whole session transport this way). A `define` always emits a literal, so
 * absence becomes `""` and the flags fold. It matches on expression text, so
 * the app reads each flag with dot access, never brackets, and never inside a
 * `Boolean(...)` call, which Rollup will not fold.
 *
 * A HOSTED build (the side flag set) takes no address and no key from the
 * machine that built it: Adminium tells the page those at run time, and a
 * developer's `.env` or shell must never end up in a released bundle.
 */
export function buildDefine(env: Env, opts: FlagOptions = {}): Record<string, string> {
  const own = opts.flags ?? [];
  const kept = opts.hostedFlags ?? [];
  const names: string[] = [...ADMINIUM_FLAGS];
  for (const name of own) {
    if (!/^VITE_[A-Z0-9_]+$/.test(name)) throw new Error(`adminiumApp: "${name}" is not a build flag (VITE_ and capitals).`);
    if (names.includes(name)) throw new Error(`adminiumApp: the flag "${name}" is named twice.`);
    names.push(name);
  }
  for (const name of kept) {
    if (!own.includes(name)) throw new Error(`adminiumApp: hostedFlags names "${name}", which is not one of the app's flags.`);
  }
  const hosted = (env['VITE_ADMINIUM_SURFACE_SIDE'] ?? '') !== '';
  const blank = (name: string): boolean =>
    NEVER_IN_A_HOSTED_BUILD.includes(name) || (own.includes(name) && !kept.includes(name));
  return Object.fromEntries(
    names.map((name) => [`import.meta.env.${name}`, JSON.stringify(hosted && blank(name) ? '' : (env[name] ?? ''))]),
  );
}

// ── the hosted dev loop ──────────────────────────────────────────────────────

export interface ProxyRule {
  target: string;
  changeOrigin: false;
}

export interface DevProxyOptions {
  /** Also proxy a side's `surface-config.json`, for `vite --base=/apps/<key>/<side>/`. */
  surfaceConfig?: boolean;
  /** The variable naming the local Adminium. Default `ADMINIUM_DEV_API`. */
  targetEnv?: string;
}

/** Where the dev proxy sends requests when the variable is unset. */
export const DEFAULT_DEV_API = 'http://127.0.0.1:4600';

/** The surface-config path a hosted side reads beside its index. */
const SURFACE_CONFIG_PATH = '^/apps/[^/]+/(staff|customer)/surface-config\\.json$';

/**
 * The dev server's proxy: `/api` back to a local Adminium, so `vite dev`
 * serves the screens with hot reload while the session and the data come from
 * the real server. `false` gives none.
 *
 * `changeOrigin: false` IS the mechanism. Adminium's CSRF check derives the
 * expected origin from the request's own `Host`; `changeOrigin: true` rewrites
 * Host to the target and 403s every write. The session cookie crosses the port
 * because cookies ignore ports, so one sign-in on Adminium's origin serves both.
 */
export function devProxy(env: Env, opts: DevProxyOptions | false = {}): Record<string, ProxyRule> | null {
  if (opts === false) return null;
  const target = env[opts.targetEnv ?? 'ADMINIUM_DEV_API'] ?? DEFAULT_DEV_API;
  const rule = (): ProxyRule => ({ target, changeOrigin: false });
  return {
    '/api': rule(),
    ...(opts.surfaceConfig === true ? { [SURFACE_CONFIG_PATH]: rule() } : {}),
  };
}

// ── surface.json ─────────────────────────────────────────────────────────────

/** Bumped when the SHAPE changes. Adminium refuses a version it cannot read. */
export const SURFACE_JSON_VERSION = 1;

export interface SurfaceJsonNavItem {
  id: string;
  path: string;
  icon?: string;
  persona?: string;
  /** The app's own right a reader must hold to be offered the row (`SurfaceNavEntry.requires`). */
  requires?: string;
  /** BCP-47 tag to label. Every locale the app ships. */
  labels: Record<string, string>;
}

export interface SurfaceJson {
  v: number;
  appKey: string;
  side: 'staff' | 'customer';
  /** The app's own name, per locale: the sidebar section heading. */
  appLabels: Record<string, string>;
  nav: SurfaceJsonNavItem[];
}

export interface SurfaceEmitOptions<View extends string = string> {
  /** The marketplace key: the `/apps/<key>/` segment, not the repo name. */
  appKey: string;
  nav: readonly (SurfaceNavEntry<View> & { labelKey: string })[];
  /** Message key whose value names the app in the sidebar. */
  appLabelKey: string;
  /** `{ 'en-US': { key: string, … }, … }`: the app's own flattened bundles. */
  messages: Record<string, Record<string, string>>;
}

/**
 * `surface.json`, as a pure function so a test can assert it without a build.
 *
 * The file is emitted from the same nav the runtime routes with, so the
 * sidebar and the app cannot disagree. Labels ship in every locale the app
 * has: the server picks one per session. A missing translation THROWS rather
 * than falling back to English: a sidebar row in the wrong language is the
 * kind of bug nobody reports.
 */
export function buildSurfaceJson<View extends string>(
  side: 'staff' | 'customer',
  opts: SurfaceEmitOptions<View>,
): SurfaceJson {
  const locales = Object.keys(opts.messages);
  const lookup = (key: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const locale of locales) {
      const value = opts.messages[locale]?.[key];
      if (value === undefined || value === '') {
        throw new Error(
          `surface.json: no ${locale} string for "${key}" — surface-nav.ts names a message key ` +
            'the bundles do not carry.',
        );
      }
      out[locale] = value;
    }
    return out;
  };

  const nav = opts.nav
    .filter((entry) => entry.side === side)
    .map((entry) => {
      if (entry.path.startsWith('/')) {
        // Relative, always: the base differs per placement.
        throw new Error(`surface.json: nav path "${entry.path}" must not start with "/"`);
      }
      return {
        id: entry.id,
        path: entry.path,
        ...(entry.icon === undefined ? {} : { icon: entry.icon }),
        ...(entry.persona === undefined ? {} : { persona: entry.persona }),
        ...(entry.requires === undefined ? {} : { requires: entry.requires }),
        labels: lookup(entry.labelKey),
      };
    });

  return {
    v: SURFACE_JSON_VERSION,
    appKey: opts.appKey,
    side,
    appLabels: lookup(opts.appLabelKey),
    nav,
  };
}

// ── demo.json ────────────────────────────────────────────────────────────────

interface Labelled {
  id: string;
  labelKey: string;
}

export interface DemoEmitOptions {
  /** The marketplace key (`pos`). */
  appKey: string;
  /** The folder under `/demo/` (`point-of-sale`). */
  dir: string;
  frames: DemoFrame[];
  screens: (Labelled & {
    view: string;
    icon: string;
    side?: 'staff' | 'customer';
    persona?: string;
    shortcuts?: (Labelled & { icon: string })[];
  })[];
  /** `who`: one line under the persona's name ("A manager of six"), in all eight languages. */
  personas?: (Labelled & { icon?: string; who?: { labelKey: string } })[];
  modes?: { id: string; options: Labelled[] }[];
  toggles?: 'online'[];
  /** `reset: { labelKey }` names the reset the app's way; `true` leaves it to the card. */
  clock?: { advance: (Labelled & { icon?: string })[]; reset: boolean | { labelKey: string } };
  addOns?: { key: string; labelKey: string }[];
  /** One line the card prints under its header, in all eight languages. */
  note?: { labelKey: string };
  /** `{ 'en-US': { key: string, … }, … }`: the app's flattened bundles, all eight. */
  messages: Record<string, Record<string, string>>;
}

/**
 * `demo.json`, what the website's demo card offers for this app, as a pure
 * function. Emitted from the app's own declaration, never written by hand, so
 * the card and the app cannot drift. A missing label THROWS. An app that
 * declares no `note`, `who` or step icon gets the same document as before.
 */
export function buildDemoJson(opts: DemoEmitOptions): DemoDocument {
  for (const locale of DEMO_LOCALES) {
    if (opts.messages[locale] === undefined) {
      throw new Error(`demo.json: the app ships no ${locale} messages, and the card speaks all eight languages.`);
    }
  }
  const labels = (key: string): DemoLabels => {
    const out: DemoLabels = {};
    for (const locale of DEMO_LOCALES) {
      const value = opts.messages[locale]?.[key];
      if (value === undefined || value === '') {
        throw new Error(`demo.json: no ${locale} string for "${key}" — the demo declaration names a key the bundles do not carry.`);
      }
      out[locale] = value;
    }
    return out;
  };
  const choice = (item: Labelled) => ({ id: item.id, labels: labels(item.labelKey) });

  return {
    v: DEMO_JSON_VERSION,
    appKey: opts.appKey,
    base: `/demo/${opts.dir}/app/`,
    frames: [...opts.frames],
    screens: opts.screens.map((screen) => ({
      id: screen.id,
      view: screen.view,
      icon: screen.icon,
      ...(screen.side === undefined ? {} : { side: screen.side }),
      ...(screen.persona === undefined ? {} : { persona: screen.persona }),
      labels: labels(screen.labelKey),
      ...(screen.shortcuts === undefined
        ? {}
        : { shortcuts: screen.shortcuts.map((s) => ({ id: s.id, icon: s.icon, labels: labels(s.labelKey) })) }),
    })),
    ...(opts.personas === undefined
      ? {}
      : {
          personas: opts.personas.map((p) => ({
            id: p.id,
            ...(p.icon === undefined ? {} : { icon: p.icon }),
            labels: labels(p.labelKey),
            ...(p.who === undefined ? {} : { who: { labels: labels(p.who.labelKey) } }),
          })),
        }),
    ...(opts.modes === undefined ? {} : { modes: opts.modes.map((m) => ({ id: m.id, options: m.options.map(choice) })) }),
    ...(opts.toggles === undefined ? {} : { toggles: [...opts.toggles] }),
    ...(opts.clock === undefined
      ? {}
      : {
          clock: {
            advance: opts.clock.advance.map((step) => ({ ...choice(step), ...(step.icon === undefined ? {} : { icon: step.icon }) })),
            reset: typeof opts.clock.reset === 'boolean' ? opts.clock.reset : { labels: labels(opts.clock.reset.labelKey) },
          },
        }),
    ...(opts.addOns === undefined ? {} : { addOns: opts.addOns.map((a) => ({ key: a.key, labels: labels(a.labelKey) })) }),
    ...(opts.note === undefined ? {} : { note: { labels: labels(opts.note.labelKey) } }),
  };
}

// ── the plugins ──────────────────────────────────────────────────────────────

/** The part of Vite's resolved config the emitters read. */
export interface ResolvedConfigLike {
  root: string;
  base: string;
  build: { outDir: string };
}

/** A plugin that writes a file beside `index.html`, build only. */
export interface EmitPlugin {
  name: string;
  apply: 'build';
  configResolved: (config: ResolvedConfigLike) => void;
  writeBundle: () => void;
}

/** The part of the app's own config the flags plugin checks. */
export interface UserConfigLike {
  define?: Record<string, unknown>;
  server?: { proxy?: Record<string, unknown> };
}

export interface ConfigPart {
  define: Record<string, string>;
  server?: { proxy: Record<string, ProxyRule> };
}

/** The plugin that adds the flags and the dev proxy to the app's config. */
export interface ConfigPlugin {
  name: string;
  config: (config: UserConfigLike) => ConfigPart;
}

export type AdminiumPlugin = ConfigPlugin | EmitPlugin;

/** Where the side is read from at build time; the shell's environment unless a test passes one. */
export interface EnvOption {
  env?: Env;
}

const sideOf = (env: Env): 'staff' | 'customer' | null => {
  const raw = env['VITE_ADMINIUM_SURFACE_SIDE'];
  return raw === 'staff' || raw === 'customer' ? raw : null;
};

/**
 * `surface.json` beside `index.html`, on surface builds only.
 *
 * `writeBundle`, not `generateBundle`: the file is a sibling of `index.html`,
 * not a hashed asset, and `outDir` is where it lands whatever `base` says. A
 * build with no side is a demo or standalone build and writes NOTHING, so
 * those artifacts stay byte-identical.
 */
export function surfaceJsonPlugin<View extends string>(
  opts: SurfaceEmitOptions<View>,
  { env }: EnvOption = {},
): EmitPlugin {
  let dir = '';
  return {
    name: 'adminium:surface-json',
    apply: 'build',
    configResolved: (config) => {
      // From Vite's own config: `--outDir` is already on the command line.
      dir = resolve(config.root, config.build.outDir);
    },
    writeBundle: () => {
      const side = sideOf(env ?? process.env);
      if (side === null) return;
      const target = join(dir, 'surface.json');
      writeFileSync(target, `${JSON.stringify(buildSurfaceJson(side, opts), null, 2)}\n`, 'utf8');
      console.info(`[adminium] wrote ${target}`);
    },
  };
}

/**
 * `demo.json` beside the demo build's `index.html`, and only there.
 *
 * The demo build is the one whose base is `/demo/<dir>/app/`. Every other
 * build writes nothing. A base under `/demo/` that is not exactly this app's is
 * a misconfigured `build:demo`, and fails the build rather than emitting a
 * file the website would refuse.
 */
export function demoJsonPlugin(opts: DemoEmitOptions, { env }: EnvOption = {}): EmitPlugin {
  const expected = `/demo/${opts.dir}/app/`;
  let dir = '';
  let base = '';
  return {
    name: 'adminium:demo-json',
    apply: 'build',
    configResolved: (config) => {
      dir = resolve(config.root, config.build.outDir);
      base = config.base;
    },
    writeBundle: () => {
      const side = (env ?? process.env)['VITE_ADMINIUM_SURFACE_SIDE'] ?? '';
      if (side !== '' || !base.startsWith('/demo/')) return;
      if (base !== expected) {
        throw new Error(`demo.json: the demo build's base is "${base}", but this app's demo lives at "${expected}".`);
      }
      const target = join(dir, 'demo.json');
      writeFileSync(target, `${JSON.stringify(buildDemoJson(opts), null, 2)}\n`, 'utf8');
      console.info(`[adminium] wrote ${target}`);
    },
  };
}

export interface AdminiumAppOptions<View extends string = string> extends FlagOptions, EnvOption {
  /** The dev proxy: `/api` to `ADMINIUM_DEV_API` unless told otherwise; `false` for none. */
  proxy?: DevProxyOptions | false;
  /** The files the build writes: `surface.json` from the nav, `demo.json` from the card. */
  emit?: {
    surface?: SurfaceEmitOptions<View>;
    demo?: DemoEmitOptions;
  };
}

/**
 * The app's plugins, as one entry in `plugins` (Vite flattens the array).
 *
 * The flags and the proxy are read once, when the config loads; the emitters
 * read the side when the bundle is written.
 */
export function adminiumApp<View extends string = string>(opts: AdminiumAppOptions<View> = {}): AdminiumPlugin[] {
  const env = opts.env ?? process.env;
  const define = buildDefine(env, {
    ...(opts.flags === undefined ? {} : { flags: opts.flags }),
    ...(opts.hostedFlags === undefined ? {} : { hostedFlags: opts.hostedFlags }),
  });
  const proxy = devProxy(env, opts.proxy ?? {});
  const envOption: EnvOption = opts.env === undefined ? {} : { env: opts.env };

  const plugins: AdminiumPlugin[] = [
    {
      name: 'adminium:app',
      config: (user) => {
        const clash = Object.keys(define).filter((key) => user.define !== undefined && key in user.define);
        if (clash.length > 0) {
          throw new Error(
            `adminiumApp: vite.config.ts defines ${clash.join(', ')} itself. Drop it: adminiumApp() defines every ` +
              'flag, and blanks the address and keys in a hosted build.',
          );
        }
        const own = user.server?.proxy ?? {};
        const taken = proxy === null ? [] : Object.keys(proxy).filter((path) => path in own);
        if (taken.length > 0) {
          throw new Error(
            `adminiumApp: vite.config.ts proxies ${taken.join(', ')} itself, and Vite would let the plugin's rule win. ` +
              'Drop it and pass adminiumApp({ proxy: { ... } }), or adminiumApp({ proxy: false }) to keep your own.',
          );
        }
        return { define, ...(proxy === null ? {} : { server: { proxy } }) };
      },
    },
  ];
  if (opts.emit?.surface !== undefined) plugins.push(surfaceJsonPlugin(opts.emit.surface, envOption));
  if (opts.emit?.demo !== undefined) plugins.push(demoJsonPlugin(opts.emit.demo, envOption));
  return plugins;
}
