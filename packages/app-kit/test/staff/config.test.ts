// SPDX-License-Identifier: MIT
/**
 * The staff config, as the server serves it.
 *
 * Most cases are a way the answer can be absent, because absent is common
 * (unbound surfaces, older Adminiums, nobody signed in) and all of them must
 * keep the app booting.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  configBase,
  createSessionTransport,
  fetchSurfaceDocument,
  INSTALL_HEADER,
  loadStaffConfig,
  parseStaffConfig,
  PARSED_KEYS,
  PASSED_THROUGH_KEYS,
  PAYMENTS_OFF,
  withInstall,
  type StaffConfig,
} from '../../src/staff/index.js';

const ok = (doc: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;

/** A server that answers each config path with its own document, and 404 elsewhere. */
const byPath = (docs: Record<string, unknown>) =>
  vi.fn(async (input: unknown) => {
    const doc = docs[String(input)];
    return doc === undefined
      ? new Response('{}', { status: 404 })
      : new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;

const POS = { hosted: true, base: '/apps/pos/staff/', pathname: '/apps/pos/staff/' } as const;

describe('configBase', () => {
  const BAKED = '/apps/clients/staff/';

  it('asks the instance mount when the page is served from one', () => {
    expect(configBase(BAKED, '/apps/clients/berlin/staff/invoices')).toBe('/apps/clients/berlin/staff/');
  });

  it('keeps the baked base on the unslugged mount, with or without its slash', () => {
    expect(configBase(BAKED, '/apps/clients/staff/invoices')).toBe(BAKED);
    expect(configBase('/apps/clients/staff', '/apps/clients/staff/')).toBe(BAKED);
  });

  it('asks `/` on a mapped domain, the only place its instance is known', () => {
    expect(configBase(BAKED, '/invoices/7')).toBe('/');
    expect(configBase(BAKED, '/')).toBe('/');
  });

  it('never reads the unslugged mount as an instance called `staff`', () => {
    expect(configBase(BAKED, '/apps/clients/staff/staff')).toBe(BAKED);
  });

  it('ignores an instance path belonging to a different app or side', () => {
    expect(configBase(BAKED, '/apps/clinic/berlin/staff/x')).toBe(BAKED);
    expect(configBase(BAKED, '/apps/clients/berlin/customer/x')).toBe(BAKED);
    expect(configBase(BAKED, '/apps/clients/berlin')).toBe(BAKED);
  });

  it('keeps any other baked base: the demo, a standalone build', () => {
    expect(configBase('/demo/clients/app/', '/apps/clients/berlin/staff/')).toBe('/demo/clients/app/');
    expect(configBase('/', '/x')).toBe('/');
  });
});

describe('loadStaffConfig', () => {
  it('reads everything a till boots from, and keeps nothing it does not understand', async () => {
    const fetch = ok({
      connectionId: 'con_42',
      installId: 'inst_7',
      slug: '',
      appName: null,
      tables: { tickets: 'pos_tickets', odd: 7, blank: '' },
      settings: { business_type: 'retail' },
      timezone: 'Europe/Lisbon',
      timezoneSource: 'operator',
      serverTimezone: 'UTC',
      currency: 'EUR',
      now: '2026-07-28T13:05:00.000Z',
      user: { id: 'usr_1', name: 'Cara', email: 'cara@example.com' },
      csrfToken: 'tok',
      publicKeys: { kiosk: 'adm_pub_k', broken: 3 },
      access: { tables: { tickets: ['read', 'update', 'fly'], odd: 'all' }, roles: [{ slug: 'pos-cashier', name: 'POS cashier' }, { slug: 'bare' }, { name: 'no slug' }] },
      addOns: { invoices: { version: '1.0.3', settings: { business_name: 'Harbour Café' }, tables: { invoices: 'invoices_invoices', odd: 4, blank: '' } }, odd: 3 },
      sharedTables: { menu_items: ['ordering', 4], tickets: [], odd: 'all' },
      modules: { selling: true, jobs: false, odd: 'yes' },
      locale: 'ar-EG',
      dir: 'rtl',
      theme: 'dark',
      payments: { on: true, online: true, test: false, refund: 'yes', extra: 1 },
      offline: { routes: ['/my-tours', '//elsewhere.example', 3], reads: ['departures', null], hours: 36, rows: 500, extra: 1 },
      kit: { contract: 1, entry: '/assets/kit/kit-abc123.js', styles: ['/assets/kit/root-abc.css', 7, '', 'https://elsewhere.example/x.css', '//elsewhere.example/y.css', '/assets/kit/kit.js'] },
      maps: { enabled: true, server: 'https://tiles.example', routing: false },
      translations: { v: 3, base: '/apps/pos/staff/words/' },
    });
    const expected: StaffConfig = {
      connectionId: 'con_42',
      installId: 'inst_7',
      slug: '',
      appName: null,
      tables: { tickets: 'pos_tickets' },
      settings: { business_type: 'retail' },
      timezone: 'Europe/Lisbon',
      timezoneSource: 'operator',
      serverTimezone: 'UTC',
      currency: 'EUR',
      now: '2026-07-28T13:05:00.000Z',
      user: { id: 'usr_1', name: 'Cara', email: 'cara@example.com' },
      csrfToken: 'tok',
      secondFactorNeeded: false,
      publicKeys: { kiosk: 'adm_pub_k' },
      access: { tables: { tickets: ['read', 'update'] }, roles: [{ slug: 'pos-cashier', name: 'POS cashier' }, { slug: 'bare', name: 'bare' }] },
      addOns: { invoices: { version: '1.0.3', settings: { business_name: 'Harbour Café' }, tables: { invoices: 'invoices_invoices' } } },
      sharedTables: { menu_items: ['ordering'] },
      modules: { selling: true, jobs: false },
      locale: 'ar-EG',
      dir: 'rtl',
      theme: 'dark',
      // Only a yes is a yes; the kit and its sheets only from same-origin paths.
      payments: { on: true, online: true, test: false, refund: false },
      offline: { routes: ['/my-tours'], reads: ['departures'], hours: 36, rows: 500 },
      kit: { contract: 1, entry: '/assets/kit/kit-abc123.js', styles: ['/assets/kit/root-abc.css'] },
      maps: { enabled: true, server: 'https://tiles.example', routing: false },
    };
    expect(await loadStaffConfig({ ...POS, fetch })).toEqual(expected);
    expect(vi.mocked(fetch).mock.calls[0]).toEqual(['/apps/pos/staff/surface-config.json', { cache: 'no-store', credentials: 'same-origin' }]);
  });

  it('says nothing of payments, and offers no kit, where the server said nothing or something it may not', async () => {
    const quiet = await loadStaffConfig({ ...POS, fetch: ok({ connectionId: 'con_42', tables: {} }) });
    expect([quiet?.payments, quiet?.kit]).toEqual([null, null]);
    expect(quiet?.payments ?? PAYMENTS_OFF).toEqual({ on: false, online: false, test: false, refund: false });
    for (const entry of ['https://elsewhere.example/kit.js', '//elsewhere.example/kit.js', '/kit/kit.css', '/kit/../x.js?y', 7]) {
      const config = await loadStaffConfig({ ...POS, fetch: ok({ kit: { contract: 1, entry } }) });
      expect(config?.kit, String(entry)).toBeNull();
    }
    // No contract number: a screen cannot tell which kit it would mount.
    expect((await loadStaffConfig({ ...POS, fetch: ok({ kit: { entry: '/assets/kit/kit-a.js' } }) }))?.kit).toBeNull();
    expect((await loadStaffConfig({ ...POS, fetch: ok({ kit: 'x', payments: [true] }) }))?.payments).toBeNull();
    // `offline` is read whole or not at all.
    for (const offline of [undefined, true, { routes: ['/a'], reads: [], hours: 0, rows: 5 }, { routes: ['//x'], reads: [], hours: 1, rows: 5 }, { routes: ['/a'], reads: [], hours: '36', rows: 5 }]) expect((await loadStaffConfig({ ...POS, fetch: ok({ offline }) }))?.offline).toBeNull();
  });

  it('takes one sheet named alone, as the first kits wrote it, and none when there is none', async () => {
    const one = await loadStaffConfig({ ...POS, fetch: ok({ kit: { contract: 2, entry: '/assets/kit/kit-a.js', styles: '/assets/kit/root-a.css' } }) });
    expect(one?.kit).toEqual({ contract: 2, entry: '/assets/kit/kit-a.js', styles: ['/assets/kit/root-a.css'] });
    const none = await loadStaffConfig({ ...POS, fetch: ok({ kit: { contract: 2, entry: '/assets/kit/kit-a.js' } }) });
    expect(none?.kit?.styles).toEqual([]);
  });

  it('says nothing of access, parts, language, look or maps when the server said nothing', async () => {
    const config = await loadStaffConfig({ ...POS, fetch: ok({ connectionId: 'con_42', tables: {}, dir: 'up', theme: 'sepia', modules: [true], maps: 'on' }) });
    expect(config).toMatchObject({
      access: null,
      installId: null,
      slug: null,
      publicKeys: {},
      addOns: {},
      sharedTables: {},
      modules: null,
      locale: null,
      dir: null,
      theme: null,
      maps: null,
      user: null,
      now: null,
    });
  });

  it('reads a routing server named instead of a yes as routing on', async () => {
    const config = await loadStaffConfig({ ...POS, fetch: ok({ maps: { enabled: false, server: '', routing: 'https://route.example' } }) });
    expect(config?.maps).toEqual({ enabled: false, server: null, routing: true });
  });

  it('keeps a user with no name or email, and drops one with no id', async () => {
    expect((await loadStaffConfig({ ...POS, fetch: ok({ user: { id: 'u1' } }) }))?.user).toEqual({ id: 'u1', name: '', email: '' });
    // A role that needs a second factor not set up yet (LA23): only a yes is a yes.
    expect((await loadStaffConfig({ ...POS, fetch: ok({ user: { id: 'u1' }, secondFactorNeeded: true }) }))?.secondFactorNeeded).toBe(true);
    expect((await loadStaffConfig({ ...POS, fetch: ok({ user: { id: 'u1' }, secondFactorNeeded: 'yes' }) }))?.secondFactorNeeded).toBe(false);
    expect((await loadStaffConfig({ ...POS, fetch: ok({ user: { id: 7, name: 'x' } }) }))?.user).toBeNull();
  });

  it('is null outside a hosted staff build, without asking', async () => {
    const fetch = ok({});
    expect(await loadStaffConfig({ hosted: false, base: '/apps/pos/staff/', pathname: null, fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is null when an older server answers with the index page, or with no document', async () => {
    const html = vi.fn(async () => new Response('<!doctype html><html></html>', { status: 200 })) as unknown as typeof fetch;
    expect(await loadStaffConfig({ ...POS, fetch: html })).toBeNull();
    expect(await loadStaffConfig({ ...POS, fetch: ok(null) })).toBeNull();
    expect(await loadStaffConfig({ ...POS, fetch: ok([1, 2]) })).toBeNull();
    expect(await loadStaffConfig({ ...POS, fetch: byPath({}) })).toBeNull();
    const offline = vi.fn(async () => {
      throw new TypeError('offline');
    }) as unknown as typeof fetch;
    expect(await loadStaffConfig({ ...POS, fetch: offline })).toBeNull();
  });

  it('asks the mount the page is on when told the page, and the base as it is otherwise', async () => {
    const fetch = byPath({ '/apps/pos/kiln/staff/surface-config.json': { installId: 'inst-2' }, '/surface-config.json': { installId: 'mapped' } });
    expect((await loadStaffConfig({ ...POS, pathname: '/apps/pos/kiln/staff/orders', fetch }))?.installId).toBe('inst-2');
    expect((await loadStaffConfig({ ...POS, pathname: '/orders', fetch }))?.installId).toBe('mapped');
    expect((await loadStaffConfig({ hosted: true, base: '/apps/pos/kiln/staff/', pathname: null, fetch }))?.installId).toBe('inst-2');
  });

  it('asks the global fetch when given none', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ connectionId: 'c9' }), { status: 200 }));
    try {
      expect((await loadStaffConfig(POS))?.connectionId).toBe('c9');
      expect(spy).toHaveBeenCalledWith('/apps/pos/staff/surface-config.json', { cache: 'no-store', credentials: 'same-origin' });
    } finally {
      spy.mockRestore();
    }
  });
});

