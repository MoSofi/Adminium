// SPDX-License-Identifier: MIT
/**
 * A save of a trip that read it before others saved it too, through every
 * door: what goes back is what this save itself did to the trip, as it held
 * it and as it left it. A move somebody else made in between is told once,
 * by the save that made it.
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

/** What happens once, right after a save of one trip is kept and before that save reads its row again. */
const late = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null, wrote: false }));
vi.mock('../src/crud/records.js', async (original) => {
  const real = await original<typeof import('../src/crud/records.js')>();
  return {
    ...real,
    fetchByPk: async (...args: Parameters<typeof real.fetchByPk>) => {
      if (late.run !== null && late.wrote && !args[0].isTransaction) {
        const { run } = late;
        late.run = null;
        await run();
      }
      return real.fetchByPk(...args);
    },
  };
});

/** Every change the step after a save hears, as rules and emails hear it. */
const heard = vi.hoisted(() => [] as { table: string; before: Record<string, unknown>; after: Record<string, unknown> }[]);
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    createRefundMoveWatch: (...args: Parameters<typeof real.createRefundMoveWatch>) => {
      const watch = real.createRefundMoveWatch(...args);
      return {
        onRecordEvent: async (event: Parameters<typeof watch.onRecordEvent>[0]) => {
          heard.push({ table: event.table.name, before: { ...event.before }, after: { ...event.after } });
          await watch.onRecordEvent(event);
        },
      };
    },
  };
});

/** What happens once, before the next save of one row: its request has read it by then. */
const alone = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  return {
    ...real,
    createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
      const service = real.createWriteService(...args);
      const transaction = service.transaction.bind(service);
      service.transaction = (async (...input: Parameters<typeof transaction>) => {
        const run = alone.run;
        alone.run = null;
        await run?.();
        return transaction(...input);
      }) as typeof service.transaction;
      const update = service.update.bind(service);
      service.update = async (input) => {
        const { load } = input;
        const now = async (): Promise<void> => {
          const run = alone.run;
          alone.run = null;
          await run?.();
        };
        // A site's request reads its row in here.
        if (load === undefined) await now();
        return update(load === undefined ? input : { ...input, load: async () => { const row = await load(); await now(); return row; } });
      };
      return service;
    },
  };
});

const ORIGIN = 'https://shop.example.com';

