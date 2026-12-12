// SPDX-License-Identifier: MIT
/**
 * A SHOP'S OWN SKIN PACKAGE, BOOTED: what every app's customer side does with
 * the `skin` entry of its served config, written once.
 *
 * `createSkinBoot(contract, options)` gives the app:
 *   - `boot(entry, reread)`: load the skin with the loader within its budget
 *     (checked against the contract, the CSS through the browser's own
 *     parser) or not at all, and apply it. `?skin=off` never loads one. An
 *     open tab asks again when it is shown (at most every five minutes): a
 *     skin taken away drops at once, a new one waits for the next screen.
 *   - `drop()`: the app's own look at once.
 *   - `useSkin()`, `getState()`, `subscribe()`: the loaded skin, as a small
 *     store (React's `useSyncExternalStore`; no store library).
 *   - `screenOf(view)`, `isRulesScreen(view)`: FAILING CLOSED. A view is free
 *     only when the app lists it in `free`; any view the contract doesn't
 *     list and the app doesn't call free is a rules screen.
 *   - `renderLink`: a skin's link as an anchor, a route id followed by the
 *     app's router, an address the app checked as it is.
 *   - `Provider`: gives every slot below the loaded skin, for this screen.
 *
 * Per app: the contract, the hosts, the icons, the router and the free list.
 *
 * Browser; React is the only peer it needs.
 */
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import type { SkinContract } from './contract.js';
import { applySkin, loadSkin, onVisibleAgain, skinChange, skinOff, type LoadedSkin, type LoadOptions } from './loader.js';
import type { SkinLinkProps } from './page-react.js';
import { HOST_OFF, skinPages, SkinProvider, type SkinRuntime } from './react.js';
import { screenKindOf, type ScreenKind } from './screens.js';

/** The app's own controls a skin may place, by host name: what each draws, or `HOST_OFF`. */
export type SkinHosts = Readonly<Record<string, () => ReactNode | typeof HOST_OFF>>;

export interface SkinBootState {
  /** The loaded skin, or null for the app's own look. */
  skin: LoadedSkin | null;
  /** A newer skin waits for the next screen. */
  newer: boolean;
}

export interface SkinBootOptions {
  /**
   * The app's own controls a skin may place: what each draws (or `HOST_OFF`).
   * Or a function that returns them, read when a screen is drawn, not when
   * the module loads: an app whose hosts need this boot's own result (a nav
   * host naming the skin's pages through it) passes `() => hosts` and has no
   * import cycle. From 0.3.91.
   */
  hosts: SkinHosts | (() => SkinHosts);
  /** The app's icon for a name. */
  icon: (name: string, className: string | undefined) => ReactNode;
  /** The views a skin may dress (by the contract's names). Every other view the contract doesn't list is a rules screen. */
  free: readonly string[];
  /** A view's name as the contract writes screens. Default: `camelCase` → `kebab-case`. */
  viewName?: (view: string) => string;
  /** The address of a route id, for the default link; null when it names nothing the app has. */
  href?: (route: string) => string | null;
  /** Follow a route id with the app's router (a plain click on a route link). */
  follow?: (route: string) => void;
  /** The app's own link drawing, instead of the default one. */
  renderLink?: (props: SkinLinkProps) => ReactNode;
  /** The attribute the app sets on `<html>` for a chosen theme. Default `data-theme`. */
  themeAttribute?: string;
  /** On rules screens, also hold the heading and display faces to the app's. Default true. */
  lockRulesHeadings?: boolean;
  /** Where the boot says why a skin was not drawn. Default `console.info`. */
  log?: (message: string, detail?: unknown) => void;
  /** What a newer skin does on the next screen. Default: reload the page. */
  onNewer?: () => void;
  /** Tests: the loader's options. */
  loadOptions?: LoadOptions;
  /** How often an open tab asks again, at most. Default five minutes. */
  rereadMs?: number;
}

export interface SkinBoot {
  contract: SkinContract;
  boot: (entry: unknown, reread?: () => Promise<unknown>) => Promise<void>;
  drop: () => void;
  getState: () => SkinBootState;
  subscribe: (listener: () => void) => () => void;
  useSkin: () => LoadedSkin | null;
  useNewer: () => boolean;
  /** The worn skin's own pages, by address with each one's title, below `Provider`. */
  usePages: () => readonly { address: string; title: string }[];
  screenOf: (view: string) => ScreenKind;
  isRulesScreen: (view: string) => boolean;
  renderLink: (props: SkinLinkProps) => ReactNode;
  Provider: (props: { view: string; language: string; words: (slot: string) => Readonly<Record<string, string>>; children: ReactNode }) => ReactNode;
}

