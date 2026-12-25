// SPDX-License-Identifier: MIT
/** The owner's sentence before an update names what would be opened: a case for each kind of change the server knows. */
import { describe, expect, it } from 'vitest';

import type { PublicWideningChange, PublicWideningRow } from './appsApi.js';
import { wideningSentences } from './PublicWiderCard.js';

const row = (changes: PublicWideningChange[], more: Partial<PublicWideningRow> = {}): PublicWideningRow => ({ ref: 'shop_orders', owner: 'shop', table: 'orders', columns: [], methods: [], rows: false, changes, reasons: [], ...more });
const said = (...rows: PublicWideningRow[]) => wideningSentences(rows).map((one) => one.sentence);
const one = (kind: string, more: Partial<PublicWideningChange> = {}) => said(row([{ kind, word: 'w', ...more }]))[0];

describe('what an update lets visitors do, in one sentence', () => {
  it.each([
    ['see', { columns: ['code'] }, 'see code'],
    ['fill', { columns: ['lot_id'] }, 'fill in lot id'],
    ['reach', {}, 'reach more entries'],
    ['find', { columns: ['email', 'phone'] }, 'search, filter or sort by email, phone'],
    ['set', { columns: ['status'], values: ['paid', 'free'] }, 'set status to paid, free'],
    ['any', { columns: ['status'] }, 'set status to any value'],
    ['when', {}, 'change entries in more cases'],
    ['empty', { columns: ['terms_ok'] }, 'leave terms ok empty'],
    ['given', { columns: ['state'], values: ['paid'] }, 'get another starting value for state: paid'],
    ['unset', { columns: ['state'] }, 'get no starting value for state any more'],
    ['limits', {}, 'do this more often, or with more at once'],
    ['signin', {}, 'do this with another or a weaker sign-in, or without one'],
    ['robots', {}, 'do this without the check against robots'],
    ['checks', {}, 'send entries that a check refused before'],
    ['along', { columns: ['lines'] }, 'send lines along with an entry'],
    ['open', { columns: ['paper'] }, 'open the files in paper'],
    ['upload', { columns: ['photo'] }, 'upload files into photo'],
    ['left', {}, 'see more about what is still free'],
    ['count', {}, 'see how many entries there are'],
    ['mail', {}, 'have another email sent'],
    ['pay', {}, 'be sent to pay for an entry'],
    ['link', {}, 'open or change entries through a link of their own'],
    ['ended', {}, 'use a link after it has ended'],
    ['text', { columns: ['name'] }, 'write links, long numbers or longer text in name'],
    ['book', {}, 'book or sign up by themselves'],
    ['others', {}, 'see or do things for another person'],
    ['person', {}, 'be matched to a person by their email address'],
    ['names', {}, 'name entries they cannot see'],
    ['download', {}, 'download what is kept about them'],
    ['forget', {}, 'delete more of what is kept about them'],
    ['cascade', {}, 'delete entries together with what hangs on them'],
    ['try', {}, 'try an entry out without sending it'],
    ['twice', {}, 'send the same entry twice'],
    ['closed', {}, 'do this at times when it was closed'],
    ['who', {}, 'do this though it was not open to them before'],
    ['stay', {}, 'stay signed in for longer'],
    ['enter', { columns: ['code'] }, 'sign in with code'],
    ['other', { columns: ['new_word'] }, 'do something new that has no words yet (new word)'],
    // A kind a later server knows and this dashboard does not.
    ['tomorrow', {}, 'do something new that has no words yet (w)'],
  ] as [string, Partial<PublicWideningChange>, string][])('%s', (kind, more, words) => {
    expect(one(kind, more)).toBe(`In “orders”, visitors could also ${words}.`);
  });

  it('says a column, its values and the rows sent along each where they are, once', () => {
    const lines = { word: 'children.agrees', in: 'lines' };
    expect(
      said(
        row([{ kind: 'set', word: 'writableValues', columns: ['status'], values: ['paid'] }, { kind: 'see', word: 'withhold', columns: ['code'] }, { kind: 'checks', ...lines }], { columns: ['note'], rows: true }),
        row([{ kind: 'see', word: 'withhold', columns: ['code'] }, { kind: 'empty', word: 'children.requires', in: 'lines', columns: ['product_id'] }], { ref: 'shop_orders_2' }),
      ),
    ).toEqual(['In “orders”, visitors could also see note, code and set status to paid.', 'In “orders (lines)”, visitors could also send entries that a check refused before and leave product id empty.']);
  });

  it('says more rows without what they are only where the server lists no changes', () => {
    const { changes: _, ...older } = row([], { rows: true });
    expect(said(older)).toEqual(['In “orders”, visitors could also reach more entries.']);
    expect(said(row([{ kind: 'limits', word: 'anonymous' }], { rows: true }))).toEqual(['In “orders”, visitors could also do this more often, or with more at once.']);
  });
});
