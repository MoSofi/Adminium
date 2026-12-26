// SPDX-License-Identifier: MIT
/**
 * Every way a record can be cancelled writes its refund down in its own save
 * and is refused where that cannot be written; an import, which writes down
 * what was, starts no refund and is not held up by it.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { paymentAttemptsRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips } from './trips.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

const ORIGIN = 'https://trips.example';

/** The trips app, with a note of a call that cancels its trip once it is done, and trips that move only as their states allow. */
function withCalls(): Record<string, unknown> {
  const app = trips('column', true);
  const schema = app['requiredSchema'] as { tables: Record<string, unknown>[] };
  schema.tables.find((one) => one['ref'] === 'trips')!['states'] = { column: 'status', initial: 'booked', moves: { held: ['booked', 'cancelled'], booked: ['held', 'cancelled'], cancelled: ['booked'] } };
  schema.tables.push({
    ref: 'calls',
    columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'trip_id', type: 'fk', references: 'trips' }, { ref: 'status', type: 'enum', enum: ['due', 'done'], default: 'due' }],
    states: { column: 'status', initial: 'due', moves: { due: ['done'] }, effects: [{ on: { to: 'done' }, via: 'trip_id', set: { status: 'cancelled' } }] },
  });
  return app;
}
type Reply = Awaited<ReturnType<WholeServer['send']>>;

