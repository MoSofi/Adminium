// SPDX-License-Identifier: MIT
/**
 * What an update may open without its owner being asked: nothing this file
 * does not name. Each word of a public entry, of the rows it carries and of
 * the sign-in is taken from the schema itself, then left out, newly said and
 * changed, one at a time. Whatever is not listed below as narrower or without
 * effect must be asked about, and a word that has no example here turns the
 * test red.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { publicEndpointDefinitionSchema, type PublicEndpointDefinition } from '../src/public-api/endpoint.js';
import { publicScopeDocumentSchema, scopeChildSchema } from '../src/public-api/scope.js';
import { CHANGE_WORDS, changeInWords, definitionChanges, wideningOf, type ChangeKind, type Widening } from '../src/public-api/widening.js';

type Doc = Record<string, unknown>;
type Path = readonly string[];

/* ------------------------------------------------ the words, from the schema */

interface Node {
  def: { type: string; innerType?: Node; options?: Node[]; element?: Node; valueType?: Node; shape?: Record<string, Node> };
}
const LIST = '*';
/** Every word a schema knows, each with the way to it; `*` stands for any entry of a list or a record. */
function wordsOf(schema: unknown, at: Path = []): Path[] {
  const { def } = schema as Node;
  if (def.innerType !== undefined) return wordsOf(def.innerType, at);
  if (def.options !== undefined) return def.options.flatMap((one) => wordsOf(one, at));
  if (def.element !== undefined) return wordsOf(def.element, [...at, LIST]);
  if (def.valueType !== undefined) return wordsOf(def.valueType, [...at, LIST]);
  if (def.shape === undefined) return [];
  return Object.entries(def.shape).flatMap(([key, one]) => [[...at, key], ...wordsOf(one, [...at, key])]);
}
const named = (paths: readonly Path[]): string[] => [...new Set(paths.map((path) => path.join('.')))].sort();

const resourceSchema = publicScopeDocumentSchema.shape.resources.element;
const claimSchema = publicScopeDocumentSchema.shape.claim.unwrap();

/* --------------------------------------------------------- one of every word */

