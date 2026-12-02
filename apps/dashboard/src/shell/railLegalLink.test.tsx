// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The rail's "Legal texts" row: offered to a shop owner whose app role writes
 * one install's legal texts. Whoever holds the privacy action opens the page
 * from Server settings, so their rail (and every screenshot of it) is as before.
 */
import { describe, expect, it } from 'vitest';

import { makeBootstrap } from '../test/fixtures.js';
import { useRailRows } from './railParts.js';

const legalRow = (data: Parameters<typeof makeBootstrap>[0]) =>
  useRailRows(makeBootstrap(data)).platformLinksFor('people').some((link) => link.to === '/studio/legal');

describe('the Legal texts rail row', () => {
  it('is not added for the privacy action, which has Server settings', () => {
    expect(legalRow({ roles: ['owner'], systemActions: ['privacy.manage'] } as never)).toBe(false);
    expect(legalRow({ roles: ['owner'], systemActions: ['privacy.manage'], legalApps: ['shop'] } as never)).toBe(false);
  });

  it('is offered by one install’s legal grant alone', () => {
    expect(legalRow({ roles: ['shop-owner'], systemActions: [], legalApps: ['shop/b'] } as never)).toBe(true);
  });

  it('is not offered to anyone else', () => {
    expect(legalRow({ roles: ['shop-owner'], systemActions: [], legalApps: [] } as never)).toBe(false);
    expect(legalRow({ roles: ['shop-owner'], systemActions: [] } as never)).toBe(false);
  });
});
