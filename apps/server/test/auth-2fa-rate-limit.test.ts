// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Setting up and turning off a second factor both check the password of a
 * person already signed in. Whoever holds a stolen session could otherwise
 * guess that password there at the general rate (300 a minute): both doors
 * share their own bucket, five a minute per address, as password change and
 * reset have. The meta store on each engine (`meta-dialects.ts`), since both
 * are meta-store writes.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD } from './auth-helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = {
  kind: 'app',
  manifestVersion: 1,
  key: 'factorlimit',
  name: 'School',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'School.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'] },
  requiredSchema: { prefixed: true, tables: [{ ref: 'marks', columns: [id, { ref: 'mark', type: 'text', maxLength: 20, nullable: true }] }] },
  roles: [
    { key: 'teacher', name: 'Teacher', screensOnly: true, permissions: ['app:@:staff', 'table:@marks:read'], secondFactor: true },
    { key: 'clerk', name: 'Clerk', screensOnly: true, permissions: ['app:@:staff', 'table:@marks:read'] },
  ],
  pages: [{ ref: 'limit-marks', template: 'page-crud', title: { key: 't', fallback: 'Marks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'marks' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
};

for (const [dialect, reachable] of LEGS) {
  const engine = META_ENGINES.find((one) => one.name === dialect)!;
  describe.skipIf(!reachable || !engine.available)(`the second factor's password doors, counted per address [${dialect}]`, () => {
    let s: WholeServer;
    let handle: MetaHandle;
    const from = (who: string, url: string, password: string, remoteAddress: string) =>
      s.app.inject({ method: 'POST', url, remoteAddress, headers: { cookie: s.cookie[who]! }, payload: { password } });

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer(dialect, app, { people: { pat: ['teacher'], cleo: ['clerk'] }, meta: handle.meta });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('refuses a sixth set-up within the minute from one address, even with the right password', async () => {
      for (let n = 1; n <= 5; n++) {
        const wrong = await from('pat', '/api/v1/auth/2fa/enroll', `guess-${String(n)}`, '10.71.0.1');
        expect(wrong.statusCode, wrong.body).toBe(401);
      }
      const sixth = await from('pat', '/api/v1/auth/2fa/enroll', ADMIN_PASSWORD, '10.71.0.1');
      expect(sixth.statusCode, `a sixth password tried at set-up was answered: ${sixth.body}`).toBe(429);
      // Control: another address is counted apart, and the right password starts the set-up.
      const other = await from('pat', '/api/v1/auth/2fa/enroll', ADMIN_PASSWORD, '10.71.0.2');
      expect(other.statusCode, other.body).toBe(200);
    });

    it('refuses a sixth turn-off within the minute from one address, even with the right password', async () => {
      for (let n = 1; n <= 5; n++) {
        const wrong = await from('cleo', '/api/v1/auth/2fa/disable', `guess-${String(n)}`, '10.72.0.1');
        expect(wrong.statusCode, wrong.body).toBe(401);
      }
      const sixth = await from('cleo', '/api/v1/auth/2fa/disable', ADMIN_PASSWORD, '10.72.0.1');
      expect(sixth.statusCode, `a sixth password tried at turn-off was answered: ${sixth.body}`).toBe(429);
      // Control: from another address the password is checked as before.
      const other = await from('cleo', '/api/v1/auth/2fa/disable', ADMIN_PASSWORD, '10.72.0.2');
      expect(other.statusCode, other.body).toBe(200);
    });
  });
}
