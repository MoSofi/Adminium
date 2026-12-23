// SPDX-License-Identifier: MIT
/**
 * COUNTED FIRST, DELETED LATER: what goes for good is said a week before it
 * goes, whenever that is more than a day's worth. A night then only COUNTS,
 * deletes nothing, and says from which day it will ({@link WAIT_DAYS} on).
 *
 * ── A CLASS WITH `keep.while` ({@link mayGoTonight}) ───────────────────────
 * Who has nothing left is worked out from other tables, which may not be whole
 * yet: a business that has just moved in and brings its memberships on
 * Thursday, a file read in wrong, a script that ended everybody's. So:
 *
 *  - `new`: the first night of this install, or since the class or its period
 *    was changed. Not each update: a business that updates every week would
 *    never see a row go.
 *  - `import`: a file was read into one of the tables it is worked out from,
 *    and more rows would go than were said before it.
 *  - `many`: more than was said, by over a tenth of the class's rows and more
 *    than {@link FEW}, over any seven days, so that a mistake does not go in
 *    small portions either.
 *
 * ── EVERY OTHER CLASS ({@link lateRowsMayGo}) ──────────────────────────────
 * Each row goes by a day written on it, so what falls due day by day goes that
 * night, without a word. What is counted first is LATE ROWS: due before the
 * last look at the class, and still there. They are there because an earlier
 * version could not delete them, because somebody shortened the period, or
 * because old rows were brought in. The first look at a class asks for rows
 * due two days ago already.
 *
 *  - The first look, and one after the class was changed: over {@link FEW} late
 *    rows wait. After the period was changed, any late row does.
 *  - From then on: late rows beyond what was said, by the measure of `many`
 *    above, or over {@link FEW} of them after a file was read in.
 *
 * What is said is what goes on the day named: everything due by then.
 *
 * The days are there for a person to act: it is on Record keeping with the
 * count, one line in the audit log, and a notice to whoever may change the
 * period. Doing nothing lets it go on, or the promise would wait for a click
 * nobody makes. The count is remembered as a setting of this server.
 */
import { createHash } from 'node:crypto';

import type { RecordClass } from '@adminium/manifest';
import { auditRepo, importsRepo, settingsRepo, type MetaDb, type RecordClassStart } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotifyOptions } from '../notifications/notify.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import { cutoffDay, type Period } from './period.js';

export const WAIT_DAYS = 7;
/** So few rows in a week are no surprise, whatever the share. */
export const FEW = 5;
export const COUNTED_NOTICE = 'privacy.records-counted';
export const RECORDS_PAGE = '/studio/privacy/records';
const SETTING = 'retention.recordClassStarts';
const DAY_MS = 86_400_000;

/** Late, at the first look at a class: due so many days ago already. */
const LATE_DAYS = 2;
/** Two looks within so long are one night's. */
const SAME_NIGHT_MS = 6 * 60 * 60_000;
const dayOn = (at: number, days = 0): string => new Date(at + days * DAY_MS).toISOString().slice(0, 10);

/** What a go-ahead was given for: this install, this class as it is written, this period. */
export function printOf(installId: string, entry: RecordClass, period: Period): string {
  return createHash('sha256')
    .update(JSON.stringify([installId, entry.tables, entry.person ?? null, entry.keep.from, entry.keep.while ?? null, entry.then, entry.empties ?? null, period.n, period.unit]))
    .digest('base64url');
}

/** What Record keeping shows of a class that only counts for now; null once it may delete. */
export async function waitingUntil(meta: MetaDb, name: string, print: string, at: number): Promise<{ from: string; rows: number; why: RecordClassStart['why']; of: { table: string; rows: number }[] } | null> {
  const kept = (await settingsRepo(meta).get(SETTING))[name];
  return kept === undefined || kept.print !== print || dayOn(at) >= kept.from ? null : { from: kept.from, rows: kept.rows, why: kept.why, of: kept.of ?? [] };
}

