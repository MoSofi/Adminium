// SPDX-License-Identifier: MIT
/**
 * A COLUMN AN APP MARKS HIDDEN, ON THE PAGES ADMINIUM MAKES.
 *
 * "Keeps the column off forms and lists": a page whose app names no columns
 * listed it all the same, and so did every list of related rows, which borrows
 * that page's columns. The mark is about what is drawn, not who may read: the
 * column still travels with the row.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pagesRepo } from '@adminium/meta';

import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.49' }));

const page = (ref: string, rows: string, order: number, config?: Record<string, unknown>) => ({ ref, template: 'page-crud', title: { key: `t.${ref}`, fallback: ref }, nav: { group: 'menu', icon: 'list', order }, bindings: { rows }, ...(config === undefined ? {} : { config }) });
const MENU = {
  kind: 'app',
  manifestVersion: 1,
  key: 'menu',
  name: 'Menu',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.menu.desc', fallback: 'A menu.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.49', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'menu', label: { 'en-US': 'Menu' }, order: 1 }],
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'items',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'name', type: 'text', maxLength: 80 },
          { ref: 'price', type: 'money', nullable: true },
          { ref: 'net', type: 'money', nullable: true, hidden: true },
          { ref: 'batch', type: 'int', hidden: true },
        ],
      },
    ],
  },
  pages: [page('menu-items', 'items', 1), page('menu-books', 'items', 2, { columns: ['name', 'net'] })],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
};

interface Spec {
  name: string;
  hidden?: boolean;
}

describe('a column an app marks hidden', () => {
  let s: WholeServer;
  const stored = async (slug: string) => (await pagesRepo(s.meta).findBySlug(s.connectionId, slug))!;
  const columnsOf = async (slug: string): Promise<Spec[]> => ((await stored(slug)).config as unknown as { config: { columns: Spec[] } }).config.columns;

  beforeAll(async () => {
    s = await wholeServer('sqlite', MENU, { people: {} });
  }, 180_000);
  afterAll(async () => {
    await s?.close();
  });

  it('is on no list of a page that names no columns; one a new row needs keeps its field', async () => {
    const columns = await columnsOf('menu-items');
    expect(columns.filter((column) => column.hidden !== true).map((column) => column.name)).toEqual(['name', 'price']);
    expect(columns.find((column) => column.name === 'net')).toBeUndefined();
    expect(columns.find((column) => column.name === 'batch')).toMatchObject({ hidden: true });
  });

  it('is on the list of a page that names it', async () => {
    expect((await columnsOf('menu-books')).filter((column) => column.hidden !== true).map((column) => column.name)).toEqual(['name', 'net']);
  });

  it('is said to the dashboard, which leaves it off the record and its form', async () => {
    const reply = await s.send('owner', 'GET', `/api/v1/pages/${(await stored('menu-items')).id}`);
    expect(reply.statusCode, reply.body).toBe(200);
    const { columns } = (reply.json() as { columnFacts: { columns: { spec: Spec; required: boolean }[] } }).columnFacts;
    expect(columns.filter((column) => column.spec.hidden === true).map((column) => [column.spec.name, column.required])).toEqual([['net', false], ['batch', true]]);
  });

  it('still travels with the row: the mark hides nothing from who may read the table', async () => {
    expect(said(await s.make('owner', 'items', { name: 'Tea', net: 2, batch: 7 }))).toBe('ok');
    const rows = (await s.send('owner', 'GET', `/api/v1/data/${s.connectionId}/${s.t('items')}`)).json() as { data: Record<string, unknown>[] };
    expect(rows.data[0]).toMatchObject({ name: 'Tea', batch: 7 });
    expect(rows.data[0]).toHaveProperty('net');
  });
});
