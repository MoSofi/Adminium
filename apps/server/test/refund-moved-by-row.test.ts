// SPDX-License-Identifier: MIT
/**
 * A trip cancelled by the move of one of its fees (`states.effects`), or by a
 * new one (`moveOnCreate`): the trip is moved before its fees are added up,
 * and what goes back is what they come to by the end. The step after the save
 * goes by that sum, whoever hears of the trip is told that sum, and a server
 * that stops right after the save leaves it to a person.
 */
import { paymentAttemptsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPayableSources } from '../src/payments/payables.js';
import { pickUpRefundNotes } from '../src/payments/refund-notes-sweep.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips, type Doc } from './trips.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

/** Whether the server stops before the step after a save, and what is told of each row. */
const server = vi.hoisted(() => ({ stops: false, heard: [] as { table: string; before: Record<string, unknown>; after: Record<string, unknown> }[] }));
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    createRefundMoveWatch: (...args: Parameters<typeof real.createRefundMoveWatch>) => {
      const watch = real.createRefundMoveWatch(...args);
      return {
        onRecordEvent: async (event: Parameters<typeof watch.onRecordEvent>[0]) => {
          server.heard.push({ table: event.table.name, before: { ...event.before }, after: { ...event.after } });
          if (!server.stops) await watch.onRecordEvent(event);
        },
      };
    },
  };
});

/** Trips whose fees have states: a fee let go (or charged) cancels its trip, and the trip's fee is the total of those that `count`. */
function moving(count: string): Doc {
  const app = trips('column', false, true);
  const tables = (app['requiredSchema'] as { tables: { ref: string; columns: Doc[]; states?: Doc }[] }).tables;
  const [trip, fee] = [tables.find((one) => one.ref === 'trips')!, tables.find((one) => one.ref === 'trip_fees')!];
  trip.states = { column: 'status', initial: 'booked', moves: { booked: ['held', 'cancelled'], held: ['booked', 'cancelled'] } };
  (trip.columns.find((one) => one['ref'] === 'fee')!['rules'] as { rollup: Doc }).rollup['where'] = { column: 'status', eq: count };
  fee.columns.push({ ref: 'status', type: 'enum', enum: ['due', 'waived', 'charged'], default: 'due' });
  fee.states = { column: 'status', initial: 'due', moves: { due: ['waived', 'charged'] }, effects: ['waived', 'charged'].map((to) => ({ on: { to }, via: 'trip_id', set: { status: 'cancelled' } })) };
  return app;
}

/** Trips that a new fee cancels as it is made (`moveOnCreate`). */
function charging(): Doc {
  const app = trips('column', false, true);
  const tables = (app['requiredSchema'] as { tables: { ref: string; states?: Doc }[] }).tables;
  tables.find((one) => one.ref === 'trips')!.states = { column: 'status', initial: 'booked', moves: { booked: ['held', 'cancelled'], held: ['booked', 'cancelled'] }, children: { trip_fees: { via: 'trip_id', moveOnCreate: 'cancelled' } } };
  return app;
}

/** Each: what the trip's fee row is moved to (or another one is made), the row's amount, the trip's fee before and after. */
const CASES: [what: string, app: () => Doc, to: string, row: number, was: number, ends: number][] = [
  ['its fee is waived', () => moving('due'), 'waived', 80, 80, 0],
  ['its fee is charged', () => moving('charged'), 'charged', 80, 0, 80],
  ['another fee is made', charging, 'new', 30, 30, 50],
];

