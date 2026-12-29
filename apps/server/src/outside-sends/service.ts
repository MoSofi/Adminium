// SPDX-License-Identifier: MIT
/**
 * Sends things to an outside service exactly once, and says so when it cannot.
 *
 * This part knows no word of bookkeeping: what a thing is, what it must look
 * like and whether the owner lets it go is a {@link SendKind}'s to say. Here
 * are the clock, the order of the steps and what a doubtful answer means.
 *
 * ─── EXACTLY ONCE ───────────────────────────────────────────────────────────
 *  1. LOOK FIRST, by number, before every create: also the first one, because
 *     a backup may have forgotten it. Our mark on a document says it is ours.
 *  2. WRITE "I am asking" BEFORE asking. A process that dies in between leaves
 *     a send whose end is unknown, never one that looks untouched.
 *  3. UNKNOWN IS NOT "NO". After a lost answer nothing is created until
 *     enough time has passed for the create to land, and a look found nothing.
 *  4. ONE SENDER for a place at a time (a lease), and one for each send (a
 *     claim). Every write names the claim, so one that woke up late changes
 *     nothing.
 *  5. AFTER A TIME WITHOUT TICKS this may be an old copy of the server that
 *     went on without it, or that another went on for. Before anything goes,
 *     the place is asked what was made in this line's name meanwhile. Nothing
 *     we do not know of: on it goes, by itself, as after a weekend. Something,
 *     or no answer for a day: a person says.
 *
 * ─── NOTHING FAILS IN SILENCE ───────────────────────────────────────────────
 * Every end that is not `sent` or `left-out` waits for a person who is told,
 * or is tried again for ever and told about after six hours. Telling comes
 * first and the note that it was told second: a crash tells twice, not never.
 *
 * Only fixed words and ids reach a row, a notice or a log line.
 */
import { createHash, randomUUID } from 'node:crypto';

import {
  OUTSIDE_BEFORE_START,
  OUTSIDE_PERSON_HOLDS,
  booksRepo,
  outsideSendsRepo,
  partFiguresSchema,
  type EnqueueJobInput,
  type FileTakenBack,
  type MetaDb,
  type OUTSIDE_PASSING_HOLDS,
  type OutsideChannel,
  type OutsideDrift,
  type OutsideFigures,
  type OutsideHold,
  type OutsideMove,
  type OutsidePart,
  type OutsideSeenTo,
  type OutsideSend,
  type OutsideStuck,
  type PrepareInput,
} from '@adminium/meta';

import { VisitorMap } from '../demo/per-visitor.js';

export const OUTSIDE_SENDS_CHANNEL_JOB = 'outside-sends.channel';
export const OUTSIDE_SENDS_LOOK_JOB = 'outside-sends.look';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The times it all hangs on. A test shortens the ones that are really waited for. */
export const OUTSIDE_TIMES = {
  /** One sender's right to a place; renewed before each send. */
  leaseMs: 5 * MINUTE,
  /** One sender's right to a send: longer than a look and a create together. */
  claimMs: 3 * MINUTE,
  lookMs: 45 * SECOND,
  /** Asking what was made since the last tick: many pages, where many were changed. */
  gapLookMs: 2 * MINUTE,
  putMs: 60 * SECOND,
  /** Longer than this between writing "I am asking" and asking: the process stood still, and does not ask. */
  frozenMs: 15 * SECOND,
  /** One read of the app's rows. */
  appMs: 30 * SECOND,
  /** The least wait after a create without an answer. */
  settleMs: 10 * MINUTE,
  /** How long one job works before it hands on to the next. */
  budgetMs: 90 * SECOND,
  /** A place that did not answer is left alone for this long. */
  restMs: 9 * MINUTE,
  /** Trouble is told after this. */
  slowMs: 6 * HOUR,
  /** A line without a tick for longer: this may be an old copy, so the place is asked first what was made meanwhile. */
  gapMs: DAY,
  /** The place asked: this much earlier than the last tick, for its clock is another one. */
  gapMarginMs: HOUR,
  /** No answer to that for this long: a person is asked. */
  gapAskMs: DAY,
  /** And tried without a break for this long: a server that was off again meanwhile did not try for a day. */
  gapTriedMs: HOUR,
  /** The same for a place with nothing to call: nobody can be asked but a person. */
  awayMs: 36 * HOUR,
  lookEveryMs: 20 * HOUR,
  lookBackMs: 90 * DAY,
  /** A send is not looked at again before this: a late double must have had its time. */
  lookAfterMs: HOUR,
  /** What waits is compared with the app's rows this often. */
  waitingMs: HOUR,
  /** A nightly look that failed for this long is told. */
  blindMs: 3 * DAY,
  /** This server's clock and the database's may differ by this. Two servers then differ by twice as much at most, which is less than a lease. */
  clockMs: 2 * MINUTE,
  /** What was seen to during a run is looked at so long after it. */
  againMs: 2 * SECOND,
  /** A person who wants a file waits so long for whoever is at work on the channel. */
  turnMs: 8 * SECOND,
} as const;
const WAITS = [10 * MINUTE, 30 * MINUTE, 2 * HOUR, 6 * HOUR] as const;
/** Creates without an answer before a person is asked. */
const PUTS_MAX = 3;
/** Times a number was refused as used though no look showed it. */
const TAKEN_MAX = 3;
/** As many as this in one answer: there may be more. */
const MADE_MAX = 500;
/** How long what goes into a file is held for it: a month of invoices is read one by one. */
const FILE_CLAIM_MS = 30 * MINUTE;
/** How many are looked at in one step where only the app is asked. */
const LOOK_HERE = 50;
/** How far back what went is still held against the app, and how often. */
const LONG_AGO_MS = 400 * DAY;
const LONG_AGO_EVERY_MS = 7 * DAY;
/** Behind mail and payments. */
const JOB_PRIORITY = -1;

export type PassingHold = (typeof OUTSIDE_PASSING_HOLDS)[number];

/** Reasons that lie in the app or the matching: looked at again by itself, and gone once put right. */
export const APP_STUCK = ['no-match', 'does-not-add-up', 'no-number', 'base-missing', 'row-taken'] as const;
/** Its file was made without it: `part` is the word of whoever writes the file. */
const NOT_IN_FILE = 'not-in-file';
const SEEN_TO_AT_ONCE = 50;
export type AppStuck = (typeof APP_STUCK)[number] | 'too-long';

export interface SourceRef {
  kind: string;
  source: string;
}

/** A row of the app inside a send. */
export type SendRow = Pick<OutsidePart, 'connectionId' | 'tableName' | 'rowKey'>;

/** One that is to blame, by the name people know it by: an order's number, never a person's. */
export interface NamedRow extends SendRow {
  label: string;
}

export interface SendAbout {
  number: string;
  day: string;
  currency: string;
  /** Whole minor units. */
  total: number;
  tax: number | null;
}

export type Drafted =
  | {
      ok: true;
      about: SendAbout;
      /** The app's rows in it. */
      parts: readonly OutsidePart[];
      /** What the link's `put` is handed: plain data, the same for the same rows. */
      body: unknown;
      /** Whose it is, compared with a document no mark is on. Never stored. */
      who: string | null;
      /** What must be there first, and what it hangs on. */
      needs?: SourceRef | null;
      /** It corrects what it needs. */
      corrects?: boolean;
      /** The owner lets this kind go without a press on Send. */
      byItself: boolean;
      /** Written down and never sent, with this word as the reason. */
      never?: string;
      /** Older than the start, and in the books already: looked for by its number, and never created. */
      lookOnly?: boolean;
      /** What a person is shown of it besides. No yes is given to it, and it is stored nowhere. */
      shown?: unknown;
    }
  | { ok: false; why: 'stuck'; code: AppStuck; part?: string | null; ref?: string | null; about: SendAbout; parts: readonly OutsidePart[]; rows?: readonly NamedRow[]; shown?: unknown }
  /** Its rows are not there any more, or no longer something to send. `elsewhere`: what it held stands in another send, so that a yes to it is nobody's to look at again. */
  | { ok: false; why: 'gone'; elsewhere?: true }
  /** The owner's switch for it is off: it waits, and a new one is not written down. */
  | { ok: false; why: 'off' }
  /** The app's database did not answer. */
  | { ok: false; why: 'later' };

/** A document as the place holds it. */
export interface HeldOutside {
  id: string;
  number: string;
  day: string;
  currency: string;
  total: number;
  tax: number | null;
  state: 'live' | 'void';
  mark: string | null;
  who: string | null;
  version: string | null;
  /** Its page there, for a person to open. Null or left out: the place names none. */
  link?: string | null;
}

/**
 * Why a call came to nothing. `unknown` is the one word after which something
 * may have been created; every other promises that nothing was.
 */
