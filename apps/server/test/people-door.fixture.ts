// SPDX-License-Identifier: AGPL-3.0-only
/** An app with a table of people, the roles its door gives, and the kinds of account the door must tell apart. */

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
    compatibility: { minAdminiumVersion: '0.3.71', engines: ['postgres', 'mysql', 'sqlite'] },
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
