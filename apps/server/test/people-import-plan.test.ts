// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PASS 1 OF A PEOPLE FILE, ON ITS OWN: the mapping a file may have, and what
 * each line is before anything is written. No database: the people already
 * there are a map, compared as the database would compare them.
 */
import type { PersonImport } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import type { ResolvedColumn, ResolvedTable } from '../src/crud/identifiers.js';
import { passTwo } from '../src/people-accounts/import-pass-two.js';
import { passOne, resolvePeopleMapping, type KeyHit, type PeopleImportShape, type RowHit } from '../src/people-accounts/import-plan.js';

type Col = { name: string; type?: 'text' | 'date' | 'int'; staff?: true; pk?: true; code?: true; required?: true };

function table(name: string, columns: Col[], extra: { belongs?: unknown[]; keyField?: string } = {}): ResolvedTable {
  const resolved = new Map<string, ResolvedColumn>(
    columns.map((one) => [one.name, { name: one.name, logicalType: one.type ?? 'text', nullable: one.pk !== true && one.required !== true, isPrimaryKey: one.pk === true, masked: false, secret: false, textish: (one.type ?? 'text') === 'text' } as ResolvedColumn]),
  );
  return {
    id: `main.${name}`,
    schema: 'main',
    name,
    primaryKey: ['id'],
    columns: resolved,
    readOnly: false,
    table: {
      columns: columns.map((one) => ({ name: one.name, ...(one.staff === true ? { staff: true } : {}), ...(one.code === true ? { code: {} } : {}) })),
      ...(extra.belongs === undefined ? {} : { belongs: extra.belongs }),
      ...(extra.keyField === undefined ? {} : { keyField: extra.keyField }),
    },
  } as unknown as ResolvedTable;
}

const id: Col = { name: 'id', type: 'int', pk: true };
const block: PersonImport = {
  root: 'employees',
  keys: ['staff_ref', 'work_email'],
  self: { column: 'manager_id', header: 'manager' },
  parts: [{ table: 'employment', via: 'employee_id' }, { table: 'terms', via: 'employee_id', firstFrom: 'valid_from' }],
  find: [{ column: 'location_id', table: 'locations', by: 'name' }],
  findOrCreate: [{ column: 'position_id', table: 'positions', by: 'name', within: { column: 'department_id', table: 'departments', by: 'name' } }],
};
const shape: PeopleImportShape = {
  block,
  root: table('employees', [id, { name: 'user_id', staff: true }, { name: 'name' }, { name: 'staff_ref' }, { name: 'work_email' }, { name: 'manager_id', type: 'int' }, { name: 'manager_user_id', staff: true }, { name: 'location_id', type: 'int' }, { name: 'position_id', type: 'int' }, { name: 'code', code: true }], { belongs: [{ column: 'user_id', identity: true }], keyField: 'name' }),
  tables: new Map(),
};
(shape.tables as Map<string, ResolvedTable>).set('employees', shape.root);
(shape.tables as Map<string, ResolvedTable>).set('employment', table('employment', [id, { name: 'employee_id', type: 'int' }, { name: 'person_user_id', staff: true }, { name: 'start_date', type: 'date' }], { belongs: [{ column: 'person_user_id', identity: true }] }));
(shape.tables as Map<string, ResolvedTable>).set('locations', table('locations', [id, { name: 'name' }]));
(shape.tables as Map<string, ResolvedTable>).set('positions', table('positions', [id, { name: 'name' }, { name: 'department_id', type: 'int', required: true }]));
(shape.tables as Map<string, ResolvedTable>).set('terms', table('terms', [id, { name: 'employee_id', type: 'int' }, { name: 'valid_from', type: 'date' }, { name: 'hours', type: 'int' }]));
(shape.tables as Map<string, ResolvedTable>).set('departments', table('departments', [id, { name: 'name' }]));

const HEADER = ['ref', 'email', 'name', 'manager', 'start'];
const MAPPING = { ref: 'employees.staff_ref', email: 'employees.work_email', name: 'employees.name', start: 'employment.start_date' };

const reason = (mapping: Record<string, string | null>, header = HEADER): string => {
  try {
    resolvePeopleMapping(shape, header, mapping);
    return 'ok';
  } catch (error) {
    return String((error as { details?: { reason?: string } }).details?.reason);
  }
};

