// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN APP'S REVIEWS SCREEN FROM ITS OWN STAFF ADDRESS. A screens-only account (a front desk that opens only its app's
 * screens) reads why a review waits, and reaches Delete, on a connection of their apps, and on no other.
 */
import { describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';

const ROUTES = Object.keys(ROW_COVERAGE)
  .filter((key) => key.includes(' /api/v1/reviews/'))
  .map((key) => {
    const [method, path] = key.split(' ') as [string, string];
    return { method, path };
  });

describe('the routes of the reviews screen', () => {
  it('are the holds and Delete', () => {
    expect(ROUTES.map(({ method, path }) => `${method} ${path}`).sort()).toEqual(['GET /api/v1/reviews/:connectionId/:table/holds', 'POST /api/v1/reviews/:connectionId/:table/:id/delete']);
  });

  it.each(ROUTES)('$method $path is open to a screens-only account on their app\'s connection', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, { connectionId: 'c1', table: 'forms_reviews', id: '1' }, new Set(['c1']))).toBe(true);
  });

  it.each(ROUTES)('$method $path stays shut on a connection not of their apps', ({ method, path }) => {
    expect(allowedForScreensOnly(method, path, { connectionId: 'c2', table: 'forms_reviews', id: '1' }, new Set(['c1']))).toBe(false);
  });
});
