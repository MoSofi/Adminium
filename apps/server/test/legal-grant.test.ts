// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `legal:<grantKey>:edit`: one install's legal texts and business, and
 * nothing else. A staff grant never opens it, a wildcard never reaches it,
 * an add-on's role is never given it, an app without legal texts cannot give
 * it, and an update that adds it is asked about. The import of an earlier
 * version's texts is read by a later Adminium: until then it is refused at
 * install, never installed silently.
 */
import { installFloorWords, LEGAL_FLOOR, LEGAL_TEXT_KINDS, WORD_FLOORS, type Manifest } from '@adminium/manifest';
import { LEGAL_KINDS, SERVER_LEGAL_KINDS } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { grantsAdded, legalGrantsOf, roleIssues } from '../src/apps/manifest-roles.js';
import { MANIFEST_WORDS_PLANNED, MANIFEST_WORDS_RUN, refusePlannedOnly } from '../src/crud/unbuilt-rules.js';
import { appLegalPermission, grantMatches, grantsFromMatrixRows, isGranted, matrixRowsFromGrants, parseGrant, parsePermission, PERMISSIONS } from '../src/rbac/permissions.js';

const app = (permissions: string[], kind: 'app' | 'add-on' = 'app', legal = true): Manifest =>
  ({
    kind,
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    ...(kind === 'add-on' ? { addOn: {} } : {}),
    ...(legal ? { legal: { kinds: ['legal_notice', 'terms'] } } : {}),
    requiredSchema: { tables: [{ ref: 'orders', columns: [] }] },
    roles: [{ key: 'owner', name: 'Owner', permissions }],
  }) as unknown as Manifest;

describe('the legal texts grant', () => {
  it('parses for one install, a later install included', () => {
    expect(parsePermission(appLegalPermission('shop'))).toEqual({ kind: 'legal', appKey: 'shop', action: 'edit' });
    expect(parsePermission(appLegalPermission('shop~b'))).toEqual({ kind: 'legal', appKey: 'shop~b', action: 'edit' });
  });

  it.each(['legal:*:edit', 'legal:s*:edit', 'legal:shop:*', 'legal:shop:publish', 'legal::edit', 'legal:shop', 'legal:sh/op:edit'])('refuses %s', (grant) => {
    expect(parseGrant(grant)).toBeNull();
  });

  it('is never reached by a staff grant, a wildcard, the privacy people grant or another install', () => {
    const wanted = appLegalPermission('shop');
    for (const grant of ['app:shop:staff', 'app:*:staff', 'legal:shop~b:edit', PERMISSIONS.privacyPeople, 'people:shop:manage', 'table:*:*:*', 'page:*:*']) {
      expect(grantMatches(grant, wanted), grant).toBe(false);
      expect(isGranted(new Set([grant]), wanted), grant).toBe(false);
    }
    expect(isGranted(new Set([wanted]), wanted)).toBe(true);
    // Nor does it open the server's set.
    expect(isGranted(new Set([wanted]), PERMISSIONS.privacyManage)).toBe(false);
  });

  it('survives the stored matrix as its own row', () => {
    const { rows, invalid } = matrixRowsFromGrants([appLegalPermission('shop~b'), 'app:shop~b:staff']);
    expect(invalid).toEqual([]);
    expect(rows.map((row) => row.resourceRef).sort()).toEqual(['legal-edit/shop~b', 'shop~b']);
    const back = grantsFromMatrixRows(rows.map((row, index) => ({ id: `p${index}`, roleId: 'r', createdAt: 0, updatedAt: 0, ...row })) as never);
    expect(back.sort()).toEqual(['app:shop~b:staff', 'legal:shop~b:edit']);
  });

  it("is an app role's, on an app that shows legal texts", () => {
    expect(roleIssues(app(['legal:@:edit']))).toEqual([]);
    expect(JSON.stringify(roleIssues(app(['legal:@:edit'], 'add-on')))).toContain('never an add-on');
    expect(JSON.stringify(roleIssues(app(['legal:@:edit'], 'app', false)))).toContain('no \\"legal\\" block');
  });

  it('is asked about when an update adds it', () => {
    expect(grantsAdded(app([]), app(['legal:@:edit'])).legalGrants.map((grant) => grant.roleName)).toEqual(['Owner']);
    expect(grantsAdded(app(['legal:@:edit']), app(['legal:@:edit'])).legalGrants).toEqual([]);
    expect(legalGrantsOf(app(['legal:@:edit'], 'add-on'))).toEqual([]);
  });

  it('asks for the release that reads it', () => {
    expect(WORD_FLOORS['roles.legalEdit']).toBe(LEGAL_FLOOR);
    expect(installFloorWords(app(['legal:@:edit']) as never).map((one) => one.word)).toEqual(expect.arrayContaining(['legal', 'roles.legalEdit']));
  });
});

describe('the legal block on this server', () => {
  it('keeps the same kinds as the manifest, and lets an install follow the server for two of them', () => {
    expect([...LEGAL_KINDS]).toEqual([...LEGAL_TEXT_KINDS]);
    expect([...SERVER_LEGAL_KINDS]).toEqual(['legal_notice', 'privacy']);
  });

  it('runs the block, its grant, its import, the order version, the daily cap and the must-carry blocks', () => {
    expect(MANIFEST_WORDS_RUN).toEqual(expect.arrayContaining(['legal', 'roles.legalEdit', 'legal.import', 'column.legalVersion', 'outbox.dailyCap', 'emailTemplates.mustCarry']));
    expect(MANIFEST_WORDS_PLANNED['legal.import']).toBeUndefined();
    const withImport = { kind: 'app', key: 'shop', legal: { kinds: ['terms'], import: { settings: { table: 'settings', columns: { terms: 'terms' } } } } };
    expect(() => refusePlannedOnly(withImport, '"shop"')).not.toThrow();
  });
});