/** Pass 1 over these lines, with these people already there: key value to row, and whether the importer reaches it. */
async function judge(lines: string[][], here: Record<string, KeyHit> = {}, more: { may?: string[]; above?: Record<string, string | null> } = {}) {
  const mapping = resolvePeopleMapping(shape, HEADER, MAPPING);
  const asked: string[][] = [];
  const result = await passOne({
    shape,
    mapping,
    records: lines,
    sameKey: () => (value) => value.toLowerCase(),
    lookup: (_column, values) => {
      asked.push([...values]);
      return Promise.resolve(new Map(values.flatMap((value) => (here[value.toLowerCase()] === undefined ? [] : [[value.toLowerCase(), here[value.toLowerCase()]!] as const]))));
    },
    ...(more.may === undefined ? {} : { mayChangeManager: (rows: readonly string[]) => Promise.resolve(new Set(rows.filter((row) => more.may!.includes(row)))) }),
    ...(more.above === undefined ? {} : { above: (rows: readonly string[]) => Promise.resolve(new Map(rows.map((row) => [row, more.above![row] ?? null] as const))) }),
  });
  const by = (line: number) => result.lines[line - 1]!;
  return { result, by, asked };
}

describe('the mapping of a people file', () => {
  it('takes the root, its parts, the lookups and a position\'s department', () => {
    const mapping = resolvePeopleMapping(shape, [...HEADER, 'where', 'job', 'team'], { ...MAPPING, where: 'employees.location_id', job: 'employees.position_id', team: 'positions.department_id' });
    expect(mapping.keys.map((key) => key.column)).toEqual(['staff_ref', 'work_email']);
    expect(mapping.manager).toBe(3);
    expect(mapping.cells.map((cell) => `${cell.table}.${cell.column}:${cell.kind}`)).toEqual([
      'employees.staff_ref:value',
      'employees.work_email:value',
      'employees.name:value',
      'employment.start_date:value',
      'employees.location_id:lookup',
      'employees.position_id:lookup',
      'positions.department_id:within',
    ]);
    // The manager's column is found by its header, and stored as mapped.
    expect(mapping.stored.columns).toContainEqual({ from: 'manager', to: 'employees.manager_id' });
  });

  it('never fills which account a row is, or anybody\'s id', () => {
    expect(reason({ ...MAPPING, name: 'employees.user_id' })).toBe('ACCOUNT_COLUMN');
    expect(reason({ ...MAPPING, name: 'employment.person_user_id' })).toBe('ACCOUNT_COLUMN');
    expect(reason({ ...MAPPING, name: 'employees.manager_user_id' })).toBe('ACCOUNT_COLUMN');
  });

  it('leaves to the import what links a row, its key and its code', () => {
    expect(reason({ ...MAPPING, name: 'employment.employee_id' })).toBe('FILLED_BY_IMPORT');
    expect(reason({ ...MAPPING, name: 'employees.id' })).toBe('FILLED_BY_IMPORT');
    expect(reason({ ...MAPPING, name: 'employees.code' })).toBe('FILLED_BY_IMPORT');
  });

  it('refuses a table it does not write, a column that is not there, a header not in the file, and a column filled twice', () => {
    expect(reason({ ...MAPPING, name: 'locations.name' })).toBe('UNKNOWN_TABLE');
    expect(reason({ ...MAPPING, name: 'employees.nope' })).toBe('UNKNOWN_COLUMN');
    expect(reason({ ...MAPPING, nope: 'employees.name' })).toBe('NOT_IN_FILE');
    expect(reason({ ...MAPPING, name: 'employees.staff_ref' })).toBe('MAPPED_TWICE');
  });

  it('needs a key, and a department only beside a position', () => {
    expect(reason({ name: 'employees.name' })).toBe('NO_KEY_COLUMN');
    expect(reason({ ...MAPPING, team: 'positions.department_id' }, [...HEADER, 'team'])).toBe('WITHIN_ALONE');
  });

  it('leaves the manager out when the mapping leaves that header out', () => {
    expect(resolvePeopleMapping(shape, HEADER, { ...MAPPING, manager: null }).manager).toBeNull();
  });
});

