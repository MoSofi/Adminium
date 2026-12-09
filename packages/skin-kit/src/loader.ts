// SPDX-License-Identifier: MIT
/**
 * THE LOADER: what a shop does with the `skin` entry of its served config
 *.
 *
 *  1. `?skin=off`, a demo build, or a browser without what the filter needs:
 *     no skin, the shop's own look.
 *  2. Within 2.5 s of the config: fetch `skin.json` and every CSS file with
 *     their integrity, check `skin.json` against the app's contract (the same
 *     function the engine ran), and filter the CSS through the browser's own
 *     parser. Past the budget, or on any failure: the shop's own look, and it
 *     never swaps in later.
 *  3. Apply: the tokens onto `:root[data-kit-skin]` per theme, the derived
 *     ones computed, the filtered sheet adopted. The faces load after, with
 *     `display: swap`; a face that fails is not a skin failure.
 *
 * Browser only.
 */
import { browserCanSkin, buildSheet, filterSlotCss, type Dropped, type KeptRule } from './css.js';
import type { SkinContract } from './contract.js';
import { lockedFace } from './locks.js';
import { deriveTheme, RADIUS_BLOCK_DERIVED, type ResolvedTokens } from './tokens.js';
import { validateSkin, type SkinPackage, type SkinProblem } from './validate.js';

export { groundOf, HOST_MIN_PX, HOST_TEXT_CONTRAST, hostReadable, hostReadings, parseCssColor, wordsRead } from './reads.js';

/** The `skin` entry the engine puts in a shop's served config. */
export interface SkinConfig {
  key: string;
  version: string;
  contract: string;
  kit: string;
  /** Where its files are served, on this origin: `/apps/<key>/[<slug>/]customer/_skin/<pin>/`. */
  base: string;
  /** Every file but skin.json, with its integrity. */
  files: Readonly<Record<string, string>>;
  data: { path: string; integrity: string };
  /** The skin's own name (skin.json's `name`), so a Skin pane can say what is worn without fetching it. */
  name?: string;
  /**
   * `server`: the server's admin chose this skin for every install of the app
   * (Studio's every-install switch); an app's own Skin pane says so rather than
   * offering its own picker as if it decided.
   */
  set?: 'server';
}

/** The loading budget, from the config. */
export const SKIN_BUDGET_MS = 2500;

export interface LoadedSkin {
  config: SkinConfig;
  skin: SkinPackage;
  tokens: ResolvedTokens;
  sheet: CSSStyleSheet;
  /** What the filter and the checks left out, with why. */
  report: { css: Dropped[]; problems: SkinProblem[] };
}

