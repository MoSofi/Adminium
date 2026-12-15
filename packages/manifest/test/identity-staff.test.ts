// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A person found by address for staff too (`publicAccess[].identity.staff`):
 * a word of its own release, read only as `true`.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, STAFF_PERSON_FLOOR, WORD_FLOORS } from '../src/index.js';

const doc = (staff: unknown) => ({ publicAccess: [{ table: 'orders', methods: ['POST'], identity: { table: 'customers', email: 'email', link: 'customer_id', staff } }] });

describe('a person found by address for staff too', () => {
  it('is a word of its own release', () => {
    expect(WORD_FLOORS['publicAccess.identity.staff']).toBe(STAFF_PERSON_FLOOR);
    expect(installFloorWords(doc(true))).toContainEqual({ word: 'publicAccess.identity.staff', path: 'publicAccess.0.identity.staff' });
  });

  it('is not the word without it', () => {
    expect(installFloorWords(doc(undefined)).map((one) => one.word)).not.toContain('publicAccess.identity.staff');
  });
});
