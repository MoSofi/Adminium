// SPDX-License-Identifier: MIT
/** `holders.people[].phone`: somebody an add-on's row of value names by their number. */
import { describe, expect, it } from 'vitest';

import { holdersIssues, installFloorWords, WORD_FLOORS, type Holders } from '../src/index.js';

const column = (ref: string, type = 'text', more: object = {}) => ({ ref, type, nullable: true, ...more });
const table = (person: Partial<Holders['people'][number]>, columns: object[] = []) => ({
  holders: { live: { status: 'status', open: ['issued'], left: 'left' }, people: [{ email: 'email', forgotten: 'gone', ...person }] },
  columns: [column('status', 'enum', { enum: ['issued'] }), column('left', 'int'), column('email'), column('gone', 'bool'), column('mobile'), ...columns] as never,
});
const said = (one: ReturnType<typeof table>) => holdersIssues(one).map((issue) => issue.message);

describe('a holder known by a number', () => {
  it('needs no key and no sale beside it', () => {
    expect(said(table({ phone: 'mobile' }))).toEqual([]);
    expect(said(table({})).join('\n')).toContain('name a `key`, a `sale` or a `phone`');
  });

  it('is a text column of its own that can be emptied', () => {
    expect(said(table({ phone: 'nope' }))).toEqual(['the table has no column "nope"']);
    expect(said(table({ phone: 'left' })).join('\n')).toContain('"left" is not text');
    expect(said(table({ phone: 'fixed' }, [{ ref: 'fixed', type: 'text' }]))).toEqual(['"fixed" cannot be emptied: it is not nullable']);
    expect(said(table({ name: 'mobile', phone: 'mobile' }))).toEqual(['"mobile" is named twice: the number has a column of its own']);
  });

  it('is read from the release that finds people by it', () => {
    const words = installFloorWords({ kind: 'add-on', requiredSchema: { tables: [{ ref: 'members', ...table({ phone: 'mobile' }) }] } } as never);
    expect(words).toContainEqual(expect.objectContaining({ word: 'holders.phone', path: 'requiredSchema.tables.0.holders.people.0.phone' }));
    expect(WORD_FLOORS['holders.phone']).toBe('0.4.17');
  });
});
