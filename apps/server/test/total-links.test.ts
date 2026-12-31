// SPDX-License-Identifier: MIT
/**
 * A total is added up over a link, and the link has an index: made with the
 * table at an install, and afterwards on a table that is there without one.
 * Until it has one, a save of many rows settles each row by itself, as before.
 */
import { DefaultQueryExecutor } from 'kysely';
import type { DatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { linkIndex } from '../src/crud/column-rules.js';
import { TOTAL_LINKS_AGAIN_MS, TOTAL_LINKS_JOB, indexTotalLinks, totalLinksJob } from '../src/retention/total-links.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { manyRowsManifest } from './many-rows.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).PERCENT_BY_FLOOR }));

/** The child tables of the fixture's totals, with the links they are added up over. */
const LINKS = [
  ['dues', 'payer_id'],
  ['rounds', 'year_id'],
  ['bills', 'round_id'],
  ['dues', 'bill_id'],
  ['payments', 'bill_id'],
  ['takings', 'box_id'],
  ['takings', 'trip_id'],
] as const;

describe.each(LEGS)('an index on each link a total goes over — %s', (dialect: Dialect, available) => {
  let s: WholeServer;
  beforeAll(async () => {
    if (available) s = await wholeServer(dialect, manyRowsManifest());
  }, 300_000);
  afterAll(async () => s?.close());

  const bare = (ref: string) => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const without = async (): Promise<string[]> => {
    const model = (await snapshotsRepo(s.meta).latest(s.connectionId))!.schema as DatabaseModel;
    return LINKS.filter(([ref, via]) => linkIndex(model.tables.find((table) => table.id === s.t(ref)) as never, via) === undefined).map(([ref, via]) => `${ref}.${via}`);
  };
  const round = (bills: number) =>
    s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rounds')}`, { values: { name: 'R' }, children: { bills: Array.from({ length: bills }, (_, n) => ({ values: { fee: '1' }, children: { dues: [{ values: { name: 'Fee', price: String(n + 1) } }] } })) } });
  /** The statements that put several bills right at once. */
  const togetherIn = async (work: () => Promise<unknown>): Promise<number> => {
    const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
    const plainly = base.executeQuery;
    let found = 0;
    base.executeQuery = function (this: unknown, ...args: unknown[]) {
      const text = (args[0] as { sql: string }).sql;
      if (/^update /i.test(text) && text.includes(bare('bills')) && / in \([^)]*,/i.test(text)) found += 1;
      return plainly.apply(this, args);
    };
    try {
      await work();
    } finally {
      base.executeQuery = plainly;
    }
    return found;
  };
  const log: unknown[][] = [];
  const deps = () => ({ meta: s.meta, manager: s.manager, viewFor: (id: string) => factsViewFor(s.meta, id), log: { info: () => undefined, warn: (...said: unknown[]) => log.push(said) } });

  it.runIf(available)('is there once the app is installed, and many rows settle together', async () => {
    expect(await without()).toEqual([]);
    expect(await togetherIn(async () => expect(said(await round(5))).toBe('ok'))).toBeGreaterThan(0);
    expect(await indexTotalLinks(deps(), s.connectionId)).toEqual({ made: [], left: [], later: [] });
    expect(log).toEqual([]);
  }, 120_000);

  // MySQL keeps the index of a foreign key and lets nobody drop it.
  it.runIf(available && dialect !== 'mysql')('without it each row settles by itself, and the job makes it', async () => {
    const indexes = dialect === 'sqlite' ? await s.rows(`SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL AND tbl_name = '${bare('dues')}'`) : await s.rows(`SELECT indexname AS name FROM pg_indexes WHERE tablename = '${bare('dues')}' AND indexname NOT LIKE '%pkey' AND indexdef NOT LIKE '%UNIQUE%'`);
    expect(indexes.length).toBeGreaterThan(0);
    for (const { name } of indexes) await s.rows(`DROP INDEX "${String(name)}"`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    expect(await without()).toEqual(['dues.payer_id', 'dues.bill_id']);

    const before = await s.rows(`SELECT COUNT(*) AS n FROM ${dialect === 'postgres' ? s.t('bills') : bare('bills')}`);
    const reply: { ok?: string } = {};
    await togetherIn(async () => { reply.ok = said(await round(4)); });
    expect(reply.ok).toBe('ok');
    const bills = await s.rows(`SELECT total, lines FROM ${dialect === 'postgres' ? s.t('bills') : bare('bills')} ORDER BY id DESC LIMIT 4`);
    expect(bills.map((row) => [Number(row['total']), Number(row['lines'])])).toEqual([[4, 1], [3, 1], [2, 1], [1, 1]]);
    expect(Number(before[0]!['n'])).toBeGreaterThan(0);

    await s.app.jobs.enqueue(totalLinksJob(s.connectionId) as never);
    await s.jobs();
    expect(await without()).toEqual([]);
    const [job] = await s.meta.db.selectFrom('adminium_jobs').select(['status']).where('kind', '=', TOTAL_LINKS_JOB).orderBy('createdAt', 'desc').limit(1).execute();
    expect(job?.status).toBe('succeeded');
    expect(await togetherIn(async () => expect(said(await round(3))).toBe('ok'))).toBeGreaterThan(0);
  }, 120_000);

  it.runIf(available && dialect === 'postgres')('a backup in the way: nothing half made is left behind, and it is tried again an hour later', async () => {
    const indexes = async () => (await s.rows(`SELECT c.relname AS name, i.indisvalid AS valid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_class t ON t.oid = i.indrelid WHERE t.relname = '${bare('dues')}' AND NOT i.indisunique`)).map((row) => ({ name: String(row['name']), valid: row['valid'] }));
    for (const { name } of await indexes()) await s.rows(`DROP INDEX "${name}"`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    const url = new URL(process.env['TEST_POSTGRES_URL'] as string);
    url.pathname = `/${String((await s.rows('SELECT current_database() AS name'))[0]!['name'])}`;
    const { Client } = await import('pg');
    const backup = async () => {
      const client = new Client({ connectionString: url.toString() });
      await client.connect();
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await client.query('SELECT count(*) FROM pg_class');
      return client;
    };
    const waiting = () => s.meta.db.selectFrom('adminium_jobs').select(['id', 'runAt', 'createdAt']).where('kind', '=', TOTAL_LINKS_JOB).where('status', '=', 'pending').execute();
    const links = [`${s.t('dues')}.payer_id`, `${s.t('dues')}.bill_id`];

    // One is open already: the index is not begun.
    const first = await backup();
    await s.app.jobs.enqueue(totalLinksJob(s.connectionId) as never);
    await s.jobs();
    expect(await indexes()).toEqual([]);
    const [next, ...others] = await waiting();
    expect(others).toEqual([]);
    expect(Number(next!.runAt) - Number(next!.createdAt)).toBeGreaterThan(TOTAL_LINKS_AGAIN_MS - 60_000);

    // One begins while Adminium looks: the index is begun, given up and taken away.
    const run = indexTotalLinks(deps(), s.connectionId);
    await new Promise((done) => setTimeout(done, 700));
    const second = await backup();
    await first.query('ROLLBACK');
    await first.end();
    expect(await run).toMatchObject({ made: [], later: expect.arrayContaining(links) as unknown });
    expect(await indexes()).toEqual([]);
    expect(said(await round(2))).toBe('ok');
    await second.query('ROLLBACK');
    await second.end();

    await s.meta.db.updateTable('adminium_jobs').set({ runAt: Date.now() - 1 }).where('id', '=', next!.id).execute();
    await s.jobs();
    expect(await without()).toEqual([]);
    expect((await indexes()).map((one) => one.valid)).toEqual([true, true]);
    expect(await waiting()).toEqual([]);
    log.length = 0;
  }, 120_000);

  it.runIf(available && dialect !== 'mysql')('a table the owner made is left alone, and the log says which link it is', async () => {
    await s.meta.db.updateTable('adminium_app_tables').set({ state: 'reused' } as never).execute();
    const [{ name }] = (dialect === 'sqlite' ? await s.rows(`SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL AND tbl_name = '${bare('payments')}'`) : await s.rows(`SELECT indexname AS name FROM pg_indexes WHERE tablename = '${bare('payments')}' AND indexname NOT LIKE '%pkey'`)) as [{ name: string }];
    await s.rows(`DROP INDEX "${name}"`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    expect(await indexTotalLinks(deps(), s.connectionId)).toEqual({ made: [], left: [`${s.t('payments')}.bill_id`], later: [] });
    expect(log).toHaveLength(1);
    expect(JSON.stringify(log[0])).toContain(`${s.t('bills')}.paid`);
  }, 120_000);
});
