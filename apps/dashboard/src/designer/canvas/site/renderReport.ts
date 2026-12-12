// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT THE CANVAS SAW: the render report.
 *
 * The server's site check reads the files; what only a browser can tell is
 * measured here, on the edited frame as it is drawn: words that run out of
 * their box, words too faint on the colour behind them, and a section that
 * draws nothing. The canvas sends it (`PUT …/designer/sessions/:id/site/rendered`)
 * with the rev it drew, and the next Designer turn is told it as data. It
 * never blocks a Publish.
 *
 * The words are for the Designer's model, in English, as the site check's
 * are; the server makes them plain and short again before a model reads them.
 * Contrast is measured only on a plain colour: over a picture or a gradient
 * the colour behind the words can't be read from styles, and nothing is said.
 */
import { findNode, type SiteDocument } from '@adminium/site';

import { api } from '../../../app/api.js';
import type { SiteFrame } from '../model.js';

export interface RenderedFinding {
  level: 'must-fix' | 'should-fix' | 'note';
  code: 'overflow' | 'contrast' | 'empty-section';
  node?: string;
  words: string;
}

/** A report as the canvas measured it; the rev is the host's (the working copy's, once saved). */
export interface RenderedDraw {
  page: string;
  frame: SiteFrame;
  theme: 'light' | 'dark';
  lang: string;
  findings: RenderedFinding[];
}

/** The most findings one report carries (the route's own cap). */
export const RENDERED_MAX = 60;
const WORDS_MAX = 400;

/** "hero-h", a "heading": how the words name a node. */
function named(document: SiteDocument, id: string): string {
  const kind = findNode(document, id)?.node.kind ?? 'element';
  return `the ${kind} "${id}"`;
}

/** A CSS colour as sRGB 0–255 with alpha, through a 1×1 canvas (computed colours may be `oklch(…)` or `color(…)`); null where there is no canvas. */
function rgba(color: string, ink: CanvasRenderingContext2D | null): [number, number, number, number] | null {
  if (ink === null) return null;
  ink.clearRect(0, 0, 1, 1);
  // A colour the canvas can't read leaves this one: nothing.
  ink.fillStyle = 'rgba(0, 0, 0, 0)';
  ink.fillStyle = color;
  ink.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = ink.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

function luminance([r, g, b]: readonly number[]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
}

/** The WCAG contrast ratio of two opaque colours. */
export function contrastRatio(a: readonly number[], b: readonly number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Whether an element holds words of its own (not only its children's). */
function ownWords(el: Element): boolean {
  for (const child of el.childNodes) if (child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim() !== '') return true;
  return false;
}

/** The plain colour behind an element, inside the frame: null over a picture or gradient, or where none is set (the frame's own). */
function behind(el: Element, root: HTMLElement, ink: CanvasRenderingContext2D | null): [number, number, number] | null | 'picture' {
  for (let at: Element | null = el; at !== null && root.contains(at); at = at.parentElement) {
    const style = getComputedStyle(at);
    if (style.backgroundImage !== '' && style.backgroundImage !== 'none') return 'picture';
    const color = rgba(style.backgroundColor, ink);
    if (color !== null && color[3] >= 0.99) return [color[0], color[1], color[2]];
    if (color !== null && color[3] > 0.01) return 'picture';
    if (at === root) break;
  }
  return null;
}

/** What the canvas finds on a drawn frame: its nodes by `data-node-id`, measured as drawn. */
export function measureFrame(root: HTMLElement, document: SiteDocument, frame: SiteFrame): RenderedFinding[] {
  const out: RenderedFinding[] = [];
  const said = new Set<string>();
  const add = (finding: RenderedFinding) => {
    const key = `${finding.code}:${finding.node ?? ''}`;
    if (said.has(key) || out.length >= RENDERED_MAX) return;
    said.add(key);
    out.push({ ...finding, words: finding.words.slice(0, WORDS_MAX) });
  };
  const canvas = root.ownerDocument.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  let ink: CanvasRenderingContext2D | null = null;
  try {
    ink = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    ink = null;
  }
  const edge = root.getBoundingClientRect();
  for (const el of root.querySelectorAll<HTMLElement>('[data-node-id]')) {
    const id = el.getAttribute('data-node-id') ?? '';
    const node = findNode(document, id)?.node;
    if (node === undefined) continue;
    const box = el.getBoundingClientRect();
    if (node.kind === 'section') {
      const draws = (el.textContent ?? '').trim() !== '' || el.querySelector('img, svg, video, picture, iframe, input, textarea, select, button') !== null;
      if (!draws || box.height < 4) add({ level: 'should-fix', code: 'empty-section', node: id, words: `${named(document, id)} draws nothing at the ${frame} width: give it content or take it out.` });
      continue;
    }
    if (!ownWords(el)) continue;
    if (el.scrollWidth > el.clientWidth + 1 || (edge.width > 0 && box.right > edge.right + 1)) {
      add({ level: 'should-fix', code: 'overflow', node: id, words: `The words of ${named(document, id)} run out of their box at the ${frame} width: shorten them or let them wrap.` });
    }
    const back = behind(el, root, ink);
    if (back === null || back === 'picture') continue;
    const style = getComputedStyle(el);
    const fore = rgba(style.color, ink);
    if (fore === null) continue;
    // Words that are themselves see-through are measured as blended on what is behind them.
    const blend = [0, 1, 2].map((i) => (fore[i] ?? 0) * fore[3] + (back[i] ?? 0) * (1 - fore[3]));
    const ratio = contrastRatio(blend, back);
    const size = Number.parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number.parseInt(style.fontWeight, 10) >= 700);
    const need = large ? 3 : 4.5;
    if (ratio < need) {
      add({ level: ratio < need - 1 ? 'must-fix' : 'should-fix', code: 'contrast', node: id, words: `The words of ${named(document, id)} are too faint on their background (contrast ${ratio.toFixed(1)}:1, needs ${String(need)}:1).` });
    }
  }
  return out;
}

/** Sends a report; a server without the route (404) or one that refuses it is not an error worth telling anyone. */
export async function putRendered(sessionId: string, report: RenderedDraw & { rev: number }): Promise<void> {
  try {
    await api.put(`/api/v1/designer/sessions/${encodeURIComponent(sessionId)}/site/rendered`, report);
  } catch {
    // The report is advice for the next turn: losing one costs nothing.
  }
}
