// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a staff-bound kiosk key
 * ignores its role's second factor (LA23). The key is handed out
 * (`staffKeysFor`) and its sign-in check passes (`staffPresent`) on the roles
 * a person holds, not on what they are granted, so a holder of a
 * `secondFactor` kiosk role with no second factor still gets the key in the
 * staff screen's config and still opens its public routes. Fails today;
 * passes once fixed.
 *
 * Built like the kiosk case of `app-install-pipeline.test.ts` (an install,
 * then the whole server serving the app's sides and its public API), with
 * the kiosk role marked `secondFactor: true` as in `roles-second-factor.test.ts`.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { publicKeysRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { composeServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { openPublishableKey } from '../src/public-api/keys.js';
import { adminPasswordHash, ADMIN_PASSWORD, enable2fa, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

/** A waiting-room kiosk: a second key bound to a screens-only role that needs a second factor. */
const manifest = {
  kind: 'app',
  manifestVersion: 1,
  key: 'kio',
  name: 'Clinic',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'A clinic.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'patients',
        columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'mobile', type: 'text', maxLength: 20 }, { ref: 'born_on', type: 'date' }, { ref: 'email', type: 'text', maxLength: 80, nullable: true }],
      },
    ],
  },
  roles: [
    { key: 'kiosk', name: 'Kiosk', screensOnly: true, permissions: ['app:@:staff'], secondFactor: true },
    { key: 'desk', name: 'Desk', permissions: ['app:@:staff', 'table:@patients:read'] },
  ],
  pages: [{ ref: 'kio-patients', template: 'page-crud', title: { key: 't', fallback: 'Patients' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'patients' } }],
  frontends: [
    { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ],
  publicKeys: { kiosk: { requiresStaff: { role: 'kiosk' } } },
  publicAccess: [
    { table: 'patients', methods: ['GET'], select: ['name'], sensitive: true, claim: { match: ['mobile', 'born_on'], verify: 'email-code', email: 'email' } },
    { table: 'patients', key: 'kiosk', methods: ['GET'], select: ['name'], claim: { match: ['mobile', 'born_on'] }, sensitive: false, reason: 'the screen greets the person standing at it by name' },
  ],
};

describe.each(LEGS)('a kiosk key whose role needs a second factor — %s', (dialect, available) => {
  let h: Awaited<ReturnType<typeof installInvoicing>>;
  let app: Awaited<ReturnType<typeof composeServer>>['app'];
  let kioskToken: string;
  let tess: string;
  let signIns = 0;
  const host = 'clinic.local';
  const claim = { match: { mobile: '07700900001', born_on: '1980-01-01' } };

  const config = async (cookie: string) => {
    const res = await app.inject({ method: 'GET', url: '/apps/kio/staff/surface-config.json', headers: { cookie } });
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as { publicKeys?: Record<string, string>; csrfToken?: string; secondFactorNeeded?: boolean };
  };
  const kioskClaim = async (cookie: string) => {
    const csrf = (await config(cookie)).csrfToken;
    return app.inject({
      method: 'POST',
      url: '/api/v1/public/claim',
      headers: {
        authorization: `Bearer ${kioskToken}`,
        host,
        'sec-fetch-site': 'same-origin',
        origin: `http://${host}`,
        cookie,
        ...(csrf === undefined ? {} : { 'x-adminium-csrf': csrf }),
      },
      payload: claim,
    });
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest, undefined, { 'customer/index.html': '<!doctype html><html><body data-app="kio-customer"></body></html>' });
    const made = (h.reply as { publicAccess: { keyId: string; keys: Record<string, string> } }).publicAccess;
    expect(Object.keys(made.keys).sort()).toEqual(['customer', 'kiosk']);
    expect(JSON.parse((await publicKeysRepo(h.meta).findById(made.keys['kiosk']!))!.requiresStaff!)).toEqual({ appKey: 'kio', roleSlug: 'kio-kiosk' });
    expect((await rolesRepo(h.meta).findBySlug('kio-kiosk'))?.secondFactor).toBe(true);
    kioskToken = openPublishableKey(dsnCryptoFromSecret(TEST_SECRET), (await publicKeysRepo(h.meta).findById(made.keys['kiosk']!))!.tokenEncrypted!);

    await settingsRepo(h.meta).set('publicApi.enabled', true);
    const runService = createRunService({ meta: h.meta });
    const composed = await composeServer({
      env: makeEnv({ ADMINIUM_PUBLIC_API_ORIGINS: 'self,https://clinic.example.com', HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET, ADMINIUM_DATA_DIR: h.dataDir }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
    app = composed.app;

    await h.rows(`insert into ${h.real('patients')} (name, mobile, born_on, email) values ('Ada', '07700900001', '1980-01-01', 'ada@example.com')`);
    // The tablet's person: holds the kiosk role, and has set up no second factor.
    const user = await usersRepo(h.meta).create({ email: 'tablet@clinic.dev', name: 'Tablet', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('kio-kiosk'))!.id);
    signIns += 1;
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.19.${String(signIns >> 8)}.${String(signIns & 255)}`, payload: { email: 'tablet@clinic.dev', password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    tess = sessionCookie(res.headers['set-cookie']);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await app?.close();
    await h?.close();
  });

  it.skipIf(!available)('hands the kiosk key to no holder of its role who has not set up a second factor', async () => {
    const staff = await config(tess);
    // The role is suspended for her: the screen is told so.
    expect(staff.secondFactorNeeded).toBe(true);
    expect(staff.publicKeys?.['kiosk'], 'the kiosk key was handed to a holder with no second factor').toBeUndefined();
  });

  it.skipIf(!available)('refuses a kiosk request beside the sign-in of a holder who has not set up a second factor', async () => {
    const res = await kioskClaim(tess);
    expect(res.statusCode, `the kiosk key opened its door beside a sign-in with no second factor: ${res.body}`).toBe(403);
    expect((res.json() as { error: { code: string } }).error.code).toBe('PUBLIC_STAFF_REQUIRED');
  });

  // Control: the same person, once her second factor is set up, is handed the key and opens the door.
  it.skipIf(!available)('hands over the key and opens the door once the holder has a second factor', async () => {
    await enable2fa(app, tess);
    const staff = await config(tess);
    expect(staff.secondFactorNeeded).toBeUndefined();
    expect(staff.publicKeys?.['kiosk']).toBe(kioskToken);
    const res = await kioskClaim(tess);
    expect(res.statusCode, res.body).toBe(200);
  });
});
