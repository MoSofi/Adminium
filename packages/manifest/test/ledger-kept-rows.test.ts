// SPDX-License-Identifier: MIT
/** What an action says of rows that stand without its answer: whether a save from outside may (`unavailable.public`), and whether it needs all of them worked out first (`settledFirst`). */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { LEDGER, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;
const kit = (action: string, more: Doc, min = '0.4.17'): Doc => {
  const ledger = structuredClone(LEDGER) as unknown as { actions: Record<string, Doc> };
  Object.assign(ledger.actions[action]!, more);
  const doc = structuredClone(LEDGER_KIT) as unknown as Doc & { addOn: Doc };
  return { ...doc, compatibility: { minAdminiumVersion: min }, addOn: { ...doc.addOn, ledgers: [ledger] } };
};
const said = (doc: Doc): string => {
  const found = validateManifest(doc);
  return found.ok ? '' : found.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const allow = (LEDGER as unknown as { actions: Record<string, { unavailable?: { allow: Doc } }> }).actions['use']!.unavailable!.allow;

describe('rows kept without an answer', () => {
  it('may be a guest\'s too where the action says so, from the release that reads it', () => {
    const open = { unavailable: { allow, public: true } };
    expect(said(kit('use', open))).toBe('');
    expect(installFloorWords(kit('use', open) as never)).toContainEqual({ word: 'ledger.unavailable.public', path: 'addOn.ledgers.0.actions.use.unavailable.public' });
    expect(WORD_FLOORS['ledger.unavailable.public']).toBe('0.4.17');
    expect(said(kit('use', open, '0.4.16'))).toMatch(/0\.4\.17/);
    expect(said(kit('use', { unavailable: { allow, public: false } }))).toMatch(/./);
  });

  it('are worked out before an action that needs them first, from the release that reads it', () => {
    expect(said(kit('count', { settledFirst: true }))).toBe('');
    expect(installFloorWords(kit('count', { settledFirst: true }) as never)).toContainEqual({ word: 'ledger.settledFirst', path: 'addOn.ledgers.0.actions.count.settledFirst' });
    expect(WORD_FLOORS['ledger.settledFirst']).toBe('0.4.17');
    expect(said(kit('count', { settledFirst: true }, '0.4.16'))).toMatch(/0\.4\.17/);
    expect(said(kit('count', { settledFirst: false }))).toMatch(/./);
  });

  it('never before one that may stand without an answer itself, or that only gives back', () => {
    expect(said(kit('use', { settledFirst: true }))).toMatch(/may stand without an answer/);
    expect(said(kit('count', { settledFirst: true, phases: ['reverse'] }))).toMatch(/only gives back/);
  });
});
