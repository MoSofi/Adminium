// SPDX-License-Identifier: MIT
/**
 * A record class of rows that belong to no person (plan 92 LA22: a class's
 * recordings, removed 90 days on), through a real install on every engine:
 * swept as any class, never kept by a hold on somebody, and left out of the
 * hold picker's people tables.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { holdsRepo, sweepRunsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { weekIsOver } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string) => ({ ref, type: 'text', maxLength: 80, nullable: true });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'classapp',
  name: 'Classes',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Classes.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['recordClasses.noPerson'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name')] },
      { ref: 'classes', keyField: 'title', columns: [id, text('title')] },
      // A class's recording: nobody's, removed on its day.
      { ref: 'recordings', columns: [id, fk('class_id', 'classes'), text('link'), date('remove_on')] },
      { ref: 'notes', columns: [id, fk('person_id', 'people'), text('body'), date('on_day')] },
    ],
  },
  recordClasses: [
    { key: 'recordings', label: { 'en-US': 'Recordings' }, tables: ['recordings'], keep: { n: 1, unit: 'days', from: ['remove_on'] }, then: 'delete' },
    { key: 'notes', label: { 'en-US': 'Notes' }, tables: ['notes'], person: { notes: 'person_id' }, keep: { n: 1, unit: 'days', from: ['on_day'] }, then: 'delete' },
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@class-people:view'] }],
  pages: [{ ref: 'class-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a class of rows that belong to no person [${dialect}]`, () => {
    let s: WholeServer;
    const bare = (ref: string) => s.t(ref).split('.').pop()!;
    const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare(ref)}"` : bare(ref));
    const links = async () => (await s.rows(`SELECT link FROM ${quoted('recordings')} ORDER BY link`)).map((row) => String(row['link']));
    const add = async (ref: string, values: Record<string, unknown>): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      const person = await add('people', { name: 'Maya' });
      const evenings = await add('classes', { title: 'B1 Evenings' });
      await add('recordings', { class_id: Number(evenings), link: 'due', remove_on: '2020-01-01' });
      await add('recordings', { class_id: Number(evenings), link: 'kept', remove_on: '2999-01-01' });
      await add('recordings', { class_id: Number(evenings), link: 'undated' });
      await add('notes', { person_id: Number(person), body: 'old', on_day: '2020-01-01' });
      // A hold on the only person: their notes stay, the class's recordings are nobody's and go.
      await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'classapp', personTable: s.t('people'), personKey: person, reason: 'A claim', placedBy: 'usr_owner' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('sweeps what is due, never what a hold on somebody keeps', async () => {
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      const run = await sweepRunsRepo(s.meta).latest();
      expect(run?.state).toBe('ran');
      expect(run?.classes[`${s.connectionId}/classapp/recordings`]).toEqual({ action: 'delete', count: 1, failed: false });
      expect(run?.classes[`${s.connectionId}/classapp/notes`]).toEqual({ action: 'delete', count: 0, failed: false });
      expect(await links()).toEqual(['kept', 'undated']);
      // Again: nothing more.
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await sweepRunsRepo(s.meta).latest())?.classes[`${s.connectionId}/classapp/recordings`]?.count).toBe(0);
    });

    it('offers only the classes with a person to the hold picker', async () => {
      const res = await s.get('owner', '/api/v1/privacy/records/people?q=');
      expect(res.statusCode, res.body).toBe(200);
      const tables = (res.json() as { data: { table: string; name: string }[] }).data.map((one) => one.table);
      expect(tables).toEqual([s.t('people')]);
    });
  });
}
