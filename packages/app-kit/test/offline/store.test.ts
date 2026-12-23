// SPDX-License-Identifier: MIT
/**
 * The queue's store in a browser, on a small stand-in for IndexedDB (Node has
 * none): what one page kept, the next one finds; a sign-out in another tab
 * takes it from this one; each app, connection and person has a base of
 * their own.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { indexedStore, phoneStore, queueName, type QueueLine } from '../../src/offline.js';

type Settled = { result?: unknown; onsuccess?: (() => void) | null };

/** IndexedDB as far as the store uses it: values copied in and out, an open page told before its base is deleted. */
function fakeIndexedDb() {
  const bases = new Map<string, Map<string, Map<string, unknown>>>();
  const open = new Map<string, Set<{ onversionchange: (() => void) | null }>>();
  const later = (request: Settled, result: unknown): Settled => {
    queueMicrotask(() => {
      request.result = result;
      request.onsuccess?.();
    });
    return request;
  };
  const factory = {
    open(name: string) {
      const request: Settled & { onupgradeneeded?: (() => void) | null } = {};
      queueMicrotask(() => {
        const isNew = !bases.has(name);
        const stores = bases.get(name) ?? new Map<string, Map<string, unknown>>();
        bases.set(name, stores);
        const base = {
          onversionchange: null as (() => void) | null,
          createObjectStore: (store: string) => stores.set(store, new Map()),
          close: () => open.get(name)?.delete(base),
          transaction: (store: string) => {
            const rows = stores.get(store)!;
            const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
              objectStore: () => ({
                getAll: () => later({}, structuredClone([...rows.values()])),
                get: (key: string) => later({}, structuredClone(rows.get(key))),
                getAllKeys: () => later({}, [...rows.keys()]),
                put: (value: { id?: string }, key?: string) => later({}, rows.set(key ?? value.id!, structuredClone(value)) && undefined),
                delete: (key: string) => later({}, rows.delete(key) && undefined),
              }),
            };
            setTimeout(() => tx.oncomplete?.(), 0);
            return tx;
          },
        };
        open.set(name, (open.get(name) ?? new Set()).add(base));
        request.result = base;
        if (isNew) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
    deleteDatabase(name: string) {
      for (const base of [...(open.get(name) ?? [])]) base.onversionchange?.();
      bases.delete(name);
      return later({}, undefined);
    },
  };
  return { factory: factory as unknown as IDBFactory, bases };
}

const line = (id: string): QueueLine => ({ id, seq: 1, madeAt: '2026-08-05T10:00:00.000Z', kind: 'tick', op: { type: 'create', table: 'ticks', values: {}, key: id }, meta: {}, state: 'waiting', tries: 0, uploaded: {}, dropOnRefusal: [], kept: true, quiet: false, sentAt: null, row: null, refusal: null, follow: 'none' });

afterEach(() => vi.unstubAllGlobals());

describe("the queue's store on the phone", () => {
  it('a page opened again finds the lines and files the last one kept', async () => {
    const { factory } = fakeIndexedDb();
    const name = queueName('deliveries', 'con_1', 'usr_1');
    const first = indexedStore(name, factory);
    await first.put(line('a'));
    await first.putFile('phone_a', { blob: new Blob(['abc']), name: 'a.jpg', type: 'image/jpeg', table: 't', column: 'photo', at: '' });
    const again = indexedStore(name, factory);
    expect(again.kind).toBe('phone');
    expect((await again.lines()).map((one) => one.id)).toEqual(['a']);
    expect(await again.fileIds()).toEqual(['phone_a']);
    expect((await again.getFile('phone_a'))?.name).toBe('a.jpg');
    await again.removeFile('phone_a');
    await again.remove('a');
    expect(await again.getFile('phone_a')).toBeNull();
    expect(await again.lines()).toEqual([]);
  });

  it("another person's store on the same phone holds nothing of it", async () => {
    const { factory } = fakeIndexedDb();
    await indexedStore(queueName('deliveries', 'con_1', 'usr_1'), factory).put(line('a'));
    expect(await indexedStore(queueName('deliveries', 'con_1', 'usr_2'), factory).lines()).toEqual([]);
  });

  it('a sign-out elsewhere throws the base away and tells the page that had it open', async () => {
    const { factory, bases } = fakeIndexedDb();
    const here = indexedStore('q', factory);
    await here.put(line('a'));
    const gone = vi.fn();
    here.onGone?.(gone);
    await indexedStore('q', factory).clear();
    expect(gone).toHaveBeenCalledTimes(1);
    expect(bases.has('q')).toBe(false);
  });

  it('is kept while the page is open only where the browser has no IndexedDB', () => {
    expect(phoneStore('q').kind).toBe('memory');
    vi.stubGlobal('indexedDB', fakeIndexedDb().factory);
    expect(phoneStore('q').kind).toBe('phone');
  });
});
