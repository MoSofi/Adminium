// SPDX-License-Identifier: AGPL-3.0-only
/** A producer's `where`: one condition, or a list that must all hold. */
import { describe, expect, it } from 'vitest';

import { holds } from '../src/outbox/producers.js';

describe('which rows a producer hears', () => {
  const pack = { holder_email: 'ava@lumen.example', quiet: false };

  it('one condition, as before', () => {
    expect(holds({ column: 'holder_email', isNull: false }, pack)).toBe(true);
    expect(holds({ column: 'holder_email', isNull: false }, { ...pack, holder_email: null })).toBe(false);
    expect(holds(undefined, pack)).toBe(true);
  });

  it('a list: every condition holds, or the row is not heard', () => {
    const where = [{ column: 'holder_email', isNull: false }, { column: 'quiet', eq: false }];
    expect(holds(where, pack)).toBe(true);
    expect(holds(where, { ...pack, quiet: true })).toBe(false);
    expect(holds(where, { ...pack, holder_email: null })).toBe(false);
    // As a driver hands a bool back: MySQL's 0 is false.
    expect(holds(where, { ...pack, quiet: 0 })).toBe(true);
  });
});
