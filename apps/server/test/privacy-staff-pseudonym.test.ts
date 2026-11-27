// SPDX-License-Identifier: AGPL-3.0-only
/** WHO AN ERASED STAFF PERSON READS AS: one name per account, the same on every run, and nothing without the secret. */
import { describe, expect, it } from 'vitest';

import { erasedAccountAddress, isErasedAccount, staffPseudonym } from '../src/privacy/staff-person.js';

const SECRET = 'a-secret-long-enough-for-the-test-0123456789';

describe('the pseudonym of an erased staff person', () => {
  it('reads as the comp draws it, and is the same every time', () => {
    const one = staffPseudonym(SECRET, 'usr_ann');
    expect(one).toMatch(/^Person [0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(staffPseudonym(SECRET, 'usr_ann')).toBe(one);
  });

  it('tells accounts apart, and changes with the secret', () => {
    expect(staffPseudonym(SECRET, 'usr_ann')).not.toBe(staffPseudonym(SECRET, 'usr_bo'));
    expect(staffPseudonym(`${SECRET}-other`, 'usr_ann')).not.toBe(staffPseudonym(SECRET, 'usr_ann'));
  });

  it('leaves the account an address of its own, on the reserved domain', () => {
    const address = erasedAccountAddress('usr_Ann.1');
    expect(address).toBe('erased-usr-ann-1@erased.invalid');
    expect(isErasedAccount({ email: address })).toBe(true);
    expect(isErasedAccount({ email: 'ann@x.test' })).toBe(false);
  });
});
