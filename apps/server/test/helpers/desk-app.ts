// SPDX-License-Identifier: AGPL-3.0-only
/** The smallest app a whole server installs, for a test about the server's own settings. */
const idColumn = { ref: 'id', type: 'int', role: 'pk' };
export function deskApp(): Record<string, unknown> {
  const en = (value: string) => ({ 'en-US': value });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'desk',
    name: 'Desk',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.desk.desc', fallback: 'A desk.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.38', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'desk', label: en('Desk'), order: 1 }],
    requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'name', columns: [idColumn, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'desk-notes', template: 'page-crud', title: { key: 't.notes', fallback: 'Notes' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}
