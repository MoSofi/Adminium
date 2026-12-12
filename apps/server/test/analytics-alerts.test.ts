// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A person's own figure alerts, on the whole server over each meta engine:
 *
 * - anybody who reads a figure may set an alert on it, in their own name, without managing automations; one they
 *   cannot read is refused;
 * - an alert is above or below a line, or a change by a share against the period before (one held against it);
 * - it tells that person alone, the way they chose; they list and remove their own, never another's.
 */
import { automationsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { watchedSide } from '../src/automations/figure-alerts.js';
import { notify } from '../src/notifications/notify.js';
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

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a person's own figure alerts [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let alert: (extra?: Doc) => Doc;

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', shop(), { meta: handle.meta, people: { manager: ['manager'], nobody: [] } });
      const orders = { source: { name: s.t('orders').split('.').pop()! }, aggregations: [{ fn: 'count', alias: 'value' }] };
      alert = (extra = {}) => ({
        title: 'Orders today',
        connectionId: s.connectionId,
        descriptor: { v: 2, kind: 'table-query', shape: 'single-metric', ...orders },
        crosses: 'below',
        line: 5,
        everyMinutes: 15,
        by: { notice: true, email: true },
        pageId: 'page_board',
        widgetId: 'k1',
        ...extra,
      });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('saves an alert in the person’s name, telling them alone, without managing automations', async () => {
      const made = await s.send('manager', 'POST', '/api/v1/analytics/alerts', alert());
      expect(said(made), made.body).toBe('ok');
      const view = (made.json() as Doc).data;
      expect(view).toMatchObject({ title: 'Orders today', crosses: 'below', line: 5, everyMinutes: 15, by: { notice: true, email: true }, pageId: 'page_board', widgetId: 'k1', enabled: true, paused: null, lastFiredAt: null });

      const rule = (await automationsRepo(s.meta).findById(view.id))!;
      expect(rule.nextRunAt).not.toBeNull();
      expect(rule.graph.nodes[1]).toMatchObject({ kind: 'action', action: { kind: 'notification', by: { notice: true, email: true } } });
      expect(rule.createdBy).toEqual(expect.any(String));
      // How it tells them is theirs for this notice: no notice when they chose email alone.
      const notice = { userId: rule.createdBy as string, kind: 'automation', title: 'Orders today', body: null };
      expect(await notify(s.meta, notice, { channels: { inApp: false, email: false } })).toBeNull();
      expect(await notify(s.meta, notice, { channels: { inApp: true, email: false } })).not.toBeNull();

      const listed = ((await s.get('manager', '/api/v1/analytics/alerts?pageId=page_board')).json() as Doc).data as Doc[];
      expect(listed.map((one) => one['id'])).toEqual([view.id]);
      // When a crossing last told them, and why it stopped, are listed with it.
      const firedAt = Date.UTC(2026, 11, 9, 14, 0);
      await automationsRepo(s.meta).recordFigure(view.id, { state: { value: 3, at: firedAt, durationMs: 4, failures: 0, error: null, day: '2026-12-09', fired: 1, firedAt, paused: null } });
      expect((((await s.get('manager', '/api/v1/analytics/alerts')).json() as Doc).data as Doc[])[0]).toMatchObject({ id: view.id, lastFiredAt: firedAt, paused: null });
      // Another person's alerts are not theirs to list or remove.
      expect(((await s.get('owner', '/api/v1/analytics/alerts')).json() as Doc).data).toEqual([]);
      expect((await s.send('owner', 'DELETE', `/api/v1/analytics/alerts/${String(view.id)}`)).statusCode).toBe(404);

      expect(said(await s.send('manager', 'DELETE', `/api/v1/analytics/alerts/${String(view.id)}`))).toBe('ok');
      expect(await automationsRepo(s.meta).findById(view.id)).toBeNull();
    });

    it('takes a change by a share only on a figure held against the period before', async () => {
      const single = await s.send('manager', 'POST', '/api/v1/analytics/alerts', alert({ crosses: 'change', line: 20 }));
      expect(single.statusCode).toBe(422);
      const window = { column: 'placed_at', last: 7, unit: 'day', compareToPrior: true };
      const delta = await s.send('manager', 'POST', '/api/v1/analytics/alerts', alert({ crosses: 'change', line: 20, everyMinutes: 60, descriptor: { ...alert()['descriptor'], shape: 'metric+delta', window } }));
      expect(said(delta), delta.body).toBe('ok');
      expect((delta.json() as Doc).data).toMatchObject({ crosses: 'change', line: 20, everyMinutes: 60 });
    });

    it('refuses a figure the person cannot read, and an alert that tells nobody', async () => {
      expect((await s.send('nobody', 'POST', '/api/v1/analytics/alerts', alert())).statusCode).toBe(403);
      expect((await s.send('manager', 'POST', '/api/v1/analytics/alerts', alert({ by: { notice: false, email: false } }))).statusCode).toBe(422);
      expect((await s.send('manager', 'POST', '/api/v1/analytics/alerts', alert({ everyMinutes: 5 }))).statusCode).toBe(422);
    });
  });
}

describe('the side an alert watches', () => {
  it('watches a change by a share as coming over it', () => {
    expect(watchedSide('change')).toBe('above');
    expect(watchedSide('below')).toBe('below');
  });
});
