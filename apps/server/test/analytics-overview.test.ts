// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Overview, on the whole server over each meta engine:
 *
 * - `GET /api/v1/analytics/overview` draws the automatic board of a database for the person asking: the figures over
 *   the table its monthly line is dated by follow the place's period, the monthly line keeps the last 12 months, a
 *   figure over a table they may not read is left out, and one over a table they read only some rows of is left out
 *   and said;
 * - `POST /api/v1/analytics/overview` saves it as a board of its own, kept in the place (out of the rail), once.
 *
 * The shaping itself (`shapeForReader`, `packLayout`) is checked on its own below.
 */
import { pagesRepo } from '@adminium/meta';
import type { PageLayout } from '@adminium/engine/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ResolvedTable } from '../src/crud/identifiers.js';
import { packLayout, shapeForReader } from '../src/routes/analytics/overview.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const id = { ref: 'id', type: 'int', role: 'pk' };
const ORDERS_READ = ['table:@orders:read', 'table:@customers:read'];

const shop = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'shop',
  name: 'Shop',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'A shop.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.47' },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'customers',
        keyField: 'name',
        columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }],
      },
      {
        ref: 'orders',
        keyField: 'ref',
        belongs: [{ column: 'owner_id', set: 'team' }],
        indexes: [['owner_id']],
        columns: [
          id,
          { ref: 'ref', type: 'text', maxLength: 20, nullable: true },
          { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
          { ref: 'placed_at', type: 'timestamptz', nullable: true },
          { ref: 'total', type: 'decimal', scale: 2, default: 0 },
          { ref: 'status', type: 'text', maxLength: 20, nullable: true },
          { ref: 'owner_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } },
        ],
      },
    ],
  },
  roles: [
    { key: 'manager', name: 'Manager', permissions: ORDERS_READ },
    { key: 'desk', name: 'Desk', permissions: ['table:@customers:read'] },
    { key: 'rep', name: 'Rep', permissions: ORDERS_READ, limits: { orders: { rows: { read: { reach: 'own' } } } } },
  ],
  pages: [{ ref: 'orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** The figures' bindings of a board, by the table they read. */
function bindingsOf(board: Doc): { widget: string; title: unknown; table: string; window: Doc | undefined }[] {
  return (board['config'].layout.items as Doc[]).map((item) => ({
    widget: item['widget'],
    title: item['config'].title,
    table: item['config'].binding?.source?.name,
    window: item['config'].binding?.window,
  }));
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the Analytics Overview [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', shop(), { meta: handle.meta, people: { manager: ['manager'], desk: ['desk'], rep: ['rep'], nobody: [] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('draws the automatic board, its figures over the dated table following the place’s period', async () => {
      const res = await s.get('manager', '/api/v1/analytics/overview');
      expect(said(res), res.body).toBe('ok');
      const data = (res.json() as Doc).data;
      expect(data.connections).toEqual([{ id: s.connectionId, name: 'Whole', engine: 'sqlite' }]);
      expect(data.connectionId).toBe(s.connectionId);
      expect(data.saved).toBeNull();
      expect(data.heldToRows).toBe(false);
      expect(data.canSave).toBe(false);
      expect(data.board.template).toBe('page-dashboard');

      const figures = bindingsOf(data.board);
      const orders = s.t('orders').split('.').pop()!;
      const hero = figures.find((one) => one.widget === 'chart-line-area')!;
      expect(hero.table).toBe(orders);
      expect(hero.window).toEqual({ column: 'placed_at', last: 12, unit: 'month' });
      // Every other figure over the orders follows the place's period and "Compare with"; none still says "(30d)".
      const following = figures.filter((one) => one.table === orders && one !== hero);
      expect(following.length).toBeGreaterThan(0);
      for (const one of following) {
        expect(one.window).toMatchObject({ param: 'period', compareParam: 'compare' });
        expect(String(one.title)).not.toMatch(/\(30d\)$/u);
      }
      // Packed: no two figures share a cell.
      const cells = new Set<string>();
      for (const item of data.board.config.layout.items as Doc[]) {
        for (let y = item['y']; y < item['y'] + item['h']; y += 1) {
          for (let x = item['x']; x < item['x'] + item['w']; x += 1) {
            expect(cells.has(`${x},${y}`)).toBe(false);
            cells.add(`${x},${y}`);
          }
        }
      }
    });

    it('leaves out the figures over a table the reader may not read, and says when rows hold some back', async () => {
      const desk = (await s.get('desk', '/api/v1/analytics/overview')).json() as Doc;
      const orders = s.t('orders').split('.').pop()!;
      // The desk reads the customers alone: their count stays, every figure over the orders is left out.
      expect(bindingsOf(desk.data.board).filter((one) => one.table !== undefined).map((one) => one.table)).toEqual([s.t('customers').split('.').pop()]);
      expect(desk.data.heldToRows).toBe(false);

      const rep = (await s.get('rep', '/api/v1/analytics/overview')).json() as Doc;
      expect(rep.data.heldToRows).toBe(true);
      expect(bindingsOf(rep.data.board).every((one) => one.table !== orders)).toBe(true);

      const nobody = (await s.get('nobody', '/api/v1/analytics/overview')).json() as Doc;
      expect(nobody.data).toMatchObject({ connections: [], connectionId: null, saved: null, board: null });
    });

    it('saves the Overview as a board kept in the place, once, for who may make pages', async () => {
      const automatic = ((await s.get('owner', `/api/v1/analytics/overview?connectionId=${s.connectionId}`)).json() as Doc).data;
      expect(automatic.canSave).toBe(true);
      const body = { connectionId: s.connectionId, title: 'Overview', layout: automatic.board.config.layout };

      const refused = await s.send('manager', 'POST', '/api/v1/analytics/overview', body);
      expect(refused.statusCode).toBe(403);

      const first = await s.send('owner', 'POST', '/api/v1/analytics/overview', body);
      expect(said(first), first.body).toBe('ok');
      const { pageId, slug } = (first.json() as Doc).data;
      expect(slug).toBe('overview');
      const again = (await s.send('owner', 'POST', '/api/v1/analytics/overview', body)).json() as Doc;
      expect(again.data).toEqual({ pageId, slug });

      const page = (await pagesRepo(s.meta).findById(pageId))!;
      expect(page).toMatchObject({ place: 'overview', type: 'page-dashboard', navGroup: null, origin: 'user' });
      expect(((page.config as Doc)['config'] as Doc)['layout'].items).toHaveLength(automatic.board.config.layout.items.length);

      // The place shows the saved board from now on; the menu keeps it out of the rail, as a board of the place.
      const saved = ((await s.get('owner', '/api/v1/analytics/overview')).json() as Doc).data;
      expect(saved).toMatchObject({ saved: { pageId, slug, title: 'Overview' }, board: null });
      const boot = ((await s.get('owner', '/api/v1/bootstrap')).json() as Doc).data;
      expect((boot.hiddenPages as Doc[]).find((item) => item['slug'] === 'overview')).toMatchObject({ board: true, place: 'overview' });
      expect((boot.nav.groups as Doc[]).flatMap((group) => group['items'] as Doc[]).some((item) => item['slug'] === 'overview')).toBe(false);

      const bad = await s.send('owner', 'POST', '/api/v1/analytics/overview', { ...body, layout: { version: 1, items: 'none' } });
      expect(bad.statusCode).toBe(422);
    });
  });
}

