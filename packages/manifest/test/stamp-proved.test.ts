// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A STAMP OF WHETHER THE PERSON WAS PROVED: a yes or no column, set from a
 * link of the same row (an order's customer), read by a review's `proved`.
 * Read from its own release on: an older floor is told the one to set.
 */
import { describe, expect, it } from 'vitest';

import { REVIEW_MODERATION_FLOOR, validateManifest } from '../src/index.js';
import { columnOf, issuesText, tableOf, valid, type Doc } from './invoicing-fixture.js';

const expectIssue = (m: Doc, fragment: string) => expect(issuesText(m)).toContain(fragment);

function withProved(set: unknown, type = 'bool', floor = REVIEW_MODERATION_FLOOR): Doc {
  const m = valid();
  (m['compatibility'] as Doc)['minAdminiumVersion'] = floor;
  // From 0.3.99 on, every kind of mail says its class.
  const outbox = m['outbox'] as Doc;
  outbox['classes'] = Object.fromEntries(Object.keys(outbox['kinds'] as Doc).map((kind) => [kind, 'service']));
  (tableOf(m, 'proposals')['columns'] as Doc[]).push({ ref: 'client_proved', type, nullable: true, rules: { stamp: { set, on: 'create' } } });
  return m;
}

describe('a stamp of whether the person was proved', () => {
  it('is a yes or no, set from a link of its row', () => {
    expect(issuesText(withProved({ proved: 'client_id' }))).toBe('');
    expect(validateManifest(withProved({ proved: 'client_id' })).ok).toBe(true);
    expect(columnOf(withProved({ proved: 'client_id' }), 'proposals', 'client_proved')['type']).toBe('bool');
  });

  it('refuses a column that is no yes or no, and a person that is no link of the row', () => {
    expectIssue(withProved({ proved: 'client_id' }, 'text'), 'whether the person was proved is a yes or no: a bool column');
    expectIssue(withProved({ proved: 'nope' }), '"proposals" has no column "nope"');
    expectIssue(withProved({ proved: 'signed_name' }), '"proposals.signed_name" names the person: a link');
    expect(validateManifest(withProved({ proved: 'client_id', staff: 'user-id' })).ok).toBe(false);
  });

  it('is read from its own release on', () => {
    expectIssue(withProved({ proved: 'client_id' }, 'bool', '0.3.99'), `"stamp.proved" is read by Adminium ${REVIEW_MODERATION_FLOOR} and later`);
  });
});
