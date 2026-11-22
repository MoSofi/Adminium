// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `people:<grantKey>:manage`: one install's door, and nothing else's. A staff
 * grant never opens it, a wildcard never reaches it, and it survives the trip
 * through the stored matrix.
 */
import { describe, expect, it } from 'vitest';

import { appPeoplePermission, grantMatches, grantsFromMatrixRows, isGranted, matrixRowsFromGrants, parseGrant, parsePermission } from '../src/rbac/permissions.js';

describe('the people grant', () => {
  it('parses for one install, a later install included', () => {
    expect(parsePermission(appPeoplePermission('hr'))).toEqual({ kind: 'people', appKey: 'hr', action: 'manage' });
    expect(parsePermission(appPeoplePermission('hr~kiln'))).toEqual({ kind: 'people', appKey: 'hr~kiln', action: 'manage' });
  });

  it.each(['people:*:manage', 'people:h*:manage', 'people:hr:*', 'people:hr:staff', 'people::manage', 'people:hr', 'people:h/r:manage'])('refuses %s', (grant) => {
    expect(parseGrant(grant)).toBeNull();
  });

  it('is never reached by a staff grant, a wildcard staff grant or another install', () => {
    const wanted = appPeoplePermission('hr');
    for (const grant of ['app:hr:staff', 'app:*:staff', 'people:hr~kiln:manage', 'accounts:hr:connect', 'payments:hr:refund', 'table:*:*:*', 'page:*:*']) {
      expect(grantMatches(grant, wanted), grant).toBe(false);
      expect(isGranted(new Set([grant]), wanted), grant).toBe(false);
    }
    expect(isGranted(new Set([wanted]), wanted)).toBe(true);
  });

  it('does not open the staff screens', () => {
    expect(isGranted(new Set([appPeoplePermission('hr')]), 'app:hr:staff')).toBe(false);
  });

  it('survives the stored matrix as its own row', () => {
    const { rows, invalid } = matrixRowsFromGrants([appPeoplePermission('hr~kiln'), 'app:hr~kiln:staff']);
    expect(invalid).toEqual([]);
    expect(rows.map((row) => row.resourceRef).sort()).toEqual(['hr~kiln', 'people-manage/hr~kiln']);
    const back = grantsFromMatrixRows(rows.map((row, index) => ({ id: `p${index}`, roleId: 'r', createdAt: 0, updatedAt: 0, ...row })) as never);
    expect(back.sort()).toEqual(['app:hr~kiln:staff', 'people:hr~kiln:manage']);
  });
});
