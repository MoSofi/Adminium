// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The `leave` word: a valid app, then each test breaks one thing and reads the
 * sentence that names it. And the rule that keeps the validator's sync alive:
 * nothing `schema.ts` reaches imports the pure core.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { LEAVE_DECIDED, LEAVE_MIN, LEAVE_TEAM_MIN, WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';
import { leaveManifest, leaveTables, refOf, requestTable, type Doc } from './leave-fixture.js';

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const withTable = (ref: string, change: (table: Doc) => Doc): Doc[] => leaveTables().map((table) => (table['ref'] === ref ? change(table) : table));
const withRequest = (change: (table: Doc) => Doc): Doc[] => withTable('leave_requests', change);
const columnsOf = (table: Doc) => table['columns'] as Doc[];
const changed = (table: Doc, ref: string, change: (column: Doc) => Doc): Doc => ({ ...table, columns: columnsOf(table).map((column) => (column['ref'] === ref ? change(column) : column)) });
const said = (document: Doc, part: string) => expect(messages(document).join('\n')).toContain(part);

describe('the leave word', () => {
  it('validates, and is a word of its own release', () => {
    expect(messages(leaveManifest())).toEqual([]);
    expect(installFloorWords(leaveManifest())).toContainEqual({ word: 'table.leave', path: 'requiredSchema.tables.0.leave' });
    expect(WORD_FLOORS['table.leave']).toBe(LEAVE_MIN);
    expect(WORD_FLOORS['belongs.identity']).toBe(LEAVE_MIN);
    expect(messages(leaveManifest({ floor: '0.3.70' })).some((message) => message.includes(LEAVE_MIN))).toBe(true);
  });

  it('takes a sample day, a real one', () => {
    const on = (day: string) => leaveManifest({ tables: withRequest((table) => ({ ...table, leave: { ...(table['leave'] as Doc), sampleAsOf: day } })) });
    expect(messages(on('2026-11-17'))).toEqual([]);
    expect(messages(on('2026-02-30'))).not.toEqual([]);
    expect(messages(on('17 Nov'))).not.toEqual([]);
  });

  it('takes the absence-by-team switch as a yes-or-no setting of a table that is not a leave table', () => {
    const settings: Doc = { ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'absence_by_team_on', type: 'bool', default: false }, { ref: 'company_name', type: 'text', maxLength: 80, nullable: true }] };
    const on = (absenceByTeam: unknown, floor: string = LEAVE_TEAM_MIN) => leaveManifest({ floor, tables: [...withRequest((table) => ({ ...table, leave: { ...(table['leave'] as Doc), absenceByTeam } })), settings] });
    expect(messages(on({ table: 'settings', column: 'absence_by_team_on' }))).toEqual([]);
    // The switch came a release after the word: a floor at the word's own release is refused, and names the cure.
    expect(WORD_FLOORS['table.leave.absenceByTeam']).toBe(LEAVE_TEAM_MIN);
    expect(installFloorWords(on({ table: 'settings', column: 'absence_by_team_on' }))).toContainEqual({ word: 'table.leave.absenceByTeam', path: 'requiredSchema.tables.0.leave.absenceByTeam' });
    expect(installFloorWords(leaveManifest()).map((one) => one.word)).not.toContain('table.leave.absenceByTeam');
    said(on({ table: 'settings', column: 'absence_by_team_on' }, LEAVE_MIN), `set it to ${LEAVE_TEAM_MIN} or later`);
    said(on({ table: 'nowhere', column: 'absence_by_team_on' }), '"nowhere" is not a table of this app');
    said(on({ table: 'settings', column: 'absent' }), '"settings" has no column "absent"');
    said(on({ table: 'settings', column: 'company_name' }), '"settings.company_name" switches the report on or off: make it bool');
    said(on({ table: 'notices', column: 'kind' }), '"notices" is a leave table');
    expect(messages(on({ table: 'settings' }))).not.toEqual([]);
    expect(messages(on({ table: 'settings', column: 'absence_by_team_on', on: true }))).not.toEqual([]);
  });

  it('names every table, each once, and refuses one it does not know', () => {
    const leave = requestTable()['leave'] as { tables: Doc };
    const { covers: _covers, ...short } = leave.tables;
    expect(messages(leaveManifest({ tables: withRequest((table) => ({ ...table, leave: { version: 1, tables: short } })) }))).not.toEqual([]);
    said(leaveManifest({ tables: withRequest((table) => ({ ...table, leave: { version: 1, tables: { ...leave.tables, covers: 'nowhere' } } })) }), '"nowhere" is not a table of this app');
    said(leaveManifest({ tables: withRequest((table) => ({ ...table, leave: { version: 1, tables: { ...leave.tables, covers: 'notices' } } })) }), '"notices" is named twice');
  });

  it('refuses a missing column and a wrong type', () => {
    said(leaveManifest({ tables: withTable('leave_days', (table) => ({ ...table, columns: columnsOf(table).filter((column) => column['ref'] !== 'returned_at') })) }), '"leave_days" has no column "returned_at"');
    said(leaveManifest({ tables: withTable('leave_days', (table) => changed(table, 'day', (column) => ({ ...column, type: 'text', maxLength: 10 }))) }), '"leave_days.day" must be date');
    said(leaveManifest({ tables: withRequest((table) => changed(table, 'client_key', ({ rules: _rules, ...column }) => column)) }), 'client_key" is the request\'s retry key');
  });

  it('holds the app\'s own tables to the columns the engine reads', () => {
    said(leaveManifest({ tables: withTable('locations', (table) => ({ ...table, columns: columnsOf(table).filter((column) => column['ref'] !== 'policy_group_id') })) }), '"locations" has no column "policy_group_id"');
    said(leaveManifest({ tables: withTable('days', (table) => changed(table, 'day', (column) => ({ ...column, type: 'text', maxLength: 10 }))) }), '"days.day" must be date');
  });

  it('holds the keys that keep a slot and a post single', () => {
    said(leaveManifest({ tables: withTable('leave_days', ({ unique: _unique, ...table }) => table) }), '"leave_days" holds (employee_id, day, part, live) unique');
    said(leaveManifest({ tables: withTable('notices', (table) => changed(table, 'post_key', ({ unique: _unique, ...column }) => column)) }), '"notices.post_key" is what posts a row once');
  });

  it('has a lot add up what it has left, from what days charge and what moved out', () => {
    said(leaveManifest({ tables: withTable('leave_lots', (table) => changed(table, 'used', ({ rules: _rules, ...column }) => column)) }), '"leave_lots.used" adds up what days charge');
    said(leaveManifest({ tables: withTable('leave_lots', (table) => changed(table, 'moved', ({ rules: _rules, ...column }) => column)) }), '"leave_lots.moved" adds up what left the lot');
  });

  it('keeps a type off a notice, and an empty end off a cover', () => {
    said(leaveManifest({ tables: withTable('notices', (table) => ({ ...table, columns: [...columnsOf(table), { ref: 'leave_type_id', type: 'text', maxLength: 36, nullable: true }] })) }), '"notices" holds no leave type');
    said(leaveManifest({ tables: withTable('covers', (table) => changed(table, 'to_day', (column) => ({ ...column, nullable: true }))) }), '"covers.to_day" is never empty');
  });

  it('stands alone beside capacity, booking and occupies', () => {
    const occupies = { resource: 'employee_id', day: 'first_day' };
    said(leaveManifest({ tables: withRequest((table) => ({ ...table, occupies })) }), 'a leave table places its own rows');
  });

  it('holds the states to the engine\'s', () => {
    const states = (over: Doc) => leaveManifest({ tables: withRequest((table) => ({ ...table, states: { ...(table['states'] as Doc), ...over } })) });
    const moves = (requestTable()['states'] as { moves: Record<string, string[]> }).moves;
    said(states({ moves: { ...moves, declined: ['pending'] } }), 'a leave request moves exactly as the engine does');
    said(states({ moves: { ...moves, pending: [{ to: 'approved', roles: ['staff'] }, 'declined', 'cancelled', 'closed'] } }), 'a leave request moves exactly');
    said(states({ starts: ['approved'] }), 'a leave request may start in');
    said(states({ actions: [{ id: 'ok', label: 'OK', move: { to: 'approved' } }] }), 'decided through its own door');
  });

  it('refuses a formula or stamp on what the engine decides, and one that reads it', () => {
    for (const ref of LEAVE_DECIDED.filter((column) => column === 'units' || column === 'step')) {
      said(leaveManifest({ tables: withRequest((table) => changed(table, ref, (column) => ({ ...column, rules: { formula: { add: [1, 1] } } }))) }), `"leave_requests.${ref}" is decided by the leave rules`);
    }
    const reader = (table: Doc): Doc => ({ ...table, columns: [...columnsOf(table), { ref: 'twice', type: 'int', nullable: true, rules: { formula: { mul: ['units', 2] } } }] });
    said(leaveManifest({ tables: withRequest(reader) }), 'reads a column the leave rules decide');
    const stamped = (table: Doc): Doc => ({ ...table, columns: [...columnsOf(table), { ref: 'moved_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { columns: ['status'] } } } }] });
    said(leaveManifest({ tables: withRequest(stamped) }), 'watches a column the leave rules decide');
  });

  it('gives no public door, rule or role a way to write them', () => {
    said(leaveManifest({ roles: [{ key: 'staff', name: 'Staff', permissions: ['table:@leave_requests:read', 'table:@leave_requests:update', 'page:@people-leave:view'] }] }), 'holds table:@leave_requests:update');
    said(leaveManifest({ roles: [{ key: 'staff', name: 'Staff', permissions: ['table:@leave_requests:read', 'table:@leave_days:create', 'page:@people-leave:view'] }] }), 'holds table:@leave_days:create');
    expect(messages(leaveManifest({ roles: [{ key: 'staff', name: 'Staff', permissions: ['table:@leave_requests:read', 'table:@leave_requests:create', 'page:@people-leave:view'] }] }))).toEqual([]);
    const rule = { key: 'x', name: { 'en-US': 'X' }, enabled: true, trigger: { kind: 'record', event: 'updated', table: 'leave_requests' }, graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'w', kind: 'action', title: 'write', action: { kind: 'record.update', values: { units: '1' } } }] } };
    said(leaveManifest({ extra: { automations: [rule] } }), 'a rule writes "leave_requests"');
  });

  it('makes a request and its kept rows the person\'s, for good', () => {
    said(leaveManifest({ tables: withRequest((table) => ({ ...table, belongs: [{ column: 'person_user_id' }] })) }), '"leave_requests" belongs to the person it is about');
    said(leaveManifest({ tables: withTable('leave_lots', (table) => ({ ...table, belongs: [{ column: 'person_user_id', identity: true }, { column: 'employee_id' }] })) }), '"leave_lots" belongs to the person');
    said(leaveManifest({ tables: withTable(refOf('runs'), (table) => ({ ...table, belongs: [{ column: 'made_by' }] })) }), 'it belongs to nobody');
  });
});

describe('what may import what (the validator sync copies schema.ts\'s imports flat)', () => {
  const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const importsOf = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((match) => match[1]!);

  it('schema.ts imports nothing under ./leave/', () => {
    expect(importsOf(join(src, 'schema.ts')).filter((name) => name.startsWith('./leave/'))).toEqual([]);
  });

  it('leave-shape.ts imports nothing, and leave-word.ts only zod and the shape', () => {
    expect(importsOf(join(src, 'leave-shape.ts'))).toEqual([]);
    expect([...new Set(importsOf(join(src, 'leave-word.ts')))].sort()).toEqual(['./leave-shape.js', 'zod']);
  });

  it('the core imports only itself and ../leave-shape.js, and no zod', () => {
    const files = readdirSync(join(src, 'leave'), { recursive: true }).map(String).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const depth = file.split('/').length - 1;
      for (const name of importsOf(join(src, 'leave', file))) {
        const shape = `${'../'.repeat(depth + 1)}leave-shape.js`;
        const own = name.startsWith('./') || (depth > 0 && name.startsWith('../') && !name.startsWith('../'.repeat(depth + 1)));
        expect(name === shape || own, `${file} imports ${name}`).toBe(true);
      }
    }
  });
});
