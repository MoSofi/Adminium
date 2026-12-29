// SPDX-License-Identifier: MIT
/**
 * A TOTAL AN UPDATE BRINGS THAT GOES BY A COLUMN THE SAME UPDATE ADDS, on
 * SQLite, Postgres and MySQL, through the real installer. The column is added
 * as one that may be empty, whatever the app says. Filled for every row, it
 * carries the total; where rows there would have no value, the check says so
 * and nothing is changed. And no save can empty it afterwards: a row with no
 * value would be in no total, and nobody would see the money missing.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.28' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Record<string, unknown>) => ({ ref, type: 'money', nullable: true, ...(rules === undefined ? {} : { rules }) });
const total = (ref: string, column: string, eq: unknown) => money(ref, { rollup: { from: 'lines', via: 'deal_id', sum: 'price', where: { column, eq } } });

function shop(version: string, deals: unknown[] = [], lines: unknown[] = [], more: unknown[] = []): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'sales', label: { 'en-US': 'Sales' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'deals', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, ...deals] },
        { ref: 'lines', columns: [id, { ref: 'deal_id', type: 'fk', references: 'deals' }, { ref: 'qty', type: 'int', default: 1 }, money('price'), ...lines] },
        ...more,
      ],
    },
    pages: [{ ref: 'shop-deals', template: 'page-crud', title: { key: 't.deals', fallback: 'Deals' }, nav: { group: 'sales', icon: 'list', order: 1 }, bindings: { rows: 'deals' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const GRADE = { ref: 'grade', type: 'enum', enum: ['a', 'b'] };
const SIZE = { ref: 'size', type: 'int', rules: { formula: { if: [{ gt: ['qty', 1] }, 2, 1] } } };
/** Worked out from a column that may be empty: a line with no weight has none. */
const HEAVY = { ref: 'heavy', type: 'int', rules: { formula: { mul: ['weight', 1] } } };
const WEIGHT = { ref: 'weight', type: 'int', nullable: true };
const GIFT = { ref: 'gift', type: 'bool', default: false };

