// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PASS 1 OF A PEOPLE FILE, ON ITS OWN: the mapping a file may have, and what
 * each line is before anything is written. No database: the people already
 * there are a map, compared as the database would compare them.
 */
import type { PersonImport } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import type { ResolvedColumn, ResolvedTable } from '../src/crud/identifiers.js';
import { passOne, resolvePeopleMapping, type KeyHit, type PeopleImportShape } from '../src/people-accounts/import-plan.js';

type Col = { name: string; type?: 'text' | 'date' | 'int'; staff?: true; pk?: true; code?: true };

function table(name: string, columns: Col[], extra: { belongs?: unknown[]; keyField?: string } = {}): ResolvedTable {
  const resolved = new Map<string, ResolvedColumn>(
    columns.map((one) => [one.name, { name: one.name, logicalType: one.type ?? 'text', nullable: one.pk !== true, isPrimaryKey: one.pk === true, masked: false, secret: false, textish: (one.type ?? 'text') === 'text' } as ResolvedColumn]),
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
  parts: [{ table: 'employment', via: 'employee_id' }],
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
(shape.tables as Map<string, ResolvedTable>).set('positions', table('positions', [id, { name: 'name' }, { name: 'department_id', type: 'int' }]));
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
async function judge(lines: string[][], here: Record<string, KeyHit> = {}) {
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
    // Already there by its key: left as it is, its manager cell unread.
    expect(by(10)).toMatchObject({ outcome: 'here', row: '900' });
    // A manager who is a line already there is that person's row.
    expect(by(11)).toMatchObject({ outcome: 'new', manager: { row: '900' } });
    expect(by(12)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'employment.start_date', detail: 'BAD_DATE' });
    expect(by(13)).toMatchObject({ outcome: 'refused', reason: 'MANAGES_SELF' });
    expect(by(14)).toMatchObject({ outcome: 'refused', reason: 'NO_KEY' });
    expect(by(15)).toMatchObject({ outcome: 'waiting', waitingOn: 8 });
    expect(by(16)).toMatchObject({ outcome: 'new', manager: { row: '901' } });
    // A single word that is somebody's name in the file is a name.
    expect(by(17)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_IS_A_NAME' });
    expect(result.counts).toEqual({ new: 4, here: 1, refused: 10, waiting: 2 });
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
});
