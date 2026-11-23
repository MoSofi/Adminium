// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR FROM AN APP'S OWN SCREENS, on SQLite, Postgres and MySQL. A
 * screens-only account is shut out of the dashboard's API and reaches every
 * route of this door, and a whole request runs through it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';
import { asking, leaveAppManifest, leaveWorld, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said } from './whole-server.helpers.js';

const API = '/api/v1';
const ROUTES = Object.keys(ROW_COVERAGE)
  .filter((key) => key.includes(' /api/v1/leave/'))
  .map((key) => {
    const [method, path] = key.split(' ') as [string, string];
    return { method, path };
  });

describe('the routes of the leave door', () => {
  it('are all there is to check', () => {
    expect(ROUTES.length).toBeGreaterThanOrEqual(15);
  });

  it.each(ROUTES)('$method $path is open to a screens-only account', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, {}, new Set())).toBe(true);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a screens-only account [${dialect}]`, () => {
    let w: LeaveWorld;
    const fill = (path: string) => path.replace(':connectionId', w.connectionId).replace(':table', w.t('leave_requests')).replace(':id', '999999');

    beforeAll(async () => {
      const manifest = leaveAppManifest();
      manifest['roles'] = (manifest['roles'] as Record<string, unknown>[]).map((role) => ({ ...role, screensOnly: true }));
      w = await leaveWorld(dialect, manifest);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is shut out of the dashboard', async () => {
      const reply = await w.get('ann', `${API}/roles`);
      expect(said(reply), reply.body).toBe('403 APP_SCREENS_ONLY');
    });

    it('reaches every route of the door', async () => {
      for (const { method, path } of ROUTES) {
        const reply = await w.app.inject({ method: method as 'GET' | 'POST', url: fill(path), headers: { cookie: w.cookie['ann']! }, ...(method === 'GET' ? {} : { payload: {} }) });
        expect(said(reply), `${method} ${path}: ${reply.body}`).not.toBe('403 APP_SCREENS_ONLY');
      }
    });

    it('runs a request through it', async () => {
      const made = await w.ask('ann', asking());
      expect(made.statusCode, made.body).toBe(201);
      const row = (JSON.parse(made.body) as { data: { id: unknown; updated_at: unknown } }).data;
      const state = await w.get('ann', `${API}/leave/${w.connectionId}/${w.t('leave_requests')}/state`);
      expect(said(state), state.body).toBe('ok');
      const cancelled = await w.send('ann', 'POST', `${API}/leave/${w.connectionId}/${w.t('leave_requests')}/${String(row.id)}/cancel`, { seen: { status: 'pending', updated_at: String(row.updated_at) } });
      expect(said(cancelled), cancelled.body).toBe('ok');
    });
  });
}
