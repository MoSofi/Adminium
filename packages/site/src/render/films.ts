// SPDX-License-Identifier: MIT
/**
 * THE FILMS, PLAYED. How far a film has run is the stylesheet's
 * (`--site-film`, 0 to 1: the scroll, the pointer, a hover). Moved by the
 * stylesheet alone, a film jumps from frame to frame. Here it glides: what
 * is shown runs after that number. A film that knows its travels
 * (`film.moves`) is drawn anew for every place between two frames
 * (`film-between.ts`) and may stop at any, and never shows two frames at once;
 * in one that doesn't, the two frames
 * are laid over each other, and at rest one whole frame stands.
 *
 * A long film lies on several sheets (`film.sheets`). They are fetched when
 * the film comes near the window; at most three are held unpacked.
 *
 * Without the browser's help (an old one, or a visitor who asks for less
 * motion) nothing is touched and the picture stands as the stylesheet has it.
 * Called by the page that shows the site, never by the renderer.
 */
import { openBetween, type Between, type Piece } from './film-between.js';

/** How long what is shown runs after the number: twice over, so it sets off and arrives without a jerk. */
const AFTER = 65;
/** Frames of the window without a move after which the film settles on a whole frame. */
const STILL = 5;

interface Reel {
  figure: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The film's sheets, then the pictures of its travels, one for each. */
  sources: string[];
  length: number;
  /** The furthest a point goes from one frame to the next, in widths of a frame; 0 where that is not known. */
  reach: number;
  count: number;
  columns: number;
  perSheet: number;
  files: Map<number, Promise<Blob>>;
  sheets: Map<number, ImageBitmap | null>;
  near: boolean;
  goal: number;
  still: number;
  led: number;
  shown: number;
  drawn: string;
}

/** The two frames between which `at` lies, and how much of the second is seen. */
export function framesAt(at: number, count: number): { from: number; to: number; share: number } {
  const held = Math.min(count - 1, Math.max(0, at));
  const from = Math.floor(held + 1e-6);
  const share = Math.max(0, held - from);
  return share < 0.02 ? { from, to: from, share: 0 } : { from, to: Math.min(count - 1, from + 1), share };
}

/** The sheets to hold while frame `at` is shown: its own first, then the nearer neighbour, then the other. */
export function sheetsAt(at: number, perSheet: number, sheets: number): number[] {
  const own = Math.min(sheets - 1, Math.floor(at / perSheet));
  const late = at - own * perSheet >= perSheet / 2;
  return [own, late ? own + 1 : own - 1, late ? own - 1 : own + 1].filter((n) => n >= 0 && n < sheets);
}

function reelOf(frame: HTMLElement): Reel | null {
  const [count = 0, columns = 0, perSheet = 0, reach = 0] = (frame.dataset['film'] ?? '').split(' ').map(Number);
  const first = frame.querySelector<HTMLImageElement>(':scope > img');
  const figure = frame.closest<HTMLElement>('.site-film');
  if (first === null || figure === null || count < 2 || columns < 1 || perSheet < 1) return null;
  const more = [...frame.querySelectorAll<HTMLImageElement>('.site-film-sheets img')].map((one) => one.src);
  const canvas = document.createElement('canvas');
  canvas.className = 'site-film-screen';
  canvas.setAttribute('aria-hidden', 'true');
  const sources = [first.src, ...more];
  const length = Math.ceil(count / perSheet);
  // Travels for every sheet, or none.
  const known = reach > 0 && sources.length === length * 2;
  return { figure, canvas, sources: known ? sources : sources.slice(0, length), length, reach: known ? reach : 0, count, columns, perSheet, files: new Map(), sheets: new Map(), near: false, goal: 0, still: 0, led: 0, shown: -1, drawn: '' };
}

/** A sheet's file, fetched once. */
function fileOf(reel: Reel, n: number): Promise<Blob> {
  const held = reel.files.get(n);
  if (held !== undefined) return held;
  const file = fetch(reel.sources[n]!).then((answer) => (answer.ok ? answer.blob() : Promise.reject(new Error(String(answer.status)))));
  reel.files.set(n, file);
  return file;
}

/** Unpacks the sheets wanted now and lets the others go. */
function hold(reel: Reel, wanted: readonly number[]): void {
  for (const [n, sheet] of reel.sheets) {
    if (sheet === null || wanted.includes(n)) continue;
    sheet.close();
    reel.sheets.delete(n);
  }
  for (const n of wanted) {
    if (reel.sheets.has(n)) continue;
    reel.sheets.set(n, null);
    fileOf(reel, n)
      .then((file) => createImageBitmap(file))
      .then((sheet) => (reel.near && reel.sheets.has(n) ? reel.sheets.set(n, sheet) : sheet.close()))
      // A sheet that doesn't come leaves the frame before it standing.
      .catch(() => undefined);
  }
}

/** Where a frame lies on its sheet; `rows` in all, `band` of `bands` pictures one under another. */
function pieceOf(reel: Reel, source: number, sheet: ImageBitmap, frame: number, band = 0, bands = 1): Piece {
  const at = frame % reel.perSheet;
  const rows = Math.ceil(reel.perSheet / reel.columns);
  const width = Math.round(sheet.width / reel.columns);
  const height = Math.round(sheet.height / rows / bands);
  return { name: `${reel.sources[source]} ${at} ${band}`, sheet, x: (at % reel.columns) * width, y: (Math.floor(at / reel.columns) + band * rows) * height, width, height };
}