describe('shaping the Overview for a reader', () => {
  const table = (name: string): ResolvedTable => ({ id: `main.${name}`, schema: 'main', name, primaryKey: ['id'], columns: new Map() }) as unknown as ResolvedTable;
  const item = (i: string, widget: string, x: number, y: number, w: number, binding: Doc | undefined, title?: string): PageLayout['items'][number] => ({
    i,
    widget,
    x,
    y,
    w,
    h: 3,
    config: { ...(title === undefined ? {} : { title }), ...(binding === undefined ? {} : { binding }) },
  });
  const layout: PageLayout = {
    version: 1,
    items: [
      item('k1', 'kpi-stat-card', 0, 0, 3, { source: { name: 'orders' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'value' }] }, 'Orders'),
      item('k2', 'kpi-stat-card', 3, 0, 3, { source: { name: 'orders' }, shape: 'metric+delta', aggregations: [{ fn: 'count', alias: 'value' }], window: { column: 'placed_at', last: 30, unit: 'day', compareToPrior: true } }, 'New orders (30d)'),
      item('k3', 'kpi-stat-card', 6, 0, 3, { source: { name: 'customers' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'value' }] }, 'Customers'),
      item('k4', 'kpi-stat-card', 9, 0, 3, { source: { name: 'secrets' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'value' }] }, 'Secrets'),
      item('hero', 'chart-line-area', 0, 3, 8, { source: { name: 'orders' }, shape: 'timeseries', bucket: { column: 'placed_at', unit: 'month' }, aggregations: [{ fn: 'count', alias: 'value' }] }),
      item('note', 'markdown-note', 8, 3, 4, undefined),
    ],
  };
  const tableOf = (binding: { source: { name: string } }) => (binding.source.name === 'missing' ? null : table(binding.source.name));

  it('makes the dated table’s figures follow the period, keeps the line to 12 months, and packs the rest', async () => {
    const shaped = await shapeForReader(layout, tableOf, async (one) => (one.name === 'secrets' ? 'none' : 'whole'));
    expect(shaped.heldToRows).toBe(false);
    const byId = new Map(shaped.layout.items.map((one) => [one.i, one]));
    expect(byId.has('k4')).toBe(false);
    expect((byId.get('k1')!.config['binding'] as Doc)['window']).toEqual({ column: 'placed_at', last: 30, unit: 'day', param: 'period', compareParam: 'compare' });
    expect((byId.get('k1')!.config['binding'] as Doc)['shape']).toBe('metric+delta');
    expect(byId.get('k2')!.config['title']).toBe('New orders');
    expect((byId.get('k2')!.config['binding'] as Doc)['window']).toEqual({ column: 'placed_at', last: 30, unit: 'day', param: 'period', compareParam: 'compare' });
    expect((byId.get('k2')!.config['binding'] as Doc)['v']).toBe(2);
    // Another table's figure keeps what it counts.
    expect((byId.get('k3')!.config['binding'] as Doc)['window']).toBeUndefined();
    expect((byId.get('hero')!.config['binding'] as Doc)['window']).toEqual({ column: 'placed_at', last: 12, unit: 'month' });
    // The note stays; the hole the secret figure left is filled.
    expect(byId.has('note')).toBe(true);
    expect(byId.get('k3')!.x).toBe(6);
  });

  it('leaves out a figure over rows held back, and says so', async () => {
    const shaped = await shapeForReader(layout, tableOf, async (one) => (one.name === 'orders' ? 'some' : 'whole'));
    expect(shaped.heldToRows).toBe(true);
    expect(shaped.layout.items.map((one) => one.i)).toEqual(['k3', 'k4', 'note']);
  });

  it('packs figures into the first place each fits, in the order they were drawn', () => {
    const packed = packLayout([item('a', 'x', 6, 0, 6, undefined), item('b', 'x', 0, 4, 12, undefined), item('c', 'x', 0, 9, 4, undefined)]);
    expect(packed.map((one) => [one.i, one.x, one.y])).toEqual([
      ['a', 0, 0],
      ['b', 0, 3],
      ['c', 6, 0],
    ]);
  });
});
