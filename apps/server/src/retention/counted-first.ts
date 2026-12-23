// SPDX-License-Identifier: MIT
/**
 * COUNTED FIRST, DELETED LATER. A row of a record class goes for good in one
 * of two ways, and in no other:
 *
 *  - IN THE ORDINARY WAY: it fell due since the class was last gone over, day
 *    by day, under a class and a period that have stood for a week. It goes
 *    that night, without a word. With `keep.while` only as long as they are few
 *    ({@link tooMany}).
 *  - IT WAS SAID: somebody was told of it {@link WAIT_DAYS} days ahead, and the
 *    day has come.
 *
 * Whatever else is due should have gone earlier: an earlier version could not
 * delete it, somebody shortened the period, a file of old rows was read in, a
 * script ended everybody's membership on a day long past, the bill that needed
 * it was deleted. It is counted and said, and waits its week.
 *
 * ── WHAT WAS SAID IS WRITTEN DOWN, ROW BY ROW ({@link saidRow}) ────────────
 * A count alone could not tell the hundred rows somebody was told of from the
 * four hundred that turned up since: either all would go, or the day would
 * have to move, for ever if something turns up every week. So:
 *
 *  - The day of what was said never moves, and nothing that came later goes
 *    with it.
 *  - What came later is said next, once that day has come: one announcement at
 *    a time, so at most one notice a week for each class.
 *  - A row that was said and could not go (on hold, or the database refused it)
 *    stays said: it goes as soon as it can, and nobody is told twice.
 *
 * ── WHAT "ORDINARY" ASKS ───────────────────────────────────────────────────
 * {@link Look}: `free`, whether the class, as it is written, and its period
 * have stood for a week; and `seen`, the day up to which rows were due when it
 * was last gone over whole. A night that failed or did not run moves neither:
 * what fell due meanwhile did so day by day and still goes, but not what has
 * been due for longer than a week. A row that waited for another counts by its
 * own date: when it comes free it is said first. With `keep.while` a row's day
 * is the later of its own date and the day the last thing that held its person
 * ended.
 *
 * The days are there for a person to act: it is on Record keeping with the
 * count, one line in the audit log, and a notice to whoever may change the
 * period (not for {@link FEW} rows or fewer, unless the class or its period is
 * new). Doing nothing lets it go on, or the promise would wait for a click
 * nobody makes.
 *
 * ── A CLASS ONE NIGHT IS TOO SHORT FOR ─────────────────────────────────────
 * It is gone over in parts: where a night stopped is kept ({@link Swept}), and
 * the next goes on there. `seen` moves once all of it was gone over, to the day
 * the first of those nights went by. What is said ahead is counted in parts as
 * well, with a place of its own, and each part is said as it is found.
 */
import { createHash } from 'node:crypto';

import type { RecordClass } from '@adminium/manifest';
import { auditRepo, importsRepo, recordsSaidRepo, SAID_AT_ONCE, settingsRepo, type MetaDb, type RecordClassStart } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotifyOptions } from '../notifications/notify.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import type { Pace } from './pace.js';
import { cutoffDay, type Period } from './period.js';

export const WAIT_DAYS = 7;
/** So few rows are on Record keeping, and nobody is written to about them. */
export const FEW = 5;
export const COUNTED_NOTICE = 'privacy.records-counted';

/**
 * More than a tenth of a class with `keep.while` in one night, and more than {@link FEW}: a script that ended
 * everybody's membership by a slip looks like this thirty days later, when all they wrote falls due on one day. The
 * dates of other classes' rows are their own, and a busy day is a busy day.
 */
export const tooMany = (rows: number, of: number): boolean => rows > Math.max(FEW, Math.floor(of / 10));
export const RECORDS_PAGE = '/studio/privacy/records';
const SETTING = 'retention.recordClassStarts';
const DAY_MS = 86_400_000;

export const dayOn = (at: number, days = 0): string => new Date(at + days * DAY_MS).toISOString().slice(0, 10);

