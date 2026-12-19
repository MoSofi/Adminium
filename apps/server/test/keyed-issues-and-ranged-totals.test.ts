// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE ROW PER DISTINCT KEY, AND A TOTAL BETWEEN TWO DATES (plan 92 LA56),
 * through the whole server on every engine.
 *
 * A member's lessons completed: the first one of a course in a month makes
 * one row for (member, course, month), and the next ones find it again
 * (`issues[].per`, the month from the completion's moment by `monthOf`). The
 * made rows are announced as any new row is. Two first completions at once
 * make one row: the made table keeps the key unique.
 *
 * A period counts the visits whose day falls between its first and last day
 * (`rollup.within`): a visit moved out of the range leaves the count, one
 * moved in joins it, and a period whose days move counts again. A visit with
 * no day, or a period with an empty bound, counts nothing.
 */
import { auditRepo } from '@adminium/meta';
import { validateManifest, WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { makeIssued, monthOf } from '../src/issues/watch.js';
import { createPayableSources } from '../src/payments/payables.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.1' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 120, nullable });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

function app(over: { per?: unknown; unique?: unknown; within?: unknown } = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'keyapp',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'local', name: 'Made here' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'School.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.1' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'people', keyField: 'name', columns: [id, text('name')] },
        { ref: 'courses', keyField: 'title', columns: [id, text('title')] },
        {
          ref: 'progress',
          columns: [
            id,
            fk('person_id', 'people'),
            fk('course_id', 'courses'),
            { ref: 'seconds', type: 'int', default: 0 },
            { ref: 'reached', type: 'int', rules: { formula: { if: [{ gte: [{ coalesce: ['seconds', 0] }, 60] }, 1, 0] } } },
            { ref: 'completed_at', type: 'timestamptz', nullable: true },
          ],
        },
        {
          ref: 'course_months',
          columns: [id, fk('person_id', 'people'), fk('course_id', 'courses'), { ref: 'month', type: 'date' }, fk('first_progress_id', 'progress', true)],
          unique: over.unique ?? [['person_id', 'course_id', 'month']],
        },
        {
          ref: 'periods',
          columns: [
            id,
            { ref: 'starts_on', type: 'date', nullable: true },
            { ref: 'ends_on', type: 'date', nullable: true },
            { ref: 'visits_in', type: 'int', nullable: true, rules: { rollup: { from: 'visits', via: 'period_id', count: true, within: over.within ?? { column: 'on', from: 'starts_on', to: 'ends_on' } } } },
          ],
        },
        { ref: 'visits', columns: [id, fk('period_id', 'periods'), { ref: 'on', type: 'date', nullable: true }] },
      ],
    },
    issues: [
      {
        key: 'course-month',
        when: { table: 'progress', column: 'reached', to: [1] },
        make: 'course_months',
        link: 'first_progress_id',
        per: over.per ?? ['person_id', 'course_id', 'month'],
        values: { person_id: { from: 'person_id' }, course_id: { from: 'course_id' }, month: { monthOf: 'completed_at' } },
      },
    ],
    roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@key-people:view'] }],
    pages: [{ ref: 'key-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const issuesOf = (doc: Doc): string[] => {
  const result = validateManifest({ ...doc, publisher: { id: 'adminium', name: 'Adminium' } });
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};

describe('the words, as a manifest says them', () => {
  it('reads both from 0.4.1', () => {
    expect(issuesOf(app())).toEqual([]);
    expect([WORD_FLOORS['issues.per'], WORD_FLOORS['issues.monthOf'], WORD_FLOORS['rollup.within']]).toEqual(['0.4.1', '0.4.1', '0.4.1']);
  });

  it('keeps a key the made table holds unique, given by the values', () => {
    expect(issuesOf(app({ unique: [['person_id', 'course_id']] }))).toContain(
      'issues.0.per: "course_months" keeps no unique set of exactly "person_id", "course_id", "month": add it (unique), so two rows made at once are one',
    );
    expect(issuesOf(app({ per: ['person_id', 'first_progress_id'], unique: [['person_id', 'first_progress_id']] }))).toContain(
      'issues.0.per.1: "first_progress_id" is not one of the values the row is given, so it could not be found again by it',
    );
  });

  it('holds a range to one kind of date on both sides, and to two columns', () => {
    expect(issuesOf(app({ within: { column: 'on', from: 'starts_on', to: 'starts_on' } }))).toContain('requiredSchema.tables.4.columns.3.rules.rollup.within.to: a range runs between two columns');
    expect(issuesOf(app({ within: { column: 'on', from: 'starts_on', to: 'visits_in' } }))).toContain(
      'requiredSchema.tables.4.columns.3.rules.rollup.within.to: "periods.visits_in" is a int, and "visits.on" a date: a range compares one kind',
    );
  });

  it('a month is the venue\'s, of a day or of a moment', () => {
    expect(monthOf('2026-04-17', 'Europe/Lisbon')).toBe('2026-04-01');
    expect(monthOf('2026-03-31T23:30:00.000Z', 'Europe/Lisbon')).toBe('2026-04-01');
    expect(monthOf('2026-03-31T23:30:00.000Z', 'America/New_York')).toBe('2026-03-01');
    expect(monthOf(null, 'UTC')).toBeNull();
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`one row per key, and a total between two dates [${dialect}]`, () => {
    let s: WholeServer;
    const ids: Record<string, string> = {};
    const add = async (ref: string, values: Doc): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };
    const quoted = (ref: string) => {
      const bare = s.t(ref).split('.').pop()!;
      return dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare}"` : bare;
    };
    const months = async () =>
      (await s.rows(`SELECT person_id, course_id, month FROM ${quoted('course_months')} ORDER BY id`)).map((row) => `${String(row['person_id'])}/${String(row['course_id'])}/${String(row['month'] instanceof Date ? (row['month'] as Date).toISOString() : row['month']).slice(0, 7)}`);
    const count = async (period: string) => Number((await s.rows(`SELECT visits_in FROM ${quoted('periods')} WHERE id = ${period}`))[0]!['visits_in'] ?? 0);

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      ids['maya'] = await add('people', { name: 'Maya' });
      ids['leo'] = await add('people', { name: 'Leo' });
      ids['spanish'] = await add('courses', { title: 'Spanish' });
      ids['maths'] = await add('courses', { title: 'Maths' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('makes one row for a member\'s course in a month on the first lesson, finds it on the next, and announces it', async () => {
      const lesson = (person: string, course: string, at: string) => add('progress', { person_id: Number(ids[person]), course_id: Number(ids[course]), seconds: 90, completed_at: at });
      await lesson('maya', 'spanish', '2026-03-03T10:00:00.000Z');
      await s.jobs();
      await lesson('maya', 'spanish', '2026-03-20T10:00:00.000Z');
      await lesson('maya', 'maths', '2026-03-21T10:00:00.000Z');
      await lesson('maya', 'spanish', '2026-04-02T10:00:00.000Z');
      await s.jobs();
      expect(await months()).toEqual([`${ids['maya']}/${ids['spanish']}/2026-03`, `${ids['maya']}/${ids['maths']}/2026-03`, `${ids['maya']}/${ids['spanish']}/2026-04`]);
      // Each made row was told as any new row is: its audit line.
      const made = (await auditRepo(s.meta).list({ limit: 500 })).filter((row) => row.action === 'record.create' && (row.entity?.table ?? '').includes('course_months'));
      expect(made.length).toBeGreaterThanOrEqual(3);
    });

    it('makes one row when two first lessons of a key are completed at once', async () => {
      const first = await add('progress', { person_id: Number(ids['leo']), course_id: Number(ids['maths']), seconds: 0, completed_at: '2026-05-04T09:00:00.000Z' });
      const second = await add('progress', { person_id: Number(ids['leo']), course_id: Number(ids['maths']), seconds: 0, completed_at: '2026-05-06T09:00:00.000Z' });
      // Both turn reached at once, and their jobs run side by side.
      await Promise.all([s.change('owner', 'progress', first, { seconds: 120 }), s.change('owner', 'progress', second, { seconds: 120 })]);
      const deps = { meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }) };
      const install = (await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'keyapp').executeTakeFirst())!.id;
      const outcomes = await Promise.all([first, second].map((rowKey) => makeIssued(deps as never, { installId: install, key: 'course-month', connectionId: s.connectionId, rowKey })));
      expect(outcomes.filter((one) => one === 'made').length).toBeLessThanOrEqual(1);
      await s.jobs();
      expect((await months()).filter((one) => one === `${ids['leo']}/${ids['maths']}/2026-05`)).toHaveLength(1);
    });

    it('counts the visits between a period\'s first and last day, and follows a visit or the period moving', async () => {
      const march = await add('periods', { starts_on: '2026-03-01', ends_on: '2026-03-31' });
      const visit = (on: string | null) => add('visits', { period_id: Number(march), on });
      await visit('2026-03-01');
      await visit('2026-03-31');
      const late = await visit('2026-04-01');
      await visit(null);
      expect(await count(march)).toBe(2);
      // A visit moved into the range joins it; moved out, it leaves.
      expect(said(await s.change('owner', 'visits', late, { on: '2026-03-15' }))).toBe('ok');
      expect(await count(march)).toBe(3);
      expect(said(await s.change('owner', 'visits', late, { on: '2026-02-28' }))).toBe('ok');
      expect(await count(march)).toBe(2);
      // The period's own days moved: counted again.
      expect(said(await s.change('owner', 'periods', march, { starts_on: '2026-02-01' }))).toBe('ok');
      expect(await count(march)).toBe(3);
      expect(said(await s.change('owner', 'periods', march, { ends_on: null }))).toBe('ok');
      expect(await count(march)).toBe(0);
    });
  });
}
