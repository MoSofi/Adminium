// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): an add-on's settings are
 * saved without a second factor (LA23). `addOnSettingsGrantHeld`
 * (`rbac/add-on-grant.ts`, behind `settingsGuard`) reads each held role's
 * permission rows directly, so an app role that carries
 * `addOn:<key>:settings` and needs a second factor still lets a holder who
 * has set none up `PUT /api/v1/add-ons/<key>/settings` (say, the payment
 * instructions printed on every invoice). Fails today; passes once fixed.
 *
 * Built like `add-on-settings-reach.test.ts`, with the owner's role marked
 * `secondFactor: true` as in `roles-second-factor.test.ts`.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addOnHarness, addOnManifest, appManifest, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, enable2fa, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const KEY = 'holidays';
const CLIENT = 'export function register() { return { key: "holidays", fills: [] }; }\n';
const holidays = addOnManifest(KEY, {
  version: '1.0.0',
  name: 'Holiday Calendars',
  settings: [{ key: 'days', type: 'json', default: [] }],
  addOn: { attaches: [{ app: '*' }], slots: [{ slot: 'settings.add-on.panel', client: 'dist/client.js', order: 10 }] },
});
const shop = appManifest('studio', {
  compatibility: { minAdminiumVersion: WORD_FLOORS['roles.secondFactor'], engines: ['postgres', 'mysql', 'sqlite'] },
  addOns: { suggests: [{ key: KEY, range: '^1.0.0', reason: { 'en-US': 'The days the studio is closed.' } }] },
  roles: [{ key: 'owner', name: 'Owner', permissions: ['table:@jobs:read', `addOn:${KEY}:settings`], secondFactor: true }],
});

describe.each(LEGS)("an add-on's settings kept through a role that needs a second factor — %s", (dialect, available) => {
  let h: Harness;
  let served: Served;
  let owner: string;

  const send = (method: 'GET' | 'PUT', url: string, payload?: unknown) =>
    served.composed.app.inject({ method, url: `/api/v1${url}`, headers: { cookie: owner }, ...(payload === undefined ? {} : { payload: payload as never }) });

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(holidays, { files: { 'dist/client.js': CLIENT } });
    await h.stageApp(shop);
    const installed = await h.install('studio', '0.2.0', { addOns: [{ key: KEY, version: '1.0.0' }] });
    expect(installed.statusCode, installed.body).toBe(200);
    expect((await rolesRepo(h.meta).findBySlug('studio-owner'))?.secondFactor).toBe(true);
    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    const user = await usersRepo(h.meta).create({ email: 'owner@studio.test', name: 'owner', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('studio-owner'))!.id);
    const res = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.19.2.1', payload: { email: 'owner@studio.test', password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    owner = sessionCookie(res.headers['set-cookie']);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)("refuses the save of a holder who has not set up a second factor", async () => {
    // The role is suspended for him: the session says a second factor is needed first.
    const session = await send('GET', '/auth/session');
    expect(session.statusCode, session.body).toBe(200);
    expect((session.json() as { data: { twoFactorSetupRequired: boolean } }).data.twoFactorSetupRequired).toBe(true);
    const saved = await send('PUT', `/add-ons/${KEY}/settings`, { values: { days: [{ date: '2026-12-24', name: 'Set by a session with no second factor' }] } });
    expect(saved.statusCode, `the add-on's settings were saved with no second factor: ${saved.body}`).toBe(403);
  });

  // Control: once the second factor is set up, the same save goes through.
  it.skipIf(!available)('takes the save once the holder has a second factor', async () => {
    await enable2fa(served.composed.app, owner);
    const saved = await send('PUT', `/add-ons/${KEY}/settings`, { values: { days: [{ date: '2026-12-25', name: 'Christmas Day' }] } });
    expect(saved.statusCode, saved.body).toBe(200);
    expect((saved.json() as { values: Record<string, unknown> }).values['days']).toEqual([{ date: '2026-12-25', name: 'Christmas Day' }]);
  });
});
