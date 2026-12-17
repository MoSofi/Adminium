// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A role that needs a second factor (plan 92 LA23), through a real install on
 * every engine: the install writes the flag and an update follows it; a
 * person holding the role without a second factor is granted nothing by it
 * but its app's screens (told so on the session and the screens' config),
 * may set one up, and then acts; once set, they may not turn it off. A
 * role without the flag, and the owner, are untouched.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';
import { ADMIN_PASSWORD, enable2fa } from './auth-helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (teacherNeeds = true): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'factorapp',
  name: 'School',
  version: teacherNeeds ? '1.0.0' : '1.0.1',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'School.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'] },
  requiredSchema: { prefixed: true, tables: [{ ref: 'marks', columns: [id, { ref: 'mark', type: 'text', maxLength: 20, nullable: true }] }] },
  roles: [
    { key: 'teacher', name: 'Teacher', screensOnly: true, permissions: ['app:@:staff', 'table:@marks:read', 'table:@marks:create'], ...(teacherNeeds ? { secondFactor: true } : {}) },
    { key: 'helper', name: 'Helper', screensOnly: true, permissions: ['app:@:staff', 'table:@marks:read'] },
  ],
  pages: [{ ref: 'factor-marks', template: 'page-crud', title: { key: 't', fallback: 'Marks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'marks' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a role that needs a second factor [${dialect}]`, () => {
    let s: WholeServer;
    const marks = () => `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('marks'))}`;
    const session = async (who: string) => (await s.get(who, '/api/v1/auth/session')).json() as { data: { twoFactorSetupRequired: boolean } };
    const screens = async (who: string) => {
      const res = await s.get(who, '/apps/factorapp/staff/surface-config.json');
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as Record<string, unknown>;
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { tess: ['teacher'], hal: ['helper'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is written by the install', async () => {
      expect((await rolesRepo(s.meta).findBySlug('factorapp-teacher'))?.secondFactor).toBe(true);
      expect((await rolesRepo(s.meta).findBySlug('factorapp-helper'))?.secondFactor).toBe(false);
    });

    it('grants nothing but the screens until the person sets one up, then acts', async () => {
      expect((await session('tess')).data.twoFactorSetupRequired).toBe(true);
      expect((await screens('tess'))['secondFactorNeeded']).toBe(true);
      expect(said(await s.get('tess', marks()))).toMatch(/^403/);
      expect(said(await s.send('tess', 'POST', marks(), { values: { mark: 'A' } }))).toMatch(/^403/);
      // A role without the flag, and the owner, are untouched.
      expect((await session('hal')).data.twoFactorSetupRequired).toBe(false);
      expect((await screens('hal'))['secondFactorNeeded']).toBeUndefined();
      expect(said(await s.get('hal', marks()))).toBe('ok');
      expect(said(await s.get('owner', marks()))).toBe('ok');

      // Set up: the next call is granted.
      await enable2fa(s.app, s.cookie['tess']!);
      expect((await session('tess')).data.twoFactorSetupRequired).toBe(false);
      expect((await screens('tess'))['secondFactorNeeded']).toBeUndefined();
      expect(said(await s.send('tess', 'POST', marks(), { values: { mark: 'A' } }))).toBe('ok');
      // …and kept: it cannot be turned off while the role needs it.
      const off = await s.send('tess', 'POST', '/api/v1/auth/2fa/disable', { password: ADMIN_PASSWORD });
      expect(off.statusCode).toBe(403);
      expect(off.body).toContain('A role you hold needs two-factor authentication.');
    });

    it('follows the manifest on an update', async () => {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(app(false)), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      const updated = await s.send('owner', 'POST', '/api/v1/apps/factorapp/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      expect((await rolesRepo(s.meta).findBySlug('factorapp-teacher'))?.secondFactor).toBe(false);
    });
  });
}