/** What a go-ahead was given for: this install, this class as it is written, this period. */
export function printOf(installId: string, entry: RecordClass, period: Period): string {
  return createHash('sha256')
    .update(JSON.stringify([installId, entry.tables, entry.person ?? null, entry.keep.from, entry.keep.while ?? null, entry.then, entry.empties ?? null, period.n, period.unit]))
    .digest('base64url');
}

/** What Record keeping shows of the rows a class will let go on a day still to come; null when none are. */
export async function waitingUntil(meta: MetaDb, name: string, print: string, at: number): Promise<{ from: string; rows: number; why: RecordClassStart['why']; of: { table: string; rows: number }[] } | null> {
  const kept = (await settingsRepo(meta).get(SETTING))[name];
  return kept === undefined || kept.print !== print || dayOn(at) >= kept.from || kept.rows === 0 ? null : { from: kept.from, rows: kept.rows, why: kept.why, of: kept.of ?? [] };
}

export interface CountedClass {
  /** `<connection>/<app>/<class>`. */
  name: string;
  print: string;
  connectionId: string;
  app: string;
  entry: RecordClass;
  period: Period;
  /** The database's tables it is worked out from, its own among them. */
  tables: readonly string[];
  /** Neither the app nor the period was touched for a week, as far as the server can tell. */
  stands: boolean;
  /** A table's name in a language, as the app says it. */
  tableName: (tableId: string, language: string) => string;
}

export interface Counted {
  rows: number;
  /** By table, as the database names it. */
  of: { table: string; rows: number }[];
}

export type Starts = Readonly<Record<string, RecordClassStart>>;
export const startsNow = (meta: MetaDb): Promise<Starts> => settingsRepo(meta).get(SETTING);

type Known = RecordClassStart & { free: string; seen: string };
/** What is remembered, if it is about this class and this period. Remembered of a day still to come, it was a clock that was wrong. */
const known = (start: RecordClassStart | undefined, print: string, at: number): Known | null =>
  start !== undefined && start.print === print && start.free !== undefined && start.seen !== undefined && start.since <= at + DAY_MS ? (start as Known) : null;

/** The day from which what falls due goes the same night, for a class nothing is remembered of. */
function freeFrom(start: RecordClassStart | undefined, print: string, stands: boolean, at: number): string {
  // An earlier version went over it, and its week was over: only these had one.
  const before = start === undefined || (start.print === print && start.free === undefined && dayOn(at) >= start.from);
  return stands && before ? dayOn(at) : dayOn(at, WAIT_DAYS);
}

/** Whether what falls due in a class goes the same night. A class it is not true of is still as long as it was: nothing goes because of its new period. */
export function isFree(starts: Starts, one: Pick<CountedClass, 'name' | 'print' | 'stands'>, at: number): boolean {
  const start = starts[one.name];
  return dayOn(at) >= (known(start, one.print, at)?.free ?? freeFrom(start, one.print, one.stands, at));
}

/** What one night starts from. */
export interface Look {
  today: string;
  /** Rows due before today go by this day. */
  cutoff: string;
  /** Whether what falls due goes the same night. */
  free: boolean;
  /** Nothing was known of the class as it is now. */
  fresh: boolean;
  /** Rows dated before this day should have gone before: they go only if they were said. */
  seen: string;
  /** Whether something may be said now: nothing said before is still waiting for its day. */
  mayTell: boolean;
  /** Where the last night stopped, if it came to no end. */
  swept: Swept | null;
  /** And where counting what is said did. */
  told: Place | null;
}

/** Where a pass over a class stopped, or starts: behind this row of this table. */
export type Place = NonNullable<RecordClassStart['told']>;
export type Swept = NonNullable<RecordClassStart['swept']>;

const saveStart = async (meta: MetaDb, name: string, next: RecordClassStart, at: number): Promise<void> => {
  const settings = settingsRepo(meta);
  await settings.set(SETTING, { ...(await settings.get(SETTING)), [name]: next }, { updatedBy: null, at });
};

