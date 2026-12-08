// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TABLE OPENED TO A SITE IS NOT OPENED TO THE PUBLIC API.
 *
 * An app opens a table to what its site shows through an entry under the
 * reserved key `site`. The install makes no endpoint for it and no key of
 * that name, and a key named `site` cannot be made any other way either; an
 * app written for an Adminium older than the release that reserved `site`
 * keeps its own key of that name. On every engine this run can reach.
 */
import { SITE_KEY_FLOOR } from '@adminium/manifest';
import { publicEndpointsRepo, publicKeysRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { servedPublicEntries, type PublicAccessEntry } from '../src/apps/manifest-public.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createEndpointService, KeyCreateRefused } from '../src/public-api/endpoint-service.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

const SITE_ENTRY = { table: 'products', methods: ['GET'], key: 'site', select: ['id', 'name', 'price'] };

/** The shop, its products also shown by its site. */
function shopWithSite(): Record<string, unknown> {
  const base = shopManifest();
  return {
    ...base,
    compatibility: { minAdminiumVersion: SITE_KEY_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    publicAccess: [{ table: 'products', methods: ['GET'], select: ['id', 'name', 'price'] }, SITE_ENTRY],
  };
}

describe('the entries the public API serves', () => {
  it('leave out every entry under the key site, from its floor on', () => {
    const entries = [{ table: 'products', methods: ['GET'] }, SITE_ENTRY, { table: 'products', methods: ['GET'], key: 'partner' }] as unknown as PublicAccessEntry[];
    expect(servedPublicEntries({ publicAccess: entries, compatibility: { minAdminiumVersion: SITE_KEY_FLOOR } }).map((entry) => entry.key ?? 'customer')).toEqual(['customer', 'partner']);
    // Written for an older Adminium, `site` is the app's own key.
    expect(servedPublicEntries({ publicAccess: entries, compatibility: { minAdminiumVersion: '0.3.94' } }).map((entry) => entry.key ?? 'customer')).toEqual(['customer', 'site', 'partner']);
  });
});

describe.each(LEGS)('a table opened to a site, asked for through the public API — %s', (dialect, available) => {
  let h: Harness;
  afterEach(async () => {
    if (available) await h.close();
  });

  it.skipIf(!available)('gets no endpoint of its own and no key, and no key named site is ever made', async () => {
    h = await addOnHarness(dialect);
    await h.stageApp(shopWithSite());
    const installed = await h.install('shop', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    expect((await publicEndpointsRepo(h.meta).listByConnection(h.connectionId)).map((endpoint) => endpoint.ref)).toEqual(['shop_products']);
    expect((await publicKeysRepo(h.meta).listManagedBy('shop')).map((key) => key.purpose)).toEqual(['customer']);

    const service = createEndpointService({ meta: h.meta, viewFor: async () => null, tenantConfigOf: async () => undefined });
    const generated = generatePublishableKey('browser');
    const attempt = service.createKey({
      connectionId: h.connectionId,
      name: 'shop · site',
      access: [{ ref: 'shop_products', methods: ['GET'] }],
      secret: { prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(dsnCryptoFromSecret(TEST_SECRET), generated.token) },
      appKey: 'shop',
      managedBy: 'shop',
      purpose: 'site',
    });
    await expect(attempt).rejects.toBeInstanceOf(KeyCreateRefused);
    await expect(attempt).rejects.toMatchObject({ issues: [{ code: 'KEY_PURPOSE_RESERVED', message: expect.stringContaining('"site"') }] });
    expect((await publicKeysRepo(h.meta).listManagedBy('shop')).map((key) => key.purpose)).toEqual(['customer']);
  });
});
