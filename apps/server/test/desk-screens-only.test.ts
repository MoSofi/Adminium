// SPDX-License-Identifier: MIT
/**
 * THE DESK'S STAFF DOOR FROM ITS OWN SCREENS. A screens-only account (an agent
 * who opens only the desk's staff screens) reaches every desk route on a
 * connection of their apps, and none on another.
 */
import { describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';

/** The trusted door is a key's alone: a key never meets the screens-only wall, and a person never passes it. */
const KEY_ONLY = (key: string): boolean => key.endsWith('/:table/requests');

const ROUTES = Object.keys(ROW_COVERAGE)
  .filter((key) => key.includes(' /api/v1/desk/') && !KEY_ONLY(key))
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

  it('keeps the trusted door shut to a screens-only account, on their own connection too', () => {
    const doors = Object.keys(ROW_COVERAGE).filter((key) => key.includes(' /api/v1/desk/') && KEY_ONLY(key));
    expect(doors).toHaveLength(2);
    for (const key of doors) {
      const [method, path] = key.split(' ') as [string, string];
      expect(allowedForScreensOnly(method, path, { connectionId: 'c1', table: 'tickets' }, new Set(['c1']))).toBe(false);
    }
  });

  it.each(ROUTES)('$method $path stays shut on a connection not of their apps', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, { connectionId: 'c2', table: 'tickets' }, new Set(['c1']))).toBe(false);
  });
});