export type Refused =
  | { ok: false; how: 'hold'; hold: PassingHold }
  | { ok: false; how: 'busy'; retryAfterMs: number | null }
  | { ok: false; how: 'unknown' }
  | { ok: false; how: 'closed' }
  | { ok: false; how: 'number-taken' }
  | { ok: false; how: 'stuck'; code: string; part?: string | null; ref?: string | null };

/** The line to one place, open for one run. A call past its signal must not reach out any more. */
export interface SendLink {
  /** Numbers or ids one look takes. */
  batch: number;
  /** How long a create may still land after its answer was lost. */
  settleMs: number;
  /** The last day of the closed months. Null: none, or the place cannot say. */
  closedUntil(signal: AbortSignal): Promise<{ ok: true; day: string | null } | Refused>;
  /** Everything of a kind under these numbers: void ones, doubles and other people's too. `afterPut`: a create of this one was asked for, and its answer never came here. */
  look(kind: string, numbers: readonly string[], signal: AbortSignal, afterPut?: boolean): Promise<{ ok: true; found: readonly HeldOutside[] } | Refused>;
  read(kind: string, ids: readonly string[], signal: AbortSignal): Promise<{ ok: true; found: readonly HeldOutside[] } | Refused>;
  /**
   * Whatever was made since then with a mark that begins so, at most 500: void
   * ones too, where the place still lists them. Left out: it cannot say.
   */
  made?(mark: string, since: number, signal: AbortSignal): Promise<{ ok: true; found: readonly HeldOutside[] } | Refused>;
  /** Creates one, and never changes one. */
  put(input: { kind: string; body: unknown; on: string | null; mark: string; repeatKey: string }, signal: AbortSignal): Promise<{ ok: true; saved: HeldOutside } | Refused>;
}

/** `link: null`: a place with nothing to call. What it is to get is collected and told, and goes there in a file ({@link SendKind.file}). */
export type Opened = { ok: true; link: SendLink | null } | { ok: false; hold: PassingHold } | { ok: false; busy: true; retryAfterMs: number | null } | { ok: false; down: true };

export type News =
  /** `about`: the number of the document outside that is the reason. */
  | { what: 'hold'; hold: OutsideHold; since: number; about: string | null }
  /** Busy, down, the app cannot be read (`app`), the clock is wrong (`clock`) or no look came through (`look`), since `since`. */
  | { what: 'slow'; code: string; since: number }
  | { what: 'needs-you' | 'no-answer' | 'changed'; sends: readonly OutsideSend[] };

/** What is asked of a file: the days, and what goes in, a base before what hangs on it. */
export interface FileWish {
  from: string;
  to: string;
  /** Which file of these days it is, from 1. */
  part: number;
  madeAt: number;
  /** `on`: the number of what it hangs on. */
  sends: readonly { id: string; kind: string; body: unknown; on: string | null }[];
}

export interface FileMade {
  service: string;
  name: string;
  bytes: Uint8Array;
  lines: number;
  placed: readonly { id: string; line: number }[];
  /** What cannot be written: `code` is a word of whoever writes the file. */
  problems: readonly { id: string; code: string; ref: string | null }[];
  /** What its writer says of the file as a whole. */
  notes?: readonly { code: string; ref: string | null }[];
}

/** What came of making a month's files. */
export type FilesMade = { ok: true; files: readonly string[]; left: number } | { ok: false; why: 'busy' | 'held' | 'down' | 'nothing' | 'broken'; files: readonly string[]; left: number };

export interface SendKind {
  /** The channels it serves. */
  kind: string;
  open(channel: OutsideChannel): Promise<Opened>;
  /** Sources that may be new. `fresh` names those of a list that have no send yet. A base comes before what needs it. */
  collect(channel: OutsideChannel, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>): AsyncIterable<SourceRef> | Iterable<SourceRef>;
  /** What a source is right now. `id`: the send it has already, whose own parts are not "booked before". */
  draft(channel: OutsideChannel, what: SourceRef & { asDay: string | null; id: string | null }): Promise<Drafted>;
  /** Asked right before every create: does the owner's switch let this one go, as it was approved? Default no. */
  mayPut(channel: OutsideChannel, send: OutsideSend): Promise<boolean>;
  /** Whether the app's rows say something else than what was sent, and nothing else books the difference. */
  changedHere?(channel: OutsideChannel, send: OutsideSend): Promise<boolean>;
  /** For a place with nothing to call: which kinds share a file, and one file. Null: it cannot be written now. */
  file?: {
    groups(channel: OutsideChannel): Promise<readonly (readonly string[])[] | null>;
    write(channel: OutsideChannel, wish: FileWish): Promise<FileMade | null>;
  };
  /** What stuck sends wait for, and when a person last saw to it: those are looked at again at once, not in an hour. */
  seenTo?(channel: OutsideChannel): Promise<readonly OutsideSeenTo[]>;
  /** Whether one that is left out is compared later with what it was at that moment: its figures are written down anew then. */
  leftAsItIs?(send: OutsideSend): boolean;
  /** The source that one row of a send is, once it is taken out of it. Null: this row cannot go alone. */
  apart?(channel: OutsideChannel, send: OutsideSend, row: SendRow): Promise<SourceRef | null>;
  /** After a time without ticks the place was asked what was made since. `found`: the number of one this server knows nothing of. A throw means: not written down, so not gone on. */
  lookedBack?(channel: OutsideChannel, what: { since: number; found: string | null }): Promise<void>;
  /** Tells the people it concerns. A throw means: not told, again next time. */
  tell(channel: OutsideChannel, news: News): Promise<void>;
}

export interface OutsideSendsDeps {
  meta: MetaDb;
  kinds: readonly SendKind[];
  enqueue: (input: EnqueueJobInput) => Promise<unknown>;
  /** This server: its install id and its public address. */
  here: () => Promise<{ instanceId: string; origin: string | null }>;
  now?: () => number;
  /** The clock all servers share: the database's. Null: this server is the only one. */
  clock?: () => Promise<number | null>;
  times?: Partial<Record<keyof typeof OUTSIDE_TIMES, number>>;
  log?: (message: string, fields: Record<string, unknown>) => void;
}

const UNKNOWN = { ok: false, how: 'unknown' } as const;
/** Figures that a store can take. Any others came from a source that is wrong, and must be seen, not stop the ones behind it. */
function soundAbout(about: SendAbout, startDay: string): { about: SendAbout; sound: boolean } {
  const whole = (one: number | null) => one !== null && Number.isSafeInteger(one);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(about.day);
  const currency = /^[A-Z]{3}$/.test(about.currency);
  if (day && currency && whole(about.total) && (about.tax === null || whole(about.tax))) return { about, sound: true };
  return {
    about: { number: about.number, day: day ? about.day : startDay, currency: currency ? about.currency : '???', total: whole(about.total) ? about.total : 0, tax: whole(about.tax) ? about.tax : null },
    sound: false,
  };
}
const forPerson = (hold: OutsideHold | null): boolean => hold !== null && (OUTSIDE_PERSON_HOLDS as readonly string[]).includes(hold);

/** The same text for the same data, whatever order its keys were set in. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).filter(([, one]) => one !== undefined);
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, one]) => `${JSON.stringify(key)}:${stable(one)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}
const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

/** The digest of everything a yes is given to. */
export function digestOf(drafted: Extract<Drafted, { ok: true } | { why: 'stuck' }>): string {
  const parts = drafted.parts.map((part) => stable({ ...part, aspect: part.aspect ?? 'whole', figures: part.figures ?? null })).sort();
  return sha(stable(drafted.ok ? [drafted.about, drafted.body, drafted.needs ?? null, parts, ...(drafted.lookOnly === true ? ['look-only'] : [])] : [drafted.about, drafted.code, parts]));
}

/**
 * The four letters in every number and mark made for a channel. Made from the
 * install and the place, so an install put back to a day before it was
 * connected makes the same ones, and finds what it had sent.
 */
export function channelMarkOf(instanceId: string, kind: string, remoteKey: string): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...createHash('sha256').update(stable([instanceId, kind, remoteKey])).digest().subarray(0, 4)].map((byte) => letters[byte % letters.length]!).join('');
}

/** Why one waits, as it is written down: the orders to blame by their numbers. */
const stuckOf = (drafted: Extract<Drafted, { why: 'stuck' }>): OutsideStuck => ({ code: drafted.code, part: drafted.part ?? null, ref: drafted.ref ?? null, names: drafted.rows?.map((one) => one.label) });

/** What the outside document carries. The same for the same source, for ever. */
export function sendMarkOf(channelMark: string, ref: SourceRef): string {
  return `${channelMark}${sha(stable([ref.kind, ref.source])).slice(0, 20).toUpperCase()}`;
}

const sameName = (a: string, b: string): boolean => {
  const plain = (text: string) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  return plain(a) === plain(b);
};

