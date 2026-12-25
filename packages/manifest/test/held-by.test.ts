// SPDX-License-Identifier: MIT
/**
 * `heldBy`: an add-on's read of the rows held in the address a signed-in
 * customer proved. Anything that could show one person another's is refused
 * where it is written; an app's rows name their person by a link instead.
 */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const entry = (over: Doc = {}): Doc => ({ table: 'packs', methods: ['GET'], level: 'verified', select: ['id', 'name'], heldBy: { address: 'holder_email' }, ...over });
const addOn = (e: Doc, floor = '0.3.71'): Doc => ({
  kind: 'add-on',
  manifestVersion: 1,
  key: 'kit',
  name: 'Kit',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'kit.description', fallback: 'A kit.' },
  categories: ['data'],
  compatibility: { minAdminiumVersion: floor },
  addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'packs',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'name', type: 'text', maxLength: 40 },
          { ref: 'holder_email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true, normalize: 'email' } },
          { ref: 'plain', type: 'text', maxLength: 254, nullable: true },
        ],
      },
    ],
  },
  publicAccess: [e],
});
const issues = (m: Doc): string[] => {
  const result = validateManifest(m);
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};

describe('a read of what a person holds', () => {
  it('is an add-on\'s verified read, by a column that keeps an address in one spelling', () => {
    expect(issues(addOn(entry()))).toEqual([]);
  });

  it.each([
    ['writes', { methods: ['GET', 'PATCH'], writable: ['name'] }, /each in an entry of its own/],
    ['at a level that proved nothing', { level: 'lookup' }, /level "verified"/],
    ['with no list of what it shows', { select: undefined }, /lists what it shows/],
    ['by a column with no one spelling', { heldBy: { address: 'plain' } }, /one spelling/],
    ['by a column that is not there', { heldBy: { address: 'nope' } }, /has no column/],
    ['with a from that is no date', { heldBy: { address: 'holder_email', from: 'name' } }, /not a date column/],
    ['on a key of the add-on\'s own', { key: 'kit-link' }, /no signed-in customer/],
  ])('is refused when it %s', (_name, over, message) => {
    expect(issues(addOn(entry(over))).join('\n')).toMatch(message);
  });

  it('asks for the release that reads it', () => {
    expect(issues(addOn(entry(), '0.3.70')).join('\n')).toMatch(/publicAccess\.heldBy|heldBy.*0\.3\.71/);
  });

  it('is an add-on\'s word: an app names its person by a link', () => {
    const app = { ...addOn(entry()), kind: 'app', key: 'shop', categories: ['operations'], compatibility: { minAdminiumVersion: '0.3.71', engines: ['sqlite'] }, addOn: undefined, frontends: [{ side: 'staff', kind: 'none' }], pages: [] };
    expect(issues(app).join('\n')).toMatch(/heldBy is said by an add-on's entry/);
  });
});

/** The kit with a second table a member's row carries (`lots`), and one people ask through (`asks`). */
const asks = (over: Doc = {}): Doc => ({
  table: 'asks', methods: ['POST'], level: 'verified', heldBy: { address: 'email' },
  writable: ['kind', 'note', 'client_key'], writableValues: { kind: ['join', 'leave'] }, select: ['id', 'kind'], appColumn: 'app', ...over,
});
const club = (entries: Doc[], floor = '0.4.17'): Doc => {
  const kit = addOn({}, floor);
  const schema = kit['requiredSchema'] as { tables: Doc[] };
  schema.tables.push(
    { ref: 'lots', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'pack_id', type: 'fk', references: 'packs' }, { ref: 'points', type: 'int', default: 0 }] },
    { ref: 'parts', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'lot_id', type: 'fk', references: 'lots' }] },
    {
      ref: 'asks',
      columns: [
        { ref: 'id', type: 'int', role: 'pk' },
        { ref: 'app', type: 'text', maxLength: 60 },
        { ref: 'email', type: 'text', maxLength: 254, rules: { personal: true, normalize: 'email' } },
        { ref: 'other_email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true, normalize: 'email' } },
        { ref: 'kind', type: 'enum', enum: ['join', 'leave'], default: 'join' },
        { ref: 'note', type: 'text', maxLength: 200, nullable: true },
        { ref: 'client_key', type: 'text', maxLength: 64, nullable: true, unique: true },
      ],
    },
  );
  return { ...kit, publicAccess: entries };
};
const refused = (entries: Doc[], message: RegExp) => expect(issues(club(entries)).join('\n')).toMatch(message);

