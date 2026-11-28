// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The nightly sweep's gate and floors, on the whole server. If the keys of a
 * hold cannot be read, nothing is deleted that night and the run says so. The
 * activity log is not kept under a year while the read log has anything to
 * answer for, whatever the setting says, even after the app is gone; the read
 * log itself never goes under a year.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { auditRepo, holdsRepo, overridesRepo, readLogRepo, settingsRepo, sweepRunsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { effectiveDays, logFloorApplies } from '../src/retention/floors.js';
import { ENGINES, world, type World } from './row-limit-world.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const DAY = 86_400_000;
const id = { ref: 'id', type: 'int', role: 'pk' };
const open = { actorId: 'usr_a', actorLabel: 'A', connectionId: 'conn_1', tableRef: 'public.letters', rowKey: '1', subjectKey: '1', door: 'record' as const };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] },
      { ref: 'notes', columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'on_day', type: 'date', nullable: true }] },
    ],
  },
  recordClasses: [{ key: 'notes', label: { 'en-US': 'Notes' }, tables: ['notes'], person: { notes: 'person_id' }, keep: { n: 1, unit: 'years', from: ['on_day'] }, then: 'delete' }],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@staff-people:view'] }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the log floors [${dialect}]`, () => {
    let w: World;
    const old = async (age: number) => (await auditRepo(w.meta).append({ actorKind: 'user', actorId: 'usr_old', actorLabel: 'Old', category: 'data', action: 'record.update' }, Date.now() - age * DAY)).id;
    const still = async (entry: string) => (await w.meta.db.selectFrom('adminium_audit_log').select('id').where('id', '=', entry).executeTakeFirst()) !== undefined;

    beforeAll(async () => {
      w = await world(dialect);
      await settingsRepo(w.meta).set('retention.auditLogDays', 30, { updatedBy: null });
    }, 120_000);
    beforeEach(async () => {
      await w.meta.db.deleteFrom('adminium_read_log').execute();
      await w.meta.db.deleteFrom('adminium_schema_overrides').where('op', '=', 'table.readLog' as never).execute();
    });
    afterAll(async () => {
      await w?.close();
    });

    it('takes the setting while there is nothing to answer for', async () => {
      expect(await logFloorApplies(w.meta, Date.now())).toBe(false);
      expect((await effectiveDays(w.meta, Date.now())).auditLogDays).toBe(30);
      const entry = await old(40);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await still(entry)).toBe(false);
    });

    it('holds a year while a table is read-logged', async () => {
      await overridesRepo(w.meta).create({ connectionId: w.connectionId, op: 'table.readLog', tableName: w.id('followups'), value: { subject: 'deal_id' }, origin: 'user' });
      expect((await effectiveDays(w.meta, Date.now())).auditLogDays).toBe(365);
      const entry = await old(40);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await still(entry)).toBe(true);
    });

    it('holds a year after the app is gone, from the log\'s own rows', async () => {
      await readLogRepo(w.meta).record([open], Date.now() - 10 * DAY);
      expect((await effectiveDays(w.meta, Date.now())).auditLogDays).toBe(365);
    });

    it('lets go a year after the last open', async () => {
      await readLogRepo(w.meta).record([open], Date.now() - 400 * DAY);
      expect((await effectiveDays(w.meta, Date.now())).auditLogDays).toBe(30);
    });

    it('never keeps the read log under a year', async () => {
      expect((await effectiveDays(w.meta, Date.now())).readLogDays).toBe(730);
      await expect(settingsRepo(w.meta).set('retention.readLogDays', 100, { updatedBy: null })).rejects.toThrow();
      await readLogRepo(w.meta).record([{ ...open, rowKey: 'young' }], Date.now() - 300 * DAY);
      await readLogRepo(w.meta).record([{ ...open, rowKey: 'old' }], Date.now() - 800 * DAY);
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await readLogRepo(w.meta).list()).map((row) => row.rowKey)).toEqual(['young']);
    });

    it('records that it ran', async () => {
      await w.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await sweepRunsRepo(w.meta).latest())?.state).toBe('ran');
    });
  });
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the sweep's gate [${dialect}]`, () => {
    let s: WholeServer;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('deletes nothing when a hold\'s keys cannot be read, and says so', async () => {
      const made = await s.make('owner', 'people', { name: 'Noa' });
      expect(said(made), made.body).toBe('ok');
      const person = String((made.json() as { data: { id: unknown } }).data.id);
      const entry = await auditRepo(s.meta).append({ actorKind: 'user', actorId: 'usr_old', actorLabel: 'Old', category: 'data', action: 'record.update' }, Date.now() - 4000 * DAY);
      const expired = await s.meta.db.selectFrom('adminium_sessions').select('id').limit(1).executeTakeFirst();
      if (expired !== undefined) await s.meta.db.updateTable('adminium_sessions').set({ expiresAt: 1 }).where('id', '=', expired.id).execute();
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'staffapp', personTable: s.t('people'), personKey: person, reason: 'A claim', placedBy: 'usr_owner' });
      const table = s.t('notes');
      await s.rows(`DROP TABLE ${dialect === 'postgres' ? `"${table.split('.')[0]!}"."${table.split('.')[1]!}"` : (table.split('.').pop() as string)}`);

      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      const run = await sweepRunsRepo(s.meta).latest();
      expect([run?.state, run?.reason]).toEqual(['did-not-run', 'hold-keys']);
      expect(await s.meta.db.selectFrom('adminium_audit_log').select('id').where('id', '=', entry.id).executeTakeFirst()).toBeDefined();
      if (expired !== undefined) expect(await s.meta.db.selectFrom('adminium_sessions').select('id').where('id', '=', expired.id).executeTakeFirst()).toBeDefined();

      // No hold, no source read: the same broken database stops nothing.
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await sweepRunsRepo(s.meta).latest())?.state).not.toBe('did-not-run');
      expect(await s.meta.db.selectFrom('adminium_audit_log').select('id').where('id', '=', entry.id).executeTakeFirst()).toBeUndefined();
    });
  });
}