describe.each(LEGS.flatMap(([dialect, available]) => CASES.map(([what, ...how]) => [dialect, what, available, ...how] as const)))('a trip cancelled by the move of its fee — %s, %s', (dialect, _what, available, app, to, amount, was, ends) => {
  let own: MetaHandle;
  let s: WholeServer;
  let n = 0;
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === dialect)!.make();
    s = await wholeServer(dialect, app(), { meta: own.meta });
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await s.close();
    await own.destroy();
  });

  /** A trip of 80.00, all of it kept as the fee; paid online. */
  const trip = async (): Promise<{ key: number; id: string }> => {
    n += 1;
    const key = 300 + n;
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', 80, 0, 80, ${String(was)}, 'booked', 0)`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key * 100)}, ${String(key)}, ${String(amount)})`);
    const attempts = paymentAttemptsRepo(s.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount: '80.00', currency: 'EUR', linkId: null, nonce: `moved-${dialect}-${String(key)}` } as never))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t('trip_payments')}:${String(key)}`, recordedAt: Date.now() });
    return { key, id: made.id };
  };
  const notes = async (key: number) => (await s.meta.db.selectFrom('adminium_refund_notes').selectAll().where('rowKey', '=', String(key)).execute()).map((one) => [one.verdict, one.amount]);
  const look = async () => {
    const queued: unknown[] = [];
    const out = await pickUpRefundNotes({ meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }), enqueue: async (job: unknown) => void queued.push(job), notices: { meta: s.meta } } as never, { atStart: true });
    return { out, queued };
  };

  const cancel = async (key: number, door: string, stops: boolean) => {
    server.stops = stops;
    try {
      const base = `/api/v1/data/${s.connectionId}/${s.t('trip_fees')}`;
      const fee = key * 100;
      const res =
        to === 'new'
          ? await s.send('owner', 'POST', base, { values: { trip_id: key, ...(door === 'bulk' ? {} : { amount: 20 }) }, ...(door === 'bulk' ? { repeat: { column: 'amount', values: ['15', '5'] } } : {}) })
          : door === 'bulk'
            ? await s.send('owner', 'POST', `${base}/bulk`, { action: 'update', ids: [fee], values: { status: to } })
            : await s.send('owner', 'PATCH', `${base}/${String(fee)}`, { values: { status: to } });
      expect(res.statusCode, res.body).toBe(to === 'new' ? 201 : 200);
    } finally {
      server.stops = false;
    }
    const [row] = await s.rows(`select status, fee, to_return from ${table('trips')} where id = ${String(key)}`);
    expect([row!['status'], Number(row!['fee']), Number(row!['to_return'])]).toEqual(['cancelled', ends, 80 - ends]);
  };
  const problemOf = async (id: string) => {
    const one = (await paymentAttemptsRepo(s.meta).byId(id))!;
    return one.problem === null ? null : [one.problem.code, Number(one.problem.amount)];
  };

  it.skipIf(!available).each(['one', 'bulk'])('%s, not stopped: what is due by the end is given back, and everybody is told that sum', async (door) => {
    const { key, id } = await trip();
    server.heard.splice(0);
    await cancel(key, door, false);
    await vi.waitFor(async () => expect(await notes(key)).toEqual([]), { timeout: 5000 });
    const told = server.heard.filter((one) => one.table === 'trips_trips');
    // (A second fee finds the trip cancelled already.)
    expect(told.slice(0, 1).map((one) => [one.before['status'], one.after['status'], Number(one.after['fee']), Number(one.after['to_return'])])).toEqual([['booked', 'cancelled', ends, 80 - ends]]);
    const jobs = (await s.meta.db.selectFrom('adminium_jobs').selectAll().execute()).filter((one) => JSON.stringify(one.payload).includes(id));
    const owed = (await paymentAttemptsRepo(s.meta).byId(id))!.owedWaits.map((one) => Number(one.amount));
    expect({ asked: jobs.length, owed, problem: await problemOf(id) }).toEqual(ends < 80 ? { asked: 1, owed: [80 - ends], problem: null } : { asked: 0, owed: [], problem: null });
  });

  it.skipIf(!available).each(['one', 'bulk'])('%s, stopped: a person is told what is due by the end, or nobody is', async (door) => {
    const { key, id } = await trip();
    await cancel(key, door, true);
    expect(await notes(key)).toEqual([['later', null]]);
    expect((await look()).queued).toEqual([]);
    expect([await problemOf(id), await notes(key)]).toEqual([ends < 80 ? ['REFUND_OWED', 80 - ends] : null, []]);
  });
});
