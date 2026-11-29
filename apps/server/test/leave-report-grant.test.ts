// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `leave:<grantKey>:report`: one install's accountant report and nothing else.
 * A staff grant never opens it, a wildcard never reaches it, an add-on's role
 * is never given it, and an update that adds it is asked about.
 */
import { installFloorWords, WORD_FLOORS, type Manifest } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { grantsAdded, leaveReportGrantsOf, roleIssues } from '../src/apps/manifest-roles.js';
import { appLeaveReportPermission, grantMatches, grantsFromMatrixRows, isGranted, matrixRowsFromGrants, parseGrant, parsePermission } from '../src/rbac/permissions.js';

const app = (permissions: string[], kind: 'app' | 'add-on' = 'app', leave = true): Manifest =>
  ({
    kind,
    key: 'hr',
    name: 'HR',
    version: '1.0.0',
    ...(kind === 'add-on' ? { addOn: {} } : {}),
    requiredSchema: { tables: [{ ref: 'requests', ...(leave ? { leave: {} } : {}), columns: [] }] },
    roles: [{ key: 'payroll', name: 'Payroll', permissions }],
  }) as unknown as Manifest;

describe('the leave report grant', () => {
  it('parses for one install, a later install included', () => {
    expect(parsePermission(appLeaveReportPermission('hr'))).toEqual({ kind: 'leave', appKey: 'hr', action: 'report' });
    expect(parsePermission(appLeaveReportPermission('hr~kiln'))).toEqual({ kind: 'leave', appKey: 'hr~kiln', action: 'report' });
  });

  it.each(['leave:*:report', 'leave:h*:report', 'leave:hr:*', 'leave:hr:manage', 'leave::report', 'leave:hr', 'leave:h/r:report'])('refuses %s', (grant) => {
    expect(parseGrant(grant)).toBeNull();
  });

  it('is never reached by a staff grant, a wildcard or another install', () => {
    const wanted = appLeaveReportPermission('hr');
    for (const grant of ['app:hr:staff', 'app:*:staff', 'leave:hr~kiln:report', 'people:hr:manage', 'payments:hr:refund', 'table:*:*:*', 'page:*:*']) {
      expect(grantMatches(grant, wanted), grant).toBe(false);
      expect(isGranted(new Set([grant]), wanted), grant).toBe(false);
    }
    expect(isGranted(new Set([wanted]), wanted)).toBe(true);
    expect(isGranted(new Set([wanted]), 'app:hr:staff')).toBe(false);
  });

  it('survives the stored matrix as its own row', () => {
    const { rows, invalid } = matrixRowsFromGrants([appLeaveReportPermission('hr~kiln'), 'app:hr~kiln:staff']);
    expect(invalid).toEqual([]);
    expect(rows.map((row) => row.resourceRef).sort()).toEqual(['hr~kiln', 'leave-report/hr~kiln']);
    const back = grantsFromMatrixRows(rows.map((row, index) => ({ id: `p${index}`, roleId: 'r', createdAt: 0, updatedAt: 0, ...row })) as never);
    expect(back.sort()).toEqual(['app:hr~kiln:staff', 'leave:hr~kiln:report']);
  });

  it("is an app role's, on an app with a leave table", () => {
    expect(roleIssues(app(['leave:@:report']))).toEqual([]);
    expect(JSON.stringify(roleIssues(app(['leave:@:report'], 'add-on')))).toContain('never an add-on');
    expect(JSON.stringify(roleIssues(app(['leave:@:report'], 'app', false)))).toContain('no leave table');
  });

  it('is asked about when an update adds it', () => {
    expect(grantsAdded(app([]), app(['leave:@:report'])).leaveReportGrants.map((grant) => grant.roleName)).toEqual(['Payroll']);
    expect(grantsAdded(app(['leave:@:report']), app(['leave:@:report'])).leaveReportGrants).toEqual([]);
    expect(leaveReportGrantsOf(app(['leave:@:report'], 'add-on'))).toEqual([]);
  });

  it('asks for the release that reads it', () => {
    expect(WORD_FLOORS['roles.leaveReport']).toBeDefined();
    expect(installFloorWords(app(['leave:@:report']) as never).map((one) => one.word)).toContain('roles.leaveReport');
  });
});
