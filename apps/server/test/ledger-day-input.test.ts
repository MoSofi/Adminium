// SPDX-License-Identifier: MIT
/**
 * A MOMENT GIVEN WHERE A DAY IS ASKED FOR IS THE DAY IT FELL ON AT THE VENUE.
 *
 * An add-on's action may ask for a day ("the day this was earned"), and a
 * table's rule may answer it with a moment: when a class starts, when money
 * came in. No time zone reaches an add-on's code, so the day is worked out
 * for it. Handed the instant, it read the first ten characters: a class at
 * half past midnight in Berlin was paid under the day before, and one at six
 * in the evening in Portland under the day after. A statement lists its rows
 * by day too, and reads them on the same clock.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadDecider } from '../src/add-ons/decide.js';
import type { PostedOutcome } from '../src/crud/ledger-write.js';
import type { RecordWriteService } from '../src/crud/write-service.js';
import { nowValueFor } from '../src/automations/actions/record-write.js';
import { readStatement } from '../src/documents/statement.js';
import { ledgerKitFiles, ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

const INTO = { addOn: 'ledger-kit', ledger: 'units', action: 'count' };
const MAP = { account: 'account_id', quantity: { value: '1' }, on: 'starts_at' };
/** Posted once, when the class is over: a later change of its time moves nothing. */
const PAY = { id: 'pay', into: INTO, map: MAP, post: { on: { column: 'status', in: ['over'] } } };
/** Posted as it is made, given back and posted again when its time moves. */
const AGAIN = { id: 'again', into: INTO, map: MAP, post: { on: { create: true } }, reverse: { on: { column: 'status', in: ['off'] } }, onChange: 'repost' };
const PLAIN = { id: 'plain', into: INTO, map: { ...MAP, on: 'day' }, post: { on: { create: true } } };
/** A window: the moment itself, not its day. */
const WINDOW = { id: 'window', into: INTO, map: { ...MAP, on: 'day', from: 'starts_at' }, post: { on: { create: true } }, reverse: { on: { column: 'status', in: ['off'] } }, onChange: 'repost' };
/** What a number, a day and a moment earn: posted while the rule is on, and again when one of them changes. */
const RATE = { id: 'rate', into: INTO, map: { account: 'account_id', quantity: 'per_unit', on: 'day', from: 'starts_at' }, post: { on: { column: 'status', in: ['on'] } }, reverse: { on: { column: 'status', in: ['off'] } }, onChange: 'repost' };
const SPELLED = { id: 'spelled', into: INTO, map: { ...MAP, on: 'day', from: { value: '2026-05-01T08:00:00+02:00' } }, post: { on: { create: true } } };
const FIXED = { id: 'fixed', into: INTO, map: { ...MAP, on: { value: '2026-03-01' } }, post: { on: { create: true } } };
const WRITTEN = { id: 'written', into: INTO, map: { ...MAP, on: 'typed' }, post: { on: { create: true } } };

/** Writes one entry for a post and takes it off for a give-back, and tells back the day it was handed. */
const TELLS_THE_DAY = `module.exports = { rows: function (input) {
  var line = input.lines[0];
  var sign = input.phase === 'reverse' ? '-1' : '1';
  return {
    rows: input.lines.map(function (one) { return { op: 'insert', table: 'entries', line: one.line, values: { account_id: one.inputs.account, amount: sign, kind: 'count' } }; }),
    notes: line === undefined ? [] : [{ line: line.line, note: 'to-check', item: input.phase + ' ' + String(line.inputs.on) + (line.inputs.from === null ? '' : ' ' + typeof line.inputs.from + ' ' + line.inputs.from) }],
  };
} };`;

function manifest() {
  const kit = ledgerKitManifest() as ReturnType<typeof ledgerKitManifest> & { addOn: { ledgers: [{ actions: Record<string, { inputs: Record<string, string> }> }] } };
  kit.addOn.ledgers[0].actions['count']!.inputs['on'] = 'date?';
  kit.addOn.ledgers[0].actions['count']!.inputs['from'] = 'timestamp?';
  (kit as unknown as { compatibility: { minAdminiumVersion: string } }).compatibility.minAdminiumVersion = '0.4.17';
  return kit;
}

