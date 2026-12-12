// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The rail's "Analytics" row: offered to whoever may see visitors, or may open at least one board (a page of
 * figures); right after Report builder; never to anyone else.
 */
import { describe, expect, it } from 'vitest';

import { makeBootstrap } from '../test/fixtures.js';
import { useRailRows } from './railParts.js';

const rows = (data: Parameters<typeof makeBootstrap>[0]) => useRailRows(makeBootstrap(data)).platformLinksFor('library').map((link) => link.to);

const board = { pageId: 'page_sales', slug: 'weekly-sales', labelKey: 'nav.sales', fallback: 'Weekly sales', icon: 'layout-dashboard', order: 3, board: true as const };

describe('the Analytics rail row', () => {
  it('is offered to who may see visitors, right after Report builder', () => {
    const shown = rows({ roles: ['super-admin'], systemActions: ['analytics.view'] } as never);
    expect(shown).toContain('/analytics');
    expect(shown.indexOf('/analytics')).toBe(shown.indexOf('/report-builder') + 1);
  });

  it('is offered to who may open a board, wherever it is filed', () => {
    expect(rows({ roles: ['clerk'], systemActions: [], nav: { groups: [{ key: 'workspace', items: [board] }] } } as never)).toContain('/analytics');
    expect(rows({ roles: ['clerk'], systemActions: [], nav: { groups: [] }, hiddenPages: [board] } as never)).toContain('/analytics');
  });

  it('is not offered to anyone else', () => {
    expect(rows({ roles: ['clerk'], systemActions: [] } as never)).not.toContain('/analytics');
  });
});
