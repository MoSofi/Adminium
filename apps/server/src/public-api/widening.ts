// SPDX-License-Identifier: MIT
/**
 * WHAT A NEW VERSION OF A PUBLIC ENTRY LETS A VISITOR SEE OR DO MORE THAN THE
 * ONE BEFORE IT. An update asks the owner for each of these, a save by a
 * package is refused for them, and the owner's sentence is made from them.
 *
 * ── THE WHOLE ENTRY IS COMPARED ────────────────────────────────────────────
 * Every word that is not the same before and after is a change, and a change
 * counts as WIDER unless this file knows better: each word has a rule that
 * says when it is narrower, or without effect. A word without a rule (one a
 * later version adds, a key inside a word nobody thought of) is asked about
 * as `other`. So forgetting a word here asks once too often, and never lets
 * something through unseen.
 *
 * Pure: two documents in, a list out.
 */
import type { PersonCaps, PublicScopeDocument, PublicScopeResource, ScopeChild } from './scope.js';
import { plainColumns, plainTextLoosened, type PlainTextColumn } from './anonymous-caps.js';
import { capsOn, personLoosened } from './person-caps.js';
import type { PublicEndpointDefinition } from './endpoint.js';

/**
 * What a change lets a visitor do, each with its English words. The dashboard
 * says the same in the owner's language (`studio:publicWider.does…`).
 */
export const CHANGE_WORDS = {
  see: 'see {columns}',
  fill: 'fill in {columns}',
  reach: 'reach more entries',
  find: 'search, filter or sort by {columns}',
  set: 'set {columns} to {values}',
  any: 'set {columns} to any value',
  when: 'change entries in more cases',
  empty: 'leave {columns} empty',
  given: 'get another starting value for {columns}: {values}',
  unset: 'get no starting value for {columns} any more',
  limits: 'do this more often, or with more at once',
  signin: 'do this with another or a weaker sign-in, or without one',
  robots: 'do this without the check against robots',
  checks: 'send entries that a check refused before',
  along: 'send {columns} along with an entry',
  open: 'open the files in {columns}',
  upload: 'upload files into {columns}',
  left: 'see more about what is still free',
  count: 'see how many entries there are',
  mail: 'have another email sent',
  pay: 'be sent to pay for an entry',
  link: 'open or change entries through a link of their own',
  ended: 'use a link after it has ended',
  text: 'write links, long numbers or longer text in {columns}',
  book: 'book or sign up by themselves',
  others: 'see or do things for another person',
  person: 'be matched to a person by their email address',
  names: 'name entries they cannot see',
  download: 'download what is kept about them',
  forget: 'delete more of what is kept about them',
  cascade: 'delete entries together with what hangs on them',
  try: 'try an entry out without sending it',
  twice: 'send the same entry twice',
  closed: 'do this at times when it was closed',
  who: 'do this though it was not open to them before',
  stay: 'stay signed in for longer',
  enter: 'sign in with {columns}',
  other: 'do something new that has no words yet ({columns})',
} as const;
export type ChangeKind = keyof typeof CHANGE_WORDS;

export interface WideningChange {
  kind: ChangeKind;
  /** The word of the entry that changed, with the word it stands in: `children.max`. */
  word: string;
  columns?: string[];
  /** The values a column may newly take. */
  values?: string[];
  /** Where it changed, when not on the entry itself: the child rows' name, `lines` or `lines.extras`. */
  in?: string;
}

/** What a key would gain from a save, per ref. */
export interface Widening {
  ref: string;
  methods: string[];
  /** Columns it would newly show. */
  columns: string[];
  /**
   * True when the save removes or changes a mandatory filter — or loosens
   * what a caller may write: a value it may set, the state a row must be in
   * before it changes, or the limits on a stranger's create.
   */
  rows: boolean;
  /** Columns a caller may newly fill or change. Absent: none. */
  writes?: string[];
  /** Everything else that would be wider, a change at a time. Absent: nothing. */
  changes?: WideningChange[];
}

