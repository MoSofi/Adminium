// SPDX-License-Identifier: MIT
/**
 * `history: "named"`: who reads what happened to a table's rows, on an app's
 * own table, on an add-on's, and in the roles that ask for it.
 */
import { describe, expect, it } from 'vitest';

import { addOnRoleTableHold, installFloorWords, isAddOnManifest, ROW_HISTORY_FLOOR, validateManifest, WORD_FLOORS, type RoleAddOnTable } from '../src/index.js';
import { LEDGER_HOST, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const shifts: Doc = { ref: 'shifts', history: 'named', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }] };
const role = (permissions: string[]): Doc => ({ key: 'planner', name: 'Planner', permissions });

function manifest(tables: Doc[] = [shifts], roles: Doc[] = [role(['table:@shifts:read', 'table:@shifts:history'])], floor: string = ROW_HISTORY_FLOOR): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'rota',
    name: 'Rota',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Rota.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: { tables },
    pages: [{ ref: 'rota-shifts', template: 'page-crud', title: { key: 't', fallback: 'Shifts' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'shifts' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    roles,
  };
}

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('a table that says who reads its history', () => {
  it('validates, and asks for the release that reads it', () => {
    expect(messages(manifest())).toEqual([]);
    expect(installFloorWords(manifest()).map((found) => found.word)).toContain('table.history');
    expect(WORD_FLOORS['table.history']).toBe(ROW_HISTORY_FLOOR);
    expect(messages(manifest(undefined, undefined, '0.4.15')).join('\n')).toContain('table.history');
  });

  it('may be said with no role that asks: the owner alone reads it', () => {
    expect(messages(manifest([shifts], [role(['table:@shifts:read'])]))).toEqual([]);
  });

  it('refuses another value', () => {
    expect(messages(manifest([{ ...shifts, history: 'staff' }])).join('\n')).toContain('history');
  });

  it('refuses a right to a history everybody reads, and one without the read', () => {
    const { history: _word, ...plain } = shifts;
    expect(messages(manifest([plain]))).toEqual(['roles.0.permissions.1: whoever reads "shifts" reads its history: give the table "history": "named" to say who may, or take this grant out']);
    expect(messages(manifest([shifts], [role(['table:@shifts:history'])]))).toEqual(['roles.0.permissions.0: "table:@shifts:history" shows what happened to the rows the role reads: give it "table:@shifts:read" too']);
  });

  it('takes the read of the role it clones', () => {
    const clone = { key: 'lead', name: 'Lead', cloneFrom: 'staff', permissions: ['table:@shifts:history'] };
    expect(messages(manifest([shifts], [{ ...role(['table:@shifts:read']), key: 'staff' }, clone]))).toEqual([]);
  });
});

describe('an add-on\'s table that says it', () => {
  type TableDoc = { ref: string; history?: string; appGrants?: Doc };
  const kit = (actions: string[], named = true): Doc => {
    const doc = structuredClone(LEDGER_KIT) as unknown as { compatibility: Doc; requiredSchema: { tables: TableDoc[] } };
    doc.compatibility = { minAdminiumVersion: ROW_HISTORY_FLOOR };
    const accounts = doc.requiredSchema.tables.find((table) => table.ref === 'accounts')!;
    if (named) accounts.history = 'named';
    accounts.appGrants = { actions };
    return doc as unknown as Doc;
  };
  const grant = (actions: RoleAddOnTable['actions']): RoleAddOnTable => ({ addOn: 'ledger-kit', table: 'accounts', actions });
  const held = (doc: Doc, actions: RoleAddOnTable['actions']) => {
    const result = validateManifest(doc);
    if (!result.ok || !isAddOnManifest(result.manifest)) throw new Error(JSON.stringify(result));
    return addOnRoleTableHold(grant(actions), result.manifest);
  };

  it('gives it to an app\'s role where the add-on allows it, and names what it cut', () => {
    expect(messages(kit(['read', 'history']))).toEqual([]);
    expect(held(kit(['read', 'history']), ['read', 'history']).actions).toEqual(['read', 'history']);
    const cut = held(kit(['read']), ['read', 'history']);
    expect([cut.actions, cut.narrowed?.actions]).toEqual([['read'], ['history']]);
  });

  it('refuses to offer a history everybody reads, or one without the read', () => {
    expect(messages(kit(['read', 'history'], false)).join('\n')).toContain('whoever reads "accounts" reads its history');
    expect(messages(kit(['history'])).join('\n')).toContain('allow "read" too');
  });

  it('is asked for by an app, with the read, from the release that gives it', () => {
    const host = (actions: string[], floor: string): Doc => {
      const doc = structuredClone(LEDGER_HOST) as unknown as Doc;
      doc['compatibility'] = { minAdminiumVersion: floor };
      doc['roles'] = [{ key: 'clerk', name: 'Clerk', permissions: [], tables: [{ addOn: 'ledger-kit', table: 'accounts', actions }] }];
      return doc;
    };
    expect(messages(host(['read', 'history'], ROW_HISTORY_FLOOR))).toEqual([]);
    expect(messages(host(['history'], ROW_HISTORY_FLOOR)).join('\n')).toContain('give it "read" too');
    expect(messages(host(['read', 'history'], '0.4.15')).join('\n')).toContain('roles.history');
  });
});