/** Looks at a class for the night. One that was changed, or never seen, starts anew: what was said of it as it was is forgotten. */
export async function lookAt(meta: MetaDb, one: CountedClass, pace: Pace, at: number): Promise<Look> {
  const start = (await startsNow(meta))[one.name];
  const cutoffAt = (moment: number): string => cutoffDay(moment, one.period.n, one.period.unit);
  const was = known(start, one.print, at);
  if (was === null) await forgetSaid(meta, one.name, pace);
  const now: Known = was ?? { print: one.print, since: at, free: freeFrom(start, one.print, one.stands, at), seen: cutoffAt(at - DAY_MS), from: '', rows: 0, why: 'new' };
  await saveStart(meta, one.name, { ...now, since: at }, at);
  const today = dayOn(at);
  const oldest = cutoffAt(at - WAIT_DAYS * DAY_MS);
  return { today, cutoff: cutoffAt(at), free: today >= now.free, fresh: was === null, seen: now.seen > oldest ? now.seen : oldest, mayTell: today >= now.from, swept: now.swept ?? null, told: now.told ?? null };
}

/** The class was gone over whole: what is due from here on fell due since the night that began it. */
export async function wasSeen(meta: MetaDb, name: string, look: Look, at: number): Promise<void> {
  const start = (await startsNow(meta))[name];
  const seen = look.swept?.seen ?? look.cutoff;
  if (start !== undefined && (start.seen !== seen || start.swept !== undefined)) await saveStart(meta, name, { ...start, seen, swept: undefined }, at);
}

/** Where the next night goes on; null: at the first row. */
export async function stoppedAt(meta: MetaDb, name: string, where: { swept: Swept | null } | { told: Place | null }, at: number): Promise<void> {
  const start = (await startsNow(meta))[name];
  if (start !== undefined) await saveStart(meta, name, { ...start, ...('swept' in where ? { swept: where.swept ?? undefined } : { told: where.told ?? undefined }) }, at);
}

/**
 * Somebody changed how long a class keeps its rows. Whatever the period is by the next night, even the one it was, it
 * starts its week: rows that a longer period kept until a moment ago are due under a shorter one.
 */
export const periodTouched = (meta: MetaDb, name: string, at: number): Promise<void> => saveStart(meta, name, { print: '', since: at, from: '', rows: 0, why: 'new' }, at);

type Telling = { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined };

/** Says that these rows go in a week: `lines` as they are written down, `counted` as a person reads it. */
export async function sayAhead(deps: Telling, one: CountedClass, look: Look, counted: Counted, lines: readonly string[], pace: Pace, at: number): Promise<void> {
  const start = (await startsNow(deps.meta))[one.name]!;
  const from = dayOn(at, WAIT_DAYS);
  const why = look.fresh || !look.free ? 'new' : (await importsRepo(deps.meta).touchedSince(one.connectionId, one.tables, at - WAIT_DAYS * DAY_MS)) ? 'import' : 'many';
  // First that it is said, then of which rows: stopped in between, those left out are said again, and none goes unsaid.
  await saveStart(deps.meta, one.name, { ...start, from, rows: counted.rows, why, of: counted.of }, at);
  const said = recordsSaidRepo(deps.meta);
  for (let next = 0; next < lines.length; next += SAID_AT_ONCE) {
    const began = Date.now();
    await said.add(one.name, lines.slice(next, next + SAID_AT_ONCE), from);
    await pace.rest(Date.now() - began);
  }
  await auditRepo(deps.meta).append(
    { actorKind: 'system', actorId: null, actorLabel: 'system', category: 'data', action: 'privacy.records.counted', connectionId: one.connectionId, entity: null, changes: { after: { app: one.app, class: one.entry.key, then: one.entry.then, rows: counted.rows, from, why, ...(counted.of.length === 0 ? {} : { tables: tablesOf(counted.of) }) } } },
    at,
  );
  if (why === 'new' || counted.rows > FEW) await tell(deps, one, counted, from, at);
}