/** `camelCase` → `kebab-case`, as contracts write screens. */
export const kebabView = (view: string): string => view.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const plainClick = (e: MouseEvent): boolean => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

export function createSkinBoot(contract: SkinContract, options: SkinBootOptions): SkinBoot {
  let state: SkinBootState = { skin: null, newer: false };
  const listeners = new Set<() => void>();
  const setState = (next: Partial<SkinBootState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const getState = () => state;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  let takeOff: (() => void) | null = null;
  let stopWatching: (() => void) | null = null;
  const log = options.log ?? ((message: string, detail?: unknown) => console.info(message, detail ?? ''));
  const viewName = options.viewName ?? kebabView;

  const drop = () => {
    takeOff?.();
    takeOff = null;
    setState({ skin: null, newer: false });
  };

  const boot = async (entry: unknown, reread?: () => Promise<unknown>) => {
    if (entry === undefined || entry === null || skinOff()) return;
    const outcome = await loadSkin(entry, contract, options.loadOptions);
    if (outcome.loaded === null) {
      // Said to whoever opens the console; a shopper sees the app's own look.
      log(`[skin] the app's own look: ${outcome.reason}`, outcome.problems ?? outcome.css);
      return;
    }
    if (outcome.loaded.report.css.length > 0) log("[skin] left out of the skin's CSS:", outcome.loaded.report.css);
    takeOff?.();
    takeOff = applySkin(outcome.loaded, { themeAttribute: options.themeAttribute ?? 'data-theme', contract, lockRulesHeadings: options.lockRulesHeadings ?? true });
    setState({ skin: outcome.loaded, newer: false });
    if (reread !== undefined && stopWatching === null) {
      stopWatching = onVisibleAgain(() => {
        void reread().then(
          (next) => {
            const change = skinChange(state.skin?.config ?? null, next);
            if (change === 'removed') drop();
            else if (change === 'changed') setState({ newer: true });
          },
          () => undefined,
        );
      }, options.rereadMs);
    }
  };

  const screenOf = (view: string): ScreenKind => screenKindOf(contract, viewName(view), options.free);
  const isRulesScreen = (view: string): boolean => screenOf(view) !== 'free';

  const renderLink =
    options.renderLink ??
    (({ to, external, className, label, children }: SkinLinkProps): ReactNode => {
      if (external || to.startsWith('#')) {
        return (
          <a href={to} className={className} aria-label={label} {...(external ? { rel: 'noopener noreferrer' } : {})}>
            {children}
          </a>
        );
      }
      const href = options.href?.(to) ?? null;
      return (
        <a
          {...(href === null ? {} : { href })}
          className={className}
          aria-label={label}
          onClick={(e) => {
            if (href === null || options.follow === undefined || !plainClick(e)) return;
            e.preventDefault();
            options.follow(to);
          }}
        >
          {children}
        </a>
      );
    });

  const useBootState = <T,>(pick: (s: SkinBootState) => T): T => pick(useSyncExternalStore(subscribe, getState, getState));
  const PagesContext = createContext<readonly { address: string; title: string }[]>([]);

  function Provider({ view, language, words, children }: { view: string; language: string; words: (slot: string) => Readonly<Record<string, string>>; children: ReactNode }): ReactNode {
    const skin = useBootState((s) => s.skin);
    const newer = useBootState((s) => s.newer);
    // A newer skin is taken on the next screen, never in the middle of one.
    useEffect(() => {
      if (newer) (options.onNewer ?? (() => globalThis.location.reload()))();
    }, [view]);
    const runtime = useMemo<SkinRuntime | null>(
      () =>
        skin === null
          ? null
          : {
              skin: skin.skin,
              contract,
              base: skin.config.base,
              language,
              screen: screenOf(view),
              words,
              renderLink,
              renderIcon: options.icon,
              hosts: typeof options.hosts === 'function' ? options.hosts() : options.hosts,
            },
      [skin, view, words, language],
    );
    const pages = useMemo(() => skinPages(runtime), [runtime]);
    return (
      <SkinProvider runtime={runtime} viewKey={view}>
        <PagesContext.Provider value={pages}>{children}</PagesContext.Provider>
      </SkinProvider>
    );
  }

  return {
    contract,
    boot,
    drop,
    getState,
    subscribe,
    useSkin: () => useBootState((s) => s.skin),
    useNewer: () => useBootState((s) => s.newer),
    usePages: () => useContext(PagesContext),
    screenOf,
    isRulesScreen,
    renderLink,
    Provider,
  };
}

export { HOST_OFF };
