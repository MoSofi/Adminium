// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON'S PAGE KEPT ON THIS DEVICE, as a sign-out meets it.
 *
 * A page that works without a signal keeps its unsent saves in the browser
 * (the offline queue of `@adminiumjs/app-kit/offline`), one store per add-on,
 * database and person, under the name `useQueueSession` gives it. No page is
 * open when somebody signs out, so the dashboard looks for the stores itself:
 * it asks first while something is unsent, and leaves nothing behind.
 *
 * The rows and the pages kept for use without a signal go with it, whoever
 * they are for, and their workers with them: an app's own screens' too, since
 * the sign-out ends that session as well.
 *
 * An app's own screens name their stores differently and clear them at their
 * own sign-out: they are not touched here.
 */
import { emptyPhone } from '@adminium/app-kit/offline';

import { markKept } from '../offline/mark.js';

/** Every store of an add-on's page starts so; then `<add-on>[.<install>]:<connection>:<person>`. */
export const ADD_ON_QUEUE_PREFIX = 'adminium-queue:add-on.';

const answered = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** The names of the stores, kept beside them: not every browser can list its databases. */
const LIST_KEY = 'adminium-queues';

function listed(): string[] {
  try {
    const held: unknown = JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]');
    return Array.isArray(held) ? held.filter((name): name is string => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function keepList(names: readonly string[]): void {
  try {
    if (names.length === 0) localStorage.removeItem(LIST_KEY);
    else localStorage.setItem(LIST_KEY, JSON.stringify([...new Set(names)]));
  } catch {
    // Without the list, a browser that lists its databases still finds them.
  }
}

/** Notes that an add-on's page keeps a store on this device, so that a sign-out finds it. */
export function noteStore(name: string): void {
  const held = listed();
  if (!held.includes(name)) keepList([...held, name]);
}

/** This person's stores on this device: those the browser lists, and those noted here. */
async function storesOf(person: string): Promise<string[]> {
  if (typeof indexedDB === 'undefined') return [];
  const there = typeof indexedDB.databases === 'function' ? await indexedDB.databases().catch(() => []) : [];
  const names = [...there.map((base) => base.name ?? ''), ...listed()];
  return [...new Set(names)].filter((name) => name.startsWith(ADD_ON_QUEUE_PREFIX) && name.endsWith(`:${person}`));
}

/** One store, opened as it is. Refused for one that is not there: looking must not make it. */
async function openStore(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name);
  request.onupgradeneeded = () => request.transaction?.abort();
  return answered(request);
}

interface HeldLine {
  state?: string;
  quiet?: boolean;
}

/** How many of this person's saves are still on this device: waiting, or refused and not yet looked at. */
export const unsentSaves = (person: string): Promise<number> => countLines(person, (line) => line.state !== 'sent' && !(line.quiet === true && line.state === 'refused'));
/** How many are still to be sent. */
export const waitingSaves = (person: string): Promise<number> => countLines(person, (line) => line.state === 'waiting' || line.state === 'sending');

async function countLines(person: string, counts: (line: HeldLine) => boolean): Promise<number> {
  let unsent = 0;
  for (const name of await storesOf(person).catch(() => [])) {
    try {
      const base = await openStore(name);
      try {
        if (!base.objectStoreNames.contains('lines')) continue;
        const lines = (await answered(base.transaction('lines', 'readonly').objectStore('lines').getAll())) as HeldLine[];
        unsent += lines.filter(counts).length;
      } finally {
        base.close();
      }
    } catch {
      // A store that cannot be read holds nothing that could still be sent.
    }
  }
  return unsent;
}

/**
 * Everything of this person's thrown away, with its photos. An open page is
 * told, and sends nothing more. Answers how many stores are still here: one a
 * page in another tab does not let go of goes when that tab is closed.
 */
export async function clearSaves(person: string): Promise<number> {
  markKept(null);
  await emptyPhone().catch(() => undefined);
  const left: string[] = [];
  const stores = await storesOf(person);
  for (const name of stores) {
    const gone = await new Promise<boolean>((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    });
    if (!gone) left.push(name);
  }
  // One that is left stays on the list: the next sign-out here looks for it again.
  keepList([...listed().filter((name) => !stores.includes(name)), ...left]);
  return left.length;
}
