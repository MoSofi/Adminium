// SPDX-License-Identifier: MIT
/**
 * A PERSON'S COPY REACHED THROUGH ITS ROW'S PARENTS (`via: ["order_id",
 * "customer_id"]`), against the whole server on SQLite, Postgres and MySQL:
 * a shop that keeps the words a buyer had printed on an order line, which
 * links to its order and never to the customer.
 *
 *  - The privacy search finds the lines of her own orders, and a return's
 *    line two parents away (a return asked through the order's own link has
 *    no customer of its own); the erase preview counts exactly the rows the
 *    erasure then writes.
 *  - On the kept order lines only the words go (`evenIfKept`): the price,
 *    quantity and link stay, and so do her name and address on the kept
 *    order. On the return's line, a table nobody keeps, only the chained
 *    copy goes: its own words of another kind (a personal remark) stay, since
 *    a row with no link of its own names nobody by itself.
 *  - Another customer's lines, a guest order that holds her very address,
 *    and a line with no order stay as they were.
 *  - The audit log's images of her lines and a line removed from her order
 *    lose the words.
 */
import { permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

// A copy reached through its parents is read from the release to come.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.83' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 80, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const int = (ref: string) => ({ ref, type: 'int', nullable: true });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
const en = (value: string) => ({ 'en-US': value });

const LEA = 'lea.stone@fieldmail.example';
const WORDS = ['lettering', 'lettering_as_ordered', 'line_label'] as const;
const THROUGH_ORDER = ['order_id', 'customer_id'];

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
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.83', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'sales', label: en('Sales'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'customers', keyField: 'name', columns: [id, text('name'), text('email', 254, { rules: { personal: true } })] },
        { ref: 'orders', keyField: 'number', keep: { law: 'tax' }, columns: [id, text('number', 20), fk('customer_id', 'customers'), text('name'), text('email', 254), int('total')] },
        {
          ref: 'order_lines',
          keep: { law: 'tax' },
          removal: { history: true },
          columns: [id, fk('order_id', 'orders'), int('qty'), int('price'), text('lettering', 40), text('lettering_as_ordered', 40), text('line_label', 140)],
        },
        { ref: 'returns', keep: { law: 'tax' }, columns: [id, fk('order_id', 'orders'), fk('customer_id', 'customers'), text('reason', 40)] },
        { ref: 'return_lines', columns: [id, fk('return_id', 'returns'), int('qty'), text('line_label', 140), text('remark', 200, { rules: { personal: true } })] },
      ],
    },
    people: [
      {
        table: 'customers',
        kind: 'people',
        email: 'email',
        name: 'name',
        copies: [
          { table: 'orders', column: 'name', holds: 'name', via: 'customer_id' },
          { table: 'orders', column: 'email', holds: 'email', via: 'customer_id' },
          ...WORDS.map((column) => ({ table: 'order_lines', column, holds: 'details', via: THROUGH_ORDER, evenIfKept: true })),
          { table: 'return_lines', column: 'line_label', holds: 'details', via: ['return_id', 'order_id', 'customer_id'] },
        ],
      },
    ],
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't.orders', fallback: 'Orders' }, nav: { group: 'sales', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

interface Preview {
  found: boolean;
  goes: { kind: string; count: number; table?: string }[];
  stays: { kind: string; reason: string; count: number | null; table?: string }[];
}
interface Found {
  sources: { id: string; kind: string; table: string | null; keptByLaw: string | null; count: number; keys: string[] }[];
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a copy reached through its parents, erased on ${dialect}`, () => {
    let s: WholeServer;
    const before: Record<string, Record<string, unknown>> = {};
    const one = async (ref: string, key: number) => (await s.rows(`SELECT * FROM shop_${ref} WHERE id = ${String(key)}`))[0]!;
    let previewed: Preview;
    let found: Found;
    let counts: Record<string, number> = {};

    beforeAll(async () => {
      s = await wholeServer(dialect, shop(), { people: { pia: [] } });
      const officer = await rolesRepo(s.meta).create({ slug: 'privacy-officer', name: 'Privacy officer' });
      await permissionsRepo(s.meta).grant(officer.id, 'system', 'privacy.manage', { allowed: true });
      await rolesRepo(s.meta).assignToUser(s.ids['pia']!, officer.id);

      await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea Stone', '${LEA}'), (2, 'Max Bell', 'max.bell@fieldmail.example')`);
      await s.rows(
        `INSERT INTO shop_orders (id, number, customer_id, name, email, total) VALUES ` +
          `(1, 'NO-1', 1, 'Lea Stone', '${LEA}', 7500), (2, 'NO-2', 2, 'Max Bell', 'max.bell@fieldmail.example', 2500), ` +
          // A guest order with her very address: no link to her, so its lines are not reached by the chain.
          `(3, 'NO-3', NULL, 'Lea S.', '${LEA}', 2500)`,
      );
      await s.rows(
        `INSERT INTO shop_order_lines (id, order_id, qty, price, lettering, lettering_as_ordered, line_label) VALUES ` +
          `(1, 1, 1, 2500, 'MIA', 'MIA', 'Red · M · MIA'), (2, 1, 2, 2500, 'NOAH', 'NOAH', 'Blue · S · NOAH'), (3, 2, 1, 2500, 'MAX JR', 'MAX JR', 'Red · L · MAX JR'), ` +
          `(4, 3, 1, 2500, 'GUEST', 'GUEST', 'Red · S · GUEST'), (5, NULL, 1, 2500, 'LOOSE', 'LOOSE', 'Red · S · LOOSE'), (6, 1, 1, 2500, NULL, NULL, 'Green · M'), ` +
          `(7, 1, 1, 2500, 'ZOE', 'ZOE', 'Red · XS · ZOE')`,
      );
      // Her return asked through the order's own link: no customer on it. Max's asked signed in.
      await s.rows(`INSERT INTO shop_returns (id, order_id, customer_id, reason) VALUES (1, 1, NULL, 'faulty'), (2, 2, 2, 'faulty')`);
      await s.rows(`INSERT INTO shop_return_lines (id, return_id, qty, line_label, remark) VALUES (1, 1, 1, 'Red · M · MIA', 'Seam split'), (2, 2, 1, 'Red · L · MAX JR', 'Faded')`);

      // The desk corrects her words (the audit log keeps both), and takes a line off her order (its removed row is kept).
      expect(said(await s.change('owner', 'order_lines', 1, { lettering: 'MIAH' }))).toBe('ok');
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('order_lines')}/7`))).toBe('ok');

      // Both are held in clear until the erasure.
      const held = JSON.stringify((await s.meta.db.selectFrom('adminium_audit_log').select('changes').execute()).map((entry) => entry.changes));
      expect(held).toMatch(/MIAH/);
      expect(held).toMatch(/ZOE/);
      expect(JSON.stringify((await s.meta.db.selectFrom('adminium_removed_rows').select('image').where('entityId', '=', '7').execute()).map((row) => row.image))).toMatch(/ZOE/);

      for (const [ref, key] of [['order_lines', 1], ['order_lines', 3], ['order_lines', 4], ['order_lines', 5], ['orders', 1], ['orders', 3], ['return_lines', 1], ['return_lines', 2], ['returns', 1]] as const) before[`${ref}:${String(key)}`] = await one(ref, key);

      const search = await s.send('pia', 'POST', '/api/v1/privacy/find', { address: LEA });
      expect(search.statusCode, search.body).toBe(200);
      // The guest order under her address goes by another name: somebody of their own on the list, and not ticked.
      const listed = dataOf<{ people: { id: string; name: string | null }[] }>(search).people;
      expect(listed.map((one) => one.name).sort()).toEqual(['Lea S.', 'Lea Stone']);
      const lea = { address: LEA, people: listed.filter((one) => one.name === 'Lea Stone').map((one) => one.id) };
      found = dataOf<Found>(await s.send('pia', 'POST', '/api/v1/privacy/find', lea));
      const preview = await s.send('pia', 'POST', '/api/v1/privacy/erase/preview', lea);
      expect(preview.statusCode, preview.body).toBe(200);
      previewed = dataOf<Preview>(preview);
      const erased = await s.send('pia', 'POST', '/api/v1/privacy/erase', { ...lea, confirm: 'Lea Stone' });
      expect(erased.statusCode, erased.body).toBe(200);
      counts = dataOf<{ counts: Record<string, number> }>(erased).counts;
    }, 240_000);

    afterAll(async () => {
      await s?.close();
    });

    it('the search finds the lines of her own orders, and the line of her return two parents away', () => {
      const by = Object.fromEntries(found.sources.map((source) => [source.id, source]));
      expect(by['copy-shop-customers-order_lines']).toMatchObject({ kind: 'copy', table: s.t('order_lines'), keptByLaw: 'tax', count: 3 });
      expect([...by['copy-shop-customers-order_lines']!.keys].sort()).toEqual(['1', '2', '6']);
      expect(by['copy-shop-customers-return_lines']).toMatchObject({ kind: 'copy', table: s.t('return_lines'), keptByLaw: null, count: 1, keys: ['1'] });
    });

    it('the preview counts exactly the rows the erasure writes', () => {
      const goes = Object.fromEntries(previewed.goes.filter((item) => item.kind === 'copy').map((item) => [item.table, item.count]));
      expect(goes).toEqual({ [s.t('order_lines')]: 3, [s.t('return_lines')]: 1 });
      expect(counts['copy-shop-customers-order_lines']).toBe(goes[s.t('order_lines')]);
      expect(counts['copy-shop-customers-return_lines']).toBe(goes[s.t('return_lines')]);
      // Her order is the law's, her name and address on it included: it stays, and is never in "what goes".
      expect(goes[s.t('orders')]).toBeUndefined();
      expect(previewed.stays).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'app-rows', reason: 'tax', table: s.t('orders') })]));
    });

    it('empties the words on her kept lines, and nothing else of them', async () => {
      for (const key of [1, 2]) {
        const line = await one('order_lines', key);
        for (const column of WORDS) expect(line[column], `${String(key)}.${column}`).toBeNull();
      }
      expect(await one('order_lines', 1)).toEqual({ ...before['order_lines:1'], lettering: null, lettering_as_ordered: null, line_label: null });
      // A line with no words: still hers, nothing to empty but its label.
      expect((await one('order_lines', 6))['line_label']).toBeNull();
      // Her kept order keeps her name and address: the law's record.
      expect(await one('orders', 1)).toEqual(before['orders:1']);
    });

    it('on a table nobody keeps, takes only the chained copy, not the row\'s other words', async () => {
      expect(await one('return_lines', 1)).toEqual({ ...before['return_lines:1'], line_label: null });
      expect(await one('returns', 1)).toEqual(before['returns:1']);
    });

    it("leaves another customer's lines, a guest order with her address, and a line with no order", async () => {
      expect(await one('order_lines', 3)).toEqual(before['order_lines:3']);
      expect(await one('return_lines', 2)).toEqual(before['return_lines:2']);
      expect(await one('order_lines', 4)).toEqual(before['order_lines:4']);
      expect(await one('orders', 3)).toEqual(before['orders:3']);
      expect(await one('order_lines', 5)).toEqual(before['order_lines:5']);
    });

    it('takes her words out of the audit log and out of the line removed from her order', async () => {
      const logged = await s.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).execute();
      // The entries stay: the desk's change of her words, and the line's removal.
      expect(logged.filter((entry) => entry.action === 'record.update').length).toBeGreaterThan(0);
      expect(logged.filter((entry) => JSON.stringify(entry.changes ?? null).includes('MIA')).map((entry) => entry.action)).toEqual([]);
      // The log's record of the removed line loses its words too.
      expect(JSON.stringify(logged.map((entry) => entry.changes))).not.toMatch(/ZOE/);
      const removed = await s.meta.db.selectFrom('adminium_removed_rows').select(['image', 'entityId']).where('entityId', '=', '7').execute();
      expect(removed).toHaveLength(1);
      expect(JSON.stringify(removed[0]!.image)).not.toMatch(/ZOE/);
      expect(JSON.stringify(removed[0]!.image)).toMatch(/2500/);
    });

    it('finds nothing more once she is erased', async () => {
      const { people } = dataOf<{ people: { id: string }[] }>(await s.send('pia', 'POST', '/api/v1/privacy/find', { address: LEA }));
      const again = dataOf<Preview>(await s.send('pia', 'POST', '/api/v1/privacy/erase/preview', { address: LEA, people: people.map((one) => one.id) }));
      expect(again.goes.filter((item) => item.kind === 'copy')).toEqual([]);
    });
  });
}
