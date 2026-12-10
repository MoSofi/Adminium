// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Funnels over rows (plan 89 D2, `widget-data/funnels.ts`) on every engine:
 * deals by stage (a row at a later stage counts at every one before it, a
 * value outside the steps at none) and sign-ups by the dates they reached
 * (every step before filled too), as the funnel chart's `categorical`, the
 * same on SQLite, PostgreSQL and MySQL; over a period of the page's grammar;
 * refused where the steps are not readable or the binding is an older one.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parseDatabaseModel } from '@adminium/engine';
import { queryDescriptorSchema } from '@adminium/engine/config';
import { snapshotsRepo } from '@adminium/meta';

import { compileWidgetQuery } from '../src/widget-data/compiler.js';
import { asUser, buildDataTestApp, createConnectionViaApi, introspectViaApi, type DataTestContext } from './connections-helpers.js';
import { freshSourceDatabase, SOURCE_LEGS } from './source-databases.js';

describe('a funnel binding', () => {
  it('is never compiled into a plain query', () => {
    const descriptor = (extra: Record<string, unknown>) => queryDescriptorSchema.parse({ v: 2, connectionId: 'c', source: { name: 't' }, shape: 'categorical', ...extra });
    const compile = (extra: Record<string, unknown>) => () => compileWidgetQuery({ db: {} as never, view: {} as never, descriptor: descriptor(extra), canReadPii: true, dialect: 'sqlite' });
    expect(compile({ kind: 'funnel', funnel: { dates: ['a', 'b'] } })).toThrow('read by its own statement');
    expect(compile({ funnel: { dates: ['a', 'b'] } })).toThrow('read by its own statement');
  });
});

/** The UTC day `back` days before today, `YYYY-MM-DD`. */
function daysAgo(back: number): string {
  return new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
}

