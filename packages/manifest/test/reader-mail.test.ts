// SPDX-License-Identifier: MIT
/** The words of a mail judged for its reader: what each asks of the entry it names, and what is refused at install. */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { installFloorWords } from '../src/words.js';
import type { Doc } from './memberships-fixture.js';
import { readerMail } from './reader-mail-fixture.js';

const said = (change: (doc: Doc) => void = () => undefined): string => {
  const doc = readerMail();
  change(doc);
  const out = validateManifest(doc);
  return out.ok ? '' : out.issues.map((one) => `${String(one.path)}: ${one.message}`).join('\n');
};
const producer = (doc: Doc, kind: string): Doc => ((doc['outbox'] as Doc)['producers'] as Doc[]).find((one) => one['kind'] === kind)!;
const entry = (doc: Doc, name: string): Doc => (doc['publicAccess'] as Doc[]).find((one) => one['name'] === name)!;
const content = (doc: Doc, at: number): { subject: string; blocks: { block: string; data: Doc }[] } => ((doc['emailTemplates'] as Doc[])[at]!['locales'] as Record<string, never>)['en-US']!;
const from = (doc: Doc): Doc => content(doc, 1).blocks[1]!.data['from'] as Doc;

describe('a mail judged for its reader', () => {
  it('is taken, each word with its floor', () => {
    expect(said()).toBe('');
    expect(new Set(installFloorWords(readerMail()).map((one) => one.word))).toEqual(new Set([...installFloorWords(readerMail()).map((one) => one.word), 'outbox.readsAs', 'outbox.except', 'outbox.onlyWithRows', 'outbox.everySetting', 'emailTemplates.rowsAsReader']));
    expect(said((doc) => ((doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.10'))).toContain('"outbox.readsAs" is read by Adminium 0.4.14 and later');
  });

  it('names an entry that asks who reads it, by a sign-in and nothing more', () => {
    expect(said((doc) => (producer(doc, 'answered')['readsAs'] = 'nowhere'))).toContain('"nowhere" is not the name of a public entry on the customer key');
    expect(said((doc) => (producer(doc, 'answered')['readsAs'] = 'feed'))).toContain('the entry "feed" reads "posts", and the message is about a row of "comments"');
    expect(said((doc) => (entry(doc, 'feed')['methods'] = ['POST']))).toContain('the entry "feed" reads no rows (GET)');
    expect(said((doc) => (from(doc)['entry'] = 'talks'))).toContain('"talks" is not the name of a public entry');
    expect(
      said((doc) => {
        delete entry(doc, 'feed')['holds'];
        delete entry(doc, 'feed')['level'];
      }),
    ).toContain('the entry "feed" does not ask who reads it');
  });

  it('goes to the person who signs in with that address, and to nobody else', () => {
    expect(said((doc) => (producer(doc, 'answered')['recipient'] = { setting: { table: 'settings', column: 'shop_name' } }))).toContain('goes to the person on file who signs in with that address');
    expect(
      said((doc) => {
        (doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'customers')!['columns'] = [
          ...((doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'customers')!['columns'] as Doc[]),
          { ref: 'other_email', type: 'text', maxLength: 254, nullable: true },
        ];
        ((doc['outbox'] as Doc)['recipient'] as Doc)['email'] = 'other_email';
      }),
    ).toContain('the outbox writes to "customers.other_email", and the customer key signs in "customers.email"');
  });

  it('prints of the row only what the entry shows, and reads nothing past it', () => {
    expect(said((doc) => (content(doc, 0).subject = 'Re: {{comment.desk_note}}'))).toContain('which does not show "desk_note"');
    expect(said((doc) => content(doc, 0).blocks.push({ block: 'email.rows', data: { from: { link: 'comment', table: 'comments', via: 'post_id' }, row: { title: '{{row.body}}' } } }))).toContain('its lists are their own rows');
    expect(said((doc) => (content(doc, 1).blocks[1]!.data['row'] = { title: '{{row.desk_note}}' }))).toContain('the entry "feed" does not show "desk_note"');
    expect(said((doc) => (content(doc, 1).blocks[1]!.data['row'] = { title: '{{row.space.name}}' }))).toContain('"posts" has no column "space"');
  });

  it('prints nothing of another row: the one it points at, or another the message names', () => {
    for (const name of ['post.title', 'comment.post.title', 'author.name', 'customer.name']) {
      expect(said((doc) => (content(doc, 0).subject = `Re: {{${name}}}`)), name).toContain(`"${name}" is read past the entry`);
    }
    // The person it goes to is theirs to be called by, and a mail judged for nobody prints as before.
    expect(said((doc) => (content(doc, 0).subject = 'For {{recipient.first_name}}'))).toBe('');
    expect(
      said((doc) => {
        delete producer(doc, 'answered')['readsAs'];
        content(doc, 0).subject = 'Re: {{post.title}}';
      }),
    ).toBe('');
  });

  it('is warned of where a mail by the clock goes to somebody with nothing to read', () => {
    const warned = (change: (doc: Doc) => void = () => undefined) => {
      const doc = readerMail();
      change(doc);
      return validateManifest(doc).warnings.filter((one) => one.message.includes('say onlyWithRows'));
    };
    expect(warned()).toEqual([]);
    expect(warned((doc) => delete producer(doc, 'weekly')['onlyWithRows'])).toEqual([{ path: expect.stringMatching(/^outbox\.producers\.\d+\.every$/), message: expect.stringContaining('goes also to somebody who has none') }]);
  });

  it('orders and bounds a list only by what the entry shows', () => {
    expect(said((doc) => (from(doc)['orderBy'] = 'hidden.desc'))).toContain('the entry "feed" does not show "hidden"');
    expect(said((doc) => (from(doc)['since'] = { column: 'title', days: 7 }))).toContain('"posts.title" is no date');
    expect(said((doc) => (from(doc)['since'] = { column: 'posted_at', days: 61 }))).not.toBe('');
    expect(said((doc) => (from(doc)['limit'] = 51))).not.toBe('');
    expect(said((doc) => (from(doc)['under'] = { link: 'comment', via: 'space_id' }))).toContain('"posts.space_id" does not point at the row "comment" names');
    expect(said((doc) => content(doc, 1).blocks.push(content(doc, 1).blocks[1]!, content(doc, 1).blocks[1]!))).toContain('an email lists at most 2 pages of its reader\'s rows');
  });

  it('leaves out by links that can name a person', () => {
    const except = (rules: unknown) => said((doc) => (producer(doc, 'answered')['except'] = rules));
    expect(except([{ is: 'nobody' }])).toContain('"comments" has no column "nobody"');
    expect(except([{ is: 'post_id' }])).toContain('"comments.post_id" does not name one of "customers"');
    expect(except([{ table: 'nowhere', person: 'person_id', other: 'hidden_id', is: 'author_id' }])).toContain('"nowhere" is not a table of this app');
    expect(except([{ table: 'follows', person: 'person_id', other: 'post_id', is: 'author_id' }])).toContain('do not name rows of the same table');
    expect(except([{ table: 'follows', person: 'person_id', other: 'post_id', is: 'post_id' }]), 'whoever follows the post').toBe('');
    expect(except([])).not.toBe('');
  });

  it('is silent only where it has lists, and reads its clock from a setting that can hold one', () => {
    expect(said((doc) => (producer(doc, 'answered')['onlyWithRows'] = true))).toContain('lists no rows of its reader\'s');
    const every = (doc: Doc) => producer(doc, 'weekly')['every'] as Doc;
    expect(said((doc) => (every(doc)['day'] = { setting: { table: 'settings', column: 'shop_name' } }))).toContain('outbox.producers.1.every.day.setting');
    expect(said((doc) => (every(doc)['at'] = { setting: { table: 'settings', column: 'nothing' } }))).toContain('outbox.producers.1.every.at.setting');
    expect(said((doc) => ((every(doc)['day'] = 'monday'), (every(doc)['at'] = '08:00')))).toBe('');
    expect(
      said((doc) => {
        const column = ((doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'settings')!['columns'] as Doc[]).find((one) => one['ref'] === 'weekly_day')!;
        column['enum'] = ['monday', 'never'];
      }),
    ).toContain('offers "never": a day is one of monday');
  });
});
