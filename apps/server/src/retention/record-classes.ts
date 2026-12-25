// SPDX-License-Identifier: MIT
/**
 * THE CLASS SWEEP: what an app said it keeps for a period, dealt with when the
 * period is over.
 *
 * Each class is one try: a class that fails is reported and the others go on,
 * and a retry runs only what failed. It is safe to repeat, because what it did
 * is gone or already empty. A held person's rows are skipped, whatever the
 * class says. A `bundle` class is the leave engine's own step: each person's
 * closed years, deleted whole (`leave/periods/bundle.ts`).
 *
 * A row is due when `keep.from`, followed through its links to a date, is
 * older than the period. An empty value on the way means never due.
 *
 * ── WHILE SOMETHING HOLDS THE PERSON ───────────────────────────────────────
 * A class with `keep.while` asks one thing more of a row that is due by its own
 * date: does a membership, a pack or a booking still hold its person, and if
 * not, is the period since the last of them ended over too (`held.ts`)? So a
 * row is never younger than the period, and never goes from somebody who came
 * back. A source that cannot be read fails the class: nothing of it goes, and
 * Record keeping says so. A row that names nobody is left.
 *
 * NOTHING GOES ON A GUESS: somebody nothing of the app ever held may be
 * somebody whose membership was not brought in yet, and one that ended without
 * a day may have ended yesterday. Their rows stay.
 *
 * What goes leaves NO COPY: no undo, no removed row's history, and the row's
 * values are taken out of the audit log, whose entries (who changed which row,
 * when) stay. The point of the class is that nobody keeps what was written
 * about somebody who left; a copy in a bin for the bin's own time would keep it
 * that much longer. A note somebody deleted by hand before then left its values
 * in the log: they go with the log's own period, so an app marks such a column
 * `personal`, and the log never holds them.
 *
 * WHEN SOMETHING ELSE POINTS AT A ROW that is due, a link nobody promised to
 * keep is emptied, rows of the class that hang on it go first, and a row that a
 * kept record needs stays, alone, and is said (`let-go.ts`, `stays.ts`). A kept
 * record is kept whole. One row that will not go never stops the next.
 *
 * A ROW'S FILES GO WITH IT, to the bin, as any deleted row's do, and also when
 * the server stopped in between (`leaving-files.ts`).
 *
 * WHAT FALLS DUE DAY BY DAY GOES, without a word. Rows that should have gone
 * before are counted and said a week ahead (`counted-first.ts`): the first night
 * after an update that lets years of rows go, or after somebody shortened the
 * period, or old rows that were read in.
 *
 * THE SERVER GOES ON ANSWERING: a portion of rows at a time, by the clock, and
 * a night that ends (`pace.ts`); the links that are followed for each row get
 * an index (`link-indexes.ts`).
 *
 * WHAT AN ADD-ON WAS HANDED OF A ROW THAT IS GONE goes by the same period, where
 * the app says the posting carries its people (`left-behind.ts`).
 *
 * What a class took or emptied is in the audit log: how many rows of which
 * tables, how many links it emptied in which others, and never whose.
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, auditRepo, connectionTenantConfig, manifestsRepo, recordPeriodsRepo, recordsSaidRepo, saidRow, type CredentialCrypto, type HeldKeys, type InstalledManifest, type MetaDb, type SweepClasses } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { FileReconciler } from '../files/reconcile.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { NotifyOptions } from '../notifications/notify.js';
import type { ReleasedLink } from '../outbox/release.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { countDue, countedOf, countToSay, newTally, rowsOf, sayUnsaid, sweepClass, type Db, type GoesBy, type Pass, type Query } from './class-pass.js';
import { forgetOthers, isFree, lookAt, printOf, saidIsDone, sayAhead, startsNow, stoppedAt, tablesOf, tooMany, WAIT_DAYS, wasSeen, type CountedClass, type Look, type Place, type Starts } from './counted-first.js';
import { peopleHeld, type HeldClock } from './held.js';
import { holdsNow } from './hold-now.js';
import { filesWithoutRow, settleLeaving } from './leaving-files.js';
import { childrenFirst, inboundOf, keptLinks, walkedLinks } from './let-go.js';
import { clearLeftBehind } from './left-behind.js';
import { indexLinks } from './link-indexes.js';
import { NIGHT_MS, paceUntil, shareOf, type Pace } from './pace.js';
import { addPeriod, cutoffDay, periodInForce, type Period } from './period.js';
import { sayCopiesStay, sayStays } from './stays.js';
import { totalsOf, type Totals } from './totals.js';

export interface BundleInput {
  connectionId: string;
  appKey: string;
  cutoff: string;
  held: HeldKeys;
  at: number;
  /** The links to its rows that are never emptied. */
  kept: ReadonlySet<string>;
  pace: Pace;
  /** Only counted: nothing goes. */
  counting: boolean;
  /** Whether a due year goes, or, counted, is one of those asked for: by its name, and the day the last of it expired (null: none says). Left out, every one is. */
  goes?: ((year: string, last: string | null) => Promise<boolean>) | undefined;
}

