// SPDX-License-Identifier: MIT
/**
 * An app that names every add-on it may: eight it requires and sixteen it
 * suggests. The check shows each one, the install takes the ones that were
 * ticked, and the app's own settings list them all. On every engine.
 */
import { MANY_SUGGESTED_FLOOR } from '@adminium/manifest';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', async (original) => ({ ...(await original<Record<string, unknown>>()), APP_VERSION: '0.4.17' }));

import { addOnHarness, addOnManifest, appManifest, ENGINES, type Harness } from './app-add-ons.helpers.js';

const keys = (kind: string, count: number): string[] => Array.from({ length: count }, (_, i) => `${kind}-${String(i + 1)}`);
const REQUIRED = keys('needed', 8);
const SUGGESTED = keys('liked', 16);
const need = (key: string) => ({ key, range: '>=1.0.0', reason: { 'en-US': `Why ${key}.` } });
const SHOP = appManifest('shop', {
  compatibility: { minAdminiumVersion: MANY_SUGGESTED_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
  addOns: { requires: REQUIRED.map(need), suggests: SUGGESTED.map((key) => ({ ...need(key), checked: true })) },
});

let h: Harness | undefined;
afterEach(async () => {
  await h?.close();
  h = undefined;
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`an app with sixteen suggested add-ons on ${dialect}`, () => {
    it('is checked, installed with all of them, and lists them all', async () => {
      h = await addOnHarness(dialect);
      for (const key of [...REQUIRED, ...SUGGESTED]) await h.stageAddOn(addOnManifest(key), { bundled: true });
      const all = [...REQUIRED, ...SUGGESTED];

      const planned = await h.plan(SHOP);
      expect(planned.statusCode, planned.body).toBe(200);
      expect(planned.json().plan.addOns.map((row: { key: string }) => row.key)).toEqual(all);
      // The check again, with every one ticked.
      const ticked = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'shop', version: '0.2.0', connectionId: h.connectionId, addOns: all } });
      expect(ticked.statusCode, ticked.body).toBe(200);

      const installed = await h.install('shop', '0.2.0', { addOns: all.map((key) => ({ key, version: '1.0.0' })) });
      expect(installed.statusCode, installed.body).toBe(200);
      expect(installed.json().addOns.installed.map((one: { key: string }) => one.key).sort()).toEqual([...all].sort());

      const settings = await h.inject({ method: 'GET', url: '/apps/shop/settings' });
      expect(settings.json().addOns.map((row: { key: string; state: string }) => [row.key, row.state])).toEqual(all.map((key) => [key, 'attached']));
    });
  });
}
