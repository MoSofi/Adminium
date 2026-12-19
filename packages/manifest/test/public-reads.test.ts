// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The two words of an add-on's rows read through a person's own app row
 * (`public-reads.ts`): each found where it is written, each from 0.4.1, and
 * a read's columns and link held to what the add-on lets be read.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, publicReadFits, WORD_FLOORS } from '../src/index.js';

const read = { select: ['label', 'amount'], through: { table: 'affiliates', link: 'payee_id', via: 'payee_id' } };

describe('an add-on\'s rows read through a person\'s own app row', () => {
  it('names each word where it is written, from 0.4.1', () => {
    expect(WORD_FLOORS['publicReads']).toBe('0.4.1');
    expect(WORD_FLOORS['table.publicRead']).toBe('0.4.1');
    const app = { kind: 'app', publicReads: [{ addOn: 'earn', table: 'lines', ...read }], requiredSchema: { tables: [] } };
    expect(installFloorWords(app as never).map((found) => `${found.word} ${found.path}`)).toContain('publicReads publicReads');
    const addOn = { kind: 'add-on', requiredSchema: { tables: [{ ref: 'payees', columns: [] }, { ref: 'lines', columns: [], publicRead: { via: 'payee_id', columns: ['label'] } }] } };
    expect(installFloorWords(addOn as never).map((found) => `${found.word} ${found.path}`)).toContain('table.publicRead requiredSchema.tables.1.publicRead');
  });

  it('holds a read to the add-on\'s link and columns', () => {
    expect(publicReadFits(read, { via: 'payee_id', columns: ['id', 'label', 'amount'] })).toBeNull();
    expect(publicReadFits(read, undefined)).toBe('the add-on does not let this table be read by the public (publicRead)');
    expect(publicReadFits({ ...read, through: { ...read.through, via: 'rule_id' } }, { via: 'payee_id', columns: ['label', 'amount'] })).toBe('the add-on\'s rows are read by "payee_id" only, not "rule_id"');
    expect(publicReadFits(read, { via: 'payee_id', columns: ['label'] })).toBe('the add-on does not let "amount" be read by the public');
  });
});