type Doc = Readonly<Record<string, unknown>>;

/** Where a word stands: the entry (or child, or word) it is part of, before and after. */
interface At {
  word: string;
  in?: string | undefined;
  was: Doc;
  now: Doc;
}
type Rule = (was: unknown, now: unknown, at: At) => WideningChange[];

/* ------------------------------------------------------------------ equality */

function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, one]) => one !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, one]) => [key, plain(one)]),
  );
}
const print = (value: unknown): string => JSON.stringify(plain(value)) ?? 'undefined';
const same = (a: unknown, b: unknown): boolean => print(a) === print(b);

const isDoc = (value: unknown): value is Doc => typeof value === 'object' && value !== null && !Array.isArray(value);
const doc = (value: unknown): Doc => (isDoc(value) ? value : {});
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const names = (value: unknown): string[] => list(value).filter((one): one is string => typeof one === 'string');
/** Of `a`, what `b` does not have. */
const without = (a: readonly unknown[], b: readonly unknown[]): unknown[] => {
  const there = new Set(b.map(print));
  return a.filter((one) => !there.has(print(one)));
};

/* --------------------------------------------------------------------- rules */

const change = (kind: ChangeKind, at: At, more: { columns?: readonly string[] | undefined; values?: readonly string[] | undefined } = {}): WideningChange => ({
  kind,
  word: at.word,
  ...(more.columns === undefined ? {} : { columns: [...new Set(more.columns)] }),
  ...(more.values === undefined ? {} : { values: [...new Set(more.values)] }),
  ...(at.in === undefined ? {} : { in: at.in }),
});

/** Changes nothing a visitor may see or do, or is told of on its own. */
const free: Rule = () => [];
/** Any difference is wider. */
const always = (kind: ChangeKind): Rule => (_was, _now, at) => [change(kind, at)];
/** What a caller must pass, or is held to: newly there it is narrower; gone or another it is wider. */
const held = (kind: ChangeKind): Rule => (was, _now, at) => (was === undefined ? [] : [change(kind, at)]);
/** What a caller may do or have: gone it is narrower; newly there or another it is wider. */
const door = (kind: ChangeKind): Rule => (_was, now, at) => (now === undefined ? [] : [change(kind, at)]);
/** What a caller may do through a way of its own, which checks as it goes: gone, the plain write is left without those checks. */
const gate = (kind: ChangeKind): Rule => (_was, now, at) => [change(now === undefined ? 'checks' : kind, at)];
/** A list that lets more through the longer it is. */
const grows = (kind: ChangeKind): Rule => (was, now, at) => {
  const more = without(list(now), list(was));
  return more.length === 0 ? [] : [change(kind, at, { columns: more.map(said) })];
};
/** A list that asks more the longer it is: a check for each. */
const keeps = (kind: ChangeKind): Rule => (was, now, at) => (without(list(was), list(now)).length === 0 ? [] : [change(kind, at)]);
/** The most of something: absent is no limit. */
const most = (kind: ChangeKind): Rule => (was, now, at) => (was === undefined || (typeof was === 'number' && typeof now === 'number' && now <= was) ? [] : [change(kind, at)]);
const said = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));

/** A word with words of its own: each by its rule, and one without a rule is asked about. */
function within(rules: Readonly<Record<string, Rule>>, was: unknown, now: unknown, at: At): WideningChange[] {
  const [before, after] = [doc(was), doc(now)];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => {
    if (same(before[key], after[key])) return [];
    const here: At = { word: at.word === '' ? key : `${at.word}.${key}`, in: at.in, was: before, now: after };
    return Object.hasOwn(rules, key) ? rules[key]!(before[key], after[key], here) : [change('other', here, { columns: [here.word] })];
  });
}

/** What the caller may write into the entry (or child row) a word stands on. */
const fillable = (one: Doc): readonly string[] => names(one['writable']);

