// SPDX-License-Identifier: MIT
/**
 * DATED ROWS FROM A WEEKLY TIMETABLE (`timetable` on a table): what the
 * manifest check accepts, the sentence each mistake is refused with, and the
 * release an app that says it asks for.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, timetableDecidedColumns, validateManifest, type Timetable } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const opt = { nullable: true };

const WORD = {
  slots: { table: 'weekly', link: 'slot_id', day: 'slot_on', weekday: 'weekday', starts: 'starts', minutes: 'minutes', from: 'from_on', until: 'until_on', active: 'active', since: 'changes_from', place: 'place_id' },
  time: { start: 'starts_at', end: 'ends_at', byHand: 'time_by_hand' },
  carries: [{ byHand: 'places_by_hand', columns: [{ column: 'places', from: 'places' }, { column: 'online', from: 'online' }] }],
  person: { column: 'teacher_id', from: 'teacher_id', usual: 'usual_id' },
  ahead: { table: 'settings', column: 'weeks' },
  state: { column: 'state', open: 'planned', cancelled: 'off' },
  held: ['booked'],
  place: 'place_id',
  closures: { table: 'closed', from: 'from_on', to: 'to_on', active: 'active', place: 'place_id' },
  refusals: { table: 'not_made', link: 'slot_id', day: 'slot_on', reason: 'reason', reasons: [{ resource: 'teacher_id', value: 'teacher' }], other: 'other', detail: 'detail', seen: 'seen' },
  refresh: ['teacher_id'],
  rules: [
    { column: 'opens_at', opens: { days: [{ via: 'place_id', column: 'days' }, { table: 'settings', column: 'days' }], weekly: { when: { table: 'settings', column: 'opening' }, is: 'weekly', weekday: { table: 'settings', column: 'release_day' }, time: { table: 'settings', column: 'release_time' } } } },
    { column: 'members_at', of: 'opens_at', hoursBefore: [{ table: 'settings', column: 'earlier' }] },
    { column: 'cancel_until', hoursBefore: [{ via: 'place_id', column: 'hours' }, { table: 'settings', column: 'earlier' }], neverEarlier: true },
    { column: 'fee', takes: [{ table: 'settings', column: 'fee' }] },
    { column: 'online', of: 'places', less: [{ via: 'place_id', column: 'kept' }] },
  ],
};
type Word = Record<string, unknown>;

function app(word: Word | undefined = WORD, floor = '0.4.9', change: (tables: Record<string, Word>) => void = () => undefined): Word {
  const tables: Word[] = [
    { ref: 'settings', columns: [id, { ref: 'weeks', type: 'int', default: 4 }, { ref: 'days', type: 'int', default: 14 }, { ref: 'opening', type: 'enum', enum: ['rolling', 'weekly'], default: 'rolling' }, { ref: 'release_day', type: 'enum', enum: WEEK, default: 'sun' }, { ref: 'release_time', type: 'text', maxLength: 5, ...opt }, { ref: 'earlier', type: 'int', default: 0 }, { ref: 'fee', type: 'money', default: 0 }] },
    { ref: 'places', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'days', type: 'int', ...opt }, { ref: 'hours', type: 'int', ...opt }, { ref: 'kept', type: 'int', default: 0 }] },
    { ref: 'teachers', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
    { ref: 'weekly', columns: [id, { ref: 'place_id', type: 'fk', references: 'places' }, { ref: 'teacher_id', type: 'fk', references: 'teachers', ...opt }, { ref: 'weekday', type: 'enum', enum: WEEK }, { ref: 'kind', type: 'enum', enum: ['a', 'b'], default: 'a' }, { ref: 'starts', type: 'text', maxLength: 5 }, { ref: 'minutes', type: 'int' }, { ref: 'places', type: 'int' }, { ref: 'online', type: 'int', ...opt }, { ref: 'from_on', type: 'date', ...opt }, { ref: 'until_on', type: 'date', ...opt }, { ref: 'changes_from', type: 'date', ...opt }, { ref: 'active', type: 'bool', default: true }] },
    { ref: 'closed', columns: [id, { ref: 'place_id', type: 'fk', references: 'places', ...opt }, { ref: 'from_on', type: 'date' }, { ref: 'to_on', type: 'date' }, { ref: 'active', type: 'bool', default: true }] },
    { ref: 'not_made', unique: [['slot_id', 'slot_on']], columns: [id, { ref: 'slot_id', type: 'fk', references: 'weekly' }, { ref: 'slot_on', type: 'date' }, { ref: 'reason', type: 'enum', enum: ['teacher', 'other'] }, { ref: 'detail', type: 'text', maxLength: 200, ...opt }, { ref: 'seen', type: 'bool', default: false }] },
    {
      ref: 'lessons',
      unique: [['slot_id', 'slot_on']],
      occupies: { resource: 'teacher_id', start: 'starts_at', end: 'ends_at' },
      ...(word === undefined ? {} : { timetable: word }),
      columns: [
        id, { ref: 'slot_id', type: 'fk', references: 'weekly', ...opt }, { ref: 'slot_on', type: 'date', ...opt }, { ref: 'place_id', type: 'fk', references: 'places', ...opt }, { ref: 'teacher_id', type: 'fk', references: 'teachers', ...opt }, { ref: 'usual_id', type: 'fk', references: 'teachers', ...opt },
        { ref: 'starts_at', type: 'timestamptz' }, { ref: 'ends_at', type: 'timestamptz' }, { ref: 'places', type: 'int' }, { ref: 'online', type: 'int', ...opt }, { ref: 'opens_at', type: 'timestamptz', ...opt }, { ref: 'members_at', type: 'timestamptz', ...opt }, { ref: 'cancel_until', type: 'timestamptz', ...opt }, { ref: 'fee', type: 'money', default: 0 },
        { ref: 'time_by_hand', type: 'bool', default: false }, { ref: 'places_by_hand', type: 'bool', default: false }, { ref: 'booked', type: 'int', default: 0 }, { ref: 'state', type: 'enum', enum: ['planned', 'off'], default: 'planned' },
      ],
    },
  ];
  change(Object.fromEntries(tables.map((table) => [table['ref'] as string, table])));
  return {
    kind: 'app', manifestVersion: 1, key: 'school', name: 'School', version: '0.1.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT', description: { key: 'd', fallback: 'Lessons' }, categories: ['operations'],
    compatibility: { minAdminiumVersion: floor }, requiredSchema: { prefixed: true, tables },
    pages: [{ ref: 'school-lessons', template: 'page-crud', title: { key: 't', fallback: 'Lessons' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'lessons' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const said = (doc: Word): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
/** The word with one part changed. */
const but = (part: keyof typeof WORD, value: unknown): Word => ({ ...WORD, [part]: value });

