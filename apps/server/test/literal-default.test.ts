// SPDX-License-Identifier: MIT
/**
 * A column's database default, as the write path reads it: the value it
 * stores. A text default is its text, whatever it looks like; a number, a
 * boolean or a typed NULL is read as one; a quoted spelling (MariaDB's, or
 * one kept from before) is read without its quotes.
 */
import { describe, expect, it } from 'vitest';

import { leftOutChoices, literalDefault } from '../src/crud/left-out.js';

const literal = (text: string) => ({ kind: 'literal' as const, text });

describe('literalDefault', () => {
  it('reads a text default as its text, even one that looks like something else', () => {
    expect(literalDefault(literal('true'), 'varchar')).toBe('true');
    expect(literalDefault(literal('null'), 'text')).toBe('null');
    expect(literalDefault(literal('a::b'), 'varchar')).toBe('a::b');
    expect(literalDefault(literal('queued'), 'varchar')).toBe('queued');
  });

  it('reads a quoted spelling without its quotes or cast', () => {
    expect(literalDefault(literal("'it''s'"), 'varchar')).toBe("it's");
    expect(literalDefault(literal("'away'::character varying"))).toBe('away');
  });

  it('reads a boolean, a number and a typed NULL as themselves', () => {
    expect(literalDefault(literal('true'), 'boolean')).toBe(true);
    expect(literalDefault(literal('1'), 'integer')).toBe('1');
    expect(literalDefault(literal('NULL::integer'), 'integer')).toBeNull();
    expect(literalDefault({ kind: 'now' })).toBeUndefined();
    expect(literalDefault(null)).toBeUndefined();
  });
});

describe('leftOutChoices', () => {
  const table = (columns: [name: string, logicalType: string, value: unknown][], states?: { column: string; initial: string }) =>
    ({ table: { columns: columns.map(([name, logicalType, value]) => ({ name, logicalType, default: value })), ...(states === undefined ? {} : { states }) } }) as unknown as Parameters<typeof leftOutChoices>[1];
  const none = () => false;

  it('judges a default by value, as each database spells it', () => {
    for (const spelled of ['false', '0', "'0'", "'f'::boolean"]) expect(leftOutChoices({ on: [false] }, table([['on', 'boolean', literal(spelled)]]), none), spelled).toEqual([]);
    expect(leftOutChoices({ on: [true] }, table([['on', 'boolean', literal('0')]]), none)).toEqual([{ column: 'on', value: false }]);
    expect(leftOutChoices({ rate: [1.5] }, table([['rate', 'decimal', literal('1.50')]]), none)).toEqual([]);
    expect(leftOutChoices({ via: ['desk'] }, table([['via', 'varchar', literal("'desk'::character varying")]]), none)).toEqual([]);
    // MySQL's own spelling of a text default written as an expression.
    expect(leftOutChoices({ via: ['desk'] }, table([['via', 'varchar', { kind: 'expression', text: "_utf8mb4\\'desk\\'" }]]), none)).toEqual([]);
    expect(leftOutChoices({ via: ['page'] }, table([['via', 'varchar', { kind: 'expression', text: "_utf8mb4\\'desk\\'" }]]), none)).toEqual([{ column: 'via', value: 'desk' }]);
  });

  it('no default, a typed NULL, a column that is sent and the first state are no choice', () => {
    expect(leftOutChoices({ a: ['x'], b: [1], gone: [1] }, table([['a', 'text', null], ['b', 'integer', literal('NULL::integer')]]), none)).toEqual([]);
    expect(leftOutChoices({ a: ['x'] }, table([['a', 'text', literal("'y'")]]), (column) => column === 'a')).toEqual([]);
    expect(leftOutChoices({ state: ['done'] }, table([['state', 'text', literal("'new'")]], { column: 'state', initial: 'new' }), none)).toEqual([]);
    expect(leftOutChoices({ state: ['done'] }, table([['state', 'text', literal("'held'")]], { column: 'state', initial: 'new' }), none)).toEqual([{ column: 'state', value: 'held' }]);
    expect(leftOutChoices(undefined, table([]), none)).toEqual([]);
  });

  it('a default only the database can work out is none of the values', () => {
    expect(leftOutChoices({ at: ['2026-01-01'], who: ['ada'] }, table([['at', 'timestamptz', { kind: 'now' }], ['who', 'text', { kind: 'expression', text: 'current_user()' }]]), none)).toEqual([
      { column: 'at', value: null },
      { column: 'who', value: null },
    ]);
  });
});