const WHERE = { column: 'a', op: 'eq', value: 'x', days: 3, or_empty: true };
const STATE = { column: 'a', eq: 1, in: [1], isNull: true, gt: 1, gte: 1, lt: 1, lte: 1 };
const AGREE = {
  column: 'price',
  path: ['a'],
  length: true,
  when: { path: ['a'], in: ['x'] },
  eq: { parent: 'p', path: ['a'] },
  lte: { via: 'v', column: 'c' },
  gte: { value: 1 },
};
/** The same words with another shape each, where a word has several. */
const AGREE_TOO = { column: 'price', eq: { via: 'v', column: 'c' }, lte: { value: 2 }, gte: { parent: 'p', path: ['b'] } };
const AGREE_LAST = { column: 'price', eq: { value: 3 }, lte: { parent: 'p', path: ['b'] }, gte: { via: 'v', column: 'c' } };
const COUNTS = { by: ['kind'], every: { column: 'c', eq: { parent: 'p' } }, min: 'low', max: 'high' };
const HOURS = { hours: { table: 'h', weekday: 'd', open: 'o', opens: 'os', closes: 'cs' }, edge: 'opens' };
const amount = { table: 's', column: 'n' };
const OFFSET = { minutes: amount, hours: amount, days: amount };
const TIME = { ...HOURS, table: 's', column: 'c' };
const END = { column: 'at', time: TIME, plus: OFFSET, minus: OFFSET, or: [{ column: 'x', via: 'v', time: TIME, plus: OFFSET, minus: OFFSET }] };
const WINDOW = { after: END, before: END, where: [{ column: 'a', eq: 1, in: [1], isNull: true, gt: 1, gte: 1, lt: 1, lte: 1 }], within: 5 };
const child = (more: Doc = {}): Doc => ({
  table: 'lines',
  via: 'order_id',
  writable: ['product', 'price'],
  select: ['id'],
  defaults: { state: 'asked' },
  writableValues: { price: [1, 2] },
  requires: ['product'],
  position: 'at',
  min: 1,
  max: 5,
  agrees: [AGREE, AGREE_TOO, AGREE_LAST],
  counts: [COUNTS],
  plainText: ['product', { column: 'price', digits: 4, max: 20 }],
  uploads: ['photo'],
  sumMax: { column: 'price', max: { table: 's', column: 'most' } },
  ...more,
});
const CONDITION = { column: 'a', in: ['x'], empty: true, notAfter: 'now', notBefore: 'now', orEmpty: true, member: { table: 'm', plans: ['p'] } };
const ENTRY: Doc = {
  ref: 'orders',
  table: 'public.orders',
  actions: ['create', 'read'],
  expose: ['id', 'name', 'code'],
  filterable: ['name', 'secret'],
  searchable: ['name', 'secret'],
  orderable: ['name', 'secret'],
  shopper: { ops: { secret: ['eq'] }, via: { ref: 'other', on: 'link', ops: { x: ['eq'] } }, count: true },
  where: [WHERE],
  writable: ['name', 'status', 'terms', 'photo'],
  defaults: { state: 'asked' },
  claim: { column: 'person', via: { ref: 'other', localColumn: 'l', foreignColumn: 'f' }, ref: 'people', optional: true },
  visibleWith: { ref: 'other', localColumn: 'l', foreignColumn: 'f', holds: true },
  sensitive: true,
  limit: 20,
  defaultLimit: 10,
  defaultOrder: 'secret.asc',
  rate: { max: 60, windowMs: 60_000, usual: true },
  response: { shape: 'wrapped' },
  count: 'none',
  kind: 'availability',
  capacity: 'slot',
  capacityRule: 1,
  showLeft: { below: 5, belowShare: 10 },
  under: 'pool',
  words: { addOn: 'stock', id: 'left' },
  confirm: { email: 'email' },
  writableValues: { status: ['asked', 'called'] },
  requires: ['terms'],
  requiresWhen: { name: { status: ['asked'] } },
  files: ['paper'],
  media: ['film'],
  uploads: ['photo'],
  writableWhen: { status: ['asked', 'open'], at: WINDOW },
  level: 'verified',
  onClaim: { clear: ['name'] },
  maxOpen: { column: 'status', values: ['asked'], n: 3, upcoming: 'at' },
  rank: { orderBy: 'at', where: { column: 'status', eq: 'asked' } },
  humanCheck: true,
  pay: true,
  requirePayments: 'on',
  holds: {
    membership: { table: 'm', plans: ['p'], cover: { table: 'c', plan: 'p', column: 'c', row: 'r' } },
    rows: [{ table: 'r', by: 'p', where: [CONDITION], match: { column: 'c', row: 'r', through: [{ table: 't', from: 'f', to: 'o', where: [CONDITION] }] }, after: { from: 'f', days: 'd' } }],
    requires: [{ table: 'r', column: 'c', row: 'r', needs: 'n', done: { table: 'd', by: 'b', column: 'c', where: [CONDITION] } }],
    via: { column: 'c', table: 't', ref: 'other' },
    changes: true,
  },
  guardians: {
    table: 'g',
    guardian: 'a',
    student: 'b',
    state: { column: 's', active: 'on', ended: 'off', invited: 'asked' },
    proofs: { guardian: 'pa', student: 'pb', office: 'po', made: 'pm' },
    ended: 'e',
    expires: 'x',
    endedBy: 'y',
    minor: { born: 'born', age: 16, setting: { table: 's', column: 'c' }, once: true },
    adds: { name: 'n', person: { a: 1 }, link: { a: 1 }, most: 5, login: { age: 13, setting: { table: 's', column: 'c' } }, invites: { person: { a: 1 } } },
    comesOfAge: { asked: 'a', days: 30, endedBy: 'x' },
  },
  guardian: { writes: ['POST'], stamp: 's', only: true },
  family: true,
  ofStaff: true,
  measured: { column: 'c', at: 'a' },
  seats: { count: 'c', open: [{ column: 'a', in: ['x'], empty: true }], email: 'e', person: 'p', invited: 'i', accepted: 'a', removed: 'r', invitesPerDay: 5, movesWithinDays: 30 },
  enrol: {
    target: { column: 'c', where: [CONDITION] },
    person: [CONDITION],
    values: { a: 1 },
    at: 'a',
    free: { where: [CONDITION], values: { a: 1 } },
    credit: {
      where: [CONDITION],
      membership: { table: 'm' },
      plan: { table: 'p', credits: 'c', where: [CONDITION] },
      unlocks: { table: 'u', by: 'b', target: 't', membership: 'm', period: 'p', where: [CONDITION] },
      cover: { table: 'c', plan: 'p', column: 'c' },
      values: { a: 1 },
    },
    membership: { where: [CONDITION], membership: { table: 'm', column: 'c' }, plan: { table: 'p', where: [CONDITION] }, cover: { table: 'c', plan: 'p', column: 'c' }, everything: { column: 'c', in: ['x'] }, values: { a: 1 } },
  },
  book: { guardian: true },
  sessionCode: { table: 't', link: 'l', column: 'c', opened: 'o', minutes: 15 },
  requireSetting: [{ table: 's', column: 'open', when: 'anonymous', in: ['yes'] }],
  namesShown: true,
  perPerson: { hour: 5, day: 20 },
  anonymous: { perValue: { columns: ['name'], n: 2 }, perKeyHour: 20, perIpHour: 10, plainText: ['name', { column: 'status', digits: 4, max: 20 }] },
  limits: { perValue: { columns: ['name'], n: 2 }, plainText: ['name', { column: 'status', digits: 4, max: 20 }] },
  children: { lines: child({ children: { extras: child() } }) },
  agrees: [AGREE, AGREE_TOO, AGREE_LAST],
  dryRun: true,
  expect: 'secret',
  clientKey: 'key',
  findOrCreate: { identityRef: 'people', email: 'email', link: 'person', fill: { a: 'b' }, on: { column: 'status', to: 'called' } },
  shareLink: { column: 'token', key: 'link', addOn: 'kit' },
  sessionOnly: true,
  heldBy: 'email',
  heldFrom: 'day',
  download: true,
  forget: { columns: ['name', 'email'], stamp: 'gone', flags: ['news'], choices: { keep: [{ table: 't', by: 'b', self: true, empty: ['e'], set: { a: 'b' }, unlink: true }] }, links: [{ table: 't', column: 'c', people: ['p'] }], copies: true },
  newLink: { column: 'token', kind: 'again', when: { where: [STATE] }, stopped: 'off' },
  withhold: { columns: ['code'], unlessHolder: 'holder', when: { where: [STATE], linked: [{ via: 'v', where: [STATE] }] } },
  unlockBy: { table: 'codes', column: 'code', link: 'order_id', self: true, length: 8, where: [{ column: 'a', eq: 1, notBefore: 'now', notAfter: 'now', orEmpty: true }] },
  pictures: ['picture'],
  assets: ['asset'],
  everySurface: true,
  counted: 'visits',
};
const CLAIM: Doc = {
  strategy: 'token',
  ref: 'orders',
  match: ['code', 'mobile'],
  verify: 'email-code',
  email: 'email',
  humanCheck: true,
  expires: 'until',
  stopped: 'off',
  own: true,
  address: ['email'],
  remember: { days: 30, idleDays: 7, setting: { days: { table: 's', column: 'd' }, idleDays: { table: 's', column: 'i' } } },
};

