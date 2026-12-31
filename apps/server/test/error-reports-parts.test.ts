// SPDX-License-Identifier: MIT
/**
 * The parts of an error report, each alone: the times by route and hour, the
 * browser's family, a page's lines against the files really served, and the
 * patterns a route, a job and a schedule are called by.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { browserOf, browserPlaces, isWorthTelling } from '../src/error-reports/browser.js';
import { SENT_KEPT_MS, errorReportFiles } from '../src/error-reports/files.js';
import { watchCrashes } from '../src/error-reports/install.js';
import { withPageErrors } from '../src/error-reports/page-script.js';
import { createPlaces, ownCodeRoots } from '../src/error-reports/places.js';
import { appOfRoute, isTimed, jobRoute, routePattern, scheduleRoute } from '../src/error-reports/routes.js';
import { HOUR_MS, createSpeedTotals } from '../src/error-reports/speed.js';

const NOON = Date.UTC(2026, 11, 31, 12);
let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'error-parts-'));
  await mkdir(join(root, 'assets', 'milo'), { recursive: true });
  await writeFile(join(root, 'assets', 'index-Bx3f_9.js'), '');
  await writeFile(join(root, 'assets', 'milo', 'loader.js'), '');
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('the times', () => {
  it('are a route’s typical, slow and slowest in an hour, sent once the hour is over', () => {
    const speed = createSpeedTotals();
    for (let i = 0; i < 90; i += 1) speed.add('/a', NOON + i, 12);
    for (let i = 0; i < 9; i += 1) speed.add('/a', NOON + i, 260);
    speed.add('/a', NOON, 4_321.4);
    speed.add('/a', NOON, Number.NaN);
    speed.add('/a', NOON + HOUR_MS, 1);
    expect(speed.take(NOON + 10)).toEqual([]);
    expect(speed.take(NOON + HOUR_MS)).toEqual([{ route: '/a', hour: NOON, requests: 100, typical: 20, slow: 300, slowest: 4_321 }]);
    expect(speed.take(NOON + HOUR_MS)).toEqual([]);
    expect(speed.take(NOON + HOUR_MS, true)).toEqual([{ route: '/a', hour: NOON + HOUR_MS, requests: 1, typical: 1, slow: 1, slowest: 1 }]);
  });

  it('hold a bounded number of patterns, the busiest sent first', () => {
    const speed = createSpeedTotals();
    for (let i = 0; i < 700; i += 1) speed.add(`/r${String(i)}`, NOON, 1);
    speed.add('/r5', NOON, 1);
    const first = speed.take(NOON, true);
    expect(first).toHaveLength(300);
    expect(first[0]!.route).toBe('/r5');
    expect(speed.take(NOON, true)).toHaveLength(300);
    expect(speed.take(NOON, true)).toEqual([]);
  });
});

describe('a browser', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0', 'Edge 141'],
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36', 'Chrome 141'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1', 'Safari 26'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0', 'Firefox 143'],
    ['Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0 Mobile Safari/537.36', 'Samsung Internet 29'],
    ['curl/8.1', null],
    [undefined, null],
  ])('%s is %s', (agent, name) => {
    expect(browserOf(agent)).toBe(name);
  });

  it('names only files this server really serves, from either shape of stack', () => {
    const chrome = 'TypeError: at https://x.example/assets/index-Bx3f_9.js:1:1\n    at a (https://x.example/assets/index-Bx3f_9.js:3:44)\n    at https://x.example/assets/milo/loader.js:1:9\n    at https://x.example/assets/dana-price.js:1:9';
    expect(browserPlaces({ message: 'at https://x.example/assets/index-Bx3f_9.js:1:1', stack: chrome }, root)).toEqual(['assets/index-Bx3f_9.js:3:44', 'assets/milo/loader.js:1:9']);
    expect(browserPlaces({ stack: 'a@https://x.example/assets/index-Bx3f_9.js:3:44\n@https://x.example/assets/index-Bx3f_9.js:3:44' }, root)).toEqual(['assets/index-Bx3f_9.js:3:44']);
    expect(browserPlaces({ stack: chrome }, null)).toEqual([]);
    expect(browserPlaces({ stack: 'at https://x.example/assets/../../etc/passwd.js:1:1' }, root)).toEqual([]);
  });

  it('is not asked about what nobody can fix', () => {
    expect(isWorthTelling({ name: 'TypeError', message: 'x is undefined' })).toBe(true);
    for (const message of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'Importing a module script failed.', 'ResizeObserver loop completed with undelivered notifications.']) expect(isWorthTelling({ message }), message).toBe(false);
    expect(isWorthTelling({ name: 'AbortError' })).toBe(false);
  });
});

describe('a line of our own code', () => {
  it('is told by its file’s name inside our folders, never by the folder', () => {
    expect(ownCodeRoots().map((one) => one.name)).toEqual(expect.arrayContaining(['', '@adminium/meta/', '@adminium/manifest/']));
    const places = createPlaces([{ dir: root, name: '@adminium/meta/' }]);
    const error = new Error('x');
    error.stack = `Error: x\n    at a (file://${root}/assets/index-Bx3f_9.js:4:1)\n    at b (${root}/assets/gone.js:4:1)\n    at c (/elsewhere/a.js:4:1)`;
    expect(places.of(error)).toEqual(['@adminium/meta/assets/index-Bx3f_9.js:4']);
    expect(places.paths(error)).toEqual([`${root}/assets/index-Bx3f_9.js`, `${root}/assets/gone.js`, '/elsewhere/a.js']);
    for (const thrown of [null, 'x', { stack: 7 }, {}]) expect(places.of(thrown)).toEqual([]);
  });
});

describe('a route, a job and a schedule', () => {
  it('are called by our own patterns, an installed app’s part left out', () => {
    expect(routePattern('/apps/hollis/customer/*')).toBe('/apps/:app/customer/*');
    expect(routePattern('/apps/:key/pages')).toBe('/apps/:key/pages');
    expect(routePattern(undefined)).toBeNull();
    expect(appOfRoute('/apps/hollis/staff')).toBe('hollis');
    expect(appOfRoute('/api/v1/apps')).toBeNull();
    expect([isTimed('/api/v1/data/:connectionId/:table'), isTimed('/ws'), isTimed('/api/v1/events'), isTimed('/healthz')]).toEqual([true, false, false, false]);
    expect(jobRoute('add-on:hollis:sent')).toBe('job:add-on');
    expect(jobRoute('email.send')).toBe('job:email.send');
    expect(jobRoute('Dana Price')).toBeNull();
    expect(scheduleRoute('outbox')).toBe('schedule:outbox');
  });
});

describe('what is kept', () => {
  const batch = { v: 1 as const, version: '0.4.30', errors: [], speed: [] };
  const line = (at: number): string => `${JSON.stringify({ at, batch })}\n`;

  it('is every batch of ninety days, and none that is older', async () => {
    const files = errorReportFiles(join(root, 'data'));
    // One every ten minutes for a hundred days.
    const every = 600_000;
    const all = Array.from({ length: 100 * 144 }, (_, i) => NOON - i * every).reverse();
    await mkdir(files.dir, { recursive: true });
    await writeFile(join(files.dir, 'sent.jsonl'), `${all.map(line).join('')}{"at":17,"ba`);
    // Before anything cuts the list back, the page already has the ninety days alone.
    expect(await files.sent(1, null, NOON)).toMatchObject({ total: 90 * 144, rows: [{ at: NOON }], next: NOON });
    await files.trim(NOON);
    const lines = (await readFile(join(files.dir, 'sent.jsonl'), 'utf8')).trim().split('\n');
    expect([lines.length, lines[0]]).toEqual([90 * 144, line(NOON - SENT_KEPT_MS + every).trim()]);
    // Cut back as reports are sent, too.
    for (let i = 1; i <= 51; i += 1) await files.keepSent(batch, NOON + i * every);
    expect((await readFile(join(files.dir, 'sent.jsonl'), 'utf8')).trim().split('\n')).toHaveLength(90 * 144);
  });

  it('is given a part at a time, with none left out and none twice', async () => {
    const files = errorReportFiles(join(root, 'parts'));
    // Two of them in one millisecond, where a part would end.
    const days = [1, 2, 3, 4, 4, 5, 6].map((one) => NOON + one);
    await mkdir(files.dir, { recursive: true });
    await writeFile(join(files.dir, 'sent.jsonl'), days.map(line).join(''));
    const seen: number[][] = [];
    for (let before: number | null = null, more = true; more; ) {
      const part = await files.sent(3, before, NOON + 10);
      expect(part.total).toBe(7);
      seen.push(part.rows.map((row) => row.at - NOON));
      before = part.next;
      more = before !== null;
    }
    expect(seen).toEqual([[6, 5, 4, 4], [3, 2, 1]]);
    expect(await errorReportFiles(join(root, 'none')).sent(3, null, NOON)).toEqual({ total: 0, rows: [], next: null });
  });
});

describe('the script of a customer page', () => {
  it('is the first thing in the head, told only which app or page it is on', () => {
    expect(withPageErrors('<html><head lang="x"><title>a</title></head></html>', { app: 'sh"op' })).toBe('<html><head lang="x"><script src="/x/assets/errors.js" data-app="sh&quot;op"></script><title>a</title></head></html>');
    expect(withPageErrors('<head></head>', { screen: undefined })).toBe('<head><script src="/x/assets/errors.js"></script></head>');
    expect(withPageErrors('no head', { app: 'shop' })).toBe('no head');
  });
});

describe('a crash', () => {
  it('is told to the server that runs now, once a process listens', () => {
    const heard: unknown[] = [];
    const listeners: ((error: Error) => void)[] = [];
    const proc = { on: (_event: string, listener: (error: Error) => void) => void listeners.push(listener) } as never;
    watchCrashes({ crashed: () => heard.push('first') } as never, proc);
    watchCrashes({ crashed: () => heard.push('second') } as never, proc);
    expect(listeners).toHaveLength(1);
    listeners[0]!(new Error('x'));
    watchCrashes(null, proc);
    listeners[0]!(new Error('x'));
    expect(heard).toEqual(['second']);
  });
});