export interface CountedClass {
  /** `<connection>/<app>/<class>`. */
  name: string;
  print: string;
  connectionId: string;
  app: string;
  entry: RecordClass;
  /** The database's tables it is worked out from, its own among them. */
  tables: readonly string[];
  /** The rows that would go now, and all the class has. */
  due: number;
  total: number;
}

type Telling = { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined };

export interface Counted {
  rows: number;
  /** By table, as the database names it. */
  of: { table: string; rows: number }[];
}

/** A class each of whose rows goes by a day written on it. */
export interface DatedClass extends Omit<CountedClass, 'due' | 'total'> {
  period: Period;
  /** The owner set the period. */
  changed: boolean;
  /** At most so many rows were due before a day: a quick look, that counts those that can't go as well. */
  past: (cutoff: string) => Promise<Counted>;
  /** The rows due before a day that would go. */
  going: (cutoff: string) => Promise<Counted>;
  /** All the rows the class has. */
  total: () => Promise<number>;
  /** A table's name in a language, as the app says it. */
  tableName: (tableId: string, language: string) => string;
}

/** Whether a class's rows may go tonight: they do, unless rows that should have gone before are among them. Where not, it has been said from when. */
export async function lateRowsMayGo(deps: Telling, one: DatedClass, at: number): Promise<boolean> {
  const settings = settingsRepo(deps.meta);
  const all = await settings.get(SETTING);
  const said = all[one.name];
  const kept = said?.print === one.print ? said : null;
  const save = async (next: RecordClassStart) => settings.set(SETTING, { ...(await settings.get(SETTING)), [one.name]: next }, { updatedBy: null, at });
  // Looked at already this night, by a second server or a failed class tried again: what may go is said.
  if (kept !== null && dayOn(at) >= kept.from && at >= kept.since && at - kept.since < SAME_NIGHT_MS) return true;
  const week = kept !== null && at - kept.week.from < 7 * DAY_MS ? kept.week : { from: at, taken: 0 };
  const allowed = kept?.rows ?? 0;
  // Its period is not what it was the last time, or not the app's: whatever is late by it was not late before.
  const few = kept === null && (said !== undefined || one.changed) ? 0 : FEW;
  const before = cutoffDay(kept?.since ?? at - LATE_DAYS * DAY_MS, one.period.n, one.period.unit);
  let more = 0;
  let why: RecordClassStart['why'] | null = null;
  if ((await one.past(before)).rows > allowed) {
    more = (await one.going(before)).rows - allowed;
    if (kept === null) why = more > few ? 'new' : null;
    else if (more > FEW && (await importsRepo(deps.meta).touchedSince(one.connectionId, one.tables, kept.since))) why = 'import';
    else if (more > 0 && more + week.taken > Math.max(FEW, Math.floor(((await one.total()) + week.taken) / 10))) why = 'many';
  }
  if (why !== null) {
    const from = dayOn(at, WAIT_DAYS);
    const counted = await one.going(cutoffDay(at + WAIT_DAYS * DAY_MS, one.period.n, one.period.unit));
    await save({ print: one.print, since: at, from, rows: counted.rows, why, week, of: counted.of });
    await sayCounted(deps, one, counted, from, why, at);
    return false;
  }
  if (kept !== null && dayOn(at) < kept.from) return false;
  // Written before a row goes: stopped in between, the next night allows less, not more.
  await save({ print: one.print, since: at, from: kept?.from ?? dayOn(at), rows: 0, why: kept?.why ?? 'new', week: { from: week.from, taken: week.taken + Math.max(0, more) } });
  return true;
}

/** The night ended before the class did: what is left was said, and goes on the next. */
export async function leaveForTomorrow(meta: MetaDb, name: string, print: string, rows: number, at: number): Promise<void> {
  const settings = settingsRepo(meta);
  const all = await settings.get(SETTING);
  const kept = all[name];
  if (kept !== undefined && kept.print === print) await settings.set(SETTING, { ...all, [name]: { ...kept, rows } }, { updatedBy: null, at });
}

