// SPDX-License-Identifier: MIT
/**
 * THE PAGE'S SIDE OF THE WORKER that opens it without a signal.
 *
 * The worker itself is Adminium's, served at `<folder>sw.js`; it keeps the
 * files the server lists for the person signed in and answers for nothing
 * else. A page registers it, asks it to look for a newer list each time it
 * has a signal, and says while saves still wait to be sent (`held`): then the
 * version that made them stays until they are gone.
 *
 * A browser without workers (one on a plain `http` address is one of them)
 * answers `none`, and the page says that nothing is kept.
 */

import { forgetKept } from './kept.js';

export type OfflineState =
  /** The files are all here: the page opens without a signal. */
  | 'kept'
  /** They are, of the version before: a newer one waits until the saves are sent. */
  | 'held'
  /** The server gave nothing to keep, and the worker has left. `why` says which it is. */
  | 'left'
  /** The server knows this person no more (`status`): what was kept is gone. */
  | 'refused'
  /** Nothing was heard from the server: as it was before. */
  | 'unheard'
  /** The files could not all be kept. */
  | 'failed'
  /** This browser has no workers, or none here. */
  | 'none';

export interface OfflineAnswer {
  state: OfflineState;
  /** Whose files they are, and how long their sign-in could still stand (ms): on `kept` and `held`. */
  person?: string;
  left?: number;
  version?: string;
  /** The newest version the server has, on `held` too. */
  newest?: string;
  /** What the person may read, as a hash of the server's: another one, other rows. */
  rights?: string;
  /** On `kept`: the files are of a newer version than those this page may be running from. */
  changed?: boolean;
  why?: string | null;
  /** On `refused`: the server's own answer. */
  status?: number;
  code?: string;
}

const MESSAGE = 'adminium-offline';
const CACHES = 'adminium-offline:';
/** A worker's own address, in any folder that can have one. */
const WORKER = /^\/(?:add-ons\/|apps\/[^/]+\/(?:[^/]+\/)?staff\/)?sw\.js$/;

const workers = (): ServiceWorkerContainer | null => (typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null);

/** The worker of a registration once it runs, or null when it does not within the time. */
async function running(registration: ServiceWorkerRegistration, ms: number): Promise<ServiceWorker | null> {
  // A newer script that is on its way in comes first: a worker told to leave must be the one that is asked.
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (worker === null || worker.state === 'activated') return worker;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(registration.active), ms);
    worker.addEventListener('statechange', () => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      clearTimeout(timer);
      resolve(worker.state === 'activated' ? worker : registration.active);
    });
  });
}

function tell(worker: ServiceWorker, message: Record<string, unknown>, ms: number): Promise<OfflineAnswer> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve({ state: 'unheard', why: 'no answer' }), ms);
    // Given up on, not failed: a slow line or a phone that slept says nothing about the files, and the older ones still open.
    channel.port1.onmessage = (event: MessageEvent<OfflineAnswer>) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data);
    };
    worker.postMessage({ type: MESSAGE, ...message }, [channel.port2]);
  });
}

/**
 * Registers the worker of a folder and has it look for the newest files.
 * `held`: saves still wait to be sent, so the version that made them stays.
 */
export async function renewOffline(folder: string, more: { held?: boolean } = {}): Promise<OfflineAnswer> {
  const at = workers();
  if (at === null || !folder.startsWith('/') || folder.startsWith('//')) return { state: 'none' };
  try {
    const registration = await at.register(`${folder}sw.js`, { scope: folder, updateViaCache: 'none' });
    // The browser asks for a newer script only when a page is opened: a page left open for a day asks itself.
    await Promise.race([registration.update().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 10_000))]);
    const worker = await running(registration, 20_000);
    return worker === null ? { state: 'failed', why: 'not running' } : await tell(worker, { act: 'renew', held: more.held === true }, 180_000);
  } catch {
    // The script did not come (a server that restarts): one that is here already goes on.
    const here = await (async () => at.getRegistration(folder))().catch(() => undefined);
    return { state: here?.active != null ? 'unheard' : 'none' };
  }
}

/** The worker of one folder told to empty itself and leave, where there is one: none is registered to say so. */
export async function leaveOffline(folder: string): Promise<void> {
  try {
    const registration = await workers()?.getRegistration(folder);
    const script = registration?.active ?? registration?.waiting ?? registration?.installing;
    if (registration === undefined || script == null || new URL(script.scriptURL).pathname !== `${folder}sw.js`) return;
    await tell(script, { act: 'leave' }, 10_000);
    await registration.unregister();
  } catch {
    // A browser that lists none keeps none.
  }
}

/** Every worker of ours on this origin unregistered and all its files thrown away: with `forgetKept`, the sign-out. */
export async function dropOffline(): Promise<void> {
  const at = workers();
  if (at !== null) {
    for (const registration of await at.getRegistrations().catch(() => [])) {
      const script = registration.active ?? registration.waiting ?? registration.installing;
      if (script !== null && WORKER.test(new URL(script.scriptURL).pathname)) await registration.unregister().catch(() => false);
    }
  }
  if (typeof caches === 'undefined') return;
  for (const name of await caches.keys().catch(() => [])) if (name.startsWith(CACHES)) await caches.delete(name).catch(() => false);
}

/**
 * The phone emptied of every page kept here, whoever it was for: rows, frames,
 * files and workers. Each sign-out ends in it. Saves that wait to be sent are
 * another store (`openQueue`): they stay, for whoever made them.
 */
export async function emptyPhone(): Promise<void> {
  await forgetKept();
  await dropOffline();
}
