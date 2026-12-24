// SPDX-License-Identifier: MIT
/**
 * An action may take a moment (`timestamp?`): a delivery window, a tap. It is read of a column that keeps one, or
 * spelled with its zone; a day, a word or a row is refused, for the add-on would be handed nothing.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, postingFitIssues, postingSchema, validateManifest, WORD_FLOORS, type Ledger } from '../src/index.js';
import { LEDGER, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;

const ledger = (): Ledger => {
  const copy = structuredClone(LEDGER) as unknown as { actions: Record<string, { inputs: Doc }> };
  copy.actions['count']!.inputs['from'] = 'timestamp?';
  return copy as unknown as Ledger;
};
const kit = (min: string): Doc => {
  const doc = structuredClone(LEDGER_KIT) as unknown as Doc & { addOn: Doc };
  return { ...doc, compatibility: { minAdminiumVersion: min }, addOn: { ...doc.addOn, ledgers: [ledger()] } };
};
const TYPES: Record<string, string> = { starts_at: 'timestamptz', plain: 'timestamp', day: 'date', note: 'text' };
const fit = (from: unknown, where: 'map' | 'reverse' = 'map') => {
  const mapped = where === 'map' ? { map: { account: 'account_id', quantity: 'qty', from }, reverse: { on: { column: 'status', in: ['off'] } } } : { map: { account: 'account_id', quantity: 'qty' }, reverse: { on: { column: 'status', in: ['off'] }, map: { from } } };
  const posting = postingSchema.parse({ id: 'one', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, post: { on: { create: true } }, ...mapped });
  return postingFitIssues(posting, ledger(), { timed: false, typeOf: (mapping) => (typeof mapping === 'string' ? TYPES[mapping] : 'parent' in mapping ? TYPES[mapping.parent] : undefined) }).filter((issue) => issue.path.at(-1) === 'from');
};

describe('an input that takes a moment', () => {
  it('is read of a column that keeps one, or spelled with its zone', () => {
    for (const from of ['starts_at', 'plain', { parent: 'starts_at' }, { value: '2026-05-01T08:00:00Z' }, { value: '2026-05-01T08:00:00.5+02:00' }]) expect(fit(from), JSON.stringify(from)).toEqual([]);
    // A column nobody here can say the type of is judged where it is known.
    expect(fit('elsewhere')).toEqual([]);
    expect(fit({ setting: 'opens_at' })).toEqual([]);
  });

  it.each([['day'], ['note'], [{ parent: 'day' }], [{ row: true }], [{ value: '2026-05-01' }], [{ value: '2026-05-01T08:00:00' }], [{ value: '2026-99-01T08:00:00Z' }], [{ value: 4 }]])('takes nothing else: %j', (from) => {
    expect(fit(from)).toEqual([{ path: ['map', 'from'], message: expect.stringMatching(/^"from" takes a moment/) }]);
    expect(fit(from, 'reverse')).toEqual([{ path: ['reverse', 'map', 'from'], message: expect.stringMatching(/^"from" takes a moment/) }]);
  });

  it('may be left out, and asks for the release that hands it over', () => {
    expect(validateManifest(kit('0.4.17')).ok).toBe(true);
    expect(installFloorWords(kit('0.4.17') as never)).toContainEqual({ word: 'ledger.timestampInput', path: 'addOn.ledgers.0.actions.count.inputs' });
    expect(WORD_FLOORS['ledger.timestampInput']).toBe('0.4.17');
    const old = validateManifest(kit('0.4.16'));
    expect(old.ok ? '' : old.issues.map((issue) => issue.message).join()).toMatch(/0\.4\.17/);
  });
});