export type LoadOutcome = { loaded: LoadedSkin } | { loaded: null; reason: string; problems?: SkinProblem[]; css?: Dropped[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether the address asks for the shop without its skin. */
export function skinOff(search: string = globalThis.location?.search ?? ''): boolean {
  return new URLSearchParams(search).get('skin') === 'off';
}

/** The config's `skin` entry, read strictly; null when absent or not well-formed. */
export function readSkinConfig(value: unknown, origin: string = globalThis.location?.origin ?? ''): SkinConfig | null {
  if (!isRecord(value)) return null;
  const { key, version, contract, kit, base, files, data } = value;
  if (typeof key !== 'string' || typeof version !== 'string' || typeof contract !== 'string' || typeof kit !== 'string' || typeof base !== 'string') return null;
  if (!isRecord(files) || !isRecord(data) || typeof data['path'] !== 'string' || typeof data['integrity'] !== 'string') return null;
  // Same origin, in a skin folder: under an app's customer mount, or at the root of a shop's own domain.
  let url: URL;
  try {
    url = new URL(base, origin === '' ? 'http://localhost' : origin);
  } catch {
    return null;
  }
  const mounted = /^\/apps\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?customer\/_skin\/[a-zA-Z0-9.-]+\/$/.test(url.pathname);
  const rooted = /^\/_skin\/[a-zA-Z0-9.-]+\/$/.test(url.pathname);
  if ((origin !== '' && url.origin !== origin) || !(mounted || rooted) || url.search !== '' || url.hash !== '') return null;
  for (const [path, integrity] of Object.entries(files)) if (typeof integrity !== 'string' || !/^sha(256|384|512)-[A-Za-z0-9+/=]+$/.test(integrity) || path.includes('..')) return null;
  if (!/^sha(256|384|512)-[A-Za-z0-9+/=]+$/.test(data['integrity'])) return null;
  return { key, version, contract, kit, base: url.pathname, files: files as Record<string, string>, data: { path: data['path'], integrity: data['integrity'] }, ...(typeof value['name'] === 'string' && value['name'].trim() !== '' && value['name'].length <= 80 ? { name: value['name'] } : {}), ...(value['set'] === 'server' ? { set: 'server' as const } : {}) };
}

/** A same-origin fetch held to its integrity: the browser refuses bytes that don't match. */
async function fetchChecked(url: string, integrity: string, fetchImpl: typeof fetch, signal: AbortSignal): Promise<string> {
  const response = await fetchImpl(url, { integrity, credentials: 'same-origin', redirect: 'error', signal });
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
  return response.text();
}

export interface LoadOptions {
  fetchImpl?: typeof fetch;
  budgetMs?: number;
  /** Tests: skip the browser-feature check (happy-dom has no CSS parser). */
  assumeBrowser?: boolean;
}

/** Load, check and filter a skin within the budget; never throws. */
export async function loadSkin(rawConfig: unknown, contract: SkinContract, options: LoadOptions = {}): Promise<LoadOutcome> {
  if (skinOff()) return { loaded: null, reason: 'skin=off' };
  if (options.assumeBrowser !== true && !browserCanSkin()) return { loaded: null, reason: 'this browser lacks what a skin needs' };
  const config = readSkinConfig(rawConfig);
  if (config === null) return { loaded: null, reason: rawConfig === undefined || rawConfig === null ? 'no skin' : 'the skin entry is not well-formed' };
  const controller = new AbortController();
  const budget = options.budgetMs ?? SKIN_BUDGET_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<LoadOutcome>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ loaded: null, reason: `not ready within ${String(budget)} ms` });
    }, budget);
  });
  const work = (async (): Promise<LoadOutcome> => {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    let skinJson: unknown;
    try {
      skinJson = JSON.parse(await fetchChecked(config.base + config.data.path, config.data.integrity, fetchImpl, controller.signal));
    } catch (error) {
      return { loaded: null, reason: `skin.json could not be read: ${(error as Error).message}` };
    }
    const checked = validateSkin(skinJson, contract, { files: Object.keys(config.files), lenient: true });
    if (!checked.ok || checked.skin === undefined || checked.tokens === undefined) return { loaded: null, reason: 'skin.json does not fit this shop', problems: checked.problems };
    const skin = checked.skin;
    const kept: KeptRule[] = [];
    const dropped: Dropped[] = [];
    const filterContext = { container: contract.container, appColors: Object.keys(contract.derived ?? {}) };
    for (const [slot, path] of Object.entries(skin.styles ?? {})) {
      const integrity = config.files[path];
      if (integrity === undefined) return { loaded: null, reason: `${path} has no integrity in the config` };
      let text: string;
      try {
        text = await fetchChecked(config.base + path, integrity, fetchImpl, controller.signal);
      } catch (error) {
        return { loaded: null, reason: `${path} could not be read: ${(error as Error).message}` };
      }
      const result = filterSlotCss(slot, text, filterContext);
      kept.push(...result.rules);
      dropped.push(...result.dropped);
    }
    const built = buildSheet(kept);
    return { loaded: { config, skin, tokens: checked.tokens, sheet: built.sheet, report: { css: [...dropped, ...built.dropped], problems: [] } } };
  })();
  const outcome = await Promise.race([work, late]);
  clearTimeout(timer);
  return outcome;
}

export interface ApplyOptions {
  /** The attribute the app sets on <html> for a chosen theme (`light`/`dark`). */
  themeAttribute?: string;
  /** The app's own derived tokens (its contract's `derived`). */
  contract?: Pick<SkinContract, 'derived' | 'contractRadius'>;
  /** The owner's values, over the skin's; already moved to read by `applyTokens` or `holdOwnerTheme`. */
  tokens?: ResolvedTokens;
  /**
   * On a rules screen, also put the heading and display faces back on the
   * app's own (`--app-font-heading`, else its text face), so no total or
   * button there can be drawn in a skin's face. Off by default; the boot
   * (`createSkinBoot`) turns it on.
   */
  lockRulesHeadings?: boolean;
  documentImpl?: Document;
}

/** Write one theme's tokens into a rule's style, through CSSOM. */
function writeTokens(style: CSSStyleDeclaration, theme: Readonly<Record<string, string>>, derived: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries({ ...theme, ...derived })) style.setProperty(name, value);
  // A box's corner follows the skin's control corner, capped, unless the skin set its own.
  if (theme['--radius-block'] === undefined) style.setProperty('--radius-block', RADIUS_BLOCK_DERIVED);
}

/** Where a page keeps what the CSS filter left out of the skin it wears (a list of `Dropped`), on its document. */
export const SKIN_LEFT_OUT = Symbol.for('adminium.skin.cssLeftOut');

/**
 * Apply a loaded skin to the page: its tokens, its sheet, its faces. Returns a
 * function that takes it all off again (a skin that disappears from the
 * config drops at once).
 */