describe("the app's own reading of the document", () => {
  const DOC = { connectionId: 'c1', appName: 'Harbour Till', slug: 'kiln', translations: { v: 2, base: '/w/' }, languages: [{ tag: 'sw-KE' }] };

  it('hands the raw document to onDocument before it is parsed, words and languages included', async () => {
    const seen: unknown[] = [];
    const config = await loadStaffConfig({ ...POS, fetch: ok(DOC), onDocument: (doc) => seen.push(doc) });
    expect(seen).toEqual([DOC]);
    expect(config?.appName).toBe('Harbour Till');
  });

  it('merges what extend reads, told the base the config was asked at', async () => {
    const config = await loadStaffConfig({
      hosted: true,
      base: '/apps/clients/staff/',
      pathname: '/apps/clients/berlin/staff/x',
      fetch: byPath({ '/apps/clients/berlin/staff/surface-config.json': { connectionId: 'c1' } }),
      extend: (doc, { base }) => ({ installSlug: typeof doc.slug === 'string' ? doc.slug : base.split('/').filter(Boolean)[2] ?? null }),
    });
    expect(config).toMatchObject({ connectionId: 'c1', installSlug: 'berlin' });
  });

  it('boots with no config at all when the app reader throws, rather than half a config', async () => {
    const config = await loadStaffConfig({
      ...POS,
      fetch: ok(DOC),
      onDocument: () => {
        throw new Error('bad words');
      },
    });
    expect(config).toBeNull();
  });
});

