// SPDX-License-Identifier: MIT
/**
 * A NUMBER GIVEN AGAIN, and what an add-on's own rows say of it: which account
 * a part is booked to, what was written about it. Such a row is never deleted;
 * it is set aside, under the old table's name, once its row is gone and before
 * a new row could be taken for it. A row brought back keeps all that names it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lookForOldReceipts } from '../src/ledgers/old-receipts.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { fixit, kit } from './fixtures/answers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<object>()), APP_VERSION: (await import('@adminium/manifest')).ANSWERS_FLOOR }));
// The server's own look is left out: each test looks when it is ready for it.
vi.mock('../src/ledgers/old-receipts.js', async (original) => ({ ...(await original<object>()), createOldReceiptLooks: () => async () => undefined }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;

const PARTS = 'fixit:parts';

const app = (jobs = 0): Doc => {
  const doc = fixit();
  doc['requiredSchema'].tables.push({ ref: 'shelves', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40 }] });
  // Its key is made, not counted.
  doc['requiredSchema'].tables.push({ ref: 'boxes', columns: [{ ref: 'id', type: 'uuid', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40 }] });
  if (jobs > 0) doc['seeds'] = [{ table: 'jobs', rows: Array.from({ length: jobs }, () => ({})) }];
  return doc;
};

/** The ledger add-on, with a list people keep (`links`) and one a round writes (`notes`), whose `ref` is the only one of its kind. */
const linking = (): Doc => {
  const doc = kit(null);
  const names = (stem: string, row: string): Doc[] => [
    { ref: `${stem}_table`, type: 'text', maxLength: 40, nullable: true, rules: { tableRef: true } },
    { ref: row, type: 'text', maxLength: 64, nullable: true },
  ];
  const shape = doc['requiredSchema'].tables[0].columns[0] as Doc;
  doc['requiredSchema'].tables.push(
    { ref: 'links', columns: [shape, ...names('source', 'source_row').map((column) => ({ ...column, nullable: false })), { ref: 'account_id', type: 'fk', references: 'accounts' }], unique: [['source_table', 'source_row', 'account_id']] },
    { ref: 'notes', columns: [shape, ...names('for', 'for_record'), ...names('sale', 'sale_key'), { ref: 'ref', type: 'text', maxLength: 60, nullable: true, unique: true }, { ref: 'receipt_id', type: 'fk', references: 'postings', nullable: true }] },
  );
  return doc;
};