/* --------------------------------------------- what is known to be no wider */

type Move = 'gone' | 'new' | 'more' | 'less' | 'other';
/**
 * The moves of a word that nobody is asked about, each because it asks more
 * of a visitor, gives less, or tells nothing they did not see. `more` and
 * `less`: a longer or shorter list, a higher or lower number, one key of a
 * record more or less. Everything not named here must be asked about.
 */
type Unasked = Readonly<Record<string, readonly Move[]>>;
const UNASKED: Unasked = {
  actions: ['gone', 'less'],
  expose: ['gone', 'less'],
  filterable: ['gone', 'less'],
  searchable: ['gone', 'less'],
  orderable: ['gone', 'less'],
  'shopper.ops': ['gone'],
  'shopper.via': ['gone'],
  'shopper.count': ['gone'],
  where: ['new', 'more'],
  writable: ['gone', 'less'],
  claim: ['new'],
  'claim.ref': ['new'],
  'claim.optional': ['gone'],
  visibleWith: ['new'],
  sensitive: ['new'],
  limit: ['new', 'less'],
  defaultLimit: ['gone', 'new', 'more', 'less'],
  defaultOrder: ['gone'],
  'rate.max': ['less'],
  'rate.windowMs': ['more'],
  'rate.usual': ['gone', 'other'],
  response: ['gone', 'new'],
  'response.shape': ['gone', 'new', 'other'],
  count: ['gone', 'new'],
  showLeft: ['new'],
  confirm: ['gone'],
  writableValues: ['new'],
  requires: ['new', 'more'],
  requiresWhen: ['new'],
  files: ['gone'],
  media: ['gone'],
  uploads: ['gone'],
  writableWhen: ['new'],
  level: ['new'],
  onClaim: ['new'],
  'onClaim.clear': ['new', 'more'],
  maxOpen: ['new'],
  'maxOpen.values': ['new', 'more'],
  'maxOpen.n': ['less'],
  rank: ['gone'],
  humanCheck: ['new'],
  pay: ['gone'],
  requirePayments: ['new'],
  holds: ['new'],
  family: ['new'],
  ofStaff: ['new'],
  measured: ['new'],
  sessionCode: ['new'],
  requireSetting: ['new', 'more'],
  namesShown: ['new'],
  perPerson: ['new'],
  'perPerson.hour': ['new', 'less'],
  'perPerson.day': ['new', 'less'],
  anonymous: ['new'],
  'anonymous.perValue': ['new'],
  'anonymous.perValue.columns': ['new', 'more'],
  'anonymous.perValue.n': ['less'],
  'anonymous.perKeyHour': ['new', 'less'],
  'anonymous.perIpHour': ['new', 'less'],
  'anonymous.plainText': ['new', 'more'],
  'anonymous.plainText.*.digits': ['gone', 'less'],
  'anonymous.plainText.*.max': ['new', 'less'],
  limits: ['new'],
  'limits.perValue': ['new'],
  'limits.perValue.columns': ['new', 'more'],
  'limits.perValue.n': ['less'],
  'limits.plainText': ['new', 'more'],
  'limits.plainText.*.digits': ['gone', 'less'],
  'limits.plainText.*.max': ['new', 'less'],
  agrees: ['new', 'more'],
  dryRun: ['gone'],
  expect: ['gone'],
  clientKey: ['new'],
  findOrCreate: ['gone'],
  shareLink: ['gone'],
  sessionOnly: ['new'],
  heldBy: ['new'],
  heldFrom: ['new'],
  download: ['gone'],
  forget: ['gone'],
  'forget.columns': ['gone', 'less'],
  'forget.stamp': ['gone'],
  'forget.flags': ['gone'],
  'forget.choices': ['gone'],
  'forget.links': ['gone'],
  'forget.copies': ['gone'],
  newLink: ['gone'],
  withhold: ['new'],
  'withhold.columns': ['new', 'more'],
  unlockBy: ['new'],
  pictures: ['gone'],
  assets: ['gone'],
  everySurface: ['gone'],
  counted: ['gone', 'new', 'other'],
};
/** The same of the rows a create carries, at each depth. */
const UNASKED_OF_A_CHILD: Unasked = {
  writable: ['gone', 'less'],
  select: ['gone'],
  writableValues: ['new'],
  requires: ['new', 'more'],
  min: ['new', 'more'],
  max: ['new', 'less'],
  agrees: ['new', 'more'],
  counts: ['new', 'more'],
  plainText: ['new', 'more'],
  'plainText.*.digits': ['gone', 'less'],
  'plainText.*.max': ['new', 'less'],
  uploads: ['gone'],
  sumMax: ['new'],
};
const UNASKED_OF_A_SIGN_IN: Unasked = {
  match: ['new', 'more'],
  verify: ['new'],
  email: ['new'],
  humanCheck: ['new'],
  expires: ['new'],
  stopped: ['new'],
  own: ['gone'],
  address: ['gone'],
  remember: ['gone'],
};

