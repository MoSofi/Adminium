// SPDX-License-Identifier: MIT
/**
 * What a save says it did: the row as it held it and as it left it. A
 * request that read the row before another save of it tells, logs and takes
 * back its own change alone, whichever door it came through.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { auditRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import type { Row } from '../src/crud/mask.js';
import { trips, type Doc } from './trips.helpers.js';
import { LEGS, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

type Told = { table: string; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
/** Every change as rules and emails hear it. */
const heard = vi.hoisted(() => [] as Told[]);
vi.mock('../src/payments/refund-moves.js', async (original) => {
  const real = await original<typeof import('../src/payments/refund-moves.js')>();
  return {
    ...real,
    createRefundMoveWatch: (...args: Parameters<typeof real.createRefundMoveWatch>) => {
      const watch = real.createRefundMoveWatch(...args);
      return {
        onRecordEvent: async (event: Parameters<typeof watch.onRecordEvent>[0]) => {
          heard.push({ table: event.table.name, action: event.action, before: event.before === null ? null : { ...event.before }, after: event.after === null ? null : { ...event.after } });
          await watch.onRecordEvent(event);
        },
      };
    },
  };
});

/** What happens once, just before the next write begins: its request has read the row by then. */
const between = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  const now = async (): Promise<void> => {
    const { run } = between;
    between.run = null;
    await run?.();
  };
  return {
    ...real,
    createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
      const service = real.createWriteService(...args);
      const { inBatch, transaction, update } = service;
      service.inBatch = (async (...input: Parameters<typeof inBatch>) => {
        await now();
        return inBatch.apply(service, input);
      }) as typeof inBatch;
      service.transaction = (async (...input: Parameters<typeof transaction>) => {
        await now();
        return transaction.apply(service, input);
      }) as typeof transaction;
      service.update = async (input) => {
        const { load } = input;
        // A site's request reads its row in here.
        if (load === undefined) await now();
        return update.call(service, load === undefined ? input : { ...input, load: async () => { const row = await load(); await now(); return row; } });
      };
      const remove = service.delete;
      service.delete = async (input) => {
        await now();
        return remove.call(service, input);
      };
      return service;
    },
  };
});

const ORIGIN = 'https://shop.example.com';

/** Trips whose fees move them: one let go cancels its trip, one charged archives it; and a trip's total is its number of days twice. */
function app(): Doc {
  const out = trips('column', false, true);
  const tables = (out['requiredSchema'] as { tables: { ref: string; columns: Doc[]; states?: Doc }[] }).tables;
  const [trip, fee] = [tables.find((one) => one.ref === 'trips')!, tables.find((one) => one.ref === 'trip_fees')!];
  (trip.columns.find((one) => one['ref'] === 'status')!['enum'] as string[]).push('archived');
  trip.states = { column: 'status', initial: 'booked', moves: { booked: ['held', 'cancelled'], held: ['booked', 'cancelled'], cancelled: ['archived'] } };
  (trip.columns.find((one) => one['ref'] === 'fee')!['rules'] as { rollup: Doc }).rollup['where'] = { column: 'status', eq: 'due' };
  fee.columns.push({ ref: 'status', type: 'enum', enum: ['due', 'waived', 'charged'], default: 'due' });
  fee.states = { column: 'status', initial: 'due', moves: { due: ['waived', 'charged'] }, effects: [{ on: { to: 'waived' }, via: 'trip_id', set: { status: 'cancelled' } }, { on: { to: 'charged' }, via: 'trip_id', set: { status: 'archived' } }] };
  return out;
}

