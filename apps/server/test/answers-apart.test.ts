// SPDX-License-Identifier: MIT
/**
 * AN ANSWER GOES TO THE ROW THAT ASKED FOR IT, AND TO NO OTHER.
 *
 * What must never happen, and once did while this was built: an answer
 * reaching a new row under a deleted row's key, a shop installed again, a row
 * a person pointed it at, or a column whose details were erased. And what must
 * not be missed: a change taken back, a line changed under its record.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { fixit, kit } from './fixtures/answers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<object>()), APP_VERSION: (await import('@adminium/manifest')).ANSWERS_FLOOR }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;
const pk = { ref: 'id', type: 'int', role: 'pk' };

/** The kit, whose hold also says a word about itself, a time of day and a yes or no. */
const tellingKit = (): Doc => {
  const doc = kit({ table: 'holds', columns: ['state', 'amount', 'due', 'label', 'at_time', 'sure'] });
  doc['requiredSchema'].tables = doc['requiredSchema'].tables.map((table: Doc) =>
    table['ref'] !== 'holds'
      ? table
      : {
          ...table,
          columns: [
            ...table['columns'],
            { ref: 'label', type: 'text', maxLength: 60, nullable: true },
            { ref: 'at_time', type: 'time', nullable: true },
            { ref: 'sure', type: 'bool', nullable: true },
          ],
        },
  );
  return doc;
};