/** The trips, and a desk that may cancel one but give no money back. */
function withDesk(): Record<string, unknown> {
  return { ...trips('column', true), roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@trips:read', 'table:@trips:update'] }] };
}

function withStates(): Record<string, unknown> {
  const app = withDesk();
  const schema = app['requiredSchema'] as { tables: Record<string, unknown>[] };
  schema.tables.find((one) => one['ref'] === 'trips')!['states'] = { column: 'status', initial: 'booked', moves: { held: ['booked', 'cancelled'], booked: ['held', 'cancelled'], cancelled: ['booked'] } };
  return app;
}

describe.each(LEGS.flatMap(([dialect, available]) => [true, false].map((states) => [dialect, states, available] as const)))('a trip saved by several at once — %s, states %s', (dialect, states, available) => {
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
    s = await wholeServer(dialect, states ? withStates() : withDesk(), { meta: own.meta, people: { desk: ['desk'] }, env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
    await settingsRepo(s.meta).set('publicApi.enabled', true, { updatedBy: null });
    const definition = { path: '/trip', source: s.t('trips'), methods: ['GET', 'PATCH', 'BATCH'], select: ['id', 'number', 'status'], pagination: { default_limit: 20, max_limit: 200, order: 'id.desc' }, auth: { role: 'anon' }, rate_limit: { requests: 10000, window: '1m' }, response: { shape: 'object', envelope: 'data' }, writable: ['status', 'number'] };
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
  const url = (key: unknown, ref = 'trips') => `/api/v1/data/${s.connectionId}/${s.t(ref)}/${String(key)}`;
  const relation = async () => parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('trip_payments') && one.to.tableId === s.t('trips'))!.id;
  const site = { authorization: '', origin: ORIGIN };
  const publicly = (key: number, values: Record<string, unknown>) => s.app.inject({ method: 'PATCH', url: `/api/v1/public/records/trip/${String(key)}`, headers: { ...site, authorization: `Bearer ${token}` }, payload: { values } });
  const list = () => `/api/v1/data/${s.connectionId}/${s.t('trips')}`;
  const CANCEL: Record<string, (key: number) => Promise<Reply>> = {
    'a person’s change': (key) => s.change('owner', 'trips', key, { status: 'cancelled' }),
    'a form with a payment beside it': async (key) => s.send('owner', 'PATCH', url(key), { values: { status: 'cancelled' }, children: { [await relation()]: [{ values: { amount: 1 } }] } }),
    'one by one': (key) => s.send('owner', 'POST', `${list()}/one-by-one`, { ids: [key], values: { status: 'cancelled' } }),
    'a site’s change': (key) => publicly(key, { status: 'cancelled' }),
  };
  /** A change of the trip's number alone. */
  const NAMED: Record<string, (key: number) => Promise<Reply>> = {
    'a person’s change': (key) => s.change('owner', 'trips', key, { number: `N-${String(key)}` }),
    'a form with a payment beside it': async (key) => s.send('owner', 'PATCH', url(key), { values: { number: `N-${String(key)}` }, children: { [await relation()]: [{ values: { amount: 1 } }] } }),
    'one by one': (key) => s.send('owner', 'POST', `${list()}/one-by-one`, { ids: [key], values: { number: `N-${String(key)}` } }),
    'a site’s change': (key) => publicly(key, { number: `N-${String(key)}` }),
  };
  const move = async (key: number, ...to: string[]) => {
    for (const status of to) expect((await s.change('owner', 'trips', key, { status })).statusCode).toBe(200);
  };
  const jobsFor = async (id: string) => (await s.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'payments.auto-refund').execute()).filter((job) => JSON.stringify(job.payload).includes(id)).length;
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 400));

  it.skipIf(!available).each(Object.keys(CANCEL))('read while booked, put on hold and cancelled meanwhile, cancelled by %s: nothing goes back', async (door) => {
    const { key, id } = await trip();
    alone.run = () => move(key, 'held', 'cancelled');
    const res = await CANCEL[door]!(key);
    expect([res.statusCode, await statusOf(key), alone.run], res.body).toEqual([200, 'cancelled', null]);
    await quiet();
    expect([await acted(id), (await looked()).asked]).toEqual([false, []]);
  });

  it.skipIf(!available).each(Object.keys(CANCEL))('read while cancelled, booked again meanwhile, cancelled by %s: it goes back, once', async (door) => {
    const { key, id } = await trip('cancelled');
    alone.run = () => move(key, 'booked');
    const res = await CANCEL[door]!(key);
    expect([res.statusCode, await statusOf(key), alone.run], res.body).toEqual([200, 'cancelled', null]);
    await quiet();
    expect([await acted(id), await jobsFor(id), (await looked()).asked]).toEqual([true, 1, []]);
  });

  it.skipIf(!available).each(Object.keys(NAMED))('another column changed by %s, read while booked; put on hold and cancelled meanwhile: nothing goes back', async (door) => {
    const { key, id } = await trip();
    alone.run = () => move(key, 'held', 'cancelled');
    heard.splice(0);
    const res = await NAMED[door]!(key);
    expect([res.statusCode, await statusOf(key), alone.run], res.body).toEqual([200, 'cancelled', null]);
    await quiet();
    const told = heard.filter((one) => one.table === 'trips_trips').map((one) => `${String(one.before['status'])}>${String(one.after['status'])}`);
    expect({ acted: await acted(id), told }).toEqual({ acted: false, told: ['booked>held', 'held>cancelled', 'cancelled>cancelled'] });
  });

  it.skipIf(!available)('another column changed, read while booked; cancelled meanwhile with all of it due: it goes back once, asked for by the cancellation', async () => {
    const { key, id } = await trip();
    alone.run = () => move(key, 'cancelled');
    expect((await NAMED['a person’s change']!(key)).statusCode).toBe(200);
    await quiet();
    expect([await acted(id), await jobsFor(id), (await looked()).asked]).toEqual([true, 1, []]);
  });

  it.skipIf(!available)('cancelled by somebody who may give nothing back, while one who may saves its number: it waits for a person', async () => {
    const { key, id } = await trip();
    alone.run = async () => expect((await s.change('desk', 'trips', key, { status: 'cancelled' })).statusCode).toBe(200);
    const res = await NAMED['a person’s change']!(key);
    expect([res.statusCode, await statusOf(key), alone.run], res.body).toEqual([200, 'cancelled', null]);
    await quiet();
    expect([(await paymentAttemptsRepo(s.meta).byId(id))!.problem?.code, await jobsFor(id)]).toEqual(['REFUND_OWED', 0]);
  });

  it.skipIf(!available).each([
    ['its number changed', { number: 'N' }],
    ['put on hold', { status: 'held' }],
  ] as const)('%s; put on hold and cancelled by others before that save reads its row again: nothing goes back', async (what, values) => {
    const { key, id } = await trip();
    heard.splice(0);
    late.wrote = false;
    late.run = () => move(key, ...(what === 'put on hold' ? ['cancelled'] : ['held', 'cancelled']));
    base.executeQuery = async function (this: unknown, ...args: unknown[]) {
      const out = await (real.apply(this, args) as Promise<unknown>);
      if (/^update .*trips_trips/i.test((args[0] as { sql: string }).sql)) late.wrote = true;
      return out;
    };
    const res = await s.change('owner', 'trips', key, values);
    base.executeQuery = real;
    // (A save that reads its row before it lets go of it leaves nobody in between: they come after it.)
    const after = late.run;
    late.run = null;
    await after?.();
    expect([res.statusCode, await statusOf(key)], res.body).toEqual([200, 'cancelled']);
    await quiet();
    const told = heard.filter((one) => one.table === 'trips_trips').map((one) => `${String(one.before['status'])}>${String(one.after['status'])}`);
    expect({ acted: await acted(id), told: told.toSorted() }).toEqual({ acted: false, told: what === 'put on hold' ? ['booked>held', 'held>cancelled'] : ['booked>booked', 'booked>held', 'held>cancelled'] });
  });
});
