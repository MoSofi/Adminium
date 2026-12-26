// SPDX-License-Identifier: MIT
/**
 * A phone for the tests: IndexedDB as far as the kept rows use it, and a
 * worker that answers what the test says. Both run for real in the browsers of
 * the end-to-end suite.
 */
import { KEPT_FOR_COOKIE, type OfflineAnswer } from '@adminium/app-kit/offline';
import { vi } from 'vitest';

interface Asked {
  act: string;
  held: boolean;
}

export function testPhone() {
  const stores = new Map<string, Map<string, unknown>>();
  const asked: Asked[] = [];
  let answer: OfflineAnswer = { state: 'none' };
  const later = (result: unknown) => {
    const request: { result?: unknown; onsuccess?: () => void } = {};
    queueMicrotask(() => {
      request.result = result;
      request.onsuccess?.();
    });
    return request;
  };
  const indexedDB = {
    databases: () => Promise.resolve([]),
    open: () => {
      const base = {
        close: () => undefined,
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
      const request: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: base };
      queueMicrotask(() => {
        if (stores.size === 0) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
  const worker = {
    state: 'activated',
    scriptURL: 'http://localhost/add-ons/sw.js',
    postMessage: (message: Asked, [port]: MessagePort[]) => {
      asked.push({ act: message.act, held: message.held });
      // As the server does with the list it gives: the browser is told whose pages it may keep.
      if (answer.state === 'kept' || answer.state === 'held') document.cookie = `${KEPT_FOR_COOKIE}=${answer.person ?? ''}; path=/`;
      port!.postMessage(answer);
    },
  };
  let registered = 0;
  const registration = { active: worker, waiting: null, installing: null, update: () => Promise.resolve(), unregister: vi.fn(() => Promise.resolve(true)) };
  const serviceWorker = {
    register: vi.fn(() => {
      registered += 1;
      return Promise.resolve(registration);
    }),
    getRegistration: () => Promise.resolve(registered > 0 ? registration : undefined),
    getRegistrations: () => Promise.resolve(registered > 0 ? [registration] : []),
  };
  return {
    /** Puts it in place of the browser's own; `vi.unstubAllGlobals` and {@link leave} take it out again. */
    enter(): void {
      vi.stubGlobal('indexedDB', indexedDB);
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
    },
    leave(): void {
      Reflect.deleteProperty(navigator, 'serviceWorker');
      document.cookie = `${KEPT_FOR_COOKIE}=; path=/; max-age=0`;
    },
    answers(next: OfflineAnswer): void {
      answer = next;
    },
    asked,
    /** The lines of a queue's store: every database of this phone is one, so any store that is named holds them. */
    lines(all: { key: string; state: string }[]): void {
      stores.set('lines', new Map(all.map((line) => [line.key, line])));
    },
    serviceWorker,
    registration,
    held: (store: 'rows' | 'frames'): Record<string, unknown>[] => [...(stores.get(store)?.values() ?? [])] as Record<string, unknown>[],
    /** Everything on it, as text: what whoever holds the phone could read. */
    text: (): string => JSON.stringify([...stores.values()].map((store) => [...store.values()])),
  };
}