/** The first figure in which a document differs from what was to be sent, or null. */
function differenceOf(held: HeldOutside, want: OutsideFigures | OutsideSend): 'number' | 'day' | 'currency' | 'total' | 'tax' | null {
  if (held.number !== want.number) return 'number';
  if (held.day !== want.day) return 'day';
  if (held.currency !== want.currency) return 'currency';
  if (held.total !== want.total) return 'total';
  if (held.tax !== null && want.tax !== null && held.tax !== want.tax) return 'tax';
  return null;
}

type Verdict = { is: 'absent' } | { is: 'ours'; held: HeldOutside } | { is: 'wrong'; code: string; part?: string; remoteId?: string; remoteVersion?: string | null; remoteUrl?: string | null | undefined; ref?: string };

/** What a look under a send's number says about it. */
function judge(found: readonly HeldOutside[], send: OutsideSend, who: string | null): Verdict {
  const ours = found.filter((one) => one.mark === send.mark);
  if (ours.length > 0) {
    const first = ours[0]!;
    const at = { remoteId: first.id, remoteVersion: first.version, remoteUrl: first.link };
    if (ours.length > 1) return { is: 'wrong', code: 'twice', ...at };
    if (first.state === 'void') return { is: 'wrong', code: 'void', ...at };
    const part = differenceOf(first, send);
    return part === null ? { is: 'ours', held: first } : { is: 'wrong', code: 'differs', part, ...at };
  }
  if (found.length === 0) return { is: 'absent' };
  const only = found.length === 1 ? found[0]! : null;
  // Somebody typed it: the same sale only if everything is the same, the customer too.
  if (only !== null && only.mark === null && only.state === 'live' && differenceOf(only, send) === null && who !== null && only.who !== null && sameName(only.who, who)) return { is: 'ours', held: only };
  return { is: 'wrong', code: 'number-used', ...(only === null ? {} : { ref: only.id, remoteUrl: only.link }) };
}

