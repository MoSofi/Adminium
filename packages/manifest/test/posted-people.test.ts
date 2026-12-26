// SPDX-License-Identifier: MIT
/**
 * A person handed to an add-on: which of its rows then hold them is the
 * add-on's to say (`holdsPeople` on the action), that a posting carries them
 * the app's (`copies: [{ "posting": … }]`). What each manifest is refused for
 * alone, and what the two are refused for together.
 */
import { describe, expect, it } from 'vitest';

import { composeManifest, installFloorWords, POSTING_PEOPLE_FLOOR, postedCopyMisfits, splitManifest, validateManifest, withoutModules, WORD_FLOORS, type Ledger, type Manifest } from '../src/index.js';
import { LEDGER_HOST, LEDGER_KIT } from './ledger-kit-fixture.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a manifest is changed loosely in tests
type Doc = Record<string, any>;
const issuesOf = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const text = (ref: string, extra: Doc = {}) => ({ ref, type: 'text', maxLength: 80, nullable: true, ...extra });
const pk = { ref: 'id', type: 'int', role: 'pk' };

/** The kit, whose entries hold a person: a slip of paper hangs on each, a photo on each slip. */
function kit(holds: unknown = { entries: ['note'], slips: ['taken_by'], photos: 'delete' }, edit: (doc: Doc) => void = () => undefined): Doc {
  const doc = structuredClone(LEDGER_KIT) as Doc;
  doc['compatibility'] = { minAdminiumVersion: POSTING_PEOPLE_FLOOR };
  doc['requiredSchema'].tables.push(
    { ref: 'slips', columns: [pk, { ref: 'entry_id', type: 'fk', references: 'entries' }, text('taken_by'), { ref: 'signed_at', type: 'timestamptz' }, { ref: 'seen_at', type: 'timestamptz', nullable: true }] },
    { ref: 'photos', columns: [pk, { ref: 'slip_id', type: 'fk', references: 'slips' }, text('file')] },
    { ref: 'lonely', columns: [pk, text('who')] },
  );
  doc['addOn'].ledgers[0].actions.use.holdsPeople = holds;
  edit(doc);
  return doc;
}
const table = (doc: Doc, ref: string): Doc => doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref);

/** The app, with a buyer a line is sold to. */
function host(copies: unknown[] = [{ table: 'orders', column: 'buyer_email', holds: 'email', via: 'buyer_id' }, { posting: 'line' }], edit: (doc: Doc) => void = () => undefined): Doc {
  const doc = structuredClone(LEDGER_HOST) as Doc;
  doc['compatibility'] = { minAdminiumVersion: POSTING_PEOPLE_FLOOR };
  doc['requiredSchema'].tables.push({ ref: 'buyers', keyField: 'name', columns: [pk, text('name'), text('email')] });
  table(doc, 'orders')['columns'].push({ ref: 'buyer_id', type: 'fk', references: 'buyers', nullable: true });
  doc['people'] = [{ table: 'buyers', kind: 'people', email: 'email', name: 'name', copies }];
  edit(doc);
  return doc;
}

describe('which of an add-on\'s rows hold the person (`holdsPeople`)', () => {
  it('lists the tables the action adds rows to, and those that hang on them', () => {
    expect(issuesOf(kit())).toBe('');
    // A table with nothing of theirs is listed only as the way to another.
    expect(issuesOf(kit({ entries: [], slips: ['taken_by'] }))).toBe('');
  });

  it.each<[string, unknown, string]>([
    ['no table', {}, 'lists 1 to 8 tables'],
    ['a table that is not there', { gone: ['x'] }, '"gone" is not one of this add-on\'s own tables'],
    ['the receipts', { postings: ['by'] }, 'the receipt table'],
    ['a table no row leads to', { entries: ['note'], lonely: ['who'] }, 'no row of "lonely" is reached'],
    ['a table whose way there is left out', { entries: ['note'], photos: 'delete' }, 'no row of "photos" is reached'],
    ['a column that is not there', { entries: ['nope'] }, '"entries" has no column "nope"'],
    ['the key', { entries: ['id'] }, "is the row's key"],
    ['a link', { entries: ['account_id'] }, 'is a link, which stays'],
    ['a moment that may not be empty', { entries: ['note'], slips: ['signed_at'] }, 'make it nullable'],
    ['a column twice', { entries: ['note', 'note'] }, 'a column is listed once'],
    ['nothing, leading nowhere', { entries: [] }, 'lists no column'],
    ['a whole table others link to', { entries: ['note'], slips: 'delete' }, 'links to "slips", so its rows cannot go whole'],
    ['a whole table others add up', { entries: 'delete' }, 'adds up the rows of "entries"'],
    ['another word than "delete"', { entries: 'empty' }, 'holdsPeople'],
  ])('refuses %s', (_name, holds, message) => {
    expect(issuesOf(kit(holds))).toContain(message);
  });

  it('a table that says itself who holds its rows is only the way to another', () => {
    const held = (doc: Doc) => {
      const slips = table(doc, 'slips');
      slips['columns'].push(text('mail', { rules: { personal: true } }), text('mobile'), { ref: 'state', type: 'enum', enum: ['open', 'done'], default: 'open' }, { ref: 'left', type: 'int', default: 0 }, { ref: 'forgotten', type: 'bool', default: false });
      slips['holders'] = { live: { status: 'state', open: ['open'], left: 'left' }, people: [{ email: 'mail', phone: 'mobile', forgotten: 'forgotten' }] };
    };
    expect(issuesOf(kit({ entries: ['note'], slips: [], photos: 'delete' }, held))).toBe('');
    expect(issuesOf(kit(undefined, held))).toContain('"slips" says itself who holds its rows (holders)');
  });

  it('refuses a column marked personal that is left out, and a table the law keeps', () => {
    const personal = (doc: Doc) => (table(doc, 'slips')['columns'].find((column: Doc) => column['ref'] === 'taken_by')['rules'] = { personal: true });
    expect(issuesOf(kit({ entries: ['note'], slips: ['seen_at'] }, personal))).toContain('"slips.taken_by" is marked personal and is not listed');
    expect(issuesOf(kit(undefined, personal))).toBe('');
    expect(issuesOf(kit(undefined, (doc) => (table(doc, 'slips')['keep'] = { law: 'tax' })))).toContain('the law keeps the rows of "slips"');
  });

  it('asks for the release that empties them', () => {
    expect(installFloorWords(kit())).toContainEqual({ word: 'ledger.holdsPeople', path: 'addOn.ledgers.0.actions.use.holdsPeople' });
    expect(WORD_FLOORS['ledger.holdsPeople']).toBe('0.4.17');
    expect(issuesOf(kit(undefined, (doc) => (doc['compatibility'] = { minAdminiumVersion: '0.4.16' })))).toContain('"ledger.holdsPeople" is read by Adminium 0.4.17 and later');
  });
});

