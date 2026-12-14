// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CUSTOMER CONFIG (`@adminiumjs/public-client/config`): the order is the
 * contract. Baked wins outright; only a hosted customer build fetches, from
 * its own mount; every malformed answer degrades to null, never a throw.
 */
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveCustomerConfig, type CustomerConfig, type CustomerConfigOptions } from '../src/config.js';

/** Where the config is asked, page path by page path; the app kit's staff side reads the same table. */
const VECTORS = JSON.parse(readFileSync(new URL('./fixtures/config-base-vectors.json', import.meta.url), 'utf8')) as {
  case: string;
  baked: string;
  pathname: string;
  expected: string;
}[];

const CONFIG = { baseUrl: '', publishableKey: 'adm_pub_livekey0.secret' };

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const fetchOf = (answer: Response | Promise<Response>) => vi.fn().mockReturnValue(answer) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

/** A hosted customer build on its own mount, answered with `body`. */
function hosted<L = never, P = never>(body: unknown, more: Partial<CustomerConfigOptions<L, P>> = {}) {
  return resolveCustomerConfig<L, P>({
    baked: {},
    hosted: true,
    base: '/apps/pos/customer/',
    pathname: '/apps/pos/customer/',
    origin: 'https://shop.example.com',
    fetch: fetchOf(jsonRes(200, body)),
    ...more,
  });
}

