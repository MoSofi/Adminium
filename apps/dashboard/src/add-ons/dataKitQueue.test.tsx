// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * THE SESSION AN OFFLINE QUEUE SENDS THROUGH (`useQueueSession`), and what is
 * left on the device at a sign-out.
 *
 * - a create carries the retry key, a change what the screen saw, a button
 *   the state it was pressed in;
 * - no answer is told apart from a refusal, by the shapes the queue reads;
 * - somebody else signed in on this browser: nothing is sent as them;
 * - only files of the add-on's own tables go, and no other call does;
 * - a sign-out counts this person's unsent saves, and deletes only theirs.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfToken } from '../app/api.js';
import { bootstrapQuery } from '../app/bootstrap.js';
import { jsonResponse } from '../test/fixtures.js';
import { AddOnInstallContext, AddOnKeyContext } from './data-kit/context.js';
import { useQueueSession } from './data-kit/queue.js';
import type { KitReply } from './data-kit/resolve.js';
import { clearSaves, notYetTold, unsentSaves, waitingSaves } from './deviceSaves.js';

const KIT: KitReply = {
  connectionId: 'cnx_1',
  tables: {
    stops: {
      id: 'public.deliveries_stops',
      can: { read: true, create: false, update: true, delete: false },
      unreadable: [],
      states: { column: 'state', moves: { planned: ['out'], out: ['done'] }, actions: [{ id: 'arrive', kind: 'move', from: ['out'] }] },
    },
    proofs: { id: 'public.deliveries_proofs', can: { read: true, create: true, update: true, delete: false }, unreadable: [] },
  },
  hosts: [],
  has: {},
};
const STOPS = '/api/v1/data/cnx_1/public.deliveries_stops';
const PROOFS = '/api/v1/data/cnx_1/public.deliveries_proofs';

let asked: { url: string; method: string; body: unknown; headers: Record<string, string> }[];
let answer: () => Response | Promise<Response>;
let client: QueryClient;
const signedIn = (id: string): void => void client.setQueryData(bootstrapQuery().queryKey, { user: { id }, prefs: { locale: 'en_US' }, roles: [] } as never);

async function session(install: string | null = null) {
  const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={client}>
      <AddOnKeyContext.Provider value="deliveries">
        <AddOnInstallContext.Provider value={install}>
          <Suspense fallback="…">{children}</Suspense>
        </AddOnInstallContext.Provider>
      </AddOnKeyContext.Provider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useQueueSession(), { wrapper });
  await waitFor(() => expect(hook.result.current).not.toBeNull());
  return hook;
}

beforeEach(() => {
  asked = [];
  setCsrfToken('csrf-1');
  answer = () => jsonResponse(200, { data: { id: 7, state: 'out' } });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  signedIn('usr_dana');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/kit')) return jsonResponse(200, KIT);
      asked.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body, headers: (init?.headers ?? {}) as Record<string, string> });
      return answer();
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('what it sends', () => {
  it('goes to the add-on\'s own tables, with the retry key, what was seen and the state pressed in', async () => {
    const { result, rerender } = await session();
    const queue = result.current;
    expect(queue.storeName).toBe('adminium-queue:add-on.deliveries:cnx_1:usr_dana');
    expect(await queue.create('proofs', { stop_id: 7 }, 'k'.repeat(32))).toEqual({ state: 'saved', row: { id: 7, state: 'out' } });
    await queue.update('stops', 7, { note: 'x' }, { seen: { note: null } });
    await queue.act('stops', 7, 'arrive', 'out', { values: { note: 'y' } });
    await queue.act('stops', 7, 'done', 'out');
    await queue.get('stops', 7);
    await queue.list('proofs', { where: { column: 'photo', op: 'eq', value: 'file_1' }, limit: 1 });
    expect(asked.map((call) => [call.method, call.url.split('?')[0], call.body])).toEqual([
      ['POST', PROOFS, { values: { stop_id: 7 }, clientKey: 'k'.repeat(32) }],
      ['PATCH', `${STOPS}/7`, { values: { note: 'x' }, seen: { note: null } }],
      ['POST', `${STOPS}/7/actions/arrive`, { from: 'out', values: { note: 'y' } }],
      ['PATCH', `${STOPS}/7`, { values: { state: 'done' }, from: 'out' }],
      ['GET', `${STOPS}/7`, undefined],
      ['GET', PROOFS, undefined],
    ]);
    // Each says whose it is, so that the server can refuse it for anybody else.
    expect(asked.map((call) => call.headers['x-adminium-as'])).toEqual(asked.map(() => 'usr_dana'));
    rerender();
    expect(result.current).toBe(queue);
    await expect(queue.create('people', {}, 'k')).rejects.toThrow('is not a table of deliveries');
  });

  it('each copy of an add-on has a store of its own', async () => {
    const queue = (await session('ins_2')).result.current;
    expect(queue.storeName).toBe('adminium-queue:add-on.deliveries.ins_2:cnx_1:usr_dana');
    await queue.get('stops', 7);
    expect(asked[0]!.headers).toMatchObject({ 'x-adminium-as': 'usr_dana;ins_2;cnx_1', 'x-adminium-install': 'ins_2' });
  });

  it('sends files of its own tables, and nothing else', async () => {
    const queue = (await session()).result.current;
    answer = () => jsonResponse(201, { data: { id: 'file_9' } });
    const bytes = new Blob(['abc'], { type: 'image/jpeg' });
    // A page's own name for the table, and the one a part gave: the same table, on the add-on's own connection.
    for (const table of ['proofs', 'public.deliveries_proofs']) {
      await expect(queue.call('POST', `/files?connectionId=cnx_other&table=${table}&column=photo&filename=a.jpg`, bytes, { 'content-type': 'image/jpeg' })).resolves.toEqual({ data: { id: 'file_9' } });
    }
    for (const call of asked) {
      expect(call.headers['x-adminium-as']).toBe('usr_dana');
      expect(call.url).toBe('/api/v1/files?connectionId=cnx_1&table=public.deliveries_proofs&column=photo&filename=a.jpg');
      expect(call.headers).toMatchObject({ 'content-type': 'image/jpeg', 'x-adminium-csrf': 'csrf-1' });
    }
    answer = () => new Response(null, { status: 204 });
    await expect(queue.call('DELETE', '/files/file_9')).resolves.toBeNull();
    const before = asked.length;
    await expect(queue.call('POST', '/files?table=public.shop_orders&column=photo', bytes)).rejects.toThrow('sends no file there');
    for (const [method, path] of [['GET', '/files/file_9'], ['DELETE', '/files/file_9/../../users/usr_1'], ['DELETE', '/files/a?x=1'], ['POST', '/users'], ['DELETE', '/data/cnx_1/t/1']] as const) {
      await expect(queue.call(method, path), path).rejects.toThrow('sends files only');
    }
    expect(asked).toHaveLength(before);
  });
});

