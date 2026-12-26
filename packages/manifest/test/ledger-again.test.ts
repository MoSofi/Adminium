// SPDX-License-Identifier: MIT
/** An action may name whose right it takes to have a row worked out again (`again`): a right on one of the add-on's own tables, and never for an action that holds or decides. */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { LEDGER, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;
const kit = (action: string, again: unknown, min = '0.4.17', more: Doc = {}): Doc => {
  const ledger = structuredClone(LEDGER) as unknown as { actions: Record<string, Doc> };
  Object.assign(ledger.actions[action]!, { again }, more);
  const doc = structuredClone(LEDGER_KIT) as unknown as Doc & { addOn: Doc };
  return { ...doc, compatibility: { minAdminiumVersion: min }, addOn: { ...doc.addOn, ledgers: [ledger] } };
};
const said = (doc: Doc): string => {
  const found = validateManifest(doc);
  return found.ok ? '' : found.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const RIGHT = { table: 'accounts', may: 'update' };

describe('a row worked out again', () => {
  it('is asked for with a right on one of the add-on\'s own tables, from the release that reads it', () => {
    expect(said(kit('count', RIGHT))).toBe('');
    expect(said(kit('count', { ...RIGHT, may: 'create' }))).toBe('');
    expect(installFloorWords(kit('count', RIGHT) as never)).toContainEqual({ word: 'ledger.again', path: 'addOn.ledgers.0.actions.count.again' });
    expect(WORD_FLOORS['ledger.again']).toBe('0.4.17');
    expect(said(kit('count', RIGHT, '0.4.16'))).toMatch(/0\.4\.17/);
  });

  it.each([
    [{ ...RIGHT, table: 'nowhere' }, /not one of this add-on's own tables/],
    [{ ...RIGHT, table: 'postings' }, /receipt table/],
    [{ ...RIGHT, may: 'read' }, /./],
    [{ ...RIGHT, who: 'all' }, /./],
    [true, /./],
  ])('and by nothing else: %j', (again, why) => {
    expect(said(kit('count', again))).toMatch(why);
  });

  it('never for what holds, decides, or takes nothing', () => {
    expect(said(kit('use', RIGHT))).toMatch(/a hold that ran out is not worked out again/);
    expect(said(kit('count', RIGHT, '0.4.17', { decides: [{ input: 'quantity', min: '0', max: { read: 'accounts', column: 'balance' } }] }))).toMatch(/decided once/);
    expect(said(kit('count', RIGHT, '0.4.17', { phases: ['reverse'] }))).toMatch(/has no "post" phase/);
  });
});
