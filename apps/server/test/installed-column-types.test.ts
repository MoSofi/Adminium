// SPDX-License-Identifier: MIT
/**
 * A COLUMN AN APP MADE HOLDS WHAT ITS FILE SAYS, on every engine.
 *
 * Postgres and MySQL refuse a text in an amount by themselves. SQLite keeps
 * it, and every total then counts it as nothing. So a number, a yes/no and a
 * JSON column of a table an app made is held to its type on SQLite too, on
 * each way a row is written: a create, a change, a save with rows below it, a
 * bulk edit, an import and a guest's write.
 *
 * What stays as it was on SQLite: the owner's own tables (one an app only uses
 * included), the spellings SQLite keeps soundly, and a row that holds such a
 * value from before, which can be changed in its other fields.
 */
import { appTablesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { WriteContext, WriteTarget } from '../src/crud/write-context.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { solveProof } from '../src/public-api/proof.js';
import { installInvoicing, invoicingManifest, LEGS as INSTALL_LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.28' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

function tables(): Record<string, unknown>[] {
  return [
    {
      ref: 'rates',
      columns: [
        id,
        { ref: 'name', type: 'text', maxLength: 80 },
        { ref: 'amount', type: 'money', nullable: true },
        { ref: 'fee', type: 'decimal', default: 0 },
        { ref: 'seats', type: 'int', nullable: true },
        { ref: 'open', type: 'bool', default: true },
        { ref: 'extra', type: 'json', nullable: true },
      ],
    },
    { ref: 'sales', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'total', type: 'money', nullable: true, rules: { rollup: { from: 'lines', via: 'sale_id', sum: 'amount' } } }] },
    { ref: 'lines', columns: [id, { ref: 'sale_id', type: 'fk', references: 'sales' }, { ref: 'amount', type: 'money', nullable: true }] },
  ];
}