export interface BundleDone {
  count: number;
  failed: number;
  /** Requests whose year stays, because a kept record points at them, and the tables of those records. */
  stays: number;
  by: readonly string[];
  /** The years counted or gone, and those that are due and stayed. */
  years: readonly DueYear[];
  left: readonly DueYear[];
}

/** A person's year by its name, and the day the last of it expired. */
export interface DueYear {
  year: string;
  last: string | null;
}

export interface ClassSweepDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
  /** Where a notice is shown at once to somebody who is looking. */
  hub?: NotifyOptions['hub'];
  /** The links of an app's message table that let go of a table's rows as they go (the producers' `releasing`), its waiting messages skipped. */
  releases?: ((connectionId: string, tableId: string) => Promise<readonly ReleasedLink[]>) | undefined;
  /** Says which files go with a row; absent, only the rows go. */
  files?: Pick<FileReconciler, 'goingWith'> | undefined;
  /** The leave engine's step for a `bundle` class: each person's years past `cutoff`, whole. Left out, a bundle class is only counted. */
  bundle?: ((input: BundleInput) => Promise<BundleDone>) | undefined;
  /** How long the pass may take in all; left out, a night's time. */
  forMs?: number | undefined;
}

/** A stored date or moment as the day it says. */
function dayOf(value: unknown): string | null {
  if (value instanceof Date) {
    const pad = (part: number): string => String(part).padStart(2, '0');
    return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/** The oldest date a table's rows reach along `from`, or null when none holds one. */
async function oldestDay(db: Db, view: SnapshotView, start: ResolvedTable, from: readonly string[]): Promise<string | null> {
  let table = start;
  let keys: { column: string; among: Query } | null = null;
  for (const step of from.slice(0, -1)) {
    let linked = db.selectFrom(table.id as never).select(db.dynamic.ref(step) as never) as Query;
    if (keys !== null) linked = linked.where(db.dynamic.ref(keys.column) as never, 'in', keys.among as never) as Query;
    const relation = view.model.relations.find((one) => one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === step);
    const next = relation === undefined ? null : view.linkTable(relation.to.tableId);
    const column = relation?.to.columns[0];
    if (next === null || column === undefined) return null;
    keys = { column, among: linked };
    table = next;
  }
  const date = from[from.length - 1];
  if (date === undefined) return null;
  let query = db.selectFrom(table.id as never).select(sql<unknown>`min(${sql.ref(date)})`.as('oldest') as never) as Query;
  if (keys !== null) query = query.where(db.dynamic.ref(keys.column) as never, 'in', keys.among as never) as Query;
  const row = (await query.executeTakeFirst()) as { oldest?: unknown } | undefined;
  return dayOf(row?.oldest);
}

export interface ClassFigures {
  /** Each table of the class that is there, with its rows; null where they could not be counted. */
  tables: { ref: string; label: string; rows: number | null }[];
  /** The first night anything of this class falls due; null when no row has a date yet. */
  firstDue: string | null;
  /** A table of it is read-logged. */
  logged: boolean;
}

/** What Record keeping shows of a class. A table that cannot be read says so and takes nothing else with it. */
export async function classFigures(deps: ClassSweepDeps, connectionId: string, appKey: string, entry: RecordClass, period: Period): Promise<ClassFigures> {
  const out: ClassFigures = { tables: [], firstDue: null, logged: false };
  const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
  const real = await appTablesRepo(deps.meta).realNames(connectionId, appKey);
  const { db } = await deps.manager.data(connectionId);
  const source = db as unknown as Db;
  const starts = entry.then === 'bundle' ? entry.tables.slice(0, 1) : entry.tables;
  for (const ref of entry.tables) {
    const table = real[ref] === undefined ? null : view.linkTable(real[ref]!);
    if (table === null) continue;
    if (table.table.readLog !== undefined) out.logged = true;
    let rows: number | null = null;
    try {
      const counted = (await source.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n') as never).executeTakeFirst()) as { n?: unknown } | undefined;
      rows = Number(counted?.n ?? 0);
      // By whose rows something still holds, nobody can say a day ahead of them.
      if (starts.includes(ref) && entry.keep.while === undefined) {
        const oldest = await oldestDay(source, view, table, entry.keep.from);
        // A row is due once its date is before the day less the period: the night after the period ends.
        const due = oldest === null ? null : addPeriod(addPeriod(oldest, period.n, period.unit), 1, 'days');
        if (due !== null && (out.firstDue === null || due < out.firstDue)) out.firstDue = due;
      }
    } catch (error) {
      deps.log?.warn({ err: error, table: table.id }, 'record keeping: a table could not be counted');
    }
    out.tables.push({ ref, label: table.table.label ?? table.name, rows });
  }
  return out;
}

/** Says of people whose rows a class with `while` keeps for whom nothing is left: something held them, nothing does, and the last of it ended on a day it says, which is the answer. */
function lastHeld(view: SnapshotView, entry: RecordClass, tableOf: (ref: string) => ResolvedTable | null, clock: HeldClock): (db: Db, people: readonly unknown[]) => Promise<Map<string, string>> {
  const holds = {
    by: entry.keep.while ?? [],
    table: tableOf,
    linked: (from: ResolvedTable, column: string): ResolvedTable | null => {
      const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === from.id && one.from.columns.length === 1 && one.from.columns[0] === column);
      return relation === undefined ? null : view.linkTable(relation.to.tableId);
    },
  };
  return async (db, people) => {
    const out = new Map<string, string>();
    for (const [key, answer] of await peopleHeld(db, holds, people, clock)) {
      if (answer.held === 'unreadable') throw new Error(`"${answer.source}" cannot be read as the app wrote it, so nobody can say who has nothing left.`);
      if (answer.held === false && !answer.undated && answer.ended !== null) out.set(key, answer.ended);
    }
    return out;
  };
}

/** Every table a class with `while` is worked out from: its own, their people, what holds them, and the rows those count from. */
function tablesRead(view: SnapshotView, entry: RecordClass, tableOf: (ref: string) => ResolvedTable | null): string[] {
  const out = new Set<string>();
  const add = (ref: string, link?: string): void => {
    const table = tableOf(ref);
    if (table === null) return;
    out.add(table.id);
    for (const relation of view.model.relations) if (link !== undefined && relation.from.tableId === table.id && relation.from.columns[0] === link) out.add(relation.to.tableId);
  };
  for (const ref of entry.tables) add(ref, entry.person?.[ref]);
  for (const one of entry.keep.while ?? []) add(one.table, typeof one.until === 'object' ? one.until.via : undefined);
  return [...out];
}

interface DeclaredTable {
  ref: string;
  label?: unknown;
  labelPlural?: unknown;
}

/** What the app calls a table's rows, in a language it speaks. */
function nameOfTable(table: DeclaredTable | undefined, language: string): string | undefined {
  const words = table?.labelPlural ?? table?.label;
  if (typeof words === 'string') return words;
  if (typeof words !== 'object' || words === null) return undefined;
  const byLanguage = words as Record<string, unknown>;
  const word = byLanguage[language] ?? byLanguage['en-US'];
  return typeof word === 'string' ? word : undefined;
}

/** What an installed app says of its tables, as far as the pass reads it. */
interface AppWords {
  recordClasses?: readonly RecordClass[];
  requiredSchema?: { tables?: readonly (DeclaredTable & { keep?: { law?: unknown } })[] };
}

/** What is known of the tables of one database, over every app on it. */
interface KeptThere {
  view: SnapshotView;
  /** The tables the law keeps, by the table's own word or its class's, and those of a class that waits for its person. */
  always: ReadonlySet<string>;
  /** The tables of classes whose period is too new for anything to go by it: their links are kept as well. */
  unsettled: ReadonlySet<string>;
  /** The day before which a class's rows are due, by table: the earlier, the longer they are kept. */
  cutoff: ReadonlyMap<string, string>;
  /** How each class's rows fall due, by table. */
  goesBy: ReadonlyMap<string, GoesBy>;
  /** The links a class counts its period along or finds its person by. */
  walked: ReadonlySet<string>;
}

type Periods = ReadonlyMap<string, Period & { changedAt: number }>;

/** Whether neither the app nor the period somebody set was touched for a week. */
const standsFor = (install: InstalledManifest, set: { changedAt: number } | undefined, at: number): boolean => Math.max(install.row.updatedAt, set?.changedAt ?? 0) <= at - WAIT_DAYS * 86_400_000;

async function keptThere(meta: MetaDb, connectionId: string, installs: readonly InstalledManifest[], periods: Periods, starts: Starts, at: number): Promise<KeptThere> {
  const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
  const always = new Set<string>();
  const unsettled = new Set<string>();
  const cutoff = new Map<string, string>();
  const goesBy = new Map<string, GoesBy>();
  const walked = new Set<string>();
  for (const install of installs) {
    if (install.row.connectionId !== connectionId) continue;
    const document = install.document as AppWords;
    const real = await appTablesRepo(meta).realNames(connectionId, install.row.manifestKey);
    const tableOf = (ref: string): ResolvedTable | null => (real[ref] === undefined ? null : view.linkTable(real[ref]!));
    const idOf = (ref: string): string | undefined => tableOf(ref)?.id;
    for (const link of walkedLinks(view, document.recordClasses ?? [], tableOf)) walked.add(link);
    for (const table of document.requiredSchema?.tables ?? []) {
      const id = table.keep?.law === undefined ? undefined : idOf(table.ref);
      if (id !== undefined) always.add(id);
    }
    for (const entry of document.recordClasses ?? []) {
      const name = `${connectionId}/${install.row.manifestKey}/${entry.key}`;
      const set = periods.get(name);
      const period = periodInForce(entry, set);
      const settled = isFree(starts, { name, print: printOf(install.row.id, entry, period), stands: standsFor(install, set, at) }, at);
      for (const ref of entry.tables) {
        const id = idOf(ref);
        if (id === undefined) continue;
        if (entry.law !== undefined || entry.keep.while !== undefined) always.add(id);
        // A class that only empties columns lets no row go, and says nothing of how long one stays.
        if (entry.then === 'empty') continue;
        if (!settled) unsettled.add(id);
        cutoff.set(id, cutoffDay(at, period.n, period.unit));
        goesBy.set(id, { from: entry.keep.from, person: entry.keep.while === undefined ? undefined : entry.person?.[ref] });
      }
    }
  }
  return { view, always, unsettled, cutoff, goesBy, walked };
}

/** The line a class leaves for what it did, or did since its last line: how many rows, and never whose or which. `more`: the night ended before it did. */
async function auditSweep(meta: MetaDb, input: { connectionId: string; app: string; entry: RecordClass; rows: number; tables?: Record<string, number>; emptied?: Record<string, number>; copies?: Record<string, number>; more?: boolean }, at: number): Promise<void> {
  await auditRepo(meta).append(
    {
      actorKind: 'system',
      actorId: null,
      actorLabel: 'system',
      category: 'data',
      action: 'privacy.records.swept',
      connectionId: input.connectionId,
      entity: null,
      changes: {
        after: {
          app: input.app,
          class: input.entry.key,
          then: input.entry.then,
          rows: input.rows,
          ...(input.tables === undefined ? {} : { tables: input.tables }),
          ...(input.emptied === undefined || Object.keys(input.emptied).length === 0 ? {} : { emptiedLinks: input.emptied }),
          ...(input.copies === undefined ? {} : { copiesAtAddOns: input.copies }),
          ...(input.more === true ? { more: true } : {}),
        },
      },
    },
    at,
  );
}

const countsOf = (by: ReadonlyMap<string, number>): Record<string, number> => tablesOf([...by].map(([table, rows]) => ({ table, rows })));

/** Files left without a row are looked for no longer than this. */
const FIGURE_MS = 20_000;

/** Every class on every install, or only `only` (`<connection>/<app>/<class>`, a retry's failed ones). */
export async function sweepRecordClasses(deps: ClassSweepDeps, at: number, held: HeldKeys, only?: ReadonlySet<string>): Promise<SweepClasses> {
  const out: SweepClasses = {};
  const end = Date.now() + (deps.forMs ?? NIGHT_MS);
  // What an earlier night began, first: files whose row went as the server stopped.
  try {
    await settleLeaving({ meta: deps.meta, open: async (connectionId) => ({ db: (await deps.manager.data(connectionId)).db as unknown as Db, view: await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true }) }), log: deps.log }, at);
  } catch (error) {
    deps.log?.warn({ err: error }, 'retention sweep: the files of rows deleted earlier could not be settled; the next night tries again');
  }
  const periods: Periods = new Map((await recordPeriodsRepo(deps.meta).list()).map((one) => [`${one.connectionId}/${one.appKey}/${one.classKey}`, { n: one.n, unit: one.unit, changedAt: one.changedAt }]));
  const starts = await startsNow(deps.meta);
  const installs = await manifestsRepo(deps.meta, deps.crypto).list('app');
  const work = installs.flatMap((install) => {
    const connectionId = install.row.connectionId;
    return connectionId === null ? [] : ((install.document as AppWords).recordClasses ?? []).map((entry) => ({ install, connectionId, entry, name: `${connectionId}/${install.row.manifestKey}/${entry.key}` }));
  }).filter((one) => only === undefined || only.has(one.name));
  if (only === undefined) {
    try {
      await forgetOthers(deps.meta, work.map((one) => one.name), paceUntil(end));
    } catch (error) {
      deps.log?.warn({ err: error }, 'retention sweep: what was said of classes that are gone could not be forgotten; the next night tries again');
    }
  }
  const databases = new Map<string, Promise<KeptThere>>();
  for (const [index, { install, connectionId, entry, name }] of work.entries()) {
    if (entry.then === 'bundle' && deps.bundle === undefined) {
      out[name] = { action: 'bundle', count: 0, failed: false };
      continue;
    }
    if (!databases.has(connectionId)) databases.set(connectionId, keptThere(deps.meta, connectionId, installs, periods, starts, at));
    const until = shareOf(Date.now(), end, work.length - index);
    const pace = paceUntil(until);
    const half = (): Pace => paceUntil(shareOf(Date.now(), until, 2));
    out[name] = await sweepOne(deps, { install, connectionId, entry, name, set: periods.get(name), there: databases.get(connectionId)!, pace, half }, at, held);
  }
  return out;
}

