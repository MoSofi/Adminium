// SPDX-License-Identifier: MIT
/** A place booked by what a person holds (`table.book`, `publicAccess[].book`), as the manifest reads it: written well, and each way it is written wrongly. */
import { describe, expect, it } from 'vitest';

import { bookDecidedColumns, bookSchema, installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { classStudio, studioBook, type Doc } from './class-studio-fixture.js';

const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const withBook = (book: (book: Doc) => void) => said(classStudio({ book }));
const withTable = (table: (table: Doc) => void) => said(classStudio({ table }));
const column = (table: Doc, ref: string): Doc => table['columns'].find((one: Doc) => one['ref'] === ref);

describe('a place paid online', () => {
  it('gives back everything as it is filled again, so its table names no part', () => {
    const made = classStudio({}) as Doc;
    const table = (made['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['book'] !== undefined)!;
    const [entry] = (made['payments'] as { payables: Doc[] }).payables;
    Object.assign(entry!, { table: table['ref'], refundOn: { moves: [{ to: 'cancelled', by: ['customer'] }], amount: { column: 'nope' } } });
    expect(said(made).join('\n')).toContain('a place that is filled again gives back everything');
  });
});

describe('the booking rule', () => {
  it('is read from one release on, on the table and on the person’s own entry', () => {
    const doc = classStudio();
    expect(said(doc)).toEqual([]);
    const words = installFloorWords(doc as never).map((found) => found.word);
    expect(words).toEqual(expect.arrayContaining(['table.book', 'publicAccess.book']));
    expect(WORD_FLOORS['table.book']).toBe(WORD_FLOORS['publicAccess.book']);
    expect(said({ ...doc, compatibility: { minAdminiumVersion: '0.4.5' } }).some((line) => line.includes('"table.book" is read by Adminium'))).toBe(true);
  });

  it('writes the spots that can be used in a whole-number column of the class, from a release of its own', () => {
    const doc = (more: Doc): Doc => {
      const made = classStudio({ book: (book) => (book['spot']['usable'] = 'spots_usable') }) as Doc;
      made['requiredSchema']['tables'].find((table: Doc) => table['ref'] === 'sessions')['columns'].push({ ref: 'spots_usable', type: 'int', nullable: true, ...more });
      return made;
    };
    expect(said({ ...doc({}), compatibility: { minAdminiumVersion: '0.4.11' } })).toEqual([]);
    expect(said({ ...doc({}), compatibility: { minAdminiumVersion: '0.4.10' } }).join()).toContain('"table.book.usable" is read by Adminium');
    for (const more of [{ type: 'text' }, { nullable: false }]) expect(said(doc(more)).join()).toMatch(/spot\.usable: "sessions\.spots_usable" is not a whole number that may be empty/);
    expect(withBook((book) => (book['spot']['usable'] = 'spots_usable')).join()).toMatch(/spot\.usable: "sessions" has no column "spots_usable"/);
  });

  it('names the columns only the door writes', () => {
    expect(bookDecidedColumns(bookSchema.parse(studioBook()))).toEqual(expect.arrayContaining(['booked_by_id', 'payer_id', 'client_key', 'fills', 'refilled', 'way', 'channel', 'membership_id', 'free_until', 'asked_at', 'reason']));
  });

  it.each<[string, (book: Doc) => void, RegExp]>([
    ['a class table without the column', (b) => (b['session']['starts'] = 'begins_at'), /session\.starts: "sessions" has no column "begins_at"/],
    ['a start that is no moment', (b) => (b['session']['starts'] = 'places'), /session\.starts: "sessions\.places" is not a moment/],
    ['a value the column never has', (b) => (b['session']['where'] = [{ column: 'state', in: ['open'] }]), /session\.where\.0\.in: "open" is not a value/],
    ['a class called off with no state for its bookings', (b) => delete b['state']['closed'], /state\.closed: a class can be called off/],
    ['ages with no date of birth', (b) => delete b['person']['born'], /person\.born: a class has an age range/],
    ['one column for who books and who pays', (b) => (b['payer'] = 'booked_by_id'), /payer: whose place it is, who booked it and who pays are three columns/],
    ['a link to somebody who is no person', (b) => (b['payer'] = 'spot_id'), /payer: "bookings\.spot_id" is not a link to "people"/],
    ['a late cancel that still takes a place', (b) => (b['state']['late'] = 'no_show'), /state\.late: "no_show" takes a place|state\.late: "no_show" takes no place/],
    ['a way with nothing said of it', (b) => (b['way']['values']['pack'] = 'pack'), /way\.values\.pack: the way "pack" says what it needs under "pack"/],
    ['a way with no value', (b) => delete b['way']['values']['free'], /free: the way "free" has a value/],
    ['a price with no held state', (b) => delete b['state']['held'], /single: a price paid online holds the place first/],
    ['plans of another table', (b) => (b['membership']['plan']['table'] = 'kinds'), /membership\.plan\.table: "memberships" sells the plans of "membership_plans"/],
    ['a cover that links something else', (b) => (b['membership']['covers'][0]['session'] = 'room_id'), /covers\.0\.session: "sessions\.room_id" is not a link to "kinds"/],
    ['packs with no price rule', (b) => { b['pack'] = {}; b['way']['values']['pack'] = 'pack'; }, /pack: a pack is typed on the booking and spent by its price rule/],
    ['marks counted at no moment', (b) => (b['marks']['at'] = 'counts'), /marks\.at: "marks\.counts" is not a moment/],
    ['an offer for newcomers told by nobody', (b) => (b['newcomer']['before'][0]['person'] = 'session_id'), /newcomer\.before\.0\.person: "bookings\.session_id" is not a link to "people"/],
    ['a list in no table of the app', (b) => (b['list']['table'] = 'queue'), /list\.session: "queue" is not a table of this app/],
    ['an offer that keeps no spot', (b) => delete b['list']['spot'], /list\.spot: an offer keeps the spot it is for/],
    ['quiet hours that are no time', (b) => (b['list']['quiet']['from'] = { table: 'settings', column: 'gone' }), /list\.quiet\.from: "settings" has no column "gone"/],
    ['a state the list never has', (b) => (b['list']['state']['closed'] = 'over'), /list\.state\.closed: "over" is not a value/],
    ['a list with no later free moment', (b) => delete b['freeUntil'], /list\.promoted: somebody moved up late can still say no/],
    ['a fee that is no amount', (b) => (b['session']['fee']['amount'] = 'fee_on'), /session\.fee\.amount: "sessions\.fee_on" is not an amount of money/],
  ])('refuses %s', (_name, change, message) => {
    expect(withBook(change)).toContainEqual(expect.stringMatching(message));
  });

  it.each<[string, (table: Doc) => void, RegExp]>([
    ['no limit on the class', (t) => delete t['capacity'], /session\.column: places are counted by the table's own limit/],
    ['two standing bookings of one person', (t) => (t['unique'] = [['session_id', 'person_id'], ['session_id', 'spot_taken']]), /stands: "session_id", "person_id" and "stands" are unique together/],
    ['two bookings on one spot', (t) => (t['unique'] = [['session_id', 'person_id', 'stands']]), /spot: a spot is one booking's a class/],
    ['a key too short to be kept hashed', (t) => (column(t, 'client_key')['maxLength'] = 36), /key: "bookings\.client_key" is not a unique text of 64 characters/],
    ['a give-back anybody may write', (t) => delete column(t, 'gives_back')['rules'], /returned\.column: "bookings\.gives_back" is worked out by a formula/],
    ['a column of the door’s that something else writes', (t) => (column(t, 'reason')['rules'] = { stamp: { set: 'user-name', on: 'create' } }), /"reason" is written by the booking door, so it carries no "stamp" rule/],
    ['no states', (t) => delete t['states'], /state\.column: a booking's moves are kept by the table's own "states"/],
  ])('refuses a table with %s', (_name, change, message) => {
    expect(withTable(change)).toContainEqual(expect.stringMatching(message));
  });

  it.each<[string, (entry: Doc) => void, RegExp]>([
    ['an entry that writes the table', (e) => (e['methods'] = ['GET', 'PATCH']), /no public entry writes it/],
    ['anybody’s entry', (e) => delete e['level'], /a person books for themself/],
    ['a guardian who cannot read', (e) => delete e['guardian'], /a guardian who books for a child reads the child's bookings too/],
  ])('refuses %s', (_name, change, message) => {
    expect(said(classStudio({ entry: change }))).toContainEqual(expect.stringMatching(message));
  });

  it('lets no page say why an intro offer was sold to somebody known', () => {
    const doc = classStudio();
    doc['publicAccess'].push({ table: 'orders', methods: ['POST'], select: ['id'], writable: [], claimedBy: { table: 'people', column: 'person_id' }, level: 'verified', humanCheck: true, children: { order_lines: { via: 'order_id', writable: ['product_id', 'intro_reason'], select: ['id'], max: 3 } } });
    expect(said(doc)).toContainEqual(expect.stringMatching(/publicAccess\.3\.children\.order_lines\.writable: "order_lines\.intro_reason" is why staff sold/));
  });

  it('is asked for by its door', () => {
    expect(withTable((t) => delete t['book'])).toContainEqual(expect.stringMatching(/publicAccess\.2\.book: "bookings" has no booking rule/));
  });
});
