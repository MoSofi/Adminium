// SPDX-License-Identifier: MIT
/**
 * The kept rows' database and the worker's registration, on small stand-ins
 * for what a browser has and Node has not. The same two run in real browsers
 * in the end-to-end suite.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { indexedKept, openKept, phoneKept } from '../../src/offline/kept.js';
import { dropOffline, leaveOffline, renewOffline } from '../../src/offline/worker.js';

afterEach(() => vi.unstubAllGlobals());

/** IndexedDB as far as the store uses it. */
function fakeIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();
  const opened: { onversionchange: (() => void) | null }[] = [];
  const later = (result: unknown) => {
    const request: { result?: unknown; onsuccess?: () => void } = {};
    queueMicrotask(() => {
      request.result = result;
      request.onsuccess?.();
    });
    return request;
  };
  const factory = {
    open: vi.fn(() => {
      const base = {
        onversionchange: null as (() => void) | null,
        onclose: null,
        close: vi.fn(),
        objectStoreNames: { contains: (name: string) => stores.has(name) },
        createObjectStore: (name: string) => stores.set(name, new Map()),
        transaction: () => {
          const tx: { oncomplete?: () => void; objectStore: (name: string) => unknown } = {
            objectStore: (name) => ({
              getAll: () => later(structuredClone([...stores.get(name)!.values()])),
              put: (value: { id: string }) => stores.get(name)!.set(value.id, structuredClone(value)),
              delete: (id: string) => stores.get(name)!.delete(id),
            }),
          };
          setTimeout(() => tx.oncomplete?.(), 0);
          return tx;
        },
      };
      opened.push(base);
      const request: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: base };
      queueMicrotask(() => {
        if (stores.size === 0) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    }),
  };
  return { factory: factory as unknown as IDBFactory, stores, opened, open: factory.open };
}

describe('the kept rows in a browser', () => {
  const at = new Date(Date.UTC(2026, 7, 5, 9, 12));
  const options = { owner: { scope: '/add-ons/', page: 'a/b', connection: 'c', person: 'u' }, limits: { hours: 1, rows: 5 }, now: () => at, ready: () => ({ left: 3_600_000 }) };

  it('are there for the next page, and carry the folder a leaving worker looks for', async () => {
    const db = fakeIndexedDb();
    await openKept({ ...options, store: indexedKept(db.factory) }).ask('stops', () => Promise.resolve([{ id: 1 }]));
    expect((await openKept({ ...options, store: indexedKept(db.factory) }).read('stops'))?.rows).toEqual([{ id: 1 }]);
    expect([...db.stores.get('rows')!.values()]).toMatchObject([{ scope: '/add-ons/', person: 'u', rows: [{ id: 1 }] }]);
    await openKept({ ...options, store: indexedKept(db.factory) }).forget();
    expect(db.stores.get('rows')!.size).toBe(0);
  });

  it('are opened again after another tab asked for the database', async () => {
    const db = fakeIndexedDb();
    const kept = openKept({ ...options, store: indexedKept(db.factory) });
    await kept.ask('stops', () => Promise.resolve([{ id: 1 }]));
    db.opened[0]!.onversionchange!();
    expect(await kept.read('stops')).not.toBeNull();
    expect(db.open).toHaveBeenCalledTimes(2);
  });

  it('are none where the browser has no database, or its database does not open', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(phoneKept().kind).toBe('none');
    const refuses = { open: () => { const request: { error?: Error; onerror?: () => void } = { error: new Error('no') }; queueMicrotask(() => request.onerror?.()); return request; } };
    vi.stubGlobal('indexedDB', refuses);
    const kept = openKept({ ...options, store: phoneKept() });
    expect((await kept.ask('stops', () => Promise.resolve([{ id: 1 }]))).live).toBe(true);
    expect(kept.kind()).toBe('none');
    expect(await kept.read('stops')).toBeNull();
  });
});

