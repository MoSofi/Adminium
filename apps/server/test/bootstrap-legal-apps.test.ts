// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `legalAppGrants`: the bootstrap's `legalApps`, so a shop owner whose role
 * writes only their own install's legal texts finds the page in the rail.
 */
import { describe, expect, it } from 'vitest';

import { appLegalPermission, legalAppGrants } from '../src/rbac/permissions.js';

describe('legalAppGrants', () => {
  it('lists each install a role writes the legal texts of, once and sorted', () => {
    expect(legalAppGrants([appLegalPermission('shop/b'), 'texts:hotel:read', appLegalPermission('shop'), appLegalPermission('shop')])).toEqual(['shop', 'shop/b']);
  });

  it('ignores every other grant, the server-wide privacy action included', () => {
    expect(legalAppGrants(['system:privacy:manage', 'privacy:shop:people', 'legal:shop:read', 'legal:*'])).toEqual([]);
  });
});
