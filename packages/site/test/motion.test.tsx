// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SiteElement } from '../src/document.js';
import { followPointer, SiteView } from '../src/render/index.js';
import { site } from './fixtures.js';

function draw(children: SiteElement[], mode: 'visitor' | 'canvas' = 'visitor'): string {
  const doc = site();
  doc.pages[0]!.sections = [{ id: 'only', kind: 'section', children }];
  Object.assign(doc.words['en']!, { 'w.a': 'Put one\non.', 'w.b': 'Peach', 'w.rich': [{ text: 'So ' }, { text: 'good', strong: true }] });
  return renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode={mode} />);
}
const heading = (text: string): SiteElement => ({ id: 'h', kind: 'text', as: 'heading', level: 2, text, motion: { appear: 'words' } });

describe('a headline that comes in word by word', () => {
  it('has each word in a box and the spaces between them as text, so it reads as one line', () => {
    const html = draw([heading('w.a')]);
    expect(html).toContain('<span class="site-word">Put</span> <span class="site-word">one</span><br/><span class="site-word">on.</span>');
  });
  it('stays whole where it is edited, and where its words have marks of their own', () => {
    expect(draw([heading('w.a')], 'canvas')).not.toContain('site-word');
    expect(draw([heading('w.rich')])).toContain('So <strong>good</strong>');
    expect(draw([heading('no.such.word')])).not.toContain('site-word');
  });
});

describe('a line that runs past', () => {
  const line: SiteElement = { id: 't', kind: 'stack', motion: { ticker: true }, children: [{ id: 'p', kind: 'text', as: 'paragraph', text: 'w.b' }] };
  it('is drawn twice, the second for the eye alone', () => {
    const html = draw([line]);
    expect(html.match(/Peach/g)).toHaveLength(2);
    expect(html).toMatch(/<div class="site-run" aria-hidden="true" inert="">/);
  });
  it('is drawn once on the canvas', () => expect(draw([line], 'canvas').match(/Peach/g)).toHaveLength(1));
});

describe('the pointer', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A window of 1000 by 500, its frames run by hand. */
  function stage(asks: Record<string, boolean>) {
    const heard = new Map<string, (event: unknown) => void>();
    const target = { addEventListener: (name: string, run: (event: unknown) => void) => heard.set(name, run), removeEventListener: (name: string) => heard.delete(name) };
    let frame: (() => void) | null = null;
    vi.stubGlobal('window', { ...target, innerWidth: 1000, innerHeight: 500, matchMedia: (query: string) => ({ matches: asks[query] === true }) });
    vi.stubGlobal('document', { documentElement: target });
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => ((frame = run), 1));
    vi.stubGlobal('cancelAnimationFrame', () => (frame = null));
    const set: Record<string, string> = {};
    const root = { querySelectorAll: () => [{ style: { setProperty: (name: string, value: string) => (set[name] = value) } }] } as unknown as HTMLElement;
    const run = () => {
      let count = 0;
      while (frame !== null && count < 1000) {
        const now: () => void = frame;
        frame = null;
        now();
        count += 1;
      }
      return count;
    };
    return { heard, set, root, run };
  }
  const MOUSE = '(hover: hover) and (pointer: fine)';

  it('is followed to its place, then nothing runs', () => {
    const { heard, set, root, run } = stage({ [MOUSE]: true });
    const stop = followPointer(root);
    heard.get('pointermove')!({ pointerType: 'mouse', clientX: 1000, clientY: 0 });
    expect(run()).toBeLessThan(200);
    expect(Number(set['--site-pointer-x'])).toBeCloseTo(1, 1);
    expect(Number(set['--site-pointer-y'])).toBeCloseTo(-1, 1);
    heard.get('pointermove')!({ pointerType: 'touch', clientX: 0, clientY: 0 });
    expect(run()).toBe(0);
    heard.get('pointerleave')!({});
    run();
    expect(Number(set['--site-pointer-x'])).toBeCloseTo(0, 1);
    stop();
    expect(heard.size).toBe(0);
  });
  it('is not followed without a mouse, or for a visitor who asks for less motion', () => {
    for (const asks of [{}, { [MOUSE]: true, '(prefers-reduced-motion: reduce)': true }]) {
      const { heard, root } = stage(asks);
      followPointer(root)();
      expect(heard.size).toBe(0);
    }
  });
});