/** What the step for person-years needs of its class. */
interface Years {
  connectionId: string;
  app: string;
  /** The links that are never emptied tonight, and those that still will not be in a week. */
  kept: ReadonlySet<string>;
  keptOn: ReadonlySet<string>;
  held: HeldKeys;
  pace: Pace;
  /** Half of what is left of its time. */
  half: () => Pace;
  look: Look;
  counted: CountedClass;
  sayUntil: string;
  anySaid: () => Promise<boolean>;
}

/** What the lines of a class's person-years are said under, where a row has its table. */
const YEARS = 'years';

/** A `bundle` class: person-years are said and go like rows, each by the day the last of it expired. */
async function sweepYears(deps: ClassSweepDeps, one: Years, at: number): Promise<SweepClasses[string]> {
  const { connectionId, app, kept, keptOn, held, pace, look, counted } = one;
  const { name } = counted;
  const said = recordsSaidRepo(deps.meta);
  const line = (one: DueYear): string => saidRow(name, YEARS, one.year, String(one.last));
  const dayOfYear = async (one: DueYear): Promise<string | undefined> => (await said.among([line(one)])).get(line(one));
  const late = (last: string | null): boolean => last === null || last < look.seen;
  const step = (cutoff: string, counting: boolean, goes: NonNullable<BundleInput['goes']>) =>
    deps.bundle!({ connectionId, appKey: app, cutoff, held, at, kept: counting ? keptOn : kept, pace: counting && look.free ? one.half() : pace, counting, goes });
  if (look.mayTell) {
    const ahead = await step(one.sayUntil, true, async (year, last) => (!look.free || late(last)) && (await dayOfYear({ year, last })) === undefined);
    if (ahead.count > 0) await sayAhead(deps, counted, look, { rows: ahead.count, of: [] }, ahead.years.map(line), pace, at);
  }
  if (!look.free) {
    await wasSeen(deps.meta, name, look, at);
    return { action: 'bundle', count: 0, failed: false };
  }
  const years = await step(look.cutoff, false, async (year, last) => {
    const day = await dayOfYear({ year, last });
    return day === undefined ? !late(last) : day <= look.today;
  });
  if (!pace.late() && years.failed === 0) {
    if (await one.anySaid()) await saidIsDone(deps.meta, name, look, new Set(years.left.map(line)), pace);
    await wasSeen(deps.meta, name, look, at);
    await sayStays(deps, { name, print: counted.print, entry: counted.entry, rows: years.stays, by: [...years.by], waits: 0, waitsFor: [], files: 0, tableName: counted.tableName }, at);
  }
  return { action: 'bundle', count: years.count, failed: years.failed > 0 };
}