describe('parseStaffConfig', () => {
  it('reads a document already in hand, and nothing that is not an object', () => {
    expect(parseStaffConfig({ connectionId: 'c1' })?.connectionId).toBe('c1');
    for (const doc of [null, undefined, 'x', 3, [{}]]) expect(parseStaffConfig(doc)).toBeNull();
  });

  it('tells extend the root when given no base', () => {
    const config = parseStaffConfig({}, { extend: (_doc, context) => ({ seenBase: context.base }) });
    expect(config?.seenBase).toBe('/');
  });

  it('makes an empty config to build fixtures from', () => {
    const empty = parseStaffConfig({})!;
    expect(empty.tables).toEqual({});
    expect({ ...empty, connectionId: 'c1' }.connectionId).toBe('c1');
  });

  it('names every field it reads, and none twice, apart from the ones it passes through', () => {
    const empty = parseStaffConfig({})!;
    expect([...PARSED_KEYS].sort()).toEqual(Object.keys(empty).sort());
    expect(new Set(PARSED_KEYS).size).toBe(PARSED_KEYS.length);
    for (const key of PASSED_THROUGH_KEYS) expect(PARSED_KEYS).not.toContain(key);
  });

  it('keeps payments off frozen, so no screen can switch them on by writing to it', () => {
    expect(Object.isFrozen(PAYMENTS_OFF)).toBe(true);
  });
});

