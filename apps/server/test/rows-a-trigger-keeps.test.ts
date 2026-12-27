// SPDX-License-Identifier: MIT
/**
 * A connected database may keep a row the caller changes or deletes, and count
 * none: a trigger that marks a deleted row instead of removing it, one that
 * skips a save that changes nothing (Postgres ships that one). The row is
 * there, so the save is answered as made; only a row that is really gone is
 * "not found". MySQL's triggers can't skip a row: there the same saves are run
 * without one.
 */
import type { FastifyInstance } from 'fastify';
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo, type Automation } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { updateRecordAsRule } from '../src/automations/actions/record-write.js';
import type { ActionContext } from '../src/automations/actions/types.js';
import { TRACE_EN } from '../src/automations/trace.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { trips } from './trips.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

const TRIGGERS: Record<string, string[]> = {
  postgres: [
    `create function keep_it() returns trigger language plpgsql as $$ begin update kept set gone = 1 where id = old.id; return null; end $$`,
    'create trigger keep_it before delete on kept for each row execute function keep_it()',
    'create trigger skip_same before update on still for each row execute function suppress_redundant_updates_trigger()',
  ],
  sqlite: [
    'create trigger keep_it before delete on kept begin update kept set gone = 1 where id = old.id; select raise(ignore); end',
    'create trigger skip_same before update on still when new.note = old.note begin select raise(ignore); end',
  ],
  mysql: [],
};

describe.each(LEGS)('rows a trigger keeps — %s', (dialect, available) => {
  let s: WholeServer;
  let model: ReturnType<typeof parseDatabaseModel>;
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, trips('column', false, true));
    const text = dialect === 'mysql' ? 'varchar(40)' : 'text';
    for (const table of ['kept', 'still']) await s.rows(`create table ${table} (id int not null primary key, note ${text}, gone int not null default 0)`);
    for (const statement of TRIGGERS[dialect]!) await s.rows(statement);
    for (const table of ['kept', 'still']) await s.rows(`insert into ${table} (id, note) values (1, 'one'), (2, 'two'), (3, 'three'), (4, 'four')`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    model = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });
  beforeEach(async () => {
    if (available) await s.rows(`update still set note = 'was', gone = 5`);
    if (available) await s.rows(`update still set note = 'one', gone = 0`);
  });
  const id = (table: string) => model.tables.find((one) => one.name === table)!.id;
  const url = (table: string, rest = '') => `/api/v1/data/${s.connectionId}/${id(table)}${rest}`;
  const results = (res: { json: () => unknown }) => (res.json() as { results: { ok: boolean }[] }).results.map((one) => one.ok);

  it.skipIf(!available)('a save of what is there already is answered as saved, by every way of saving', async () => {
    const one = await s.send('owner', 'PATCH', url('still', '/1'), { values: { note: 'one' } });
    expect([said(one), (one.json() as { data: { note: string } }).data.note], one.body).toEqual(['ok', 'one']);
    const each = await s.send('owner', 'POST', url('still', '/one-by-one'), { ids: [1, 2], values: { note: 'one' } });
    expect([said(each), results(each)], each.body).toEqual(['ok', [true, true]]);
    const bulk = await s.send('owner', 'POST', url('still', '/bulk'), { action: 'update', ids: [1, 2], values: { note: 'one' } });
    expect([said(bulk), results(bulk)], bulk.body).toEqual(['ok', [true, true]]);
  });

  it.skipIf(!available)('a rule that writes what is there already goes on; one whose record is gone says so', async () => {
    const { db } = await s.manager.data(s.connectionId);
    const view = await loadSnapshotView(s.meta, s.connectionId, { forOthers: true });
    const rule = (key: number): ActionContext => ({
      meta: s.meta,
      manager: s.manager,
      app: { hasDecorator: () => false, log: { error: () => undefined, warn: () => undefined } } as unknown as FastifyInstance,
      rule: { id: 'aut_same', name: 'Says it again' } as Automation,
      runId: 'run_1',
      hops: 0,
      now: Date.now(),
      source: { connectionId: s.connectionId, view, db, dialect, table: view.table(id('still')), record: { connectionId: s.connectionId, table: id('still'), pk: { id: key }, label: String(key) }, row: { id: key, note: 'one', gone: 0 } },
      tokens: {},
      text: TRACE_EN,
      secret: '',
    } as unknown as ActionContext);
    await expect(updateRecordAsRule(rule(3), { note: 'one' })).resolves.toMatchObject({ id: 3, note: 'one' });
    await expect(updateRecordAsRule(rule(99), { note: 'one' })).rejects.toThrow('removed meanwhile');
  });

  it.skipIf(!available || dialect === 'mysql')('a deleted row that is marked and kept: the delete is answered, once and in bulk', async () => {
    const one = await s.send('owner', 'DELETE', url('kept', '/1?confirm=true'), undefined as never);
    expect(said(one), one.body).toBe('ok');
    const bulk = await s.send('owner', 'POST', url('kept', '/bulk'), { action: 'delete', ids: [2, 3] });
    expect([said(bulk), results(bulk)], bulk.body).toEqual(['ok', [true, true]]);
    expect((await s.rows('select gone from kept order by id')).map((row) => Number(row['gone']))).toEqual([1, 1, 1, 0]);
    const missing = await s.send('owner', 'DELETE', url('kept', '/99?confirm=true'), undefined as never);
    expect(said(missing)).toMatch(/^404/);
  });
});