describe('a create for the address a session proved', () => {
  it('is an add-on\'s plain create, with a retry key and a limit of its own', () => {
    expect(issues(club([asks()]))).toEqual([]);
    expect(issues(club([asks({ clientKey: 'client_key', perPerson: { day: 20 } })]))).toEqual([]);
    // Read back by the person who added it, and by nobody else.
    expect(issues(club([asks(), { table: 'asks', methods: ['GET'], level: 'verified', heldBy: { address: 'email' }, select: ['id', 'kind'] }]))).toEqual([]);
  });

  it.each<[string, Doc, RegExp]>([
    ['reads as well', { methods: ['GET', 'POST'] }, /read or added through this entry, each in an entry of its own/],
    ['changes', { methods: ['PATCH'] }, /read or added through this entry, each in an entry of its own/],
    ['adds and changes', { methods: ['POST', 'PATCH'] }, /read or added through this entry, each in an entry of its own/],
    ['is open to a session that only found somebody', { level: 'lookup' }, /added for the address a session proved: level "verified"/],
    ['says no level', { level: undefined }, /added for the address a session proved: level "verified"/],
    ['lets a browser write the address', { writable: ['kind', 'email'] }, /"email" is written by Adminium from the sign-in: take it out/],
    ['lists the values of the address', { writableValues: { email: ['a@b.example'] } }, /"email" is written by Adminium from the sign-in: take it out/],
    ['answers the address', { select: ['id', 'email'] }, /"email" is written by Adminium from the sign-in: take it out/],
    ['fills the address by default', { defaults: { email: 'a@b.example' } }, /"email" is written by Adminium from the sign-in: take it out/],
    ['waits for a day', { heldBy: { address: 'email', from: 'kind' } }, /"from" is for reading/],
    ['names nothing to write', { writable: undefined }, /names what it may write/],
    ['answers with no list', { select: undefined }, /lists what it answers/],
    ['has a claim too', { claimedBy: { table: 'packs', column: 'id' } }, /never both/],
    ['hangs on a parent', { visibleWith: { table: 'packs', via: 'id' } }, /never both/],
    ['is opened by a code', { unlockBy: { header: true, column: 'client_key', self: true, length: 12 } }, /never both/],
    ['hands out a link', { shareLink: 'client_key' }, /shareLink does not go with heldBy/],
    ['asks for the human check', { humanCheck: true }, /humanCheck does not go with heldBy/],
    ['finds a person by an address typed', { identity: { table: 'packs', email: 'email', link: 'id' } }, /identity does not go with heldBy/],
    ['makes rows below it', { children: { lots: { via: 'pack_id', writable: ['points'], max: 2 } } }, /children does not go with heldBy/],
    ['takes strangers', { anonymous: { perIpHour: 5 } }, /anonymous does not go with heldBy/],
    ['takes files', { uploads: ['note'] }, /uploads does not go with heldBy/],
    ['is paid', { pay: true }, /pay does not go with heldBy/],
    ['lets a guardian write', { guardian: { writes: ['POST'], stamp: 'other_email' } }, /guardian does not go with heldBy/],
    ['rides a key of the add-on\'s own', { key: 'kit-link' }, /no signed-in customer/],
  ])('is refused when it %s', (_name, over, message) => refused([asks(over)], message));

  it('asks for a key of the request where the row counts for something', () => {
    const counting = (over: Doc) => {
      const kit = club([asks(over)]);
      const table = (kit['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'asks')!;
      table['postings'] = [{ id: 'join', into: { addOn: 'kit', ledger: 'points', action: 'join' }, post: { on: { create: true } }, map: { email: 'email' } }];
      return issues(kit).filter((one) => one.includes('would count twice'));
    };
    expect(counting({})).toHaveLength(1);
    expect(counting({ clientKey: 'client_key' })).toHaveLength(1);
    expect(counting({ clientKey: 'client_key', requires: ['client_key'] })).toEqual([]);
  });

  it('is refused beside an entry on another browser key that shows its rows, and not beside a row\'s own link', () => {
    refused([asks(), { table: 'asks', key: 'board', methods: ['GET'], select: ['id', 'note'] }], /anyone may read what a person adds here/);
    expect(issues(club([asks(), { table: 'asks', key: 'link', methods: ['GET'], select: ['id', 'note'], claim: { by: 'token', column: 'client_key' } }])).join('\n')).not.toMatch(/anyone may read/);
  });

  it('is refused beside an entry that shows its rows to others, or writes the address itself', () => {
    refused([asks(), { table: 'asks', methods: ['GET'], select: ['id', 'note'] }], /anyone may read what a person adds here/);
    refused([asks(), { table: 'asks', methods: ['GET'], level: 'verified', heldBy: { address: 'other_email' }, select: ['id'] }], /anyone may read what a person adds here/);
    refused([asks(), { table: 'asks', methods: ['POST'], select: ['id'], writable: ['kind', 'email'], anonymous: { perIpHour: 5 } }], /holds the address a session proved .*, so no other entry writes it/);
    refused([asks(), { table: 'packs', methods: ['POST'], select: ['id'], writable: ['name'], anonymous: { perIpHour: 5 }, children: { asks: { via: 'id', writable: ['email'], max: 1 } } }], /holds the address a session proved .*, so no other entry writes it/);
  });

  it('asks for the release that takes it', () => {
    expect(issues(club([asks()], '0.4.16')).join('\n')).toMatch(/heldBy.*0\.4\.17/);
    expect(issues(club([entry()], '0.4.16'))).toEqual([]);
  });
});

describe('rows seen with a row a person holds', () => {
  const lots = (over: Doc = {}): Doc => ({ table: 'lots', methods: ['GET'], level: 'verified', visibleWith: { table: 'packs', via: 'pack_id' }, select: ['id', 'points'], ...over });

  it('are read one step below it, by the person who proved the address', () => {
    expect(issues(club([entry(), lots()]))).toEqual([]);
    expect(issues(club([entry({ name: 'mine' }), lots({ visibleWith: { table: 'packs', via: 'pack_id', entry: 'mine' } })]))).toEqual([]);
  });

  it.each<[string, Doc, RegExp]>([
    ['written', { methods: ['GET', 'PATCH'], writable: ['points'] }, /read, never written: GET only/],
    ['added', { methods: ['POST'], writable: ['pack_id'] }, /read, never written: GET only/],
    ['read at a lower level', { level: 'lookup' }, /are read at level "verified"/],
    ['read at no level', { level: undefined }, /are read at level "verified"/],
    ['shown with no list', { select: undefined }, /lists what it shows/],
    ['asked what they hold', { visibleWith: { table: 'packs', via: 'pack_id', holds: true } }, /open to more than holders|asks more than holding/],
  ])('are refused when %s', (_name, over, message) => refused([entry(), lots(over)], message));

  it('are one step from it', () => {
    refused([entry(), lots(), { table: 'parts', methods: ['GET'], level: 'verified', visibleWith: { table: 'lots', via: 'lot_id' }, select: ['id'] }], /one step from it/);
  });

  it('ask for the release that shows them', () => {
    expect(issues(club([entry(), lots()], '0.4.16')).join('\n')).toMatch(/visibleWith.*0\.4\.17/);
  });
});
