// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `stamp.follows`: a followed copy recalculates formulas and fires no
 * stamp, so a date counted from the copy keeps the old one when the row it
 * follows moves (a checklist task's due date, when its list's start date
 * moves). The word on an `addDays` stamp fires it again in the follow's own
 * write, except on a row whose `unless` column is filled.
 *
 * Never a global change: stamps side by side, the same in all but the word,
 * show that a stamp without it keeps its date exactly as it always has.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ColumnModel, DatabaseModel } from '@adminium/engine';

import { columnRuleIssue } from '../src/connections/column-rules-validation.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const counted = (ref: string, days: string, follows?: Record<string, unknown>) => ({
  ref,
  type: 'date',
  nullable: true,
  rules: { stamp: { set: { addDays: { date: 'anchor', days } }, on: ['create', { columns: ['anchor', days] }], strict: true, ...(follows === undefined ? {} : { follows }) } },
});

function app(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'lists',
    name: 'Lists',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.lists.desc', fallback: 'Checklists.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'lists', label: { 'en-US': 'Lists' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'lists', columns: [id, { ref: 'start_on', type: 'date', nullable: true }, { ref: 'name', type: 'text', maxLength: 40, nullable: true }] },
        {
          ref: 'tasks',
          columns: [
            id,
            { ref: 'list_id', type: 'fk', references: 'lists' },
            { ref: 'anchor', type: 'date', nullable: true, rules: { copy: { via: 'list_id', from: 'start_on', mode: 'always', follow: true } } },
            { ref: 'offset', type: 'int', default: 0 },
            { ref: 'shown_offset', type: 'int', default: 0 },
            { ref: 'done_at', type: 'timestamptz', nullable: true },
            { ref: 'done', type: 'bool', default: false },
            // The word, kept by a finished task's moment.
            counted('due_on', 'offset', { unless: 'done_at' }),
            // The same stamp without the word: as every released app's.
            counted('plain_due', 'offset'),
            // The word with no unless, and the word kept by a yes-or-no column.
            counted('shown_from', 'shown_offset', {}),
            counted('flag_due', 'offset', { unless: 'done' }),
          ],
        },
      ],
    },
    roles: [
      {
        key: 'staff',
        name: 'Staff',
        permissions: ['table:@lists:read', 'table:@lists:update', 'table:@lists:create', 'table:@tasks:read', 'table:@tasks:update', 'table:@tasks:create', 'page:@lists-tasks:view'],
      },
    ],
    pages: [{ ref: 'lists-tasks', template: 'page-crud', title: { key: 't.tasks', fallback: 'Tasks' }, nav: { group: 'lists', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const day = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  return String(value).slice(0, 10);
};

const DATES = ['anchor', 'due_on', 'plain_due', 'shown_from', 'flag_due'] as const;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a date a followed copy moves [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const task = async (key: number): Promise<Record<string, string | null>> => {
      const row = (await s.rows(`SELECT ${DATES.join(', ')} FROM ${real('tasks')} WHERE id = ${String(key)}`))[0]!;
      return Object.fromEntries(DATES.map((column) => [column, day(row[column])]));
    };
    const make = async (key: number, values: Record<string, unknown>) => {
      const res = await s.make('sam', 'tasks', { id: key, list_id: 1, offset: 3, shown_offset: 1, ...values });
      expect(res.statusCode, res.body).toBeLessThan(300);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { sam: ['staff'] } });
      await s.rows(`INSERT INTO ${real('lists')} (id, start_on, name) VALUES (1, '2026-11-20', 'Ada'), (2, '2026-12-01', 'Bea')`);
      await make(1, {});
      await make(2, { done_at: '2026-11-19T10:00:00Z', done: true });
      await make(3, { offset: 10 });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('stamps every date on create, the word or not', async () => {
      expect(await task(1)).toEqual({ anchor: '2026-11-20', due_on: '2026-11-23', plain_due: '2026-11-23', shown_from: '2026-11-21', flag_due: '2026-11-23' });
      expect(await task(3)).toMatchObject({ due_on: '2026-11-30', plain_due: '2026-11-30' });
    });

    it("moves the dates that say so when the list's date moves, and leaves the stamp without the word exactly as it was", async () => {
      const before = await task(1);
      const res = await s.change('sam', 'lists', 1, { start_on: '2026-11-27' });
      expect(res.statusCode, res.body).toBe(200);
      const after = await task(1);
      expect(after).toEqual({ anchor: '2026-11-27', due_on: '2026-11-30', shown_from: '2026-11-28', flag_due: '2026-11-30', plain_due: before['plain_due'] });
      expect(after['plain_due']).toBe('2026-11-23');
      expect(await task(3)).toMatchObject({ anchor: '2026-11-27', due_on: '2026-12-07', plain_due: '2026-11-30' });
    });

    it('keeps the dates of a row whose unless column is filled, and moves the one with no unless', async () => {
      expect(await task(2)).toEqual({ anchor: '2026-11-27', due_on: '2026-11-23', plain_due: '2026-11-23', shown_from: '2026-11-28', flag_due: '2026-11-23' });
    });

    it('takes a no in a yes-or-no unless column for empty', async () => {
      expect((await s.change('sam', 'tasks', 3, { done: false })).statusCode).toBe(200);
      expect((await s.change('sam', 'tasks', 1, { done_at: '2026-11-26T09:00:00Z' })).statusCode).toBe(200);
      expect((await s.change('sam', 'lists', 1, { start_on: '2026-11-28' })).statusCode).toBe(200);
      // Task 1 is finished by its moment, not its flag: the date kept by the moment stays, the one kept by the flag moves.
      expect(await task(1)).toEqual({ anchor: '2026-11-28', due_on: '2026-11-30', plain_due: '2026-11-23', shown_from: '2026-11-29', flag_due: '2026-12-01' });
      expect(await task(3)).toMatchObject({ due_on: '2026-12-08', flag_due: '2026-12-08', plain_due: '2026-11-30' });
    });

    it('a change of the list that leaves its date alone moves nothing', async () => {
      const before = await task(3);
      expect((await s.change('sam', 'lists', 1, { name: 'Ada two' })).statusCode).toBe(200);
      expect(await task(3)).toEqual(before);
    });

    it("an emptied date empties the dates that follow it, and the stamp without the word keeps its own", async () => {
      expect((await s.change('sam', 'lists', 1, { start_on: null })).statusCode).toBe(200);
      expect(await task(3)).toEqual({ anchor: null, due_on: null, shown_from: null, flag_due: null, plain_due: '2026-11-30' });
    });

    it("the task's own write still stamps every date as before", async () => {
      expect((await s.change('sam', 'lists', 1, { start_on: '2026-11-20' })).statusCode).toBe(200);
      expect((await s.change('sam', 'tasks', 3, { offset: 2 })).statusCode).toBe(200);
      expect(await task(3)).toMatchObject({ anchor: '2026-11-20', due_on: '2026-11-22', plain_due: '2026-11-22', flag_due: '2026-11-22' });
    });
  });
}