describe('a table whose rows a weekly timetable makes', () => {
  it('takes the whole word, and the least of it', () => {
    expect(said(app())).toBe('');
    expect(said(app({ slots: { table: 'weekly', link: 'slot_id', day: 'slot_on', weekday: 'weekday', starts: 'starts', minutes: 'minutes' }, time: WORD.time, ahead: 4, state: WORD.state, held: ['booked'], refusals: WORD.refusals }))).toBe('');
  });

  it('asks for the release that runs it, and says which columns are Adminium\'s', () => {
    expect(installFloorWords(app()).map((found) => found.word)).toContain('table.timetable');
    expect(installFloorWords(app(undefined, '0.4.9', (t) => void delete t['lessons']!['timetable'])).map((found) => found.word)).not.toContain('table.timetable');
    expect(said(app(WORD, '0.4.5'))).toContain('0.4.9');
    expect(timetableDecidedColumns(WORD as unknown as Timetable)).toEqual(['opens_at', 'members_at', 'cancel_until', 'fee']);
  });

  it('refuses slots, days and links that cannot name one row a week', () => {
    expect(said(app(but('slots', { ...WORD.slots, table: 'hours' })))).toContain('"hours" is not a table of this app');
    expect(said(app(but('slots', { ...WORD.slots, table: 'lessons' })))).toContain('a table of their own');
    expect(said(app(but('slots', { ...WORD.slots, weekday: 'kind' })))).toContain('must be an enum of mon, tue');
    expect(said(app(but('slots', { ...WORD.slots, starts: 'minutes' })))).toContain('a text column holding HH:MM');
    expect(said(app(but('slots', { ...WORD.slots, link: 'place_id' })))).toContain('must be a link to "weekly"');
    expect(said(app(WORD, '0.4.9', (t) => void delete t['lessons']!['unique']))).toContain('needs a unique set of "slot_id" and "slot_on"');
    expect(said(app(WORD, '0.4.9', (t) => void delete t['not_made']!['unique']))).toContain('"not_made" needs a unique set');
    expect(said(app(WORD, '0.4.9', (t) => (t['lessons']!['columns'] as Word[]).forEach((c) => void (c['ref'] === 'slot_id' && delete c['nullable']))))).toContain('empty on a row made by hand');
  });

  it('refuses what a slot gives when it does not fit, is given twice, or shares a mark', () => {
    expect(said(app(but('carries', [{ byHand: 'places_by_hand', columns: [{ column: 'places', from: 'starts' }] }])))).toContain('do not hold the same thing');
    expect(said(app(but('carries', [{ byHand: 'time_by_hand', columns: [{ column: 'places', from: 'places' }] }])))).toContain('the mark of another group');
    expect(said(app(but('carries', [{ byHand: 'booked', columns: [{ column: 'places', from: 'places' }] }])))).toContain('"lessons.booked" must be a bool');
    expect(said(app(but('carries', [{ byHand: 'places_by_hand', columns: [{ column: 'starts_at', from: 'starts' }] }])))).toContain('"starts_at" is given twice');
    expect(said(app(but('person', { ...WORD.person, usual: 'place_id' })))).toContain('do not hold the same thing');
  });

  it('refuses states, settings, places and reasons that are not there', () => {
    expect(said(app(but('state', { ...WORD.state, open: 'open' })))).toContain('"open" is not a value of "lessons.state"');
    expect(said(app(but('ahead', { table: 'places', column: 'days' })))).toContain('may hold more than one row');
    expect(said(app(but('ahead', 0)))).not.toBe('');
    expect(said(app({ ...WORD, place: undefined }))).toContain('name `place` and `slots.place`');
    expect(said(app(but('refusals', { ...WORD.refusals, reasons: [] })))).toContain('takes "teacher_id": say the reason');
    expect(said(app(but('refusals', { ...WORD.refusals, reasons: [{ resource: 'place_id', value: 'teacher' }] })))).toContain('is not something a row of "lessons" takes');
    expect(said(app(but('refusals', { ...WORD.refusals, other: 'else' })))).toContain('"else" is not a value of "not_made.reason"');
  });

  it('refuses a rule column that is worked out twice, comes from the slot, or has a rule of its own', () => {
    const rules = (...list: unknown[]) => said(app(but('rules', list)));
    const hours = [{ table: 'settings', column: 'earlier' }];
    expect(rules({ column: 'cancel_until', hoursBefore: hours }, { column: 'cancel_until', hoursBefore: hours })).toContain('worked out twice');
    expect(rules({ column: 'places', takes: [{ via: 'place_id', column: 'kept' }] })).toContain('comes from the slot');
    expect(rules({ column: 'ends_at', hoursBefore: hours })).toContain('it is nullable');
    expect(rules({ column: 'members_at', of: 'opens_at', hoursBefore: hours })).toContain('not a moment worked out before this one');
    expect(rules({ column: 'cancel_until', hoursBefore: [{ via: 'places', column: 'hours' }] })).toContain('"lessons.places" must be a link');
    expect(rules({ column: 'cancel_until', hoursBefore: [{ table: 'settings', column: 'release_time' }] })).toContain('must be an int');
    expect(rules({ column: 'fee', takes: [{ table: 'settings', column: 'earlier' }] })).toContain('does not hold what "lessons.fee" holds');
    expect(said(app(but('rules', [{ column: 'cancel_until', hoursBefore: hours }]), '0.4.9', (t) => (t['lessons']!['columns'] as Word[]).forEach((c) => void (c['ref'] === 'cancel_until' && (c['rules'] = { stamp: { set: 'now', on: 'create' } })))))).toContain('has a rule of its own');
  });

  it('refuses two tables made from the same slots, and a key it does not know', () => {
    expect(said(app({ ...WORD, every: 2 }))).not.toBe('');
    const twice = app(WORD, '0.4.9');
    const tables = (twice['requiredSchema'] as { tables: Word[] }).tables;
    tables.push({ ...tables.at(-1)!, ref: 'more_lessons' });
    expect(said(twice)).toContain('already make the rows of "lessons"');
  });
});
