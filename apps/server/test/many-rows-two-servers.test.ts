// SPDX-License-Identifier: MIT
/**
 * Two servers on one database. Each keeps the schema and its rules in memory;
 * neither is told of what the other does. So whatever one of them changes, the
 * other's next save must go by: a rule made, changed, switched off or taken
 * away, a list's values, a table read again, an update of the app. A save under
 * way when it changes goes by it within a second.
 *
 * And both saving many rows at the same moment leave the figures one alone
 * would: no number given twice, no total that misses the other's rows.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { packageTarball } from './app-bundle-helpers.js';
import { manyRowsManifest } from './many-rows.fixture.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type Dialect, type Reply, type WholeServer } from './whole-server.helpers.js';

type Rule = { op: string; tableName: string; columnName?: string; value: unknown; status?: string };

describe.each(LEGS)('two servers on one database — %s', (dialect: Dialect, available) => {
  let store: MetaHandle;
  let theirs: Awaited<ReturnType<MetaHandle['again']>>;
  let a: WholeServer;
  let b: Awaited<ReturnType<WholeServer['another']>>;
  let round: unknown;

  beforeAll(async () => {
    if (!available) return;
    store = await META_ENGINES.find((engine) => engine.name === dialect)!.make();
    a = await wholeServer(dialect, manyRowsManifest(), { meta: store.meta });
    theirs = await store.again();
    b = await a.another(theirs.meta);
    const year = (await a.make('owner', 'years', { name: '2027' })).json<{ data: { id: unknown } }>().data.id;
    round = (await a.make('owner', 'rounds', { year_id: year, name: 'First' })).json<{ data: { id: unknown } }>().data.id;
    // Both know the schema as it is before anything of it changes.
    expect(said(await bill(a.send, [{ name: 'Fee', price: '1' }]))).toBe('ok');
    expect(said(await bill(b.send, [{ name: 'Fee', price: '1' }]))).toBe('ok');
  }, 300_000);
  afterAll(async () => {
    await b?.close();
    await theirs?.close();
    await a?.close();
    await store?.destroy();
  });

  const bill = (send: WholeServer['send'], dues: Record<string, unknown>[], values: Record<string, unknown> = {}): Promise<Reply> =>
    send('owner', 'POST', `/api/v1/data/${a.connectionId}/${a.t('bills')}`, { values: { round_id: round, ...values }, children: { dues: dues.map((line) => ({ values: line })) } });

  /** The rules as the other server's remap screen saves them: all of them, with this one put, switched or left out. */
  const theyRule = async (rule: Rule, how: 'put' | 'out' = 'put'): Promise<void> => {
    const url = `/api/v1/connections/${a.connectionId}/overrides`;
    const now = (await store.meta.db.selectFrom('adminium_schema_overrides').selectAll().where('connectionId', '=', a.connectionId).execute()).map((row) => ({
      op: row.op,
      tableName: row.tableName,
      ...(row.columnName === null ? {} : { columnName: row.columnName }),
      value: typeof row.value === 'string' ? (JSON.parse(row.value) as unknown) : row.value,
      status: row.status,
    }));
    const others = now.filter((row) => !(row.op === rule.op && row.tableName === rule.tableName && row.columnName === rule.columnName));
    const res = await b.send('owner', 'PUT', url, { overrides: how === 'out' ? others : [...others, rule] });
    expect(res.statusCode, res.body).toBe(200);
  };

  it.runIf(available)('a rule the other made, changed, switched off, on and took away', async () => {
    const fee = () => bill(a.send, [{ name: 'Fee', price: '1' }, { name: 'Fee', price: '30' }]);
    const rule = (value: unknown, status?: string): Rule => ({ op: 'column.validation', tableName: a.t('dues'), columnName: 'price', value, ...(status === undefined ? {} : { status }) });
    await theyRule(rule({ max: 20 }));
    expect(said(await fee())).toBe('422 VALIDATION_FAILED');
    await theyRule(rule({ max: 40 }));
    expect(said(await fee())).toBe('ok');
    await theyRule(rule({ max: 25 }));
    expect(said(await fee())).toBe('422 VALIDATION_FAILED');
    await theyRule(rule({ max: 25 }, 'disabled'));
    expect(said(await fee())).toBe('ok');
    await theyRule(rule({ max: 25 }));
    expect(said(await fee())).toBe('422 VALIDATION_FAILED');
    await theyRule(rule({ max: 25 }), 'out');
    expect(said(await fee())).toBe('ok');
  });

  it.runIf(available)('a list whose values the other changed', async () => {
    const called = (name: string) => bill(a.send, [{ name: 'Fee', price: '1', left_out: name }]);
    const made = await b.send('owner', 'POST', '/api/v1/option-lists', { key: 'why-left', name: 'Why left out', items: [{ value: 'mistake', label: 'Mistake' }] });
    expect(made.statusCode, made.body).toBe(201);
    await theyRule({ op: 'column.options', tableName: a.t('dues'), columnName: 'left_out', value: { list: 'why-left' } });
    expect(said(await called('mistake'))).toBe('ok');
    expect(said(await called('gift'))).toBe('422 VALIDATION_FAILED');
    const changed = await b.send('owner', 'PATCH', '/api/v1/option-lists/why-left', { items: [{ value: 'mistake', label: 'Mistake' }, { value: 'gift', label: 'Gift' }] });
    expect(changed.statusCode, changed.body).toBe(200);
    expect(said(await called('gift'))).toBe('ok');
  });

  it.runIf(available)('a table the other read again', async () => {
    const name = a.t('dues');
    await sql.raw(`ALTER TABLE ${dialect === 'postgres' ? name : name.slice(name.lastIndexOf('.') + 1)} ADD COLUMN hint VARCHAR(40)`).execute((await b.manager.data(a.connectionId)).db);
    await runIntrospection({ manager: b.manager, meta: theirs.meta, connectionId: a.connectionId });
    const res = await bill(a.send, [{ name: 'Fee', price: '1', hint: 'new here' }]);
    expect(said(res)).toBe('ok');
    expect((await a.rows(`SELECT hint FROM ${dialect === 'postgres' ? name : name.slice(name.lastIndexOf('.') + 1)} WHERE hint IS NOT NULL`)).map((row) => row['hint'])).toEqual(['new here']);
  });

  it.runIf(available)('an update of the app the other put in', async () => {
    const next = manyRowsManifest() as { version: string; requiredSchema: { tables: { ref: string; columns: unknown[] }[] }; frontends: { side: string }[] };
    next.version = '0.2.0';
    next.requiredSchema.tables.find((table) => table.ref === 'dues')!.columns.push({ ref: 'extra', type: 'int', nullable: true });
    next.requiredSchema.tables.find((table) => table.ref === 'bills')!.columns.push({ ref: 'extras', type: 'int', nullable: true, rules: { rollup: { from: 'dues', via: 'bill_id', sum: 'extra' } } });
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(next), 'staff/index.html': '<!doctype html><html><body></body></html>' });
    const staged = await b.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: a.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
    expect(staged.statusCode, staged.body).toBe(200);
    const updated = await b.send('owner', 'POST', '/api/v1/apps/rounds/update', {});
    expect(updated.statusCode, updated.body).toBe(200);
    const res = await bill(a.send, [{ name: 'Fee', price: '1', extra: 3 }, { name: 'Fee', price: '1', extra: 4 }]);
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json<{ data: { extras: unknown } }>().data.extras).toBe(7);
  }, 180_000);

  // One SQLite file is one server's: two that write it at the same moment are not a thing there.
  it.runIf(available && dialect !== 'sqlite')('a rule the other makes while many rows are being saved is gone by within a second', async () => {
    const many = await bill(a.send, Array.from({ length: 1_000 }, () => ({ name: 'Fee', price: '1' })));
    const ids = many.json<{ data: { id: unknown } }>().data.id;
    const name = a.t('dues');
    const lines = (await a.rows(`SELECT id FROM ${dialect === 'postgres' ? name : name.slice(name.lastIndexOf('.') + 1)} WHERE bill_id = ${String(ids)} ORDER BY id`)).map((row) => String(row['id']));
    const saving = a.send('owner', 'POST', `/api/v1/data/${a.connectionId}/${name}/bulk`, { action: 'update', ids: lines, values: { price: '30' } }).then((res) => ({ res, at: Date.now() }));
    await new Promise((done) => setTimeout(done, 150));
    await theyRule({ op: 'column.validation', tableName: name, columnName: 'price', value: { max: 20 } });
    const ruled = Date.now();
    const { res, at } = await saving;
    const went = res.json<{ results: { ok: boolean }[] }>().results.map((one) => one.ok);
    // Saved up to one row, refused from there on: never back to the rule before.
    expect(went.lastIndexOf(true) < (went.includes(false) ? went.indexOf(false) : went.length)).toBe(true);
    // A machine quick enough to be done within that second has nothing left to refuse.
    if (at - ruled > 1_500) expect(went).toContain(false);
    await theyRule({ op: 'column.validation', tableName: name, columnName: 'price', value: { max: 20 } }, 'out');
  }, 180_000);

  it.runIf(available)('both saving into the same round at the same moment', async () => {
    const before = await a.rows(`SELECT COUNT(*) AS n FROM ${dialect === 'postgres' ? a.t('bills') : a.t('bills').slice(a.t('bills').lastIndexOf('.') + 1)}`);
    const saves = Array.from({ length: 8 }, (_, index) => () => bill(index % 2 === 0 ? a.send : b.send, Array.from({ length: 6 }, (_line, line) => ({ name: 'Fee', price: String(line + 1) }))));
    const answers: string[] = [];
    if (dialect === 'sqlite') for (const save of saves) answers.push(said(await save()));
    else answers.push(...(await Promise.all(saves.map((save) => save()))).map(said));
    expect(answers).toEqual(saves.map(() => 'ok'));
    const table = (ref: string) => (dialect === 'postgres' ? a.t(ref) : a.t(ref).slice(a.t(ref).lastIndexOf('.') + 1));
    const bills = await a.rows(`SELECT number, total FROM ${table('bills')} ORDER BY id`);
    expect(bills).toHaveLength(Number(before[0]!['n']) + 8);
    const numbers = bills.map((row) => Number(row['number'])).sort((x, y) => x - y);
    expect(new Set(numbers).size).toBe(numbers.length);
    const [stored] = await a.rows(`SELECT payers, total FROM ${table('rounds')} WHERE id = ${String(round)}`);
    const sum = bills.reduce((so, row) => so + Number(row['total'] ?? 0), 0);
    expect([Number(stored!['payers']), Number(stored!['total']).toFixed(2)]).toEqual([bills.length, sum.toFixed(2)]);
    const [year] = await a.rows(`SELECT total FROM ${table('years')}`);
    expect(Number(year!['total']).toFixed(2)).toBe(sum.toFixed(2));
  }, 180_000);
});
