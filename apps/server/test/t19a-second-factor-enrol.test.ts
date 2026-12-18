// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): setting up a second
 * factor asks for no password, now that it unlocks grants (LA23).
 * `POST /auth/2fa/enroll` and `/auth/2fa/activate` take the session alone, so
 * whoever holds a stolen session of a person whose role waits for a second
 * factor enrols their own authenticator: `totpEnabled` flips, the suspended
 * role's grants turn on, and the real person can no longer turn it off
 * (disabling needs a code from the attacker's device). Fails today; passes
 * once fixed.
 *
 * Built like `roles-second-factor.test.ts`, its meta store on each engine
 * (`meta-dialects.ts`): the enrolment is a meta-store write.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD, totpCode } from './auth-helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = {
  kind: 'app',
  manifestVersion: 1,
  key: 'factorapp',
  name: 'School',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'School.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'] },
  requiredSchema: { prefixed: true, tables: [{ ref: 'marks', columns: [id, { ref: 'mark', type: 'text', maxLength: 20, nullable: true }] }] },
  roles: [{ key: 'teacher', name: 'Teacher', screensOnly: true, permissions: ['app:@:staff', 'table:@marks:read', 'table:@marks:create'], secondFactor: true }],
  pages: [{ ref: 'factor-marks', template: 'page-crud', title: { key: 't', fallback: 'Marks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'marks' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
};

for (const [dialect, reachable] of LEGS) {
  const engine = META_ENGINES.find((one) => one.name === dialect)!;
  describe.skipIf(!reachable || !engine.available)(`setting up a second factor that unlocks a role [${dialect}]`, () => {
    let s: WholeServer;
    let handle: MetaHandle;
    const marks = () => `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('marks'))}`;
    const setUp = async (who: string, password?: string) => {
      const extra = password === undefined ? {} : { password };
      const enroll = await s.send(who, 'POST', '/api/v1/auth/2fa/enroll', { ...extra });
      if (enroll.statusCode !== 200) return { enroll, activate: null };
      const { secret } = (enroll.json() as { data: { secret: string } }).data;
      const activate = await s.send(who, 'POST', '/api/v1/auth/2fa/activate', { code: totpCode(secret), ...extra });
      return { enroll, activate };
    };

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer(dialect, app, { people: { tess: ['teacher'], hal: ['teacher'] }, meta: handle.meta });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('refuses to set one up on a session alone, without the password, and keeps the role suspended', async () => {
      expect(said(await s.get('tess', marks()))).toMatch(/^403/);
      // A wrong password, then none at all: what a thief holding only the session can send.
      const wrong = await setUp('tess', 'not-her-password');
      const none = await setUp('tess');
      const user = await usersRepo(s.meta).findByEmail('tess@factorapp.test');
      expect(user?.totpEnabled, `a session alone set up a second factor (wrong password: enroll ${String(wrong.enroll.statusCode)}, activate ${String(wrong.activate?.statusCode)}; no password: enroll ${String(none.enroll.statusCode)}, activate ${String(none.activate?.statusCode)})`).not.toBe(true);
      expect(said(await s.get('tess', marks())), "the attacker's second factor turned the role's grants on").toMatch(/^403/);
      expect(wrong.enroll.statusCode, wrong.enroll.body).toBeGreaterThanOrEqual(400);
      expect(none.enroll.statusCode, none.enroll.body).toBeGreaterThanOrEqual(400);
    });

    // Control: with the person's own password, it is set up and the role acts.
    it('sets one up with the password, and the role then acts', async () => {
      const { enroll, activate } = await setUp('hal', ADMIN_PASSWORD);
      expect(enroll.statusCode, enroll.body).toBe(200);
      expect(activate?.statusCode, activate?.body).toBe(200);
      expect(said(await s.get('hal', marks()))).toBe('ok');
    });
  });
}