describe('pass 1', () => {
  it('reads every kind of line', async () => {
    const { result, by } = await judge(
      [
        ['E1', 'ann@x.test', 'Ann Lee', '', '2026-01-05'],
        ['E2', 'bo@x.test', 'Bo', 'E1', '2026-01-05'],
        ['E3', 'cy@x.test', 'Cy', 'Ann Lee', ''],
        ['E4', 'di@x.test', 'Di', 'E99', ''],
        ['E5', 'ed@x.test', 'Ed', 'fay@x.test', ''],
        ['E6', 'fay@x.test', 'Fay', 'E5', ''],
        ['E7', 'gus@x.test', 'Gus', 'E4', ''],
        ['E8', 'hal@x.test', 'Hal', '', ''],
        ['e8', 'ida@x.test', 'Ida', '', ''],
        ['OLD', 'old@x.test', 'Old', 'E1', ''],
        ['E10', 'jo@x.test', 'Jo', 'OLD', ''],
        ['E11', 'kit@x.test', 'Kit', '', 'not a date'],
        ['E12', 'lu@x.test', 'Lu', 'e12', ''],
        ['', '', 'Nobody', '', ''],
        ['E14', 'mo@x.test', 'Mo', 'E8', ''],
        ['E15', 'ned@x.test', 'Ned', 'BOSS', ''],
        ['E16', 'oz@x.test', 'Oz', 'Bo', ''],
      ],
      { old: { row: '900', reached: true }, boss: { row: '901', reached: true } },
    );
    expect(by(1)).toMatchObject({ outcome: 'new', key: 'E1' });
    expect(by(1).manager).toBeUndefined();
    expect(by(2)).toMatchObject({ outcome: 'new', manager: { line: 1 } });
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_IS_A_NAME', column: 'employees.manager_id' });
    expect(by(4)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NOT_FOUND' });
    expect(by(5)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [6] });
    expect(by(6)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [5] });
    expect(by(7)).toMatchObject({ outcome: 'waiting', waitingOn: 4 });
    expect(by(7).manager).toBeUndefined();
    expect(by(8)).toMatchObject({ outcome: 'refused', reason: 'DUPLICATE_KEY', column: 'employees.staff_ref', lines: [9] });
    expect(by(9)).toMatchObject({ outcome: 'refused', reason: 'DUPLICATE_KEY', lines: [8] });
    // Already there by its key, and its cell gives it a new manager: the importer's update of that row, which this one does not hold.
    expect(by(10)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NEEDS_UPDATE', row: '900' });
    // A manager who is a line already there is that person's row.
    expect(by(11)).toMatchObject({ outcome: 'new', manager: { row: '900' } });
    expect(by(12)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'employment.start_date', detail: 'BAD_DATE' });
    expect(by(13)).toMatchObject({ outcome: 'refused', reason: 'MANAGES_SELF' });
    expect(by(14)).toMatchObject({ outcome: 'refused', reason: 'NO_KEY' });
    expect(by(15)).toMatchObject({ outcome: 'waiting', waitingOn: 8 });
    expect(by(16)).toMatchObject({ outcome: 'new', manager: { row: '901' } });
    // A single word that is somebody's name in the file is a name.
    expect(by(17)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_IS_A_NAME' });
    expect(result.counts).toEqual({ new: 4, here: 0, refused: 11, waiting: 2 });
    expect(result.total).toBe(17);
  });

  it('finds a ring of any length, and waits every line below it', async () => {
    const { by } = await judge([
      ['A', 'a@x.test', 'A', 'C', ''],
      ['B', 'b@x.test', 'B', 'A', ''],
      ['C', 'c@x.test', 'C', 'B', ''],
      ['D', 'd@x.test', 'D', 'C', ''],
      ['E', 'e@x.test', 'E', 'D', ''],
    ]);
    for (const line of [1, 2, 3]) expect(by(line)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [1, 2, 3].filter((other) => other !== line) });
    expect(by(4)).toMatchObject({ outcome: 'waiting', waitingOn: 3 });
    expect(by(5)).toMatchObject({ outcome: 'waiting', waitingOn: 4 });
  });

  it('finds a ring through a line refused for something else', async () => {
    const { by } = await judge([
      ['A', 'a@x.test', 'A', 'B', 'not a date'],
      ['B', 'b@x.test', 'B', 'A', ''],
    ]);
    expect(by(1)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL' });
    expect(by(2)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [1] });
  });

  it('tells a key a row outside the importer\'s reach holds only as taken, and never makes that row a manager', async () => {
    const { by } = await judge(
      [
        ['HIDDEN', 'new@x.test', 'New', '', ''],
        ['E2', 'e2@x.test', 'Two', 'HIDDEN', ''],
        ['E3', 'e3@x.test', 'Three', 'gone@x.test', ''],
      ],
      { hidden: { row: '7', reached: false }, 'gone@x.test': { row: '8', reached: false } },
    );
    expect(by(1)).toMatchObject({ outcome: 'refused', reason: 'ALREADY_EXISTS', column: 'employees.staff_ref' });
    expect(by(1).row).toBeUndefined();
    expect(by(2)).toMatchObject({ outcome: 'waiting', waitingOn: 1 });
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NOT_FOUND' });
  });

  it('refuses a line whose two keys are two people already there, and a manager cell that fits two', async () => {
    const { by } = await judge(
      [
        ['P1', 'p2@x.test', 'Mixed', '', ''],
        ['Q1', 'q@x.test', 'Q', 'shared', ''],
        ['shared', 'r@x.test', 'R', '', ''],
      ],
      { p1: { row: '1', reached: true }, 'p2@x.test': { row: '2', reached: true }, shared: { row: '3', reached: true } },
    );
    expect(by(1)).toMatchObject({ outcome: 'refused', reason: 'KEYS_DISAGREE' });
    // `shared` is line 3's staff number and row 3's address: here, so one person.
    expect(by(3)).toMatchObject({ outcome: 'here', row: '3' });
    expect(by(2)).toMatchObject({ outcome: 'new', manager: { row: '3' } });
  });

  it('asks the database once per key column, for every key and each manager cell the file does not hold', async () => {
    const { asked } = await judge([
      ['E1', 'a@x.test', 'A', 'OUT', ''],
      ['E2', 'b@x.test', 'B', 'E1', ''],
    ]);
    expect(asked).toEqual([['E1', 'E2', 'OUT'], ['a@x.test', 'b@x.test', 'OUT', 'E1']]);
  });

  it('a line for somebody already there changes their manager only with the update of their row', async () => {
    const people = { old: { row: '900', reached: true, manager: '901' }, boss: { row: '901', reached: true, manager: null }, top: { row: '902', reached: true, manager: null } };
    const lines = [
      ['OLD', 'old@x.test', 'Old', 'BOSS', ''],
      ['TOP', 'top@x.test', 'Top', 'E3', ''],
      ['E3', 'e3@x.test', 'Three', '', ''],
      ['BOSS', 'boss@x.test', 'Boss', '', ''],
    ];
    const held = await judge(lines, people, { may: ['902'] });
    // The manager it has: nothing changes, nothing asked.
    expect(held.by(1)).toMatchObject({ outcome: 'here', row: '900' });
    expect(held.by(1).changesManager).toBeUndefined();
    expect(held.by(2)).toMatchObject({ outcome: 'here', row: '902', changesManager: true, manager: { line: 3 } });
    expect(held.by(4)).toMatchObject({ outcome: 'here', row: '901' });
    const none = await judge(lines, people);
    expect(none.by(2)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NEEDS_UPDATE', column: 'employees.manager_id' });
    // A line it would manage is a new person: their manager is part of their create.
    expect(none.by(3)).toMatchObject({ outcome: 'new' });
  });

  it('refuses a ring a change to somebody already there would close, through the file and the people there', async () => {
    const people = { old: { row: '900', reached: true, manager: null }, mid: { row: '903', reached: true, manager: '900' } };
    // OLD takes new line 2 as manager, and line 2 is managed by OLD: a ring of two through a person already there.
    const file = await judge([
      ['OLD', 'old@x.test', 'Old', 'E2', ''],
      ['E2', 'e2@x.test', 'Two', 'OLD', ''],
      ['E3', 'e3@x.test', 'Three', 'E2', ''],
    ], people, { may: ['900'] });
    expect(file.by(1)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [2] });
    expect(file.by(2)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [1] });
    expect(file.by(3)).toMatchObject({ outcome: 'waiting', waitingOn: 2 });
    // OLD takes MID, and MID's manager is OLD already: the ring closes in the database.
    const stored = await judge([['OLD', 'old@x.test', 'Old', 'MID', '']], people, { may: ['900'], above: { '903': '900', '900': null } });
    expect(stored.by(1)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [] });
    // Without the chain above it, the same change stands.
    const open = await judge([['OLD', 'old@x.test', 'Old', 'MID', '']], { ...people, mid: { row: '903', reached: true, manager: null } }, { may: ['900'], above: { '903': null } });
    expect(open.by(1)).toMatchObject({ outcome: 'here', changesManager: true, manager: { row: '903' } });
  });
});