export function createOutsideSends(deps: OutsideSendsDeps) {
  const repo = outsideSendsRepo(deps.meta);
  const now = deps.now ?? Date.now;
  const times = { ...OUTSIDE_TIMES, ...deps.times };
  const kinds = new Map(deps.kinds.map((kind) => [kind.kind, kind]));
  const log = (message: string, fields: Record<string, unknown>) => deps.log?.(message, fields);
  /** The tries to find out what was made meanwhile, since the last break: by channel. */
  const tries = new VisitorMap<string, { from: number; last: number }>();
  /** When a place that asked to be left alone may be asked again. */
  const restUntil = (ms: number | null): number => now() + Math.min(Math.max(ms ?? times.restMs, SECOND), DAY);

  /** One call outside, with a deadline. A throw and a silence are both `unknown`. */
  async function within<T>(ms: number, call: (signal: AbortSignal) => Promise<T | Refused>): Promise<T | Refused> {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<Refused>((resolve) => (timer = setTimeout(() => resolve(UNKNOWN), ms)));
      return await Promise.race([(async () => call(stop.signal))().catch((): Refused => UNKNOWN), late]);
    } finally {
      clearTimeout(timer);
      stop.abort();
    }
  }

  /** One read of the app. It throws after its time: one that hangs must not keep back everything else. */
  async function inTime<T>(read: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([read, new Promise<never>((_resolve, reject) => (timer = setTimeout(() => reject(new Error('no answer from the app in time')), times.appMs)))]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** The same for a list, one after another. */
  async function* eachInTime<T>(list: AsyncIterable<T> | Iterable<T>): AsyncGenerator<T> {
    const from = Symbol.asyncIterator in list ? list[Symbol.asyncIterator]() : list[Symbol.iterator]();
    let ended = false;
    try {
      for (;;) {
        const next = await inTime(Promise.resolve(from.next()));
        ended = next.done === true;
        if (next.done === true) return;
        yield next.value;
      }
    } finally {
      // Not waited for: one that hangs would hang here too.
      if (!ended) void Promise.resolve(from.return?.()).catch(() => undefined);
    }
  }

  async function draftOf(kind: SendKind, channel: OutsideChannel, what: SourceRef & { asDay: string | null; id: string | null }): Promise<Drafted> {
    let drafted: Drafted;
    try {
      drafted = await inTime(kind.draft(channel, what));
    } catch {
      return { ok: false, why: 'later' };
    }
    if (!drafted.ok && drafted.why !== 'stuck') return drafted;
    const { about, sound } = soundAbout(drafted.about, channel.startDay);
    const fits = (part: OutsidePart) => part.figures == null || partFiguresSchema.safeParse(part.figures).success;
    const whole = drafted.parts.every(fits);
    const parts = whole ? drafted.parts : drafted.parts.map((part) => (fits(part) ? part : { ...part, figures: null }));
    if (!drafted.ok) return { ...drafted, about, parts };
    if (!sound || !whole) return { ok: false, why: 'stuck', code: 'does-not-add-up', part: 'figures', ref: 'shape', about, parts };
    if (about.number === '') return { ok: false, why: 'stuck', code: 'no-number', about, parts };
    if (about.number.length > 64) return { ok: false, why: 'stuck', code: 'too-long', about, parts };
    if (drafted.needs != null) {
      const base = await repo.bySource(channel.id, drafted.needs.kind, drafted.needs.source);
      if (base === null) return { ok: false, why: 'stuck', code: 'base-missing', about, parts };
      if (base.state === 'left-out' && base.code === OUTSIDE_BEFORE_START) return { ...drafted, never: OUTSIDE_BEFORE_START };
    }
    return drafted;
  }

  const figuresOf = (drafted: Extract<Drafted, { ok: true } | { why: 'stuck' }>): OutsideFigures => ({ ...drafted.about, number: drafted.about.number.slice(0, 64) || '-', bodyHash: digestOf(drafted) });

  /** Looking for one writes nothing outside, so nobody has to press for it. */
  const goesAlone = (drafted: Extract<Drafted, { ok: true }>): boolean => drafted.byItself || drafted.lookOnly === true;

  async function relationOf(channel: OutsideChannel, drafted: Extract<Drafted, { ok: true }>): Promise<{ needsId: string | null; correctsId: string | null }> {
    const base = drafted.needs == null ? null : await repo.bySource(channel.id, drafted.needs.kind, drafted.needs.source);
    return { needsId: base?.id ?? null, correctsId: drafted.corrects === true ? (base?.id ?? null) : null };
  }

  /** Writes down a source nobody has seen. `later`: the app could not be read. */
  async function take(kind: SendKind, channel: OutsideChannel, ref: SourceRef): Promise<'made' | 'none' | 'later'> {
    const drafted = await draftOf(kind, channel, { kind: ref.kind, source: ref.source, asDay: null, id: null });
    if (!drafted.ok && drafted.why !== 'stuck') return drafted.why === 'later' ? 'later' : 'none';
    // Nothing before the start day is this channel's, but what is only looked for or only written down.
    if (drafted.about.day < channel.startDay && !(drafted.ok && (drafted.lookOnly === true || drafted.never !== undefined))) return 'none';
    return (await repo.prepare(await inputOf(channel, ref, drafted), now())).made ? 'made' : 'none';
  }

  async function inputOf(channel: OutsideChannel, ref: SourceRef, drafted: Extract<Drafted, { ok: true } | { why: 'stuck' }>): Promise<PrepareInput> {
    const stuck: OutsideStuck | null = drafted.ok ? null : stuckOf(drafted);
    return {
      channelId: channel.id,
      kind: ref.kind,
      source: ref.source,
      mark: sendMarkOf(channel.mark, ref),
      ...figuresOf(drafted),
      parts: drafted.parts,
      as: stuck ?? (drafted.ok && drafted.never !== undefined ? 'left-out' : drafted.ok && goesAlone(drafted) ? 'approved' : 'prepared'),
      ...(drafted.ok && drafted.never !== undefined ? { code: drafted.never } : {}),
      ...(drafted.ok ? await relationOf(channel, drafted) : {}),
    };
  }

  /**
   * Brings one that waits to what the app says now, and lets it go if its rule
   * does. It is as old as the moment it was read: what a person sees to
   * meanwhile is newer.
   */
  async function bring(kind: SendKind, channel: OutsideChannel, send: OutsideSend): Promise<void> {
    const read = now();
    const drafted = await draftOf(kind, channel, send);
    if (!drafted.ok) {
      if (drafted.why === 'gone') await repo.drop(send.id, 'gone', now());
      else if (drafted.why === 'stuck') await repo.stick(send.id, stuckOf(drafted), read);
      else await repo.touch(send.id, read);
      return;
    }
    // The place knew one of its accounts no more: only another one is worth a new try.
    if (send.code === 'not-matched' && drafted.never === undefined && digestOf(drafted) === send.bodyHash) return repo.touch(send.id, read);
    if (send.code === NOT_IN_FILE && drafted.never === undefined && (await stillRefused(kind, channel, send, drafted, read))) return;
    if (drafted.never !== undefined) return repo.drop(send.id, drafted.never, now());
    const to = { was: send.bodyHash, figures: figuresOf(drafted), parts: drafted.parts, ...(await relationOf(channel, drafted)) };
    const done = goesAlone(drafted)
      ? await repo.approve(send.id, channel.id, to, null, now())
      : send.state === 'prepared' && to.figures.bodyHash === send.bodyHash
        ? await repo.touch(send.id, now())
        : await repo.refresh(send.id, channel.id, to, now());
    if (done === 'row-taken') await repo.stick(send.id, { code: 'row-taken' }, now());
  }

  /**
   * One that its file did not take is written once more, for itself and into
   * no file. Refused again it stays where it is; where nobody can say (no file
   * can be made at all now), only another content is worth the next file.
   */
  async function stillRefused(kind: SendKind, channel: OutsideChannel, send: OutsideSend, drafted: Extract<Drafted, { ok: true }>, read: number): Promise<boolean> {
    const { day } = drafted.about;
    const base = drafted.needs == null ? null : await repo.bySource(channel.id, drafted.needs.kind, drafted.needs.source);
    const file = (await kind.file?.write(channel, { from: day, to: day, part: 1, madeAt: read, sends: [{ id: send.id, kind: send.kind, body: drafted.body, on: base?.number ?? null }] }).catch(() => null)) ?? null;
    const why = file?.problems[0];
    if (why !== undefined) await repo.stick(send.id, { code: NOT_IN_FILE, part: why.code, ref: why.ref }, read);
    else if (file === null && digestOf(drafted) === send.bodyHash) await repo.touch(send.id, read);
    else return false;
    return true;
  }

  /** What waited for something a person has seen to since. In portions: what is left goes on in the next run. True: there is more. */
  async function bringSeenTo(kind: SendKind, channel: OutsideChannel, token: string, over: () => boolean, unread: () => void): Promise<boolean> {
    const done = new Set<string>();
    for (;;) {
      const some = await repo.seenTo(channel.id, (await kind.seenTo?.(channel)) ?? [], SEEN_TO_AT_ONCE);
      // One that is still due after its look would be so for ever.
      if (some.every((one) => done.has(one.id))) return false;
      for (const send of some) {
        if (over()) return true;
        if (done.has(send.id)) continue;
        done.add(send.id);
        finishing.add(channel.id);
        await bring(kind, channel, send).catch(async () => {
          unread();
          await repo.touch(send.id, now());
        });
        // Somebody at the till comes in between.
        await new Promise((resolve) => setImmediate(resolve));
      }
      if (!(await repo.renewLease(channel.id, token, now(), now() + times.leaseMs))) return false;
    }
  }

  interface Run {
    kind: SendKind;
    channel: OutsideChannel;
    link: SendLink;
    token: string;
    /** Asked once a run; undefined: not yet. */
    closedUntil?: string | null;
    /** What was wrong with the place in this run. */
    trouble: string | null;
    /** Sends that changed in this run already. */
    changed: Set<string>;
    /** When the last one went. */
    sentAt: number | null;
    /** A hold was met in this run: it stands. */
    held: boolean;
  }

  /** What a refusal of a call that creates nothing means for the place. `stop`: ask nothing more in this run. */
  async function placeSaid(run: Run, refused: Refused): Promise<'stop' | 'down'> {
    if (refused.how === 'hold') {
      run.held = true;
      await repo.hold(run.channel.id, refused.hold, now());
      return 'stop';
    }
    if (refused.how === 'busy') {
      run.trouble = 'busy';
      await repo.stampChannel(run.channel.id, { notBefore: restUntil(refused.retryAfterMs) });
      return 'stop';
    }
    run.trouble = 'down';
    return 'down';
  }

  /**
   * Whether what was approved is still what would go. Settles it where it is
   * not. A person's yes never ends without a word to them.
   */
  async function rightNow(run: Pick<Run, 'kind' | 'channel' | 'token' | 'trouble' | 'changed'>, send: OutsideSend, drafted: Drafted, later: OutsideMove): Promise<Extract<Drafted, { ok: true }> | null> {
    const { kind, channel, token } = run;
    const settle = (move: OutsideMove) => repo.settle(send.id, token, 'looking', move, now());
    if (!drafted.ok) {
      if (drafted.why === 'gone') await settle(send.approvedBy === null || drafted.elsewhere === true ? { to: 'left-out', code: 'gone' } : { to: 'needs-you', code: 'changed-since' });
      else if (drafted.why === 'stuck') await settle({ to: 'needs-you', ...stuckOf(drafted) });
      else if (drafted.why === 'off') await settle({ to: 'prepared' });
      else {
        run.trouble ??= 'app';
        await settle(later);
      }
      return null;
    }
    if (drafted.never !== undefined) {
      await settle(send.approvedBy === null ? { to: 'left-out', code: drafted.never } : { to: 'needs-you', code: 'changed-since' });
      return null;
    }
    if (drafted.about.day < channel.startDay && drafted.lookOnly !== true) {
      await settle({ to: 'needs-you', code: OUTSIDE_BEFORE_START });
      return null;
    }
    if (digestOf(drafted) !== send.bodyHash) {
      if (send.approvedBy !== null && !goesAlone(drafted)) {
        // Somebody said yes and thinks it went: they are told that it did not.
        await settle({ to: 'needs-you', code: 'changed-since' });
        return null;
      }
      if (await settle({ to: 'prepared' })) {
        const again = run.changed.has(send.id) ? null : await repo.send(send.id);
        run.changed.add(send.id);
        if (again !== null) await bring(kind, channel, again);
      }
      return null;
    }
    return drafted;
  }

  /** One send, from its claim to what came of it. */
  async function one(run: Run, send: OutsideSend): Promise<'done' | 'down' | 'stop'> {
    const { kind, channel, link, token } = run;
    /** A create may be out there: nothing is decided before a look. */
    const out = send.putAt !== null;
    const settle = (from: 'looking' | 'putting', move: OutsideMove) => repo.settle(send.id, token, from, move, now());
    const later = (code: string, tried = true, wait = WAITS[Math.min(send.tries, WAITS.length - 1)]!): OutsideMove =>
      out ? { to: 'unsure', nextAt: now() + wait, code } : { to: 'approved', nextAt: now() + wait, tried, code };

    const drafted = await draftOf(kind, channel, send);
    const stillRight = () => rightNow(run, send, drafted, later('app'));
    if (!out && (await stillRight()) === null) return 'done';

    const look = (afterPut: boolean) => within(times.lookMs, (signal) => link.look(send.kind, [send.number], signal, afterPut));
    let seen = await look(out);
    /*
     * Ours is there, and nobody here knew: its create landed after the look
     * that missed it, and a later one was refused; or this is an old copy of
     * the server. Its mark says so whatever was forgotten here, so it is
     * looked at once more as what it is, and what belongs to it is finished.
     */
    if (!out && seen.ok && seen.found.some((held) => held.mark === send.mark && held.state === 'live')) seen = await look(true);
    if (!seen.ok) {
      const said = await placeSaid(run, seen);
      await settle('looking', seen.how === 'hold' ? later('hold', false, 0) : seen.how === 'busy' ? later('busy', false, 0) : later('down'));
      return said;
    }
    const verdict = judge(seen.found, send, drafted.ok ? drafted.who : null);
    if (verdict.is === 'ours') {
      await settle('looking', { to: 'sent', how: 'found', remoteId: verdict.held.id, remoteVersion: verdict.held.version, remoteUrl: verdict.held.link });
      run.sentAt = now();
      return 'done';
    }
    if (verdict.is === 'wrong') {
      // Ours, and not as we sent it: the next one would come out wrong as well.
      if (out && verdict.code === 'differs') await repo.hold(channel.id, 'stopped', now());
      await settle('looking', { to: 'needs-you', ...verdict });
      return out && verdict.code === 'differs' ? 'stop' : 'done';
    }

    // Nothing there. Of one that was asked for before, its time has passed: it did not land.
    if (out && send.puts >= PUTS_MAX) {
      await settle('looking', { to: 'needs-you', code: 'no-answer', unknown: true });
      return 'done';
    }
    const ready = await stillRight();
    if (ready === null) return 'done';
    if (ready.lookOnly === true) {
      await settle('looking', { to: 'needs-you', code: 'not-there' });
      return 'done';
    }
    if (run.closedUntil === undefined) {
      const closed = await within(times.lookMs, (signal) => link.closedUntil(signal));
      if (!closed.ok) {
        const said = await placeSaid(run, closed);
        await settle('looking', closed.how === 'unknown' ? later('down') : later(closed.how, false, 0));
        return said;
      }
      run.closedUntil = closed.day;
    }
    if (run.closedUntil !== null && send.day <= run.closedUntil) {
      await settle('looking', { to: 'closed-month' });
      return 'done';
    }
    const base = send.needsId === null ? null : await repo.send(send.needsId);

    // The last question before money moves: is the line still open, and the switch still on?
    const line = await repo.channel(channel.id);
    if (line === null || line.state !== 'open' || forPerson(line.hold)) {
      await settle('looking', later('hold', false, 0));
      return 'stop';
    }
    const may = await inTime(kind.mayPut(line, send)).catch(() => null);
    if (may === null) {
      // Not a no: the yes stands, and it is asked again.
      run.trouble ??= 'app';
      await settle('looking', later('app'));
      return 'done';
    }
    if (!may) {
      await settle('looking', { to: 'prepared' });
      return 'done';
    }

    const askedAt = now();
    // The answer may be lost as late as the call may last, and another server's clock may be ahead of this one's.
    const landed = askedAt + times.frozenMs + times.putMs + 2 * times.clockMs + Math.max(times.settleMs, link.settleMs);
    if (!(await repo.startPut(send.id, token, figuresOf(ready), askedAt, askedAt + times.claimMs, landed))) {
      // The claim ran out, or the line was held or closed in this very moment: the yes stands.
      await settle('looking', later('hold', false, 0));
      return 'stop';
    }
    if (now() - askedAt > times.frozenMs) {
      // This process stood still. Another may think it dead, so it asks for nothing.
      await settle('putting', { to: 'approved', nextAt: now(), tried: false, code: null });
      return 'stop';
    }
    /*
     * The same request until there is an answer, so a create whose answer was
     * lost is made once. After a refusal a person puts something right, and
     * that is a new one: a place may repeat its old answer to the old request.
     */
    const repeatKey = `${send.mark}-${send.bodyHash.slice(0, 24)}${send.keyTurn === 0 ? '' : `-${String(send.keyTurn)}`}`;
    const put = await within(times.putMs, (signal) =>
      link.put({ kind: send.kind, body: ready.body, on: base?.remoteId ?? null, mark: send.mark, repeatKey }, signal),
    );
    if (put.ok) {
      const { saved } = put;
      const part = saved.mark !== send.mark ? 'mark' : saved.state === 'void' ? 'state' : differenceOf(saved, send);
      if (part === null) {
        await settle('putting', { to: 'sent', how: 'put', remoteId: saved.id, remoteVersion: saved.version, remoteUrl: saved.link });
        run.sentAt = now();
        return 'done';
      }
      // Stopped first: a crash in between must not let the next one go.
      await repo.hold(channel.id, 'stopped', now());
      await settle('putting', { to: 'needs-you', code: 'differs', part, remoteId: saved.id, remoteVersion: saved.version, remoteUrl: saved.link });
      return 'stop';
    }
    switch (put.how) {
      case 'unknown':
        run.trouble = 'down';
        await settle('putting', { to: 'unsure', nextAt: landed, code: 'no-answer' });
        return 'down';
      case 'hold':
      case 'busy':
        await settle('putting', { to: 'approved', nextAt: now(), tried: false, code: put.how });
        return placeSaid(run, put);
      case 'closed':
        await settle('putting', { to: 'closed-month' });
        return 'done';
      case 'number-taken':
        // The look showed nothing under it: once more, and then a person.
        await settle('putting', send.tries + 1 >= TAKEN_MAX ? { to: 'needs-you', code: 'number-used' } : { to: 'approved', nextAt: now() + MINUTE, tried: true, code: 'number-used' });
        return 'done';
      case 'stuck':
        await settle('putting', { to: 'needs-you', code: put.code, part: put.part ?? null, ref: put.ref ?? null });
        return 'done';
    }
  }

  /** Whether this server may work for a channel at all. Holds it where not. */
  async function mayWork(kind: SendKind, channel: OutsideChannel): Promise<boolean> {
    const here = await deps.here();
    const itself = channel.instanceId === here.instanceId && channel.origin === here.origin;
    if (forPerson(channel.hold)) {
      // A pause is not a time without ticks, where this server ran on: only an old copy has something to find out after it.
      if ((channel.hold === 'paused' || channel.hold === 'stopped') && itself && !stoodStill(channel)) await repo.stampChannel(channel.id, { tickedAt: now() });
      return false;
    }
    if (!itself) {
      await repo.hold(channel.id, 'copied', now());
      return false;
    }
    return !stoodStill(channel) || lookBack(kind, channel, channel.tickedAt!);
  }

  /** Also where the last tick is still to come: the clock is wrong, and nobody can say how long it was. */
  const stoodStill = (channel: OutsideChannel): boolean => channel.tickedAt !== null && (now() - channel.tickedAt > times.gapMs || channel.tickedAt - now() > 2 * times.clockMs);

  /**
   * The line had no tick since `last`: a weekend, or this is an old copy of
   * the server. The two differ in one thing, which only the place knows: what
   * was made in this line's name meanwhile. True: nothing that is not known
   * here. The time without ticks stays on record until there is an answer, so
   * a restart in between asks again.
   */
  async function lookBack(kind: SendKind, channel: OutsideChannel, last: number): Promise<boolean> {
    const { id } = channel;
    const before = tries.get(id);
    const from = channel.awaySince === null || before === undefined || now() - before.last > times.gapTriedMs ? now() : before.from;
    tries.set(id, { from, last: now() });
    /** `gap`: there was an answer, or could have been, and it does not say. */
    const unanswered = async (trouble?: 'busy' | 'down' | 'gap'): Promise<false> => {
      if (trouble !== undefined) await repo.trouble(id, trouble, now());
      if (channel.awaySince === null || channel.awaySince > now()) await repo.stampChannel(id, { awaySince: now() });
      else if (now() - channel.awaySince >= times.gapAskMs && now() - from >= times.gapTriedMs) await repo.hold(id, 'away', now());
      return false;
    };
    // Who has to sign in again is told that. The day begins once the place can be asked.
    const held = async (hold: PassingHold): Promise<false> => {
      await repo.hold(id, hold, now());
      await repo.stampChannel(id, { awaySince: null });
      return false;
    };
    // The time this server was off is not the place's trouble.
    if (channel.awaySince === null) await repo.trouble(id, null, now());
    if (channel.notBefore > now()) return unanswered();
    const line = await lineOf(kind, channel);
    if (line === 'held') return held((await repo.channel(id))!.hold as PassingHold);
    if (line === 'down') return unanswered();
    const { link } = line;
    if (link === null) {
      if (now() - last <= times.awayMs) return true;
      await repo.hold(id, 'away', now());
      return false;
    }
    const { made } = link;
    if (made === undefined) {
      await repo.endPassingHold(id, now());
      return unanswered('gap');
    }
    const since = Math.min(last, now()) - times.gapMarginMs;
    const answer = await within(times.gapLookMs, (signal) => made(channel.mark, since, signal));
    if (!answer.ok) {
      if (answer.how === 'hold') return held(answer.hold);
      await repo.endPassingHold(id, now());
      if (answer.how === 'busy') await repo.stampChannel(id, { notBefore: restUntil(answer.retryAfterMs) });
      return unanswered(answer.how === 'busy' ? 'busy' : 'down');
    }
    await repo.endPassingHold(id, now());
    const known = await repo.askedFor(id, [...new Set(answer.found.flatMap((one) => one.mark ?? []))]);
    const strange = answer.found.find((one) => one.mark !== null && !known.has(one.mark));
    if (strange === undefined && answer.found.length >= MADE_MAX) return unanswered('gap');
    // Written down first: nothing goes on that nobody could read of later.
    await kind.lookedBack?.(channel, { since, found: strange?.number ?? null });
    tries.delete(id);
    if (strange === undefined) return true;
    await repo.hold(id, 'away', now(), strange.number);
    return false;
  }

  /** Tells what is to be told of a channel, and notes it after. */
  async function tellAll(kind: SendKind, id: string): Promise<void> {
    const told = async (news: News, note: () => Promise<void>): Promise<void> => {
      const channel = await repo.channel(id);
      if (channel === null) return;
      try {
        await kind.tell(channel, news);
      } catch {
        log('outside sends: people could not be told, again later', { channel: id, what: news.what });
        return;
      }
      await note();
    };
    const channel = await repo.channel(id);
    if (channel === null) return;
    if (channel.hold !== null && channel.holdToldAt === null) await told({ what: 'hold', hold: channel.hold, since: channel.holdSince ?? now(), about: channel.holdAbout }, () => repo.markChannelTold(id, 'hold', now()));
    if (channel.trouble !== null && channel.troubleToldAt === null && channel.troubleSince !== null && now() - channel.troubleSince >= times.slowMs) {
      await told({ what: 'slow', code: channel.trouble, since: channel.troubleSince }, () => repo.markChannelTold(id, 'trouble', now()));
    }
    const untold = await repo.untold(id, now() - times.slowMs, 500);
    for (const [what, sends] of [
      ['needs-you', untold.filter((send) => send.state === 'needs-you' || send.state === 'closed-month' || send.state === 'prepared')],
      ['no-answer', untold.filter((send) => send.state === 'unsure' || send.state === 'approved')],
      ['changed', untold.filter((send) => send.state === 'sent')],
    ] as const) {
      if (sends.length > 0) await told({ what, sends }, () => repo.markTold(sends.map((send) => send.id), now()));
    }
  }

  const queue = async (kind: string, channelId: string, next: boolean, wait = 0): Promise<void> => {
    try {
      await deps.enqueue({ kind, payload: { channelId, next }, dedupeKey: `${kind}:${channelId}${next ? ':next' : ''}`, maxAttempts: 1, priority: JOB_PRIORITY, ...(wait === 0 ? {} : { runAt: now() + wait }) });
    } catch {
      // Another server queued the same one at the same moment, or the next tick will.
      log('outside sends: a job was not queued', { channel: channelId, kind });
    }
  };

  /**
   * Whether this server's clock can be trusted with leases and waits that other
   * servers read. One that runs far ahead would take a create that is still on
   * its way for a dead one.
   */
  async function clockHolds(channelId: string): Promise<boolean> {
    const shared = (await deps.clock?.()) ?? null;
    if (shared === null || Math.abs(now() - shared) <= times.clockMs) return true;
    log('outside sends: the clocks of this server and of its database differ', { channel: channelId, byMs: now() - shared });
    await repo.trouble(channelId, 'clock', now());
    return false;
  }

  /** Channels whose run has looked again at what was seen to, and still has them: until it lets go, nobody else can begin. */
  const finishing = new Set<string>();

  /** Runs `work` as the one sender of an open channel. `wait`: for so long its turn may take to come. */
  async function asSender(channelId: string, work: (kind: SendKind, channel: OutsideChannel, token: string) => Promise<void>, wait = 0): Promise<boolean> {
    const known = await repo.channel(channelId);
    const kind = known === null ? undefined : kinds.get(known.kind);
    if (kind === undefined) return false;
    if (!(await clockHolds(channelId))) {
      await tellAll(kind, channelId);
      return false;
    }
    const token = randomUUID();
    const from = performance.now();
    while (!(await repo.takeLease(channelId, token, now(), now() + times.leaseMs))) {
      if (performance.now() - from >= wait) return false;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    try {
      const channel = await repo.channel(channelId);
      if (channel !== null) await work(kind, channel, token);
      await tellAll(kind, channelId);
    } finally {
      await repo.releaseLease(channelId, token);
      finishing.delete(channelId);
    }
    return true;
  }

  /** Opens the line. `held`, `down`: there is none to use now, and the channel says why. */
  async function lineOf(kind: SendKind, channel: OutsideChannel): Promise<{ link: SendLink | null } | 'held' | 'down'> {
    const opened = await kind.open(channel).catch((): Opened => ({ ok: false, down: true }));
    if (opened.ok) return { link: opened.link };
    if ('hold' in opened) {
      await repo.hold(channel.id, opened.hold, now());
      return 'held';
    }
    await repo.trouble(channel.id, 'busy' in opened ? 'busy' : 'down', now());
    if ('busy' in opened) await repo.stampChannel(channel.id, { notBefore: restUntil(opened.retryAfterMs) });
    return 'down';
  }

  /** The job of one channel: collect, send, tell. */
  async function runChannel(channelId: string, options: { signal?: AbortSignal; next?: boolean } = {}): Promise<void> {
    let from = now();
    /** Collecting, comparing and sending have a third each: none can starve the others. */
    const over = (thirds = 3) => options.signal?.aborted === true || now() >= from + (times.budgetMs * thirds) / 3;
    let more = false;
    let looked = false;
    await asSender(channelId, async (kind, channel, token) => {
      if (!(await mayWork(kind, channel))) return;
      from = now();
      await repo.stampChannel(channelId, { tickedAt: from, awaySince: null });
      await repo.freeDead(channelId, now());

      // What there is to send is written down even while nothing can go: the owner sees what waits.
      let readable = true;
      const unread = (): void => {
        readable = false;
        log('outside sends: the app could not be read', { channel: channelId });
      };
      try {
        let made = 0;
        for await (const ref of eachInTime(kind.collect(channel, (of, sources) => repo.fresh(channelId, of, sources)))) {
          // One that breaks must not keep back those behind it.
          const took = await take(kind, channel, ref).catch(() => 'later' as const);
          if (took === 'made') made += 1;
          else if (took === 'later') unread();
          if (!(await repo.renewLease(channelId, token, now(), now() + times.leaseMs))) break;
          if (over(1)) {
            // Cut short: the rest comes in the next run. One that got nowhere would get nowhere again.
            if (made > 0) more = options.signal?.aborted !== true;
            else unread();
            break;
          }
        }
      } catch {
        unread();
      }
      try {
        // Somebody sits there and wants to see that it was enough.
        if (await bringSeenTo(kind, channel, token, () => over(2), unread)) more = options.signal?.aborted !== true;
        looked = true;
        for (const send of await repo.waiting(channelId, APP_STUCK, now() - times.waitingMs, 100)) {
          if (over(2)) break;
          await bring(kind, channel, send).catch(unread);
        }
      } catch {
        unread();
      }
      await repo.stopOrphans(channelId, now());

      if (channel.notBefore > now()) {
        // The nightly look may have met it first, and it may last a day: what waits must not wait unseen.
        if (!readable || (await repo.hasDue(channelId, now()))) await repo.trouble(channelId, channel.trouble ?? (readable ? 'busy' : 'app'), now());
        return;
      }
      // Nothing to send and nothing wrong: the place is not asked at all, for its calls are counted.
      if (channel.hold === null && !(await repo.hasDue(channelId, now()))) return repo.trouble(channelId, readable ? null : 'app', now());
      const line = await lineOf(kind, channel);
      if (typeof line === 'string') return;
      // From here on it only sends, which may take long where there is somebody to call, and makes no file.
      if (line.link !== null) finishing.delete(channelId);
      const run: Run | null = line.link === null ? null : { kind, channel, link: line.link, token, trouble: readable ? null : 'app', changed: new Set(), sentAt: null, held: false };
      let down = 0;
      while (run !== null) {
        if (over()) {
          more ||= await repo.hasDue(channelId, now());
          break;
        }
        if (!(await repo.renewLease(channelId, token, now(), now() + times.leaseMs))) break;
        const send = await repo.claimNext(channelId, token, now(), now() + times.claimMs);
        if (send === null) break;
        const came = await one(run, send);
        if (came === 'stop') break;
        // One that never answers must not keep the others back; two in a row, and the place itself is out.
        down = came === 'down' ? down + 1 : 0;
        if (came === 'done' && run.trouble === 'down') run.trouble = null;
        if (down >= 2) {
          await repo.stampChannel(channelId, { notBefore: now() + times.restMs });
          break;
        }
      }
      // The cause is gone only when a whole run met none: a line may open well and still refuse every create.
      if (run === null || !run.held) await repo.endPassingHold(channelId, now());
      await repo.trouble(channelId, run === null ? (readable ? null : 'app') : run.trouble, now());
      if (run !== null && run.sentAt !== null) await repo.stampChannel(channelId, { sentAt: run.sentAt });
    });
    if (more) return queue(OUTSIDE_SENDS_CHANNEL_JOB, channelId, options.next !== true);
    // Seen to while this run was past it: the nudge of that found this job at work, and made none.
    const channel = !looked || options.signal?.aborted === true ? null : await repo.channel(channelId);
    if (channel !== null && (await lookingAgain(channel).catch(() => 0)) > 0) await queue(OUTSIDE_SENDS_CHANNEL_JOB, channelId, options.next !== true, times.againMs);
  }

  /**
   * How many are stuck for something a person has seen to since: they are
   * looked at again right now. Not nought before whoever did it here is done,
   * so whoever waits for nought finds the channel free.
   */
  async function lookingAgain(channel: OutsideChannel): Promise<number> {
    if (channel.state !== 'open' || forPerson(channel.hold)) return 0;
    const held = finishing.has(channel.id);
    const left = await repo.countSeenTo(channel.id, (await kinds.get(channel.kind)?.seenTo?.(channel)) ?? []);
    return left > 0 ? left : held || finishing.has(channel.id) ? 1 : 0;
  }

  /**
   * Makes the files of these days: one for each group of kinds, bases first.
   * One of these days that nobody has given away is taken back before, so
   * asked again it holds what is true now. Nothing leaves this server, so there
   * is nothing to look for: a file and what stands in it are kept together, or
   * neither is.
   */
  async function makeFiles(channelId: string, span: { from: string; to: string }, by: string): Promise<FilesMade> {
    const files: string[] = [];
    let left = 0;
    const end: { why: Extract<FilesMade, { ok: false }>['why'] } = { why: 'busy' };
    const books = booksRepo(deps.meta);
    await asSender(channelId, async (kind, channel, token) => {
      end.why = 'held';
      if (kind.file === undefined || !(await mayWork(kind, channel))) return;
      const line = await lineOf(kind, channel);
      if (typeof line === 'string' || line.link !== null) return void (end.why = line === 'down' ? 'down' : 'held');
      await repo.freeDead(channelId, now());
      const groups = await kind.file.groups(channel);
      if (groups === null) return void (end.why = 'broken');
      end.why = 'nothing';
      const made = (await books.files(channelId)).filter((one) => one.fromDay <= span.to && one.toDay >= span.from);
      const before: FileTakenBack[] = [];
      for (const one of made) {
        const was = one.handedAt === null ? await repo.unfile(one.id, now()) : null;
        if (was !== null) before.push(was);
      }
      try {
        await fillFiles(kind, channel, token, groups, made);
      } catch (error) {
        end.why = 'broken';
        throw error;
      } finally {
        // One whose place no new file took stands again as it was: a try that fails costs nobody the file they had.
        if (end.why !== 'nothing') for (const was of before) await repo.refile(was, now()).catch(() => false);
      }
      if (files.length > 0) await repo.stampChannel(channelId, { sentAt: now() });
    }, times.turnMs);
    return end.why === 'nothing' && files.length > 0 ? { ok: true, files, left } : { ok: false, why: end.why, files, left };

    async function fillFiles(kind: SendKind, channel: OutsideChannel, token: string, groups: readonly (readonly string[])[], made: Awaited<ReturnType<typeof books.files>>): Promise<void> {
      const fileOf = kind.file!;
      const run = { kind, channel, token, trouble: null, changed: new Set<string>() };
      for (const group of groups) {
        /** Claimed, and right as they are. A base before what hangs on it: one that needs another waits until that one has gone. */
        const ready: FileWish['sends'][number][] = [];
        const back = (id: string, move: OutsideMove) => repo.settle(id, token, 'looking', move, now());
        const again: OutsideMove = { to: 'approved', nextAt: now(), tried: false, code: null };
        for (const wanted of await repo.forFile(channelId, group, span.from, span.to)) {
          if (!(await repo.renewLease(channelId, token, now(), now() + times.leaseMs))) return void (end.why = 'busy');
          const base = wanted.needsId === null ? null : await repo.send(wanted.needsId);
          const beside = base !== null && ready.some((one) => one.id === base.id);
          // Twice: one that goes by itself is brought to what its rows say now, and is right the second time.
          let send: OutsideSend | null = null;
          let drafted: Extract<Drafted, { ok: true }> | null = null;
          for (let tried = 0; tried < 2 && drafted === null; tried += 1) {
            send = await repo.claimForFile(wanted.id, token, now(), now() + FILE_CLAIM_MS, beside);
            if (send === null) break;
            drafted = await rightNow(run, send, await draftOf(kind, channel, send), again);
          }
          if (send === null || drafted === null) {
            left += 1;
            continue;
          }
          // A file answers no question, so what is only looked for is for a person.
          if (drafted.lookOnly === true) await back(send.id, { to: 'needs-you', code: 'not-there' });
          else if (!(await inTime(kind.mayPut(channel, send)).catch(() => false))) await back(send.id, { to: 'prepared' });
          else {
            ready.push({ id: send.id, kind: send.kind, body: drafted.body, on: base?.number ?? null });
            continue;
          }
          left += 1;
        }
        /** What cannot be written is named and taken out, and what hangs on it waits. */
        let some = ready;
        while (some.length > 0) {
          const part = 1 + Math.max(0, ...made.filter((one) => one.handedAt !== null && one.kinds === group.join(',')).map((one) => one.part));
          const file = await fileOf.write(channel, { ...span, part, madeAt: now(), sends: some });
          if (file === null) {
            for (const one of some) await back(one.id, again);
            left += some.length;
            end.why = 'broken';
            break;
          }
          if (file.problems.length === 0) {
            const { service, name, bytes, lines, notes = [] } = file;
            const id = await repo.intoFile({ channelId, service, name, fromDay: span.from, toDay: span.to, kinds: group.join(','), part, bytes, lineCount: lines, notes, madeBy: by }, file.placed, token, now());
            if (id === null) {
              for (const one of some) await back(one.id, again);
              left += some.length;
              end.why = 'busy';
              break;
            }
            files.push(id);
            break;
          }
          const wrong = new Set(file.problems.map((one) => one.id));
          for (const one of file.problems) await back(one.id, { to: 'needs-you', code: NOT_IN_FILE, part: one.code, ref: one.ref });
          const rest: typeof some = [];
          for (const one of some) {
            if (wrong.has(one.id)) continue;
            const needs = (await repo.send(one.id))?.needsId ?? null;
            if (needs !== null && wrong.has(needs)) {
              wrong.add(one.id);
              await back(one.id, again);
            } else rest.push(one);
          }
          left += some.length - rest.length;
          some = rest;
        }
        if (end.why !== 'nothing') return;
      }
    }
  }

  /** The nightly look at what was sent: read only, and what it sees is told. */
  async function runLook(channelId: string, options: { signal?: AbortSignal; next?: boolean } = {}): Promise<void> {
    const until = now() + times.budgetMs;
    const since = now() - times.lookBackMs;
    let more = false;
    await asSender(channelId, async (kind, channel, token) => {
      // A copy asks nothing in the other's name. A line that was only stopped is still looked at.
      if (channel.hold !== null && channel.hold !== 'stopped' && channel.hold !== 'paused') return;
      if (channel.notBefore > now()) return;
      const here = await deps.here();
      if (channel.instanceId !== here.instanceId || channel.origin !== here.origin) return;
      // It may be an old copy: the sender finds that out first.
      if (channel.hold === null && stoodStill(channel)) return;
      /** Kept apart from the sender's trouble, which every run without one clears: nobody would ever hear of this. */
      const blind = async (): Promise<void> => {
        const last = channel.lookedAt ?? channel.createdAt;
        if (channel.lookToldAt !== null || now() - last < times.blindMs) return;
        try {
          await kind.tell(channel, { what: 'slow', code: 'look', since: last });
          await repo.markChannelTold(channelId, 'look', now());
        } catch {
          log('outside sends: people could not be told, again later', { channel: channelId, what: 'look' });
        }
      };
      const line = await lineOf(kind, channel);
      if (typeof line === 'string') return blind();
      const { link } = line;
      if (link === null) {
        // Nobody can be asked what is in a file. What the app says now is looked at all the same.
        for (;;) {
          if (options.signal?.aborted === true || now() >= until || !(await repo.renewLease(channelId, token, now(), now() + times.leaseMs))) return;
          const never = await repo.neverLooked(channelId, since, now(), LOOK_HERE);
          const some = never.length > 0 ? never : await repo.lookedBefore(channelId, since, now() - times.lookEveryMs, LOOK_HERE);
          if (some.length === 0) {
            await longAgo(kind, channel, token);
            return repo.stampChannel(channelId, { lookedAt: now() });
          }
          for (const send of some) await lookHere(kind, channel, send);
        }
      }
      for (;;) {
        if (options.signal?.aborted === true || now() >= until) {
          more = options.signal?.aborted !== true;
          return;
        }
        if (!(await repo.renewLease(channelId, token, now(), now() + times.leaseMs))) return;
        const first = await repo.neverLooked(channelId, since, now() - times.lookAfterMs, link.batch);
        const some = first.length > 0 ? first : await repo.lookedBefore(channelId, since, now() - times.lookEveryMs, link.batch);
        if (some.length === 0) {
          await longAgo(kind, channel, token);
          return repo.stampChannel(channelId, { lookedAt: now() });
        }
        const sends = some.filter((send) => send.kind === some[0]!.kind);
        const byNumber = first.length > 0;
        const of = sends[0]!.kind;
        const answer = await within(times.lookMs, (signal) => (byNumber ? link.look(of, [...new Set(sends.map((send) => send.number))], signal) : link.read(of, sends.map((send) => send.remoteId!), signal)));
        if (!answer.ok) {
          // No hold for it: the line opened, and whether a create is refused is the sender's to find out.
          if (answer.how === 'busy') await repo.stampChannel(channelId, { notBefore: restUntil(answer.retryAfterMs) });
          return blind();
        }
        for (const send of sends) {
          const there = changeThere(send, answer.found, byNumber);
          // One that somebody has seen is right as it is. What the app says of it is looked at all the same.
          const fresh = there !== null && there.as !== send.driftSeen ? there.drift : null;
          const drift = fresh ?? (kind.changedHere !== undefined && (await inTime(kind.changedHere(channel, send)).catch(() => false)) ? ('app' as const) : null);
          await repo.looked(send.id, drift, now(), { as: there?.as ?? null, url: answer.found.find((one) => one.id === send.remoteId)?.link });
        }
      }
    });
    if (more) await queue(OUTSIDE_SENDS_LOOK_JOB, channelId, options.next !== true);

    /** What the app says now of one that went. No answer changes nothing: what is known of it stands. */
    async function lookHere(kind: SendKind, channel: OutsideChannel, send: OutsideSend): Promise<void> {
      const changed = kind.changedHere === undefined ? false : await inTime(kind.changedHere(channel, send)).catch(() => null);
      const other = send.drift === 'app' ? null : send.drift;
      await repo.looked(send.id, changed === null ? send.drift : (other ?? (changed ? 'app' : null)), now());
    }

    /** What went before that: nobody outside is asked any more, but a sale changed after half a year is still a changed sale. Once a week each. */
    async function longAgo(kind: SendKind, channel: OutsideChannel, token: string): Promise<void> {
      if (kind.changedHere === undefined) return;
      while (options.signal?.aborted !== true && now() < until && (await repo.renewLease(channel.id, token, now(), now() + times.leaseMs))) {
        const some = await repo.longAgo(channel.id, now() - LONG_AGO_MS, since, now() - LONG_AGO_EVERY_MS, LOOK_HERE);
        if (some.length === 0) return;
        for (const send of some) await lookHere(kind, channel, send);
      }
    }
  }

  /** What the place shows that was not sent. `as` is the same for the same change, so one that somebody has seen is known again. */
  function changeThere(send: OutsideSend, found: readonly HeldOutside[], byNumber: boolean): { drift: OutsideDrift; as: string } | null {
    const of = (drift: OutsideDrift, what: unknown = null) => ({ drift, as: `${drift}:${sha(stable(what)).slice(0, 24)}` });
    const held = found.find((one) => one.id === send.remoteId);
    // Its number may have been changed there: gone only if its id says so too, which the next night asks.
    if (held === undefined) return byNumber ? of('changed') : of('gone');
    if (held.state === 'void') return of('void');
    const twins = found.filter((one) => one.id !== held.id && one.number === send.number && one.state === 'live' && (one.mark === send.mark || (one.mark === null && differenceOf(one, send) === null)));
    if (byNumber && twins.length > 0) return of('twice', twins.map((one) => one.id).sort());
    // A person said that one with other figures is this one.
    if (send.how !== 'hand' && differenceOf(held, send) !== null) return of('changed', [held.number, held.day, held.currency, held.total, held.tax]);
    // A double stays one until a person has seen to it: by id it cannot be seen.
    const double = [send.driftAs, send.driftSeen].find((one) => one?.startsWith('twice:') === true) ?? (send.drift === 'twice' ? 'twice:' : null);
    return !byNumber && double != null ? { drift: 'twice', as: double } : null;
  }

  return {
    repo,
    runChannel,
    runLook,
    makeFiles,

    /** Every ten minutes: one job for each open channel. */
    async tick(): Promise<void> {
      for (const channel of await repo.openChannels()) if (kinds.has(channel.kind)) await queue(OUTSIDE_SENDS_CHANNEL_JOB, channel.id, false);
    },

    /** Every hour: a look for each channel that had none for a day. */
    async lookTick(): Promise<void> {
      for (const channel of await repo.openChannels()) {
        if (kinds.has(channel.kind) && (channel.lookedAt === null || now() - channel.lookedAt >= times.lookEveryMs)) await queue(OUTSIDE_SENDS_LOOK_JOB, channel.id, false);
      }
    },

    /** Something a person did may let a send go: looked at now, not at the next tick. */
    nudge: (channelId: string): Promise<void> => queue(OUTSIDE_SENDS_CHANNEL_JOB, channelId, false),

    lookingAgain,

    /** What a send would be right now, and the digest a yes must name. */
    async preview(sendId: string, asDay?: string | null): Promise<{ send: OutsideSend; drafted: Drafted; seen: string | null } | null> {
      const send = await repo.send(sendId);
      const channel = send === null ? null : await repo.channel(send.channelId);
      const kind = channel === null ? undefined : kinds.get(channel.kind);
      if (send === null || channel === null || kind === undefined) return null;
      const drafted = await draftOf(kind, channel, { ...send, asDay: asDay === undefined ? send.asDay : asDay });
      return { send, drafted, seen: drafted.ok || drafted.why === 'stuck' ? digestOf(drafted) : null };
    },

    /**
     * A person says yes to what they saw. `changed`: it is something else by
     * now, and they must look again.
     */
    async approve(sendId: string, seen: string, by: string, asDay?: string | null): Promise<'done' | 'changed' | 'stuck' | 'off' | 'before-start' | 'moved-on' | 'row-taken'> {
      const send = await repo.send(sendId);
      const channel = send === null ? null : await repo.channel(send.channelId);
      const kind = channel === null ? undefined : kinds.get(channel.kind);
      if (send === null || channel === null || kind === undefined) return 'moved-on';
      const day = asDay === undefined ? send.asDay : asDay;
      const drafted = await draftOf(kind, channel, { ...send, asDay: day });
      if (!drafted.ok || drafted.never !== undefined) return !drafted.ok && drafted.why === 'off' ? 'off' : 'stuck';
      if (digestOf(drafted) !== seen) return 'changed';
      if (drafted.about.day < channel.startDay && drafted.lookOnly !== true) return 'before-start';
      const done = await repo.approve(sendId, channel.id, { was: send.bodyHash, figures: figuresOf(drafted), parts: drafted.parts, ...(await relationOf(channel, drafted)) }, by, now(), day);
      if (done === 'done') await queue(OUTSIDE_SENDS_CHANNEL_JOB, channel.id, false);
      return done;
    },

    /** Never goes, by a person's word. One older than the start takes its payments along. */
    async leaveOut(sendId: string, reason: string, by: string): Promise<boolean> {
      const send = await repo.send(sendId);
      const channel = send === null ? null : await repo.channel(send.channelId);
      if (send === null || channel === null) return false;
      const kind = kinds.get(channel.kind);
      const drafted = kind?.leftAsItIs?.(send) === true ? await draftOf(kind, channel, send) : null;
      // It is written down as it is in this moment. Where that cannot be read, as it was.
      const is = drafted !== null && (drafted.ok || drafted.why === 'stuck') && drafted.parts.length > 0 ? { figures: figuresOf(drafted), parts: drafted.parts } : undefined;
      return repo.leaveOut(sendId, reason, by, now(), send.day < channel.startDay ? OUTSIDE_BEFORE_START : undefined, is);
    },

    /**
     * Lets a send go on without some of its rows. Each of them gets a record
     * of its own that is left out, and can be put back and sent alone.
     * `cannot`: a row that is not in it, or that is nothing without the others.
     */
    async without(sendId: string, rows: readonly SendRow[], reason: string, by: string): Promise<'done' | 'moved-on' | 'row-taken' | 'cannot'> {
      const send = await repo.send(sendId);
      const channel = send === null ? null : await repo.channel(send.channelId);
      const kind = channel === null ? undefined : kinds.get(channel.kind);
      if (send === null || channel === null || kind === undefined) return 'moved-on';
      if (!['prepared', 'needs-you', 'closed-month'].includes(send.state)) return 'moved-on';
      // What stands in it now, which may be more than when it was written down.
      const day = await draftOf(kind, channel, send);
      if (!day.ok && day.why !== 'stuck') return day.why === 'off' ? 'moved-on' : 'cannot';
      const held = day.parts;
      const same = (a: SendRow, b: SendRow) => a.connectionId === b.connectionId && a.tableName === b.tableName && a.rowKey === b.rowKey;
      const apart: PrepareInput[] = [];
      const gone = new Set<string>();
      for (const row of rows) {
        const ref = held.some((part) => same(part, row)) ? ((await kind.apart?.(channel, send, row)) ?? null) : null;
        if (ref === null || (ref.kind === send.kind && ref.source === send.source)) return 'cannot';
        // Two rows of one order go out together, once.
        if (gone.has(`${ref.kind} ${ref.source}`)) continue;
        gone.add(`${ref.kind} ${ref.source}`);
        // Its figures while it still stands in this send: those are what is taken out.
        const drafted = await draftOf(kind, channel, { ...ref, asDay: null, id: send.id });
        // It must hold the row it is about, or another send could book it.
        if ((!drafted.ok && drafted.why !== 'stuck') || !drafted.parts.some((part) => same(part, row))) return 'cannot';
        apart.push(await inputOf(channel, ref, drafted));
      }
      if (apart.length === 0) return 'cannot';
      const done = await repo.setApart(sendId, send.bodyHash, apart, reason, by, now());
      const again = done === 'done' ? await repo.send(sendId) : null;
      if (again !== null) await bring(kind, channel, again);
      return done;
    },
  };
}
export type OutsideSends = ReturnType<typeof createOutsideSends>;
