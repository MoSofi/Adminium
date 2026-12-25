// SPDX-License-Identifier: MIT
/**
 * A total is added up over a link, and the link has an index: made with the
 * table at an install, and afterwards on a table that is there without one.
 * Until it has one, a save of many rows settles each row by itself, as before.
 */
import { DefaultQueryExecutor } from 'kysely';
import type { DatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { linkIndex } from '../src/crud/column-rules.js';
import { TOTAL_LINKS_JOB, indexTotalLinks, totalLinksJob } from '../src/retention/total-links.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { manyRowsManifest } from './many-rows.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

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
    expect(await indexTotalLinks(deps(), s.connectionId)).toEqual({ made: [], left: [] });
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

  it.runIf(available && dialect !== 'mysql')('a table the owner made is left alone, and the log says which link it is', async () => {
    await s.meta.db.updateTable('adminium_app_tables').set({ state: 'reused' } as never).execute();
    const [{ name }] = (dialect === 'sqlite' ? await s.rows(`SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL AND tbl_name = '${bare('payments')}'`) : await s.rows(`SELECT indexname AS name FROM pg_indexes WHERE tablename = '${bare('payments')}' AND indexname NOT LIKE '%pkey'`)) as [{ name: string }];
    await s.rows(`DROP INDEX "${name}"`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    expect(await indexTotalLinks(deps(), s.connectionId)).toEqual({ made: [], left: [`${s.t('payments')}.bill_id`] });
    expect(log).toHaveLength(1);
    expect(JSON.stringify(log[0])).toContain(`${s.t('bills')}.paid`);
  }, 120_000);
});
