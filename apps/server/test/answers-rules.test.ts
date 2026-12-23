// SPDX-License-Identifier: MIT
/**
 * What an owner's own rule may hear, judged as it is drawn; when an answer
 * counts as said already; and a renamed column that still hears.
 */
import { describe, expect, it } from 'vitest';

import { hearsMisfits, ownerHearsIssue } from '../src/answers/rules.js';
import { holdsAnswer } from '../src/answers/write.js';
import { renamedInRule } from '../src/schema-ddl/rename-repair.js';

const column = (name: string, logicalType: string, over: object = {}) => ({ name, logicalType, nullable: true, isPrimaryKey: false, enumRef: null, ...over });
const table = {
  name: 'parts',
  states: { column: 'stage' },
  columns: [
    column('id', 'integer', { isPrimaryKey: true, nullable: false }),
    column('stage', 'enum'),
    column('qty', 'decimal'),
    column('heard', 'enum', { enumRef: 'e1' }),
    column('picked', 'varchar', { options: { values: [{ value: 'held' }] } }),
    column('words', 'text'),
    column('whole', 'integer'),
    column('must', 'text', { nullable: false }),
    column('kept', 'integer'),
    column('starts', 'text', { default: 'none' }),
    column('worked', 'decimal', { formula: { mul: ['part_got', 2] } }),
    column('part_got', 'decimal'),
  ],
} as never;
const manifest = { requiredSchema: { tables: [{ ref: 'holds', columns: [{ ref: 'state', type: 'enum', enum: ['held', 'taken'] }, { ref: 'amount', type: 'decimal' }] }] } } as never;
const action = { tells: { table: 'holds', columns: ['state', 'amount'] } } as never;
const posting = (hears: Record<string, string>, receipt: string | undefined = 'kept') => ({ id: 'part', into: { addOn: 'kit', ledger: 'units', action: 'use' }, map: { quantity: 'qty' }, hears, ...(receipt === undefined ? {} : { receipt }) }) as never;
const say = (hears: Record<string, string>, values = ['held', 'taken'], receipt = 'kept') =>
  ownerHearsIssue({ posting: posting(hears, receipt), table, model: { tables: [], relations: [], enums: [{ id: 'e1', values }] } as never, manifest, action, decided: new Set(['words']), read: new Set(['qty', 'worked']) });

describe('what an owner’s rule may hear', () => {
  it('a column that fits', () => {
    expect(say({ heard: 'state' })).toBeNull();
  });
  it('is refused with a sentence when it does not', () => {
    expect(say({ nowhere: 'state' })).toBe('parts has no column "nowhere" to hear an answer in.');
    expect(say({ id: 'amount' })).toContain("is the row's key");
    expect(say({ stage: 'state' })).toContain("keeps the row's state");
    expect(say({ must: 'state' })).toContain('may not be empty');
    expect(say({ words: 'state' })).toContain('decided by another rule');
    expect(say({ qty: 'amount' })).toContain('read by this rule');
    expect(say({ whole: 'amount' })).toBe('"amount" is told as decimal, and "whole" holds int.');
    expect(say({ heard: 'state' }, ['held'])).toBe('"state" may be "taken", which "heard" does not take.');
    expect(say({ picked: 'state' })).toBe('"state" may be "taken", which "picked" does not take.');
    expect(say({ starts: 'state' })).toContain('has no default');
    expect(say({ part_got: 'amount' })).toContain('read by this rule');
    expect(say({ heard: 'state' }, undefined, 'words')).toContain('decided by another rule');
    expect(say({ heard: 'state' }, undefined, 'part_got')).toContain('which is a whole number');
    expect(say({ whole: 'state' }, undefined, 'whole')).toContain('named twice by this rule');
    expect(say({ heard: 'state' }, undefined, 'gone')).toContain('has no column "gone"');
    expect(say({ heard: 'colour' })).toContain('does not tell "colour"');
  });
  it('at a run a list too short leaves the column in: the save says which value it refuses', () => {
    expect(hearsMisfits(posting({ picked: 'state' }), table, manifest, action, undefined, false)).toEqual([]);
    expect(hearsMisfits(posting({ whole: 'amount' }), table, manifest, action, undefined, false)).toHaveLength(1);
  });
});

describe('an answer the row holds already', () => {
  const holds = (logicalType: string, answer: unknown, held: unknown, scale?: number) => holdsAnswer({ logicalType } as never, answer, held, scale);
  it('is the same however a database spells it', () => {
    expect(holds('decimal', '2', '2.000', 3)).toBe(true);
    expect(holds('decimal', '2.0004', 2, 3)).toBe(true);
    expect(holds('decimal', '2.5', '2.000', 3)).toBe(false);
    expect(holds('boolean', true, 1)).toBe(true);
    expect(holds('date', '2027-03-05', '2027-03-05 00:00:00')).toBe(true);
    expect(holds('timestamptz', '2027-03-05T10:00:00.400Z', new Date('2027-03-05T10:00:00Z'))).toBe(true);
    expect(holds('text', '1', '1.0')).toBe(false);
    expect(holds('text', null, undefined)).toBe(true);
    expect(holds('text', null, '')).toBe(false);
  });
});

it('a renamed column still hears', () => {
  const rule = { postings: [{ id: 'part', map: {}, hears: { heard: 'state', words: 'heard' }, receipt: 'kept' }] };
  expect(renamedInRule('table.postings', rule, 'heard', 'part_state')).toMatchObject({ postings: [{ hears: { part_state: 'state', words: 'heard' }, receipt: 'kept' }] });
  expect(renamedInRule('table.postings', rule, 'kept', 'part_receipt')).toMatchObject({ postings: [{ receipt: 'part_receipt' }] });
});