/** The workshop with customers, and a part that hears more. */
const app = (): Doc => {
  const doc = fixit();
  const tables = doc['requiredSchema'].tables as Doc[];
  const parts = tables.find((table) => table['ref'] === 'parts')!;
  parts['columns'].push(
    { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
    { ref: 'part_round', type: 'decimal', scale: 2, nullable: true },
    { ref: 'who', type: 'text', maxLength: 60, nullable: true },
    { ref: 'part_time', type: 'time', nullable: true },
    { ref: 'part_sure', type: 'bool', nullable: true },
  );
  Object.assign(parts['postings'][0].hears, { part_round: 'amount', who: 'label', part_time: 'at_time', part_sure: 'sure' });
  const jobs = tables.find((table) => table['ref'] === 'jobs')!;
  jobs['columns'].push({ ref: 'waiting', type: 'int', default: 0, rules: { rollup: { from: 'parts', via: 'job_id', sum: 'missing' } } });
  tables.push(
    { ref: 'customers', keyField: 'name', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } }] },
  );
  doc['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'parts', column: 'who', holds: 'name', via: 'customer_id' }] }];
  return doc;
};
describe.each(LEGS)('an answer goes where it was asked for, and nowhere else — %s', (dialect, available) => {
  let w: LedgerApp;
  let account: number;
  const one = async (table: string, id: number): Promise<Doc> => (await w.rows(`select * from {${table}} where id = ${String(id)}`))[0]!;
  const holdOf = async (id: number) => {
    const rows = await w.rows(`select h.id from {ledger_kit_holds} h join {ledger_kit_postings} p on p.id = h.receipt_id where p.source_row = '${String(id)}' and p.posting = 'part' order by h.id desc`);
    return Number(rows[0]!['id']);
  };
  const ok = async (reply: ReturnType<LedgerApp['send']>) => {
    const res = await reply;
    expect(res.statusCode, res.body).toBeLessThan(300);
    return res;
  };
  const asked = async (values: Doc = {}) => {
    const id = await w.made(w.make('boss', 'fixit_parts', { account, qty: '2', stage: 'asked', ...values }));
    await w.jobs();
    return id;
  };
  const look = async () => {
    await w.served.composed.jobs.enqueue({ kind: 'answers.check', payload: { connectionId: w.h.connectionId } });
    await w.jobs();
  };
  /** How often an answer was written onto a part: each save has its audit row. */
  const answersLogged = async (id: number) =>
    (await w.h.meta.db.selectFrom('adminium_audit_log').select(['entity', 'actorLabel']).where('action', '=', 'record.update').execute()).filter((row) => row.actorLabel === 'Answered by Ledger kit' && new RegExp(`parts.*[^0-9]${String(id)}[^0-9]`).test(typeof row.entity === 'string' ? row.entity : JSON.stringify(row.entity))).length;

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerApp(dialect, app(), { kit: tellingKit(), attach: true, people: { dana: ['fixit-desk'] } });
    account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Motor', opening: '100000', max_holds: 1000 }));
  }, 240_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('a name erased from the app’s row is not written back from the add-on’s', async () => {
    const marta = await w.made(w.make('boss', 'fixit_customers', { name: 'Marta Kovac', email: 'marta@cobalt.example' }));
    const id = await asked({ customer_id: marta });
    await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { label: 'Marta Kovac' }));
    await w.jobs();
    expect((await one('fixit_parts', id))['who']).toBe('Marta Kovac');
    const erased = await w.send('boss', 'POST', '/api/v1/privacy/erase', { address: 'marta@cobalt.example', confirm: 'marta@cobalt.example' });
    expect(erased.statusCode, erased.body).toBe(200);
    expect((await one('fixit_parts', id))['who']).not.toBe('Marta Kovac');
    await look();
    expect((await one('fixit_parts', id))['who']).not.toBe('Marta Kovac');
  }, 120_000);

  it.skipIf(!available)('details erased before the add-on answered are not filled in by its answer', async () => {
    const ivo = await w.made(w.make('boss', 'fixit_customers', { name: 'Ivo Lind', email: 'ivo@cobalt.example' }));
    const id = await asked({ customer_id: ivo });
    expect((await w.send('boss', 'POST', '/api/v1/privacy/erase', { address: 'ivo@cobalt.example', confirm: 'ivo@cobalt.example' })).statusCode).toBe(200);
    await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { label: 'Ivo Lind' }));
    await w.jobs();
    await look();
    expect((await one('fixit_parts', id))['who']).not.toBe('Ivo Lind');
  }, 120_000);

  it.skipIf(!available)('a change on the add-on’s page taken back is heard too', async () => {
    const id = await asked();
    const changed = await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { amount: '5' }));
    await w.jobs();
    expect(Number((await one('fixit_parts', id))['part_got'])).toBe(5);
    await ok(w.send('boss', 'POST', `/api/v1/data/undo/${String((changed.json() as Doc)['undoToken'])}`));
    await w.jobs();
    expect(Number((await one('ledger_kit_holds', await holdOf(id)))['amount'])).toBe(2);
    expect(Number((await one('fixit_parts', id))['part_got'])).toBe(2);
  }, 120_000);

  it.skipIf(!available)('a hold changed as a line of its account’s form is heard too', async () => {
    const own = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Belt', opening: '100', max_holds: 10 }));
    const id = await asked({ account: own });
    const hold = await holdOf(id);
    const res = await w.send('boss', 'PATCH', `/api/v1/data/${w.h.connectionId}/${w.t('ledger_kit_accounts')}/${String(own)}`, { values: {}, children: { holds: [{ key: { id: hold }, values: { amount: '7' } }] } });
    expect(res.statusCode, res.body).toBeLessThan(300);
    await w.jobs();
    expect(Number((await one('ledger_kit_holds', hold))['amount'])).toBe(7);
    expect(Number((await one('fixit_parts', id))['part_got'])).toBe(7);
  }, 120_000);

  it.skipIf(!available)('a new row under a deleted row’s key hears nothing of the old one', async () => {
    const old = await asked({ name: 'Old customer' });
    const hold = await holdOf(old);
    await ok(w.change('boss', 'fixit_parts', old, { stage: 'dropped' }));
    await w.jobs();
    await ok(w.remove('boss', 'fixit_parts', old));
    let fresh = await w.made(w.make('boss', 'fixit_parts', { account, qty: '1', name: 'New customer' }));
    // SQLite hands the key out again by itself; the other two do after a restore or a reinstall (R1).
    if (dialect === 'sqlite') expect(fresh).toBe(old);
    else await w.rows(`update {fixit_parts} set id = ${String(old)} where id = ${String(fresh)}`);
    fresh = old;
    await w.jobs();
    const [news] = await w.rows('select max(id) as id from {fixit_news}');
    await ok(w.change('boss', 'ledger_kit_holds', hold, { label: 'Old Customer' }));
    await w.jobs();
    // The app's own rule "a part's answer changed" ran for the new customer's part too: the step that would mail them.
    const ran = (await w.rows(`select text from {fixit_news} where id > ${String(news?.['id'] ?? 0)}`)).map((row) => row['text']);
    expect({ state: (await one('fixit_parts', fresh))['part_state'], who: (await one('fixit_parts', fresh))['who'], ran }).toEqual({ state: null, who: null, ran: [] });
  }, 120_000);

  it.skipIf(!available)('the newest round’s row removed by a person: an older round’s does not answer in its place', async () => {
    const id = await asked();
    await ok(w.change('boss', 'fixit_parts', id, { stage: 'dropped' }));
    await ok(w.change('boss', 'fixit_parts', id, { stage: 'asked' }));
    await w.jobs();
    expect((await one('fixit_parts', id))['part_state']).toBe('held');
    await ok(w.remove('boss', 'ledger_kit_holds', await holdOf(id)));
    await w.jobs();
    expect((await one('fixit_parts', id))['part_state']).toBe('held');
  }, 120_000);

  it.skipIf(!available)('a hold is not pointed at another row’s receipt by hand', async () => {
    // Mine is the later hold, so it would be the one that counts under their receipt.
    const theirs = await asked();
    const mine = await asked();
    const receipt = (await one('ledger_kit_holds', await holdOf(theirs)))['receipt_id'];
    const hold = await holdOf(mine);
    const moved = await w.change('boss', 'ledger_kit_holds', hold, { receipt_id: receipt, amount: '99' });
    await w.jobs();
    expect({ status: moved.statusCode, pointed: (await one('ledger_kit_holds', hold))['receipt_id'] === receipt, theirs: Number((await one('fixit_parts', theirs))['part_got']) }).toEqual({ status: expect.any(Number), pointed: false, theirs: 2 });
    // Nor a new one, nor by a bulk change.
    await w.make('boss', 'ledger_kit_holds', { account_id: account, amount: '98', state: 'held', receipt_id: receipt });
    await w.send('boss', 'POST', `/api/v1/data/${w.h.connectionId}/${w.t('ledger_kit_holds')}/bulk`, { action: 'update', ids: [String(hold)], values: { receipt_id: receipt, amount: '97' } });
    await w.jobs();
    expect({ under: (await w.rows(`select id from {ledger_kit_holds} where receipt_id = ${String(receipt)}`)).length, theirs: Number((await one('fixit_parts', theirs))['part_got']) }).toEqual({ under: 1, theirs: 2 });
  }, 120_000);

  it.skipIf(!available).each([['1.005'], ['2.675'], ['1.234'], ['0.125']])('%s, told into a column of two places, is written once and then agrees', async (amount) => {
    const id = await asked();
    const before = await answersLogged(id);
    await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { amount }));
    await w.jobs();
    const once = (await answersLogged(id)) - before;
    await look();
    expect({ stored: String((await one('fixit_parts', id))['part_round']), writes: once, afterALook: (await answersLogged(id)) - before }).toEqual({ stored: expect.any(String), writes: 1, afterALook: 1 });
  }, 120_000);

  it.skipIf(!available)('a time of day and a yes or no are written once and then agree', async () => {
    const id = await asked();
    const before = await answersLogged(id);
    await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { at_time: '10:30', sure: true }));
    await w.jobs();
    await look();
    expect((await answersLogged(id)) - before).toBe(1);
  }, 120_000);

  it.skipIf(!available)('a closed job whose total moves with the answer lets it through', async () => {
    const job = await w.made(w.make('boss', 'fixit_jobs', { state: 'open' }));
    const id = await asked({ job_id: job });
    expect(Number((await one('fixit_jobs', job))['waiting'])).toBe(1);
    await ok(w.change('boss', 'fixit_jobs', job, { state: 'closed' }));
    await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { state: 'taken' }));
    await w.jobs();
    expect([(await one('fixit_parts', id))['part_state'], Number((await one('fixit_jobs', job))['waiting'])]).toEqual(['taken', 0]);
  }, 120_000);

  it.skipIf(!available)('no other door writes what is heard: a bulk change, a line under its order', async () => {
    const id = await w.made(w.make('boss', 'fixit_parts', { account, qty: '1' }));
    const at = `/api/v1/data/${w.h.connectionId}/${w.t('fixit_parts')}`;
    const bulk = await w.send('dana', 'POST', `${at}/bulk`, { action: 'update', ids: [String(id)], values: { part_state: 'taken', name: 'bulk' } });
    expect(bulk.statusCode, bulk.body).toBeLessThan(500);
    expect((await one('fixit_parts', id))['part_state']).toBeNull();
    const made = await w.send('boss', 'POST', `/api/v1/data/${w.h.connectionId}/${w.t('fixit_orders')}`, { values: { state: 'new' }, children: { lines: [{ values: { account, qty: '1', got_state: 'typed' } }] } });
    expect(made.statusCode, made.body).toBe(201);
    const [line] = await w.rows(`select id, got_state from {fixit_lines} where order_id = ${String((made.json() as Doc)['data'].id)}`);
    expect(line!['got_state']).toBeNull();
    await ok(w.send('boss', 'PATCH', `/api/v1/data/${w.h.connectionId}/${w.t('fixit_orders')}/${String((made.json() as Doc)['data'].id)}`, { values: {}, children: { lines: [{ key: { id: Number(line!['id']) }, values: { got_state: 'typed', qty: '2' } }] } }));
    expect((await w.rows(`select got_state from {fixit_lines} where id = ${String(line!['id'])}`))[0]!['got_state']).toBeNull();
  }, 120_000);

  // Last: it takes the app away.
  it.skipIf(!available)('the app removed with its tables and installed again: its first rows hear nothing of the old ones', async () => {
    const gone = await w.send('boss', 'DELETE', '/api/v1/apps/fixit', { dropTables: true, confirmKey: 'fixit' });
    expect(gone.statusCode, gone.body).toBe(200);
    await w.h.stageApp(app());
    const again = await w.h.install('fixit', '0.1.0', {});
    expect(again.statusCode, again.body).toBe(200);
    const attached = await w.h.inject({ method: 'POST', url: '/add-ons/ledger-kit/attachments', payload: { app: 'fixit' } });
    expect(attached.statusCode, attached.body).toBeLessThan(300);
    await w.restart();
    const fresh: number[] = [];
    for (let n = 0; n < 3; n += 1) fresh.push(await w.made(w.make('boss', 'fixit_parts', { account, qty: '1', name: 'new shop' })));
    await look();
    expect((await w.rows(`select id, part_state, part_got, who from {fixit_parts} order by id`)).map((row) => [row['part_state'], row['part_got'], row['who']])).toEqual(fresh.map(() => [null, null, null]));
  }, 240_000);
});
