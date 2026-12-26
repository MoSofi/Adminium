// SPDX-License-Identifier: MIT
/**
 * What goes back hangs on rows saved in the same form: it is worked out only
 * once they are in, after the record's own statement. A form that cancels and
 * lowers the fee at once reads "nothing" there and a sum at the end. A server
 * that stops right after that save leaves the sum to a person, never lost.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { paymentAttemptsRepo, refundsRepo, snapshotsRepo } from '@adminium/meta';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPayableSources } from '../src/payments/payables.js';
import { pickUpRefundNotes } from '../src/payments/refund-notes-sweep.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips } from './trips.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

/** Whether the server stops before the step after a save. */
const server = vi.hoisted(() => ({ stops: false }));
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    createRefundMoveWatch: (...args: Parameters<typeof real.createRefundMoveWatch>) => {
      const watch = real.createRefundMoveWatch(...args);
      return { onRecordEvent: async (event: Parameters<typeof watch.onRecordEvent>[0]) => (server.stops ? undefined : watch.onRecordEvent(event)) };
    },
  };
});

describe.each(LEGS)('a sum worked out from the rows of the same form — %s', (dialect, available) => {
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const real = base.executeQuery;
  let own: MetaHandle;
  let s: WholeServer;
  let relation = '';
  let n = 0;
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === dialect)!.make();
    s = await wholeServer(dialect, trips('column', false, true), { meta: own.meta });
    relation = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('trip_fees') && one.to.tableId === s.t('trips'))!.id;
  }, 180_000);
  afterAll(async () => {
    base.executeQuery = real;
    if (!available) return;
    await s.close();
    await own.destroy();
  });

  /** A trip of 80.00, all of it kept as the fee; paid online, or not. */
  const trip = async (online = true): Promise<{ key: number; id: string | null }> => {
    n += 1;
    const key = 300 + n;
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', 80, 0, 80, 80, 'booked', 0)`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key)}, ${String(key)}, 80)`);
    if (!online) return { key, id: null };
    const attempts = paymentAttemptsRepo(s.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount: '80.00', currency: 'EUR', linkId: null, nonce: `later-${dialect}-${String(key)}` } as never))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t('trip_payments')}:${String(key)}`, recordedAt: Date.now() });
    return { key, id: made.id };
  };
  /** The form: the trip to a state, its fee to an amount. The notes written meanwhile are counted. */
  const form = async (key: number, status: string, fee: number, stops = true): Promise<number> => {
    let written = 0;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      if (/^insert into .adminium_refund_notes/i.test((args[0] as { sql: string }).sql)) written += 1;
      return real.apply(this, args);
    };
    server.stops = stops;
    try {
      const res = await s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('trips')}/${String(key)}`, { values: { status }, children: { [relation]: [{ key: { id: key }, values: { amount: fee } }] } });
      expect(res.statusCode, res.body).toBe(200);
      return written;
    } finally {
      base.executeQuery = real;
      server.stops = false;
    }
  };
  const notes = async (key: number) => (await s.meta.db.selectFrom('adminium_refund_notes').selectAll().where('rowKey', '=', String(key)).execute()).map((one) => [one.verdict, one.amount]);
  const look = async () => {
    const queued: unknown[] = [];
    const out = await pickUpRefundNotes({ meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }), enqueue: async (job: unknown) => void queued.push(job), notices: { meta: s.meta } } as never, { atStart: true });
    return { out, queued };
  };

  it.skipIf(!available)('stopped right after the save: the sum is a person’s to give, and nothing is sent', async () => {
    const { key, id } = await trip();
    expect(await form(key, 'cancelled', 30)).toBe(1);
    expect(await notes(key)).toEqual([['later', null]]);
    expect(await look()).toMatchObject({ out: { asked: 0, person: 1 }, queued: [] });
    const attempt = (await paymentAttemptsRepo(s.meta).byId(id!))!;
    expect([attempt.problem?.code, Number(attempt.problem?.amount), await refundsRepo(s.meta).forAttempt(id!), await notes(key)]).toEqual(['REFUND_OWED', 50, [], []]);
  });

  it.skipIf(!available)('stopped, and nothing goes back in the end: the note goes, and nobody is told', async () => {
    const { key, id } = await trip();
    expect(await form(key, 'cancelled', 90)).toBe(1);
    expect(await look()).toMatchObject({ out: { asked: 0, person: 0, back: 1 }, queued: [] });
    expect([(await paymentAttemptsRepo(s.meta).byId(id!))!.problem, await notes(key)]).toEqual([null, []]);
  });

  it.skipIf(!available)('not stopped: the step after the save goes by the sum as it ended', async () => {
    const [gives, keeps] = [await trip(), await trip()];
    expect([await form(gives.key, 'cancelled', 30, false), await form(keeps.key, 'cancelled', 90, false)]).toEqual([1, 1]);
    await vi.waitFor(async () => expect([await notes(gives.key), await notes(keeps.key)]).toEqual([[], []]), { timeout: 5000 });
    const owed = async (id: string | null) => {
      const one = (await paymentAttemptsRepo(s.meta).byId(id!))!;
      return one.problem !== null || one.owedWaits.length > 0;
    };
    expect([await owed(gives.id), await owed(keeps.id)]).toEqual([true, false]);
  });

  it.skipIf(!available)('written down only for a move that gives money back, of a record paid online, whose sum reads nothing yet', async () => {
    const [held, desk, known] = [await trip(), await trip(false), await trip()];
    expect(await form(held.key, 'held', 30)).toBe(0);
    expect(await form(desk.key, 'cancelled', 30)).toBe(0);
    await s.rows(`update ${table('trips')} set fee = 60 where id = ${String(known.key)}`);
    await s.rows(`update ${table('trip_fees')} set amount = 60 where id = ${String(known.key)}`);
    expect(await form(known.key, 'cancelled', 60)).toBe(1);
    expect((await notes(known.key)).map(([verdict, amount]) => [verdict === 'later', Number(amount)])).toEqual([[false, 20]]);
  });
});