describe.each(LEGS)('a moment handed to an add-on as a day — %s', (dialect, available) => {
  let w: LedgerWorld;
  const moment = dialect === 'postgres' ? 'TIMESTAMPTZ' : dialect === 'mysql' ? 'DATETIME' : 'TIMESTAMP';
  const inZone = (zone: string): RecordWriteService => {
    const decider = loadDecider({ key: 'ledger-kit', version: '1.0.0', path: 'dist/server.js', bytes: Buffer.from(TELLS_THE_DAY) });
    return w.service({ decider: (key) => (key === 'ledger-kit' ? decider : null) }, { timezoneOf: async () => zone });
  };
  const saysOf = (outcomes: readonly PostedOutcome[]) => outcomes.flatMap((one) => (one.notes ?? []).map((note) => (note as { item?: string }).item));
  /** What the add-on was handed as a row is made or changed, by a server in `zone`. */
  const made = async (zone: string, table: string, values: Record<string, unknown>) => {
    const said: string[] = [];
    const row = await inZone(zone).create({ target: { ...w.target(table), timezone: undefined }, values: { account_id: 1, ...values }, context: DESK, announce: async (_row, _values, outcomes) => void said.push(...(saysOf(outcomes ?? []) as string[])) });
    return { id: Number(row['id']), said };
  };
  const changed = async (zone: string, table: string, id: number, values: Record<string, unknown>) => {
    const said: string[] = [];
    await inZone(zone).update({ target: { ...w.target(table), timezone: undefined }, pk: { id }, values, context: DESK, announce: async (outcome) => void said.push(...(saysOf(outcome.postings ?? []) as string[])) });
    return said;
  };

  beforeAll(async () => {
    if (!available) return;
    const kit = manifest();
    const columns = `account_id INT NULL, starts_at ${moment} NULL, day DATE NULL, typed VARCHAR(40) NULL, status VARCHAR(20) NULL`;
    w = await ledgerWorld(
      dialect,
      {
        classes: { columns, postings: [PAY] },
        shifts: { columns, postings: [AGAIN] },
        days: { columns, postings: [PLAIN] },
        fixed: { columns, postings: [FIXED] },
        notes: { columns, postings: [WRITTEN] },
        windows: { columns, postings: [WINDOW] },
        spelled: { columns, postings: [SPELLED] },
        rates: { columns: `${columns}, per_unit DECIMAL(12,4) NULL`, postings: [RATE] },
        people: { columns: 'name VARCHAR(40) NULL', postings: [] },
        sales: { columns: `person_id INT NULL, sold_at ${moment} NULL, total DECIMAL(12,2) NULL`, postings: [] },
        payments: { columns: `person_id INT NULL, paid_at ${moment} NULL, amount DECIMAL(12,2) NULL`, postings: [] },
      },
      kit,
      undefined,
      ledgerKitFiles(kit),
    );
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Flour', 10, 0, 10, ${w.flag(true)}, 2)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('a class after midnight counts on its own day, and an evening one on its own evening', async () => {
    // 00:30 on 1 March in Berlin; the UTC day is still 28 February.
    const night = await made('Europe/Berlin', 'shifts', { starts_at: '2026-02-28T23:30:00.000Z' });
    expect(night.said).toEqual(['post 2026-03-01']);
    // 18:00 on 30 June in Portland; the UTC day is already 1 July.
    const evening = await made('America/Los_Angeles', 'shifts', { starts_at: '2026-07-01T01:00:00.000Z' });
    expect(evening.said).toEqual(['post 2026-06-30']);
    // Read back from the database, not from the save: the same day.
    const later = await made('Europe/Berlin', 'classes', { starts_at: '2026-02-28T23:30:00.000Z', status: 'on' });
    expect(later.said).toEqual([]);
    expect(await changed('Europe/Berlin', 'classes', later.id, { status: 'over' })).toEqual(['post 2026-03-01']);
  });

  it.skipIf(!available)('a moment asked for as a moment is handed as the instant in text, the same on every engine and in every zone', async () => {
    for (const zone of ['Europe/Berlin', 'America/Los_Angeles']) {
      const { id, said } = await made(zone, 'windows', { starts_at: '2026-02-28T23:30:00.000Z' });
      expect(said).toEqual(['post null string 2026-02-28T23:30:00.000Z']);
      // Moved by an hour on the same day: given back as it was read, and posted with the new one.
      expect(await changed(zone, 'windows', id, { starts_at: '2026-02-28T22:30:00.000Z' })).toEqual(['reverse null string 2026-02-28T23:30:00.000Z', 'post null string 2026-02-28T22:30:00.000Z']);
      expect((await made(zone, 'spelled', {})).said).toEqual(['post null string 2026-05-01T06:00:00.000Z']);
      // None on the row: handed empty, and the save goes through.
      expect((await made(zone, 'windows', {})).said).toEqual(['post null']);
    }
  });

  it.skipIf(!available)('a day is handed as it is, whatever the zone', async () => {
    for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      expect((await made(zone, 'days', { day: '2026-03-01' })).said).toEqual(['post 2026-03-01']);
      expect((await made(zone, 'fixed', {})).said).toEqual(['post 2026-03-01']);
      expect((await made(zone, 'notes', { typed: '2026-03-01' })).said).toEqual(['post 2026-03-01']);
      expect((await made(zone, 'notes', { typed: '1 March' })).said).toEqual(['post 1 March']);
      // Empty stays empty: the add-on takes its own today.
      expect((await made(zone, 'days', {})).said).toEqual(['post null']);
    }
    // A moment kept as text, zone and all, is a moment.
    expect((await made('Europe/Berlin', 'notes', { typed: '2026-02-28T23:30:00.000Z' })).said).toEqual(['post 2026-03-01']);
  });

  it.skipIf(!available)('a zone no calendar knows stops no save: the instant\'s own day stands', async () => {
    expect((await made('Mars/Olympus', 'shifts', { starts_at: '2026-02-28T23:30:00.000Z' })).said).toEqual(['post 2026-02-28']);
  });

  it.skipIf(!available)('what was booked under another day stays, once: only a moved time gives it back and books it again', async () => {
    // Booked while the business's zone read another day than it does now, as every row booked before was.
    const { id, said } = await made('UTC', 'shifts', { starts_at: '2026-02-28T23:30:00.000Z' });
    expect(said).toEqual(['post 2026-02-28']);
    const booked = await w.count('ledger_kit_entries');
    // Saved again, with its time as it stands and with something else changed: nothing is booked, and nothing given back.
    expect(await changed('Europe/Berlin', 'shifts', id, { starts_at: '2026-02-28T23:30:00.000Z' })).toEqual([]);
    expect(await changed('Europe/Berlin', 'shifts', id, { typed: 'a word' })).toEqual([]);
    expect(await w.count('ledger_kit_entries')).toBe(booked);
    expect(await w.receiptsOf('again', id)).toEqual(['post:1:planned:1']);
    // Its time moved: the round is given back whole, and one is booked on the new day.
    expect(await changed('Europe/Berlin', 'shifts', id, { starts_at: '2026-03-02T23:30:00.000Z' })).toEqual(['reverse 2026-03-01', 'post 2026-03-03']);
    expect(await w.receiptsOf('again', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:planned:1']);

    const once = await made('UTC', 'classes', { starts_at: '2026-02-28T23:30:00.000Z', status: 'over' });
    expect(once.said).toEqual(['post 2026-02-28']);
    expect(await changed('Europe/Berlin', 'classes', once.id, { status: 'on' })).toEqual([]);
    expect(await changed('Europe/Berlin', 'classes', once.id, { status: 'over' })).toEqual([]);
    expect(await w.receiptsOf('pay', once.id)).toEqual(['post:1:planned:1']);
  });

  it.skipIf(!available)('a whole form sent back in other spellings is no change: it switches on, off and on again, and is never told to try again', async () => {
    const zone = 'Europe/Berlin';
    // As the form keeps them, not as the database answers them: fewer places, a longer day, another offset.
    const form = { per_unit: '1.00', day: '2026-03-01T00:00:00.000Z', starts_at: '2026-03-01T10:00:00+01:00' };
    const { id, said } = await made(zone, 'rates', { per_unit: '1', day: '2026-03-01', starts_at: '2026-03-01T09:00:00.000Z', status: 'off' });
    expect(said).toEqual([]);
    const told = '2026-03-01 string 2026-03-01T09:00:00.000Z';
    for (const round of [1, 2]) {
      expect(await changed(zone, 'rates', id, { ...form, status: 'on' }), `on, ${String(round)}`).toEqual([`post ${told}`]);
      // Sent again while it is on: nothing was changed, so nothing is given back.
      expect(await changed(zone, 'rates', id, { ...form, status: 'on' })).toEqual([]);
      expect(await changed(zone, 'rates', id, { ...form, status: 'off' })).toEqual([`reverse ${told}`]);
    }
    // A day sent with a time and a zone is that day on every engine, in the row as in what was posted.
    for (const day of ['2026-03-01T23:30:00-05:00', '2026-03-01T00:30:00+05:00']) {
      expect(await changed(zone, 'rates', id, { day, status: 'on' }), day).toEqual([`post ${told}`]);
      expect(await changed(zone, 'rates', id, { day }), day).toEqual([]);
      const [row] = await w.h.rows(`SELECT ${dialect === 'mysql' ? 'CAST(day AS CHAR)' : dialect === 'postgres' ? 'day::text' : 'day'} AS d FROM rates WHERE id = ${String(id)}`);
      expect(row!['d'], day).toBe('2026-03-01');
      expect(await changed(zone, 'rates', id, { status: 'off' })).toEqual([`reverse ${told}`]);
    }
    // Finer than its column keeps: the database rounds it to what stands there (SQLite keeps it, and posts it).
    expect(await changed(zone, 'rates', id, { per_unit: '1.00001', status: 'on' })).toEqual([`post ${told}`]);
    if (dialect !== 'sqlite') expect(await changed(zone, 'rates', id, { per_unit: '0.99999' })).toEqual([]);
    // A real change is given back and posted again.
    expect(await changed(zone, 'rates', id, { per_unit: '2.00' })).toEqual([`reverse ${told}`, `post ${told}`]);
  });

  it.skipIf(!available)('a statement lists a sale and a payment on the day they fell on at the venue, and in that day\'s period', async () => {
    await w.create('people', { name: 'Ann' });
    // Half past midnight on New Year's Day in Berlin, and on 1 March: UTC still reads the day before.
    await w.create('sales', { person_id: 1, sold_at: '2025-12-31T23:30:00.000Z', total: '100' });
    await w.create('payments', { person_id: 1, paid_at: '2026-02-28T23:30:00.000Z', amount: '40' });
    const { view, db } = w.target('sales');
    const read = (timezone: string) => readStatement({
      db,
      view,
      sources: { documents: { table: w.target('sales').table.id, via: 'person_id', date: 'sold_at', amount: 'total' }, payments: { table: w.target('payments').table.id, via: 'person_id', date: 'paid_at', amount: 'amount' } },
      clientKey: 1,
      period: 'year',
      today: '2026-09-25',
      timezone,
    });
    const berlin = await read('Europe/Berlin');
    expect(berlin.fields).toMatchObject({ openingBalance: '0', documentsTotal: '100', closingBalance: '60' });
    expect(berlin.collections.entries.map((entry) => [entry.date, entry.kind])).toEqual([
      ['2026-01-01', 'document'],
      ['2026-03-01', 'payment'],
    ]);
    // The same rows of a business in Portland: the sale is last year's, so the year opens with it.
    const portland = await read('America/Los_Angeles');
    expect(portland.fields).toMatchObject({ openingBalance: '100', documentsTotal: '0', closingBalance: '60' });
    expect(portland.collections.entries.map((entry) => [entry.date, entry.kind])).toEqual([['2026-02-28', 'payment']]);
  });

  it.skipIf(!available)('an automation that writes today writes the business\'s day', () => {
    const at = Date.parse('2026-02-28T23:30:00.000Z');
    expect(nowValueFor(w.target('days').table, 'day', at, 'Europe/Berlin')).toBe('2026-03-01');
    expect(nowValueFor(w.target('days').table, 'day', at, 'America/Los_Angeles')).toBe('2026-02-28');
  });
});