/** The columns everybody who reads the entry sees already, before and after: to filter or sort by one tells nothing new. */
function seen(at: At): Set<string> {
  const withheld = [at.was, at.now].flatMap((one) => names(doc(one['withhold'])['columns']));
  const now = new Set(names(at.now['expose']));
  return new Set(names(at.was['expose']).filter((column) => now.has(column) && !withheld.includes(column)));
}
const finds = (columns: readonly string[], at: At): WideningChange[] => {
  const known = seen(at);
  const more = columns.filter((column) => !known.has(column));
  return more.length === 0 ? [] : [change('find', at, { columns: more })];
};
const findable: Rule = (was, now, at) => finds(names(without(list(now), list(was))), at);

/** What a column holds when nobody fills it: a value a caller sends by leaving it out. */
const empty = (value: unknown): boolean => value === undefined || value === null || value === '';

/** Whether the row could hold `value` in the column before because the caller sent it: a value the server sets then takes a choice from them, and gives them nothing. */
function sendable(one: Doc, column: string, value: unknown): boolean {
  if (!fillable(one).includes(column) || Object.hasOwn(doc(one['requiresWhen']), column)) return false;
  const only = doc(one['writableValues'])[column];
  return empty(value) ? !names(one['requires']).includes(column) : only === undefined || without([value], list(only)).length === 0;
}

/** A value the server sets, in words: `now` for one it makes itself. */
const setTo = (value: unknown): string => (typeof doc(value)['$generate'] === 'string' ? String(doc(value)['$generate']) : said(value));

/*
 * A column of a new row holds what the server sets, else what the caller sends, else nothing. The four words that say so
 * (`defaults`, `writable`, `writableValues`, `requires`) are judged by what the row could hold before, each looking at
 * the others: a value moved from one word to another is as new as one put there.
 */
const defaults: Rule = (was, now, at) => {
  const [before, after] = [doc(was), doc(now)];
  const [could, can] = [fillable(at.was), fillable(at.now)];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((column): WideningChange[] => {
    const [from, to] = [before[column], after[column]];
    if (same(from, to)) return [];
    // Not set any more. (Newly filled in by the caller: said as that.)
    if (to === undefined) return can.includes(column) && !could.includes(column) ? [] : [change('unset', at, { columns: [column] })];
    if (from === undefined && sendable(at.was, column, to)) return [];
    return [empty(to) ? change('empty', at, { columns: [column] }) : change('given', at, { columns: [column], values: [setTo(to)] })];
  });
};

/** The place of each row, which the server numbers: a value it sets like any other. */
const position: Rule = (was, now, at) => {
  if (typeof now !== 'string') return held('checks')(was, now, at);
  return [...held('checks')(was, now, at), ...(sendable(at.was, now, 1) ? [] : [change('given', at, { columns: [now], values: ['1, 2, 3 …'] })])];
};

/** Columns a create by somebody signed in leaves empty: one that had to be filled, or that the server set, is empty now. */
const cleared: Rule = (was, now, at) => {
  const more = names(without(list(now), list(was)));
  const [must, set] = [names(at.was['requires']), doc(at.was['defaults'])];
  return [
    ...keeps('checks')(was, now, at),
    ...more.flatMap((column): WideningChange[] => (set[column] !== undefined && !empty(set[column]) ? [change('unset', at, { columns: [column] })] : must.includes(column) ? [change('empty', at, { columns: [column] })] : [])),
  ];
};

const values: Rule = (was, now, at) => {
  const [before, after] = [doc(was), doc(now)];
  return Object.keys(before).flatMap((column): WideningChange[] => {
    // Set by the server now, whatever is sent: judged with what it sets.
    if (!fillable(at.now).includes(column) || doc(at.now['defaults'])[column] !== undefined) return [];
    if (after[column] === undefined) return [change('any', at, { columns: [column] })];
    const more = without(list(after[column]), list(before[column]));
    return more.length === 0 ? [] : [change('set', at, { columns: [column], values: more.map(said) })];
  });
};