/** Forgets what was said of a class. */
async function forgetSaid(meta: MetaDb, name: string, pace: Pace): Promise<void> {
  const said = recordsSaidRepo(meta);
  for (;;) {
    const began = Date.now();
    if ((await said.drop(await said.page(name, null))) === 0) return;
    await pace.rest(Date.now() - began);
  }
}

/** After a class was gone over whole: what was said for a day that has come is done with, but for the rows (`left`) that are still due and could not go. */
export async function saidIsDone(meta: MetaDb, name: string, look: Look, left: ReadonlySet<string>, pace: Pace): Promise<void> {
  const said = recordsSaidRepo(meta);
  for (let after: string | null = null; ; ) {
    const began = Date.now();
    const page = await said.page(name, after, look.today);
    if (page.length === 0) return;
    after = page.at(-1)!;
    await said.drop(page.filter((id) => !left.has(id)));
    await pace.rest(Date.now() - began);
  }
}

/** Forgets what was said of classes that are not there any more. */
export async function forgetOthers(meta: MetaDb, names: readonly string[], pace: Pace): Promise<void> {
  const said = recordsSaidRepo(meta);
  for (;;) {
    const began = Date.now();
    if ((await said.drop(await said.ofOthers(names))) === 0) return;
    await pace.rest(Date.now() - began);
  }
}

/** Rows by table for the audit log: each table by its bare name. */
export const tablesOf = (of: Iterable<{ table: string; rows: number }>): Record<string, number> => Object.fromEntries([...of].map((one) => [one.table.slice(one.table.lastIndexOf('.') + 1), one.rows]));

/** Tells whoever may change the period. A notice that cannot be written keeps nothing from waiting. */
async function tell(deps: Telling, one: CountedClass, counted: Counted, from: string, at: number): Promise<void> {
  try {
    for (const userId of await holdersOf(deps.meta, PERMISSIONS.privacyManage)) {
      const i18n = await translatorFor(deps.meta, userId);
      const label = one.entry.label as Readonly<Record<string, string>>;
      const values = {
        name: label[i18n.language] ?? label['en-US'] ?? one.entry.key,
        count: counted.rows,
        day: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${from}T00:00:00Z`)),
      };
      const number = new Intl.NumberFormat(i18n.language);
      const tables = counted.of.filter((of) => of.rows > 0).map((of) => `${one.tableName(of.table, i18n.language)}: ${number.format(of.rows)}`);
      const late = { ...values, named: tables.length > 0 ? 'yes' : 'no', tables: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(tables), then: one.entry.then };
      const [title, body] =
        one.entry.keep.while === undefined
          ? [
              i18n.t('email:recordClass.countedLateTitle', { defaultValue: '{name}: more rows than usual are due on {day}', ...late }),
              i18n.t('email:recordClass.countedLateBody', {
                defaultValue:
                  'On {day}, {count, plural, one {# row is} other {# rows are}} past the time you keep them{named, select, yes { ({tables})} other {}}. That is more than on other days, so they do not go before then. On that day {then, select, empty {their personal fields are emptied} other {they are deleted}} for good. If that is wrong, keep them longer or place a hold under Record keeping before then.',
                ...late,
              }),
            ]
          : [
              i18n.t('email:recordClass.countedTitle', { defaultValue: '{name}: rows will be deleted from {day}', ...values }),
              i18n.t('email:recordClass.countedBody', {
                defaultValue:
                  '{count, plural, one {# row is} other {# rows are}} about people who have nothing left, as far as your data says. From {day} they are deleted for good, with no copy. If that is wrong, bring in what is missing or keep them longer under Record keeping before then.',
                ...values,
              }),
            ];
      await notify(deps.meta, { userId, kind: COUNTED_NOTICE, title, body, actionUrl: RECORDS_PAGE }, { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) });
    }
  } catch (error) {
    deps.log?.warn({ err: error, class: one.name }, 'retention sweep: nobody could be told what a record class will delete');
  }
}
