// SPDX-License-Identifier: MIT
/**
 * THE WORKER ITSELF, run as the browser runs it: the script that is served,
 * in a world of its own with a cache, a server and a clock the test holds.
 * Real browsers run the same script in the end-to-end suite.
 */
import { createHash } from 'node:crypto';
import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OFFLINE_WORKER, OFFLINE_WORKER_LEAVING } from '../src/offline/worker.js';

const ORIGIN = 'https://desk.example.test';
const CODE = '/api/v1/add-ons/rounds/pages/mine/bundle';
const PAGE = '/add-ons/rounds/mine';
const hash = (text: string): string => createHash('sha256').update(text).digest('hex');
type Answer = Record<string, unknown>;
type Handler = (event: Record<string, unknown>) => void;

/** One browser: what it keeps outlives each worker started in it. */
function phone() {
  const stores = new Map<string, Map<string, Response>>();
  const at = (request: string | { url: string }): string => new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
  // As a browser does it: opening makes a cache that is not there, and one thrown away stays with whoever has it open, unseen by the next.
  const cacheOf = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const held = stores.get(name)!;
    return {
      match: async (request: string | { url: string }) => held.get(at(request))?.clone(),
      put: async (request: string | { url: string }, response: Response) => void held.set(at(request), response),
      keys: async () => [...held.keys()].map((url) => ({ url })),
      delete: async (request: string | { url: string }) => held.delete(at(request)),
    };
  };
  const caches = {
    open: async (name: string) => cacheOf(name),
    has: async (name: string) => stores.has(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (request: string | { url: string }, more: { cacheName: string }) => stores.get(more.cacheName)?.get(at(request))?.clone(),
  };
  /** The sign-out of a page in any tab: it throws the caches away itself, and the worker is not told. */
  const signOut = (): void => {
    for (const name of [...stores.keys()]) if (name.startsWith('adminium-offline:')) stores.delete(name);
  };

  /** The server: files by address, and the list it gives. */
  const server = {
    files: new Map<string, string>([['/index.html', '<html>v1'], ['/assets/a.js', 'a1'], [CODE, 'code 1']]),
    status: 200,
    /** The status is a proxy's, not Adminium's. */
    proxy: false,
    line: 'there' as 'there' | 'gone' | 'hangs',
    opens: [PAGE] as string[],
    why: undefined as string | undefined,
    words: null as Record<string, string> | null,
    /** A file the list names with a hash that is not what is served. */
    wrong: null as string | null,
    /** What the page's own address answers, where the server says no before any code of the page runs. */
    page: 200,
    asked: [] as string[],
  };
  const list = () => {
    if (server.opens.length === 0) return { version: null, opens: [], shell: null, files: [], person: 'u1', left: 0, why: server.why ?? 'nothing' };
    const files = [...server.files].map(([url, text]) => ({ url, sha256: url === server.wrong ? hash('something else') : hash(text) }));
    return { version: hash(JSON.stringify(files)).slice(0, 8), opens: server.opens, shell: '/index.html', files, person: 'u1', left: 1000, ...(server.words === null ? {} : { words: server.words }) };
  };
  const fetch = vi.fn((request: string | { url: string }, init: { signal?: AbortSignal } = {}): Promise<Response> => {
    const url = new URL(at(request));
    server.asked.push(url.pathname);
    if (server.line === 'gone') return Promise.reject(new TypeError('Failed to fetch'));
    if (server.line === 'hangs') return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    if (url.pathname === '/api/v1/offline/files') return Promise.resolve(server.status === 200 ? Response.json({ data: list() }) : server.proxy ? new Response('404 page not found', { status: server.status }) : Response.json({ error: { code: 'SAID_NO', message: 'no', requestId: 'r1' } }, { status: server.status }));
    if (server.page !== 200 && url.pathname.startsWith(PAGE)) return Promise.resolve(new Response('no', { status: server.page }));
    const text = server.files.get(url.pathname);
    return Promise.resolve(text === undefined ? new Response('server', { status: 200 }) : new Response(text, { headers: { 'content-type': 'text/plain', 'x-request-id': 'r' } }));
  });

  const start = (script = OFFLINE_WORKER, scope = '/add-ons/') => {
    const handlers = new Map<string, Handler>();
    const unregister = vi.fn(async () => true);
    const self = {
      registration: { scope: `${ORIGIN}${scope}`, unregister },
      location: { origin: ORIGIN },
      clients: { claim: async () => undefined },
      skipWaiting: vi.fn(),
      addEventListener: (name: string, run: Handler) => handlers.set(name, run),
    };
    // No database: what the worker does with the kept rows is held to in the browsers.
    vm.runInNewContext(script, { self, caches, fetch, crypto, URL, Response, Headers, AbortController, Uint8Array, setTimeout, clearTimeout, Date, indexedDB: { open: () => { throw new Error('none'); } } });
    const waited = async (name: string, more: Record<string, unknown> = {}): Promise<void> => {
      let until: Promise<unknown> = Promise.resolve();
      handlers.get(name)!({ waitUntil: (work: Promise<unknown>) => { until = work; }, ...more });
      await until;
    };
    const tell = async (data: Record<string, unknown>): Promise<Answer> => {
      const said: Answer[] = [];
      await waited('message', { data: { type: 'adminium-offline', ...data }, ports: [{ postMessage: (answer: Answer) => said.push(answer) }] });
      return said[0]!;
    };
    /** What a request gets: the worker's answer as text, or null when it passes the worker by. */
    const ask = async (path: string, more: { mode?: string; method?: string; origin?: string } = {}): Promise<Response | null> => {
      let answer: Promise<Response> | null = null;
      let after: Promise<unknown> = Promise.resolve();
      handlers.get('fetch')!({ waitUntil: (work: Promise<unknown>) => { after = work; }, request: { url: `${more.origin ?? ORIGIN}${path}`, method: more.method ?? 'GET', mode: more.mode ?? 'cors' }, respondWith: (given: Promise<Response>) => { answer = given; } });
      const given = answer === null ? null : await (answer as Promise<Response>);
      await after;
      return given;
    };
    return { self, unregister, waited, tell, ask, renew: (held = false) => tell({ act: 'renew', held }), open: (path = PAGE) => ask(path, { mode: 'navigate' }) };
  };
  const files = (): string[] => [...stores].flatMap(([name, held]) => (name.endsWith('|now') ? [] : [...held.keys()].map((url) => new URL(url).pathname))).sort();
  return { stores, server, start, files, caches, signOut, fetch };
}

