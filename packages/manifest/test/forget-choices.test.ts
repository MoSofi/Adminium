// SPDX-License-Identifier: MIT
/** What becomes of what a person made, by the choice they send as they delete their details: what the word asks of an app. */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { installFloorWords } from '../src/words.js';
import { forgetChoicesApp } from './forget-choices-fixture.js';
import type { Doc } from './memberships-fixture.js';

type Step = Doc & { table: string };
const choicesOf = (doc: Doc): Record<string, Step[]> => ((doc['publicAccess'] as Doc[])[0]!['forget'] as Doc)['choices'] as never;
const said = (change: (choices: Record<string, Step[]>, doc: Doc) => void = () => undefined): string => {
  const doc = forgetChoicesApp();
  change(choicesOf(doc), doc);
  const out = validateManifest(doc);
  return out.ok ? '' : out.issues.map((one) => `${String(one.path)}: ${one.message}`).join('\n');
};
const step = (choices: Record<string, Step[]>, name: string, table: string): Step => choices[name]!.find((one) => one.table === table)!;

describe('forget.choices', () => {
  it('is taken, with its floor', () => {
    expect(said()).toBe('');
    expect(installFloorWords(forgetChoicesApp()).map((one) => one.word)).toContain('publicAccess.forget.choices');
    expect(said((_, doc) => ((doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.10'))).toContain('"publicAccess.forget.choices" is read by Adminium 0.4.13 and later');
  });

  it('offers two to four answers, each about the same tables', () => {
    expect(said((choices) => delete choices['keep'])).toContain('a person chooses between two and 4 answers');
    expect(said((choices) => (choices['Keep it'] = choices['keep']!))).not.toBe('');
    expect(said((choices) => (choices['keep'] = choices['keep']!.filter((one) => one.table !== 'comments')))).toContain('another choice says what becomes of "comments" (by "author_id"), and "keep" does not: name it here too');
    expect(said((choices) => choices['keep']!.push({ table: 'comments', by: 'author_id' }))).toContain('"comments" is named twice by the same link');
  });

  it('finds the rows by a link to the person who leaves', () => {
    expect(said((choices) => (step(choices, 'keep', 'posts')['by'] = 'space_id'))).toContain('"posts.space_id" does not point at a row of "customers", the person who leaves');
    expect(said((choices) => delete step(choices, 'keep', 'posts')['by'])).toContain('a choice finds the rows by a link to the person (by), or is about their own row (self)');
    expect(said((choices) => (step(choices, 'keep', 'posts')['self'] = true))).toContain('"customers"');
    expect(said((choices) => (step(choices, 'keep', 'admissions')['unlink'] = true))).toContain('"admissions.person_id" may not be empty, so the link cannot go');
  });

  it('empties and sets only what a person’s going may change', () => {
    const empty = (table: string, columns: string[]) => said((choices) => (step(choices, 'remove', table)['empty'] = columns));
    const set = (table: string, values: Doc) => said((choices) => (step(choices, 'remove', table)['set'] = values));
    expect(empty('posts', ['nothing'])).toContain('"posts" has no column "nothing"');
    expect(empty('posts', ['space_id'])).toContain('is a key or a link');
    expect(empty('posts', ['state'])).toContain('is decided by Adminium, so it is not emptied');
    expect(empty('posts', ['posted_at'])).toContain('"posts.posted_at" may not be empty');
    expect(empty('customers', ['name'])).toContain('one of the columns every choice empties or stamps');
    expect(set('posts', { state: 'gone' })).toContain('"gone" is not a value of "posts.state"');
    expect(set('posts', { posted_at: 'x' })).toContain('neither a choice nor a yes or a no');
    expect(set('customers', { listed: 'no' })).toContain('is a yes or a no');
    expect(set('posts', { comment_count: true })).toContain('decided by Adminium, so it is not set');
  });

  it('is not offered on rows that count somewhere else', () => {
    const about = (table: string, by: string) =>
      said((choices) => {
        for (const steps of Object.values(choices)) steps.push({ table, by });
      });
    expect(about('memberships', 'customer_id')).toContain('"memberships" keeps memberships: a choice cannot change its rows');
    expect(
      said((_, doc) => {
        (doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'posts')!['keep'] = { law: 'tax' };
      }),
    ).toContain('the law keeps the rows of "posts", so no choice changes them');
  });
});
