// SPDX-License-Identifier: MIT
/**
 * A cancellation of several rows, crossed by another save of one of them
 * between the look at the rows and their turn: the refund goes by the row as
 * the save holds it, never by what was read before.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { paymentAttemptsRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';
import { DefaultQueryExecutor } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPayableSources } from '../src/payments/payables.js';
import { pickUpRefundNotes } from '../src/payments/refund-notes-sweep.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { trips } from './trips.helpers.js';
import { LEGS, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

/** What happens once, just before the next write of several rows begins its transaction: its rows are read by then. */
const between = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
/** The same, before the next save of one row: its request has read it by then. */
const alone = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  return {
    ...real,
    createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
      const service = real.createWriteService(...args);
      const inBatch = service.inBatch.bind(service);
      service.inBatch = async (target, batch) => {
        const run = between.run;
        between.run = null;
        await run?.();
        return inBatch(target, batch);
      };
      const transaction = service.transaction.bind(service);
      service.transaction = (async (...input: Parameters<typeof transaction>) => {
        const run = alone.run;
        alone.run = null;
        await run?.();
        return transaction(...input);
      }) as typeof service.transaction;
      const update = service.update.bind(service);
      service.update = async (input) => {
        const run = alone.run;
        alone.run = null;
        await run?.();
        return update(input);
      };
      return service;
    },
  };
});


const ORIGIN = 'https://shop.example.com';

function withStates(): Record<string, unknown> {
  const app = trips('column', true);
  const schema = app['requiredSchema'] as { tables: Record<string, unknown>[] };
  schema.tables.find((one) => one['ref'] === 'trips')!['states'] = { column: 'status', initial: 'booked', moves: { held: ['booked', 'cancelled'], booked: ['held', 'cancelled'], cancelled: ['booked'] } };
  return app;
}