describe('what it hears', () => {
  it('no answer and a server fault are "unknown"; a refusal is the server\'s', async () => {
    const queue = (await session()).result.current;
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    expect(await queue.create('proofs', {}, 'k')).toEqual({ state: 'unknown' });
    await expect(queue.get('stops', 7)).rejects.toMatchObject({ name: 'LostReply' });
    await expect(queue.call('DELETE', '/files/file_9')).rejects.toMatchObject({ name: 'LostReply' });
    answer = () => jsonResponse(503, { error: { code: 'UNAVAILABLE', message: 'x' } });
    expect(await queue.update('stops', 7, {})).toEqual({ state: 'unknown' });
    answer = () => jsonResponse(409, { error: { code: 'ROW_CHANGED', message: 'It changed.', details: { column: 'note' } } });
    expect(await queue.update('stops', 7, {})).toEqual({ state: 'refused', error: { status: 409, code: 'ROW_CHANGED', message: 'It changed.', details: { column: 'note' } } });
    answer = () => jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'x' } });
    expect(await queue.get('stops', 7)).toBeNull();
  });

  it('sends nothing as somebody else who signed in on this browser: the line waits', async () => {
    const queue = (await session()).result.current;
    signedIn('usr_omar');
    // 401: what a queue waits on.
    expect(await queue.create('proofs', {}, 'k')).toMatchObject({ state: 'refused', error: { status: 401, code: 'SESSION_CHANGED' } });
    await expect(queue.get('stops', 7)).rejects.toMatchObject({ status: 401 });
    await expect(queue.call('DELETE', '/files/file_9')).rejects.toMatchObject({ status: 401 });
    expect(asked).toEqual([]);
  });
});

