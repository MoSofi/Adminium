// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place, on the whole server over each meta engine:
 *
 * - `GET /api/v1/analytics/place` tells everyone signed in the business's zone, and only a holder of the analytics
 *   grant (or the privacy grant) whether visitors can reach the server and whether anything is counted;
 * - the menu marks a page of figures as a board, so the place's row is offered to whoever may open one.
 */
import { pagesRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { REACHABILITY_STATES } from '../src/payments/reachability.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'uuid', role: 'pk' };
const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'boards',
  name: 'Boards',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Boards.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

/** Every nav item of a bootstrap reply, wherever it is filed. */
function navItems(boot: Doc): Doc[] {
  const groups = (boot['nav']?.groups ?? []) as Doc[];
  const sections = (boot['appSections'] ?? []) as Doc[];
  return [...groups.flatMap((group) => group['items'] as Doc[]), ...sections.flatMap((section) => (section['groups'] as Doc[]).flatMap((group) => group['items'] as Doc[])), ...((boot['hiddenPages'] ?? []) as Doc[])];
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the Analytics place [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: [], clerk: ['clerk'] } });
      const marketer = await rolesRepo(s.meta).create({ slug: 'marketer', name: 'Marketer' });
      expect(said(await s.send('owner', 'PUT', `/api/v1/roles/${marketer.id}/permissions`, { grants: ['system:analytics:view'] }))).toBe('ok');
      await rolesRepo(s.meta).assignToUser(s.ids['ana']!, marketer.id);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('tells everyone the zone, and only who may see visitors whether they can come and whether they are counted', async () => {
      const owner = await s.get('owner', '/api/v1/analytics/place');
      expect(said(owner), owner.body).toBe('ok');
      const data = (owner.json() as Doc).data;
      expect(typeof data.zone).toBe('string');
      expect(REACHABILITY_STATES).toContain(data.reach);
      expect(data.counting).toEqual({ on: expect.any(Boolean), since: expect.toSatisfy((v: unknown) => v === null || typeof v === 'number') });

      const ana = (await s.get('ana', '/api/v1/analytics/place')).json() as Doc;
      expect(ana.data.reach).toBe(data.reach);
      expect(ana.data.counting).toEqual(data.counting);

      const clerk = await s.get('clerk', '/api/v1/analytics/place');
      expect(said(clerk)).toBe('ok');
      expect((clerk.json() as Doc).data).toEqual({ zone: data.zone, reach: null, counting: null });
    });

    it('says counting is off when nothing is counted anywhere', async () => {
      const settings = settingsRepo(s.meta);
      const before = await settings.get('analytics.tracking');
      const off = structuredClone(before);
      for (const one of Object.values(off.signals)) one.on = false;
      off.doors = {};
      await settings.set('analytics.tracking', off);
      expect(((await s.get('owner', '/api/v1/analytics/place')).json() as Doc).data.counting.on).toBe(false);
      await settings.set('analytics.tracking', before);
    });

    it('marks a page of figures as a board in the menu, and nothing else', async () => {
      const board = await pagesRepo(s.meta).create({ connectionId: s.connectionId, slug: 'weekly-sales', type: 'page-dashboard', title: 'Weekly sales', navGroup: 'workspace', config: {} });
      const boot = ((await s.get('owner', '/api/v1/bootstrap')).json() as Doc).data as Doc;
      const items = navItems(boot);
      expect(items.find((item) => item['pageId'] === board.id)?.['board']).toBe(true);
      expect(items.filter((item) => item['board'] === true).map((item) => item['pageId'])).toEqual([board.id]);
    });
  });
}
