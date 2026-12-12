// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The rail's "Translations" row: offered to whoever holds "Edit, import and export translations", right after Legal texts, and to a
 * translator holding that grant alone; to nobody else, an Admin without the grant included.
 */
import { describe, expect, it } from 'vitest';

import { makeBootstrap } from '../test/fixtures.js';
import { useRailRows } from './railParts.js';

const rows = (data: Parameters<typeof makeBootstrap>[0]) => useRailRows(makeBootstrap(data)).platformLinksFor('people').map((link) => link.to);

describe('the Translations rail row', () => {
  it('is offered by the translations grant alone', () => {
    expect(rows({ roles: ['translator'], systemActions: ['translations.manage'] } as never)).toEqual(['/studio/translations']);
  });

  it('sits right after Legal texts', () => {
    const shown = rows({ roles: ['shop-owner'], systemActions: ['translations.manage'], legalApps: ['shop'] } as never);
    expect(shown.indexOf('/studio/translations')).toBe(shown.indexOf('/studio/legal') + 1);
  });

  it('is not offered without the grant', () => {
    expect(rows({ roles: ['admin'], systemActions: ['users.manage'] } as never)).not.toContain('/studio/translations');
  });
});
