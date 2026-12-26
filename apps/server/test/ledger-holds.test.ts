// SPDX-License-Identifier: MIT
/**
 * A CHANGE OF A ROW WHILE ITS ADD-ON CANNOT BE ASKED.
 *
 * It is refused for the add-on's sake only where the add-on has something of
 * its own on that very row; then by the add-on's name, and with what to do.
 * Every other row is saved as if the add-on were not there: one whose rule
 * leaves it out, one not handed over yet, one that was never handed over, and
 * one whose receipt still waits for an answer.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { heldBack, holdsWords, keepsNothingFor, listedBy, type HeldBackInput } from '../src/crud/ledger-holds.js';
import type { PostedOutcome } from '../src/crud/ledger-write.js';
import type { Receipt } from '../src/crud/ledger-receipts.js';
import type { RecordWriteService } from '../src/crud/write-service.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, GUEST, ledgerWorld, refusal, type LedgerWorld } from './ledger.helpers.js';

const PARCEL = {
  id: 'parcel',
  into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' },
  map: { account: 'account_id', quantity: 'qty' },
  only: { column: 'by_van', eq: 1 },
  post: { on: { column: 'status', in: ['packed', 'shipped'] } },
  reverse: { on: { column: 'status', in: ['paid', 'cancelled'], from: ['packed'] } },
  onChange: 'repost',
};
const SYSTEM = { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'Catch up' }, request: null } as const;
const BULK = { origin: 'bulk', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null } as const;
const IMPORT = { ...BULK, origin: 'import' } as const;

describe.each(LEGS)('a row changed while its add-on cannot be asked — %s', (dialect, available) => {
  let w: LedgerWorld;
  /** The same server, and the add-on's code not loaded. */
  let deaf: RecordWriteService;
  const order = async (values: Record<string, unknown> = {}, service?: RecordWriteService) => Number((await w.create('orders', { account_id: 1, qty: '1', by_van: 1, status: 'paid', ...values }, DESK, service))['id']);
  const change = (id: number, values: Record<string, unknown>, service: RecordWriteService = deaf, context = DESK) => w.update('orders', id, values, context as never, service);
  const accountOf = async (id: number) => Number((await w.h.rows(`SELECT account_id FROM orders WHERE id = ${String(id)}`))[0]!['account_id']);
  const receipts = (id: number) => w.receiptsOf('parcel', id);
  const catchUp = (id: number, phase: 'post' | 'reverse') => w.writes.post({ target: w.target('orders'), pk: { id }, posting: 'parcel', phase, catchUp: true, context: SYSTEM as never, announce: async () => undefined });
  const entries = async (id: number) => (await w.h.rows(`SELECT e.account_id AS a FROM ledger_kit_entries e JOIN ledger_kit_postings p ON p.id = e.receipt_id WHERE p.source_row = '${String(id)}' ORDER BY e.id`)).map((row) => Number(row['a']));
  const bulk = (rows: { id: number; values: Record<string, unknown> }[], context: unknown, service = deaf) => service.beforeEach('update', w.target('orders'), context as never, rows.map((row) => ({ match: { id: row.id }, values: row.values })), { capacity: 'unchecked' } as never);

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(dialect, { orders: { columns: 'account_id INT NULL, qty DECIMAL(12,3) NULL, by_van INT NULL, note VARCHAR(40) NULL, status VARCHAR(20) NULL', postings: [PARCEL] } });
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'North', 1000, 0, 1000, ${w.flag(true)}, 1), (2, 'South', 1000, 0, 1000, ${w.flag(true)}, 1), (3, 'Closed', 1000, 0, 1000, ${w.flag(false)}, 1)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('a row the rule leaves out, and one not handed over yet, are saved in every state, by the shop and by a guest', async () => {
    for (const status of ['paid', 'packed', 'shipped', 'cancelled']) {
      const post = await order({ by_van: 0, status });
      await change(post, { account_id: 2 });
      expect(await accountOf(post)).toBe(2);
      expect(await receipts(post)).toEqual([]);
    }
    const early = await order();
    await change(early, { account_id: 2 });
    await change(early, { account_id: 1, qty: '2' }, deaf, GUEST);
    // Turned into a parcel for the van, and back.
    await change(early, { by_van: 0 });
    await change(early, { by_van: 1, account_id: 2 });
    expect(await receipts(early)).toEqual([]);
    // Once the add-on answers, it is told what the row says by then.
    await change(early, { status: 'packed' }, w.writes);
    expect(await entries(early)).toEqual([2]);
  });

  it.skipIf(!available)('a row the add-on has something on is refused by name, with what to do, and stays as it was', async () => {
    const id = await order({ status: 'packed' });
    expect(await receipts(id)).toEqual(['post:1:planned:1']);
    const told = await refusal(change(id, { account_id: 2 }));
    expect(told).toMatchObject({ code: 'POSTING_REFUSED', statusCode: 409, details: { reason: 'add-on-holds', posting: 'parcel', addOn: 'ledger-kit', name: expect.any(String), cause: 'away' } });
    expect(told.message).toBe(holdsWords(String(told.details!['name']), 'away'));
    expect(told.message).toContain(String(told.details!['name']));
    // Left out of the rule is a change like any other: what it was given would be left behind.
    expect((await refusal(change(id, { by_van: 0 }))).details).toMatchObject({ reason: 'add-on-holds' });
    // Moved back and changed in one save: given back on what it was handed, or not at all.
    expect((await refusal(change(id, { account_id: 2, status: 'paid' }))).details).toMatchObject({ reason: 'add-on-holds' });
    expect(await accountOf(id)).toBe(1);
    expect(await receipts(id)).toEqual(['post:1:planned:1']);
    // What the rule does not read is nobody's business, and the row moves on.
    await change(id, { note: 'at the door' });
    await change(id, { status: 'shipped' });
    // The add-on back: the change goes through, and moves what it had.
    await change(id, { account_id: 2 }, w.writes);
    expect(await receipts(id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:planned:1']);
  });

  it.skipIf(!available)('one given back in the meantime holds until that is worked out: it would be worked out on the new values', async () => {
    const id = await order({ status: 'packed' });
    await change(id, { status: 'paid' });
    expect(await receipts(id)).toEqual(['post:1:planned:1', 'reverse:1:unplanned:0']);
    expect((await refusal(change(id, { account_id: 2 }))).details).toMatchObject({ reason: 'add-on-holds' });
    await catchUp(id, 'reverse');
    expect(await receipts(id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
    // Nothing of it is left: the add-on away again, the row is free.
    await change(id, { account_id: 2 });
    expect(await accountOf(id)).toBe(2);
    await change(id, { status: 'packed' });
    await change(id, { account_id: 1 });
    expect(await receipts(id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:unplanned:0']);
  });

  it.skipIf(!available)('one handed over without an answer is free: its receipt waits on, and is worked out once, on what the row says by then', async () => {
    const id = await order();
    await change(id, { status: 'packed' });
    expect(await receipts(id)).toEqual(['post:1:unplanned:0']);
    await change(id, { account_id: 2 });
    await change(id, { qty: '3' });
    expect(await receipts(id)).toEqual(['post:1:unplanned:0']);
    await catchUp(id, 'post');
    expect(await receipts(id)).toEqual(['post:1:planned:1']);
    expect(await entries(id)).toEqual([2]);
    // Taken out of the rule before that, its receipt is closed: nothing goes on waiting for a row nobody hands over.
    const out = await order();
    await change(out, { status: 'packed' });
    await change(out, { by_van: 0 });
    expect(await receipts(out)).toEqual(['post:1:planned:0', 'reverse:1:planned:0']);
    expect(await w.count('ledger_kit_postings', `state = 'unplanned' AND source_row = '${String(out)}'`)).toBe(0);
  });

  it.skipIf(!available)('one that stood there before there was an add-on was never touched; one that comes under the rule by this change is something new', async () => {
    await w.h.rows(`INSERT INTO orders (account_id, qty, by_van, status) VALUES (1, 1, 1, 'shipped')`);
    const [old] = await w.h.rows('SELECT MAX(id) AS id FROM orders');
    const id = Number(old!['id']);
    await change(id, { account_id: 2 });
    expect(await accountOf(id)).toBe(2);
    expect(await receipts(id)).toEqual([]);
    // New: as a row that reaches the point, it waits where the add-on allows it and is refused where it does not.
    const waits = await order({ by_van: 0, status: 'packed' });
    await change(waits, { by_van: 1 });
    expect(await receipts(waits)).toEqual(['post:1:unplanned:0']);
    const not = await order({ by_van: 0, status: 'packed', account_id: 3 });
    expect((await refusal(change(not, { by_van: 1 }))).details).toMatchObject({ reason: 'add-on-unavailable' });
    expect(await receipts(not)).toEqual([]);
  });

  it.skipIf(!available)('a write of many rows is stopped by the one the add-on has something on, and by no other', async () => {
    const held = await order({ status: 'packed' });
    const kept = await order({ by_van: 0, status: 'packed' });
    const early = await order();
    const waits = await order();
    await change(waits, { status: 'packed' });
    const free = [kept, early, waits].map((id) => ({ id, values: { account_id: 2 } }));
    expect((await bulk(free, BULK)).map((row) => row.issues)).toEqual([null, null, null]);
    expect((await refusal(bulk([...free, { id: held, values: { account_id: 2 } }], BULK))).details).toMatchObject({ reason: 'add-on-holds', cause: 'away' });
    // An import leaves that row out, and says so.
    expect((await bulk([...free, { id: held, values: { account_id: 2 } }], IMPORT)).map((row) => row.issues)).toEqual([null, null, null, { row: { code: 'add-on-holds' } }]);
  });

  it.skipIf(!available)('asked before it is saved, the answer is the same', async () => {
    const held = await order({ status: 'packed' });
    const quote = async (id: number) => {
      const said = (await deaf.update({ target: w.target('orders'), pk: { id }, values: { account_id: 2 }, context: DESK, mode: 'dry', announce: async () => undefined })) as { postings?: PostedOutcome[] };
      return (said.postings ?? []).map((one) => one.quote);
    };
    expect(await quote(held)).toContainEqual(expect.objectContaining({ state: 'refused', reason: 'add-on-holds' }));
    expect((await quote(await order())).filter((one) => one?.state !== 'ok')).toEqual([]);
    expect(await accountOf(held)).toBe(1);
  });

  it.skipIf(!available)('a row handed over while the change is under way: whichever comes second sees the other', async () => {
    for (let round = 0; round < 12; round += 1) {
      const id = await order();
      const [packed, moved] = await Promise.allSettled([change(id, { status: 'packed' }, w.writes), change(id, { account_id: 2 })]);
      const told = (one: PromiseSettledResult<unknown>) => (one.status === 'fulfilled' ? 'saved' : String((one.reason as { details?: { reason?: string }; code?: string }).details?.reason ?? (one.reason as { code?: string }).code));
      expect(told(packed)).toBe('saved');
      // Changed first and handed over as it is then, or handed over first and refused. Never a stop for the old place on a row with the new.
      expect(['saved', 'add-on-holds']).toContain(told(moved));
      expect(await entries(id)).toEqual([await accountOf(id)]);
      expect(await accountOf(id)).toBe(told(moved) === 'saved' ? 2 : 1);
    }
  }, 120_000);

  it.skipIf(!available)('removed, the add-on is in nobody’s way', async () => {
    const id = await order({ status: 'packed' });
    const gone = w.service({ installs: () => ({ ...w.runtimeDeps.installs(), installed: () => null }) });
    await change(id, { account_id: 2 }, gone);
    expect(await accountOf(id)).toBe(2);
  });

  it.skipIf(!available)('its tables cannot be read: a row that was never handed over is saved, any other is refused as unknown', async () => {
    const [held, early, kept] = [await order({ status: 'packed' }), await order(), await order({ by_van: 0, status: 'packed' })];
    const db = w.target('orders').db;
    await sql.raw(`ALTER TABLE ledger_kit_postings RENAME TO ledger_kit_postings_away`).execute(db);
    try {
      for (const id of [early, kept]) {
        await change(id, { account_id: 2 });
        expect(await accountOf(id)).toBe(2);
      }
      const told = await refusal(change(held, { account_id: 2 }));
      expect(told).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'add-on-holds', cause: 'unread' } });
      expect(await accountOf(held)).toBe(1);
      expect((await refusal(bulk([{ id: held, values: { account_id: 2 } }], BULK))).details).toMatchObject({ cause: 'unread' });
      expect((await bulk([{ id: early, values: { account_id: 1 } }], BULK)).map((row) => row.issues)).toEqual([null]);
    } finally {
      await sql.raw(`ALTER TABLE ledger_kit_postings_away RENAME TO ledger_kit_postings`).execute(db);
    }
    await change(held, { note: 'read again' });
  });
});

describe('what an add-on has on a row', () => {
  const receipt = (phase: Receipt['phase'], over: Partial<Receipt> = {}): Receipt => ({ id: 1, sourceTable: 'o', sourceRow: '1', sourceLine: '', lineTable: '', ledger: 'l', action: 'a', posting: 'address', phase, round: 1, state: 'planned', heldUntil: null, rows: 1, ...over });
  const says = (receipts: Receipt[], over: Partial<HeldBackInput> = {}) => heldBack({ posting: 'address', repost: 'back', goesOn: true, stood: true, line: { key: '', ref: '' }, receipts, ...over });

  it('nothing for a row its rule leaves out, and nothing where no receipt says so', () => {
    expect(says([receipt('post')], { line: null })).toBe('leave');
    expect(says([])).toBe('leave');
    expect(says([], { stood: false })).toBe('go');
    expect(says([], { goesOn: false })).toBe('go');
  });
  it('an open round with rows of its own, and one given back that waits to be worked out', () => {
    expect(says([receipt('post')])).toBe('holds');
    expect(says([receipt('post'), receipt('reverse', { state: 'unplanned', rows: 0 })], { goesOn: false })).toBe('holds');
    expect(says([receipt('post'), receipt('reverse')], { goesOn: false })).toBe('go');
    expect(says([receipt('post', { rows: 0 })])).toBe('leave');
  });
  it('a receipt that waits is worked out later on the row as it is then', () => {
    expect(says([receipt('post', { state: 'unplanned', rows: 0 })])).toBe('leave');
    expect(says([receipt('post', { state: 'unplanned', rows: 0 })], { goesOn: false })).toBe('go');
  });
  it('something by another rule of the same add-on, that this change is meant for', () => {
    expect(says([receipt('post', { posting: 'stop' })])).toBe('holds');
    expect(says([receipt('post', { posting: 'stop' }), receipt('post', { state: 'unplanned', rows: 0 })])).toBe('leave');
    expect(says([receipt('post', { posting: 'stop' })], { goesOn: false })).toBe('go');
  });

  const links = { as: 'links', table: 'links', by: [{ column: 'source_table', from: 'input.what.table' }, { column: 'source_row', from: 'input.what.row' }] };
  const items = { as: 'items', table: 'items', by: [{ column: 'id', from: ['links.item_id'] }] };
  const action = (over: object) => ({ inputs: { what: 'rowRef', item: 'link' }, reads: [links, items], unavailable: { allow: { read: 'items', column: 'short' } }, ...over }) as never;
  it('the add-on’s own list of what it keeps says when a row is on none of it', () => {
    expect(listedBy(action({}))).toEqual(['links']);
    expect(keepsNothingFor(action({}), { links: [], items: [] })).toBe(true);
    // Listed, and the thing itself not there: nobody can say.
    expect(keepsNothingFor(action({}), { links: [{}], items: [] })).toBe(false);
    // A row that names the thing itself, an action that says nothing of being unasked, a read that starts at a setting.
    expect(listedBy(action({ reads: [{ as: 'items', table: 'items', by: [{ column: 'id', from: 'input.item' }] }] }))).toBeNull();
    expect(listedBy(action({ unavailable: undefined }))).toBeNull();
    expect(listedBy(action({ reads: [links, { ...items, by: [{ column: 'id', from: ['links.item_id', 'setting.default_item'] }] }] }))).toBeNull();
  });
});
