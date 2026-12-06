// SPDX-License-Identifier: MIT
/**
 * WHETHER A HOST CAN BE READ WHERE A SKIN PUT IT.
 *
 * A host is the app's own control or links (search, the basket, the legal
 * links) placed by a skin. The guard keeps it whole and in the text colour,
 * but a skin may still choose the ground it sits on: a footer drawn in
 * `--fg` would put `--fg` words on `--fg`. So before paint, and again once
 * the page settles after the layout or the theme changes (never mid-change:
 * see `whenSettled`), each placed host is measured:
 *   - drawn (not `display: none`, `visibility: hidden` or see-through, nor
 *     under an ancestor at less than half opacity);
 *   - at least 24 px each way, inside its slot's frame, and on top at its
 *     centre (when that is on screen);
 *   - every piece of text in it a shopper sees at 4.5:1 against the ground
 *     under it (the first opaque background up the tree, with any
 *     see-through ones laid over it), in whatever colour syntax the browser
 *     computes; a colour that can't be read is not held against the skin.
 * A required host that fails drops the slot to the app's own drawing. Every
 * host's result is kept in `hostReadings`, so an app's own band (the legal
 * links) can draw whenever a skin's host for the same links would not read.
 *
 * Browser only: it reads computed styles and layout.
 */
import { contrast, rgbToHex } from './tokens.js';

/** The least contrast a host's words need against their ground. */
export const HOST_TEXT_CONTRAST = 4.5;
/** The least size of a host, each way, in CSS pixels. */
export const HOST_MIN_PX = 24;

type Rgba = [number, number, number, number];

/** A computed colour (`rgb()`, `rgba()`, either syntax, `#rgb`, `#rrggbb`, `color(srgb …)` or `transparent`) as r, g, b, a; null when it isn't one of those. */
export function parseCssColor(value: string): Rgba | null {
  const v = value.trim().toLowerCase();
  if (v === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v)?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16), 1];
  }
  const alphaOf = (text: string | undefined): number => (text === undefined ? 1 : text.endsWith('%') ? Number(text.slice(0, -1)) / 100 : Number(text));
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);
  const srgb = m === null ? /^color\(srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(v) : null;
  const parts = m ?? srgb;
  if (parts === null) return null;
  const scale = m === null ? 255 : 1;
  const channel = (text: string | undefined) => Math.min(255, Math.max(0, Number(text) * scale));
  const out: Rgba = [channel(parts[1]), channel(parts[2]), channel(parts[3]), alphaOf(parts[4])];
  return out.every((n) => Number.isFinite(n)) ? out : null;
}

const painters = new WeakMap<Document, CanvasRenderingContext2D | null>();

/** A one-pixel canvas of the document's, to let the browser resolve a colour; null where there is none. */
function painter(doc: Document): CanvasRenderingContext2D | null {
  if (!painters.has(doc)) {
    let context: CanvasRenderingContext2D | null = null;
    try {
      const canvas = doc.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      context = canvas.getContext('2d', { willReadFrequently: true });
    } catch {
      context = null;
    }
    painters.set(doc, context);
  }
  return painters.get(doc) ?? null;
}

/**
 * Any colour the browser computes (`oklch()`, `lab()`, `color(display-p3 …)`,
 * what `color-mix()` resolves to) as r, g, b, a in sRGB: read directly when
 * it is a plain form, else painted on a one-pixel canvas and read back. Null
 * when it can't be read: no canvas, or a value the canvas refuses.
 */
export function readCssColor(value: string, doc: Document): Rgba | null {
  const plain = parseCssColor(value);
  if (plain !== null) return plain;
  const context = painter(doc);
  if (context === null || value.trim() === '') return null;
  try {
    // A value the canvas refuses leaves the fill as it was: set from two different ones, it reads back differently.
    context.fillStyle = '#000000';
    context.fillStyle = value;
    const fromBlack = String(context.fillStyle);
    context.fillStyle = '#ffffff';
    context.fillStyle = value;
    if (String(context.fillStyle) !== fromBlack) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  } catch {
    return null;
  }
}

const over = (top: Rgba, under: [number, number, number]): [number, number, number] => [
  top[0] * top[3] + under[0] * (1 - top[3]),
  top[1] * top[3] + under[1] * (1 - top[3]),
  top[2] * top[3] + under[2] * (1 - top[3]),
];

/**
 * The ground under an element: its own and its ancestors' backgrounds,
 * see-through ones over the first opaque one (white past the root). Null when
 * a background on the way can't be read: the ground can't be told.
 */