/* ------------------------------------------------------------------ the moves */

const read = (value: unknown, path: Path): unknown => {
  if (path.length === 0) return value;
  if (typeof value !== 'object' || value === null) return undefined;
  const [key, ...rest] = path as [string, ...string[]];
  if (key !== LIST) return Object.hasOwn(value, key) ? read((value as Doc)[key], rest) : undefined;
  return Object.values(value).map((one) => read(one, rest)).find((one) => one !== undefined);
};
/** `value` with the word at `path` as `to` makes it: in the first entry that has it. Undefined takes it out. */
function put(value: unknown, path: Path, to: (was: unknown) => unknown): unknown {
  if (path.length === 0) return to(value);
  const copy = (Array.isArray(value) ? [...value] : { ...(value as Doc) }) as Doc;
  const [key, ...rest] = path as [string, ...string[]];
  const at = key === LIST ? Object.keys(copy).find((one) => read(copy[one], rest) !== undefined)! : key;
  const next = put(copy[at], rest, to);
  if (next === undefined) delete copy[at];
  else copy[at] = next;
  return copy;
}

/** A word as it may change, by what kind of value it holds. */
function moves(value: unknown): [Move, unknown][] {
  if (Array.isArray(value)) return [['more', [...value, typeof value[0] === 'object' ? { ...(value[0] as Doc), column: 'another' } : typeof value[0] === 'number' ? 99 : 'another']], ...(value.length > 1 ? ([['less', value.slice(1)]] as [Move, unknown][]) : [])];
  if (typeof value === 'number') return [['more', value + 1], ['less', value - 1]];
  if (typeof value === 'object' && value !== null) return [];
  return [['other', value === true ? false : `${String(value)}_2`]];
}

const document = (entry: Doc, claim?: Doc): Doc => ({ version: 1, side: 'customer', resources: [entry, { ref: 'z', table: 'z', actions: ['read'], expose: ['id'] }], ...(claim === undefined ? {} : { claim }) });
const gained = (before: Doc, after: Doc): Widening[] => wideningOf(before, after as never);