let on: ReturnType<typeof phone>;
beforeEach(() => {
  on = phone();
});
afterEach(() => vi.useRealTimers());

describe('what it keeps', () => {
  it('is the listed files and nothing else, without the headers of one answer', async () => {
    const worker = on.start();
    expect(await worker.renew()).toMatchObject({ state: 'kept', changed: true, person: 'u1' });
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
    on.server.line = 'gone';
    const page = await worker.open();
    expect(await page!.text()).toBe('<html>v1');
    expect(page!.headers.get('x-request-id')).toBeNull();
    // Never taken from the browser's own memory once a newer one is served.
    expect(page!.headers.get('cache-control')).toBe('no-cache');
  });

  it('is nothing at all when one file is not what the list says', async () => {
    on.server.wrong = CODE;
    const worker = on.start();
    expect(await worker.renew()).toMatchObject({ state: 'failed' });
    expect(on.files()).toEqual([]);
  });

  it('is held to the list again each time: a planted file goes, a changed one is fetched anew', async () => {
    const worker = on.start();
    await worker.renew();
    const set = [...on.stores.keys()].find((name) => !name.endsWith('|now'))!;
    on.stores.get(set)!.set(`${ORIGIN}${CODE}`, new Response('planted'));
    on.stores.get(set)!.set(`${ORIGIN}/assets/planted.js`, new Response('planted'));
    expect(await worker.renew()).toMatchObject({ state: 'kept', changed: false });
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
    on.server.line = 'gone';
    expect(await (await worker.ask(CODE))!.text()).toBe('code 1');
  });
});