export function groundOf(element: Element): [number, number, number] | null {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  const layers: Rgba[] = [];
  for (let at: Element | null = element; at !== null; at = at.parentElement) {
    const value = view?.getComputedStyle(at).backgroundColor ?? '';
    // No background computed at all (a DOM without styles) is none; one that is there but can't be read leaves the ground untold.
    if (value === '') continue;
    const bg = readCssColor(value, doc);
    if (bg === null) return null;
    if (bg[3] === 0) continue;
    layers.push(bg);
    if (bg[3] >= 1) break;
  }
  let ground: [number, number, number] = [255, 255, 255];
  for (const layer of layers.reverse()) ground = over(layer, ground);
  return ground;
}

/** Whether a shopper sees an element's words at all: not in a disabled control (whose words need not read), drawn, not see-through, and not words for screen readers only (a box a pixel high or wide). */
function seen(element: Element): boolean {
  if (element.closest(':disabled, [aria-disabled="true"], [inert]') !== null) return false;
  if (typeof element.checkVisibility === 'function' && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  // A box of nothing (`display: contents`) still draws its words: only a real box of a pixel is the screen-reader pattern.
  const rect = element.getBoundingClientRect();
  return !(rect.width * rect.height > 0 && (rect.width <= 1 || rect.height <= 1));
}

/**
 * Whether the words of an element (it, and every element under it with words
 * of its own) read on their ground. Only the words a shopper sees are judged:
 * a hidden or disabled part inside never fails the whole. Words whose colour
 * or ground can't be read are not judged: a skin is never failed on what
 * can't be measured.
 */
export function wordsRead(element: Element, need = HOST_TEXT_CONTRAST): boolean {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  const withWords = [element, ...Array.from(element.querySelectorAll('*'))].filter((el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '') && seen(el)).slice(0, 64);
  for (const el of withWords) {
    const color = readCssColor(view?.getComputedStyle(el).color ?? '', doc);
    const ground = color === null ? null : groundOf(el);
    if (color === null || ground === null) continue;
    const words = over(color, ground);
    if (contrast(rgbToHex(words), rgbToHex(ground)) < need) return false;
  }
  return true;
}

/** Whether no ancestor (nor the element) is drawn at less than half opacity. */
function opaqueEnough(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  for (let at: Element | null = element; at !== null; at = at.parentElement) {
    const opacity = Number.parseFloat(view?.getComputedStyle(at).opacity ?? '');
    if (Number.isFinite(opacity) && opacity < 0.5) return false;
  }
  return true;
}

/**
 * Whether a placed host can be read: drawn, big enough, inside `frame` (its
 * slot's box), on top at its centre, its words at 4.5:1. A host the app
 * draws as off (`data-kit-host-off`) counts as read.
 */
export function hostReadable(host: HTMLElement, frame: DOMRect): boolean {
  if (host.hasAttribute('data-kit-host-off')) return true;
  if (!host.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !opaqueEnough(host)) return false;
  const rect = host.getBoundingClientRect();
  if (rect.width < HOST_MIN_PX || rect.height < HOST_MIN_PX) return false;
  if (rect.left < frame.left - 0.5 || rect.top < frame.top - 0.5 || rect.right > frame.right + 0.5 || rect.bottom > frame.bottom + 0.5) return false;
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const view = host.ownerDocument.defaultView;
  if (x >= 0 && y >= 0 && x < (view?.innerWidth ?? 0) && y < (view?.innerHeight ?? 0)) {
    const hit = host.ownerDocument.elementFromPoint(x, y);
    if (hit !== null && !host.contains(hit)) return false;
  }
  if (coveredWords(host).length > 0) return false;
  return wordsRead(host);
}

/** Whether a box paints anything of its own: a background, a shadow, or a `::before`/`::after` that does. */
export function paints(element: Element, pseudoOnly = false): boolean {
  const view = element.ownerDocument.defaultView;
  if (view === null) return false;
  const filled = (style: CSSStyleDeclaration | null): boolean => {
    if (style === null) return false;
    const bg = readCssColor(style.backgroundColor, element.ownerDocument);
    return (bg !== null && bg[3] > 0.05) || (style.boxShadow !== '' && style.boxShadow !== 'none') || (style.backgroundImage !== '' && style.backgroundImage !== 'none');
  };
  const pseudo = (which: '::before' | '::after'): boolean => {
    const style = view.getComputedStyle(element, which);
    return style.content !== 'none' && style.content !== 'normal' && style.display !== 'none' && filled(style);
  };
  return (!pseudoOnly && filled(view.getComputedStyle(element))) || pseudo('::before') || pseudo('::after');
}

/**
 * The words of an element that something else paints over: each text box is
 * hit-tested (`elementsFromPoint`, several points along it), and a box is
 * covered when an element that paints, and is neither the text's own element
 * nor one of its ancestors, nor a part of `element` itself, is above it; an
 * ancestor above its own text counts only when its `::before` or `::after`
 * paints. Only points on screen are tested. Returns the covered texts.
 */
export function coveredWords(element: Element): string[] {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (view === null || typeof doc.elementsFromPoint !== 'function' || typeof doc.createRange !== 'function') return [];
  const covered: string[] = [];
  const walker = doc.createTreeWalker(element, 4);
  let checked = 0;
  for (let node = walker.nextNode(); node !== null && checked < 64; node = walker.nextNode()) {
    const words = (node.textContent ?? '').trim();
    const owner = node.parentElement;
    if (words === '' || owner === null || !seen(owner)) continue;
    checked++;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1).slice(0, 4);
    const hidden = rects.some((r) => {
      const y = r.top + r.height / 2;
      return [0.25, 0.5, 0.75].some((share) => {
        const x = r.left + r.width * share;
        if (x < 0 || y < 0 || x >= view.innerWidth || y >= view.innerHeight) return false;
        for (const above of doc.elementsFromPoint(x, y)) {
          if (above === owner || owner.contains(above)) return false;
          // The element's own parts (an app's control drawing over itself) are never a cover.
          if (element.contains(above)) continue;
          if (above.contains(owner)) {
            if (paints(above, true)) return true;
            continue;
          }
          if (paints(above)) return true;
        }
        return false;
      });
    });
    if (hidden) covered.push(words.slice(0, 80));
  }
  return covered;
}