/** Every move of every word of `whole`, and whether it is asked about. */
function told(whole: Doc, words: readonly Path[], inDocument: (one: Doc) => Doc): { move: string; asked: boolean }[] {
  return words.flatMap((path) => {
    const value = read(whole, path);
    if (value === undefined) return [];
    const without = put(whole, path, () => undefined) as Doc;
    const all: [Move, Doc, Doc][] = [
      ['gone', whole, without],
      ['new', without, whole],
      ...moves(value).map(([move, to]): [Move, Doc, Doc] => [move, whole, put(whole, path, () => to) as Doc]),
    ];
    return all.map(([move, before, after]) => ({ move: `${path.join('.')} ${move}`, asked: gained(inDocument(before), inDocument(after)).length > 0 }));
  });
}

const PARTS: [string, unknown, Doc, (one: Doc) => Doc, Unasked][] = [
  ['an entry', resourceSchema, ENTRY, (one) => document(one), UNASKED],
  ['the rows a create carries', scopeChildSchema, child({ children: { extras: child() } }), (one) => document({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], children: { lines: one } }), UNASKED_OF_A_CHILD],
  ['the sign-in', claimSchema, CLAIM, (one) => document({ ref: 'orders', table: 'orders', actions: ['read'], expose: ['id'] }, one), UNASKED_OF_A_SIGN_IN],
];

describe('an update asks its owner about every word it cannot call narrower', () => {
  it.each(PARTS)('%s: every word of the schema has an example here', (_, schema, whole) => {
    expect(named(wordsOf(schema)).filter((word) => read(whole, word.split('.')) === undefined)).toEqual([]);
  });

  it.each(PARTS)('%s: left out, newly said, or changed, one word at a time', (_, schema, whole, inDocument, unasked) => {
    const listed = (path: string): readonly Move[] => {
      const below = path.replace(/^(children\.\*\.)+/, '');
      return (below === path ? unasked : UNASKED_OF_A_CHILD)[below] ?? [];
    };
    const moved = told(whole, wordsOf(schema), inDocument);
    expect(moved.length).toBeGreaterThan(20);
    // Not one more than the list says, and not one less: a word asked about for nothing is an owner who stops reading.
    expect(moved.filter((one) => !one.asked).map((one) => one.move)).toEqual(moved.filter(({ move }) => listed(move.split(' ')[0]!).includes(move.split(' ')[1] as Move)).map((one) => one.move));
  });

  it('a word nobody knows yet is asked about, wherever it stands', () => {
    const orders = (more: Doc = {}) => ({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], writable: ['a'], children: { lines: child() }, anonymous: { perKeyHour: 5 }, forget: { columns: ['a'] }, ...more });
    const unknown = (before: Doc, after: Doc) => gained(before, after).flatMap((one) => (one.changes ?? []).map((change) => [change.kind, change.word, change.in]));
    const sign = { strategy: 'email-link', ref: 'orders', match: ['email'] };
    expect(unknown(document(orders()), document(orders({ tomorrow: true })))).toEqual([['other', 'tomorrow', undefined]]);
    expect(unknown(document(orders({ tomorrow: true })), document(orders()))).toEqual([['other', 'tomorrow', undefined]]);
    expect(unknown(document(orders()), document(orders({ children: { lines: child({ tomorrow: 1 }) } })))).toEqual([['other', 'children.tomorrow', 'lines']]);
    expect(unknown(document(orders()), document(orders({ anonymous: { perKeyHour: 5, tomorrow: 1 } })))).toEqual([['other', 'anonymous.tomorrow', undefined]]);
    expect(unknown(document(orders()), document(orders({ forget: { columns: ['a'], tomorrow: 1 } })))).toEqual([['other', 'forget.tomorrow', undefined]]);
    expect(unknown(document(orders(), sign), document(orders(), { ...sign, tomorrow: 1 }))).toEqual([['other', 'claim.tomorrow', undefined]]);
    expect(unknown(document(orders()), { ...document(orders()), tomorrow: 1 })).toEqual([['other', 'tomorrow', undefined]]);
    expect(unknown(document(orders()), { ...document(orders()), side: 'staff' })).toEqual([['other', 'side', undefined]]);
    // Named like something every object has.
    expect(unknown(document(orders()), document(orders({ constructor: 1 })))).toEqual([['other', 'constructor', undefined]]);
  });

  it('a word the definition said all along, and only a later engine derives, is not news', () => {
    const [kept, next] = [document({ ref: 'orders', table: 'orders', actions: ['read'], expose: ['id'] }), document({ ref: 'orders', table: 'orders', actions: ['read'], expose: ['id'], pay: true })];
    expect(wideningOf(kept, next as never, next)).toEqual([]);
    expect(wideningOf(kept, next as never, kept)).toHaveLength(1);
    expect(wideningOf(kept, next as never)).toHaveLength(1);
    // What is shown, filled, taken and let through is held to what the key serves, whatever its definition says.
    const more = document({ ref: 'orders', table: 'orders', actions: ['read', 'create'], expose: ['id', 'name'], writable: ['name'] });
    expect(wideningOf(kept, more as never, more)).toEqual([{ ref: 'orders', methods: ['create'], columns: ['name'], rows: false, writes: ['name'] }]);
  });

  /**
   * The words of a definition that no scope document carries, and where each
   * is held to what was allowed. A definition's other words all reach the
   * document (`definitionToResource`), and are compared there.
   */
  const NOT_IN_A_DOCUMENT = {
    path: 'the entry’s own address, which a save cannot change',
    auth: 'compared by itself',
    allow_cascade: 'compared by itself',
    identity: 'the document’s sign-in',
    app_column: 'a condition and a set value of the entry',
    pagination: 'limit, defaultLimit and defaultOrder',
  };
  it('a word of the definition the document does not carry is compared by itself', () => {
    const camel = (word: string) => word.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
    const other: Record<string, string> = { source: 'table', methods: 'actions', select: 'expose', filters: 'where', rate_limit: 'rate' };
    const known = new Set(Object.keys(resourceSchema.shape));
    const left = Object.keys(publicEndpointDefinitionSchema.shape).filter((word) => !known.has(other[word] ?? camel(word)));
    expect(left.sort()).toEqual(Object.keys(NOT_IN_A_DOCUMENT).sort());

    const definition = (more: Doc = {}) => ({ methods: ['DELETE'], auth: { role: 'authenticated' }, ...more }) as unknown as PublicEndpointDefinition;
    const kinds = (before: Doc, after: Doc) => definitionChanges(definition(before), definition(after)).map((one) => one.kind);
    expect(kinds({}, {})).toEqual([]);
    expect(kinds({}, { auth: { role: 'anon' } })).toEqual(['signin']);
    expect(kinds({ auth: { role: 'anon' } }, {})).toEqual([]);
    expect(kinds({}, { allow_cascade: true })).toEqual(['cascade']);
    expect(kinds({ allow_cascade: true }, {})).toEqual([]);
    expect(kinds({ withhold: { columns: ['code'] } }, { withhold: { columns: ['code'], key: 'link' } })).toEqual(['see']);
  });
});

