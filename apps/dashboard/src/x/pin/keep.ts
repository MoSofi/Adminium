// SPDX-License-Identifier: MIT
/**
 * The page kept on this tablet, so that it opens again without a signal: its
 * worker (`apps/server/src/pin/worker.ts`) told which files the page runs
 * from. Nothing here is needed for the page to work: a browser without
 * workers (one on a plain `http` address is one of them) goes on as before.
 */
const WORKER = '/x/pin/sw.js';
/** The name the page's policy allows, for this one address. */
const POLICY = 'adminium-pin-worker';

interface TrustedTypes {
  createPolicy(name: string, rules: { createScriptURL: () => string }): { createScriptURL(input: string): unknown };
}

let address: string | null = null;
/** The worker's address as the page's policy wants it; the policy is made once. */
function workerAddress(): string {
  const types = (window as { trustedTypes?: TrustedTypes }).trustedTypes;
  address ??= types === undefined ? WORKER : (types.createPolicy(POLICY, { createScriptURL: () => WORKER }).createScriptURL('') as string);
  return address;
}

const workers = (): ServiceWorkerContainer | null => ('serviceWorker' in navigator ? navigator.serviceWorker : null);

/** The bundle's files this page has loaded so far. */
const files = (): string[] => [...new Set(performance.getEntriesByType('resource').map((one) => new URL(one.name, location.origin)).filter((one) => one.origin === location.origin && one.pathname.startsWith('/x/assets/')).map((one) => one.pathname))].sort();

/** Told again after this long: what it could not fetch then, it fetches now. */
const AGAIN_MS = 10 * 60_000;
let told = { files: '', at: 0 };
/** Tells the worker what this page runs from, when that has grown and now and then. */
export async function keepPage(): Promise<void> {
  try {
    const at = workers();
    if (at === null) return;
    const now = files();
    if (now.join() === told.files && Date.now() - told.at < AGAIN_MS) return;
    told = { files: now.join(), at: Date.now() };
    await at.register(workerAddress(), { scope: '/x/pin', updateViaCache: 'none' });
    const { active } = await at.ready;
    active?.postMessage({ type: 'adminium-pin', files: now });
  } catch {
    // Not kept: the page works while it is open, as it always did.
  }
}

/** The owner lets no page be kept any more: the worker goes, with what it held. */
export async function letPageGo(): Promise<void> {
  try {
    told = { files: '', at: 0 };
    const at = await workers()?.getRegistration(WORKER);
    if (at?.active == null || new URL(at.active.scriptURL).pathname !== WORKER) return;
    await at.unregister();
    for (const name of await caches.keys()) if (name.startsWith('adminium-pin:')) await caches.delete(name);
  } catch {
    // A browser that lists none keeps none.
  }
}