const n = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a total by a column the same update adds, on ${dialect}`, () => {
    let s: WholeServer;
    const update = async (manifest: Record<string, unknown>) => {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      return s.send('owner', 'POST', '/api/v1/apps/shop/update', {});
    };
    const deals = async (...columns: string[]) => (await s.rows(`SELECT id, ${columns.join(', ')} FROM shop_deals ORDER BY id`)).map((row) => [Number(row['id']), ...columns.map((column) => n(row[column]))]);

    beforeAll(async () => {
      s = await wholeServer(dialect, shop('0.1.0'), { people: {} });
      await s.rows(`INSERT INTO shop_deals (id, name) VALUES (1, 'Atrium'), (2, 'Belvedere')`);
      await s.rows(`INSERT INTO shop_lines (id, deal_id, qty, price) VALUES (1, 1, 2, 10), (2, 1, 1, 5.5), (3, 2, 1, 4)`);
      // The rows were given their keys here, so Postgres counts on from there.
      if (dialect === 'postgres') await s.rows(`SELECT setval(pg_get_serial_sequence('shop_lines', 'id'), 3)`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('refuses one by a column that rows already there would have no value in, before anything is changed', async () => {
      const refused = await update(shop('0.1.1', [total('best', 'grade', 'a')], [GRADE]));
      expect(refused.statusCode, refused.body).toBe(422);
      const { problems } = (refused.json() as { error: { details: { problems: Record<string, unknown>[] } } }).error.details;
      expect(problems).toEqual([expect.objectContaining({ code: 'TOTAL_ON_EMPTY', table: 'deals', column: 'best', message: expect.stringContaining('"shop_lines.grade"') })]);
      await expect(s.rows('SELECT grade FROM shop_lines')).rejects.toThrow();
      await expect(s.rows('SELECT best FROM shop_deals')).rejects.toThrow();
    }, 120_000);

    it('brings one by a column it works out, and one by a column with a default, right for the rows already there', async () => {
      const updated = await update(shop('0.1.2', [total('large', 'size', 2), total('paid', 'gift', false)], [SIZE, GIFT]));
      expect(updated.statusCode, updated.body).toBe(200);
      expect(await deals('large', 'paid')).toEqual([[1, 10, 15.5], [2, 0, 4]]);
    }, 120_000);

    it('keeps both in step from then on', async () => {
      expect(said(await s.change('owner', 'lines', 2, { qty: 3 }))).toBe('ok');
      expect(said(await s.change('owner', 'lines', 1, { gift: true }))).toBe('ok');
      expect(await deals('large', 'paid')).toEqual([[1, 15.5, 5.5], [2, 0, 4]]);
      expect(said(await s.make('owner', 'lines', { deal_id: 2, qty: 5, price: '3' }))).toBe('ok');
      expect(await deals('large', 'paid')).toEqual([[1, 15.5, 5.5], [2, 3, 7]]);
    });

    it('refuses to leave either empty, by a new row, a change, many at once or what it is worked out from, and the totals stay', async () => {
      const issue = (reply: { statusCode: number; json: () => unknown }) => [reply.statusCode, (reply.json() as { error: { details?: { fields?: unknown } } }).error.details?.fields];
      expect(issue(await s.make('owner', 'lines', { deal_id: 2, qty: 1, price: '9', gift: null }))).toEqual([422, { gift: { code: 'required' } }]);
      expect(issue(await s.change('owner', 'lines', 3, { gift: null }))).toEqual([422, { gift: { code: 'required' } }]);
      const many = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('lines')}/bulk`, { action: 'update', ids: [1, 3], values: { gift: null } });
      expect(many.statusCode, many.body).toBe(422);
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM shop_lines WHERE gift IS NULL OR size IS NULL'))[0]!['n'])).toBe(0);
      expect(await deals('large', 'paid')).toEqual([[1, 15.5, 5.5], [2, 3, 7]]);
      // Left out, it is the default, as before.
      expect(said(await s.change('owner', 'lines', 3, { qty: 1 }))).toBe('ok');
    });

    it('refuses a new one by a column that some rows were left empty in since', async () => {
      await s.rows('UPDATE shop_lines SET gift = NULL WHERE id = 3');
      const wants = [total('large', 'size', 2), total('paid', 'gift', false)];
      const refused = await update(shop('0.1.3', [...wants, total('given', 'gift', true)], [SIZE, GIFT]));
      expect(refused.statusCode, refused.body).toBe(422);
      expect(refused.body).toContain('Give them one, then check again.');
      await s.rows(dialect === 'postgres' ? 'UPDATE shop_lines SET gift = false WHERE id = 3' : 'UPDATE shop_lines SET gift = 0 WHERE id = 3');
      const updated = await s.send('owner', 'POST', '/api/v1/apps/shop/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      expect((await deals('given')).map((row) => row[1])).toEqual([10, 0]);
    }, 120_000);

    it('stops where a row already there has no value to work out, says which column, and goes through once it has', async () => {
      const wants = [total('large', 'size', 2), total('paid', 'gift', false), total('given', 'gift', true)];
      expect((await update(shop('0.1.4', wants, [SIZE, GIFT, WEIGHT]))).statusCode).toBe(200);
      await s.rows('UPDATE shop_lines SET weight = 5 WHERE id <> 3');
      const heavy = shop('0.1.5', [...wants, total('of_five', 'heavy', 5)], [SIZE, GIFT, WEIGHT, HEAVY]);
      const stopped = await update(heavy);
      expect(stopped.statusCode, stopped.body).toBeGreaterThanOrEqual(400);
      expect(stopped.body).toContain('lines.heavy');
      expect(stopped.body).toContain('1 of its rows');
      await s.rows('UPDATE shop_lines SET weight = 7 WHERE id = 3');
      const updated = await s.send('owner', 'POST', '/api/v1/apps/shop/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      expect((await deals('of_five')).map((row) => row[1])).toEqual([15.5, 3]);
      // From then on a line without a weight is refused, by the column a person can fill in.
      const refused = await s.change('owner', 'lines', 3, { weight: null });
      expect([refused.statusCode, (refused.json() as { error: { details: { fields: unknown } } }).error.details.fields]).toEqual([422, { weight: { code: 'required' } }]);
    }, 180_000);

    it('goes by a column copied through a link that may be empty: a new line without the link is refused by its name, and stands in no wrong total', async () => {
      const kinds = [{ ref: 'kinds', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'level', type: 'int', nullable: true }] }];
      const wants = [total('large', 'size', 2), total('paid', 'gift', false), total('given', 'gift', true), total('of_five', 'heavy', 5)];
      const lines = [SIZE, GIFT, WEIGHT, HEAVY, { ref: 'kind_id', type: 'fk', references: 'kinds', nullable: true }];
      expect((await update(shop('0.1.6', wants, lines, kinds))).statusCode).toBe(200);
      await s.rows(`INSERT INTO shop_kinds (id, name, level) VALUES (1, 'One', 1), (2, 'None', NULL)`);
      await s.rows('UPDATE shop_lines SET kind_id = 1');
      const LEVEL = { ref: 'level', type: 'int', rules: { copy: { via: 'kind_id', from: 'level' } } };
      const updated = await update(shop('0.1.7', [...wants, total('first', 'level', 1)], [...lines, LEVEL], kinds));
      expect(updated.statusCode, updated.body).toBe(200);
      const first = async () => (await deals('first')).map((row) => row[1]);
      const before = await first();
      const issue = (reply: { statusCode: number; json: () => unknown }) => [reply.statusCode, (reply.json() as { error: { details?: { fields?: unknown } } }).error.details?.fields];
      const line = { deal_id: 2, qty: 1, weight: 1, price: '20' };
      expect(issue(await s.make('owner', 'lines', line))).toEqual([422, { kind_id: { code: 'required' } }]);
      expect(issue(await s.make('owner', 'lines', { ...line, kind_id: null }))).toEqual([422, { kind_id: { code: 'required' } }]);
      expect(issue(await s.make('owner', 'lines', { ...line, kind_id: 2 }))).toEqual([422, { level: { code: 'required' } }]);
      expect(await first()).toEqual(before);
      expect(said(await s.make('owner', 'lines', { ...line, kind_id: 1 }))).toBe('ok');
      expect(await first()).toEqual([before[0], before[1]! + 20]);
      expect(Number((await s.rows('SELECT COUNT(*) AS n FROM shop_lines WHERE level IS NULL'))[0]!['n'])).toBe(0);
    }, 180_000);
  });
}
