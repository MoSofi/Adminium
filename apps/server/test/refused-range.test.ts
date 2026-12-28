// SPDX-License-Identifier: MIT
/**
 * A RANGE OF NUMBERS AN APP REFUSES, IN ITS OWN WORDS, on SQLite, Postgres
 * and MySQL: a tax rate in hundredths of a percent, where 1 to 99 is a rate
 * somebody wrote as a percent. A new row and a changed value are refused with
 * the app's words in every language it has; a value the row holds from before
 * may be sent back with the rest of the form; a guest is told the same.
 */
import { REFUSED_RANGE_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { solveProof } from '../src/public-api/proof.js';
import { installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).REFUSED_RANGE_FLOOR }));

const SAY = { 'en-US': 'Write 7 % as 700.', 'de-DE': '7 % wird als 700 geschrieben.', 'ar-EG': 'اكتب 7٪ على شكل 700.' };
const validation = { min: 0, not: { from: 1, to: 99, say: SAY } };
const id = { ref: 'id', type: 'int', role: 'pk' };
const rates = {
  ref: 'rates',
  columns: [
    id,
    { ref: 'name', type: 'text', maxLength: 80, nullable: true },
    { ref: 'rate', type: 'int', default: 0, rules: { validation } },
    { ref: 'fee', type: 'decimal', scale: 2, nullable: true, rules: { validation } },
  ],
};

function shop(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: REFUSED_RANGE_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'sales', label: { 'en-US': 'Sales' }, order: 1 }],
    requiredSchema: { prefixed: true, tables: [rates] },
    pages: [{ ref: 'shop-rates', template: 'page-crud', title: { key: 't.rates', fallback: 'Rates' }, nav: { group: 'sales', icon: 'list', order: 1 }, bindings: { rows: 'rates' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const REFUSED = { code: 'refused-range', words: SAY };

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a range of numbers an app refuses, on ${dialect}`, () => {
    let s: WholeServer;
    const issue = (reply: { statusCode: number; json: () => unknown }) => [reply.statusCode, (reply.json() as { error?: { details?: { fields?: unknown } } }).error?.details?.fields];
    const held = async (key: number) => {
      const [row] = await s.rows(`SELECT rate, fee FROM shop_rates WHERE id = ${String(key)}`);
      return [Number(row!['rate']), row!['fee'] === null ? null : Number(row!['fee'])];
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, shop(), { people: {} });
      // Two rows from before the rule, one with a rate it refuses.
      await s.rows(`INSERT INTO shop_rates (id, name, rate, fee) VALUES (1, 'Old', 7, 7), (2, 'Good', 1900, NULL)`);
      // The rows were given their keys here, so Postgres counts on from there.
      if (dialect === 'postgres') await s.rows(`SELECT setval(pg_get_serial_sequence('shop_rates', 'id'), 2)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("refuses a new row in the range, both ends, in the app's words", async () => {
      for (const rate of [1, 7, 99, '7']) expect(issue(await s.make('owner', 'rates', { name: 'New', rate })), String(rate)).toEqual([422, { rate: REFUSED }]);
      expect(issue(await s.make('owner', 'rates', { name: 'New', rate: 700, fee: '7.50' }))).toEqual([422, { fee: REFUSED }]);
      // The other checks of the column are told first, as before.
      expect(issue(await s.make('owner', 'rates', { name: 'New', rate: -1 }))).toEqual([422, { rate: { code: 'too-small', n: 0 } }]);
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM shop_rates'))[0]!['n'])).toBe(2);
    });

    it('takes what lies outside it: nothing, 0, 100, and a part of one', async () => {
      for (const values of [{ rate: 0 }, { rate: 100 }, { rate: 700, fee: null }, { rate: 0, fee: '0.5' }, { rate: 0, fee: '99.5' }, {}]) expect(said(await s.make('owner', 'rates', { name: 'New', ...values })), JSON.stringify(values)).toBe('ok');
    });

    it('lets a value from before be sent back with the rest of the form, and refuses another in the range', async () => {
      expect(said(await s.change('owner', 'rates', 1, { name: 'Old, renamed', rate: 7, fee: '7.00' }))).toBe('ok');
      expect(said(await s.change('owner', 'rates', 1, { name: 'Again', rate: '7' }))).toBe('ok');
      expect(issue(await s.change('owner', 'rates', 1, { rate: 19 }))).toEqual([422, { rate: REFUSED }]);
      expect(issue(await s.change('owner', 'rates', 1, { fee: '8' }))).toEqual([422, { fee: REFUSED }]);
      expect(issue(await s.change('owner', 'rates', 2, { rate: 7 }))).toEqual([422, { rate: REFUSED }]);
      expect(await held(1)).toEqual([7, 7]);
      expect(said(await s.change('owner', 'rates', 1, { rate: 700 }))).toBe('ok');
      // Once it is right, the old one is refused like any other.
      expect(issue(await s.change('owner', 'rates', 1, { rate: 7 }))).toEqual([422, { rate: REFUSED }]);
      expect(await held(1)).toEqual([700, 7]);
    });

    it('refuses many rows changed at once', async () => {
      const many = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rates')}/bulk`, { action: 'update', ids: [1, 2], values: { rate: 7 } });
      expect(many.statusCode, many.body).toBe(422);
      expect([(await held(1))[0], (await held(2))[0]]).toEqual([700, 1900]);
    });
  });
}

describe.each(LEGS)('a guest is told the same — %s', (dialect, available) => {
  let h: (InvoicingHarness & { reply: Record<string, unknown> }) | undefined;
  let served: Served;
  let ip = 0;
  beforeAll(async () => {
    if (!available) return;
    const manifest = invoicingManifest([rates]);
    manifest['key'] = 'shop';
    manifest['compatibility'] = { minAdminiumVersion: REFUSED_RANGE_FLOOR };
    (manifest['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'rates' };
    manifest['frontends'] = [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ];
    manifest['publicAccess'] = [{ table: 'rates', methods: ['POST'], humanCheck: true, writable: ['name', 'rate'], select: ['id'] }];
    h = await installInvoicing(dialect, manifest);
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
  }, 180_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });
  const post = async (values: Record<string, unknown>) => {
    ip += 1;
    const remoteAddress = `10.9.4.${String(ip)}`;
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress, headers: served.headers() });
    const c = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    const headers = served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` });
    return served.composed.app.inject({ method: 'POST', url: '/api/v1/public/records/shop_rates', remoteAddress, headers, payload: { values } });
  };

  it.runIf(available)("with the column and the app's words", async () => {
    const refused = await post({ name: 'Mine', rate: 7 });
    expect(refused.statusCode, refused.body).toBe(400);
    expect(refused.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED', params: { column: 'rate', reason: 'refused-range', words: SAY } } });
    const taken = await post({ name: 'Mine', rate: 700 });
    expect(taken.statusCode, taken.body).toBe(201);
  });
});