function draw(reel: Reel, between: () => Between | null): void {
  const { from, to, share } = framesAt(reel.shown, reel.count);
  const name = `${from} ${share.toFixed(3)}`;
  if (name === reel.drawn) return;
  const [own, next] = [Math.floor(from / reel.perSheet), Math.floor(to / reel.perSheet)];
  const a = reel.sheets.get(own);
  const b = reel.sheets.get(next);
  const pen = reel.canvas.getContext('2d');
  if (a === null || a === undefined || pen === null) return;
  const first = pieceOf(reel, own, a, from);
  const { width, height } = first;
  if (reel.canvas.width !== width || reel.canvas.height !== height) {
    reel.canvas.width = width;
    reel.canvas.height = height;
  }
  const lay = (piece: Piece, seen: number) => {
    pen.globalAlpha = seen;
    pen.drawImage(piece.sheet, piece.x, piece.y, width, height, 0, 0, width, height);
  };
  pen.globalCompositeOperation = 'copy';
  const second = share > 0 && b !== null && b !== undefined ? pieceOf(reel, next, b, to) : null;
  const ways = reel.reach > 0 && second !== null ? reel.sheets.get(reel.length + own) : null;
  const way = (band: number) => pieceOf(reel, reel.length + own, ways!, from, band, 3);
  const screen = second === null || ways === null || ways === undefined ? null : (between()?.draw(first, second, [way(0), way(1), way(2)], reel.reach, share) ?? null);
  if (screen !== null) {
    pen.globalAlpha = 1;
    pen.drawImage(screen, 0, screen.height - height, width, height, 0, 0, width, height);
  } else if (reel.reach > 0) {
    // Its travels aren't there yet, or there is no card: the nearer frame, whole. Two at once would show every edge twice.
    lay(share > 0.5 && second !== null ? second : first, 1);
  } else {
    lay(first, second === null ? 1 : 1 - share);
    if (second !== null) {
      // Added, not laid over: what is half seen through stays so.
      pen.globalCompositeOperation = 'lighter';
      lay(second, share);
    }
  }
  if (reel.drawn === '') reel.canvas.parentElement?.classList.add('site-film-playing');
  reel.drawn = name;
}

/** Plays the films of the site drawn in `root`; what it gives back stops them. */
export function playFilms(root: HTMLElement): () => void {
  const calm = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || typeof createImageBitmap !== 'function' || typeof IntersectionObserver !== 'function') return () => {};
  const reels = new Map<Element, Reel>();
  let frame = 0;
  let last = 0;
  // The card's screen is opened by the first film that needs it.
  let screen: Between | null | undefined;
  const between = () => (screen === undefined ? (screen = openBetween()) : screen);
  const step = (now: number) => {
    const passed = Math.min(64, now - last);
    last = now;
    let any = false;
    for (const reel of reels.values()) {
      if (!reel.near) continue;
      any = true;
      const said = Number.parseFloat(getComputedStyle(reel.figure).getPropertyValue('--site-film')) || 0;
      const goal = said * (reel.count - 1);
      reel.still = Math.abs(goal - reel.goal) < 0.001 ? reel.still + 1 : 0;
      reel.goal = goal;
      const place = reel.still > STILL && reel.reach === 0 ? Math.round(goal) : goal;
      const part = 1 - Math.exp(-passed / AFTER);
      reel.led = reel.shown < 0 ? place : reel.led + (place - reel.led) * part;
      reel.shown = reel.shown < 0 ? place : reel.shown + (reel.led - reel.shown) * part;
      if (Math.abs(place - reel.shown) < 0.005 && Math.abs(place - reel.led) < 0.005) reel.shown = place;
      const wanted = sheetsAt(reel.shown, reel.perSheet, reel.length);
      hold(reel, reel.reach > 0 ? [...wanted, ...wanted.map((n) => reel.length + n)] : wanted);
      draw(reel, between);
    }
    frame = any ? requestAnimationFrame(step) : 0;
  };
  const watch = new IntersectionObserver(
    (seen) => {
      for (const one of seen) {
        const reel = reels.get(one.target);
        if (reel === undefined) continue;
        reel.near = one.isIntersecting;
        if (!reel.near) hold(reel, []);
        // Every sheet's file ahead of time, one after another: a quick scroll finds them here.
        else void reel.sources.reduce<Promise<unknown>>((before, _, n) => before.then(() => (reel.near ? fileOf(reel, n) : undefined)), Promise.resolve()).catch(() => undefined);
      }
      if (frame === 0) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    },
    { rootMargin: '100% 0px' },
  );
  for (const node of root.querySelectorAll<HTMLElement>('.site-mode-visitor .site-picture-frame[data-film]')) {
    const reel = reelOf(node);
    if (reel === null) continue;
    node.append(reel.canvas);
    reels.set(node, reel);
    watch.observe(node);
  }
  return () => {
    watch.disconnect();
    cancelAnimationFrame(frame);
    screen?.close();
    for (const reel of reels.values()) {
      reel.near = false;
      hold(reel, []);
      reel.canvas.parentElement?.classList.remove('site-film-playing');
      reel.canvas.remove();
    }
  };
}