describe('when it answers', () => {
  it('stands in only for what is listed, only without a signal, and lets everything else by', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.files.set('/assets/a.js', 'a newer one');
    expect(await (await worker.ask('/assets/a.js'))!.text()).toBe('a newer one');
    on.server.line = 'gone';
    expect(await (await worker.ask('/assets/a.js'))!.text()).toBe('a1');
    for (const [path, more] of [
      ['/api/v1/bootstrap', {}],
      ['/api/v1/data/c1/stops', {}],
      ['/assets/other.js', {}],
      ['/assets/a.js?x=1', {}],
      [CODE, { method: 'POST' }],
      ['/assets/a.js', { origin: 'https://elsewhere.example' }],
      ['/add-ons/rounds/office', { mode: 'navigate' }],
      ['/add-ons/rounds/mine-too', { mode: 'navigate' }],
    ] as const) {
      expect(await worker.ask(path, more), path).toBeNull();
    }
    expect(await worker.open(`${PAGE}/42`)).not.toBeNull();
  });

  it('a worker the browser has just woken knows what the one before it kept', async () => {
    await on.start().renew();
    on.server.line = 'gone';
    expect(await (await on.start().open())!.text()).toBe('<html>v1');
  });

  it('waits three seconds for a line that hangs, then leaves it alone until the server is heard', async () => {
    vi.useFakeTimers();
    const worker = on.start();
    await worker.renew();
    on.server.line = 'hangs';
    let shown = '';
    const first = worker.ask('/assets/a.js').then(async (answer) => { shown = await answer!.text(); });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(shown).toBe('');
    await vi.advanceTimersByTimeAsync(200);
    await first;
    expect(shown).toBe('a1');
    on.server.asked.length = 0;
    expect(await (await worker.ask(CODE))!.text()).toBe('code 1');
    expect(on.server.asked).toEqual([]);
    // Heard again: the next file is the server's.
    on.server.line = 'there';
    await worker.renew(true);
    on.server.files.set(CODE, 'code 2');
    expect(await (await worker.ask(CODE))!.text()).toBe('code 2');
  });

  it('a page opened once more after the kept one stood in for a line that hung: the server is asked', async () => {
    vi.useFakeTimers();
    const worker = on.start();
    await worker.renew();
    on.server.line = 'hangs';
    const first = worker.open();
    await vi.advanceTimersByTimeAsync(3_100);
    expect(await (await first)!.text()).toBe('<html>v1');
    on.server.line = 'there';
    on.server.asked.length = 0;
    // Its files still leave the line alone; the same page again does not.
    expect(await (await worker.ask(CODE))!.text()).toBe('code 1');
    expect(on.server.asked).toEqual([]);
    expect(await (await worker.open())!.text()).toBe('server');
    expect(on.server.asked).toContain(PAGE);
  });

  it('a request that failed at once says nothing about the next one', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.line = 'gone';
    await worker.ask('/assets/a.js');
    on.server.line = 'there';
    on.server.files.set(CODE, 'code 2');
    expect(await (await worker.ask(CODE))!.text()).toBe('code 2');
  });

  it('a side\'s other pages say they need a connection, in words and without a script', async () => {
    on.server.opens = ['/apps/tours/staff/today'];
    on.server.words = { lang: 'en-US', dir: 'ltr', title: 'Needs <a> connection', body: 'None now.', open: 'Open' };
    const worker = on.start(OFFLINE_WORKER, '/apps/tours/staff/');
    await worker.renew();
    on.server.line = 'gone';
    const page = await worker.open('/apps/tours/staff/reports');
    expect(page!.status).toBe(503);
    expect(page!.headers.get('content-security-policy')).toContain("default-src 'none'");
    const text = await page!.text();
    expect(text).toContain('Needs &#60;a&#62; connection');
    expect(text).not.toMatch(/<script/i);
  });
});