describe.each(LEGS.flatMap(([dialect, available]) => [true, false].map((states) => [dialect, states, available] as const)))('a bulk cancellation crossed by another save — %s, states %s', (dialect, states, available) => {
  let s: WholeServer;
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const real = base.executeQuery;
  let own: MetaHandle;
  let n = 0;
  let token = '';
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
  beforeAll(async () => {
    if (!available) return;
    own = await META_ENGINES.find((one) => one.name === (states ? dialect : 'sqlite'))!.make();
    s = await wholeServer(dialect, states ? withStates() : trips('column', true), { meta: own.meta, env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
    await settingsRepo(s.meta).set('publicApi.enabled', true, { updatedBy: null });
    const definition = { path: '/trip', source: s.t('trips'), methods: ['GET', 'PATCH', 'BATCH'], select: ['id', 'number', 'status'], pagination: { default_limit: 20, max_limit: 200, order: 'id.desc' }, auth: { role: 'anon' }, rate_limit: { requests: 10000, window: '1m' }, response: { shape: 'object', envelope: 'data' }, writable: ['status'] };
    expect((await s.send('owner', 'PUT', `/api/v1/public-endpoints/${s.connectionId}/trip`, { definition: JSON.stringify(definition) })).statusCode).toBeLessThan(300);
    const made = await s.send('owner', 'POST', '/api/v1/public-keys', { name: 'Site', connectionId: s.connectionId, access: [{ ref: 'trip', methods: ['GET', 'PATCH', 'BATCH'] }] });
    token = (made.json() as { token: string }).token;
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
    const made = (await attempts.create({ provider: 'fakepay', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('trips'), rowKey: String(key) }, payableLabel: `T-${String(key)}`, amount: '80.00', currency: 'EUR', linkId: null, nonce: `cross-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
    await attempts.move(made.id, 'succeeded', { takenAmount: '80.00', takenCurrency: 'EUR', paymentRef: `pi_${String(key)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(made.id, 'recording', {});
    await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t('trip_payments')}:${String(key)}`, recordedAt: Date.now() });
    return { key, id: made.id };
  };
  const statusOf = async (key: number) => String((await s.rows(`select status from ${table('trips')} where id = ${String(key)}`))[0]?.['status']);
  const looked = async () => {
    const asked: unknown[] = [];
    const out = await pickUpRefundNotes({ meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }), enqueue: async (job: unknown) => void asked.push(job), notices: { meta: s.meta } } as never, { atStart: true });
    return { out, asked };
  };
  /** Whether the save itself had the refund asked for, or marked for a person. */
  const acted = async (id: string): Promise<boolean> =>
    (await paymentAttemptsRepo(s.meta).byId(id))!.problem !== null || (await s.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'payments.auto-refund').execute()).some((job) => JSON.stringify(job.payload).includes(id));
  const WAYS: Record<string, (key: number) => Promise<Reply>> = {
    'a bulk edit': (key) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('trips')}/bulk`, { action: 'update', ids: [key], values: { status: 'cancelled' } }),
    'a site’s batch': (key) => s.app.inject({ method: 'POST', url: '/api/v1/public/records/trip/batch', headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { rows: [{ id: key, status: 'cancelled' }] } }),
  };
  const NAMES = Object.keys(WAYS);

  it.skipIf(!available).each(NAMES)('nothing in between, %s: the refund is seen to', async (way) => {
    const { key, id } = await trip();
    const res = await WAYS[way]!(key);
    expect([res.statusCode, await statusOf(key)], res.body).toEqual([200, 'cancelled']);
    await vi.waitFor(async () => expect(await acted(id)).toBe(true), { timeout: 5000 });
  });

  it.skipIf(!available).each(NAMES)('nothing in between, from hold, %s: nothing is given back', async (way) => {
    const { key, id } = await trip('held');
    await WAYS[way]!(key);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect([await acted(id), (await looked()).asked]).toEqual([false, []]);
  });

  it.skipIf(!available).each(NAMES)('put on hold in between, from where a cancellation gives nothing back, %s: nothing is given back or owed', async (way) => {
    const { key, id } = await trip();
    between.run = async () => expect((await s.change('owner', 'trips', key, { status: 'held' })).statusCode).toBe(200);
    const res = await WAYS[way]!(key);
    expect([res.statusCode, await statusOf(key)], res.body).toEqual([200, 'cancelled']);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await acted(id), 'the save itself').toBe(false);
    const { out, asked } = await looked();
    expect([out, asked]).toEqual([{ asked: 0, person: 0, back: 0, waits: 0 }, []]);
  });

  it.skipIf(!available).each(NAMES)('booked again in between, so it is cancelled by %s: its note is written in the save', async (way) => {
    const { key, id } = await trip('cancelled');
    let noted = 0;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      if (/^insert into .adminium_refund_notes/i.test((args[0] as { sql: string }).sql)) noted += 1;
      return real.apply(this, args);
    };
    between.run = async () => expect((await s.change('owner', 'trips', key, { status: 'booked' })).statusCode).toBe(200);
    const res = await WAYS[way]!(key);
    expect([res.statusCode, await statusOf(key)], res.body).toEqual([200, 'cancelled']);
    let seen = false;
    for (let tries = 0; tries < 60 && !seen; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      seen = await acted(id);
    }
    base.executeQuery = real;
    expect({ seen, noted }).toEqual({ seen: true, noted: 1 });
  });
  it.skipIf(!available).each(['a change of the trip', 'a form with a payment beside it'])('put on hold and cancelled in between: a second cancellation, asked for while it was booked, gives nothing back — %s', async (door) => {
    const { key, id } = await trip();
    alone.run = async () => {
      expect((await s.change('owner', 'trips', key, { status: 'held' })).statusCode).toBe(200);
      expect((await s.change('owner', 'trips', key, { status: 'cancelled' })).statusCode).toBe(200);
    };
    const relation = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('trip_payments') && one.to.tableId === s.t('trips'))!.id;
    const beside = { values: { status: 'cancelled' }, children: { [relation]: [{ values: { amount: 1 } }] } };
    const res = door === 'a change of the trip' ? await s.change('owner', 'trips', key, { status: 'cancelled' }) : await s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${s.t('trips')}/${String(key)}`, beside);
    expect([res.statusCode, await statusOf(key), alone.run], res.body).toEqual([200, 'cancelled', null]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await acted(id), 'the save itself').toBe(false);
    const { out, asked } = await looked();
    expect([out, asked]).toEqual([{ asked: 0, person: 0, back: 0, waits: 0 }, []]);
  });

  it.skipIf(!available)('cancelled in between: asked for twice at the same moment, it is given back once', async () => {
    const { key, id } = await trip();
    alone.run = async () => expect((await s.change('owner', 'trips', key, { status: 'cancelled' })).statusCode).toBe(200);
    await s.change('owner', 'trips', key, { status: 'cancelled' });
    await vi.waitFor(async () => expect(await acted(id)).toBe(true), { timeout: 5000 });
    const jobs = (await s.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'payments.auto-refund').execute()).filter((job) => JSON.stringify(job.payload).includes(id));
    expect(jobs.length).toBe(1);
  });
});