describe('a copy on the rows a posting made', () => {
  it('names the posting, of a table that reaches the person or links to one that does', () => {
    // The lines are no copy of anyone; they link to the orders, which are.
    expect(issuesOf(host())).toBe('');
    expect(issuesOf(host([{ table: 'orders', column: 'buyer_email', holds: 'email', via: 'buyer_id' }, { posting: 'line', table: 'order_lines' }]))).toBe('');
    expect(installFloorWords(host())).toContainEqual({ word: 'people.copies.posting', path: 'people.0.copies.1.posting' });
    expect(issuesOf(host(undefined, (doc) => (doc['compatibility'] = { minAdminiumVersion: '0.4.16' })))).toContain('"people.copies.posting" is read by Adminium 0.4.17 and later');
  });

  const email = { table: 'orders', column: 'buyer_email', holds: 'email', via: 'buyer_id' };
  it.each<[string, unknown[], string]>([
    ['a posting that is not there', [email, { posting: 'nope' }], 'no table of this app has a posting "nope"'],
    ['a table without that posting', [email, { posting: 'line', table: 'orders' }], '"orders" has no posting "line"'],
    ['a table that is not there', [email, { posting: 'line', table: 'gone' }], '"gone" is not a table of this app'],
    ['one listed twice', [email, { posting: 'line' }, { posting: 'line' }], 'listed twice'],
    ['a table that does not reach the person', [email, { posting: 'visit' }], '"visits" does not reach the person'],
    ['one whose way to the person is not declared', [{ posting: 'line' }], '"order_lines" does not reach the person'],
    ['what of the rows is theirs: that is the add-on\'s to say', [email, { posting: 'line', column: 'note' }], 'copies'],
  ])('refuses %s', (_name, copies, message) => {
    expect(issuesOf(host(copies))).toContain(message);
  });

  it('asks whose posting is meant when two tables have one of that id', () => {
    const twice = (doc: Doc) => (table(doc, 'visits')['postings'][0]['id'] = 'line');
    expect(issuesOf(host(undefined, twice))).toContain('say whose is meant');
    expect(issuesOf(host([email, { posting: 'line', table: 'order_lines' }], twice))).toBe('');
  });

  it('goes with its posting when the part that posts is left out, and is kept by a manifest in files', () => {
    const doc = host(undefined, (one) => {
      one['modules'] = [{ id: 'lines', label: { 'en-US': 'Lines' }, note: { 'en-US': 'What was sold.' }, default: 'always' }];
      table(one, 'order_lines')['module'] = 'lines';
    });
    const left = withoutModules(doc as never, ['lines']) as unknown as Doc;
    expect(left['people'][0].copies).toEqual([email]);
    const { parts } = splitManifest(host() as never) as unknown as { parts?: never };
    if (parts !== undefined) expect(composeManifest(parts)).toMatchObject({ ok: true });
  });

  it('is held against the add-on: one that does not say what its rows hold is named', () => {
    const ledgers = (doc: Doc) => doc['addOn'].ledgers as readonly Ledger[];
    const app = host() as unknown as Extract<Manifest, { kind: 'app' }>;
    expect(postedCopyMisfits(app, () => ({ name: 'Ledger kit', ledgers: ledgers(kit()) }))).toEqual([]);
    expect(postedCopyMisfits(app, () => ({ name: 'Ledger kit', ledgers: ledgers(structuredClone(LEDGER_KIT) as Doc) }))).toEqual([
      { table: 'order_lines', posting: 'line', addOn: 'ledger-kit', message: expect.stringContaining('Ledger kit does not say which of its rows hold the people "order_lines" hands to it') },
    ]);
    // Not at hand: nothing to say yet.
    expect(postedCopyMisfits(app, () => null)).toEqual([]);
  });
});
