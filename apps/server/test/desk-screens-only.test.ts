// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DESK'S STAFF DOOR FROM ITS OWN SCREENS. A screens-only account (an agent
 * who opens only the desk's staff screens) reaches every desk route on a
 * connection of their apps, and none on another.
 */
import { describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';

const ROUTES = Object.keys(ROW_COVERAGE)
  .filter((key) => key.includes(' /api/v1/desk/'))
  .map((key) => {
    const [method, path] = key.split(' ') as [string, string];
    return { method, path };
  });

describe('the routes of the desk door', () => {
  it('are all there is to check', () => {
    expect(ROUTES.length).toBeGreaterThanOrEqual(19);
  });

  it.each(ROUTES)('$method $path is open to a screens-only account on their app\'s connection', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, { connectionId: 'c1', table: 'tickets' }, new Set(['c1']))).toBe(true);
  });

  it.each(ROUTES)('$method $path stays shut on a connection not of their apps', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, { connectionId: 'c2', table: 'tickets' }, new Set(['c1']))).toBe(false);
  });
});
