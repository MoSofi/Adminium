// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Keep me signed in on this device" (LA13), as a page uses it: the device
 * token is kept the moment it comes back and read fresh before every
 * renewal; a race with another tab waits and takes the other tab's token; a
 * device signed out is forgotten and the page told why; signing out here
 * ends the device on the server too.
 */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient, defaultDeviceStore, type DeviceStore, type SessionEnded } from '../src/index.js';

const TOKEN = 'a'.repeat(43);
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function memoryStore(first: string | null = null): DeviceStore & { value: string | null } {
  const store = { value: first, get: () => store.value, set: (token: string | null) => void (store.value = token) };
  return store;
}

function client(handler: (url: string, init?: RequestInit) => Response, store: DeviceStore, onSessionEnded?: (why: SessionEnded) => void) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    return handler(String(url), init);
  });
  const c = createPublicClient({ baseUrl: 'https://studio.example.com', publishableKey: 'adm_pub_x', fetch: fetch as unknown as typeof globalThis.fetch, humanCheck: false, deviceStore: store, ...(onSessionEnded === undefined ? {} : { onSessionEnded }) })!;
  return { c, calls };
}

const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

describe('keep me signed in', () => {
  it('asks for it only when ticked, and keeps the device token it is given', async () => {
    const store = memoryStore();
    const { c, calls } = client(() => json(200, { data: { session: 'adm_pubs_one', expiresAt: Date.now() + 60_000, level: 'verified', device: { token: 'adm_dev_one', expiresAt: Date.now() + 1e9 } } }), store);
    await c.openLink(TOKEN);
    expect(bodyOf(calls[0]!.init)).toEqual({ token: TOKEN });
    await c.openLink(TOKEN, { remember: true });
    expect(bodyOf(calls[1]!.init)).toEqual({ token: TOKEN, remember: true });
    expect(store.value).toBe('adm_dev_one');
    await c.verifyLinkCode({ email: 'a@example.com', code: '123456', remember: true });
    expect(bodyOf(calls[2]!.init)).toEqual({ email: 'a@example.com', code: '123456', remember: true });
  });

  it('renews with the token kept now, and keeps the new one at once', async () => {
    const store = memoryStore('adm_dev_old');
    const { c, calls } = client(() => json(200, { data: { session: 'adm_pubs_new', expiresAt: Date.now() + 60_000, level: 'verified', surface: 'main', device: { token: 'adm_dev_new', expiresAt: Date.now() + 1e9 } } }), store);
    expect(await c.resume()).toBe(true);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/session/renew');
    expect(bodyOf(calls[0]!.init)).toEqual({ device: 'adm_dev_old' });
    expect(store.value).toBe('adm_dev_new');
    expect(c.session()?.token).toBe('adm_pubs_new');
    // A live session held: nothing to renew.
    expect(await c.resume()).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it('waits out another tab, and renews with the token that tab kept', async () => {
    const store = memoryStore('adm_dev_old');
    let first = true;
    const { c, calls } = client(() => {
      if (first) {
        first = false;
        // Another tab renewed a moment ago and kept its token.
        store.value = 'adm_dev_tab';
        return json(409, { error: { code: 'PUBLIC_DEVICE_RACED', message: 'raced' } });
      }
      return json(200, { data: { session: 'adm_pubs_new', expiresAt: Date.now() + 60_000, level: 'verified', surface: 'main', device: { token: 'adm_dev_next', expiresAt: Date.now() + 1e9 } } });
    }, store);
    expect(await c.resume()).toBe(true);
    expect(bodyOf(calls[1]!.init)).toEqual({ device: 'adm_dev_tab' });
    expect(store.value).toBe('adm_dev_next');
  });

  it('forgets a device signed out, and tells the page why', async () => {
    const store = memoryStore('adm_dev_old');
    const heard: SessionEnded[] = [];
    const { c } = client(() => json(401, { error: { code: 'PUBLIC_DEVICE_SIGNED_OUT', message: 'again' } }, { 'x-adminium-session-ended': 'reused' }), store, (why) => heard.push(why));
    expect(await c.resume()).toBe(false);
    expect(store.value).toBeNull();
    expect(heard).toEqual(['reused']);
    expect(await c.resume()).toBe(false);
  });

  it('ends the device on the server when the person signs out here', async () => {
    const store = memoryStore();
    const { c, calls } = client((url) => (url.endsWith('/claim/link/verify') ? json(200, { data: { session: 'adm_pubs_one', expiresAt: Date.now() + 60_000, level: 'verified', device: { token: 'adm_dev_one', expiresAt: Date.now() + 1e9 } } }) : json(200, { data: {} })), store);
    await c.openLink(TOKEN, { remember: true });
    await c.signOut();
    expect(calls[1]!.init?.method).toBe('DELETE');
    expect(bodyOf(calls[1]!.init)).toEqual({ device: 'adm_dev_one' });
    expect(store.value).toBeNull();
  });

  it('keeps the token in memory where the page has no storage', () => {
    const store = defaultDeviceStore('adm_pub_x');
    store.set('adm_dev_mem');
    expect(store.get()).toBe(typeof globalThis.localStorage === 'undefined' ? 'adm_dev_mem' : 'adm_dev_mem');
    store.set(null);
    expect(store.get()).toBeNull();
  });
});