/** Columns that must be filled. One the form does not ask for any more is empty too, unless the server sets it. */
const required: Rule = (was, now, at) => {
  const loose = names(without(list(was), list(now))).filter((column) => doc(at.now['defaults'])[column] === undefined);
  return loose.length === 0 ? [] : [change('empty', at, { columns: loose })];
};

/** A column that must be filled with some values of another: let go while either is still written. */
const requiredWhen: Rule = (was, now, at) => {
  const [before, after] = [doc(was), doc(now)];
  const written = (column: string) => fillable(at.now).includes(column) || doc(at.now['defaults'])[column] !== undefined;
  return Object.keys(before).some((column) => !same(before[column], after[column]) && [column, ...Object.keys(doc(before[column]))].some(written)) ? [change('checks', at)] : [];
};

/** The state a row must be in before it changes: a list of values may get shorter, anything else must stay. */
const states: Rule = (was, now, at) => {
  const [before, after] = [doc(was), doc(now)];
  const loose = Object.keys(before).some((column) => {
    const [from, to] = [before[column], after[column]];
    return !same(from, to) && !(Array.isArray(from) && Array.isArray(to) && without(to, from).length === 0);
  });
  return loose ? [change('when', at)] : [];
};

const LEVELS: Readonly<Record<string, number>> = { lookup: 1, verified: 2 };
const level: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const [from, to] = [LEVELS[String(was)], LEVELS[String(now)]];
  return from !== undefined && to !== undefined && to > from ? [] : [change('signin', at)];
};

const plainText: Rule = (was, now, at) => {
  const [before, after] = [list(was) as readonly PlainTextColumn[], list(now) as readonly PlainTextColumn[]];
  return plainTextLoosened(before, after) ? [change('text', at, { columns: plainColumns(before.filter((one) => plainTextLoosened([one], after))) })] : [];
};

/** So many a day with one value: fewer, and counted by more columns, is narrower. */
const perValue: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const [before, after] = [doc(was), doc(now)];
  const known = [before, after].every((one) => Object.keys(one).every((key) => key === 'columns' || key === 'n'));
  return known && without(list(before['columns']), list(after['columns'])).length === 0 && Number(after['n']) <= Number(before['n']) ? [] : [change('limits', at)];
};
const CAPS = { perValue, perKeyHour: most('limits'), perIpHour: most('limits'), plainText } satisfies Readonly<Record<string, Rule>>;
const caps: Rule = (was, now, at) => within(CAPS, was, now, at);

const rate: Rule = (was, now, at) => {
  if (was === undefined && now === undefined) return [];
  const [before, after] = [doc(was), doc(now)];
  const known = Object.keys(after).every((key) => ['max', 'windowMs', 'usual'].includes(key));
  // The usual rate lets somebody signed in read more often than its number says.
  const usual = after['usual'] === true && before['usual'] !== true;
  return known && !usual && Number(after['max']) <= Number(before['max']) && Number(after['windowMs']) >= Number(before['windowMs']) ? [] : [change('limits', at)];
};

/** At most so many open at once: fewer, and more states that count as open, is narrower. */
const maxOpen: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const [before, after] = [doc(was), doc(now)];
  const { n: _n, values: _values, ...held } = before;
  const { n, values, ...holds } = after;
  return same(held, holds) && Number(n) <= Number(before['n']) && without(list(before['values']), list(values)).length === 0 ? [] : [change('limits', at)];
};

const sumMax: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const { max: before, ...held } = doc(was);
  const { max: after, ...holds } = doc(now);
  return same(held, holds) && typeof before === 'number' && typeof after === 'number' && after <= before ? [] : [change('limits', at)];
};