export function applySkin(loaded: LoadedSkin, options: ApplyOptions = {}): () => void {
  const doc = options.documentImpl ?? document;
  const attr = options.themeAttribute ?? 'data-theme';
  const tokens = options.tokens ?? loaded.tokens;
  const derivedOf = (theme: 'light' | 'dark') => deriveTheme(tokens[theme], options.contract?.derived ?? {}, theme);
  const tokenSheet = new CSSStyleSheet();
  const rule = (selector: string) => tokenSheet.cssRules[tokenSheet.insertRule(`${selector} {}`, tokenSheet.cssRules.length)] as CSSStyleRule;
  writeTokens(rule(':root[data-kit-skin]').style, tokens.light, derivedOf('light'));
  const media = tokenSheet.cssRules[tokenSheet.insertRule('@media (prefers-color-scheme: dark) {}', tokenSheet.cssRules.length)] as CSSMediaRule;
  const darkAuto = media.cssRules[media.insertRule(`:root[data-kit-skin]:not([${attr}="light"]) {}`, 0)] as CSSStyleRule;
  writeTokens(darkAuto.style, tokens.dark, derivedOf('dark'));
  writeTokens(rule(`:root[data-kit-skin][${attr}="dark"]`).style, tokens.dark, derivedOf('dark'));
  // The contract button's corner, pinned by the contract (kit 1.2): no skin's control corner reaches it.
  if (options.contract?.contractRadius !== undefined) rule(':root[data-kit-skin]').style.setProperty('--app-contract-radius', options.contract.contractRadius);
  // On a rules screen the app's main content keeps the app's own text faces.
  rule('[data-kit-rules-main]').style.setProperty('--font-text', 'var(--app-font-text)');
  rule('[data-kit-rules-main]').style.setProperty('--font-mono', 'var(--app-font-mono)');
  /*
   * …and its own face on the content itself. An app sets its face once, on an
   * outer wrapper (`body { font-family: var(--font-text) }`): resolved there,
   * in the skin's face, and inherited as that family by everything inside, so
   * the tokens above alone change nothing for text that names no face. With
   * no weight (`:where`), an app's own rule on the same element still wins;
   * an app that declares no `--app-font-text` keeps what it inherits.
   */
  rule(':where([data-kit-rules-main])').style.setProperty('font-family', 'var(--app-font-text)');
  if (options.lockRulesHeadings === true) {
    rule('[data-kit-rules-main]').style.setProperty('--font-heading', lockedFace('heading'));
    rule('[data-kit-rules-main]').style.setProperty('--font-display', lockedFace('heading'));
  }

  const root = doc.documentElement;
  root.setAttribute('data-kit-skin', loaded.config.key);
  // What the filter left out of the skin's CSS, kept on the document for a look check run in this page (`renderedProblems`).
  (doc as unknown as Record<symbol, unknown>)[SKIN_LEFT_OUT] = loaded.report.css.slice(0, 60);
  const before = doc.adoptedStyleSheets;
  doc.adoptedStyleSheets = [...before, tokenSheet, loaded.sheet];

  const faces: FontFace[] = [];
  for (const face of loaded.skin.faces ?? []) {
    try {
      const font = new FontFace(face.family, `url("${loaded.config.base}${face.file}") format("woff2")`, {
        ...(face.weight === undefined ? {} : { weight: face.weight }),
        ...(face.style === undefined ? {} : { style: face.style }),
        ...(face.unicodeRange === undefined ? {} : { unicodeRange: face.unicodeRange }),
        display: 'swap',
      });
      doc.fonts.add(font);
      faces.push(font);
      void font.load().catch(() => undefined);
    } catch {
      // A face that fails is not a skin failure: the stack's next family draws.
    }
  }
  return () => {
    root.removeAttribute('data-kit-skin');
    delete (doc as unknown as Record<symbol, unknown>)[SKIN_LEFT_OUT];
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((sheet) => sheet !== tokenSheet && sheet !== loaded.sheet);
    for (const font of faces) doc.fonts.delete(font);
  };
}

/** Whether a newly served config changes the skin: `removed`, `changed`, or null. */
export function skinChange(before: SkinConfig | null, after: unknown): 'removed' | 'changed' | null {
  const next = readSkinConfig(after);
  if (before === null) return next === null ? null : 'changed';
  if (next === null) return 'removed';
  return next.base !== before.base || next.data.integrity !== before.data.integrity ? 'changed' : null;
}

/**
 * Call `check` when the tab is shown again, at most every `minMs` (D16: an
 * open tab re-reads the config). Returns the unsubscribe.
 */
export function onVisibleAgain(check: () => void, minMs = 5 * 60 * 1000, doc: Document = document): () => void {
  let last = Date.now();
  const listener = () => {
    if (doc.visibilityState !== 'visible' || Date.now() - last < minMs) return;
    last = Date.now();
    check();
  };
  doc.addEventListener('visibilitychange', listener);
  return () => doc.removeEventListener('visibilitychange', listener);
}