/** One line in the audit log, and a notice to whoever may change the period. */
async function sayCounted(deps: Telling, one: Omit<CountedClass, 'due' | 'total'> & { tableName?: DatedClass['tableName'] }, counted: Counted, from: string, why: RecordClassStart['why'], at: number): Promise<void> {
  const { rows, of } = counted;
  await auditRepo(deps.meta).append(
    { actorKind: 'system', actorId: null, actorLabel: 'system', category: 'data', action: 'privacy.records.counted', connectionId: one.connectionId, entity: null, changes: { after: { app: one.app, class: one.entry.key, then: one.entry.then, rows, from, why, ...(of.length === 0 ? {} : { tables: tablesOf(of) }) } } },
    at,
  );
  if (rows > 0) await tell(deps, one, counted, from, at);
}

/** Rows by table for the audit log: each table by its bare name. */
export const tablesOf = (of: Iterable<{ table: string; rows: number }>): Record<string, number> => Object.fromEntries([...of].map((one) => [one.table.slice(one.table.lastIndexOf('.') + 1), one.rows]));

/** Whether the rows counted now may go tonight. Where not, it has been said from when. */
export async function mayGoTonight(deps: Telling, one: CountedClass, at: number): Promise<boolean> {
  const settings = settingsRepo(deps.meta);
  const all = await settings.get(SETTING);
  const kept = all[one.name]?.print === one.print ? all[one.name]! : null;
  const save = (next: RecordClassStart) => settings.set(SETTING, { ...all, [one.name]: next }, { updatedBy: null, at });
  // What went beyond what was said, in the seven days that count now.
  const week = kept !== null && at - kept.week.from < 7 * DAY_MS ? kept.week : { from: at, taken: 0 };
  const more = one.due - (kept?.rows ?? 0);
  let why: RecordClassStart['why'] | null = null;
  if (kept === null) why = 'new';
  else if (more > 0 && (await importsRepo(deps.meta).touchedSince(one.connectionId, one.tables, kept.since))) why = 'import';
  else if (more > 0 && more + week.taken > Math.max(FEW, Math.floor((one.total + week.taken) / 10))) why = 'many';

  if (why !== null) {
    const from = dayOn(at, WAIT_DAYS);
    await save({ print: one.print, since: at, from, rows: one.due, why, week });
    await sayCounted(deps, one, { rows: one.due, of: [] }, from, why, at);
    return false;
  }
  if (dayOn(at) < kept!.from) return false;
  // Written before a row goes: stopped in between, the next night allows less, not more.
  if (one.due > 0 || kept!.rows > 0) await save({ ...kept!, rows: 0, week: { from: week.from, taken: week.taken + Math.max(0, more) } });
  return true;
}

/** Tells whoever may change the period. A notice that cannot be written keeps nothing from waiting. */
async function tell(deps: Telling, one: Omit<CountedClass, 'due' | 'total'> & { tableName?: DatedClass['tableName'] }, counted: Counted, from: string, at: number): Promise<void> {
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
      const tables = counted.of.filter((of) => of.rows > 0).map((of) => `${one.tableName?.(of.table, i18n.language) ?? of.table}: ${number.format(of.rows)}`);
      const late = { ...values, named: tables.length > 0 ? 'yes' : 'no', tables: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(tables), then: one.entry.then };
      const [title, body] =
        one.entry.keep.while === undefined
          ? [
              i18n.t('email:recordClass.countedLateTitle', { defaultValue: '{name}: more rows than usual are due on {day}', ...late }),
              i18n.t('email:recordClass.countedLateBody', {
                defaultValue:
                  'On {day}, {count, plural, one {# row is} other {# rows are}} past the time you keep them{named, select, yes { ({tables})} other {}}. That is more than on other days, so nothing goes before then. On that day {then, select, empty {their personal fields are emptied} other {they are deleted}} for good. If that is wrong, keep them longer or place a hold under Record keeping before then.',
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