// ── when a reading can be trusted ──────────────────────────────────────────

/** The longest a reading waits for the page to stop moving, in ms. */
export const SETTLE_MAX_MS = 1000;

/** The `<html>` element's attributes (the theme, a drawer's scroll lock) as one string: a reading is tied to the state it was taken in. */
export function htmlState(doc: Document): string {
  return Array.from(doc.documentElement.attributes, (a) => `${a.name}=${a.value}`).sort().join('\n');
}

const finite = (animation: Animation): boolean => animation.playState === 'running' && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime ?? Infinity));

/** The transitions and animations that will end, running where a reading looks: on the element, under it, or on an element above it (its ground). Pass the document for every one on the page. */
export function moving(at: Element | Document): Animation[] {
  if (typeof at.getAnimations !== 'function') return [];
  if ('documentElement' in at) return at.getAnimations().filter(finite);
  const found = at.getAnimations({ subtree: true });
  for (let up = at.parentElement; up !== null; up = up.parentElement) if (typeof up.getAnimations === 'function') found.push(...up.getAnimations());
  return found.filter(finite);
}

/**
 * Call `done` once the page has settled: two frames drawn and no transition
 * or animation that will end still running (waited for up to
 * `SETTLE_MAX_MS`). Returns a cancel.
 */
export function whenSettled(doc: Document, done: () => void): () => void {
  const view = doc.defaultView;
  const frame = view !== null && typeof view.requestAnimationFrame === 'function' ? (fn: () => void) => view.requestAnimationFrame(fn) : (fn: () => void) => Number(setTimeout(fn, 16));
  const unframe = view !== null && typeof view.cancelAnimationFrame === 'function' ? (id: number) => view.cancelAnimationFrame(id) : (id: number) => clearTimeout(id);
  const started = Date.now();
  let cancelled = false;
  let pending = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const twoFrames = (then: () => void) => {
    pending = frame(() => {
      pending = frame(() => {
        if (!cancelled) then();
      });
    });
  };
  const step = () => {
    const running = moving(doc);
    const left = SETTLE_MAX_MS - (Date.now() - started);
    if (running.length === 0 || left <= 0) {
      done();
      return;
    }
    const waited = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, left);
    });
    void Promise.race([Promise.allSettled(running.map((a) => a.finished)), waited]).then(() => {
      clearTimeout(timer);
      if (!cancelled) twoFrames(step);
    });
  };
  twoFrames(step);
  return () => {
    cancelled = true;
    unframe(pending);
    clearTimeout(timer);
  };
}

// ── what each placed host measured ─────────────────────────────────────────

const readings = new Map<Element, { name: string; reads: boolean }>();
const listeners = new Set<() => void>();
let version = 0;

/** Where the hosts a skin placed stand: set by the renderer, read by an app's own band. */
export const hostReadings = {
  /** Record a host's reading (or forget it with null). */
  set(element: Element, reading: { name: string; reads: boolean } | null): void {
    const before = readings.get(element);
    if (reading === null ? before === undefined : before?.name === reading.name && before.reads === reading.reads) return;
    if (reading === null) readings.delete(element);
    else readings.set(element, reading);
    version += 1;
    for (const listener of listeners) listener();
  },
  /** Whether a host of this name is placed by a skin and reads, somewhere on the page. */
  shown(name: string): boolean {
    for (const [element, reading] of readings) if (reading.name === name && reading.reads && element.isConnected) return true;
    return false;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  version(): number {
    return version;
  },
};
