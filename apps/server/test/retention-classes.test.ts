// SPDX-License-Identifier: MIT
/**
 * The class sweep, through a real install on every engine: a row past its
 * period goes or is emptied, one with no date never does, a held person's stay
 * until the hold is lifted, an owner's period wins over the app's, a class that
 * fails is said while the others go on, and running it again changes nothing.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { holdsRepo, recordPeriodsRepo, sweepRunsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { cutoffDay } from '../src/retention/period.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { weekIsOver } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string) => ({ ref, type: 'text', maxLength: 80, nullable: true });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: false });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name'), date('left_on')] },
      { ref: 'notes', columns: [id, fk('person_id', 'people'), text('body'), date('on_day')] },
      { ref: 'letters', columns: [id, fk('person_id', 'people'), text('body'), text('title')] },
      { ref: 'spare', columns: [id, fk('person_id', 'people'), date('on_day')] },
    ],
  },
  recordClasses: [
    { key: 'notes', label: { 'en-US': 'Notes' }, tables: ['notes'], person: { notes: 'person_id' }, keep: { n: 1, unit: 'years', from: ['on_day'] }, then: 'delete' },
    { key: 'letters', label: { 'en-US': 'Letters' }, tables: ['letters'], person: { letters: 'person_id' }, keep: { n: 1, unit: 'years', from: ['person_id', 'left_on'] }, then: 'empty', empties: ['body'] },
    { key: 'spare', label: { 'en-US': 'Spare' }, tables: ['spare'], person: { spare: 'person_id' }, keep: { n: 1, unit: 'days', from: ['on_day'] }, then: 'delete' },
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@staff-people:view'] }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

describe('the day a period ends on', () => {
  const at = Date.UTC(2026, 2, 31, 12);
  it('counts days, months and years on the calendar', () => {
    expect(cutoffDay(at, 10, 'days')).toBe('2026-03-21');
    expect(cutoffDay(at, 1, 'months')).toBe('2026-02-28');
    expect(cutoffDay(at, 2, 'years')).toBe('2024-03-31');
    expect(cutoffDay(Date.UTC(2024, 1, 29), 1, 'years')).toBe('2023-02-28');
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the class sweep [${dialect}]`, () => {
    let s: WholeServer;
    let gone: string;
    let held: string;
    const bare = (ref: string) => s.t(ref).split('.').pop()!;
    const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare(ref)}"` : bare(ref));
    const ids = async (ref: string) => (await s.rows(`SELECT id FROM ${quoted(ref)} ORDER BY id`)).map((row) => Number(row['id']));
    const add = async (ref: string, values: Record<string, unknown>): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };
    const name = (key: string) => `${s.connectionId}/staffapp/${key}`;
    const deps = () => ({ meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager });

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      gone = await add('people', { name: 'Gone', left_on: '2020-01-01' });
      held = await add('people', { name: 'Held', left_on: '2020-01-01' });
      const here = await add('people', { name: 'Here' });
      await add('notes', { person_id: Number(gone), body: 'old', on_day: '2020-01-01' });
      await add('notes', { person_id: Number(held), body: 'old', on_day: '2020-01-01' });
      await add('notes', { person_id: Number(here), body: 'new', on_day: '2999-01-01' });
      await add('notes', { person_id: Number(here), body: 'undated' });
      await add('letters', { person_id: Number(gone), body: 'text', title: 'T1' });
      await add('letters', { person_id: Number(held), body: 'text', title: 'T2' });
      await add('letters', { person_id: Number(here), body: 'text', title: 'T3' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('deals with what is due, and leaves a held person\'s, the undated and the young', async () => {
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'staffapp', personTable: s.t('people'), personKey: held, reason: 'A claim', placedBy: 'usr_owner' });
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await sweepRunsRepo(s.meta).latest())?.classes[name('notes')]?.count).toBe(0);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      const run = await sweepRunsRepo(s.meta).latest();
      expect(run?.state).toBe('ran');
      expect(run?.classes[name('notes')]).toEqual({ action: 'delete', count: 1, failed: false });
      expect(run?.classes[name('letters')]).toEqual({ action: 'empty', count: 1, failed: false });
      expect(await ids('notes')).toHaveLength(3);
      const letters = await s.rows(`SELECT title, body FROM ${quoted('letters')} ORDER BY title`);
      expect(letters.map((row) => row['body'])).toEqual([null, 'text', 'text']);
      expect(letters.map((row) => row['title'])).toEqual(['T1', 'T2', 'T3']);

      // Again: nothing more. Lifted: the held person's are said, and go a week later.
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect((await sweepRunsRepo(s.meta).latest())?.classes[name('letters')]?.count).toBe(0);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await ids('notes')).toHaveLength(3);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await ids('notes')).toHaveLength(2);
      expect((await s.rows(`SELECT body FROM ${quoted('letters')} WHERE title = 'T2'`))[0]?.['body']).toBeNull();
    });

    it('takes the owner\'s period over the app\'s', async () => {
      const young = await add('notes', { person_id: Number(gone), body: 'recent', on_day: new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10) });
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await ids('notes')).toContain(Number(young));
      await recordPeriodsRepo(s.meta).set({ connectionId: s.connectionId, appKey: 'staffapp', classKey: 'notes', n: 30, unit: 'days', reason: 'Shorter', changedBy: 'usr_owner', changedAt: Date.now() });
      // A shorter period is counted for a week first.
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await ids('notes')).toContain(Number(young));
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await ids('notes')).not.toContain(Number(young));
      await recordPeriodsRepo(s.meta).clear({ connectionId: s.connectionId, appKey: 'staffapp', classKey: 'notes' });
    });

    it('says which class failed, goes on with the others, and retries only that one', async () => {
      await s.rows(`DROP TABLE ${quoted('spare')}`);
      const first = await sweepRecordClasses(deps(), Date.now(), { users: new Set(), rows: new Set(), subjects: new Set() });
      expect(first[name('spare')]?.failed).toBe(true);
      expect(first[name('notes')]?.failed).toBe(false);
      const only = await sweepRecordClasses(deps(), Date.now(), { users: new Set(), rows: new Set(), subjects: new Set() }, new Set([name('spare')]));
      expect(Object.keys(only)).toEqual([name('spare')]);
    });
  });
}