describe('at a sign-out', () => {
  it('counts what this person has not sent, and deletes their stores alone', async () => {
    const DANA = 'adminium-queue:add-on.deliveries:cnx_1:usr_dana';
    const stores = new Map<string, { state: string; quiet?: boolean }[]>([
      [DANA, [{ state: 'waiting' }, { state: 'refused' }, { state: 'sent' }, { state: 'refused', quiet: true }]],
      ['adminium-queue:add-on.rota:cnx_1:usr_dana', [{ state: 'sending' }]],
      ['adminium-queue:add-on.deliveries:cnx_1:usr_omar', [{ state: 'waiting' }]],
      ['adminium-queue:crm:cnx_1:usr_dana', [{ state: 'waiting' }]],
      ['something-else', []],
    ]);
    const soon = <T,>(result: T) => {
      const request: { result: T; onsuccess?: () => void } = { result };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    };
    vi.stubGlobal('indexedDB', {
      databases: async () => [...stores.keys()].map((name) => ({ name, version: 1 })),
      open: (name: string) => soon({ objectStoreNames: { contains: (one: string) => one === 'lines' }, close: () => undefined, transaction: () => ({ objectStore: () => ({ getAll: () => soon(stores.get(name)) }) }) }),
      deleteDatabase: (name: string) => soon(void stores.delete(name)),
    });
    expect(await unsentSaves('usr_dana')).toBe(3);
    // A refused one is asked about, and holds no new version of a page back.
    const [deliveries, rota] = [{ addOnKey: 'deliveries' }, { addOnKey: 'rota' }];
    const without = (key: string) => ({ store: `adminium-queue:add-on.${key}:cnx_1:usr_dana`, saves: 1 });
    expect(await waitingSaves('usr_dana', [deliveries, rota])).toEqual({ waiting: 2, stranded: [] });
    // A store no page of the menu opens any more: the add-on gone, installed anew, or on another database.
    expect(await waitingSaves('usr_dana', [deliveries])).toEqual({ waiting: 1, stranded: [without('rota')] });
    expect(await waitingSaves('usr_dana', [deliveries, { ...rota, installId: 'mft_2' }])).toEqual({ waiting: 1, stranded: [without('rota')] });
    expect(await waitingSaves('usr_dana', [{ ...deliveries, connectionId: 'cnx_2' }, { ...rota, connectionId: null }])).toEqual({ waiting: 1, stranded: [without('deliveries')] });
    stores.set('adminium-queue:add-on.rota.mft_1:cnx_1:usr_dana', [{ state: 'waiting' }]);
    expect((await waitingSaves('usr_dana', [{ ...rota, installId: 'mft_1' }])).waiting).toBe(1);
    expect((await waitingSaves('usr_dana', [rota])).waiting).toBe(2);
    // Said once, until they are gone.
    expect(notYetTold([without('rota')])).toBe(1);
    expect(notYetTold([without('rota'), without('deliveries')])).toBe(1);
    expect(notYetTold([without('rota')])).toBe(0);
    expect(await clearSaves('usr_dana')).toBe(0);
    expect([...stores.keys()]).toEqual(['adminium-queue:add-on.deliveries:cnx_1:usr_omar', 'adminium-queue:crm:cnx_1:usr_dana', 'something-else']);
    expect(await unsentSaves('usr_dana')).toBe(0);
    expect(localStorage.getItem('adminium-queues-told')).toBeNull();
  });

  it('finds them in a browser that cannot list its databases, and says when one could not be deleted', async () => {
    const DANA = 'adminium-queue:add-on.deliveries:cnx_1:usr_dana';
    // Drawing the page is what notes its store.
    await session();
    expect(JSON.parse(localStorage.getItem('adminium-queues') ?? '[]')).toEqual([DANA]);
    let held = true;
    const stores = new Map([[DANA, [{ state: 'waiting' }]]]);
    const answering = <T,>(result: T, how: 'onsuccess' | 'onblocked' | 'onerror' = 'onsuccess') => {
      const request: { result: T } & Partial<Record<'onsuccess' | 'onblocked' | 'onerror', () => void>> = { result };
      queueMicrotask(() => request[how]?.());
      return request;
    };
    vi.stubGlobal('indexedDB', {
      open: (name: string) =>
        stores.has(name)
          ? answering({ objectStoreNames: { contains: () => true }, close: () => undefined, transaction: () => ({ objectStore: () => ({ getAll: () => answering(stores.get(name)) }) }) })
          : answering(null, 'onerror'),
      deleteDatabase: (name: string) => (held ? answering(undefined, 'onblocked') : answering(void stores.delete(name))),
    });
    expect(await unsentSaves('usr_omar')).toBe(0);
    expect(await unsentSaves('usr_dana')).toBe(1);
    // Another tab holds it: said, and looked for again at the next sign-out.
    expect(await clearSaves('usr_dana')).toBe(1);
    held = false;
    expect(await clearSaves('usr_dana')).toBe(0);
    expect(stores.size).toBe(0);
    expect(localStorage.getItem('adminium-queues')).toBeNull();
  });

  it('takes the mark of a page kept for use without a signal with it, and its workers, but nobody else\'s', async () => {
    vi.stubGlobal('indexedDB', undefined);
    localStorage.setItem('adminium-offline', 'usr_dana');
    const [ours, theirs] = [
      { scope: `${location.origin}/add-ons/`, active: { scriptURL: `${location.origin}/add-ons/sw.js`, postMessage: vi.fn((_said: unknown, ports: MessagePort[]) => ports[0]?.postMessage({ state: 'left' })) }, unregister: vi.fn(() => Promise.resolve(true)) },
      { scope: `${location.origin}/other/`, active: { scriptURL: `${location.origin}/other/worker.js`, postMessage: vi.fn() }, unregister: vi.fn(() => Promise.resolve(true)) },
    ];
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { getRegistrations: () => Promise.resolve([ours, theirs]) } });
    await clearSaves('usr_dana');
    expect(localStorage.getItem('adminium-offline')).toBeNull();
    expect(ours.unregister).toHaveBeenCalled();
    expect(theirs.unregister).not.toHaveBeenCalled();
  });

  it('is asked nothing in a browser that keeps none', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await unsentSaves('usr_dana')).toBe(0);
    await clearSaves('usr_dana');
  });
});