const shopper: Rule = (was, now, at) => {
  // Held to a shopper's list no more: every pattern, and every page.
  if (now === undefined) return [change('limits', at), ...finds([...names(at.now['filterable']), ...names(at.now['searchable'])], at)];
  return within(
    {
      ops: (from, to, here) => {
        // Newly a shopper's list: only fewer ways to ask than before.
        if (was === undefined) return [];
        const [before, after] = [doc(from), doc(to)];
        return finds(Object.keys(after).filter((column) => without(list(after[column]), list(before[column])).length > 0), { ...at, word: here.word });
      },
      via: (_from, to, here) => (to === undefined ? [] : [change('find', here, { columns: [said(doc(to)['on'])] })]),
      count: door('count'),
    },
    was,
    now,
    at,
  );
};

const defaultOrder: Rule = (_was, now, at) => (typeof now === 'string' ? finds([now.slice(0, now.lastIndexOf('.'))], at) : []);

/** Said only when little is left: a lower number says less. */
const showLeft: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const [before, after] = [doc(was), doc(now)];
  const less = ['below', 'belowShare'].some((key) => Object.keys(before).join() === key && Object.keys(after).join() === key && Number(after[key]) <= Number(before[key]));
  return less ? [] : [change('left', at)];
};

/** Whose rows: another column or another way to the person is other people's rows; a sign-in no longer needed is no sign-in. */
const claimed: Rule = (was, now, at) => {
  if (was === undefined) return [];
  if (now === undefined) return [change('signin', at)];
  return within({ column: always('reach'), via: always('reach'), ref: held('signin'), optional: door('signin') }, was, now, at);
};

/** Columns kept from some readers: a column, or a reader it was kept from, let go. */
const withheld: Rule = (was, now, at) => {
  if (was === undefined) return [];
  const { columns: before, ...held } = doc(was);
  const { columns: after, ...holds } = doc(now);
  const shown = names(at.now['expose']);
  const loose = (same(held, holds) ? names(without(list(before), list(after))) : names(before)).filter((column) => shown.includes(column));
  return loose.length === 0 ? [] : [change('see', at, { columns: loose })];
};

const forget: Rule = (was, now, at) =>
  now === undefined ? [] : within({ columns: (from, to, here) => (without(list(to), list(from)).length === 0 ? [] : [change('forget', here)]), stamp: door('forget'), flags: door('forget'), choices: door('forget'), links: door('forget'), copies: door('forget') }, was, now, at);

const kind: Rule = (_was, now, at) => [change(now === 'availability' ? 'left' : 'reach', at)];

/* A row a create carries, by the name the wire uses. */
const children: Rule = (was, now, at) => {
  const [before, after] = [doc(was), doc(now)];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((name): WideningChange[] => {
    const [from, to] = [before[name], after[name]];
    if (same(from, to)) return [];
    if (from === undefined) return [change('along', at, { columns: [name] })];
    // Taken no more. One of them had to be there: an entry without any is newly let through.
    if (to === undefined) return Number(doc(from)['min'] ?? 0) > 0 ? [change('checks', at)] : [];
    return within(CHILD, from, to, { ...at, in: at.in === undefined ? name : `${at.in}.${name}` });
  });
};

const CHILD = {
  table: always('reach'),
  via: always('reach'),
  writable: grows('fill'),
  select: grows('see'),
  defaults,
  writableValues: values,
  requires: required,
  position,
  min: (was, now, at) => (Number(now ?? 0) >= Number(was ?? 0) ? [] : [change('checks', at)]),
  max: most('limits'),
  agrees: keeps('checks'),
  counts: keeps('checks'),
  plainText,
  uploads: grows('upload'),
  sumMax,
  children,
} satisfies Readonly<Record<keyof ScopeChild, Rule>>;

