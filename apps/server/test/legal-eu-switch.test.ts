// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether an install sells to consumers in the EU (`legal.eu`), as the legal
 * kit works it out and as Adminium reads it, on every engine.
 *
 * The kit's `eu_on` is a formula column of the app's settings: 1 while the EU
 * parts show (the owner says yes, or said nothing and the country is in the
 * EU or not set), empty while they do not (empty, never 0, so an e-mail block
 * shown only with it is dropped). Adminium reads an empty value of such a
 * worked-out column as "no": a shop outside the EU is not told it lacks the
 * texts only the EU asks for. An empty value of a yes/no the owner fills in
 * stays "not said", and those texts stay needed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rolesRepo, usersRepo } from '@adminium/meta';

import { installsOf } from '../src/installs/resolve.js';
import { sellsInEuOf } from '../src/legal/identity.js';
import { euWorkedOutOf, legalInstallOf, missingKinds, type LegalInstall } from '../src/legal/store.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

/** The legal kit's `euOnFormula` over `sells_eu` and `home_country`, as an app's manifest carries it. */
function euOn(): Record<string, unknown> {
  const unsaid = { isNull: 'sells_eu' };
  const chunks: string[][] = [];
  for (let i = 0; i < EU.length; i += 8) chunks.push(EU.slice(i, i + 8));
  const inTheEu = { or: chunks.map((chunk) => ({ or: chunk.map((code) => ({ eq: ['home_country', code] })) })) };
  return { if: [{ or: [{ eq: ['sells_eu', true] }, { and: [unsaid, { or: [{ isNull: 'home_country' }, inTheEu] }] }] }, 1, { div: [0, 0] }] };
}

function manifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([
      {
        ref: 'settings',
        columns: [
          id,
          { ref: 'shop_name', type: 'text', maxLength: 120, nullable: true },
          { ref: 'home_country', type: 'text', maxLength: 2, nullable: true },
          { ref: 'sells_eu', type: 'bool', nullable: true },
          { ref: 'eu_on', type: 'int', nullable: true, rules: { formula: euOn() } },
        ],
      },
    ]),
    compatibility: { minAdminiumVersion: '0.3.86' },
    pages: [{ ref: 'studio-settings', template: 'page-crud', title: { key: 't', fallback: 'Settings' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'settings' } }],
    legal: {
      kinds: ['legal_notice', 'privacy', 'terms', 'withdrawal_info'],
      whenEu: ['terms', 'withdrawal_info'],
      eu: { table: 'settings', column: 'eu_on' },
      identity: { table: 'settings', name: 'shop_name' },
    },
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the EU switch, worked out and read, on ${dialect}`, () => {
    let h: InvoicingHarness;
    let served: Awaited<ReturnType<typeof servePublic>>;
    let cookie: string;
    let install: LegalInstall;
    const deps = () => ({ meta: h.meta, dataFor: async (connectionId: string) => (await h.manager.data(connectionId)).db });
    const url = (rowId?: number) => `/api/v1/data/${h.connectionId}/${encodeURIComponent(h.real('settings'))}${rowId === undefined ? '' : `/${String(rowId)}`}`;
    const settings = async (values: Record<string, unknown>) => {
      const res = await served.composed.app.inject({ method: 'PATCH', url: url(1), headers: { cookie }, payload: { values } });
      expect(res.statusCode, res.body).toBe(200);
    };
    const euOnNow = async () => (await h.rows(`SELECT eu_on FROM ${h.real('settings')} WHERE id = 1`))[0]!['eu_on'];

    beforeAll(async () => {
      h = await installInvoicing(dialect, manifest(), undefined, {}, { database: 'legal_eu' });
      served = await servePublic(h, null);
      const owner = await usersRepo(h.meta).create({ email: 'owner@shop.dev', name: 'Owner', passwordHash: await adminPasswordHash() });
      await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'owner@shop.dev', password: ADMIN_PASSWORD } });
      cookie = sessionCookie(login.headers['set-cookie']);
      const created = await served.composed.app.inject({ method: 'POST', url: url(), headers: { cookie }, payload: { values: { id: 1, shop_name: 'Kestrel Cycles' } } });
      expect(created.statusCode, created.body).toBe(201);
      const row = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'studio').executeTakeFirstOrThrow()).id;
      install = legalInstallOf((await installsOf(h.meta).findById(row))!);
    }, 180_000);

    afterAll(async () => {
      await served?.close();
      await h?.close();
    });

    it("knows the app's own switch is worked out", () => {
      expect(install.euWorkedOut).toBe(true);
    });

    it('shows the EU parts while no country is set, and in the EU', async () => {
      expect(Number(await euOnNow())).toBe(1);
      expect(await sellsInEuOf(deps(), install)).toBe(true);
      await settings({ home_country: 'DE' });
      expect(await sellsInEuOf(deps(), install)).toBe(true);
      expect(missingKinds(install, null, await sellsInEuOf(deps(), install))).toEqual(['legal_notice', 'privacy', 'terms', 'withdrawal_info']);
    });

    it('turns them off for a country outside the EU: the EU-only texts are not needed', async () => {
      await settings({ home_country: 'US', sells_eu: null });
      expect(await euOnNow()).toBeNull();
      expect(await sellsInEuOf(deps(), install)).toBe(false);
      expect(missingKinds(install, null, false)).toEqual(['legal_notice', 'privacy']);
      const needs = await served.composed.app.inject({ method: 'GET', url: '/api/v1/legal/needs', headers: { cookie } });
      expect(needs.statusCode, needs.body).toBe(200);
      const mine = ((needs.json() as { data: { installs: { scope: string; eu: boolean | null; missing: string[] }[] } }).data.installs).find((one) => one.scope === install.id);
      expect(mine).toMatchObject({ eu: false, missing: ['legal_notice', 'privacy'] });
    });

    it("follows the owner's own word over the country", async () => {
      await settings({ home_country: 'US', sells_eu: true });
      expect(await sellsInEuOf(deps(), install)).toBe(true);
      await settings({ home_country: 'DE', sells_eu: false });
      expect(await sellsInEuOf(deps(), install)).toBe(false);
    });

    it('reads an empty yes/no the owner fills in as not said, so the EU texts stay needed', async () => {
      await settings({ home_country: 'US', sells_eu: null });
      const plain = { ...install, legal: { ...install.legal!, eu: { table: 'settings', column: 'sells_eu' } } };
      const document = manifest();
      const switched = { ...plain, euWorkedOut: euWorkedOutOf(document, plain.legal) };
      expect(switched.euWorkedOut).toBe(false);
      expect(await sellsInEuOf(deps(), switched)).toBeNull();
      expect(missingKinds(switched, null, null)).toEqual(['legal_notice', 'privacy', 'terms', 'withdrawal_info']);
      // The worked-out column empty, read as nobody said whether it is worked out: not said, as before.
      expect(await sellsInEuOf(deps(), { ...install, euWorkedOut: undefined })).toBeNull();
    });
  });
}
