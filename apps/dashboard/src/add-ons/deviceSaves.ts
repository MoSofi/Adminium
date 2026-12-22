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
 * An app's own screens name their stores differently and clear them at their
 * own sign-out: they are not touched here.
 */

/** Every store of an add-on's page starts so; then `<add-on>[.<install>]:<connection>:<person>`. */
export const ADD_ON_QUEUE_PREFIX = 'adminium-queue:add-on.';

const answered = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** This person's stores on this device. None where the browser keeps none, or does not say. */
async function storesOf(person: string): Promise<string[]> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return [];
  const names = (await indexedDB.databases()).map((base) => base.name ?? '');
  return names.filter((name) => name.startsWith(ADD_ON_QUEUE_PREFIX) && name.endsWith(`:${person}`));
}

/** How many of this person's saves are still on this device: waiting, or refused and not yet looked at. */
export async function unsentSaves(person: string): Promise<number> {
  let unsent = 0;
  for (const name of await storesOf(person).catch(() => [])) {
    try {
      const base = await answered(indexedDB.open(name));
      try {
        if (!base.objectStoreNames.contains('lines')) continue;
        const lines = (await answered(base.transaction('lines', 'readonly').objectStore('lines').getAll())) as { state?: string; quiet?: boolean }[];
        unsent += lines.filter((line) => line.state !== 'sent' && !(line.quiet === true && line.state === 'refused')).length;
      } finally {
        base.close();
      }
    } catch {
      // A store that cannot be read holds nothing that could still be sent.
    }
  }
  return unsent;
}

/** Everything of this person's thrown away, with its photos. An open page is told, and sends nothing more. */
export async function clearSaves(person: string): Promise<void> {
  for (const name of await storesOf(person).catch(() => [])) {
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  }
}
