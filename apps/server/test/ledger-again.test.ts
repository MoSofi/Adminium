// SPDX-License-Identifier: MIT
/**
 * "WORK IT OUT AGAIN" — a row whose posting produced nothing, asked for once
 * more by a person who puts such rows right by hand.
 *
 * The add-on names the right that takes (`again` of its action), and names
 * none by itself: every other action is worked out again for nobody. What it
 * wrote before is left alone however often it is asked, a row given back stays
 * given back, and a row that never stood where its rule takes is not taken this
 * way.
 */
import { permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The word is read from the release that runs it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import type { RecordWriteService } from '../src/crud/write-service.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const INTO = { addOn: 'ledger-kit', ledger: 'units', action: 'count' };
const MAP = { account: 'account_id', quantity: 'qty' };
const TALLY = { id: 'tally', into: INTO, map: MAP, post: { on: { column: 'status', in: ['counted'] } }, reverse: { on: { column: 'status', in: ['undone'] } } };
/** Counted as the row is made: the shape of a sale at a till. */
const MADE = { id: 'made', into: INTO, map: MAP, post: { on: { create: true } }, reverse: { on: { column: 'status', in: ['cancelled'] } } };
/** The same rows, into an action that says nothing of being worked out again. */
const USED = { id: 'used', into: { ...INTO, action: 'use' }, map: MAP, post: { on: { column: 'status', in: ['used'] } } };
const RECOUNTED = { id: 'recounted', into: { ...INTO, action: 'recount' }, map: MAP, post: { on: { column: 'status', in: ['recounted'] } } };

/** The kit, whose `count` is worked out again for whoever may change a request, and let through while it cannot be asked. */
function manifest() {
  const kit = ledgerKitManifest() as Doc & { addOn: { ledgers: [{ actions: Record<string, Doc> }] } };
  Object.assign(kit.addOn.ledgers[0].actions['count']!, { again: { table: 'requests', may: 'update' }, unavailable: { allow: { read: 'accounts', column: 'allow_below' } } });
  // The same counting, for whoever may add a request.
  kit.addOn.ledgers[0].actions['recount'] = { ...structuredClone(kit.addOn.ledgers[0].actions['count']!), again: { table: 'requests', may: 'create' } };
  Object.assign(kit['compatibility'] as Doc, { minAdminiumVersion: '0.4.17' });
  return kit;
}

describe.each(LEGS)('a row worked out again — %s', (dialect, available) => {
  let w: LedgerWorld;
  let served: Served;
  let deaf: RecordWriteService;
  const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
  const cookies = new Map<string, string>();
  const id = (name: string) => w.target(name).table.id;
  const again = (body: Doc, as = 'lead', ledger = 'units') =>
    served.composed.app.inject({ method: 'POST', url: `/api/v1/ledgers/ledger-kit/${ledger}/again`, headers: as === '' ? {} : { cookie: cookies.get(as)! }, payload: { connectionId: w.h.connectionId, table: id('tallies'), posting: 'tally', ...body } });
  const answer = async (row: unknown, as = 'lead', more: Doc = {}) => {
    const res = await again({ row: String(row), ...more }, as);
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as Doc;
  };
  const entries = () => w.count('ledger_kit_entries');
  /** A row counted while the add-on's code answers with no row at all. */
  const lost = async (account = 1, status = 'counted') => {
    await w.misbehave('nothing');
    const row = (await w.create('tallies', { account_id: account, qty: '2', status }))['id'];
    await w.misbehave(null);
    return row;
  };

  const FULL = { read: true, create: false, update: false, delete: false, export: false, import: false };
  async function person(name: string, grants: Record<string, Doc>): Promise<void> {
    const user = await usersRepo(w.h.meta).create({ email: `${name}@again.dev`, name, passwordHash: await adminPasswordHash() });
    const role = await rolesRepo(w.h.meta).create({ slug: `${name}-role`, name } as never);
    for (const [table, actions] of Object.entries(grants)) await permissionsRepo(w.h.meta).grant(role.id, 'table', `${w.h.connectionId}/${table}`, { ...FULL, ...actions } as never);
    await rolesRepo(w.h.meta).assignToUser(user.id, role.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: `${name}@again.dev`, password: ADMIN_PASSWORD } });
    cookies.set(name, sessionCookie(login.headers['set-cookie']));
  }

  beforeAll(async () => {
    if (!available) return;
    const columns = 'account_id INT NULL, qty DECIMAL(12,3) NULL, status VARCHAR(20) NULL';
    w = await ledgerWorld(
      dialect,
      {
        tallies: { columns, postings: [TALLY, USED, RECOUNTED] },
        sales: { columns, postings: [MADE] },
        sheets: { columns: 'status VARCHAR(20) NULL', postings: [] },
        sheet_rows: { columns: `account_id INT NULL, qty DECIMAL(12,3) NULL, sheet_id INT NULL, CONSTRAINT sheet_rows_sheet FOREIGN KEY (sheet_id) REFERENCES sheets (id)`, postings: [{ ...TALLY, id: 'lined', via: 'sheet_id' }] },
      },
      manifest(),
    );
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Flour', 100, 0, 100, ${w.flag(true)}, 2), (2, 'Sugar', 100, 0, 100, ${w.flag(true)}, 1)`);
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'ledger-kit';
    served = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir });
    const requests = w.target('ledger_kit_requests').table.id;
    const mayCorrect = { [requests]: { update: true } };
    await person('lead', { [id('tallies')]: {}, [id('sales')]: {}, [id('sheets')]: {}, ...mayCorrect });
    // Reads the rows, and puts none right.
    await person('looker', { [id('tallies')]: { update: true, create: true }, [requests]: {} });
    // Puts rows right, and does not read these.
    await person('blind', mayCorrect);
    // Puts only some right, and reads every row here.
    await person('partly', { [id('tallies')]: {}, [requests]: { update: true, rowLimit: { update: { reach: 'all', while: { column: 'status', in: ['sent'] } } } } });
    // Adds requests: one reads all of them, the other those of one state alone.
    await person('adder', { [id('tallies')]: {}, [requests]: { create: true } });
    await person('some', { [id('tallies')]: {}, [requests]: { create: true, rowLimit: { read: { reach: 'all', while: { column: 'status', in: ['sent'] } } } } });
    // Held to some rows on both sides.
    await person('held', { [id('tallies')]: { rowLimit: { read: { reach: 'all', while: { column: 'qty', in: [2] } } } }, [requests]: { update: true, rowLimit: { update: { reach: 'all', while: { column: 'status', in: ['sent'] } } } } });
  }, 240_000);
  afterAll(async () => {
    if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    if (!available) return;
    await served?.close();
    await w?.close();
  });

  it.skipIf(!available)('a row whose answer was empty is worked out once, and never a second time', async () => {
    const row = await lost();
    const before = await entries();
    expect(await w.receiptsOf('tally', row)).toEqual([]);
    expect(await answer(row)).toEqual({ state: 'made', rows: 1 });
    expect([await entries(), await w.receiptsOf('tally', row)]).toEqual([before + 1, ['post:1:planned:1']]);
    expect(await answer(row)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(before + 1);
    // Who asked, and what came of it, is kept.
    const log = (await w.h.meta.db.selectFrom('adminium_audit_log' as never).selectAll().where('action' as never, '=', 'ledger.worked-out-again' as never).execute()) as Doc[];
    expect(log.map((entry) => ({ who: entry['actorKind'], states: JSON.stringify(entry['changes']).match(/made|not-due/g) }))).toEqual([{ who: 'user', states: ['made'] }, { who: 'user', states: ['not-due'] }]);
  });

  it.skipIf(!available)('two who ask in the same moment get one answer between them', async () => {
    const row = await lost();
    const before = await entries();
    const said = await Promise.all([answer(row), answer(row), answer(row)]);
    expect(said.map((one) => one['state']).sort()).toEqual(['made', 'not-due', 'not-due']);
    expect(await entries()).toBe(before + 1);
  });

  it.skipIf(!available)('still nothing: it is said, and may be asked again; a fault of the code is a reason, not a failure', async () => {
    const row = await lost();
    await w.misbehave('nothing');
    expect(await answer(row)).toEqual({ state: 'nothing', rows: 0 });
    await w.misbehave('throw');
    expect(await answer(row)).toEqual({ state: 'refused', rows: 0, reason: 'planner-failed' });
    await w.misbehave(null);
    expect(await answer(row)).toEqual({ state: 'made', rows: 1 });
  });

  it.skipIf(!available)('a row let through unasked is planned by the ask too; one planned with no row is worked out on the same receipt', async () => {
    const first = (await w.create('tallies', { account_id: 1, qty: '2', status: 'counted' }, DESK, deaf))['id'];
    const second = (await w.create('tallies', { account_id: 1, qty: '2', status: 'counted' }, DESK, deaf))['id'];
    expect(await w.receiptsOf('tally', first)).toEqual(['post:1:unplanned:0']);
    expect(await answer(first)).toEqual({ state: 'made', rows: 1 });
    expect(await w.receiptsOf('tally', first)).toEqual(['post:1:planned:1']);
    await w.misbehave('nothing');
    expect(await answer(second)).toEqual({ state: 'nothing', rows: 0 });
    await w.misbehave(null);
    expect(await w.receiptsOf('tally', second)).toEqual(['post:1:planned:0']);
    expect(await answer(second)).toEqual({ state: 'made', rows: 1 });
    expect(await w.receiptsOf('tally', second)).toEqual(['post:1:planned:1']);
    // And it is given back as any other.
    const before = await entries();
    await w.update('tallies', second, { status: 'undone' });
    expect(await entries()).toBe(before + 1);
    expect(await answer(second)).toEqual({ state: 'not-due', rows: 0 });
  });

  it.skipIf(!available)('a row that does not stand where its rule takes is not taken this way', async () => {
    const before = await entries();
    const draft = (await w.create('tallies', { account_id: 1, qty: '2', status: 'draft' }))['id'];
    expect(await answer(draft)).toEqual({ state: 'not-due', rows: 0 });
    const gone = await lost();
    await w.update('tallies', gone, { status: 'undone' });
    expect(await answer(gone)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(before);
  });

  it.skipIf(!available)('a row given back takes nothing a second time, wherever it stands by then', async () => {
    // Counted as it is made: its rule names no state it would have to stand in.
    const row = (await w.create('sales', { account_id: 1, qty: '2', status: 'open' }))['id'];
    await w.update('sales', row, { status: 'cancelled' });
    await w.update('sales', row, { status: 'archived' });
    const before = await entries();
    expect(await answer(row, 'lead', { table: id('sales'), posting: 'made' })).toEqual({ state: 'not-due', rows: 0 });
    expect([await entries(), await w.receiptsOf('made', row)]).toEqual([before, ['post:1:planned:1', 'reverse:1:planned:1']]);
    // Taken, given back, and moved on to a state its rule takes in as well.
    const other = (await w.create('tallies', { account_id: 1, qty: '2', status: 'counted' }))['id'];
    await w.update('tallies', other, { status: 'undone' });
    await w.h.rows(`UPDATE ${w.q('tallies')} SET status = 'counted' WHERE id = ${String(other)}`);
    const after = await entries();
    expect(await answer(other)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(after);
  });

  it.skipIf(!available)('of rows under another, all of them or none: one row of the add-on may be for every line', async () => {
    const lined = { table: id('sheets'), posting: 'lined' };
    const sheet = (await w.create('sheets', { status: 'open' }))['id'];
    await w.create('sheet_rows', { account_id: 1, qty: '1', sheet_id: sheet });
    // Its account is not there: the kit writes nothing for it, and something for the line beside it.
    await w.create('sheet_rows', { account_id: 999, qty: '1', sheet_id: sheet });
    const before = await entries();
    await w.update('sheets', sheet, { status: 'counted' });
    expect(await entries()).toBe(before + 1);
    expect(await answer(sheet, 'lead', lined)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(before + 1);

    const empty = (await w.create('sheets', { status: 'open' }))['id'];
    for (const account of [1, 2]) await w.create('sheet_rows', { account_id: account, qty: '1', sheet_id: empty });
    await w.misbehave('nothing');
    await w.update('sheets', empty, { status: 'counted' });
    await w.misbehave(null);
    expect(await answer(empty, 'lead', lined)).toEqual({ state: 'made', rows: 2 });
    expect(await answer(empty, 'lead', lined)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(before + 3);
  });

  it.skipIf(!available)('only with the right the add-on names, and only a row the person reaches', async () => {
    const row = await lost();
    const other = await (async () => {
      await w.misbehave('nothing');
      const made = (await w.create('tallies', { account_id: 1, qty: '3', status: 'counted' }))['id'];
      await w.misbehave(null);
      return made;
    })();
    const before = await entries();
    const status = async (as: string, body: Doc = {}) => (await again({ row: String(row), ...body }, as)).statusCode;
    expect(await status('')).toBe(401);
    // May change the rows themselves, and still not put them right in the ledger.
    const denied = await again({ row: String(row) }, 'looker');
    expect([denied.statusCode, denied.json()]).toMatchObject([403, { error: { code: 'TABLE_FORBIDDEN', details: { table: 'requests', needs: 'update' } } }]);
    expect(await status('blind')).toBe(404);
    // Corrects some rows and reads all of these: which of them it may put right, nothing here can say.
    expect(await status('partly')).toBe(403);
    expect(await status('held', { row: String(other) })).toBe(404);
    expect(await status('lead', { row: '999999' })).toBe(404);
    expect(await status('lead', { row: 'no such' })).toBe(404);
    expect(await status('lead', { table: 'nowhere' })).toBe(404);
    expect(await status('lead', { table: id('sheet_rows'), posting: 'lined' })).toBe(404);
    expect(await status('lead', { posting: 'ghost' })).toBe(404);
    expect((await again({ row: String(row) }, 'lead', 'ghost')).statusCode).toBe(404);
    expect(await entries()).toBe(before);
    expect(await answer(row, 'held')).toEqual({ state: 'made', rows: 1 });
  });

  it.skipIf(!available)('a right to add is held to the rows it reaches, as a right to change is', async () => {
    const row = await lost(1, 'recounted');
    const ask = { row: String(row), posting: 'recounted' };
    expect((await again(ask, 'looker')).statusCode).toBe(403);
    expect((await again(ask, 'some')).statusCode).toBe(403);
    expect(await answer(row, 'adder', ask)).toEqual({ state: 'made', rows: 1 });
  });

  it.skipIf(!available)('a row an earlier rule took is not taken by the rule that has its place', async () => {
    const row = (await w.create('tallies', { account_id: 1, qty: '2', status: 'counted' }))['id'];
    // As an update leaves it that gave the rule another id.
    await w.h.rows(`UPDATE ledger_kit_postings SET posting = 'before' WHERE posting = 'tally' AND source_row = '${String(row)}'`);
    const before = await entries();
    expect(await answer(row)).toEqual({ state: 'not-due', rows: 0 });
    expect(await entries()).toBe(before);
  });

  it.skipIf(!available)('an action that says nothing of it is worked out again for nobody', async () => {
    await w.misbehave('nothing');
    const row = (await w.create('tallies', { account_id: 1, qty: '2', status: 'used' }))['id'];
    await w.misbehave(null);
    const before = await entries();
    expect((await again({ row: String(row), posting: 'used' })).statusCode).toBe(404);
    expect(await entries()).toBe(before);
  });
});