describe.each(LEGS)('what names a number given again — %s', (dialect, available) => {
  let w: LedgerApp;
  let account: number;
  afterEach(async () => {
    await w?.close();
  });
  const start = async (doc = app()) => {
    w = await ledgerApp(dialect, doc, { kit: linking(), attach: true });
    account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Motor', opening: '1000', max_holds: 100 }));
  };
  const ok = async (reply: ReturnType<LedgerApp['send']>) => {
    const res = await reply;
    expect(res.statusCode, res.body).toBeLessThan(300);
    return res;
  };
  const part = (values: Doc = {}) => w.made(w.make('boss', 'fixit_parts', { account, qty: '1', stage: 'wanted', ...values }));
  const link = (row: unknown, table = PARTS) => w.rows(`insert into {ledger_kit_links} (source_table, source_row, account_id) values ('${table}', '${String(row)}', ${String(account)})`);
  const note = (row: unknown, more: { sale?: unknown; receipt?: unknown } = {}) =>
    w.rows(`insert into {ledger_kit_notes} (for_table, for_record, sale_table, sale_key, {ref}, receipt_id) values ('${PARTS}', '${String(row)}', ${more.sale === undefined ? 'null, null' : `'${PARTS}', '${String(more.sale)}'`}, '${PARTS}:${String(row)}:credit', ${String(more.receipt ?? 'null')})`);
  const links = async () => (await w.rows('select id, source_table, source_row from {ledger_kit_links} order by id')).map((row) => [Number(row['id']), row['source_table'], row['source_row']]);
  const notes = async () => (await w.rows('select id, for_table, for_record, sale_table, sale_key, {ref} from {ledger_kit_notes} order by id')).map((row) => [Number(row['id']), row['for_table'], row['for_record'], row['sale_table'], row['sale_key'], row['ref']]);
  const leave = () => ok(w.send('boss', 'DELETE', '/api/v1/apps/fixit', { dropTables: true, confirmKey: 'fixit' }));
  const come = async (doc = app()) => {
    await w.h.stageApp(doc);
    const installed = await w.h.install('fixit', '0.1.0', {});
    expect(installed.statusCode, installed.body).toBe(200);
    expect((await w.h.inject({ method: 'POST', url: '/add-ons/ledger-kit/attachments', payload: { app: 'fixit' } })).statusCode).toBeLessThan(300);
    await w.restart();
  };
  /** As a version that knew nothing of this left them. */
  const asBefore = async () => {
    await w.rows(`update {ledger_kit_links} set source_table = '${PARTS}'`);
    await w.rows(`update {ledger_kit_notes} set for_table = '${PARTS}', {ref} = '${PARTS}:1:credit' where id = 1`);
  };
  /** Rows of a table deleted past every door, and its numbers begun again. */
  const wipe = async (table: string) => {
    await w.rows(`delete from {${table}}`);
    if (dialect === 'postgres') await w.rows(`alter table {${table}} alter column id restart with 1`);
    if (dialect === 'mysql') await w.rows(`alter table {${table}} auto_increment = 1`);
  };
  const bring = async (csv: string, table = 'fixit_parts') => {
    const sent = await ok(w.send('boss', 'POST', '/api/v1/imports/upload?filename=parts.csv', csv, { 'content-type': 'text/csv' }));
    const columns = csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name }));
    const ready = await ok(w.send('boss', 'POST', '/api/v1/imports', { fileId: (sent.json() as Doc)['data'].fileId, connectionId: w.h.connectionId, table: w.t(table), mapping: { columns } }));
    await ok(w.send('boss', 'POST', `/api/v1/imports/${String((ready.json() as Doc)['data'].import.id)}/run`, {}));
    await w.jobs();
  };

  it.skipIf(!available)('an app removed with its tables: every row that names one of theirs is kept under the old name, and the new rows begin without', async () => {
    await start();
    for (let n = 1; n <= 2; n += 1) await link(await part());
    await link(1, 'other:parts');
    await note(1, { sale: 2 });
    await note(2);
    await leave();
    const aside = {
      links: [[1, `${PARTS}~1`, '1'], [2, `${PARTS}~2`, '2'], [3, 'other:parts', '1']],
      notes: [[1, `${PARTS}~1`, '1', `${PARTS}~1`, '2', `${PARTS}:1:credit~1`], [2, `${PARTS}~2`, '2', null, null, `${PARTS}:2:credit~2`]],
    };
    expect(await links()).toEqual(aside.links);
    expect(await notes()).toEqual(aside.notes);

    await come();
    for (let n = 1; n <= 2; n += 1) {
      expect(await part()).toBe(n);
      await link(n);
      await note(n);
    }
    expect((await links()).slice(0, 3)).toEqual(aside.links);
    expect((await links()).slice(3).map((row) => row[1])).toEqual([PARTS, PARTS]);
    expect((await notes()).slice(0, 2)).toEqual(aside.notes);
    expect((await notes()).slice(2).map((row) => row[5])).toEqual([`${PARTS}:1:credit`, `${PARTS}:2:credit`]);
  }, 400_000);

  it.skipIf(!available)('a shop that was installed again before this was known: each new row sets aside what names its number, and no other', async () => {
    await start();
    for (let n = 1; n <= 3; n += 1) await link(n);
    await note(1);
    await leave();
    await come();
    await asBefore();
    // No start of the server says how old a row is that people made.
    await lookForOldReceipts({ meta: w.h.meta, manager: w.h.manager, viewFor: (id: string) => factsViewFor(w.h.meta, id), warn: () => undefined }, w.h.connectionId);
    expect((await links()).map((row) => row[1])).toEqual([PARTS, PARTS, PARTS]);
    expect(await part()).toBe(1);
    expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, PARTS, PARTS]);
    expect((await notes())[0]!.slice(1)).toEqual([`${PARTS}~1`, '1', null, null, `${PARTS}:1:credit~1`]);
    // By a file that names no numbers: the two next.
    await bring(`account,qty,stage\n${String(account)},1,wanted\n${String(account)},1,wanted\n`);
    expect((await w.rows('select id from {fixit_parts} order by id')).map((row) => Number(row['id']))).toEqual([1, 2, 3]);
    expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, `${PARTS}~2`, `${PARTS}~3`]);
  }, 400_000);

  it.skipIf(!available)('what a round wrote is as old as its receipt: set aside at the next start, and what the present rows were given is left', async () => {
    await start();
    await part({ stage: 'asked' });
    const receipt = async () => Number((await w.rows('select max(id) as n from {ledger_kit_postings}'))[0]!['n']);
    const old = await receipt();
    await w.rows(dialect === 'mysql' ? "update {ledger_kit_postings} set `at` = '2026-01-05 10:00:00'" : `update {ledger_kit_postings} set "at" = '2026-01-05T10:00:00.000Z'`);
    await note(1, { receipt: old });
    await leave();
    await come();
    await part();
    await part({ stage: 'asked' });
    await asBefore();
    const own = await receipt();
    expect(own).toBeGreaterThan(old);
    await note(2, { receipt: own });
    await lookForOldReceipts({ meta: w.h.meta, manager: w.h.manager, viewFor: (id: string) => factsViewFor(w.h.meta, id), warn: () => undefined }, w.h.connectionId);
    expect((await notes()).map((row) => row[1])).toEqual([`${PARTS}~1`, PARTS]);
    expect((await notes()).map((row) => row[5])).toEqual([`${PARTS}:1:credit~1`, `${PARTS}:2:credit`]);
  }, 400_000);

  it.skipIf(!available)('the newest row deleted and another made; and a delete taken back, whose row keeps what names it', async () => {
    await start();
    const shelves = 'fixit:shelves';
    const shelf = () => w.made(w.make('boss', 'fixit_shelves', { name: 'Left' }));
    const ids = async () => (await w.rows('select id from {fixit_shelves} order by id')).map((row) => Number(row['id']));
    await shelf();
    const last = await shelf();
    await link(last, shelves);
    const at = `/api/v1/data/${w.h.connectionId}/${w.t('fixit_shelves')}/${String(last)}`;
    const gone = await ok(w.send('boss', 'DELETE', at));
    expect(await ids()).toEqual([1]);
    await ok(w.send('boss', 'POST', `/api/v1/data/undo/${String((gone.json() as Doc)['undoToken'])}`, {}));
    expect(await ids()).toEqual([1, last]);
    expect((await links())[0]![1]).toBe(shelves);

    await ok(w.send('boss', 'DELETE', at));
    const next = await shelf();
    expect(next === last).toBe(dialect === 'sqlite');
    expect((await links())[0]![1]).toBe(dialect === 'sqlite' ? `${shelves}~1` : shelves);
  }, 400_000);

  it.skipIf(!available)('a file that brings its own numbers, whole or a line at a time', async () => {
    await start();
    for (let n = 1; n <= 2; n += 1) await link(await part());
    await link(9);
    await wipe('fixit_parts');
    // A line refused by the database sends its chunk through one line at a time.
    await bring(`id,account,qty,stage\n1,${String(account)},1,wanted\n1,${String(account)},2,wanted\n9,${String(account)},1,wanted\n`);
    expect((await w.rows('select id from {fixit_parts} order by id')).map((row) => Number(row['id']))).toEqual([1, 9]);
    expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, PARTS, `${PARTS}~3`]);
  }, 400_000);

  it.skipIf(!available)('a row a file brings back under a key nobody counts is the same row: it keeps what names it', async () => {
    await start();
    const id = '0b6f3d0e-6c1f-4a55-9d9e-2f1f0c7b8a11';
    await link(id, 'fixit:boxes');
    await bring(`id,name\n${id},Screws\n`, 'fixit_boxes');
    expect(await w.rows('select id, name from {fixit_boxes}')).toEqual([{ id, name: 'Screws' }]);
    expect((await links())[0]![1]).toBe('fixit:boxes');
  }, 400_000);

  it.skipIf(!available)('the rows an app starts with', async () => {
    await start();
    await leave();
    await link(1, 'fixit:jobs');
    await link(2, 'fixit:jobs');
    await come(app(1));
    expect((await links()).map((row) => row[1])).toEqual(['fixit:jobs~1', 'fixit:jobs']);
  }, 400_000);

  it.skipIf(!available)('a save that fails leaves everything as it was', async () => {
    await start();
    await link(1);
    const refused = await w.make('boss', 'fixit_parts', { account: 999_999, qty: '1', stage: 'asked' });
    expect(refused.statusCode).toBeGreaterThanOrEqual(400);
    expect((await links())[0]![1]).toBe(PARTS);
  }, 400_000);
});
