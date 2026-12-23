// SPDX-License-Identifier: MIT
/**
 * A KEY GIVEN AGAIN: an old row's receipts never stand in for a new row's.
 *
 * An app removed with its tables and installed once more, a row deleted past
 * every door and its number handed out again: the new row hands over what it
 * should. No receipt is ever deleted, and one is set aside only when its row
 * is known to be gone.
 */
import { auditRepo } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lookForOldReceipts, OLD_RECEIPTS_ACTION } from '../src/ledgers/old-receipts.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { fixit, kit } from './fixtures/answers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<object>()), APP_VERSION: (await import('@adminium/manifest')).ANSWERS_FLOOR }));

/** `on`: an uninstall as it was before what the rows held was given back. */
const older = vi.hoisted(() => ({ on: false }));
vi.mock('../src/ledgers/give-back.js', async (original) => {
  const real = await original<typeof import('../src/ledgers/give-back.js')>();
  return { ...real, giveBackHeld: (...input: Parameters<typeof real.giveBackHeld>) => (older.on ? Promise.resolve({ given: 0, left: 0 }) : real.giveBackHeld(...input)) };
});
// The server's own look is left out: each test looks when it is ready for it.
vi.mock('../src/ledgers/old-receipts.js', async (original) => ({ ...(await original<object>()), createOldReceiptLooks: () => ({ turn: async () => undefined, again: () => undefined }) }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;

/** The workshop with nothing that hears: what is tested is older than that. */
const app = (): Doc => {
  const doc = fixit();
  // Its rows say when they were made.
  (doc['requiredSchema'].tables as Doc[]).find((table) => table['ref'] === 'parts')!['columns'].push({ ref: 'made_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: 'create' } } });
  for (const table of doc['requiredSchema'].tables as Doc[]) {
    for (const posting of (table['postings'] ?? []) as Doc[]) {
      delete posting['hears'];
      delete posting['receipt'];
    }
  }
  return doc;
};

describe.each(LEGS)('a key given again — %s', (dialect, available) => {
  let w: LedgerApp;
  let account: number;
  afterEach(async () => {
    older.on = false;
    await w?.close();
  });
  const start = async () => {
    w = await ledgerApp(dialect, app(), { kit: kit(null), attach: true });
    account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Motor', opening: '1000', max_holds: 100 }));
  };
  const count = async (statement: string): Promise<number> => Number((await w.rows(statement))[0]!['n']);
  const holds = () => count('select count(*) as n from {ledger_kit_holds}');
  const receipts = async () => (await w.rows('select id, source_table, source_row, line_table from {ledger_kit_postings} order by id')).map((row) => [Number(row['id']), row['source_table'], row['source_row'], row['line_table']]);
  const part = (values: Doc = {}) => w.made(w.make('boss', 'fixit_parts', { account, qty: '1', stage: 'asked', ...values }));
  const ok = async (reply: ReturnType<LedgerApp['send']>) => {
    const res = await reply;
    expect(res.statusCode, res.body).toBeLessThan(300);
    return res;
  };
  const again = async (dropTables: boolean) => {
    await ok(w.send('boss', 'DELETE', '/api/v1/apps/fixit', dropTables ? { dropTables: true, confirmKey: 'fixit' } : { confirmKey: 'fixit' }));
    // An older version did not write down that what named the dropped rows went with them.
    if (older.on && dropTables) {
      const entry = await w.h.meta.db.selectFrom('adminium_audit_log').select(['id', 'changes']).where('action', '=', 'app.uninstalled').orderBy('createdAt', 'desc').orderBy('id', 'desc').executeTakeFirstOrThrow();
      const changes = (typeof entry.changes === 'string' ? JSON.parse(entry.changes) : entry.changes) as Doc;
      expect(changes['after'].setAside).toBe(true);
      delete changes['after'].setAside;
      await w.h.meta.db.updateTable('adminium_audit_log').set({ changes: JSON.stringify(changes) } as never).where('id', '=', entry.id).execute();
    }
    await w.h.stageApp(app());
    const installed = await w.h.install('fixit', '0.1.0', {});
    expect(installed.statusCode, installed.body).toBe(200);
    expect((await w.h.inject({ method: 'POST', url: '/add-ons/ledger-kit/attachments', payload: { app: 'fixit' } })).statusCode).toBeLessThan(300);
    await w.restart();
  };
  /** The receipts, as of an earlier day: MySQL keeps a time to the second, and one of the uninstall's own second is not told apart. */
  const earlier = () => w.rows(dialect === 'mysql' ? "update {ledger_kit_postings} set `at` = '2026-01-05 10:00:00'" : `update {ledger_kit_postings} set "at" = '2026-01-05T10:00:00.000Z'`);
  const warned: unknown[] = [];
  const deps = () => ({ meta: w.h.meta, manager: w.h.manager, viewFor: (id: string) => factsViewFor(w.h.meta, id), warn: (fields: unknown) => void warned.push(fields) });
  const look = () => lookForOldReceipts(deps(), w.h.connectionId);

  it.skipIf(!available)('installed again after its tables were dropped, its first rows are handed over, and every old receipt is kept', async () => {
    await start();
    for (let n = 0; n < 3; n += 1) await part();
    const order = await w.made(w.make('boss', 'fixit_orders', { state: 'new' }));
    await w.made(w.make('boss', 'fixit_lines', { order_id: order, account, qty: '1' }));
    await ok(w.change('boss', 'fixit_orders', order, { state: 'ready' }));
    const before = await receipts();
    expect(before).toHaveLength(4);

    await again(true);
    // Each hold given back first, by a receipt of its own.
    expect(await receipts()).toHaveLength(8);
    expect((await receipts()).slice(0, 4)).toEqual(before.map(([id, table, row, line]) => [id, `${String(table)}~${String(id)}`, row, line === '' ? '' : `${String(line)}~${String(id)}`]));
    const had = await holds();
    for (let n = 1; n <= 5; n += 1) {
      expect(await part()).toBe(n);
      expect((await holds()) - had).toBe(n);
    }
    // A second life ends as the first did: no two old receipts meet.
    await again(true);
    expect(await receipts()).toHaveLength(18);
    expect((await receipts()).every((row) => String(row[1]).includes('~'))).toBe(true);
    await part();
    expect((await holds()) - had).toBe(6);
  }, 400_000);

  it.skipIf(!available)('a shop that was installed again before this was known: healed once, and nothing of its present rows is touched', async () => {
    older.on = true;
    await start();
    for (let n = 0; n < 3; n += 1) await part();
    await earlier();
    await again(true);
    // As an older version left them.
    await w.rows(`update {ledger_kit_postings} set source_table = 'fixit:parts'`);
    const ids = [1, 2, 3, 4];
    for (const id of ids) expect(await part({ stage: 'wanted' })).toBe(id);
    // (Making them set the old ones aside.)
    await w.rows(`update {ledger_kit_postings} set source_table = 'fixit:parts'`);
    await ok(w.change('boss', 'fixit_parts', 4, { stage: 'asked' }));
    const own = (await receipts()).at(-1);

    expect(await look()).toEqual({ aside: 3, unsure: [] });
    expect((await receipts()).map((row) => row[1])).toEqual(['fixit:parts~1', 'fixit:parts~2', 'fixit:parts~3', 'fixit:parts']);
    expect((await receipts()).at(-1)).toEqual(own);
    expect(await look()).toEqual({ aside: 0, unsure: [] });
    const had = await holds();
    for (const id of [1, 2, 3]) await ok(w.change('boss', 'fixit_parts', id, { stage: 'asked' }));
    expect((await holds()) - had).toBe(3);
    expect(await w.h.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', OLD_RECEIPTS_ACTION).execute()).toHaveLength(1);
  }, 400_000);

  it.skipIf(!available)('where the log no longer says what became of the tables, nothing is guessed, and it is said once', async () => {
    older.on = true;
    await start();
    await part();
    await earlier();
    await again(true);
    await w.rows(`update {ledger_kit_postings} set source_table = 'fixit:parts'`);
    await w.h.meta.db.deleteFrom('adminium_audit_log').where('action', '=', 'app.uninstalled').execute();
    warned.length = 0;
    // Said before of a table whose name only begins the same: that is another table.
    await auditRepo(w.h.meta).append({ actorKind: 'system', actorLabel: 'System', category: 'data', action: OLD_RECEIPTS_ACTION, connectionId: w.h.connectionId, changes: { after: { setAside: 0, tables: [], unsure: ['fixit:parts_old'] } } });
    expect(await look()).toEqual({ aside: 0, unsure: ['fixit:parts'] });
    expect((await receipts()).map((row) => row[1])).toEqual(['fixit:parts']);
    expect(await look()).toEqual({ aside: 0, unsure: [] });
    expect(warned).toHaveLength(1);
  }, 400_000);

  it.skipIf(!available)('a database put back from a copy after the tables were dropped: its rows are the old ones, and so are their receipts', async () => {
    older.on = true;
    await start();
    await part();
    await earlier();
    await again(true);
    await w.rows(`update {ledger_kit_postings} set source_table = 'fixit:parts'`);
    // What the install says when it finds the tables there.
    const entry = await w.h.meta.db.selectFrom('adminium_audit_log').select(['id', 'changes']).where('action', '=', 'app.installed').orderBy('createdAt', 'desc').orderBy('id', 'desc').executeTakeFirstOrThrow();
    const changes = (typeof entry.changes === 'string' ? JSON.parse(entry.changes) : entry.changes) as Doc;
    expect(changes['after'].created).toContain('fixit_parts');
    changes['after'].reused = changes['after'].created;
    changes['after'].created = [];
    await w.h.meta.db.updateTable('adminium_audit_log').set({ changes: JSON.stringify(changes) } as never).where('id', '=', entry.id).execute();
    expect(await look()).toEqual({ aside: 0, unsure: [] });
    expect((await receipts()).map((row) => row[1])).toEqual(['fixit:parts']);
  }, 400_000);

  it.skipIf(!available)('an app removed that left its tables keeps its receipts: the rows are the same ones', async () => {
    await start();
    const id = await part();
    const before = await receipts();
    await again(false);
    expect(await look()).toEqual({ aside: 0, unsure: [] });
    expect(await receipts()).toEqual(before);
    const had = await holds();
    await ok(w.change('boss', 'fixit_parts', id, { stage: 'dropped' }));
    expect(await holds()).toBe(had);
    expect((await w.rows('select state from {ledger_kit_holds}')).map((row) => row['state'])).toEqual(['released']);
  }, 400_000);

  it.skipIf(!available)('a row gone past every door and its number given again: the new one is handed over, by a form, with its lines, and by an import', async () => {
    await start();
    /** Rows of a table deleted by hand, and its numbers begun again: SQLite does the second by itself. */
    const wipe = async (table: string) => {
      await w.rows(`delete from {${table}}`);
      if (dialect === 'postgres') await w.rows(`alter table {${table}} alter column id restart with 1`);
      if (dialect === 'mysql') await w.rows(`alter table {${table}} auto_increment = 1`);
    };
    const first = await part();
    await wipe('fixit_parts');
    let had = await holds();
    expect(await part()).toBe(first);
    expect((await holds()) - had).toBe(1);

    // A file brought in hands nothing over itself; its row does when it moves, as a new row.
    await wipe('fixit_parts');
    had = await holds();
    const sent = await ok(w.send('boss', 'POST', '/api/v1/imports/upload?filename=parts.csv', `account,qty,stage\n${String(account)},1,wanted\n${String(account)},1,wanted\n`, { 'content-type': 'text/csv' }));
    const columns = ['account', 'qty', 'stage'].map((name) => ({ from: name, to: name }));
    const ready = await ok(w.send('boss', 'POST', '/api/v1/imports', { fileId: (sent.json() as Doc)['data'].fileId, connectionId: w.h.connectionId, table: w.t('fixit_parts'), mapping: { columns } }));
    await ok(w.send('boss', 'POST', `/api/v1/imports/${String((ready.json() as Doc)['data'].import.id)}/run`, {}));
    await w.jobs();
    expect((await w.rows('select id from {fixit_parts} order by id')).map((row) => Number(row['id']))).toEqual([first, first + 1]);
    if (dialect === 'sqlite') {
      await ok(w.change('boss', 'fixit_parts', first, { stage: 'asked' }));
      expect((await holds()) - had).toBe(1);
    }

    // Lines under their order.
    const at = `/api/v1/data/${w.h.connectionId}/${w.t('fixit_orders')}`;
    const ordered = async (): Promise<number> => {
      const order = Number(((await ok(w.send('boss', 'POST', at, { values: { state: 'new' }, children: { lines: [{ values: { account, qty: '1' } }] } }))).json() as Doc)['data'].id);
      await ok(w.change('boss', 'fixit_orders', order, { state: 'ready' }));
      return order;
    };
    had = await holds();
    const order = await ordered();
    expect((await holds()) - had).toBe(1);
    await wipe('fixit_lines');
    await wipe('fixit_orders');
    expect(await ordered()).toBe(order);
    expect((await holds()) - had).toBe(2);
  }, 400_000);

  it.skipIf(!available)('a row deleted while the add-on was not connected, and its number given again', async () => {
    await start();
    const id = await part();
    // Not connected: nobody is asked whether the row may go while its hold is open.
    const link = await w.h.meta.db.selectFrom('adminium_manifest_attachments').selectAll().execute();
    await w.h.meta.db.deleteFrom('adminium_manifest_attachments').execute();
    await w.restart();
    await ok(w.remove('boss', 'fixit_parts', id));
    await w.h.meta.db.insertInto('adminium_manifest_attachments').values(link).execute();
    await w.restart();
    const had = await holds();
    const next = await part();
    expect(next === id).toBe(dialect === 'sqlite');
    expect((await holds()) - had).toBe(1);
    expect((await receipts())[0]![1]).toBe(dialect === 'sqlite' ? 'fixit:parts~1' : 'fixit:parts');
  }, 400_000);

  it.skipIf(!available)('an uninstall gives back what the rows only held, kept until a time or not, and leaves what was taken', async () => {
    await start();
    const timed = await part({ hold_until: new Date(Date.now() + 3_600_000).toISOString() });
    await part();
    const taken = await part();
    await ok(w.change('boss', 'fixit_parts', taken, { stage: 'used' }));
    const order = await w.made(w.make('boss', 'fixit_orders', { state: 'new' }));
    for (let n = 0; n < 2; n += 1) await w.made(w.make('boss', 'fixit_lines', { order_id: order, account, qty: '1' }));
    await ok(w.change('boss', 'fixit_orders', order, { state: 'ready' }));
    const states = async () => (await w.rows('select state from {ledger_kit_holds} order by id')).map((row) => row['state']);
    const before = await states();
    expect(timed).toBe(1);
    expect(before.filter((state) => state === 'held')).toHaveLength(4);

    await again(true);
    const after = await states();
    expect(after.slice(0, before.length)).toEqual(before.map((state) => (state === 'held' ? 'released' : state)));
    expect(await count('select count(*) as n from {ledger_kit_postings} where held_until is not null')).toBe(0);
    expect((await receipts()).every((row) => String(row[1]).includes('~'))).toBe(true);
  }, 400_000);

  it.skipIf(!available)('a file that brings its own numbers: a new row under an old one is handed over when it moves', async () => {
    await start();
    const id = await part();
    await w.rows('delete from {fixit_parts}');
    const had = await holds();
    const sent = await ok(w.send('boss', 'POST', '/api/v1/imports/upload?filename=parts.csv', `id,account,qty,stage\n${String(id)},${String(account)},1,wanted\n`, { 'content-type': 'text/csv' }));
    const columns = ['id', 'account', 'qty', 'stage'].map((name) => ({ from: name, to: name }));
    const ready = await ok(w.send('boss', 'POST', '/api/v1/imports', { fileId: (sent.json() as Doc)['data'].fileId, connectionId: w.h.connectionId, table: w.t('fixit_parts'), mapping: { columns } }));
    await ok(w.send('boss', 'POST', `/api/v1/imports/${String((ready.json() as Doc)['data'].import.id)}/run`, {}));
    await w.jobs();
    expect((await w.rows('select id from {fixit_parts}')).map((row) => Number(row['id']))).toEqual([id]);
    await ok(w.change('boss', 'fixit_parts', id, { stage: 'asked' }));
    expect((await holds()) - had).toBe(1);
  }, 400_000);
});