for (const [dialect, available] of SOURCE_LEGS) {
  describe.skipIf(!available)(`funnels on ${dialect}`, () => {
    let t: DataTestContext;
    let dir: string;
    let drop: () => Promise<void> = async () => undefined;
    let connectionId: string;

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'funnels-'));
      const fresh = await freshSourceDatabase(dialect, dir, 'adminium_funnels');
      drop = fresh.drop;
      t = await buildDataTestApp();
      connectionId = await createConnectionViaApi(t, fresh.dsn, 'crm', dialect);
      const { db } = await t.manager.data(connectionId);
      const stamp = dialect === 'mysql' ? 'datetime' : 'timestamp';
      const stage = dialect === 'postgres' ? 'deal_stage' : dialect === 'mysql' ? "enum('lead','qualified','proposal','won','lost')" : 'text';
      if (dialect === 'postgres') await sql.raw("create type deal_stage as enum ('lead', 'qualified', 'proposal', 'won', 'lost')").execute(db);
      await sql.raw(`create table deals (id integer primary key, stage ${stage} not null, note varchar(20) null, opened_on date not null)`).execute(db);
      await sql.raw(`create table signups (id integer primary key, signed_up_at ${stamp} null, activated_on date null, paid_on date null, title varchar(20) null)`).execute(db);
      const deals: [string, number][] = [
        ['lead', 2],
        ['lead', 3],
        ['qualified', 4],
        ['proposal', 5],
        ['won', 6],
        ['won', 70],
        ['lost', 8],
      ];
      for (const [index, [value, back]] of deals.entries()) await sql`insert into deals (id, stage, opened_on) values (${index + 1}, ${value}, ${daysAgo(back)})`.execute(db);
      const signups: [string | null, string | null, string | null][] = [
        [`${daysAgo(3)} 10:00:00`, daysAgo(2), daysAgo(1)],
        [`${daysAgo(4)} 10:00:00`, daysAgo(3), null],
        [`${daysAgo(5)} 10:00:00`, null, daysAgo(1)], // paid without activating: not past the second step
        [`${daysAgo(6)} 10:00:00`, null, null],
        [null, daysAgo(2), daysAgo(1)], // never signed up: reached no step
      ];
      for (const [index, [signed, activated, paid]] of signups.entries()) {
        await sql`insert into signups (id, signed_up_at, activated_on, paid_on) values (${index + 1}, ${signed}, ${activated}, ${paid})`.execute(db);
      }
      await introspectViaApi(t, connectionId);
      const snapshot = (await snapshotsRepo(t.meta).latest(connectionId))!;
      for (const table of parseDatabaseModel(snapshot.schema).tables) await t.grantTable(t.roles.viewer, connectionId, table.id, { read: true });
    }, 120_000);

    afterAll(async () => {
      await t?.app.close();
      await drop();
      await rm(dir, { recursive: true, force: true });
    });

    const ask = async (source: string, funnel: Record<string, unknown>, extra: Record<string, unknown> = {}, params: Record<string, unknown> = {}) => {
      const reply = await t.app.inject({
        method: 'POST',
        url: '/api/v1/widget-data/batch',
        headers: asUser(t.users.viewer),
        payload: { params, requests: [{ instanceId: 'card', descriptor: { v: 2, kind: 'funnel', connectionId, source: { name: source }, shape: 'categorical', funnel, ...extra } }] },
      });
      expect(reply.statusCode).toBe(200);
      return (reply.json() as { results: Record<string, { ok: boolean; result?: Record<string, unknown>; error?: { code: string; message: string } }> }).results['card']!;
    };
    const values = (answer: { result?: Record<string, unknown> }) => (answer.result as { items: { key: string; value: number }[] }).items.map((item) => [item.key, item.value]);

    it('counts how far deals got through the stages, a later stage at every one before it', async () => {
      const steps = ['lead', 'qualified', 'proposal', 'won'];
      const answer = await ask('deals', { stages: { column: 'stage', steps } });
      expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true, result: { shape: 'categorical', total: 6 } });
      expect(values(answer)).toEqual([
        ['lead', 6],
        ['qualified', 4],
        ['proposal', 3],
        ['won', 2],
      ]);
      // Over the last 30 days, read on the day each deal was opened: the deal won 70 days ago is left out.
      const month = await ask('deals', { stages: { column: 'stage', steps }, on: 'opened_on', param: 'period' }, {}, { period: '30d' });
      expect(values(month)).toEqual([
        ['lead', 5],
        ['qualified', 3],
        ['proposal', 2],
        ['won', 1],
      ]);
    });

    it.runIf(dialect !== 'sqlite')('takes the stages in the column’s own order when none are listed', async () => {
      const answer = await ask('deals', { stages: { column: 'stage' } });
      expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true });
      expect(values(answer)).toEqual([
        ['lead', 7],
        ['qualified', 5],
        ['proposal', 4],
        ['won', 3],
        ['lost', 1],
      ]);
    });

    it('counts sign-ups by the dates they reached, each step only after every one before it', async () => {
      const answer = await ask('signups', { dates: ['signed_up_at', 'activated_on', 'paid_on'] });
      expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true, result: { total: 4 } });
      expect(values(answer)).toEqual([
        ['signed_up_at', 4],
        ['activated_on', 2],
        ['paid_on', 1],
      ]);
      // A period read on the first step's own column, the default: two days long past hold nobody.
      const recent = await ask('signups', { dates: ['signed_up_at', 'activated_on', 'paid_on'], period: '2026-01-01..2026-01-02' });
      expect(values(recent)).toEqual([
        ['signed_up_at', 0],
        ['activated_on', 0],
        ['paid_on', 0],
      ]);
    });

    it('refuses steps it cannot read, and an older binding', async () => {
      expect(await ask('deals', { stages: { column: 'stage', steps: ['lead', 'nowhere'] } })).toMatchObject(dialect === 'sqlite' ? { ok: true } : { ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('deals', { stages: { column: 'note' } })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('signups', { dates: ['signed_up_at', 'title'] })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('signups', { dates: ['signed_up_at'] })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('signups', { dates: ['signed_up_at', 'paid_on'], stages: { column: 'x' } })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('deals', { stages: { column: 'stage', steps: ['lead', 'won'] }, period: '30d' })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
      expect(await ask('signups', { dates: ['signed_up_at', 'paid_on'] }, { v: 1 })).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    });
  });
}