/*
 * The four words that say what a column of a new row holds lean on each other, so they are judged together: every two
 * versions of one column, against what a row could hold under each. Changed one at a time, a value moved from one word to
 * another looks like a choice taken away.
 */
describe('what a column of a new row may hold', () => {
  const OTHER = 'anything else';
  interface Column { fill: boolean; must: boolean; only?: string[]; set?: string | null }
  const COLUMNS: Column[] = [undefined, 'asked', 'paid', null].flatMap((set) => [
    { fill: false, must: false, set },
    ...[undefined, ['asked'], ['asked', 'paid']].flatMap((only) => [false, true].map((must) => ({ fill: true, must, only, set }))),
  ]) as Column[];
  /** What the row holds, sent or set, as the write path puts it together. */
  const holds = ({ fill, must, only, set }: Column): string[] =>
    set !== undefined ? [set ?? 'empty'] : fill ? [...(only ?? ['asked', 'paid', OTHER]), ...(must ? [] : ['empty'])] : ['empty'];
  const words = ({ fill, must, only, set }: Column): Doc => ({
    writable: ['name', ...(fill ? ['status'] : [])],
    ...(must ? { requires: ['status'] } : {}),
    ...(only === undefined ? {} : { writableValues: { status: only } }),
    ...(set === undefined ? {} : { defaults: { status: set } }),
  });
  const PLACES: [string, (one: Doc) => Doc][] = [
    ['an entry', (one) => ({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], ...one })],
    ['a row it carries', (one) => ({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], children: { lines: { table: 'lines', via: 'o', max: 5, ...one } } })],
  ];
  it.each(PLACES)('%s: whatever a new version makes possible is asked, and next to nothing else', (_, inPlace) => {
    const wrong: unknown[] = [];
    let asked = 0;
    for (const before of COLUMNS) {
      for (const after of COLUMNS) {
        const said = gained(document(inPlace(words(before))), document(inPlace(words(after)))).length > 0;
        const more = holds(after).some((value) => !holds(before).includes(value));
        // Told of though the row can hold nothing new: a field newly offered, a value the server newly sets or sets no more.
        const moved = (after.fill && !before.fill) || (after.set === null && before.set === undefined) || (before.set !== undefined && after.set === undefined);
        if (more ? !said : said && !moved) wrong.push({ before, after, said });
        asked += said ? 1 : 0;
      }
    }
    expect(wrong).toEqual([]);
    expect(asked).toBeGreaterThan(100);
  });

  const of = (before: Doc, after: Doc) =>
    gained(document({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], ...before }), document({ ref: 'orders', table: 'orders', actions: ['create'], expose: ['id'], ...after })).flatMap((one) => (one.changes ?? []).map(changeInWords));
  it.each([
    ['the server sets what a visitor could not send', { writable: ['note', 'status'], writableValues: { status: ['asked'] } }, { writable: ['note'], defaults: { status: 'paid' } }, ['get another starting value for status: paid']],
    ['it sets the one value they could', { writable: ['note', 'status'], writableValues: { status: ['asked'] } }, { writable: ['note'], defaults: { status: 'asked' } }, []],
    ['it sets a time of its own', { writable: ['note', 'at'] , writableValues: { at: ['soon'] } }, { writable: ['note'], defaults: { at: { $generate: 'now' } } }, ['get another starting value for at: now']],
    ['the terms had to be agreed to, and are not asked for any more', { writable: ['note', 'terms'], requires: ['terms'] }, { writable: ['note'] }, ['leave terms empty']],
    ['a name was asked for with a yes, and the yes is written without it', { writable: ['name', 'status'], writableValues: { status: ['yes'] }, requiresWhen: { name: { status: ['yes'] } } }, { writable: ['name'], defaults: { status: 'yes' } }, ['send entries that a check refused before']],
    ['neither the name nor the yes is there any more', { writable: ['note', 'name', 'status'], writableValues: { status: ['yes'] }, requiresWhen: { name: { status: ['yes'] } } }, { writable: ['note'] }, []],
    ['the name asked for with a yes is written always', { writable: ['name', 'status'], writableValues: { status: ['yes'] }, requiresWhen: { name: { status: ['yes'] } } }, { writable: ['status'], writableValues: { status: ['yes'] }, defaults: { name: 'x' } }, ['get another starting value for name: x', 'send entries that a check refused before']],
    ['somebody signed in leaves out what the server set', { defaults: { check: 'yes' }, onClaim: { clear: ['a'] } }, { defaults: { check: 'yes' }, onClaim: { clear: ['a', 'check'] } }, ['get no starting value for check any more']],
    ['and what had to be filled', { writable: ['name'], requires: ['name'] }, { writable: ['name'], requires: ['name'], onClaim: { clear: ['name'] } }, ['leave name empty']],
    ['a line is numbered in a column of its own', { children: { lines: { table: 'lines', via: 'o', writable: ['qty', 'place'], max: 5 } } }, { children: { lines: { table: 'lines', via: 'o', writable: ['qty'], max: 5, position: 'place' } } }, []],
    ['a line is numbered in its price', { children: { lines: { table: 'lines', via: 'o', writable: ['qty'], max: 5 } } }, { children: { lines: { table: 'lines', via: 'o', writable: ['qty'], max: 5, position: 'price' } } }, ['get another starting value for price: 1, 2, 3 … (in lines)']],
  ] as [string, Doc, Doc, string[]][])('%s', (_, before, after, words) => expect(of(before, after)).toEqual(words));
});

