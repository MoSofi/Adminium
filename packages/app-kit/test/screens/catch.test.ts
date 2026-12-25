// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * The boundary around a screen, drawn by React as an app draws it: a file that is gone, a screen that breaks, and how
 * often a page may load itself anew.
 */
import { act, Component, createElement, lazy, Suspense, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ANEW_AFTER_MS, catchScreens, isMissingFile, loadAnew, SCREEN_LANGUAGES, screenWords, type CatchProps } from '../../src/screens.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GONE = 'Failed to fetch dynamically imported module: /assets/Orders-A1b2c3d4.js';
const Catch = catchScreens({ Component, createElement });
const reload = vi.fn();
const answer = vi.fn<() => Promise<Response>>();
let root: Root;
let host: HTMLElement;

const Gone = () => lazy(() => Promise.reject<{ default: () => ReactNode }>(new TypeError(GONE)));
const Broken = (): ReactNode => {
  throw new Error('undefined is not a function');
};
async function draw(screen: () => ReactNode, props: Partial<CatchProps> = {}): Promise<void> {
  await act(async () => {
    root.render(createElement(Catch, { language: 'en-US', ...props }, createElement(Suspense, { fallback: 'loading' }, createElement(screen as never))));
  });
}

beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  answer.mockReset().mockResolvedValue(new Response(''));
  vi.stubGlobal('fetch', answer);
  vi.spyOn(window.location, 'reload').mockImplementation(reload);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a screen whose file is gone', () => {
  it('is said in a sentence, and the page loads anew by itself, once in ten minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
    await draw(Gone() as never);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(`${screenWords('en-US').gone}Load again`);
    expect(reload).toHaveBeenCalledTimes(1);
    // The page that came back asks for the same file, and it is still not there: it stays, with its sentence.
    await act(async () => root.unmount());
    root = createRoot(host);
    vi.setSystemTime(1_000_000 + ANEW_AFTER_MS - 1);
    await draw(Gone() as never);
    expect(host.textContent).toContain('This screen could not open.');
    expect(reload).toHaveBeenCalledTimes(1);
    // The button always loads it.
    await act(async () => host.querySelector('button')!.click());
    expect(reload).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
    root = createRoot(host);
    vi.setSystemTime(1_000_000 + ANEW_AFTER_MS);
    await draw(Gone() as never);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it('stays where it is while the server does not answer, and that counts for nothing', async () => {
    for (const none of [() => Promise.reject(new TypeError('Failed to fetch')), () => Promise.resolve(new Response('', { status: 502 }))]) {
      answer.mockImplementationOnce(none);
      await draw(Gone() as never);
      expect(host.textContent).toContain('This screen could not open.');
      expect(reload).not.toHaveBeenCalled();
      await act(async () => root.unmount());
      root = createRoot(host);
    }
    await draw(Gone() as never);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits for the press where the page holds something not saved', async () => {
    await draw(Gone() as never, { byItself: false });
    expect(host.textContent).toContain('Load again');
    expect(reload).not.toHaveBeenCalled();
  });

  it('is drawn the app\'s own way, in the page\'s language', async () => {
    const caught = vi.fn();
    await draw(Gone() as never, { language: 'de-DE', onCaught: caught, instead: ({ sentence, again, gone }) => createElement('b', null, `${String(gone)}|${again}|${sentence}`) });
    expect(host.querySelector('b')?.textContent).toBe(`true|Neu laden|${screenWords('de-DE').gone}`);
    expect(caught).toHaveBeenCalledWith(expect.objectContaining({ message: GONE }));
  });
});

describe('a screen that breaks', () => {
  it('says so, and loads nothing by itself', async () => {
    await draw(Broken);
    expect(host.textContent).toBe('This screen stopped working. Load the page again.Load again');
    expect(reload).not.toHaveBeenCalled();
  });

  it('leaves a screen that draws alone', async () => {
    await draw(() => 'Orders');
    expect(host.textContent).toBe('Orders');
  });
});

describe('loadAnew', () => {
  const kept = () => {
    const values = new Map<string, string>();
    return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
  };

  const gone = new TypeError(GONE);
  const answers = () => Promise.resolve(true);

  it('does nothing without an answer, or where nobody could tell whether it had', async () => {
    expect(await loadAnew(gone, { answers: () => Promise.resolve(false), store: kept(), reload })).toBe(false);
    expect(await loadAnew(gone, { answers, reload, store: { getItem: () => null, setItem: () => undefined } })).toBe(false);
    expect(await loadAnew(gone, { answers, reload, store: { getItem: () => { throw new Error('denied'); }, setItem: () => undefined } })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not load again on the word of a clock that was set back', async () => {
    const store = kept();
    expect(await loadAnew(gone, { answers, store, reload, now: 5_000_000 })).toBe(true);
    expect(await loadAnew(gone, { answers, store, reload, now: 1_000 })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('gives a file up after the second time, and not another one, nor the same the day after', async () => {
    const store = kept();
    const at = (n: number, error: unknown = gone) => loadAnew(error, { answers, store, reload, now: 1_000_000 + n * ANEW_AFTER_MS });
    expect([await at(0), await at(1), await at(2), await at(9)]).toEqual([true, true, false, false]);
    expect(await at(10, new TypeError('Failed to fetch dynamically imported module: /assets/Till-9.js'))).toBe(true);
    expect([await at(11), await at(12), await at(13), await at(12 + 144)]).toEqual([true, true, false, true]);
  });

  it('is loaded once where two screens ask together', async () => {
    const store = kept();
    expect(await Promise.all([1, 2].map(() => loadAnew(gone, { answers, store, reload })))).toEqual([true, false]);
  });
});

describe('a missing file', () => {
  it.each([GONE, 'error loading dynamically imported module: /a.js', 'Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type.", 'Unable to preload CSS for /assets/a.css'])('is told by what the browser says: %s', (message) => {
    expect(isMissingFile(new TypeError(message))).toBe(true);
  });
  it.each([new TypeError('Failed to fetch'), new Error('x is undefined'), null, 'text', { message: 4 }])('is no other failure', (error) => {
    expect(isMissingFile(error)).toBe(false);
  });
});

describe('the words', () => {
  it('stand in eight languages, each its own', () => {
    expect(SCREEN_LANGUAGES).toHaveLength(8);
    for (const part of ['gone', 'broke', 'again'] as const) expect(new Set(SCREEN_LANGUAGES.map((one) => screenWords(one)[part])).size, part).toBe(8);
  });
  it('are found by the short name, by the other spelling, and in English for a language the kit has not', () => {
    expect(screenWords('de')).toBe(screenWords('de-DE'));
    expect(screenWords('zh_TW')).toBe(screenWords('zh-TW'));
    expect(screenWords('ar')).toBe(screenWords('ar-EG'));
    expect(screenWords('pt-BR')).toBe(screenWords('en-US'));
  });
});
