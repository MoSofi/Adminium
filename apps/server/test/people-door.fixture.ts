// SPDX-License-Identifier: AGPL-3.0-only
/** An app with a table of people, the roles its door gives, and the kinds of account the door must tell apart. */

import { LEAVE_MIN } from '@adminium/manifest';

const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = (ref: string, extra: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true }, ...extra });
const screens = ['table:@employees:read', 'page:@hr-people:view', 'app:@:staff'];
const ownRows = { employees: { rows: { read: { reach: 'own' } } } };

export function peopleApp(key = 'hr'): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key,
    name: 'People',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.hr.desc', fallback: 'People.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'hr', label: { 'en-US': 'People' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'locations', columns: [id, { ref: 'time_zone', type: 'text', maxLength: 64 }] },
        {
          ref: 'employees',
          belongs: [{ column: 'user_id', identity: true }],
          columns: [
            id,
            staff('user_id', { unique: true }),
            { ref: 'full_name', type: 'text', maxLength: 80, nullable: true },
            { ref: 'work_email', type: 'text', maxLength: 320, nullable: true },
            { ref: 'location_id', type: 'fk', references: 'locations', nullable: true },
            { ref: 'manager_id', type: 'fk', references: 'employees', nullable: true },
            staff('manager_user_id', { rules: { staff: true, copy: { via: 'manager_id', from: 'user_id', mode: 'always', follow: true, clearsWithLink: true } } }),
            { ref: 'listed', type: 'bool', default: true },
          ],
        },
        { ref: 'employment', columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, { ref: 'start_date', type: 'date' }] },
      ],
    },
    staffAccounts: {
      table: 'employees',
      identity: 'user_id',
      address: 'work_email',
      start: { table: 'employment', via: 'employee_id', column: 'start_date' },
      zone: { via: 'location_id', table: 'locations', column: 'time_zone' },
    },
    roles: [
      { key: 'starter', name: 'Starter', screensOnly: true, invitedByApp: 'before-start', permissions: screens, limits: ownRows },
      { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: screens, limits: ownRows },
      { key: 'manager', name: 'Manager', screensOnly: true, followsFrom: { table: 'employees', column: 'manager_user_id', while: { column: 'listed', in: [true] } }, permissions: screens, limits: ownRows },
      { key: 'hr', name: 'HR', screensOnly: true, permissions: ['people:@:manage', 'table:@employment:read', ...screens] },
      { key: 'hr-own', name: 'HR, own rows', screensOnly: true, permissions: ['people:@:manage', ...screens], limits: ownRows },
      { key: 'confidential', name: 'Confidential', screensOnly: true, permissions: screens },
    ],
    pages: [{ ref: 'hr-people', template: 'page-crud', title: { key: 't.people', fallback: 'People' }, nav: { group: 'hr', icon: 'list', order: 1 }, bindings: { rows: 'employees' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

/** The `personImport` block of {@link peopleImportApp}: people by their staff number or address, each with an employment row, private details, dated terms and a position. */
export function personImportBlock(): Record<string, unknown> {
  return {
    root: 'employees',
    keys: ['staff_ref', 'work_email'],
    self: { column: 'manager_id', header: 'manager' },
    parts: [{ table: 'employment', via: 'employee_id' }, { table: 'employee_private', via: 'employee_id' }, { table: 'terms', via: 'employee_id', firstFrom: 'valid_from' }],
    findOrCreate: [{ column: 'position_id', table: 'positions', by: 'name', within: { column: 'department_id', table: 'departments', by: 'name' } }],
  };
}

/**
 * {@link peopleApp} with what a file of people needs: a staff number, a unique
 * address, positions in departments, one employment row per person, one row
 * of private details per person as the real HR app has it (theirs to read and
 * fill in, `access: named`), dated terms, HR roles that may add rows (one may
 * also change people), and the `personImport` block.
 */
export function peopleImportApp(key = 'hr'): Record<string, unknown> {
  const app = peopleApp(key);
  const schema = app['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] };
  const employees = schema.tables.find((table) => table.ref === 'employees')!;
  employees.columns.find((column) => column['ref'] === 'work_email')!['unique'] = true;
  employees.columns.push({ ref: 'staff_ref', type: 'text', maxLength: 32, nullable: true, unique: true }, { ref: 'position_id', type: 'fk', references: 'positions', nullable: true });
  schema.tables.find((table) => table.ref === 'employment')!.columns.find((column) => column['ref'] === 'employee_id')!['unique'] = true;
  // A dated series, one row per person per date, with which account it is copied as: never a file's to write.
  schema.tables.push({
    ref: 'terms',
    belongs: [{ column: 'person_user_id', identity: true }],
    unique: [['employee_id', 'valid_from']],
    columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, staff('person_user_id'), { ref: 'valid_from', type: 'date' }, { ref: 'hours', type: 'int', nullable: true }],
  } as never);
  // What is only the person's: one row each, named as theirs by a copy of their account, every column theirs to fill in later.
  schema.tables.push({
    ref: 'employee_private',
    access: 'named',
    belongs: [{ column: 'person_user_id', identity: true }],
    columns: [
      id,
      { ref: 'employee_id', type: 'fk', references: 'employees', unique: true },
      staff('person_user_id', { rules: { staff: true, copy: { via: 'employee_id', from: 'user_id', mode: 'always', follow: true } } }),
      { ref: 'phone', type: 'text', maxLength: 40, nullable: true, rules: { personal: true } },
      { ref: 'home_address', type: 'text', maxLength: 300, nullable: true, rules: { personal: true } },
    ],
  } as never);
  const theirOwn = ['table:@employee_private:read', 'table:@employee_private:read_pii', 'table:@employee_private:update'];
  for (const role of app['roles'] as { key: string; permissions: string[]; limits?: Record<string, unknown> }[]) {
    if (role.key !== 'starter' && role.key !== 'employee') continue;
    role.permissions = [...role.permissions, ...theirOwn];
    role.limits = { ...role.limits, employee_private: { rows: { read: { reach: 'own' }, update: { reach: 'own' } }, writable: ['phone', 'home_address'] } };
  }
  schema.tables.unshift(
    { ref: 'departments', columns: [id, { ref: 'name', type: 'text', maxLength: 80, unique: true }] },
    { ref: 'positions', columns: [id, { ref: 'name', type: 'text', maxLength: 80, unique: true }, { ref: 'department_id', type: 'fk', references: 'departments' }] },
  );
  const adds = ['table:@employees:create', 'table:@employment:create', 'table:@employment:read', 'table:@terms:create', 'table:@terms:read', 'table:@employee_private:create', 'table:@employee_private:read', 'table:@employee_private:read_pii', 'table:@positions:read', 'table:@positions:create', 'table:@departments:read', 'table:@departments:create'];
  (app['roles'] as unknown[]).push(
    { key: 'hr-import', name: 'HR, bringing people in', screensOnly: true, permissions: ['people:@:manage', ...screens, ...adds] },
    { key: 'hr-import-own', name: 'HR, bringing people in, own rows', screensOnly: true, permissions: ['people:@:manage', ...screens, ...adds], limits: ownRows },
    { key: 'hr-import-update', name: 'HR, bringing people in and changing them', screensOnly: true, permissions: ['people:@:manage', 'table:@employees:update', ...screens, ...adds] },
  );
  app['personImport'] = personImportBlock();
  return app;
}