describe('a new version', () => {
  it('takes the old one\'s place whole, and waits while saves do', async () => {
    const worker = on.start();
    const { version } = await worker.renew();
    on.server.files.set(CODE, 'code 2');
    expect(await worker.renew(true)).toMatchObject({ state: 'held', version, newest: expect.not.stringMatching(String(version)) });
    on.server.line = 'gone';
    expect(await (await worker.ask(CODE))!.text()).toBe('code 1');
    on.server.line = 'there';
    expect(await worker.renew()).toMatchObject({ state: 'kept', changed: true });
    on.server.line = 'gone';
    expect(await (await worker.ask(CODE))!.text()).toBe('code 2');
    expect([...on.stores.keys()]).toHaveLength(2);
  });

  it('that does not arrive whole leaves the old one standing', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.files.set(CODE, 'code 2');
    on.server.wrong = '/assets/a.js';
    expect(await worker.renew()).toMatchObject({ state: 'unheard' });
    on.server.line = 'gone';
    expect(await (await worker.ask(CODE))!.text()).toBe('code 1');
    expect([...on.stores.keys()]).toHaveLength(2);
  });
});

describe('when it lets go', () => {
  it.each([401, 403, 404])('the server says %i: everything goes, and nothing opens', async (status) => {
    const worker = on.start();
    await worker.renew();
    on.server.status = status;
    expect(await worker.renew()).toEqual({ state: 'refused', status, code: 'SAID_NO' });
    expect(on.stores.size).toBe(0);
    on.server.line = 'gone';
    expect(await worker.open()).toBeNull();
  });

  it.each([401, 403, 404])('a proxy says %i while the server restarts: nothing goes, and the page still opens', async (status) => {
    const worker = on.start();
    await worker.renew();
    Object.assign(on.server, { status, proxy: true });
    expect(await worker.renew()).toEqual({ state: 'unheard' });
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
    on.server.line = 'gone';
    expect(await worker.open()).not.toBeNull();
  });

  it('the page itself is refused: no code of it runs to hear so, and the list is asked by the worker', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.page = 403;
    on.server.opens = [];
    expect((await worker.open())!.status).toBe(403);
    expect(worker.unregister).toHaveBeenCalled();
    expect(on.files()).toEqual([]);
  });

  it('a page refused for a moment, while the list still names it, keeps what is here', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.page = 404;
    await worker.open();
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
  });

  it('a server that is not well, or not there, changes nothing', async () => {
    const worker = on.start();
    await worker.renew();
    on.server.status = 502;
    expect(await worker.renew()).toEqual({ state: 'unheard' });
    on.server.line = 'gone';
    expect(await worker.renew()).toEqual({ state: 'unheard' });
    expect(await worker.open()).not.toBeNull();
  });

  it('nothing is listed any more: it empties itself and leaves, and touches no other cache', async () => {
    const worker = on.start();
    await worker.renew();
    on.stores.set('adminium-offline:1:/apps/tours/staff/|now', new Map());
    on.stores.set('somebody-elses', new Map());
    on.server.opens = [];
    on.server.why = 'off';
    expect(await worker.renew()).toEqual({ state: 'left', why: 'off' });
    expect(worker.unregister).toHaveBeenCalled();
    expect([...on.stores.keys()]).toEqual(['adminium-offline:1:/apps/tours/staff/|now', 'somebody-elses']);
  });

  it('somebody signed out from a page: neither a woken worker nor a request without a signal makes a cache anew', async () => {
    const worker = on.start();
    await worker.renew();
    on.signOut();
    on.server.line = 'gone';
    await expect(worker.open()).rejects.toThrow('Failed to fetch');
    await expect(worker.ask('/assets/a.js')).rejects.toThrow('Failed to fetch');
    expect([...on.stores.keys()]).toEqual([]);
    const woken = on.start();
    await expect(woken.open()).rejects.toThrow('Failed to fetch');
    expect(await woken.renew()).toEqual({ state: 'unheard' });
    expect([...on.stores.keys()]).toEqual([]);
  });

  it.each([
    ['the list was asked for', '/api/v1/offline/files', false],
    ['the files were fetched, the first time', '/assets/a.js', false],
    ['the files of a new version were fetched', '/assets/a.js', true],
  ])('somebody signed out while %s: nothing is written back, and nothing opens', async (_when, path, again) => {
    const worker = on.start();
    if (again) {
      await worker.renew();
      on.server.files.set('/assets/a.js', 'a2');
    }
    const answer = on.fetch.getMockImplementation()!;
    on.fetch.mockImplementation(async (request, init) => {
      const given = await answer(request, init);
      if (new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname === path) on.signOut();
      return given;
    });
    expect(await worker.renew()).toEqual({ state: 'unheard', why: 'emptied' });
    expect([...on.stores.keys()]).toEqual([]);
    on.fetch.mockImplementation(answer);
    on.server.line = 'gone';
    expect(await worker.open()).toBeNull();
    // Signed in again: kept anew, by the same worker.
    on.server.line = 'there';
    expect(await worker.renew()).toMatchObject({ state: 'kept', changed: true });
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
  });

  it.each(['/api/v1/offline/files', '/assets/a.js', '/index.html'])('somebody signed out at %s while a new version came of which one file is not served: nothing stays, and nothing opens', async (path) => {
    const worker = on.start();
    await worker.renew();
    on.server.files.set('/assets/a.js', 'a2');
    on.server.files.set('/index.html', '<html>v2');
    const answer = on.fetch.getMockImplementation()!;
    let out = false;
    on.fetch.mockImplementation(async (request, init) => {
      const where = new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname;
      const given = await answer(request, init);
      if (where === path && !out) {
        out = true;
        on.signOut();
      }
      return where === '/assets/a.js' && out ? new Response('no', { status: 500 }) : given;
    });
    await worker.renew();
    expect([...on.stores.keys()]).toEqual([]);
    on.fetch.mockImplementation(answer);
    on.server.line = 'gone';
    expect(await worker.open().catch(() => null)).toBeNull();
  });

  it('signed out and in again under one worker: what it remembers without its files counts for nothing', async () => {
    const worker = on.start();
    await worker.renew();
    on.signOut();
    on.server.files.set('/assets/a.js', 'a2');
    expect(await worker.renew(true)).toMatchObject({ state: 'kept', changed: true });
    expect(on.files()).toEqual([CODE, '/assets/a.js', '/index.html']);
  });

  it('told to leave while it fetches: nothing is written back', async () => {
    const worker = on.start();
    const looking = worker.renew();
    expect(await worker.tell({ act: 'leave' })).toEqual({ state: 'left', why: 'asked' });
    await looking;
    expect([...on.stores.keys()]).toEqual([]);
  });

  it('a newer script throws an older layout away, and the leaving one everything', async () => {
    on.stores.set('adminium-offline:0:/add-ons/|a1', new Map([[`${ORIGIN}/assets/old.js`, new Response('old')]]));
    const worker = on.start();
    await worker.waited('activate');
    expect(on.files()).toEqual([]);
    expect([...on.stores.keys()].filter((name) => name.startsWith('adminium-offline:0:'))).toEqual([]);
    await worker.renew();
    const leaving = on.start(OFFLINE_WORKER_LEAVING);
    await leaving.waited('install');
    expect(leaving.self.skipWaiting).toHaveBeenCalled();
    await leaving.waited('activate');
    expect(on.stores.size).toBe(0);
    expect(leaving.unregister).toHaveBeenCalled();
    expect(await leaving.renew()).toEqual({ state: 'left', why: 'off' });
  });

  it('hears nothing but its own message', async () => {
    const worker = on.start();
    await worker.renew();
    await worker.waited('message', { data: { type: 'other', act: 'leave' }, ports: [] });
    await worker.waited('message', { data: null, ports: [] });
    expect(on.stores.size).toBe(2);
    expect(await worker.tell({ act: 'leave' })).toEqual({ state: 'left', why: 'asked' });
    expect(on.stores.size).toBe(0);
  });
});