describe('a stamp fired again by a follow, saved as a rule', () => {
  const col = (name: string, logicalType: string) => ({ name, logicalType, isGenerated: false, isPrimaryKey: false, nullable: true, maxLength: null }) as unknown as ColumnModel;
  const columns = [col('anchor', 'date'), col('offset', 'integer'), col('done_at', 'timestamptz'), col('due_on', 'date'), col('note', 'text')];
  const model = { dialect: 'postgres', tables: [{ id: 'public.tasks', name: 'tasks', columns }] } as unknown as DatabaseModel;
  const due = columns[3]!;
  const counted = { set: { addDays: { date: 'anchor', days: 'offset' } }, on: 'create' };

  it('is kept on an addDays stamp, with or without unless', () => {
    expect(columnRuleIssue('column.stamp', { ...counted, follows: { unless: 'done_at' } }, due, model)).toBeNull();
    expect(columnRuleIssue('column.stamp', { ...counted, follows: {} }, due, model)).toBeNull();
  });

  it('is refused on another stamp, or kept by a column the table lacks or its own', () => {
    expect(columnRuleIssue('column.stamp', { set: 'today', on: 'create', follows: {} }, due, model)).toMatch(/fired again by a follow is a date counted from another column/);
    expect(columnRuleIssue('column.stamp', { ...counted, follows: { unless: 'finished' } }, due, model)).toMatch(/has no other column "finished"/);
    expect(columnRuleIssue('column.stamp', { ...counted, follows: { unless: 'due_on' } }, due, model)).toMatch(/has no other column "due_on"/);
  });
});