describe.each(LEGS)('what a save says it did — %s', (dialect, available) => {
  let s: WholeServer;
  let n = 0;
  let token = '';
  const table = (ref: string) => (dialect === 'mysql' ? `\`trips_${ref}\`` : `"trips_${ref}"`);
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, app(), { env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
    await settingsRepo(s.meta).set('publicApi.enabled', true, { updatedBy: null });
    const definition = { path: '/payment', source: s.t('trip_payments'), methods: ['GET', 'PATCH', 'BATCH'], select: ['id', 'amount'], pagination: { default_limit: 20, max_limit: 200, order: 'id.desc' }, auth: { role: 'anon' }, rate_limit: { requests: 10000, window: '1m' }, response: { shape: 'object', envelope: 'data' }, writable: ['amount'] };
    const put = await s.send('owner', 'PUT', `/api/v1/public-endpoints/${s.connectionId}/payment`, { definition: JSON.stringify(definition) });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const made = await s.send('owner', 'POST', '/api/v1/public-keys', { name: 'Site', connectionId: s.connectionId, access: [{ ref: 'payment', methods: ['GET', 'PATCH', 'BATCH'] }] });
    token = (made.json() as { token: string }).token;
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });

  /** A trip with a payment of 10 and a fee of 80. */
  const trip = async (): Promise<{ key: number; payment: number; fee: number }> => {
    n += 1;
    const key = 3000 + n;
    await s.rows(`insert into ${table('trips')} (id, number, total, balance, paid, fee, status, to_return) values (${String(key)}, 'T', 80, 0, 80, 80, 'booked', 0)`);
    await s.rows(`insert into ${table('trip_payments')} (id, trip_id, amount) values (${String(key * 10)}, ${String(key)}, 10)`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(key * 100)}, ${String(key)}, 80)`);
    return { key, payment: key * 10, fee: key * 100 };
  };
  const url = (ref: string, key?: unknown) => `/api/v1/data/${s.connectionId}/${s.t(ref)}${key === undefined ? '' : `/${String(key)}`}`;
  const publicly = (method: 'PATCH' | 'POST', path: string, payload: Doc) => s.app.inject({ method, url: `/api/v1/public/${path}`, headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload });
  const relation = async (from: string) => parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t(from) && one.to.tableId === s.t('trips'))!.id;
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 300));
  const amounts = (ref: string, column: string) => heard.filter((one) => one.table === `trips_${ref}`).map((one) => [one.before?.[column], one.after?.[column]].map((value) => (value === undefined ? null : Number(value))));
  const stored = async (ref: string, key: number, column: string) => (await s.rows(`select ${column} from ${table(ref)} where id = ${String(key)}`))[0]?.[column];
  const logged = async (key: number) =>
    (await auditRepo(s.meta).list({ limit: 50 }))
      .filter((entry) => entry.action === 'record.update' && JSON.stringify(entry.entity).includes(`"id":${String(key)}`))
      .map((entry) => entry.changes as { before?: Record<string, unknown>; after?: Record<string, unknown> })
      .map((changes) => [Number(changes.before?.['amount']), Number(changes.after?.['amount'])]);
  const undo = (reply: Reply) => s.send('owner', 'POST', `/api/v1/data/undo/${String((reply.json() as { undoToken?: string }).undoToken)}`, {});

  const DOORS: Record<string, (key: number) => Promise<Reply>> = {
    'a person’s change': (key) => s.change('owner', 'trip_payments', key, { amount: 30 }),
    'one by one': (key) => s.send('owner', 'POST', `${url('trip_payments')}/one-by-one`, { ids: [key], values: { amount: 30 } }),
    'a bulk edit': (key) => s.send('owner', 'POST', `${url('trip_payments')}/bulk`, { action: 'update', ids: [key], values: { amount: 30 } }),
    'a site’s change': (key) => publicly('PATCH', `records/payment/${String(key)}`, { values: { amount: 30 } }),
    'a site’s batch': (key) => publicly('POST', 'records/payment/batch', { rows: [{ id: key, amount: 30 }] }),
  };

  it.skipIf(!available).each(Object.keys(DOORS))('an amount changed meanwhile, then by %s: each change is told from the amount it changed', async (door) => {
    const { payment } = await trip();
    heard.splice(0);
    between.run = async () => expect((await s.change('owner', 'trip_payments', payment, { amount: 20 })).statusCode).toBe(200);
    const res = await DOORS[door]!(payment);
    expect([res.statusCode, between.run], res.body).toEqual([200, null]);
    await quiet();
    expect([amounts('trip_payments', 'amount'), Number(await stored('trip_payments', payment, 'amount'))]).toEqual([[[10, 20], [20, 30]], 30]);
  });

  it.skipIf(!available).each(['a person’s change', 'one by one'])('the log of %s holds the amount it changed', async (door) => {
    const { payment } = await trip();
    between.run = () => s.change('owner', 'trip_payments', payment, { amount: 20 });
    expect((await DOORS[door]!(payment)).statusCode).toBe(200);
    expect((await logged(payment)).toSorted((a, b) => a[0]! - b[0]!)).toEqual([[10, 20], [20, 30]]);
  });

  it.skipIf(!available).each(['a person’s change', 'a bulk edit'])('%s taken back leaves what the other save made of the row', async (door) => {
    const { payment } = await trip();
    between.run = () => s.change('owner', 'trip_payments', payment, { amount: 20 });
    const undone = await undo(await DOORS[door]!(payment));
    expect([undone.statusCode, Number(await stored('trip_payments', payment, 'amount'))], undone.body).toEqual([200, 20]);
  });

  it.skipIf(!available)('a row removed is told of, and brought back, as it was when it went', async () => {
    const { payment } = await trip();
    heard.splice(0);
    between.run = () => s.change('owner', 'trip_payments', payment, { amount: 20 });
    const gone = await s.send('owner', 'DELETE', `${url('trip_payments', payment)}?confirm=true`, undefined as never);
    expect([gone.statusCode, between.run], gone.body).toEqual([200, null]);
    await quiet();
    const [entry] = (await auditRepo(s.meta).list({ limit: 5 })).filter((one) => one.action === 'record.delete');
    expect(Number((entry!.changes as { before: Row }).before['amount'])).toBe(20);
    const undone = await undo(gone);
    expect([undone.statusCode, Number(await stored('trip_payments', payment, 'amount'))], undone.body).toEqual([200, 20]);
  });

  it.skipIf(!available)('a form that changes only the rows under a record tells of the record as it stood by then, with the total it leaves', async () => {
    const { key, fee } = await trip();
    heard.splice(0);
    between.run = () => s.change('owner', 'trips', key, { number: 'M' });
    const res = await s.send('owner', 'PATCH', url('trips', key), { values: {}, children: { [await relation('trip_fees')]: [{ key: { id: fee }, values: { amount: 50 } }] } });
    expect([res.statusCode, between.run], res.body).toEqual([200, null]);
    await quiet();
    const told = heard.filter((one) => one.table === 'trips_trips').map((one) => [one.before!['number'], one.after!['number'], Number(one.before!['fee']), Number(one.after!['fee'])]);
    expect(told.at(-1)).toEqual(['M', 'M', 80, 50]);
    expect(Number((res.json() as { data: Record<string, unknown> }).data['fee'])).toBe(50);
  });

  it.skipIf(!available)('a record moved twice in one save: each move is told with the total the save ends with, the second from where the first left it', async () => {
    const { key, fee } = await trip();
    await s.rows(`update ${table('trip_fees')} set amount = 50 where id = ${String(fee)}`);
    await s.rows(`insert into ${table('trip_fees')} (id, trip_id, amount) values (${String(fee + 1)}, ${String(key)}, 30)`);
    heard.splice(0);
    const res = await s.send('owner', 'PATCH', url('trips', key), { values: { number: 'N' }, children: { [await relation('trip_fees')]: [{ key: { id: fee }, values: { status: 'waived' } }, { key: { id: fee + 1 }, values: { status: 'charged' } }] } });
    expect(res.statusCode, res.body).toBe(200);
    await quiet();
    const moves = heard.filter((one) => one.table === 'trips_trips' && one.before!['status'] !== one.after!['status'] && one.before!['number'] === one.after!['number']);
    expect(moves.map((one) => [one.before!['status'], one.after!['status'], Number(one.after!['fee']), Number(one.after!['to_return'])])).toEqual([
      ['booked', 'cancelled', 0, 80],
      ['cancelled', 'archived', 0, 0],
    ]);
    expect(moves[1]!.before).toEqual(moves[0]!.after);
  });

  it.skipIf(!available).each([...Object.keys(DOORS), 'a form', 'a delete'])('a row removed meanwhile, then written by %s: the save says so, and nobody hears of a change', async (door) => {
    const { key, payment, fee } = await trip();
    heard.splice(0);
    const since = (await auditRepo(s.meta).list({ limit: 1 }))[0]?.id;
    between.run = async () => {
      await s.rows(`delete from ${table('trip_payments')} where id = ${String(payment)}`);
      if (door !== 'a form') return;
      await s.rows(`delete from ${table('trip_fees')} where id = ${String(fee)}`);
      await s.rows(`delete from ${table('trips')} where id = ${String(key)}`);
    };
    const res =
      door === 'a form'
        ? await s.send('owner', 'PATCH', url('trips', key), { values: { number: 'F' }, children: { [await relation('trip_fees')]: [{ key: { id: fee }, values: { amount: 30 } }] } })
        : door === 'a delete'
          ? await s.send('owner', 'DELETE', `${url('trip_payments', payment)}?confirm=true`, undefined as never)
          : await DOORS[door]!(payment);
    const reply = res.json() as { results?: { ok: boolean; error?: unknown }[] };
    // A write of many rows answers for each of them.
    if (door === 'one by one' || door === 'a bulk edit') expect([res.statusCode, reply.results!.map((one) => one.ok)], res.body).toEqual([200, [false]]);
    else expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
    await quiet();
    expect(heard.filter((one) => one.table === 'trips_trip_payments' || one.before?.['number'] !== one.after?.['number'])).toEqual([]);
    const entries = await auditRepo(s.meta).list({ limit: 20 });
    const at = entries.findIndex((entry) => entry.id === since);
    expect(entries.slice(0, at < 0 ? entries.length : at).filter((entry) => entry.action === 'record.update' || entry.action === 'record.delete')).toEqual([]);
  });

  it.skipIf(!available)('a record made with rows under it is told of with the total they come to', async () => {
    const res = await s.send('owner', 'POST', url('trips'), { values: { number: 'New', status: 'booked' }, children: { [await relation('trip_fees')]: [{ values: { amount: 50 } }] } });
    expect(res.statusCode, res.body).toBe(201);
    const [entry] = (await auditRepo(s.meta).list({ limit: 5 })).filter((one) => one.action === 'record.create');
    expect([Number((res.json() as { data: Row }).data['fee']), Number((entry!.changes as { after: Row }).after['fee'])]).toEqual([50, 50]);
  });
});

describe.each(LEGS)('a table no app made, whose key is a word — %s', (dialect, available) => {
  let s: WholeServer;
  let at = '';
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, trips('column', false, true));
    const text = dialect === 'mysql' ? 'varchar(40)' : 'text';
    await s.rows(`create table plain (code ${text} not null primary key, note ${text})`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    const model = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
    at = `/api/v1/data/${s.connectionId}/${model.tables.find((one) => one.name === 'plain')!.id}`;
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });

  it.skipIf(!available)('a change of the key itself is answered, told and logged as the row now is, and can be taken back', async () => {
    await s.rows(`insert into plain (code, note) values ('p1', 'one')`);
    heard.splice(0);
    const res = await s.send('owner', 'PATCH', `${at}/p1`, { values: { code: 'q1', note: 'moved' } });
    expect([res.statusCode, (res.json() as { data: Row }).data], res.body).toEqual([200, { code: 'q1', note: 'moved' }]);
    expect(heard.map((one) => [one.before, one.after])).toEqual([[{ code: 'p1', note: 'one' }, { code: 'q1', note: 'moved' }]]);
    const [entry] = (await auditRepo(s.meta).list({ limit: 5 })).filter((one) => one.action === 'record.update');
    expect((entry!.changes as { after: Row }).after).toMatchObject({ code: 'q1', note: 'moved' });
    const undone = await s.send('owner', 'POST', `/api/v1/data/undo/${String((res.json() as { undoToken: string }).undoToken)}`, {});
    expect([undone.statusCode, await s.rows('select code, note from plain')], undone.body).toEqual([200, [{ code: 'p1', note: 'one' }]]);
  });
});