describe('pass 2', () => {
  const header = ['ref', 'email', 'manager', 'start', 'where', 'job', 'team', 'from', 'hours'];
  const mapped = { ref: 'employees.staff_ref', email: 'employees.work_email', start: 'employment.start_date', where: 'employees.location_id', job: 'employees.position_id', team: 'positions.department_id', from: 'terms.valid_from', hours: 'terms.hours' };
  /** Rows already there, by table and lower-cased name. */
  const stored: Record<string, Record<string, RowHit>> = {
    locations: { leeds: { row: '1', reached: true, values: {} }, hidden: { row: '2', reached: false, values: {} } },
    departments: { kitchen: { row: '10', reached: true, values: {} }, floor: { row: '11', reached: true, values: {} } },
    positions: { chef: { row: '20', reached: true, values: { department_id: 10 } }, secret: { row: '21', reached: false, values: { department_id: 10 } } },
  };

  async function plan(lines: string[][], may: string[] = ['positions', 'departments'], needs?: Record<string, string[]>) {
    const mapping = resolvePeopleMapping(shape, header, mapped);
    const one = await passOne({ shape, mapping, records: lines, sameKey: () => (value) => value.toLowerCase(), lookup: () => Promise.resolve(new Map()) });
    const two = await passTwo({
      shape,
      mapping,
      records: lines,
      lines: one.lines,
      start: { table: 'employment', column: 'start_date' },
      sameName: () => (value) => value.toLowerCase(),
      findNames: (ref, _column, names) => Promise.resolve(new Map(names.flatMap((name) => (stored[ref]?.[name.toLowerCase()] === undefined ? [] : [[name.toLowerCase(), stored[ref][name.toLowerCase()]!] as const])))),
      mayCreate: (ref) => may.includes(ref),
      ...(needs === undefined ? {} : { needs: (ref: string) => needs[ref] ?? [] }),
    });
    return { two, by: (line: number) => one.lines[line - 1]! };
  }
  /** A line; its first day is 5 January unless it says otherwise (every new person gets their dated terms). */
  const line = (ref: string, cells: Partial<Record<'manager' | 'start' | 'where' | 'job' | 'team' | 'from' | 'hours', string>>): string[] =>
    [ref, `${ref.toLowerCase()}@x.test`, cells.manager ?? '', cells.start ?? '2026-01-05', cells.where ?? '', cells.job ?? '', cells.team ?? '', cells.from ?? '', cells.hours ?? ''];

  it('finds what must be there, and plans what is made: a department before its position', async () => {
    const { two, by } = await plan([
      line('A', { where: 'Leeds', job: 'Chef' }),
      line('B', { where: 'York' }),
      line('C', { where: 'Hidden' }),
      line('D', { job: 'Porter', team: 'Kitchen' }),
      line('E', { job: 'Runner', team: 'Bar' }),
      line('F', { job: 'runner' }),
    ]);
    expect(by(1)).toMatchObject({ outcome: 'new' });
    expect(two.plans.get(1)!.links).toEqual(new Map([['employees.location_id', { row: '1' }], ['employees.position_id', { row: '20' }]]));
    expect(by(2)).toMatchObject({ outcome: 'refused', reason: 'NOT_FOUND', column: 'employees.location_id' });
    // A row outside the importer's reach is not found either: nothing of it is said.
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'NOT_FOUND' });
    expect(two.willCreate).toEqual({ positions: [{ name: 'Porter', within: 'Kitchen' }, { name: 'Runner', within: 'Bar' }], departments: [{ name: 'Bar' }] });
    // The department is made first; a line naming the new position without one joins the line that gives it.
    expect(two.made.map((row) => `${row.table}:${row.name}`)).toEqual(['departments:Bar', 'positions:Porter', 'positions:Runner']);
    expect(by(6)).toMatchObject({ outcome: 'new' });
    expect(two.plans.get(6)!.links.get('employees.position_id')).toEqual(two.plans.get(5)!.links.get('employees.position_id'));
  });

  it('a position already there keeps its department, and two departments for one new position make neither', async () => {
    const { two, by } = await plan([
      line('A', { job: 'Chef', team: 'Kitchen' }),
      line('B', { job: 'Chef', team: 'Floor' }),
      line('C', { job: 'Cook', team: 'Kitchen' }),
      line('D', { job: 'Cook', team: 'Pantry' }),
      line('E', { job: 'cook' }),
      line('F', { job: 'Secret' }),
      line('G', { job: 'Waiter' }),
    ]);
    expect(by(1)).toMatchObject({ outcome: 'new' });
    expect(by(2)).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DIFFERS', column: 'positions.department_id' });
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DISAGREES', lines: [4] });
    expect(by(4)).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DISAGREES', lines: [3] });
    expect(by(5)).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DISAGREES', lines: [3, 4] });
    expect(by(6)).toMatchObject({ outcome: 'refused', reason: 'ALREADY_EXISTS', column: 'employees.position_id' });
    // A new position must have a department, and no line gives one.
    expect(by(7)).toMatchObject({ outcome: 'refused', reason: 'WITHIN_NEEDED' });
    expect(two.willCreate).toEqual({ positions: [], departments: [] });
  });

  it('refuses a line needing a row the importer may not add, and what waits on it', async () => {
    const { two, by } = await plan([line('A', { job: 'Porter', team: 'Bar' }), line('B', { manager: 'A' }), line('C', { job: 'Porter', team: 'Bar' })], ['positions']);
    expect(by(1)).toMatchObject({ outcome: 'refused', reason: 'CANNOT_CREATE', column: 'positions.department_id' });
    expect(by(2)).toMatchObject({ outcome: 'waiting', waitingOn: 1 });
    expect(two.willCreate).toEqual({ positions: [], departments: [] });
  });

  it('starts a dated part on the file\'s date, else the person\'s first day, never today', async () => {
    const { two, by } = await plan([
      line('A', { from: '2026-02-01', hours: '30', start: '2026-01-05' }),
      line('B', { hours: '30', start: '2026-01-05' }),
      line('C', { hours: '30', start: '' }),
      line('D', { start: '2026-01-05' }),
      line('E', { start: '' }),
    ]);
    expect(two.plans.get(1)!.firstFrom.get('terms')).toBe('2026-02-01');
    expect(two.plans.get(2)!.firstFrom.get('terms')).toBe('2026-01-05');
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'NO_FIRST_DATE', column: 'terms.valid_from' });
    // Every part, filled or empty, is written for every new person a dated one starts on their first day.
    expect(two.plans.get(4)!).toMatchObject({ parts: ['employment', 'terms'], filled: ['employment'] });
    expect(two.plans.get(4)!.firstFrom.get('terms')).toBe('2026-01-05');
    expect(two.plans.get(1)!).toMatchObject({ parts: ['employment', 'terms'], filled: ['employment', 'terms'] });
    // A line with no cell of any part, and no first day, still owes its dated part a date.
    expect(by(5)).toMatchObject({ outcome: 'refused', reason: 'NO_FIRST_DATE', column: 'terms.valid_from' });
  });

  it('refuses a new line leaving empty a column a row of theirs cannot be made without, as the write would', async () => {
    const needs = { employees: ['work_email'], employment: ['employee_id', 'start_date'], terms: ['employee_id', 'valid_from', 'hours'] };
    const { two, by } = await plan(
      [line('A', { hours: '30' }), line('B', {}), line('C', { hours: '30', start: '' }), ['D', '', '', '2026-01-05', '', '', '', '', '30']],
      ['positions', 'departments'],
      needs,
    );
    // The link to the person and a dated part's first date are the import's to fill.
    expect(by(1)).toMatchObject({ outcome: 'new' });
    expect(two.plans.get(1)!.parts).toEqual(['employment', 'terms']);
    expect(by(2)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'terms.hours', detail: 'REQUIRED' });
    expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'employment.start_date', detail: 'REQUIRED' });
    expect(by(4)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'employees.work_email', detail: 'REQUIRED' });
  });
});