const RESOURCE = {
  ref: free,
  // Methods, columns shown and columns filled: said on their own (`methods`, `columns`, `writes`).
  actions: free,
  expose: free,
  writable: free,
  table: always('reach'),
  filterable: findable,
  searchable: findable,
  orderable: findable,
  shopper,
  where: keeps('reach'),
  defaults,
  claim: claimed,
  visibleWith: held('reach'),
  // No longer marked sensitive: a sign-in that proves nothing may reach it.
  sensitive: (was, _now, at) => (was === true ? [change('signin', at)] : []),
  limit: most('limits'),
  defaultLimit: free,
  defaultOrder,
  rate,
  response: (was, now, at) => within({ shape: free }, was, now, at),
  count: always('count'),
  kind,
  capacity: always('left'),
  capacityRule: always('left'),
  showLeft,
  under: always('left'),
  words: always('left'),
  confirm: door('mail'),
  writableValues: values,
  requires: required,
  requiresWhen: requiredWhen,
  files: grows('open'),
  media: grows('open'),
  pictures: grows('open'),
  assets: grows('open'),
  uploads: grows('upload'),
  writableWhen: states,
  level,
  onClaim: (was, now, at) => within({ clear: (from, to, here) => cleared(from, to, { ...at, word: here.word }) }, was, now, at),
  maxOpen,
  rank: door('count'),
  humanCheck: held('robots'),
  pay: door('pay'),
  requirePayments: held('closed'),
  holds: held('who'),
  guardians: gate('others'),
  // `true` lets a guardian read. Anything more may keep a write for the guardian alone.
  guardian: (was, now, at) => (now === undefined && was === true ? [] : gate('others')(was, now, at)),
  family: held('who'),
  ofStaff: held('who'),
  measured: held('checks'),
  seats: gate('others'),
  enrol: gate('book'),
  book: gate('book'),
  sessionCode: held('checks'),
  requireSetting: keeps('closed'),
  namesShown: held('names'),
  // With what the key's other entries on the table say: worked out once for the entry (`personCaps`).
  perPerson: free,
  anonymous: caps,
  limits: caps,
  children,
  agrees: keeps('checks'),
  dryRun: door('try'),
  expect: (_was, now, at) => (typeof now === 'string' ? finds([now], at) : []),
  clientKey: held('twice'),
  findOrCreate: door('person'),
  shareLink: door('link'),
  sessionOnly: held('signin'),
  heldBy: held('reach'),
  heldFrom: held('reach'),
  download: door('download'),
  forget,
  newLink: door('link'),
  withhold: withheld,
  unlockBy: held('reach'),
  everySurface: door('closed'),
  // A look is counted for the owner.
  counted: free,
} satisfies Readonly<Record<keyof PublicScopeResource, Rule>>;

type Claim = NonNullable<PublicScopeDocument['claim']>;
const IDENTITY = {
  strategy: always('signin'),
  ref: always('signin'),
  match: keeps('signin'),
  verify: held('signin'),
  email: held('signin'),
  humanCheck: held('robots'),
  expires: held('ended'),
  stopped: held('ended'),
  own: door('link'),
  address: (was, now, at) => (without(list(now), list(was)).length === 0 ? [] : [change('mail', at)]),
  remember: door('stay'),
} satisfies Readonly<Record<keyof Claim, Rule>>;

/** The words of a whole document. `version` is the format's, the zone and the currency the business's own. */
const DOCUMENT: Readonly<Record<string, Rule>> = { version: free, timezone: free, currency: free, resources: free, claim: free };

/** What a word is when it is left out: a document kept by an earlier version leaves out more than one derived today. */
const ABSENT: Doc = { filterable: [], searchable: [], orderable: [], where: [], writable: [], defaults: {}, sensitive: false, limit: 50, count: 'none', kind: 'records', expose: [], actions: [], capacityRule: 0 };
const whole = (one: Doc): Doc => ({ ...ABSENT, ...Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined)) });

/** The words judged against what the key serves now, whatever its definition said before. */
const STRICT: ReadonlySet<string> = new Set(['actions', 'expose', 'writable', 'where', 'table']);

