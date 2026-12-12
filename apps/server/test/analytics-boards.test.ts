// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Boards, on the whole server over each meta engine:
 *
 * - `GET /api/v1/analytics/boards` lists every board the person may open, with its figures, where it shows and
 *   whether they may change or move it;
 * - `POST /api/v1/analytics/boards` makes a new, empty board kept in the place, for who may make pages;
 * - `PUT /api/v1/analytics/boards/:pageId/place` shows a board in Pages or back in the place; the menu follows;
 * - `POST /api/v1/analytics/boards/:pageId/figures` puts a figure's card on a board, kept in its history;
 * - `POST /api/v1/analytics/figures/xlsx` hands back a figure's table as an Excel workbook.
 */
import { auditRepo, pagesRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { figuresOf } from '../src/routes/analytics/boards.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const id = { ref: 'id', type: 'int', role: 'pk' };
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
  requiredSchema: { prefixed: true, tables: [{ ref: 'orders', keyField: 'ref', columns: [id, { ref: 'ref', type: 'text', maxLength: 20, nullable: true }, { ref: 'placed_at', type: 'timestamptz', nullable: true }] }] },
  roles: [{ key: 'manager', name: 'Manager', permissions: ['table:@orders:read'] }],
  pages: [{ ref: 'orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** Every nav item of a bootstrap reply, wherever it is filed, with where it was filed. */
function filed(boot: Doc): { where: 'rail' | 'hidden'; item: Doc }[] {
  const rail = ((boot['nav']?.groups ?? []) as Doc[]).flatMap((group) => (group['items'] as Doc[]).map((item) => ({ where: 'rail' as const, item })));
  return [...rail, ...((boot['hiddenPages'] ?? []) as Doc[]).map((item) => ({ where: 'hidden' as const, item }))];
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the Analytics Boards [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', shop(), { meta: handle.meta, people: { manager: ['manager'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('makes a new board kept in the place, and lists it with what it holds', async () => {
      const made = await s.send('owner', 'POST', '/api/v1/analytics/boards', { title: 'Weekly sales' });
      expect(said(made), made.body).toBe('ok');
      const { pageId, slug } = (made.json() as Doc).data;
      expect(slug).toBe('weekly-sales');
      // A second of the same name gets an address of its own.
      expect(((await s.send('owner', 'POST', '/api/v1/analytics/boards', { title: 'Weekly sales' })).json() as Doc).data.slug).toBe('weekly-sales-2');

      const list = (await s.get('owner', '/api/v1/analytics/boards')).json() as Doc;
      expect(list.data.canCreate).toBe(true);
      const board = (list.data.boards as Doc[]).find((one) => one['pageId'] === pageId)!;
      expect(board).toMatchObject({ slug, title: 'Weekly sales', figures: 0, place: 'analytics', appKey: null, canEdit: true, canMove: true, editedBy: 'Owner' });

      const boot = ((await s.get('owner', '/api/v1/bootstrap')).json() as Doc).data;
      expect(filed(boot).find((one) => one.item['slug'] === slug)).toMatchObject({ where: 'hidden', item: { board: true, place: 'analytics' } });
    });

    it('moves a board to Pages and back, the menu following', async () => {
      const list = ((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards as Doc[];
      const board = list.find((one) => one['slug'] === 'weekly-sales')!;

      const toPages = await s.send('owner', 'PUT', `/api/v1/analytics/boards/${board['pageId']}/place`, { place: null });
      expect(said(toPages), toPages.body).toBe('ok');
      expect((toPages.json() as Doc).data).toEqual({ pageId: board['pageId'], place: null });
      let boot = ((await s.get('owner', '/api/v1/bootstrap')).json() as Doc).data;
      expect(filed(boot).find((one) => one.item['slug'] === 'weekly-sales')).toMatchObject({ where: 'rail', item: { board: true } });
      expect(filed(boot).find((one) => one.item['slug'] === 'weekly-sales')!.item['place']).toBeUndefined();

      await s.send('owner', 'PUT', `/api/v1/analytics/boards/${board['pageId']}/place`, { place: 'analytics' });
      boot = ((await s.get('owner', '/api/v1/bootstrap')).json() as Doc).data;
      expect(filed(boot).find((one) => one.item['slug'] === 'weekly-sales')).toMatchObject({ where: 'hidden', item: { place: 'analytics' } });

      expect((await s.send('owner', 'PUT', '/api/v1/analytics/boards/page_nothing/place', { place: null })).statusCode).toBe(404);
      // A list page is no board.
      const crud = (await pagesRepo(s.meta).listAll()).find((page) => page.type === 'page-crud')!;
      expect((await s.send('owner', 'PUT', `/api/v1/analytics/boards/${crud.id}/place`, { place: 'analytics' })).statusCode).toBe(404);
    });

    it('puts a figure on a board at the bottom, kept in its history', async () => {
      const board = (((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards as Doc[]).find((one) => one['slug'] === 'weekly-sales')!;
      const binding = { v: 2, kind: 'table-query', connectionId: s.connectionId, shape: 'single-metric', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }] };
      const card = { widget: 'kpi-stat-card', w: 3, h: 3, title: 'Orders', config: { binding } };
      for (const n of [1, 2]) {
        const added = await s.send('owner', 'POST', `/api/v1/analytics/boards/${board['pageId']}/figures`, card);
        expect(said(added), added.body).toBe('ok');
        expect((added.json() as Doc).data).toMatchObject({ pageId: board['pageId'], slug: 'weekly-sales' });
        void n;
      }
      const page = (await pagesRepo(s.meta).findById(board['pageId']))!;
      const items = ((page.config as Doc)['config'].layout.items as Doc[]).map((item) => ({ widget: item['widget'], x: item['x'], y: item['y'], title: item['config'].title }));
      expect(items).toEqual([
        { widget: 'kpi-stat-card', x: 0, y: 0, title: 'Orders' },
        { widget: 'kpi-stat-card', x: 0, y: 3, title: 'Orders' },
      ]);
      const listed = (((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards as Doc[]).find((one) => one['slug'] === 'weekly-sales')!;
      expect(listed['figures']).toBe(2);
      const history = ((await s.get('owner', `/api/v1/pages/${board['pageId']}/board-changes`)).json() as Doc).data;
      expect((history.changes as Doc[]).map((change) => change['tool'])).toEqual(['add_to_board', 'add_to_board']);

      // A person's own save of the layout is a version too: moved, and the one before kept to put back.
      const layout = (page.config as Doc)['config'].layout as Doc;
      const moved = { ...layout, items: (layout['items'] as Doc[]).map((item, n) => (n === 1 ? { ...item, x: 3, y: 0 } : item)) };
      const saved = await s.send('owner', 'PATCH', `/api/v1/pages/${board['pageId']}/layout`, moved);
      expect(said(saved), saved.body).toBe('ok');
      const after = ((await s.get('owner', `/api/v1/pages/${board['pageId']}/board-changes`)).json() as Doc).data.changes as Doc[];
      expect(after[0]).toMatchObject({ tool: 'layout', summary: { fields: ['moved'], figures: [{ title: 'Orders' }] } });

      // Each version can be looked at, and any of them put back as a new version, with an audit row.
      const first = after[after.length - 1]!;
      const shown = ((await s.get('owner', `/api/v1/pages/${board['pageId']}/board-changes/${String(first['id'])}/version`)).json() as Doc).data;
      expect((shown.layout.items as Doc[]).length).toBe(1);
      expect((await s.send('owner', 'POST', `/api/v1/pages/${board['pageId']}/board-changes/${String(after[0]!['id'])}/restore`)).statusCode).toBe(409);
      const restored = await s.send('owner', 'POST', `/api/v1/pages/${board['pageId']}/board-changes/${String(first['id'])}/restore`);
      expect(said(restored), restored.body).toBe('ok');
      const now = (await pagesRepo(s.meta).findById(board['pageId']))!;
      expect(((now.config as Doc)['config'].layout.items as Doc[]).length).toBe(1);
      const latest = ((await s.get('owner', `/api/v1/pages/${board['pageId']}/board-changes`)).json() as Doc).data.changes as Doc[];
      expect(latest[0]).toMatchObject({ tool: 'restore' });
      const rows = await auditRepo(s.meta).list({ limit: 20 });
      expect(rows.some((row) => row.action === 'page.layout.update' && JSON.stringify(row.changes).includes('"restored"'))).toBe(true);
      // Undoing a person's own change, too, is theirs in the audit log.
      const undone = await s.send('owner', 'POST', `/api/v1/pages/${board['pageId']}/board-changes/${String(latest[0]!['id'])}/undo`);
      expect(said(undone), undone.body).toBe('ok');
      expect((await auditRepo(s.meta).list({ limit: 20 })).some((row) => row.action === 'page.layout.update' && JSON.stringify(row.changes).includes('"undid"') && row.actorKind === 'user')).toBe(true);

      // What it reads has to read; a list page is no board.
      expect((await s.send('owner', 'POST', `/api/v1/analytics/boards/${board['pageId']}/figures`, { ...card, config: { binding: { shape: 'nothing' } } })).statusCode).toBe(422);
      const crud = (await pagesRepo(s.meta).listAll()).find((one) => one.type === 'page-crud')!;
      expect((await s.send('owner', 'POST', `/api/v1/analytics/boards/${crud.id}/figures`, card)).statusCode).toBe(404);
      // Changing a board is its edit grant.
      expect((await s.send('manager', 'POST', `/api/v1/analytics/boards/${board['pageId']}/figures`, card)).statusCode).toBe(403);
    });

    it('hands back a figure’s table as an Excel workbook', async () => {
      const reply = await s.send('manager', 'POST', '/api/v1/analytics/figures/xlsx', {
        title: 'Orders by status',
        columns: [
          { key: 'status', header: 'Status', numeric: false },
          { key: 'value', header: 'Orders', numeric: true },
        ],
        rows: [
          { status: 'paid', value: 12 },
          { status: '=1+1', value: 3 },
        ],
      });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(reply.headers['content-type']).toContain('spreadsheetml.sheet');
      expect(String(reply.headers['content-disposition'])).toContain("filename*=UTF-8''Orders%20by%20status.xlsx");
      const files = unzipSync(new Uint8Array(reply.rawPayload));
      const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
      expect(sheet).toContain('<t xml:space="preserve">paid</t>');
      expect(sheet).toContain('<v>12</v>');
      // A text that looks like a formula stays text.
      expect(sheet).not.toContain('<f>');
      expect((await s.send('manager', 'POST', '/api/v1/analytics/figures/xlsx', { title: 'x', columns: [], rows: [] })).statusCode).toBe(422);
    });

    it('duplicates a board, its cards with it, in the place', async () => {
      const board = (((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards as Doc[]).find((one) => one['slug'] === 'weekly-sales')!;
      const copy = await s.send('owner', 'POST', `/api/v1/analytics/boards/${String(board['pageId'])}/duplicate`, { title: 'Weekly sales (copy)' });
      expect(said(copy), copy.body).toBe('ok');
      const listed = (((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards as Doc[]).find((one) => one['slug'] === (copy.json() as Doc).data.slug)!;
      expect(listed).toMatchObject({ title: 'Weekly sales (copy)', figures: board['figures'], place: 'analytics' });
      expect((await s.send('manager', 'POST', `/api/v1/analytics/boards/${String(board['pageId'])}/duplicate`, { title: 'Mine' })).statusCode).toBe(403);
    });

    it('lets only who may make pages make or move a board', async () => {
      const list = ((await s.get('manager', '/api/v1/analytics/boards')).json() as Doc).data;
      expect(list.canCreate).toBe(false);
      for (const board of list.boards as Doc[]) expect(board['canMove']).toBe(false);
      expect((await s.send('manager', 'POST', '/api/v1/analytics/boards', { title: 'Mine' })).statusCode).toBe(403);
      const any = ((await s.get('owner', '/api/v1/analytics/boards')).json() as Doc).data.boards[0] as Doc;
      expect((await s.send('manager', 'PUT', `/api/v1/analytics/boards/${any['pageId']}/place`, { place: null })).statusCode).toBe(403);
    });
  });
}

describe('a board’s figures', () => {
  it('counts the cards that read data', () => {
    const config = { config: { layout: { version: 1, items: [{ config: { binding: {} } }, { config: { title: 'A note' } }, { config: { binding: { kind: 'visitor-figures' } } }] } } };
    expect(figuresOf({ config })).toBe(2);
    expect(figuresOf({ config: null })).toBe(0);
  });
});
