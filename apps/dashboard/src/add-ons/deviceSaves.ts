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

function listed(key = LIST_KEY): string[] {
  try {
    const held: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(held) ? held.filter((name): name is string => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function keepList(names: readonly string[], key = LIST_KEY): void {
  try {
    if (names.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify([...new Set(names)]));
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
export const unsentSaves = async (person: string): Promise<number> => countLines(await storesOf(person).catch(() => []), (line) => line.state !== 'sent' && !(line.quiet === true && line.state === 'refused'));

/** An install the person's menu lists, as far as its rows name it. */
export interface ListedInstall {
  addOnKey: string;
  installId?: string | undefined;
  connectionId?: string | null | undefined;
}

/** Whether a page of the menu still opens this store, and so sends what waits in it. */
function opensStore(one: ListedInstall, name: string): boolean {
  const [head = '', connection = ''] = name.slice(ADD_ON_QUEUE_PREFIX.length).split(':');
  const own = one.installId === undefined ? head === one.addOnKey || head.startsWith(`${one.addOnKey}.`) : head === `${one.addOnKey}.${one.installId}`;
  return own && (one.connectionId == null || one.connectionId === connection);
}

/**
 * How many are still to be sent, and the stores no page of the menu opens any
 * more: their add-on is gone, or was installed anew. Those saves leave by
 * themselves never, so nothing waits for them.
 */
export async function waitingSaves(person: string, menu: readonly ListedInstall[]): Promise<{ waiting: number; stranded: { store: string; saves: number }[] }> {
  const found = { waiting: 0, stranded: [] as { store: string; saves: number }[] };
  for (const store of await storesOf(person).catch(() => [])) {
    const saves = await countLines([store], (line) => line.state === 'waiting' || line.state === 'sending');
    if (menu.some((one) => opensStore(one, store))) found.waiting += saves;
    else if (saves > 0) found.stranded.push({ store, saves });
  }
  return found;
}

/** The stores whose stranded saves the person has been told of. */
const TOLD_KEY = 'adminium-queues-told';

/** How many of these saves the person has not been told of yet; from now on they have. */
export function notYetTold(stranded: readonly { store: string; saves: number }[]): number {
  const told = listed(TOLD_KEY);
  const news = stranded.filter((one) => !told.includes(one.store));
  if (news.length > 0) keepList([...told, ...news.map((one) => one.store)], TOLD_KEY);
  return news.reduce((sum, one) => sum + one.saves, 0);
}

async function countLines(stores: readonly string[], counts: (line: HeldLine) => boolean): Promise<number> {
  let unsent = 0;
  for (const name of stores) {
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
  keepList(listed(TOLD_KEY).filter((name) => !stores.includes(name)), TOLD_KEY);
  return left.length;
}