/** Of the words that count as "more rows": what an endpoint's own save by hand is held to as well. */
const ROWS: ReadonlySet<string> = new Set(['where', 'writableValues', 'writableWhen', 'requiresWhen', 'anonymous', 'perPerson', 'visibleWith', 'unlockBy', 'pictures', 'assets', 'media', 'uploads', 'words', 'sessionOnly', 'heldBy', 'heldFrom', 'namesShown', 'forget']);
const ROWS_OF_A_CHILD: ReadonlySet<string> = new Set(['children', 'writable', 'select', 'uploads', 'max']);
export function countsAsRows(one: Pick<WideningChange, 'word'>): boolean {
  const path = one.word.split('.');
  return path[0] === 'children' ? ROWS_OF_A_CHILD.has(path[path.length - 1]!) : ROWS.has(path[0]!);
}

/** What a key serves, with each word its document does not have yet though its definition said it: a later engine derives more from the same definition. */
function allowed(was: Doc, now: Doc, known: Doc | undefined): Doc {
  const more = Object.entries(known ?? {}).filter(([word, value]) => was[word] === undefined && !STRICT.has(word) && same(value, now[word]));
  return { ...was, ...Object.fromEntries(more) };
}

/** One entry against the one before it, whole. `known`: the entry as the definition before the save makes it today. */
export function entryChanges(before: Doc, after: Doc, known?: Doc): WideningChange[] {
  const now = whole(after);
  const was = allowed(whole(before), now, known);
  return within(RESOURCE, was, now, { word: '', was, now });
}

/** How many one person may make of the entry's table, which another entry of the key may say for it. */
function personCaps(before: readonly Doc[], after: readonly Doc[], was: Doc, now: Doc): WideningChange[] {
  const on = (all: readonly Doc[], one: Doc) =>
    capsOn(all.map((entry) => ({ entry: { perPerson: entry['perPerson'] as PersonCaps | undefined }, table: String(entry['table']) })), String(one['table']), one['perPerson'] as PersonCaps | undefined);
  const known = Object.keys(doc(now['perPerson'])).every((key) => key === 'hour' || key === 'day');
  return known && !personLoosened(on(before, was), on(after, now)) ? [] : [{ kind: 'limits', word: 'perPerson' }];
}

const resourcesOf = (document: unknown): readonly Doc[] => list(doc(document)['resources']).filter(isDoc);

/**
 * What a key would gain by going from the document it serves to `after`, per
 * ref. `known`: the document its definitions before the save make today.
 */
export function wideningOf(before: unknown, after: PublicScopeDocument, known?: unknown): Widening[] {
  const [had, has] = [resourcesOf(before), resourcesOf(after)];
  const old = new Map(had.map((one) => [one['ref'], one]));
  const derived = new Map(resourcesOf(known).map((one) => [one['ref'], one]));
  const out = new Map<string, Widening>();
  const on = (ref: string): Widening => {
    const there = out.get(ref) ?? { ref, methods: [], columns: [], rows: false };
    out.set(ref, there);
    return there;
  };
  const add = (ref: string, more: readonly WideningChange[]) => {
    if (more.length === 0) return;
    const one = on(ref);
    one.changes = [...(one.changes ?? []), ...more];
    one.rows = one.rows || more.some(countsAsRows);
  };
  for (const now of has) {
    const ref = String(now['ref']);
    const was = old.get(ref);
    const methods = names(without(list(now['actions']), list(was?.['actions'])));
    const columns = names(without(list(now['expose']), list(was?.['expose'])));
    if (methods.length > 0 || columns.length > 0) Object.assign(on(ref), { methods, columns });
    if (was === undefined) continue;
    const writes = names(without(fillable(now), fillable(was)));
    if (writes.length > 0) on(ref).writes = writes;
    add(ref, [...entryChanges(was, now, derived.get(ref)), ...personCaps(had, has, was, now)]);
  }
  // How a person signs in, on the entry they sign in through. None before: that entry is new, and asked about as one.
  const [was, now] = [doc(before)['claim'], after.claim];
  if (isDoc(before) && now !== undefined && !same(was, now)) {
    const at: At = { word: 'claim', was: doc(before), now: after as unknown as Doc };
    add(now.ref, was === undefined ? (old.has(now.ref) ? [change('enter', at, { columns: now.match })] : []) : within(IDENTITY, allowed(doc(was), doc(now), doc(doc(known)['claim'])), now, at));
  }
  if (isDoc(before) && before['version'] !== undefined) {
    const { side: from, ...rest } = before;
    const { side: to, ...next } = after as unknown as Doc;
    const more = [...within(DOCUMENT, rest, next, { word: '', was: rest, now: next }), ...(from === undefined || from === to ? [] : [change('other', { word: 'side', was: rest, now: next }, { columns: ['side'] })])];
    if (more.length > 0 && has.length > 0) add(String(has[0]!['ref']), more);
  }
  return [...out.values()];
}

