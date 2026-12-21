// SPDX-License-Identifier: MIT
/**
 * `desk:<grantKey>:<action>`: one install's desk rights and nothing else. A
 * staff grant never opens one, a wildcard never reaches one, an add-on's role
 * is never given one, an app with no desk table cannot give one, and an
 * update that adds one is asked about.
 */
import { DESK_INTAKE_FLOOR, installFloorWords, WORD_FLOORS, type Manifest } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { deskGrantsOf, grantsAdded, roleIssues } from '../src/apps/manifest-roles.js';
import { appDeskPermission, DESK_ACTIONS, grantMatches, grantsFromMatrixRows, isGranted, matrixRowsFromGrants, parseGrant, parsePermission } from '../src/rbac/permissions.js';

const app = (permissions: string[], kind: 'app' | 'add-on' = 'app', desk = true): Manifest =>
  ({
    kind,
    key: 'helpdesk',
    name: 'Help desk',
    version: '1.0.0',
    ...(kind === 'add-on' ? { addOn: {} } : {}),
    requiredSchema: { tables: [{ ref: 'tickets', ...(desk ? { desk: {} } : {}), columns: [] }] },
    roles: [{ key: 'lead', name: 'Lead', permissions }],
  }) as unknown as Manifest;

describe('the desk rights', () => {
  it('parse for one install and one right, a later install included', () => {
    for (const action of DESK_ACTIONS) {
      expect(parsePermission(appDeskPermission('helpdesk', action))).toEqual({ kind: 'desk', appKey: 'helpdesk', action });
      expect(parsePermission(appDeskPermission('helpdesk~north', action))).toEqual({ kind: 'desk', appKey: 'helpdesk~north', action });
    }
  });

  it.each(['desk:*:assign', 'desk:h*:assign', 'desk:helpdesk:*', 'desk:helpdesk:reply', 'desk::assign', 'desk:helpdesk', 'desk:help/desk:assign'])('refuses %s', (grant) => {
    expect(parseGrant(grant)).toBeNull();
  });

  it('are never reached by a staff grant, a wildcard, another install or another right', () => {
    const wanted = appDeskPermission('helpdesk', 'merge');
    for (const grant of ['app:helpdesk:staff', 'app:*:staff', 'desk:helpdesk~north:merge', 'desk:helpdesk:assign', 'texts:helpdesk:reply', 'table:*:*:*', 'page:*:*']) {
      expect(grantMatches(grant, wanted), grant).toBe(false);
      expect(isGranted(new Set([grant]), wanted), grant).toBe(false);
    }
    expect(isGranted(new Set([wanted]), wanted)).toBe(true);
    expect(isGranted(new Set([wanted]), 'app:helpdesk:staff')).toBe(false);
  });

  it('survive the stored matrix, one row per right', () => {
    const grants = DESK_ACTIONS.map((action) => appDeskPermission('helpdesk~north', action));
    const { rows, invalid } = matrixRowsFromGrants([...grants, 'app:helpdesk~north:staff']);
    expect(invalid).toEqual([]);
    expect(rows.map((row) => row.resourceRef).sort()).toEqual(['helpdesk~north', ...DESK_ACTIONS.map((action) => `desk-${action}/helpdesk~north`)].sort());
    const back = grantsFromMatrixRows(rows.map((row, index) => ({ id: `p${index}`, roleId: 'r', createdAt: 0, updatedAt: 0, ...row })) as never);
    expect(back.sort()).toEqual(['app:helpdesk~north:staff', ...grants].sort());
  });

  it("are an app role's, on an app with a desk table", () => {
    expect(roleIssues(app(DESK_ACTIONS.map((action) => `desk:@:${action}`)))).toEqual([]);
    expect(JSON.stringify(roleIssues(app(['desk:@:assign'], 'add-on')))).toContain('never an add-on');
    expect(JSON.stringify(roleIssues(app(['desk:@:assign'], 'app', false)))).toContain('no desk table');
    expect(JSON.stringify(roleIssues(app(['desk:@:reply'])))).toContain('is not a grant an app can give');
  });

  it('are asked about, right by right, when an update adds one', () => {
    expect(deskGrantsOf(app(['desk:@:assign', 'desk:@:reports']))).toEqual([
      { role: 'helpdesk-lead', roleName: 'Lead', action: 'assign' },
      { role: 'helpdesk-lead', roleName: 'Lead', action: 'reports' },
    ]);
    expect(grantsAdded(app(['desk:@:assign']), app(['desk:@:assign', 'desk:@:merge'])).deskGrants).toEqual([{ role: 'helpdesk-lead', roleName: 'Lead', action: 'merge' }]);
    expect(grantsAdded(app(['desk:@:assign']), app(['desk:@:assign'])).deskGrants).toEqual([]);
    expect(deskGrantsOf(app(['desk:@:assign'], 'add-on'))).toEqual([]);
  });

  it('ask for the release that reads them', () => {
    expect(WORD_FLOORS['roles.desk']).toBeDefined();
    expect(installFloorWords(app(['desk:@:assign']) as never).map((one) => one.word)).toContain('roles.desk');
    // The trusted door's right came later: a release of its own.
    expect(installFloorWords(app(['desk:@:intake']) as never).map((one) => one.word)).toContain('roles.deskIntake');
    expect(installFloorWords(app(['desk:@:intake']) as never).map((one) => one.word)).not.toContain('roles.desk');
    expect(WORD_FLOORS['roles.deskIntake']).toBe(DESK_INTAKE_FLOOR);
  });

  it('give a key the trusted door alone: intake is shown on the install check, and no other right comes with it', () => {
    expect(deskGrantsOf(app(['desk:@:intake']))).toEqual([{ role: 'helpdesk-lead', roleName: 'Lead', action: 'intake' }]);
    const intake = appDeskPermission('helpdesk', 'intake');
    for (const other of DESK_ACTIONS.filter((action) => action !== 'intake')) expect(isGranted(new Set([intake]), appDeskPermission('helpdesk', other))).toBe(false);
    expect(isGranted(new Set([intake]), 'app:helpdesk:staff')).toBe(false);
  });
});
