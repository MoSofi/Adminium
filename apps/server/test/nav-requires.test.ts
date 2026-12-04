// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A staff side's sidebar row that asks for one of the app's rights
 * (`surface.json` nav `requires`): the right is read on the install's own
 * database, and a row naming what no install can grant is offered to nobody.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hiddenNavRows, NAV_REQUIRES_RE, navPermissionOf } from '../src/routes/bootstrap/nav-requires.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';

describe('what a row may ask for', () => {
  it('is one of the app’s own table rights, or its staff screens', () => {
    for (const ok of ['table:@settings:update', 'table:@orders:read', 'app:@:staff']) expect(NAV_REQUIRES_RE.test(ok), ok).toBe(true);
    for (const bad of ['', 'table:@settings:export', 'table:settings:update', 'system:apps:manage', 'table:@*:update', 'legal:@:edit', ' app:@:staff']) expect(NAV_REQUIRES_RE.test(bad), bad).toBe(false);
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a row's right on one install, on ${dialect}`, () => {
    let h: InvoicingHarness;

    beforeAll(async () => {
      h = await installInvoicing(dialect, invoicingManifest(), undefined, {}, { database: 'nav_requires' });
    }, 180_000);

    afterAll(async () => {
      await h?.close();
    });

    it("names the install's own table on its own database", async () => {
      const install = { address: 'studio', appKey: 'studio', connectionId: h.connectionId };
      const right = await navPermissionOf(h.meta, 'table:@invoices:update', install);
      expect(right).toMatch(new RegExp(`^table:${h.connectionId}:[^:]+${h.real('invoices')}:update$`));
      expect(await navPermissionOf(h.meta, 'app:@:staff', install)).toBe('app:studio:staff');
      // A table the app does not have, another app's, or no database: no right, so nobody.
      expect(await navPermissionOf(h.meta, 'table:@nothing:update', install)).toBeNull();
      expect(await navPermissionOf(h.meta, 'table:@invoices:update', { ...install, appKey: 'other' })).toBeNull();
      expect(await navPermissionOf(h.meta, 'table:@invoices:update', { ...install, connectionId: null })).toBeNull();
    });

    it('hides only the rows whose right the reader does not hold', async () => {
      const install = { address: 'studio', appKey: 'studio', connectionId: h.connectionId };
      const items = [{ id: 'home' }, { id: 'look', requires: 'table:@invoices:update' }, { id: 'odd', requires: 'legal:@:edit' }];
      const right = (await navPermissionOf(h.meta, 'table:@invoices:update', install))!;
      const manager = await hiddenNavRows(h.meta, [{ install, items }], async (permission) => permission === right);
      expect([...(manager.get('studio') ?? [])]).toEqual(['odd']);
      const desk = await hiddenNavRows(h.meta, [{ install, items }], async () => false);
      expect([...(desk.get('studio') ?? [])]).toEqual(['look', 'odd']);
    });
  });
}
