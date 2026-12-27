// SPDX-License-Identifier: MIT
/**
 * Several fees let go in one request, each cancelling its trip: every trip is
 * told of once with the sum it ends with and given back once, and a long list
 * written row by row costs each row the same.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { paymentAttemptsRepo, snapshotsRepo } from '@adminium/meta';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPayableSources } from '../src/payments/payables.js';
import { registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips, type Doc } from './trips.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

/** What is told of each row. */
const server = vi.hoisted(() => ({ heard: [] as { table: string; before: Record<string, unknown>; after: Record<string, unknown> }[] }));
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    createRefundMoveWatch: (...args: Parameters<typeof real.createRefundMoveWatch>) => {
      const watch = real.createRefundMoveWatch(...args);
      return {
        onRecordEvent: async (event: Parameters<typeof watch.onRecordEvent>[0]) => {
          server.heard.push({ table: event.table.name, before: { ...event.before }, after: { ...event.after } });
          await watch.onRecordEvent(event);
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

describe.each(LEGS)('trips moved by many fees — %s', (dialect, available) => {
  let own: MetaHandle;
  let s: WholeServer;
  let n = 0;
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === dialect)!.make();
    s = await wholeServer(dialect, moving('due'), { meta: own.meta });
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
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', 80, 0, 80, 80, 'booked', 0)`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key * 100)}, ${String(key)}, 80)`);
    const attempts = paymentAttemptsRepo(s.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount: '80.00', currency: 'EUR', linkId: null, nonce: `moved-${dialect}-${String(key)}` } as never))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t('trip_payments')}:${String(key)}`, recordedAt: Date.now() });
    return { key, id: made.id };
  };
  const notes = async (key: number) => (await s.meta.db.selectFrom('adminium_refund_notes').selectAll().where('rowKey', '=', String(key)).execute()).map((one) => [one.verdict, one.amount]);
  const fees = () => `/api/v1/data/${s.connectionId}/${s.t('trip_fees')}`;
  const toldOf = (key: number) => server.heard.filter((one) => one.table === 'trips_trips' && Number(one.after['id']) === key).map((one) => [one.before['status'], one.after['status'], Number(one.after['fee']), Number(one.after['to_return'])]);
  const owedOf = async (id: string) => (await paymentAttemptsRepo(s.meta).byId(id))!.owedWaits.map((one) => Number(one.amount));
  const settled = () => new Promise((resolve) => setTimeout(resolve, 400));

  it.skipIf(!available)('two fees of one trip let go in one bulk edit: told once with the last sum, and given back once', async () => {
    const { key, id } = await trip();
    await s.rows(`update ${table('trip_fees')} set amount = 50 where trip_id = ${String(key)}`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key * 100 + 1)}, ${String(key)}, 30)`);
    server.heard.splice(0);
    const res = await s.send('owner', 'POST', `${fees()}/bulk`, { action: 'update', ids: [key * 100, key * 100 + 1], values: { status: 'waived' } });
    expect(res.statusCode, res.body).toBe(200);
    await settled();
    expect([toldOf(key)[0], await owedOf(id), await notes(key)]).toEqual([['booked', 'cancelled', 0, 80], [80], []]);
  });

  it.skipIf(!available)('fees of two trips let go in one bulk edit: each trip is told of with its own sum', async () => {
    const [a, b] = [await trip(), await trip()];
    server.heard.splice(0);
    const res = await s.send('owner', 'POST', `${fees()}/bulk`, { action: 'update', ids: [a.key * 100, b.key * 100], values: { status: 'waived' } });
    expect(res.statusCode, res.body).toBe(200);
    await settled();
    expect([toldOf(a.key), toldOf(b.key), await owedOf(a.id), await owedOf(b.id)]).toEqual([[['booked', 'cancelled', 0, 80]], [['booked', 'cancelled', 0, 80]], [80], [80]]);
  });

  /** Statements that read one trip by its key. */
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const reads = async (run: () => Promise<unknown>): Promise<number> => {
    const real = base.executeQuery;
    let many = 0;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      const { sql } = args[0] as { sql: string };
      if (/^select /i.test(sql) && sql.includes('trips_trips')) many += 1;
      return real.apply(this, args);
    };
    try {
      await run();
    } finally {
      base.executeQuery = real;
    }
    return many;
  };
  const several = async (many: number): Promise<number[]> => {
    const keys: number[] = [];
    for (let i = 0; i < many; i += 1) keys.push((await trip()).key);
    return keys;
  };
  const oneByOne = async (keys: number[]) => {
    const res = await s.send('owner', 'POST', `${fees()}/one-by-one`, { ids: keys.map((key) => key * 100), values: { status: 'waived' } });
    expect((res.json() as { data?: { results?: { ok: boolean }[] } }).data?.results?.every((one) => one.ok) ?? true, res.body.slice(0, 300)).toBe(true);
  };
  it.skipIf(!available)('rows written one by one: a row’s write reads no trip an earlier row’s write moved', async () => {
    const [few, more] = [await several(10), await several(40)];
    const [small, large] = [await reads(() => oneByOne(few)), await reads(() => oneByOne(more))];
    // Four times the rows, four times the reads and a little.
    expect(large).toBeLessThanOrEqual(small * 5);
  }, 180_000);

  /** What the service is asked to give back of a payment, once every job for it has run. */
  const sentFor = async (id: string): Promise<string[]> => {
    const sent: string[] = [];
    const provider = {
      refund: async (input: { paymentRef: string; amount: string; currency: string }) => {
        sent.push(input.amount);
        return { ok: true, ref: `re_${String(sent.length)}_${input.paymentRef}`, paymentRef: input.paymentRef, status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null };
      },
    };
    const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
    registerAutoRefundHandler({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, { meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }), providerFor: async () => ({ ok: true, provider }) as never, enqueue: async () => undefined, notices: { meta: s.meta } } as never);
    const jobs = (await s.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.auto-refund').execute()).filter((one) => JSON.stringify(one.payload).includes(id));
    for (const job of jobs) await handlers['payments.auto-refund']!(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload, { attempt: 1, maxAttempts: 20 }).catch((error: Error) => sent.push(`threw ${error.message}`));
    return [`jobs ${String(jobs.length)}`, ...sent];
  };
  it.skipIf(!available).each([['all of it', 0, '80.00'], ['a part of it', 50, '30.00']] as const)('a form of the trip that lets a fee go, so the trip is cancelled by it: %s is given back once, whoever tells of the move', async (_what, stays, due) => {
    const { key, id } = await trip();
    await s.rows(`insert into ${table('trip_payments')} (id, trip_id, amount, method, payment_ref) values (${String(key * 10)}, ${String(key)}, 80, 'online', '${id}')`);
    if (stays > 0) {
      await s.rows(`update ${table('trip_fees')} set amount = ${String(80 - stays)} where trip_id = ${String(key)}`);
      await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key * 100 + 1)}, ${String(key)}, ${String(stays)})`);
    }
    const relation = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('trip_fees') && one.to.tableId === s.t('trips'))!.id;
    server.heard.splice(0);
    const res = await s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('trips')}/${String(key)}`, { values: { number: 'N' }, children: { [relation]: [{ key: { id: key * 100 }, values: { status: 'waived' } }, ...(stays > 0 ? [{ key: { id: key * 100 + 1 }, values: { amount: stays } }] : [])] } });
    expect(res.statusCode, res.body).toBe(200);
    await settled();
    const sent = await sentFor(id);
    expect(sent.slice(1)).toEqual([due]);
  });
});