describe('the worker, from the page', () => {
  function container(answer: unknown, script = 'https://a.example/add-ons/sw.js') {
    const active = { state: 'activated', scriptURL: script, postMessage: vi.fn((_message: unknown, [port]: MessagePort[]) => port!.postMessage(answer)) };
    const registration = { active, waiting: null, installing: null, update: vi.fn(async () => undefined), unregister: vi.fn(async () => true) };
    const at = { register: vi.fn(async () => registration), getRegistrations: vi.fn(async () => [registration]), getRegistration: vi.fn(async () => registration) };
    vi.stubGlobal('navigator', { serviceWorker: at });
    return { at, registration, active };
  }

  it('is registered in its folder alone, asked for its newest script, and answers', async () => {
    const c = container({ state: 'kept', person: 'u' });
    expect(await renewOffline('/add-ons/', { held: true })).toEqual({ state: 'kept', person: 'u' });
    expect(c.at.register).toHaveBeenCalledWith('/add-ons/sw.js', { scope: '/add-ons/', updateViaCache: 'none' });
    expect(c.registration.update).toHaveBeenCalled();
    expect(c.active.postMessage.mock.calls[0]![0]).toEqual({ type: 'adminium-offline', act: 'renew', held: true });
  });

  it('is waited for while a new script comes in', async () => {
    const c = container({ state: 'left', why: 'off' });
    const listeners: (() => void)[] = [];
    const installing = { ...c.active, state: 'installing', addEventListener: (_: string, run: () => void) => listeners.push(run) };
    Object.assign(c.registration, { installing });
    const asked = renewOffline('/add-ons/');
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    installing.state = 'installed';
    listeners[0]!();
    installing.state = 'activated';
    listeners[0]!();
    expect(await asked).toEqual({ state: 'left', why: 'off' });
  });

  it('is none in a browser without workers, for a refusal, and for an address of another host', async () => {
    vi.stubGlobal('navigator', {});
    expect(await renewOffline('/add-ons/')).toEqual({ state: 'none' });
    vi.stubGlobal('navigator', { serviceWorker: { register: () => Promise.reject(new Error('insecure')) } });
    expect(await renewOffline('/add-ons/')).toEqual({ state: 'none' });
    const c = container({ state: 'kept' });
    expect(await renewOffline('//elsewhere.example/')).toEqual({ state: 'none' });
    expect(c.at.register).not.toHaveBeenCalled();
  });

  it('is told to leave where the server said no, and none is registered to be told', async () => {
    const c = container({ state: 'left' }, 'https://a.example/apps/tours/staff/sw.js');
    await leaveOffline('/apps/tours/staff/');
    expect(c.active.postMessage.mock.calls[0]![0]).toEqual({ type: 'adminium-offline', act: 'leave' });
    expect(c.registration.unregister).toHaveBeenCalled();
    expect(c.at.register).not.toHaveBeenCalled();
    // A worker of another folder that only covers this one is not it.
    const wider = container({ state: 'left' }, 'https://a.example/sw.js');
    await leaveOffline('/apps/tours/staff/');
    expect(wider.active.postMessage).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', {});
    await leaveOffline('/apps/tours/staff/');
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: () => Promise.reject(new Error('no')) } });
    await leaveOffline('/apps/tours/staff/');
  });

  it('goes at a sign-out with its files, and nobody else\'s worker or cache does', async () => {
    const names = ['adminium-offline:1:/add-ons/|now', 'workbox-something'];
    vi.stubGlobal('caches', { keys: async () => [...names], delete: async (name: string) => names.splice(names.indexOf(name), 1).length === 1 });
    const c = container(null);
    await dropOffline();
    expect(c.registration.unregister).toHaveBeenCalled();
    expect(names).toEqual(['workbox-something']);
    const foreign = container(null, 'https://a.example/apps/other/customer/sw.js');
    await dropOffline();
    expect(foreign.registration.unregister).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('caches', undefined);
    await expect(dropOffline()).resolves.toBeUndefined();
  });
});
