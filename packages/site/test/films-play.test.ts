// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from 'vitest';

import { playFilms } from '../src/render/index.js';

afterEach(() => vi.unstubAllGlobals());

const settle = async () => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
};

/** A page with one film on it, its frames run by hand and its files answered from here. */
function stage({ film = '8 2 4', sources = ['/a.webp', '/b.webp'], calm = false, missing = [] as string[] } = {}) {
  let said = 0;
  let clock = 0;
  let frame: ((now: number) => void) | null = null;
  let see: (seen: { target: unknown; isIntersecting: boolean }[]) => void = () => undefined;
  const drawn: { alpha: number; x: number; y: number }[] = [];
  const classes = new Set<string>();
  const open = new Set<string>();
  const asked: string[] = [];
  const pen = {
    globalAlpha: 1,
    globalCompositeOperation: '',
    drawImage: (_sheet: unknown, x: number, y: number) => void drawn.push({ alpha: pen.globalAlpha, x, y }),
  };
  const canvas = { className: '', width: 0, height: 0, setAttribute: () => undefined, getContext: () => pen, remove: vi.fn(), parentElement: null as unknown };
  const node = {
    dataset: { film },
    querySelector: () => (sources.length === 0 ? null : { src: sources[0] }),
    querySelectorAll: () => sources.slice(1).map((src) => ({ src })),
    closest: () => ({}),
    append: () => (canvas.parentElement = { classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) } }),
  };
  vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
  vi.stubGlobal('document', { createElement: () => canvas });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => String(said) }));
  vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => ((frame = run), 1));
  vi.stubGlobal('cancelAnimationFrame', () => (frame = null));
  vi.stubGlobal('performance', { now: () => clock });
  vi.stubGlobal('fetch', (src: string) => {
    asked.push(src);
    return Promise.resolve(missing.includes(src) ? { ok: false, status: 404 } : { ok: true, blob: () => Promise.resolve(src) });
  });
  vi.stubGlobal('createImageBitmap', (src: string) => (open.add(src), Promise.resolve({ width: 200, height: 100, close: () => open.delete(src) })));
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(run: typeof see) {
        see = run;
      }
      observe = () => undefined;
      disconnect = disconnect;
    },
  );
  const root = { querySelectorAll: () => [node] } as unknown as HTMLElement;
  return {
    root,
    drawn,
    classes,
    open,
    asked,
    canvas,
    disconnect,
    say: (to: number) => (said = to),
    near: (isIntersecting: boolean, target: unknown = node) => see([{ target, isIntersecting }]),
    running: () => frame !== null,
    run: async (frames: number) => {
      for (let i = 0; i < frames && frame !== null; i += 1) {
        const now = frame;
        frame = null;
        clock += 16;
        now(clock);
        await settle();
      }
    },
  };
}

describe('a film that is played', () => {
  it('stands on its first frame, and glides to where the page says', async () => {
    const page = stage();
    playFilms(page.root);
    page.near(true);
    await page.run(4);
    expect(page.classes.has('site-film-playing')).toBe(true);
    expect([page.canvas.width, page.canvas.height]).toEqual([100, 50]);
    expect(page.drawn).toEqual([{ alpha: 1, x: 0, y: 0 }]);
    page.say(1);
    await page.run(3);
    // On the way two frames share the place, and together they are one whole picture.
    const [first, second] = page.drawn.slice(-2);
    expect(first!.alpha + second!.alpha).toBeCloseTo(1, 5);
    await page.run(200);
    // The last frame, alone: the fourth on the second sheet.
    expect(page.drawn.at(-1)).toEqual({ alpha: 1, x: 100, y: 50 });
  });
  it('settles on a whole frame when the page stops between two', async () => {
    const page = stage();
    playFilms(page.root);
    page.near(true);
    page.say(0.36);
    await page.run(200);
    expect(page.drawn.at(-1)).toEqual({ alpha: 1, x: 100, y: 50 });
  });
  it('fetches each sheet once, and lets them go when it is out of sight', async () => {
    const page = stage();
    const stop = playFilms(page.root);
    page.near(true, {});
    page.near(true);
    await page.run(5);
    expect(page.asked.sort()).toEqual(['/a.webp', '/b.webp']);
    expect(page.open.size).toBe(2);
    page.near(false);
    expect(page.open.size).toBe(0);
    await page.run(2);
    expect(page.running()).toBe(false);
    page.near(true);
    await page.run(5);
    expect(page.asked).toHaveLength(2);
    stop();
    expect(page.open.size).toBe(0);
    expect(page.classes.size).toBe(0);
    expect(page.canvas.remove).toHaveBeenCalledOnce();
    expect(page.disconnect).toHaveBeenCalledOnce();
  });
  it('leaves the still picture standing when its sheet does not come', async () => {
    const page = stage({ missing: ['/a.webp'] });
    playFilms(page.root);
    page.near(true);
    await page.run(5);
    expect(page.drawn).toEqual([]);
    expect(page.classes.size).toBe(0);
  });
  it('is not played for a visitor who asks for less motion, nor where nothing can be played', async () => {
    const page = stage({ calm: true });
    playFilms(page.root)();
    expect(page.disconnect).not.toHaveBeenCalled();
    for (const how of [{ film: '1 1 1' }, { film: 'x' }, { sources: [] }]) {
      const none = stage(how);
      playFilms(none.root)();
      expect(none.canvas.parentElement).toBeNull();
    }
  });
});