describe('what an update opens, in words', () => {
  const base = { ref: 'orders', table: 'orders', actions: ['create', 'read'], expose: ['id', 'name', 'code'], writable: ['name', 'status'] };
  const lines = (more: Doc = {}) => ({ children: { lines: { table: 'lines', via: 'o', writable: ['price'], max: 5, ...more } } });
  const sign = { strategy: 'token', ref: 'orders', match: ['code'] };
  const CASES: [ChangeKind, Doc, Doc, string][] = [
    ['see', { withhold: { columns: ['code'], unlessHolder: 'holder' } }, {}, 'see code'],
    ['fill', lines(), lines({ writable: ['price', 'qty'] }), 'fill in qty (in lines)'],
    ['reach', { where: [{ column: 'open', op: 'eq', value: true }] }, {}, 'reach more entries'],
    ['find', {}, { filterable: ['name', 'secret'] }, 'search, filter or sort by secret'],
    ['set', { writableValues: { status: ['asked'] } }, { writableValues: { status: ['asked', 'paid', 'free'] } }, 'set status to paid, free'],
    ['any', { writableValues: { status: ['asked'] } }, {}, 'set status to any value'],
    ['when', { writableWhen: { status: ['asked'] } }, { writableWhen: { status: ['asked', 'paid'] } }, 'change entries in more cases'],
    ['empty', { requires: ['name'] }, {}, 'leave name empty'],
    ['given', { defaults: { state: 'asked' } }, { defaults: { state: 'paid' } }, 'get another starting value for state: paid'],
    ['unset', { defaults: { state: 'asked' } }, {}, 'get no starting value for state any more'],
    ['limits', { anonymous: { perKeyHour: 5 } }, { anonymous: { perKeyHour: 50 } }, 'do this more often, or with more at once'],
    ['signin', { level: 'verified' }, { level: 'lookup' }, 'do this with another or a weaker sign-in, or without one'],
    ['robots', { humanCheck: true }, {}, 'do this without the check against robots'],
    ['checks', lines({ agrees: [AGREE] }), lines(), 'send entries that a check refused before (in lines)'],
    ['along', {}, lines(), 'send lines along with an entry'],
    ['open', {}, { files: ['paper'] }, 'open the files in paper'],
    ['upload', {}, { uploads: ['photo'] }, 'upload files into photo'],
    ['left', { kind: 'availability', showLeft: { below: 5 } }, { kind: 'availability' }, 'see more about what is still free'],
    ['count', {}, { rank: { orderBy: 'at' } }, 'see how many entries there are'],
    ['mail', {}, { confirm: { email: 'email' } }, 'have another email sent'],
    ['pay', {}, { pay: true }, 'be sent to pay for an entry'],
    ['link', {}, { shareLink: { column: 'token', key: 'link' } }, 'open or change entries through a link of their own'],
    ['text', { limits: { plainText: ['name'] } }, {}, 'write links, long numbers or longer text in name'],
    ['book', {}, { book: {} }, 'book or sign up by themselves'],
    ['others', {}, { guardian: true }, 'see or do things for another person'],
    ['person', {}, { findOrCreate: { identityRef: 'p', email: 'e', link: 'l' } }, 'be matched to a person by their email address'],
    ['names', { namesShown: true }, {}, 'name entries they cannot see'],
    ['download', {}, { download: true }, 'download what is kept about them'],
    ['forget', { forget: { columns: ['name'] } }, { forget: { columns: ['name', 'note'] } }, 'delete more of what is kept about them'],
    ['try', {}, { dryRun: true }, 'try an entry out without sending it'],
    ['twice', { clientKey: 'key' }, {}, 'send the same entry twice'],
    ['closed', { requireSetting: [{ table: 's', column: 'open' }] }, {}, 'do this at times when it was closed'],
    ['who', { holds: { changes: true } }, {}, 'do this though it was not open to them before'],
    ['other', {}, { tomorrow: 1 }, 'do something new that has no words yet (tomorrow)'],
  ];
  it.each(CASES)('%s', (kind, before, after, words) => {
    const [one, ...rest] = gained(document({ ...base, ...before }), document({ ...base, ...after }));
    expect(rest).toEqual([]);
    expect(one!.changes!.map((change) => change.kind)).toEqual([kind]);
    expect(changeInWords(one!.changes![0]!)).toBe(words);
  });
  it.each([
    ['ended', { ...sign, expires: 'until' }, sign, 'use a link after it has ended'],
    ['stay', sign, { ...sign, remember: { days: 30, idleDays: 7 } }, 'stay signed in for longer'],
    ['enter', undefined, sign, 'sign in with code'],
  ] as [ChangeKind, Doc | undefined, Doc, string][])('%s', (kind, before, after, words) => {
    const changes = gained(document(base, before), document(base, after)).flatMap((one) => one.changes ?? []);
    expect(changes.map((change) => [change.kind, changeInWords(change)])).toEqual([[kind, words]]);
  });
  it('has a case for every kind, and the same words the owner reads', () => {
    expect([...CASES.map(([kind]) => kind), 'ended', 'stay', 'enter', 'cascade'].sort()).toEqual(Object.keys(CHANGE_WORDS).sort());
    const owner = (JSON.parse(readFileSync(join(import.meta.dirname, '../../../packages/i18n/locales/en-US/studio.json'), 'utf8')) as { publicWider: Record<string, string> }).publicWider;
    expect(Object.fromEntries(Object.keys(CHANGE_WORDS).map((kind) => [kind, owner[`does${kind[0]!.toUpperCase()}${kind.slice(1)}`]]))).toEqual(CHANGE_WORDS);
  });
});
