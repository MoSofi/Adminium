// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `pageSeen` and `deleteMyHistory` (plan 89 S8, C6): a screen is said only
 * where the page's own `/x/choice` counts app screens and the browser said
 * yes to measuring; nothing is sent otherwise, nothing throws, and the
 * answer is asked again at most once a minute.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPublicClient } from '../src/index.js';

const CONFIG = { version: 1, side: 'customer', timezone: 'UTC', currency: null, claim: null, refs: {} };

function clientOver(choice: () => unknown, config: Record<string, unknown> = { ...CONFIG, door: 'app:studio' }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    const path = new URL(String(url)).pathname;
    const body = path === '/api/v1/public/config' ? { data: config } : path === '/x/choice' ? choice() : null;
    return body === null ? new Response(null, { status: 204 }) : new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const client = createPublicClient({ baseUrl: 'https://api.example', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch })!;
  return { client, calls };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
const allowed = { state: 'ok', said: { measure: 'yes' }, decisions: { views: 'count', appScreens: 'count' } };

describe('pageSeen', () => {
  beforeEach(() => {
    vi.stubGlobal('location', { origin: 'https://shop.example' });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('says a screen on the page\'s own host once the choice allows it, and asks the choice once a minute', async () => {
    const { client, calls } = clientOver(() => allowed);
    client.pageSeen('book');
    client.pageSeen('visits');
    await settle();
    const sent = calls.filter((call) => call.url.endsWith('/x/m'));
    expect(calls.filter((call) => call.url.includes('/x/choice')).map((call) => call.url)).toEqual(['https://shop.example/x/choice?door=app%3Astudio']);
    expect(sent.map((call) => JSON.parse(String(call.init?.body)))).toEqual([{ door: 'app:studio', screen: 'book' }, { door: 'app:studio', screen: 'visits' }]);
    expect(sent[0]!.init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'same-origin' });
  });

  it('sends nothing without a yes, where app screens are not counted, off a customer surface, or outside a browser', async () => {
    for (const choice of [{ ...allowed, said: {} }, { ...allowed, decisions: { views: 'count', appScreens: 'ask' } }, { state: 'ok' }]) {
      const { client, calls } = clientOver(() => choice);
      client.pageSeen('book');
      await settle();
      expect(calls.some((call) => call.url.endsWith('/x/m'))).toBe(false);
    }
    const off = clientOver(() => allowed, CONFIG);
    off.client.pageSeen('book');
    await settle();
    expect(off.calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/config']);
    vi.unstubAllGlobals();
    const nowhere = clientOver(() => allowed);
    nowhere.client.pageSeen('book');
    await settle();
    expect(nowhere.calls).toEqual([]);
  });

  it('never throws: a failing choice read sends nothing, and a name past 64 characters is not sent', async () => {
    const { client, calls } = clientOver(() => {
      throw new Error('offline');
    });
    expect(() => client.pageSeen('book')).not.toThrow();
    client.pageSeen('x'.repeat(65));
    await settle();
    expect(calls.some((call) => call.url.endsWith('/x/m'))).toBe(false);
  });

  it('deletes this browser\'s history on its own host, and asks the choice again after', async () => {
    const { client, calls } = clientOver(() => allowed);
    client.pageSeen('book');
    await settle();
    expect(await client.deleteMyHistory()).toBe(true);
    expect(calls.find((call) => call.url === 'https://shop.example/x/consent/visit')?.init).toMatchObject({ method: 'DELETE', credentials: 'same-origin' });
    client.pageSeen('book');
    await settle();
    expect(calls.filter((call) => call.url.includes('/x/choice'))).toHaveLength(2);
  });
});