/**
 * What a definition's new version widens that no scope document shows: the
 * words the server reads from the definition itself.
 */
export function definitionChanges(before: PublicEndpointDefinition, after: PublicEndpointDefinition): WideningChange[] {
  const at = (word: string): At => ({ word, was: {}, now: {} });
  const out: WideningChange[] = [];
  // A delete that takes rows of other tables with it.
  if (after.allow_cascade === true && before.allow_cascade !== true && after.methods.includes('DELETE')) out.push(change('cascade', at('allow_cascade')));
  if (before.auth.role !== 'anon' && after.auth.role !== before.auth.role) out.push(change('signin', at('auth')));
  // Whose readers its columns are kept from: another key's, on the same table.
  const whose = (one: PublicEndpointDefinition) => [one.withhold?.key, one.withhold?.own_link];
  if (before.withhold !== undefined && after.withhold !== undefined && !same(whose(before), whose(after))) out.push(change('see', at('withhold'), { columns: after.withhold.columns }));
  return out;
}

/** What a key would gain, with what the definition itself widens on its own entry. */
export function withDefinition(gains: readonly Widening[], ref: string, before: PublicEndpointDefinition | null, after: PublicEndpointDefinition): Widening[] {
  const more = before === null ? [] : definitionChanges(before, after);
  if (more.length === 0) return [...gains];
  const own = gains.find((one) => one.ref === ref) ?? { ref, methods: [], columns: [], rows: false };
  return [...gains.filter((one) => one.ref !== ref), { ...own, changes: [...(own.changes ?? []), ...more] }];
}

/** What another entry would show or take more, told where it is: a save of one entry can open one that is read through it. */
export function elsewhere(gain: Widening): WideningChange[] {
  const at = (one: WideningChange): WideningChange => ({ ...one, in: one.in === undefined ? gain.ref : `${gain.ref}.${one.in}` });
  return [
    ...(gain.columns.length === 0 ? [] : [at({ kind: 'see', word: 'expose', columns: gain.columns })]),
    ...(gain.writes === undefined ? [] : [at({ kind: 'fill', word: 'writable', columns: gain.writes })]),
    ...(gain.methods.length === 0 ? [] : [at({ kind: 'reach', word: 'actions' })]),
    ...(gain.changes ?? []).map(at),
  ];
}

/** The same change once, whoever's key found it. */
export function eachOnce(changes: readonly WideningChange[]): WideningChange[] {
  const once = new Map(changes.map((one) => [print(one), one]));
  return [...once.values()];
}

/** A change in English: `set status to paid`, for a refusal and the start log. */
export function changeInWords(one: WideningChange): string {
  const words = CHANGE_WORDS[one.kind].replace('{columns}', (one.columns ?? []).join(', ')).replace('{values}', (one.values ?? []).join(', '));
  return one.in === undefined ? words : `${words} (in ${one.in})`;
}