/** After a night that failed part of the way through a class: the next starts at the first row, or what is before the part that fails would never be gone over again. */
const startOver = async (meta: MetaDb, name: string, look: Look, at: number): Promise<void> => {
  if (look.swept !== null) await stoppedAt(meta, name, { swept: null }, at);
};

interface OneClass {
  install: InstalledManifest;
  connectionId: string;
  entry: RecordClass;
  name: string;
  /** The period the owner set, if one. */
  set: (Period & { changedAt: number }) | undefined;
  there: Promise<KeptThere>;
  pace: Pace;
  half: () => Pace;
}

/** One class: counted, and then gone over if its rows may go tonight. A failure is said and stays in this class. */
async function sweepOne(deps: ClassSweepDeps, one: OneClass, at: number, held: HeldKeys): Promise<SweepClasses[string]> {
  const { install, connectionId, entry, name, pace, half } = one;
  const app = install.row.manifestKey;
  const done = newTally();
  let pass: Pass | null = null;
  let begun: Look | null = null;
  const failed = (error: unknown, message: string): SweepClasses[string] => {
    deps.log?.warn({ err: error, class: name }, message);
    return { action: entry.then, count: done.count, failed: true };
  };
  let result: SweepClasses[string];
  try {
    const document = install.document as AppWords;
    const period = periodInForce(entry, one.set);
    const cutoff = cutoffDay(at, period.n, period.unit);
    const { view, always, unsettled, cutoff: cutoffs, goesBy, walked } = await one.there;
    const real = await appTablesRepo(deps.meta).realNames(connectionId, app);
    const tableOf = (ref: string): ResolvedTable | null => (real[ref] === undefined ? null : view.linkTable(real[ref]!));
    const { db: handle, dialect } = await deps.manager.data(connectionId);
    const db = handle as unknown as Db;
    const tables: ResolvedTable[] = [];
    const persons = new Map<string, string>();
    for (const ref of entry.tables) {
      const table = tableOf(ref);
      if (table === null) continue;
      tables.push(table);
      const person = entry.person?.[ref];
      if (entry.keep.while !== undefined && (person === undefined || !table.columns.has(person))) throw new Error(`"${table.id}" does not say whose its rows are.`);
      if (person !== undefined) persons.set(table.id, person);
    }
    // What is kept whole beside these rows: the class's own, what the law keeps, and what is kept for longer, or was until this week.
    const own = new Set(tables.map((table) => table.id));
    const keepsOn = (tableId: string): boolean => own.has(tableId) || always.has(tableId) || (cutoffs.get(tableId) ?? cutoff) < cutoff;
    const keeps = (tableId: string): boolean => keepsOn(tableId) || unsettled.has(tableId);
    const released = new Map<string, readonly ReleasedLink[]>();
    if (entry.then !== 'empty') for (const table of tables) released.set(table.id, (await deps.releases?.(connectionId, table.id)) ?? []);
    const mails = [...released.values()].flat();
    const kept = keptLinks(view, tables, walked, keeps, mails);
    const keptOn = keptLinks(view, tables, walked, keepsOn, mails);
    if (entry.then !== 'empty') await indexLinks(deps, db, dialect as Dialect, view, connectionId, tables.flatMap((table) => inboundOf(view, table)), pace);

    const print = printOf(install.row.id, entry, period);
    const refOf = new Map(Object.keys(real).map((ref) => [tableOf(ref)?.id, ref]));
    const tableName = (id: string, language: string): string => nameOfTable((document.requiredSchema?.tables ?? []).find((words) => words.ref === refOf.get(id)), language) ?? refOf.get(id) ?? view.linkTable(id)?.table.label ?? id;
    const counted: CountedClass = { name, print, connectionId, app, entry, period, tables: entry.keep.while === undefined ? [...own] : tablesRead(view, entry, tableOf), stands: standsFor(install, one.set, at), tableName };
    const said = recordsSaidRepo(deps.meta);
    const anySaid = (): Promise<boolean> => said.any(name);
    const look = await lookAt(deps.meta, counted, pace, at);
    begun = look;
    // Until its first week is over, a class says everything that will have fallen due by then.
    const sayUntil = look.fresh && !look.free ? cutoffDay(at + WAIT_DAYS * 86_400_000, period.n, period.unit) : cutoff;

    /** What the rows of the class that are gone left at an add-on goes by the same period (`left-behind.ts`). */
    const clearCopies = async (): Promise<void> => {
      if (entry.then === 'empty' || !look.free || pace.late()) return;
      const everybody = await peopleTablesOf(deps.meta).all(connectionId, view.model);
      const people = everybody.filter((one) => one.appKey === app && one.posted !== undefined);
      if (people.length === 0) return;
      const { gone: copies, doubt, whole } = await clearLeftBehind({ meta: deps.meta, manager: deps.manager, db, dialect: dialect as Dialect, view, connectionId, people, everybody, tables: own, cutoff, pace, at, failed: (error, what) => deps.log?.warn({ err: error, class: name, what }, 'retention sweep: what an add-on held of rows that are gone could not all be let go of') });
      if (copies.size > 0) await auditSweep(deps.meta, { connectionId, app, entry, rows: 0, copies: countsOf(copies) }, at);
      // Only a night that looked at all of them knows how many stay.
      if (whole) await sayCopiesStay(deps.meta, { name, print, rows: [...doubt.values()].reduce((sum, rows) => sum + rows, 0), by: [...doubt.keys()] }, at);
    };

    if (entry.then === 'bundle') {
      result = await sweepYears(deps, { connectionId, app, kept, keptOn, held, pace, half, look, counted, sayUntil, anySaid }, at);
      if (!result.failed) await clearCopies();
      return result;
    }

    const { order, circular } = childrenFirst(view, tables);
    const owners = new Map<string, string>();
    for (const other of document.recordClasses ?? []) for (const ref of other.tables) {
      const id = tableOf(ref)?.id;
      if (id !== undefined && other.person?.[ref] !== undefined) owners.set(id, other.person[ref]);
    }
    const totals = new Map<string, Totals | null>();
    const currency = async (): Promise<string | null> => (await connectionTenantConfig(deps.meta, connectionId))?.currency ?? null;
    pass = {
      meta: deps.meta,
      db,
      dialect: dialect as Dialect,
      view,
      entry,
      connectionId,
      cutoff,
      order,
      circular,
      goesBy,
      kept,
      keptOn,
      released,
      holds: () => holdsNow(deps.meta, view, connectionId, held, owners),
      whose: entry.keep.while === undefined ? null : { person: persons, ended: lastHeld(view, entry, tableOf, { now: at, timezone: (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC' }) },
      going: { ...look, name, said: null, clear: null },
      totals: (table) => {
        if (entry.then !== 'delete') return null;
        if (!totals.has(table.id)) totals.set(table.id, totalsOf(view, table, keeps, currency));
        return totals.get(table.id)!;
      },
      files: deps.files,
      pace,
      at,
      tally: done,
      say: (unsaid) => auditSweep(deps.meta, { connectionId, app, entry, rows: [...unsaid.rows.values()].reduce((sum, rows) => sum + rows, 0), tables: countsOf(unsaid.rows), emptied: countsOf(unsaid.emptied), more: done.late }, at),
      log: deps.log,
    };
    const { going } = pass;
    const among = (ids: readonly string[]) => said.among(ids);
    if (await anySaid()) going.said = among;
    /** Says what is late, from where the last count stopped. */
    const tellLate = async (one: Pass): Promise<void> => {
      if (!look.mayTell) return;
      const found = look.free && (await countDue(one, going.seen)).rows === 0 ? null : await countToSay(one, sayUntil, look.told);
      const ahead = countedOf(...(found === null ? [] : [found.toSay]));
      if (ahead.rows > 0) await sayAhead(deps, counted, look, ahead, ahead.lines, pace, at);
      const told = found?.reached.at ?? null;
      if (told !== null || look.told !== null) await stoppedAt(deps.meta, name, { told }, at);
    };
    if (!look.free) {
      await tellLate(pass);
      await wasSeen(deps.meta, name, look, at);
      return { action: entry.then, count: 0, failed: false };
    }
    const all = pass;
    const plain = entry.keep.while === undefined;
    // Deleting takes no more than half the time while something may be said: neither keeps the other from its turn.
    const turn = plain && look.mayTell ? half() : pace;
    /** The class from where the last night stopped, or whole. Answers what the rest of the night starts from, if it came to the end of what others began. */
    const goOn = async (now: Look): Promise<Look | null> => {
      const { swept } = now;
      let end: Place | null = null;
      let seenAll = true;
      let mayTell = now.mayTell;
      if (!plain) {
        // Counted before anything goes, as far as half the time takes it, and then gone over as far: many at once are said first.
        const found = await countToSay({ ...all, pace: half() }, cutoff, swept);
        end = found.reached.at;
        seenAll = found.reached.whole;
        const ordinary = countedOf(found.ordinary);
        // A part of the class is judged by itself: one gone over in ten nights would never lose a tenth of it in one.
        const many = tooMany(ordinary.rows, swept === null && seenAll ? await rowsOf(all) : found.read);
        going.clear = new Set(many ? [] : ordinary.lines);
        const ahead = countedOf(found.toSay, ...(many ? [found.ordinary] : []));
        // While something said earlier waits for its day, these wait as well: they are late by then, and are said next.
        if (mayTell && ahead.rows > 0) {
          await sayAhead(deps, counted, now, ahead, ahead.lines, pace, at);
          going.said = among;
          mayTell = false;
        }
      }
      const reached = await sweepClass({ ...all, pace: turn }, swept, end);
      const whole = reached.whole && seenAll;
      done.late = !whole;
      // With what the nights before this one found, of the same pass over the class.
      const [stays, by] = [done.stays + (swept?.stays ?? 0), [...new Set([...done.by, ...(swept?.by ?? [])])].sort()];
      const [waits, waitsFor] = [done.waits + (swept?.waits ?? 0), [...new Set([...done.waitsFor, ...(swept?.waitsFor ?? [])])].sort()];
      // A night that failed moves nothing: what it left is as due, and as much said, as it was. One that ran out says where.
      const good = done.error === undefined;
      if (!good) await startOver(deps.meta, name, now, at);
      else if (!whole) await stoppedAt(deps.meta, name, { swept: reached.at === null ? null : { ...reached.at, seen: swept?.seen ?? cutoff, stays, by, waits, waitsFor } }, at);
      else {
        // Only a night that saw all of it knows what is left of it.
        if (going.said !== null && swept === null) await saidIsDone(deps.meta, name, now, done.left, pace);
        await wasSeen(deps.meta, name, now, at);
      }
      if (entry.then === 'delete' && whole) {
        let files = 0;
        if (deps.files !== undefined) {
          const some = paceUntil(Date.now() + FIGURE_MS);
          for (const table of order) files += (await filesWithoutRow(deps.meta, db, connectionId, table, some)) ?? 0;
        }
        await sayStays(deps, { name, print, entry, rows: stays, by, waits, waitsFor, files, tableName }, at);
      }
      return swept === null || !whole || !good || turn.late() ? null : { ...now, swept: null, seen: swept.seen > now.seen ? swept.seen : now.seen, mayTell };
    };
    const next = await goOn(look);
    // What is before the place the last night stopped at has its turn as well.
    if (next !== null) {
      Object.assign(going, next);
      await goOn(next);
    }
    // Then what is late is said, with the rows that went out of the way.
    if (plain) await tellLate(all);
    if (done.error !== undefined) throw done.error;
    await clearCopies();
    result = { action: entry.then, count: done.count, failed: false };
  } catch (error) {
    // What went before it failed is gone, and is said.
    if (begun !== null) await startOver(deps.meta, name, begun, at).catch(() => undefined);
    result = failed(error, 'retention sweep: a record class failed');
  }
  if (pass === null) return result;
  try {
    await sayUnsaid(pass);
  } catch (error) {
    result = failed(error, 'retention sweep: what a record class did could not be written in the audit log');
  }
  return result;
}
