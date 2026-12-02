// SPDX-License-Identifier: MIT
/**
 * WHETHER A HOST CAN BE READ WHERE A SKIN PUT IT.
 *
 * A host is the app's own control or links (search, the basket, the legal
 * links) placed by a skin. The guard keeps it whole and in the text colour,
 * but a skin may still choose the ground it sits on: a footer drawn in
 * `--fg` would put `--fg` words on `--fg`. So before paint, and again when
 * the layout or the theme changes, each placed host is measured:
 *   - drawn (not `display: none`, `visibility: hidden` or see-through, nor
 *     under an ancestor at less than half opacity);
 *   - at least 24 px each way, inside its slot's frame, and on top at its
 *     centre (when that is on screen);
 *   - every piece of text in it at 4.5:1 against the ground under it (the
 *     first opaque background up the tree, with any see-through ones laid
 *     over it).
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

/** A computed colour (`rgb()`, `rgba()`, either syntax, `#rgb`, `#rrggbb` or `transparent`) as r, g, b, a; null when it isn't one of those. */
export function parseCssColor(value: string): Rgba | null {
  const v = value.trim().toLowerCase();
  if (v === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v)?.[1];
  if (hex !== undefined) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16), 1];
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v);
  if (m === null) return null;
  const alphaText = m[4];
  const alpha = alphaText === undefined ? 1 : alphaText.endsWith('%') ? Number(alphaText.slice(0, -1)) / 100 : Number(alphaText);
  const out: Rgba = [Number(m[1]), Number(m[2]), Number(m[3]), alpha];
  return out.every((n) => Number.isFinite(n)) ? out : null;
}

const over = (top: Rgba, under: [number, number, number]): [number, number, number] => [
  top[0] * top[3] + under[0] * (1 - top[3]),
  top[1] * top[3] + under[1] * (1 - top[3]),
  top[2] * top[3] + under[2] * (1 - top[3]),
];

/** The ground under an element: its own and its ancestors' backgrounds, see-through ones over the first opaque one (white past the root). */
export function groundOf(element: Element): [number, number, number] {
  const view = element.ownerDocument.defaultView;
  const layers: Rgba[] = [];
  for (let at: Element | null = element; at !== null; at = at.parentElement) {
    const bg = parseCssColor(view?.getComputedStyle(at).backgroundColor ?? '');
    if (bg === null || bg[3] === 0) continue;
    layers.push(bg);
    if (bg[3] >= 1) break;
  }
  let ground: [number, number, number] = [255, 255, 255];
  for (const layer of layers.reverse()) ground = over(layer, ground);
  return ground;
}

/** Whether the words of an element (it, and every element under it with words of its own) read on their ground. */
export function wordsRead(element: Element, need = HOST_TEXT_CONTRAST): boolean {
  const view = element.ownerDocument.defaultView;
  const withWords = [element, ...Array.from(element.querySelectorAll('*'))].filter((el) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')).slice(0, 64);
  for (const el of withWords) {
    const style = view?.getComputedStyle(el);
    const color = parseCssColor(style?.color ?? '');
    if (color === null) continue;
    const ground = groundOf(el);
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
  return wordsRead(host);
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
