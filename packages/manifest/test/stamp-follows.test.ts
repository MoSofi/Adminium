// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A date a followed copy moves (`stamp.follows`): an `addDays` stamp counted
 * from a copy that follows its row, worked out again when the follow rewrites
 * that copy, except on a row whose `unless` column is filled. A word of the
 * leave floor (the version that first runs leave), refused on any other stamp.
 */
import { describe, expect, it } from 'vitest';

import { LEAVE_MIN, WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

type Stamp = Record<string, unknown>;

function manifest(stamp: Stamp, options: { floor?: string; follow?: boolean } = {}) {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'lists',
    name: 'Lists',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Checklists.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: options.floor ?? LEAVE_MIN },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'lists', columns: [id, { ref: 'start_on', type: 'date', nullable: true }] },
        {
          ref: 'tasks',
          columns: [
            id,
            { ref: 'list_id', type: 'fk', references: 'lists' },
            { ref: 'anchor', type: 'date', nullable: true, rules: { copy: { via: 'list_id', from: 'start_on', mode: 'always', ...(options.follow === false ? {} : { follow: true }) } } },
            { ref: 'own_date', type: 'date', nullable: true },
            { ref: 'offset', type: 'int', default: 0 },
            { ref: 'done_at', type: 'timestamptz', nullable: true },
            { ref: 'due_on', type: 'date', nullable: true, rules: { stamp } },
          ],
        },
      ],
    },
    pages: [{ ref: 'lists-tasks', template: 'page-crud', title: { key: 'p', fallback: 'Tasks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const counted = (extra: Stamp = {}, date = 'anchor'): Stamp => ({ set: { addDays: { date, days: 'offset' } }, on: ['create', { columns: [date, 'offset'] }], ...extra });

const issues = (doc: unknown) => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('a date a followed copy moves', () => {
  it('is a word of the leave floor, named where the stamp says it', () => {
    expect(WORD_FLOORS['stamp.follows']).toBe(LEAVE_MIN);
    expect(installFloorWords(manifest(counted({ follows: { unless: 'done_at' } })))).toContainEqual({ word: 'stamp.follows', path: 'requiredSchema.tables.1.columns.6.rules.stamp.follows' });
    expect(installFloorWords(manifest(counted())).map((word) => word.word)).not.toContain('stamp.follows');
  });

  it('validates on an addDays stamp counted from a followed copy, with or without unless', () => {
    expect(issues(manifest(counted({ follows: { unless: 'done_at' } })))).toEqual([]);
    expect(issues(manifest(counted({ follows: {} })))).toEqual([]);
    expect(issues(manifest(counted()))).toEqual([]);
  });

  it('is refused below the floor', () => {
    expect(issues(manifest(counted({ follows: {} }), { floor: '0.3.70' })).join('\n')).toContain(LEAVE_MIN);
  });

  it('is refused on a stamp that is no date counted from another', () => {
    const today = { set: 'today', on: 'create', follows: {} };
    expect(issues(manifest(today)).join('\n')).toContain('a stamp fired again by a follow is a date counted from another ("addDays")');
  });

  it('is refused when the date it counts from is no followed copy', () => {
    expect(issues(manifest(counted({ follows: {} }, 'own_date'))).join('\n')).toContain('"tasks.own_date" is not a copy that follows its row');
    expect(issues(manifest(counted({ follows: {} }), { follow: false })).join('\n')).toContain('"tasks.anchor" is not a copy that follows its row');
  });

  it('is refused with an unless column the table lacks, or its own column', () => {
    expect(issues(manifest(counted({ follows: { unless: 'finished' } }))).join('\n')).toContain('"tasks" has no column "finished"');
    expect(issues(manifest(counted({ follows: { unless: 'due_on' } }))).join('\n')).toContain('a stamp is kept by another column, not its own');
  });

  it('takes no other key', () => {
    expect(issues(manifest(counted({ follows: { unless: 'done_at', always: true } }))).length).toBeGreaterThan(0);
  });
});