describe('fetchSurfaceDocument', () => {
  const docs = {
    '/apps/events/customer/surface-config.json': { publishableKey: 'adm_pub_hall', addOns: { invoices: { keys: {} } } },
    '/apps/events/arena/customer/surface-config.json': { publishableKey: 'adm_pub_arena' },
  };

  it("reads a later install's own document from its own mount, either side", async () => {
    const fetch = byPath(docs);
    const arena = await fetchSurfaceDocument(configBase('/apps/events/customer/', '/apps/events/arena/customer/o'), fetch);
    expect(arena).toEqual({ publishableKey: 'adm_pub_arena' });
    const hall = await fetchSurfaceDocument('/apps/events/customer', fetch);
    expect(hall?.addOns).toEqual({ invoices: { keys: {} } });
    expect(vi.mocked(fetch).mock.calls.map((call) => String(call[0]))).toEqual([
      '/apps/events/arena/customer/surface-config.json',
      '/apps/events/customer/surface-config.json',
    ]);
  });

  it('is null when no config answers', async () => {
    expect(await fetchSurfaceDocument('/apps/events/gone/customer/', byPath(docs))).toBeNull();
  });

  it('asks only this origin', async () => {
    const fetch = ok({ connectionId: 'stolen' });
    for (const base of ['https://elsewhere.example/', '//elsewhere.example/', '/\\elsewhere.example/', 'apps/x/staff/']) {
      expect(await fetchSurfaceDocument(base, fetch), base).toBeNull();
      expect(await loadStaffConfig({ hosted: true, base, pathname: null, fetch }), base).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('one app installed on two databases', () => {
  /** Adminium as two installs answer it: the bare one on db-1, `kiln` on db-2, each with its own add-ons. */
  const served: Record<string, unknown> = {
    '/apps/ecommerce-shop/staff/surface-config.json': { connectionId: 'db-1', installId: 'inst-1', csrfToken: 'tok-1', addOns: { 'holiday-calendars': { version: '1.0.0', settings: {} } } },
    '/apps/ecommerce-shop/kiln/staff/surface-config.json': { connectionId: 'db-2', installId: 'inst-2', csrfToken: 'tok-2', addOns: {} },
  };
  const adminium = (calls: { url: string; headers: Record<string, string> }[]) =>
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, headers: { ...(init?.headers as Record<string, string> | undefined) } });
      const doc = served[url] ?? { data: [] };
      return new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

  it("reads the second install's own config, and every call it makes says that install", async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const cfg = (await loadStaffConfig({ hosted: true, base: '/apps/ecommerce-shop/staff/', pathname: '/apps/ecommerce-shop/kiln/staff/orders', fetch: adminium(calls) }))!;
    expect(cfg.installId).toBe('inst-2');
    expect(cfg.connectionId).toBe('db-2');
    // Its add-ons are its own: the first install's are not listed here.
    expect(cfg.addOns).toEqual({});

    calls.length = 0;
    const t = createSessionTransport({ tableOfRef: {}, connectionId: cfg.connectionId ?? undefined, installId: cfg.installId, staff: { csrfToken: cfg.csrfToken }, fetchImpl: adminium(calls) });
    await t.get('/api/v1/data/db-2/ecommerce_shop_orders');
    await t.mutate('/api/v1/add-ons/holiday-calendars', 'PATCH', { attachedTo: 'ecommerce-shop', enabled: false });
    // And round the transport: a file's bytes, a panel's code, in each of the three header shapes.
    await withInstall(adminium(calls), cfg.installId)('/api/v1/files?filename=a.pdf', { method: 'POST', headers: new Headers({ 'x-adminium-csrf': 'tok-2' }) });
    await withInstall(adminium(calls), cfg.installId)('/api/v1/files', { headers: [['x-adminium-csrf', 'tok-2']] });
    await withInstall(adminium(calls), cfg.installId)('/api/v1/files');
    // A Request keeps its own headers.
    await withInstall(adminium(calls), cfg.installId)(new Request('http://localhost/api/v1/files', { headers: { 'x-adminium-csrf': 'tok-3' } }));
    expect(calls).toHaveLength(6);
    for (const call of calls) expect(call.headers[INSTALL_HEADER]).toBe('inst-2');
    expect(calls[2]!.headers['x-adminium-csrf']).toBe('tok-2');
    expect(calls[3]!.headers['x-adminium-csrf']).toBe('tok-2');
    expect(calls[5]!.headers['x-adminium-csrf']).toBe('tok-3');
  });

  it("the first install's config names the first install", async () => {
    const cfg = (await loadStaffConfig({ hosted: true, base: '/apps/ecommerce-shop/staff/', pathname: '/apps/ecommerce-shop/staff/', fetch: adminium([]) }))!;
    expect(cfg.installId).toBe('inst-1');
    expect(Object.keys(cfg.addOns)).toEqual(['holiday-calendars']);
  });

  it('sends nothing extra when the config names no install', async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const send = adminium(calls);
    for (const id of [null, undefined, '']) expect(withInstall(send, id)).toBe(send);
    await withInstall(send, null)('/api/v1/files', { headers: { accept: 'application/json' } });
    expect(INSTALL_HEADER in calls[0]!.headers).toBe(false);
  });
});
