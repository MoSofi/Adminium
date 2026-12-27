// SPDX-License-Identifier: MIT
/**
 * A NUMBER GIVEN AGAIN, and what an add-on's own rows say of it: which account
 * a part is booked to, what was written about it. Such a row is never deleted;
 * it is set aside, under the old table's name, once its row is gone and before
 * a new row could be taken for it. A row brought back keeps all that names it,
 * and so does one that brings its number: when in doubt, it stays.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LINKS_ASIDE_ACTION, lookForOldReceipts, saySetAside } from '../src/ledgers/old-receipts.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { fixit, kit } from './fixtures/answers.js';
import { ledgerKitFiles } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<object>()), APP_VERSION: (await import('@adminium/manifest')).ANSWERS_FLOOR }));
// The server's own look is left out: each test looks when it is ready for it.
vi.mock('../src/ledgers/old-receipts.js', async (original) => ({ ...(await original<object>()), createOldReceiptLooks: () => ({ turn: async () => undefined, again: () => undefined }) }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;

const PARTS = 'fixit:parts';

const app = (jobs = 0, dated = true): Doc => {
  const doc = fixit();
  // Its rows say when they were made.
  if (dated) (doc['requiredSchema'].tables as Doc[]).find((table) => table['ref'] === 'parts')!['columns'].push({ ref: 'made_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: 'create' } } });
  doc['requiredSchema'].tables.push({ ref: 'shelves', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40 }] });
  // Its key is made, not counted.
  doc['requiredSchema'].tables.push({ ref: 'boxes', columns: [{ ref: 'id', type: 'uuid', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40 }] });
  // Its key is what people type.
  doc['requiredSchema'].tables.push({ ref: 'codes', columns: [{ ref: 'id', type: 'text', maxLength: 40, role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40 }] });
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
    // Names its row in a column nothing marks, as an add-on's list of stars does.
    { ref: 'stars', columns: [shape, { ref: 'about_table', type: 'text', maxLength: 40 }, { ref: 'about_key', type: 'text', maxLength: 64 }, { ref: 'stars', type: 'int' }], unique: [['about_table', 'about_key']] },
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
  const receipts = async () => (await w.rows('select id, source_table, source_row from {ledger_kit_postings} order by id')).map((row) => [Number(row['id']), row['source_table'], row['source_row']]);
  const deps = () => ({ meta: w.h.meta, manager: w.h.manager, viewFor: (id: string) => factsViewFor(w.h.meta, id), warn: () => undefined });
  const look = () => lookForOldReceipts(deps(), w.h.connectionId);
  const auditOf = async (action: string) => (await w.h.meta.db.selectFrom('adminium_audit_log').select(['id', 'changes']).where('action', '=', action).orderBy('id').execute()).map((row) => ({ id: row.id, after: ((typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as Doc)['after'] as Doc }));
  /** What was said of rows set aside: which table, how many, whose. */
  const said = async () => {
    await saySetAside(deps(), w.h.connectionId);
    await saySetAside(deps(), w.h.connectionId);
    return (await auditOf(LINKS_ASIDE_ACTION)).map(({ after }) => [after['table'], after['setAside'], after['named']]);
  };
  /** The uninstall as an older version wrote it down: it says nothing of what named the dropped rows. */
  const asOlder = async () => {
    const entries = await auditOf('app.uninstalled');
    expect(entries.at(-1)!.after['setAside']).toBe(true);
    for (const { id, after } of entries) {
      delete after['setAside'];
      await w.h.meta.db.updateTable('adminium_audit_log').set({ changes: JSON.stringify({ after }) } as never).where('id', '=', id).execute();
    }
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
    await asOlder();
    await look();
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
    await asOlder();
    await look();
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

  it.skipIf(!available)('a file that brings its own numbers, whole or a line at a time: they are the rows that were there, and keep what names them', async () => {
    await start();
    for (let n = 1; n <= 2; n += 1) await link(await part());
    await link(9);
    await wipe('fixit_parts');
    // A line refused by the database sends its chunk through one line at a time.
    await bring(`id,account,qty,stage\n1,${String(account)},1,wanted\n1,${String(account)},2,wanted\n9,${String(account)},1,wanted\n`);
    expect((await w.rows('select id from {fixit_parts} order by id')).map((row) => Number(row['id']))).toEqual([1, 9]);
    await bring(`id,account,qty,stage\n2,${String(account)},1,wanted\n`);
    expect((await links()).map((row) => row[1])).toEqual([PARTS, PARTS, PARTS]);
    expect(await said()).toEqual([]);
  }, 400_000);

  it.skipIf(!available)('a file with a number on some of its lines: only a line the database counted begins without', async () => {
    await start();
    const next = dialect === 'postgres' ? 1 : 6;
    await link(5);
    await link(next);
    await bring(`id,account,qty,stage\n5,${String(account)},1,wanted\n,${String(account)},1,wanted\n`);
    expect((await w.rows('select id from {fixit_parts} order by id')).map((row) => Number(row['id']))).toEqual([5, next].sort());
    expect((await links()).map((row) => row[1])).toEqual([PARTS, `${PARTS}~2`]);
  }, 400_000);

  it.skipIf(!available)('a receipt is set aside for a row that brings its number too: it would say its phases are done', async () => {
    await start();
    await part({ stage: 'asked' });
    await link(1);
    await wipe('fixit_parts');
    await bring(`id,account,qty,stage\n1,${String(account)},1,wanted\n`);
    expect(await receipts()).toEqual([[1, `${PARTS}~1`, '1']]);
    expect((await links())[0]![1]).toBe(PARTS);
  }, 400_000);

  it.skipIf(!available)('a row brought back under a key that is made or typed, by a file or by hand, is the same row', async () => {
    await start();
    const id = '0b6f3d0e-6c1f-4a55-9d9e-2f1f0c7b8a11';
    await link(id, 'fixit:boxes');
    await link('MUG-01', 'fixit:codes');
    await link('MUG-02', 'fixit:codes');
    await bring(`id,name\n${id},Screws\n`, 'fixit_boxes');
    await bring('id,name\nMUG-01,Mug\n', 'fixit_codes');
    const typed = await w.make('boss', 'fixit_codes', { id: 'MUG-02', name: 'Mug' });
    expect(typed.statusCode, typed.body).toBe(201);
    expect(await w.rows('select id, name from {fixit_boxes}')).toEqual([{ id, name: 'Screws' }]);
    expect((await links()).map((row) => row[1])).toEqual(['fixit:boxes', 'fixit:codes', 'fixit:codes']);
  }, 400_000);

  it.skipIf(!available || dialect !== 'sqlite')('a delete taken back after its number was used and given up again: the row has its own links, and none of the other\'s', async () => {
    await start();
    const shelves = 'fixit:shelves';
    const shelf = (name: string) => w.made(w.make('boss', 'fixit_shelves', { name }));
    const gone = async (id: number) => ((await ok(w.remove('boss', 'fixit_shelves', id))).json() as Doc)['undoToken'] as string;
    const first = await shelf('Left');
    await link(first, shelves);
    await link(77, shelves);
    await w.rows(`update {ledger_kit_links} set source_table = '${shelves}~2', source_row = '${String(first)}' where id = 2`);
    await w.rows(`insert into {ledger_kit_notes} (for_table, for_record, {ref}) values ('${shelves}', '${String(first)}', '${shelves}:1:credit')`);
    const token = await gone(first);
    const wrong = await shelf('By mistake');
    expect(wrong).toBe(first);
    expect((await links())[0]![1]).toBe(`${shelves}~1`);
    await link(wrong, shelves);
    await gone(wrong);
    await ok(w.send('boss', 'POST', `/api/v1/data/undo/${token}`, {}));
    expect(await w.rows('select id, name from {fixit_shelves}')).toEqual([{ id: first, name: 'Left' }]);
    // Its own again; one set aside long before stays so; the other row's is the other row's.
    expect((await links()).map((row) => row[1])).toEqual([shelves, `${shelves}~2`, `${shelves}~3`]);
    expect((await notes())[0]!.slice(1)).toEqual([shelves, String(first), null, null, `${shelves}:1:credit`]);
  }, 400_000);

  it.skipIf(!available)('what new rows set aside is said once for each table, with the count, and a save that failed says nothing', async () => {
    await start();
    for (const n of [1, 2, 3]) await link(n);
    await note(1);
    await bring(`account,qty,stage\n${String(account)},1,wanted\n${String(account)},1,wanted\n${String(account)},1,wanted\n`);
    expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, `${PARTS}~2`, `${PARTS}~3`]);
    expect((await said()).sort()).toEqual([['ledger_kit_links', 3, [PARTS]], ['ledger_kit_notes', 1, [PARTS]]]);
    for (const n of [4, 5]) await link(n);
    // Refused by the add-on, once the row is in: more than the account has.
    const refused = await w.make('boss', 'fixit_parts', { account, qty: '5000', stage: 'asked' });
    expect(refused.statusCode, refused.body).toBe(409);
    expect((await links()).slice(3).map((row) => row[1])).toEqual([PARTS, PARTS]);
    expect(await said()).toHaveLength(2);
  }, 400_000);

  it.skipIf(!available)('an add-on taken away while the app goes and comes: its tables that stayed are looked through all the same', async () => {
    await start();
    await part({ stage: 'asked' });
    await link(1);
    await link(1, 'other:parts');
    await note(1);
    await w.rows(`insert into {ledger_kit_stars} (about_table, about_key, stars) values ('${PARTS}', '1', 4)`);
    await w.rows(`insert into {ledger_kit_stars} (about_table, about_key, stars) values ('', '', 4)`);
    const away = await w.h.inject({ method: 'DELETE', url: '/add-ons/ledger-kit', payload: {} });
    expect(away.statusCode, away.body).toBe(200);
    await leave();
    await w.h.stageApp(app());
    const installed = await w.h.install('fixit', '0.1.0', {});
    expect(installed.statusCode, installed.body).toBe(200);
    await w.restart();
    expect((await w.make('boss', 'fixit_shelves', { name: 'Left' })).statusCode).toBe(201);
    const stands = async () => {
      expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, 'other:parts']);
      expect((await notes())[0]!.slice(1)).toEqual([`${PARTS}~1`, '1', null, null, `${PARTS}:1:credit~1`]);
      expect((await w.rows('select about_table from {ledger_kit_stars} order by id')).map((row) => row['about_table'])).toEqual([`${PARTS}~1`, '']);
      expect((await receipts()).every((row) => row[1] === `${PARTS}~${String(row[0])}`)).toBe(true);
    };
    await stands();
    expect((await said()).map((row) => row.slice(0, 2)).sort()).toEqual([['ledger_kit_links', 1], ['ledger_kit_notes', 1], ['ledger_kit_stars', 1]]);
    await w.h.stageAddOn(linking(), { bundled: true, files: ledgerKitFiles(linking()) });
    const back = await w.h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'ledger-kit', version: '1.0.0', attachTo: ['fixit'] } });
    expect(back.statusCode, back.body).toBe(200);
    await w.restart();
    await stands();
  }, 400_000);

  it.skipIf(!available)('dropped by an older version while the add-on was away: its receipts are found at the start, and again once the add-on is back', async () => {
    await start();
    await part({ stage: 'asked' });
    await leave();
    // All of an earlier day, the hold given back by the uninstall too: MySQL keeps a time to the second, and one of the uninstall's own second is not told apart.
    await w.rows(dialect === 'mysql' ? "update {ledger_kit_postings} set `at` = '2026-01-05 10:00:00'" : `update {ledger_kit_postings} set "at" = '2026-01-05T10:00:00.000Z'`);
    const real = await vi.importActual<typeof import('../src/ledgers/old-receipts.js')>('../src/ledgers/old-receipts.js');
    const looks = real.createOldReceiptLooks(deps());
    const aside = async () => (await receipts()).filter((row) => String(row[1]).includes('~')).length;
    const all = await aside();
    expect(all).toBeGreaterThan(0);
    await w.rows(`update {ledger_kit_postings} set source_table = '${PARTS}'`);
    // Not installed again: nothing to do yet.
    await looks.turn();
    await come();
    // This version set all of it aside as the tables went: a name that is there again came back with a copy, and stays.
    expect(await look()).toMatchObject({ aside: 0 });
    await asOlder();
    await looks.turn();
    expect(await aside()).toBe(0);
    looks.again();
    // A database Adminium doesn't write to stays as it is, until it does.
    await w.h.manager.connections.update(w.h.connectionId, { readOnly: true });
    await looks.turn();
    expect(await aside()).toBe(0);
    await w.h.manager.connections.update(w.h.connectionId, { readOnly: false });
    await looks.turn();
    expect(await aside()).toBe(all);
    // Followed up once: names that are there again came back with a copy.
    await w.rows(`update {ledger_kit_postings} set source_table = '${PARTS}'`);
    looks.again();
    await looks.turn();
    expect(await aside()).toBe(0);
  }, 400_000);

  /** One part that was asked for, with what names it, all of an earlier day; and a copy of it, to put back. */
  const copied = async (doc: Doc) => {
    await start(doc);
    await part({ stage: 'asked' });
    const early = dialect === 'mysql' ? "'2026-01-05 10:00:00'" : "'2026-01-05T10:00:00.000Z'";
    await w.rows(`update {ledger_kit_postings} set {at} = ${early}`);
    if ((doc['requiredSchema'].tables as Doc[]).some((table) => (table['columns'] as Doc[]).some((column) => column['ref'] === 'made_at'))) await w.rows(`update {fixit_parts} set {made_at} = ${early}`);
    await link(1);
    await note(1, { receipt: 1 });
    await w.rows('create table {copy_parts} as select * from {fixit_parts}');
    const names = Object.keys((await w.rows('select * from {copy_parts}'))[0]!).map((name) => `{${name}}`).join(', ');
    // The uninstall gives the hold back by a receipt of its own, after the copy.
    const stand = async () => ({ links: (await links()).map((row) => row[1]), notes: (await notes()).map((row) => [row[1], row[5]]), receipts: (await receipts()).slice(0, 1).map((row) => row[1]) });
    return {
      before: await stand(),
      stand,
      put: async () => {
        await w.rows('delete from {fixit_parts}');
        await w.rows(`insert into {fixit_parts} (${names}) ${dialect === 'postgres' ? 'overriding system value ' : ''}select ${names} from {copy_parts}`);
        await w.rows(`update {ledger_kit_links} set source_table = '${PARTS}' where id = 1`);
        await w.rows(`update {ledger_kit_notes} set for_table = '${PARTS}', {ref} = '${PARTS}:1:credit' where id = 1`);
        await w.rows(`update {ledger_kit_postings} set source_table = '${PARTS}'`);
      },
    };
  };

  for (const dated of [true, false]) {
    const doc = () => app(0, dated);
    it.skipIf(!available)(`removed by an older version, installed again, and then the data put back from a copy: it stays, before the first start and after it (${dated ? 'the rows say when they were made' : 'nothing says when the rows were made'})`, async () => {
      const copy = await copied(doc());
      await leave();
      await asOlder();
      await come(doc());
      await copy.put();
      expect(await copy.stand()).toEqual(copy.before);
      // Rows older than the uninstall are the old ones. Where they do not say it, that is said, once.
      expect(await look()).toEqual({ aside: 0, unsure: dated ? [] : [PARTS] });
      expect(await copy.stand()).toEqual(copy.before);
      expect(await look()).toEqual({ aside: 0, unsure: [] });
      // Decided once: also with its rows gone for a moment, as in the middle of another copy.
      await w.rows('delete from {fixit_parts}');
      expect(await look()).toEqual({ aside: 0, unsure: [] });
      expect(await copy.stand()).toEqual(copy.before);
    }, 400_000);

    it.skipIf(!available)(`the same, and the server had started before the copy came (${dated ? 'the rows say when they were made' : 'nothing says when the rows were made'})`, async () => {
      const copy = await copied(doc());
      await leave();
      await w.rows(`update {ledger_kit_postings} set source_table = '${PARTS}'`);
      await asOlder();
      await come(doc());
      // No row yet, so none is an old one: what an older version left is set aside.
      expect((await look()).aside).toBeGreaterThan(0);
      expect((await copy.stand()).receipts).toEqual([`${PARTS}~1`]);
      await copy.put();
      expect(await look()).toEqual({ aside: 0, unsure: [] });
      expect(await copy.stand()).toEqual(copy.before);
      // Removed once more by an older version: that is another uninstall, and followed up again.
      await leave();
      await w.rows(`update {ledger_kit_postings} set source_table = '${PARTS}'`);
      await asOlder();
      await come(doc());
      expect((await look()).aside).toBeGreaterThan(0);
      expect((await copy.stand()).receipts).toEqual([`${PARTS}~1`]);
    }, 400_000);
  }

  it.skipIf(!available)('one table of the app is back from a copy: the others came with it, and a row with no moment is no new one', async () => {
    const copy = await copied(app());
    await leave();
    await asOlder();
    await come();
    await copy.put();
    // A shelf has no moment, and there is none: by itself it would count as made anew.
    await w.rows(`update {ledger_kit_postings} set source_table = 'fixit:shelves' where id = 1`);
    const stood = await copy.stand();
    expect(await look()).toEqual({ aside: 0, unsure: [] });
    expect(await copy.stand()).toEqual(stood);

    await leave();
    await asOlder();
    await come();
    await copy.put();
    await w.rows('update {fixit_parts} set {made_at} = null');
    expect(await look()).toEqual({ aside: 0, unsure: [PARTS] });
    expect(await copy.stand()).toEqual(copy.before);
  }, 400_000);

  for (const older of [false, true]) {
    it.skipIf(!available)(`removed by mistake${older ? ' by an older version' : ''}, the database put back from a copy, the server started, the app installed over its tables: all is as it was`, async () => {
      await start();
      await part({ stage: 'asked' });
      await part();
      await w.rows(dialect === 'mysql' ? "update {ledger_kit_postings} set `at` = '2026-01-05 10:00:00'" : `update {ledger_kit_postings} set "at" = '2026-01-05T10:00:00.000Z'`);
      await link(1);
      await link(2);
      await note(1, { receipt: 1 });
      // The copy: every table of the two, whole, under another name.
      const named = (doc: Doc, prefix: string): string[] => (doc['requiredSchema'].tables as Doc[]).map((table) => `${prefix}_${String(table['ref'])}`);
      const mine = named(app(), 'fixit');
      // Each after the tables it names.
      const parts = linking()['requiredSchema'].tables as Doc[];
      const theirs: string[] = [];
      const add = (ref: string): void => {
        if (theirs.includes(`ledger_kit_${ref}`)) return;
        for (const column of parts.find((table) => table['ref'] === ref)!['columns'] as Doc[]) if (column['references'] !== undefined && column['references'] !== ref) add(String(column['references']));
        theirs.push(`ledger_kit_${ref}`);
      };
      for (const table of parts) add(String(table['ref']));
      const shape = new Map<string, string>();
      for (const name of [...mine, ...theirs]) {
        if (dialect === 'sqlite') shape.set(name, String((await w.rows(`select sql from sqlite_master where type = 'table' and name = '${name}'`))[0]!['sql']));
        await w.rows(dialect === 'postgres' ? `create table {copy_${name}} (like {${name}} including all)` : dialect === 'mysql' ? `create table {copy_${name}} like {${name}}` : `create table {copy_${name}} as select * from {${name}}`);
        if (dialect !== 'sqlite') await w.rows(`insert into {copy_${name}} ${dialect === 'postgres' ? 'overriding system value ' : ''}select * from {${name}}`);
      }
      const before = { links: await links(), notes: await notes(), receipts: await receipts() };
      await leave();
      expect((await links()).map((row) => row[1])).toEqual([`${PARTS}~1`, `${PARTS}~2`]);
      if (older) await asOlder();

      for (const name of mine) {
        if (dialect === 'sqlite') {
          await w.rows(shape.get(name)!);
          await w.rows(`insert into {${name}} select * from {copy_${name}}`);
        } else await w.rows(`alter table {copy_${name}} rename to {${name}}`);
      }
      for (const name of [...theirs].reverse()) await w.rows(`delete from {${name}}`);
      for (const name of theirs) await w.rows(`insert into {${name}} ${dialect === 'postgres' ? 'overriding system value ' : ''}select * from {copy_${name}}`);
      const same = async () => expect({ links: await links(), notes: await notes(), receipts: await receipts() }).toEqual(before);
      await same();
      // The server starts: the app is not installed, so nothing is said of its rows yet.
      expect(await look()).toMatchObject({ aside: 0 });
      await same();

      await w.h.introspect();
      await w.h.stageApp(app());
      const installed = await w.h.install('fixit', '0.1.0', { choices: Object.fromEntries(app()['requiredSchema'].tables.map((table: Doc) => [table['ref'], { action: 'reuse' }])) });
      expect(installed.statusCode, installed.body).toBe(200);
      expect((await w.h.inject({ method: 'POST', url: '/add-ons/ledger-kit/attachments', payload: { app: 'fixit' } })).statusCode).toBeLessThan(300);
      await w.restart();
      await look();
      await same();
      // The part that was asked for is still held once, and its hold is given back.
      await ok(w.change('boss', 'fixit_parts', 1, { stage: 'dropped' }));
      expect((await w.rows('select state from {ledger_kit_holds} order by id')).map((row) => row['state'])).toEqual(['released']);
      expect((await receipts()).slice(0, before.receipts.length)).toEqual(before.receipts);
    }, 400_000);
  }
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
