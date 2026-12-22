// SPDX-License-Identifier: MIT
/** An app's look-up (`lookUp`): whole as written, and every slip said in its place. */
import { describe, expect, it } from 'vitest';

import { appLookUpIssues, appLookUpSchema, installFloorWords, WORD_FLOORS, type AppLookUpContext } from '../src/index.js';
import { tableIndex } from '../src/refs.js';

type Doc = Record<string, unknown>;
const code = { code: { length: 16, hiddenFromStaff: true }, secret: true };
const tables = (): Doc[] => [
  { ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'minutes', type: 'int' }] },
  { ref: 'people', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text' }, { ref: 'email', type: 'text' }, { ref: 'mail2', type: 'text' }] },
  { ref: 'places', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text' }] },
  { ref: 'rules', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'state', type: 'enum', enum: ['old', 'current'] }] },
  { ref: 'yeses', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'person_id', type: 'fk', references: 'people' }, { ref: 'rules_id', type: 'fk', references: 'rules' }, { ref: 'typed', type: 'text' }, { ref: 'at', type: 'enum', enum: ['web', 'door'] }] },
  {
    ref: 'bookings',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'person_id', type: 'fk', references: 'people' },
      { ref: 'place_id', type: 'fk', references: 'places' },
      { ref: 'title', type: 'text' },
      { ref: 'starts', type: 'timestamptz' },
      { ref: 'ends', type: 'timestamptz' },
      { ref: 'came', type: 'timestamptz' },
      { ref: 'by', type: 'enum', enum: ['desk', 'door'] },
      { ref: 'state', type: 'enum', enum: ['booked', 'in', 'off'] },
      { ref: 'pass', type: 'text', rules: code },
    ],
  },
];
const whole = (): Doc => ({
  table: 'bookings',
  code: 'pass',
  person: { column: 'person_id', name: 'name', email: 'email' },
  starts: 'starts',
  ends: 'ends',
  opens: { minutes: 60, setting: { table: 'settings', column: 'minutes' } },
  place: { column: 'place_id', name: 'name' },
  state: { column: 'state', good: ['booked'], in: 'in', at: 'came' },
  show: ['title'],
  signed: { table: 'yeses', person: 'person_id', of: 'rules_id', where: [{ column: 'state', in: ['current'] }] },
  screen: { key: 'kiosk', show: ['title'], set: { by: 'door' }, address: true, signs: { name: 'typed', set: { at: 'door' } } },
});
const said = (edit: (word: Doc, ctx: { access: Doc[]; belongs: Set<string>; tables: Doc[] }) => void = () => undefined): string => {
  const word = whole();
  const over = { access: [{ table: 'people', claim: { verify: 'email-link', email: 'email' } }] as Doc[], belongs: new Set(['bookings']), tables: tables() };
  edit(word, over);
  const read = appLookUpSchema.safeParse(word);
  if (!read.success) return read.error.issues.map((one) => `${one.path.join('.')}: ${one.message}`).join('\n');
  return appLookUpIssues(read.data, {
    index: tableIndex(over.tables as never),
    belongs: over.belongs,
    keptFromStaff: (_table, column) => (column === 'pass' ? 'a code staff never see' : null),
    publicKeys: { kiosk: { requiresStaff: { role: 'kiosk' } }, share: {} },
    publicAccess: over.access as unknown as AppLookUpContext['publicAccess'],
  })
    .map((one) => `${one.path.join('.')}: ${one.message}`)
    .join('\n');
};