const read = async <L = never, P = never>(body: unknown, more: Partial<CustomerConfigOptions<L, P>> = {}) =>
  (await hosted<L, P>(body, more)) as CustomerConfig<L, P> | null;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveCustomerConfig', () => {
  it('baked vars win outright — no fetch happens', async () => {
    const fetch = fetchOf(jsonRes(200, CONFIG));
    const config = await resolveCustomerConfig({
      baked: { baseUrl: 'https://api.example.com', publishableKey: 'adm_pub_baked.k' },
      hosted: true,
      base: '/apps/pos/customer/',
      fetch,
    });
    expect(config).toEqual({ baseUrl: 'https://api.example.com', publishableKey: 'adm_pub_baked.k' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['no key', { baseUrl: 'https://api.example.com' }],
    ['an empty key', { baseUrl: 'https://api.example.com', publishableKey: '' }],
    ['an empty base URL', { baseUrl: '', publishableKey: 'adm_pub_baked.k' }],
  ])('half a baked pair (%s) is no pair: the document is asked', async (_name, baked) => {
    const fetch = fetchOf(jsonRes(200, CONFIG));
    const config = await resolveCustomerConfig({ baked, hosted: true, base: '/apps/pos/customer/', pathname: '/apps/pos/customer/', origin: 'https://o.example', fetch });
    expect(config).toEqual({ baseUrl: 'https://o.example', publishableKey: CONFIG.publishableKey });
  });

  it('anything but a hosted customer build never fetches', async () => {
    const fetch = fetchOf(jsonRes(200, CONFIG));
    expect(await resolveCustomerConfig({ baked: {}, hosted: false, base: '/apps/pos/customer/', fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('a hosted customer build fetches the mount-derived absolute path, uncached, and a served "" baseUrl is this origin', async () => {
    const fetch = fetchOf(jsonRes(200, CONFIG));
    const config = await resolveCustomerConfig({ baked: {}, hosted: true, base: '/apps/clients/customer/', pathname: '/apps/clients/customer/track/42', origin: 'https://shop.example.com', fetch });
    expect(fetch).toHaveBeenCalledWith('/apps/clients/customer/surface-config.json', { cache: 'no-store' });
    expect(config).toEqual({ baseUrl: 'https://shop.example.com', publishableKey: CONFIG.publishableKey });
  });

  it('asks with the query the app names (its pages in the site format), and none for an empty one', async () => {
    const asked = fetchOf(jsonRes(200, CONFIG));
    await hosted(CONFIG, { query: 'pages=2', fetch: asked });
    expect(asked).toHaveBeenCalledWith('/apps/pos/customer/surface-config.json?pages=2', { cache: 'no-store' });
    const plain = fetchOf(jsonRes(200, CONFIG));
    await hosted(CONFIG, { query: '', fetch: plain });
    expect(plain).toHaveBeenCalledWith('/apps/pos/customer/surface-config.json', { cache: 'no-store' });
  });

  it.each(VECTORS)('asks at the right mount: $case', async ({ baked, pathname, expected }) => {
    const fetch = fetchOf(jsonRes(200, CONFIG));
    await resolveCustomerConfig({ baked: {}, hosted: true, base: baked, pathname, origin: 'https://o.example', fetch });
    expect(fetch).toHaveBeenCalledWith(`${expected}surface-config.json`, { cache: 'no-store' });
  });

  it("reads the page's own path and origin when none is passed, and keeps the base when there is no page", async () => {
    const onPage = fetchOf(jsonRes(200, CONFIG));
    vi.stubGlobal('location', { pathname: '/apps/pos/cafe-two/customer/menu', origin: 'https://cafe.example' });
    const config = await resolveCustomerConfig({ baked: {}, hosted: true, base: '/apps/pos/customer/', fetch: onPage });
    expect(onPage).toHaveBeenCalledWith('/apps/pos/cafe-two/customer/surface-config.json', { cache: 'no-store' });
    expect(config).toEqual({ baseUrl: 'https://cafe.example', publishableKey: CONFIG.publishableKey });
    vi.unstubAllGlobals();

    const noPage = fetchOf(jsonRes(200, { ...CONFIG, baseUrl: 'https://api.example' }));
    expect(await resolveCustomerConfig({ baked: {}, hosted: true, base: '/apps/pos/customer/', fetch: noPage })).toEqual({ baseUrl: 'https://api.example', publishableKey: CONFIG.publishableKey });
    expect(noPage).toHaveBeenCalledWith('/apps/pos/customer/surface-config.json', { cache: 'no-store' });
    // A served "" with no page to name an origin has nothing to call.
    expect(await resolveCustomerConfig({ baked: {}, hosted: true, base: '/apps/pos/customer/', fetch: fetchOf(jsonRes(200, CONFIG)) })).toBeNull();
  });

  it('asks with the global fetch when the app passes none', async () => {
    const global = vi.fn().mockResolvedValue(jsonRes(200, CONFIG));
    vi.stubGlobal('fetch', global);
    expect(await resolveCustomerConfig({ baked: {}, hosted: true, base: '/apps/pos/customer/', pathname: '/apps/pos/customer/', origin: 'https://o.example' })).toEqual({ baseUrl: 'https://o.example', publishableKey: CONFIG.publishableKey });
    expect(global).toHaveBeenCalledWith('/apps/pos/customer/surface-config.json', { cache: 'no-store' });
  });

  it('a served absolute baseUrl passes through untouched', async () => {
    expect((await read({ ...CONFIG, baseUrl: 'https://api.other.example' }))?.baseUrl).toBe('https://api.other.example');
  });

  it("says closed only for Adminium's 503 SURFACE_CLOSED, and null for any other refusal", async () => {
    const answer = (status: number, body: unknown) => hosted(null, { fetch: fetchOf(jsonRes(status, body)) });
    expect(await answer(503, { error: { code: 'SURFACE_CLOSED', message: 'This shop is closed.' } })).toBe('closed');
    expect(await answer(503, { error: { code: 'UNAVAILABLE' } })).toBeNull();
    expect(await answer(404, { error: { code: 'SURFACE_CLOSED' } })).toBeNull();
  });

  it.each([
    ['a 404 (nothing bound)', () => jsonRes(404, { error: { code: 'NOT_FOUND' } })],
    ['no key', () => jsonRes(200, { baseUrl: '' })],
    ['an empty key', () => jsonRes(200, { baseUrl: '', publishableKey: '' })],
    ['a key that is no text', () => jsonRes(200, { baseUrl: '', publishableKey: 7 })],
    ['a non-object body', () => jsonRes(200, 'nope')],
    ['the SPA fallback answering HTML (older server)', () => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } })],
    ['a network failure', () => Promise.reject(new Error('offline'))],
  ])('degrades to null on %s — the hard-stop’s job, never a throw', async (_name, answer) => {
    expect(await hosted(null, { fetch: vi.fn().mockImplementation(answer) as unknown as typeof fetch })).toBeNull();
  });

  it("carries the tables' real names and the app's other keys when Adminium sends them, and nothing that is not a name", async () => {
    const config = await read({
      ...CONFIG,
      tables: { reservations: 'pos_reservations', settings: 'pos_settings', bad: 7, empty: '' },
      publicKeys: { handover: 'adm_pub_link', none: null },
    });
    expect(config?.tables).toEqual({ reservations: 'pos_reservations', settings: 'pos_settings' });
    expect(config?.publicKeys).toEqual({ handover: 'adm_pub_link' });
    for (const odd of [null, 'x', ['a'], { bad: 7 }]) {
      expect(await read({ ...CONFIG, tables: odd, publicKeys: odd })).toEqual({ baseUrl: 'https://shop.example.com', publishableKey: CONFIG.publishableKey });
    }
  });

  it('carries each attached add-on with the keys of its own Adminium hands the page, and none where it hands none', async () => {
    const config = await read({
      ...CONFIG,
      addOns: { offers: { present: true, keys: { 'offers-link': 'adm_pub_link', broken: 7 } }, invoices: { present: true }, nothing: null },
    });
    expect(config?.addOns).toEqual({ offers: { keys: { 'offers-link': 'adm_pub_link' } }, invoices: { keys: {} } });
    // An add-on's key is its own: never listed among the app's.
    expect(config?.publicKeys).toBeUndefined();
    for (const odd of [undefined, null, [], {}, { only: null }]) {
      expect(await read({ ...CONFIG, addOns: odd })).not.toHaveProperty('addOns');
    }
  });

  it("carries a rehearsal's token, and none that is not one", async () => {
    expect((await read({ ...CONFIG, rehearsal: { csrfToken: 'csrf-1' } }))?.rehearsal).toEqual({ csrfToken: 'csrf-1' });
    for (const odd of [null, {}, { csrfToken: '' }, { csrfToken: 7 }]) {
      expect(await read({ ...CONFIG, rehearsal: odd })).not.toHaveProperty('rehearsal');
    }
  });

  it("hands the install's skin entry on as it came, and none when the config names none", async () => {
    const entry = { key: 'local-fernlight-skin', base: '/apps/hotel/customer/_skin/abc/', integrity: 'sha512-x' };
    expect((await read({ ...CONFIG, skin: entry }))?.skin).toEqual(entry);
    expect(await read(CONFIG)).not.toHaveProperty('skin');
    expect(await read({ ...CONFIG, skin: null })).not.toHaveProperty('skin');
  });

  it('carries the surface the page was served for, as text only, and none it cannot read', async () => {
    const surface = { id: 'members', name: ' Members ', audience: 'group', open: true, primary: 'members.wren.example' };
    expect((await read({ ...CONFIG, surface }))?.surface).toEqual({ ...surface, name: 'Members' });
    expect(await read({ ...CONFIG, surface: { id: 'Bad Id', audience: 'open', open: true } })).not.toHaveProperty('surface');
  });

  it("reads a look and pages only through the app's own checks, typed as the app's", async () => {
    type Look = 'cafe' | 'corner';
    type Pages = { base: string; list: string };
    const look = (v: unknown): Look | null => (v === 'cafe' || v === 'corner' ? v : null);
    const pagesOf = (v: unknown): Pages | null => {
      const p = v as Partial<Pages> | null;
      return typeof p?.base === 'string' && p.base.startsWith('/') && typeof p.list === 'string' ? { base: p.base, list: p.list } : null;
    };
    const pages = { base: '/apps/pos/customer/_pages/', list: '/apps/pos/customer/_pages/index.json' };
    const config = await read({ ...CONFIG, look: 'cafe', pages }, { look, pages: pagesOf });
    const typed: Look | undefined = config?.look;
    expect([typed, config?.pages]).toEqual(['cafe', pages]);
    const odd = await read({ ...CONFIG, look: 'editorial', pages: { base: 'https://evil.example/', list: '/x' } }, { look, pages: pagesOf });
    expect([odd?.look, odd?.pages]).toEqual([undefined, undefined]);
    // An app with no looks and no pages is never handed an unchecked one.
    expect(await read({ ...CONFIG, look: 'cafe', pages })).toEqual({ baseUrl: 'https://shop.example.com', publishableKey: CONFIG.publishableKey });
  });

  it('lets the app hear the whole document before the key is checked, and a hook that throws is not configured', async () => {
    const heard: unknown[] = [];
    const onDocument = (doc: Readonly<Record<string, unknown>>) => heard.push(doc.appName);
    await hosted({ appName: 'Wren Café', publishableKey: '' }, { onDocument });
    await hosted({ ...CONFIG, appName: 'Wren' }, { onDocument });
    expect(heard).toEqual(['Wren Café', 'Wren']);
    expect(
      await hosted(CONFIG, {
        onDocument: () => {
          throw new Error('broken words');
        },
      }),
    ).toBeNull();
  });
});