describe.each(LEGS.flatMap(([dialect, available]) => [true, false].map((states) => [dialect, states, available] as const)))('a record cancelled by any door — %s, states %s', (dialect, states, available) => {
  let s: WholeServer;
  let own: MetaHandle;
  let token = '';
  let relation = '';
  let n = 0;
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const real = base.executeQuery;
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);

  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === (states ? dialect : 'sqlite'))!.make();
    s = await wholeServer(dialect, states ? withCalls() : trips('column', true), { meta: own.meta, env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
    await settingsRepo(s.meta).set('publicApi.enabled', true, { updatedBy: null });
    const definition = { path: '/trip', source: s.t('trips'), methods: ['GET', 'PATCH', 'BATCH'], select: ['id', 'number', 'status'], pagination: { default_limit: 20, max_limit: 200, order: 'id.desc' }, auth: { role: 'anon' }, rate_limit: { requests: 10000, window: '1m' }, response: { shape: 'object', envelope: 'data' }, writable: ['status'] };
    const put = await s.send('owner', 'PUT', `/api/v1/public-endpoints/${s.connectionId}/trip`, { definition: JSON.stringify(definition) });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const key = await s.send('owner', 'POST', '/api/v1/public-keys', { name: 'Site', connectionId: s.connectionId, access: [{ ref: 'trip', methods: ['GET', 'PATCH', 'BATCH'] }] });
    token = (key.json() as { token: string }).token;
    relation = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('trip_payments') && one.to.tableId === s.t('trips'))!.id;
  }, 180_000);
  afterAll(async () => {
    base.executeQuery = real;
    if (!available) return;
    await s.close();
    await own.destroy();
  });

  const trip = async (status = 'booked'): Promise<{ key: number; id: string }> => {
    n += 1;
    const key = 300 + n;
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T-${String(key)}', 80, 0, 80, 0, '${status}', 0)`);
    const attempts = paymentAttemptsRepo(s.meta);
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount: '80.00', currency: 'EUR', linkId: null, nonce: `door-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t('trip_payments')}:${String(key)}`, recordedAt: Date.now() });
    // Its row for the online payment is left out: a form that lists one is refused whole. This one was paid at the desk.
    await s.rows(`insert into ${table('trip_payments')} (id, trip_id, amount, method) values (${String(1000 + key)}, ${String(key)}, 0, 'transfer')`);
    if (states) await s.rows(`insert into ${table('calls')} (id, trip_id, status) values (${String(key)}, ${String(key)}, 'due')`);
    return { key, id: made.id };
  };
  const statusOf = async (key: number) => String((await s.rows(`select status from ${table('trips')} where id = ${String(key)}`))[0]?.['status']);
  const lying = async (key: number) => (await s.meta.db.selectFrom('adminium_refund_notes').selectAll().where('rowKey', '=', String(key)).execute()).length;
  const acted = async (id: string): Promise<boolean> =>
    (await paymentAttemptsRepo(s.meta).byId(id))!.problem !== null || (await s.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'payments.auto-refund').execute()).some((job) => JSON.stringify(job.payload).includes(id));
  /** Runs with every note counted, or refused as a store that is away refuses. */
  const watched = async <T>(refuse: boolean, run: () => Promise<T>): Promise<{ result: T; written: number }> => {
    let written = 0;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      if (/^insert into .adminium_refund_notes/i.test((args[0] as { sql: string }).sql)) {
        written += 1;
        if (refuse) return Promise.reject(new Error('the store is away'));
      }
      return real.apply(this, args);
    };
    try {
      return { result: await run(), written };
    } finally {
      base.executeQuery = real;
    }
  };
  const site = (method: 'PATCH' | 'POST', path: string, payload: unknown): Promise<Reply> => s.app.inject({ method, url: `/api/v1/public/records/trip${path}`, headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: payload as never });
  const cancelled = { status: 'cancelled' };
  const DOORS: Record<string, (key: number) => Promise<Reply>> = {
    'one save': (key) => s.change('owner', 'trips', key, cancelled),
    'a bulk edit': (key) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('trips')}/bulk`, { action: 'update', ids: [key], values: cancelled }),
    'a form with its rows': (key) => s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('trips')}/${String(key)}`, { values: cancelled, children: { [relation]: [{ key: { id: 1000 + key }, values: { paid_on: '2026-03-01' } }] } }),
    'a site': (key) => site('PATCH', `/${String(key)}`, { values: cancelled }),
    'another row’s move': (key) => s.change('owner', 'calls', key, { status: 'done' }),
    'a site’s batch': (key) => site('POST', '/batch', { rows: [{ id: key, ...cancelled }] }),
  };

  it.skipIf(!available).each(Object.keys(DOORS).filter((door) => states || door !== 'another row’s move'))('%s: written down, acted on, and gone', async (door) => {
    const { key, id } = await trip();
    const refused = await watched(true, () => DOORS[door]!(key));
    expect([refused.written > 0, await statusOf(key), await acted(id)], refused.result.body).toEqual([true, 'booked', false]);
    expect(refused.result.body).toContain('Try again');
    const { result, written } = await watched(false, () => DOORS[door]!(key));
    expect([result.statusCode < 300, written, await statusOf(key)], result.body).toEqual([true, 1, 'cancelled']);
    await vi.waitFor(async () => expect([await acted(id), await lying(key)]).toEqual([true, 0]), { timeout: 5000 });
  });

  // A move by its states is taken back by a move, never by an undo.
  it.skipIf(!available || states)('an undo that cancels again is written down too', async () => {
    const { key, id } = await trip('cancelled');
    const edited = await s.change('owner', 'trips', key, { status: 'booked' });
    const { undoToken } = edited.json() as { undoToken: string };
    const undo = () => s.send('owner', 'POST', `/api/v1/data/undo/${undoToken}`);
    const { result, written } = await watched(false, undo);
    expect([result.statusCode, await statusOf(key)], result.body).toEqual([200, 'cancelled']);
    // Whoever it is for, the look after the save finds it as the save left it: written down where it was acted on, and gone.
    await vi.waitFor(async () => expect([await acted(id), await lying(key)]).toEqual([written > 0, 0]), { timeout: 5000 });
  });

  it.skipIf(!available)('an import that cancels starts nothing', async () => {
    const { key, id } = await trip();
    const { written } = await watched(false, async () => {
      const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=trips.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: `id,status\n${String(key)},cancelled\n` });
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('trips'), mapping: { columns: ['id', 'status'].map((name) => ({ from: name, to: name })) }, options: { skipInvalid: true, mode: 'upsert', matchColumn: 'id' } });
      const run = await s.send('owner', 'POST', `/api/v1/imports/${(made.json() as { data: { import: { id: string } } }).data.import.id}/run`, {});
      expect(run.statusCode, run.body).toBe(202);
      await s.jobs({ except: ['payments.auto-refund'] });
    });
    expect([written, await statusOf(key), await acted(id), await lying(key)]).toEqual([0, 'cancelled', false, 0]);
  });
});