function till(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'till',
    name: 'Till',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Sales.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: { prefixed: true, tables: tables() },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'crm', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const fieldsOf = (res: Reply): Record<string, { code: string }> | undefined => (res.json() as { error?: { details?: { fields?: Record<string, { code: string }> } } }).error?.details?.fields;
const madeId = (res: Reply): number => Number((res.json() as { data: { id: unknown } }).data.id);

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a column an app made holds what its file says [${dialect}]`, () => {
    let s: WholeServer;
    let rate = 0;
    const make = (values: Record<string, unknown>) => s.make('owner', 'rates', values);
    const change = (key: number, values: Record<string, unknown>) => s.change('owner', 'rates', key, values);
    const held = async (key: number) => (await s.rows(`select * from till_rates where id = ${String(key)}`))[0]!;
    const count = async (table: string) => Number((await s.rows(`select count(*) as n from ${table}`))[0]!['n']);

    beforeAll(async () => {
      s = await wholeServer(dialect, till());
      const made = await make({ name: 'Adult', amount: '100.00' });
      expect(said(made), made.body).toBe('ok');
      rate = madeId(made);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it.each([
      ['a text in an amount', { amount: 'not money' }, 'amount'],
      ['an amount with a comma', { amount: '12,50' }, 'amount'],
      ['a text in a whole number', { seats: 'many' }, 'seats'],
      ['a word that is no yes or no', { open: 'maybe' }, 'open'],
      ['broken JSON', { extra: '{oops' }, 'extra'],
    ])('refuses %s, on a create and on a change', async (_what, values, column) => {
      const before = await count('till_rates');
      const row = await held(rate);
      for (const res of [await make({ name: 'Wrong', ...values }), await change(rate, values)]) {
        expect(said(res), res.body).toBe('422 VALIDATION_FAILED');
        expect(fieldsOf(res)).toEqual({ [column]: { code: 'invalid' } });
      }
      expect(await count('till_rates')).toBe(before);
      expect(await held(rate)).toEqual(row);
    });

    it.each([
      ['a no-break space', '\u00a012'],
      ['a thin space between the thousands', '1\u2009200'],
      ['a byte-order mark', '\ufeff12'],
      ['nothing but a no-break space', '\u00a0'],
    ])('says a number copied with %s holds a hidden character', async (_what, amount) => {
      const row = await held(rate);
      for (const res of [await make({ name: 'Pasted', amount }), await change(rate, { amount })]) {
        expect(said(res), res.body).toBe('422 VALIDATION_FAILED');
        expect(fieldsOf(res)).toEqual({ amount: { code: 'invalid-character' } });
      }
      expect(await held(rate)).toEqual(row);
    });

    it.runIf(dialect === 'sqlite')('refuses the spellings SQLite would keep as text, over the same number too', async () => {
      const seven = madeId(await make({ name: 'Seven', amount: 7, seats: 7 }));
      for (const amount of ['0x7', '0b111', '0o7', '7e', '--7', '\u0667', '7 7', 'Infinity']) {
        for (const res of [await make({ name: 'Odd', amount }), await change(seven, { amount }), await change(seven, { seats: amount })]) {
          expect(said(res), `${amount}: ${res.body}`).toBe('422 VALIDATION_FAILED');
          expect(Object.values(fieldsOf(res)!)).toEqual([{ code: 'invalid' }]);
        }
      }
      // The same number behind a hidden space is another value, and is judged.
      expect(fieldsOf(await change(seven, { amount: '\u00a07' }))).toEqual({ amount: { code: 'invalid-character' } });
      expect(await held(seven)).toMatchObject({ amount: 7, seats: 7 });
    });

    it.runIf(dialect === 'sqlite')('keeps every spelling it takes as a number, whatever its length', async () => {
      for (const amount of ['12', ' 12 ', '\t12\n', '+12', '12.', '.5', '1.2e3', '0012', '-0.50', '12345678901234567890.123']) {
        const made = madeId(await make({ name: 'Counted', amount }));
        const [row] = await s.rows(`select typeof(amount) as kind, amount from till_rates where id = ${String(made)}`);
        expect(['integer', 'real'], amount).toContain(row!['kind']);
        expect(row!['amount'], amount).toBe(Number(amount));
      }
      const from = performance.now();
      expect(fieldsOf(await make({ name: 'Long', amount: `${'1'.repeat(200_000)}x` }))).toEqual({ amount: { code: 'invalid' } });
      expect(fieldsOf(await make({ name: 'Long', amount: `${' '.repeat(200_000)}x` }))).toEqual({ amount: { code: 'invalid' } });
      expect(performance.now() - from).toBeLessThan(5_000);
    });

    it('refuses it in a row below the one saved, and writes nothing of the save', async () => {
      const save = (amount: unknown) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('sales')}`, { values: { title: 'Sale' }, children: { lines: [{ values: { amount: '5.00' } }, { values: { amount } }] } });
      const refused = await save('two');
      expect(said(refused), refused.body).toBe('422 VALIDATION_FAILED');
      expect([await count('till_sales'), await count('till_lines')]).toEqual([0, 0]);
      const kept = await save('2.50');
      expect(said(kept), kept.body).toBe('ok');
      expect(Number((await s.rows('select total from till_sales'))[0]!['total'])).toBe(7.5);
    });

    it('refuses it in a bulk edit: no row is changed', async () => {
      const other = madeId(await make({ name: 'Child', amount: 50 }));
      const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rates')}/bulk`, { action: 'update', ids: [rate, other], values: { amount: 'half' } });
      expect(res.body).toContain('invalid');
      expect([Number((await held(rate))['amount']), Number((await held(other))['amount'])]).toEqual([100, 50]);
    });

    it('refuses the line of an import that holds it, and brings in the others', async () => {
      const upload = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=rates.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: 'name,amount,extra\nFile one,5,"{""a"":1}"\nFile two,five,\nFile three,6,{oops' });
      expect(upload.statusCode, upload.body).toBe(201);
      const columns = ['name', 'amount', 'extra'].map((name) => ({ from: name, to: name }));
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (upload.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('rates'), mapping: { columns }, options: { skipInvalid: true } });
      expect(made.statusCode, made.body).toBe(201);
      expect((await s.send('owner', 'POST', `/api/v1/imports/${(made.json() as { data: { import: { id: string } } }).data.import.id}/run`, {})).statusCode).toBe(202);
      await s.jobs();
      expect((await s.rows(`select name from till_rates where name like 'File %' order by name`)).map((row) => row['name'])).toEqual(['File one']);
    });

    it('takes every spelling of a number, a yes/no and JSON it took before', async () => {
      for (const values of [{ amount: 12.5 }, { amount: '12.50' }, { amount: ' 7 ' }, { amount: '-3' }, { amount: null }, { seats: '4' }, { seats: 0 }, { open: true }, { open: 'true' }, { open: 'no' }, { open: 0 }, { open: '1' }, { extra: { a: 1 } }, { extra: '[1, 2]' }, { extra: null }]) {
        const res = await make({ name: 'Fine', ...values });
        expect(said(res), `${JSON.stringify(values)}: ${res.body}`).toBe('ok');
      }
    });

    it.runIf(dialect === 'sqlite')('goes on taking what SQLite alone took soundly: an empty box, and a tick in a whole number', async () => {
      for (const values of [{ fee: '' }, { amount: '' }, { seats: true }, { open: '' }, { extra: '' }]) {
        const res = await make({ name: 'As before', ...values });
        expect(said(res), `${JSON.stringify(values)}: ${res.body}`).toBe('ok');
      }
    });

    it.runIf(dialect === 'sqlite')('leaves a value stored before alone: the row is changed in its other fields, and mended', async () => {
      await s.rows(`insert into till_rates (id, name, amount, open, extra) values (900, 'Old', 'on request', 'perhaps', '{old')`);
      expect(said(await change(900, { name: 'Older' }))).toBe('ok');
      // A form that sends the whole row back, as it read it.
      const whole = await change(900, { name: 'Oldest', amount: 'on request', open: 'perhaps', extra: '{old' });
      expect(said(whole), whole.body).toBe('ok');
      const bulk = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rates')}/bulk`, { action: 'update', ids: [900], values: { seats: 3 } });
      expect(said(bulk), bulk.body).toBe('ok');
      expect(await held(900)).toMatchObject({ name: 'Oldest', amount: 'on request', seats: 3, open: 'perhaps', extra: '{old' });
      expect(fieldsOf(await change(900, { amount: 'ask us' }))).toEqual({ amount: { code: 'invalid' } });
      expect(said(await change(900, { amount: '9.90' }))).toBe('ok');
      expect((await held(900))['amount']).toBe(9.9);
    });

    it.runIf(dialect === 'sqlite')('knows a value stored before where nothing else reads the row: a single change and a batch', async () => {
      await s.rows(`insert into till_rates (id, name, amount) values (901, 'Old', 'on request')`);
      const view = await loadSnapshotView(s.meta, s.connectionId, { lists: true });
      const { db } = await s.manager.data(s.connectionId);
      const target: WriteTarget = { connectionId: s.connectionId, view, table: view.table(s.t('rates')), db, dialect, timezone: 'UTC' };
      const context: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null };
      const writes = createWriteService(writeStores(s.meta));
      const send = (values: Record<string, unknown>) => writes.update({ target, pk: { id: 901 }, values, context, announce: async () => {} });
      await send({ name: 'Older', amount: 'on request' });
      expect(await held(901)).toMatchObject({ name: 'Older', amount: 'on request' });
      await expect(send({ amount: 'ask us' })).rejects.toThrow();
      const issues = async (amount: string) => (await writes.beforeEach('update', target, context, [{ match: { id: 901 }, values: { amount } }]))[0]!.issues;
      expect(await issues('on request')).toBeNull();
      expect(await issues('ask us')).toEqual({ amount: { code: 'invalid' } });
    });

    it.runIf(dialect === 'sqlite')("leaves the owner's own tables as they were, one an app only uses included", async () => {
      await s.rows('CREATE TABLE ledger (id INTEGER PRIMARY KEY, amount DECIMAL(10,2), paid BOOLEAN, extra JSON)');
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
      const own = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/main.ledger`, { values: { amount: 'n/a', paid: 'soon', extra: '{oops' } });
      expect(said(own), own.body).toBe('ok');

      // The record as an install writes it for a table that was there before it.
      const record = (await appTablesRepo(s.meta).find(s.connectionId, 'till', 'rates'))!;
      const as = (state: 'adopted' | 'created') =>
        s.meta.db
          .updateTable('adminium_app_tables')
          .set({ state, owned: state === 'created' ? 1 : 0, updatedAt: record.updatedAt + (state === 'created' ? 2 : 1) } as never)
          .where('id', '=', record.id)
          .execute();
      await as('adopted');
      const used = await make({ name: 'Theirs', amount: 'n/a' });
      expect(said(used), used.body).toBe('ok');
      await as('created');
      expect(said(await make({ name: 'Ours', amount: 'n/a' }))).toBe('422 VALIDATION_FAILED');
    });
  });
}

/** The same tables, with a guest's create of a rate on the public door. */
function shop(): Record<string, unknown> {
  const manifest = invoicingManifest(tables());
  manifest['key'] = 'shop';
  manifest['compatibility'] = { minAdminiumVersion: '0.3.28' };
  (manifest['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'sales' };
  manifest['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  manifest['publicAccess'] = [{ table: 'rates', methods: ['POST'], humanCheck: true, writable: ['name', 'amount', 'extra'], select: ['id'] }];
  return manifest;
}

describe.each(INSTALL_LEGS)("a guest's write is held to it too — %s", (dialect, available) => {
  let h: (InvoicingHarness & { reply: Record<string, unknown> }) | undefined;
  let served: Served;
  let ip = 0;
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop());
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
  }, 180_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });
  const post = async (values: Record<string, unknown>) => {
    ip += 1;
    const remoteAddress = `10.9.1.${String(ip)}`;
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress, headers: served.headers() });
    const c = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    const headers = served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` });
    return served.composed.app.inject({ method: 'POST', url: '/api/v1/public/records/shop_rates', remoteAddress, headers, payload: { values } });
  };
  const count = async () => Number((await h!.rows(`select count(*) as n from ${h!.real('rates')}`))[0]!['n']);

  it.runIf(available)('refuses a text in an amount and broken JSON, and takes a number', async () => {
    for (const values of [{ name: 'Guest', amount: 'lots' }, { name: 'Guest', extra: '{oops' }]) {
      const res = await post(values);
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED' } });
    }
    expect(await count()).toBe(0);
    const taken = await post({ name: 'Guest', amount: '12.50', extra: { a: 1 } });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(await count()).toBe(1);
  });
});
