// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Check a visitor" (`POST /api/v1/analytics/tracking/check`), on the whole server over each meta engine: what a
 * visitor from one country would be asked at each place under a setting sent with it, stored nowhere.
 *
 * - A lowering outside the strict countries counts without asking there; a German visitor and a visitor of unknown
 *   country are still asked first.
 * - A place's own value wins over the server's; a left-out place counts nothing.
 * - The reader's own address is told only when it is a public one.
 * - Only the privacy grant may ask; a setting of another version is refused.
 */
import { settingsRepo, type AnalyticsTracking } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'uuid', role: 'pk' };
const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'checked',
  name: 'Checked',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Checked.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`checking what a visitor would be asked [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let base: AnalyticsTracking;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: [] } });
      await settingsRepo(s.meta).set('privacy.businessName', 'Meridian Workplace Ltd');
      await settingsRepo(s.meta).set('privacy.noticeUrl', 'https://www.meridian.example/privacy');
      base = await settingsRepo(s.meta).get('analytics.tracking');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    const check = (tracking: AnalyticsTracking, country: string | null, doors = ['pages', 'forms']) => s.send('owner', 'POST', '/api/v1/analytics/tracking/check', { tracking, country, doors });

    it('lowers only outside the strict countries, and an unknown country is inside them', async () => {
      const next = structuredClone(base);
      next.signals.measure.on = true;
      next.signals.perVisitor.on = true;
      next.regions = [{ name: 'Everyone else', countries: ['US'], consent: { measure: 'none' } }];
      const us = await check(next, 'US');
      expect(said(us), us.body).toBe('ok');
      const pages = (us.json() as Doc).data.places[0];
      expect(pages).toMatchObject({ door: 'pages', leftOut: false, asked: ['perVisitor'], groups: ['remember'] });
      expect(pages.counted).toContain('measure');
      expect(pages.counted).toContain('views');
      for (const country of ['DE', null]) {
        const strict = (await check(next, country)).json() as Doc;
        expect(strict.data.places[0].asked).toEqual(['measure', 'perVisitor']);
        expect(strict.data.places[0].groups).toEqual(['measure', 'remember']);
      }
      // Nothing was stored.
      expect((await settingsRepo(s.meta).get('analytics.tracking')).regions).toEqual(base.regions);
    });

    it('takes a place’s own value, and a left-out place counts nothing', async () => {
      const next = structuredClone(base);
      next.doors = { forms: { visitors: { on: false } } };
      next.leaveOut = { ...next.leaveOut, doors: ['pages'] };
      const reply = (await check(next, 'FR')).json() as Doc;
      expect(reply.data.places[0]).toEqual({ door: 'pages', leftOut: true, asked: [], told: [], counted: [], groups: [] });
      expect(reply.data.places[1].counted).not.toContain('visitors');
      expect(reply.data.places[1].counted).toContain('views');
    });

    it('tells the reader nothing of an address that is not public', async () => {
      const you = await s.get('owner', '/api/v1/analytics/tracking/you');
      expect(said(you), you.body).toBe('ok');
      // The test's own requests come from the loopback: not a visitor's address, and no country.
      expect((you.json() as Doc).data).toEqual({ address: null, country: null });
      expect(said(await s.get('ana', '/api/v1/analytics/tracking/you'))).toBe('403 FORBIDDEN');
    });

    it('answers only the privacy grant, and only a setting of this version', async () => {
      expect(said(await s.send('ana', 'POST', '/api/v1/analytics/tracking/check', { tracking: base, country: null, doors: ['pages'] }))).toBe('403 FORBIDDEN');
      expect(said(await check({ ...base, v: 2 } as unknown as AnalyticsTracking, null))).toBe('422 VALIDATION_FAILED');
      expect(said(await s.send('owner', 'POST', '/api/v1/analytics/tracking/check', { tracking: base, country: 'de', doors: ['pages'] }))).toBe('422 VALIDATION_FAILED');
    });
  });
}