describe('an app’s look-up', () => {
  it('is whole as written, and none is nothing wrong', () => {
    expect(said()).toBe('');
    expect(appLookUpIssues(undefined, {} as never)).toEqual([]);
    expect(said((w) => void (delete w['place'], delete w['signed'], delete w['screen'], delete w['show'], (w['opens'] = { minutes: 0 }), (w['person'] = { column: 'person_id' })))).toBe('');
  });

  it.each<[string, (w: Doc, o: { access: Doc[]; belongs: Set<string>; tables: Doc[] }) => void, string]>([
    ['a table not there', (w) => (w['table'] = 'nope'), 'lookUp.table: "nope" is not a table of the app'],
    ['a column not there', (w) => (w['starts'] = 'nope'), 'lookUp.starts: "bookings.nope" is not a column'],
    ['a start that is no moment', (w) => (w['starts'] = 'title'), 'lookUp.starts: "bookings.title" is not a moment'],
    ['a code anybody could guess', (_w, o) => ((o.tables[5]!['columns'] as Doc[])[9]!['rules'] = { code: { length: 6, hiddenFromStaff: true }, secret: true }), 'lookUp.code: "bookings.pass" opens a door'],
    ['people who do not sign in', (_w, o) => (o.access[0]!['table'] = 'places'), 'it is not where people sign in'],
    ['an address compared as nothing', (w) => ((w['person'] as Doc)['email'] = 'mail2'), 'lookUp.person.email: "people.mail2" is not compared as an address'],
    ['a state it has not', (w) => ((w['state'] as Doc)['good'] = ['booked', 'gone']), '"gone" is not one of "state"\'s values'],
    ['somebody in, let in again', (w) => ((w['state'] as Doc)['good'] = ['in']), 'comes in once'],
    ['the code shown', (w) => (w['show'] = ['pass']), 'lookUp.show.0: "bookings.pass" is a code staff never see: no answer shows it'],
    ['the code shown on the screen', (w) => ((w['screen'] as Doc)['show'] = ['pass']), 'lookUp.screen.show.0'],
    ['a text in a state it has not', (w) => ((w['signed'] as Doc)['where'] = [{ column: 'state', in: ['next'] }]), 'lookUp.signed.where.0: "next" is not a value "state" takes'],
    ['a key nobody signs in', (w) => ((w['screen'] as Doc)['key'] = 'share'), '"share" is not a key a staff member signs in'],
    ['rows that are nobody’s', (_w, o) => o.belongs.clear(), 'say whose rows "bookings" are (belongs)'],
    ['the state among what the screen writes', (w) => ((w['screen'] as Doc)['set'] = { state: 'in' }), 'lookUp.screen.set.state: "bookings.state" is Adminium\'s to write here'],
    ['a value the column does not take', (w) => ((w['screen'] as Doc)['set'] = { by: 'window' }), '"window" is not a value "bookings.by" takes'],
    ['an address with nowhere to look', (w) => delete (w['person'] as Doc)['email'], 'a typed address is looked for in `person.email`'],
    ['a yes with no text', (w) => delete w['signed'], 'what is agreed to is said by `signed`'],
    ['a yes with a value it does not take', (w) => (((w['screen'] as Doc)['signs'] as Doc)['set'] = { at: 'moon' }), 'lookUp.screen.signs.set.at: "moon" is not a value "yeses.at" takes'],
    ['a name kept in no text', (w) => (((w['screen'] as Doc)['signs'] as Doc)['name'] = 'at'), 'lookUp.screen.signs.name'],
    ['an entry that shows the code', (_w, o) => o.access.push({ table: 'bookings', select: ['id', 'pass'] }), 'publicAccess.1: "bookings.pass" is a pass: no entry shows it'],
    ['an entry that signs in by it', (_w, o) => o.access.push({ table: 'bookings', claim: { by: { token: { column: 'pass' } } } }), 'publicAccess.1: "bookings.pass" is a pass'],
    ['an entry it unlocks', (_w, o) => o.access.push({ table: 'places', unlockBy: { table: 'bookings', column: 'pass' } }), 'publicAccess.1.unlockBy: "bookings.pass" is a pass: it unlocks no rows'],
    ['opening more than a day before', (w) => (w['opens'] = { minutes: 1441 }), 'opens.minutes'],
  ])('refuses %s', (_name, edit, message) => {
    expect(said(edit as never)).toContain(message);
  });

  it('is a word with a floor, and not the add-on’s of the same name', () => {
    const words = (doc: Doc) => installFloorWords(doc).map((one) => one.word);
    expect(words({ kind: 'app', lookUp: whole(), publicAccess: [{ table: 'places', key: 'kiosk', ofStaff: true }] })).toEqual(expect.arrayContaining(['lookUp', 'publicAccess.ofStaff']));
    expect(words({ kind: 'add-on', addOn: {}, lookUp: whole() })).not.toContain('lookUp');
    expect(WORD_FLOORS['lookUp']).toBe(WORD_FLOORS['publicAccess.ofStaff']);
  });
});
