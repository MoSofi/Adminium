// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TAKING A REVIEW: one row a customer may review, read through the session
 * that reaches it, and the review written beside it by Adminium.
 *
 * Everything but the stars and the words comes from the server: the app
 * (the key's), the row reviewed (its table's ref and key), what it is about
 * (its link, and the thing's name copied), the name shown (the person's own,
 * cut to "Priya R."), and whose review it is (the person the row's claim
 * reaches, for erasure). The browser cannot name any of them.
 *
 * In ONE transaction:
 *  1. the row is read again and locked (Postgres, MySQL; SQLite writes one at
 *     a time) — nothing else of the order or the person is locked;
 *  2. a row already stamped is DONE (asked first: a reviewed line whose order
 *     was later cancelled is still "done", never "not yet");
 *  3. the `when` value is read along its links; outside `in` it is NOT_YET;
 *  4. what it is about, and the person, are read along their links; with no
 *     thing, no person, a person who is not the session's, or one who asked
 *     to be forgotten, it is REFUSED;
 *  5. a row whose review was deleted is DONE for good; the filter reads the
 *     words, and the app's settings say whether the review goes out now
 *     (`reviews/publish.ts`); the review is inserted, published or waiting;
 *     the unique set (app, row) refuses a second one as DONE; a published one
 *     is added to the totals; why it waits is kept beside it (codes only);
 *  6. the row is stamped while its stamp is empty; none stamped is DONE. The
 *     person's own say sent with the review ("you may show my review", and
 *     with their name) is written where the word's paths end, in the same
 *     write: what is published later reads it there.
 * Two sends at once: one inserts and stamps, the other meets the unique set
 * or the stamp, and is DONE. Nothing a refusal read is kept.
 */
import type { Dialect } from '@adminium/engine';
import { pathOf, type Review } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { bindWriteValue } from '../crud/write-values.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import { relatedTarget } from '../automations/related.js';
import { yesNo } from '../automations/yes-no.js';
import { copyKey, filterReview } from './filter.js';
import { followPath } from './path.js';
import { decidePublish, NO_PUBLISH, publishSettingsOf, type TakeModeration } from './publish.js';
import { applyTotals, keyOf, shownNameOf, shownNameOfFull } from './tables.js';

export { followPath } from './path.js';

type Db = Kysely<SourceDatabase>;

/**
 * What the customer sent, already judged: whole stars 1–5, and words in the review text rule. Where the word asks the
 * person themselves (`publish.mayPublish`, `publish.showAs`), their own say on the review page: whether it may be
 * shown, and whether with their name. Absent, the row says, as before a page could send it.
 */
export interface ReviewSent {
  stars: number;
  title: string | null;
  body: string | null;
  mayShow?: boolean | undefined;
  showName?: boolean | undefined;
}

export type TakeOutcome =
  | { kind: 'taken'; reviewedAt: string; before: Row; after: Row; state: 'published' | 'waiting' }
  | { kind: 'done' }
  | { kind: 'not-yet' }
  | { kind: 'refused' }
  | { kind: 'busy' };

class Stop extends Error {
  constructor(readonly outcome: Exclude<TakeOutcome, { kind: 'taken' }>) {
    super(outcome.kind);
  }
}

/** Whether a value is one of a list as a manifest writes it: text by its text, a yes or no by itself, a number by its value. */
function oneOf(value: unknown, list: readonly (string | number | boolean)[]): boolean {
  return list.some((candidate) => {
    if (typeof candidate === 'boolean') return yesNo(value) === candidate;
    if (typeof candidate === 'number') return Number(value) === candidate;
    return value !== null && value !== undefined && String(value) === candidate;
  });
}

const textOf = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export interface TakeInput {
  db: Db;
  dialect: Dialect;
  view: SnapshotView;
  /** The reviewed table, and the row's key. */
  table: ResolvedTable;
  pk: Row;
  /** The app's word, and its tables' refs as its manifest names them. */
  app: string;
  word: Review;
  tableRef: string;
  refOf: (table: ResolvedTable) => string;
  /** The keeper's reviews table. */
  reviews: ResolvedTable;
  /** The person the session is, when it signed in on the people's table: the row reached must hold the session's value in the claim's column. */
  sessionPerson: { table: string; column: string; value: string } | null;
  /** A column of the people's table that is set once a person asked to be forgotten. */
  forgottenStamp: string | null;
  sent: ReviewSent;
  now: Date;
  /** How it goes out and what is kept beside it; absent, it waits and nothing is kept (as before the word had a `publish`). */
  moderation?: TakeModeration | undefined;
}

/** The days a body is compared with others' for copying. */
const COPY_DAYS = 30;
/** The most other reviews a body is compared with. */
const COPY_READ = 500;

/** The review taken, or why not: see the header. */
export async function takeReview(input: TakeInput): Promise<TakeOutcome> {
  const { db, dialect, view, table, pk, word, reviews, sent, now } = input;
  const stamp = table.columns.get(word.stamp);
  if (stamp === undefined) return { kind: 'refused' };
  try {
    return await withNamedLocks({ db, dialect }, [], async (trx) => {
      let read = trx.selectFrom(table.id).selectAll();
      for (const [column, value] of Object.entries(pk)) read = read.where(trx.dynamic.ref(column), '=', value as never);
      const row = ((await (dialect === 'sqlite' ? read : read.forUpdate()).executeTakeFirst()) as Row | undefined) ?? null;
      if (row === null) throw new Stop({ kind: 'refused' });
      const stamped = row[word.stamp];
      if (stamped !== null && stamped !== undefined && stamped !== '') throw new Stop({ kind: 'done' });

      const when = await followPath(trx, view, table, row, word.when.path, 'column');
      if (when === null || !oneOf(when.value, word.when.in)) throw new Stop({ kind: 'not-yet' });

      // What it is about: the link, and the thing's name (and second line) as they stand now.
      const aboutKey = row[word.about.link];
      const about = relatedTarget(view, table, word.about.link);
      if (about === null || aboutKey === null || aboutKey === undefined || aboutKey === '') throw new Stop({ kind: 'refused' });
      const name = await followPath(trx, view, table, row, pathOf(word.about.name), 'column');
      const detail = word.about.detail === undefined ? null : await followPath(trx, view, table, row, pathOf(word.about.detail), 'column');

      // Whose review it is: the person the row's claim reaches — the session's own, when it signed in as a person.
      const person = await followPath(trx, view, table, row, word.person, 'row');
      if (person === null || person.table.primaryKey.length !== 1) throw new Stop({ kind: 'refused' });
      const personKey = textOf(person.row[person.table.primaryKey[0]!]);
      if (input.sessionPerson !== null && (input.sessionPerson.table !== person.table.id || textOf(person.row[input.sessionPerson.column]) !== input.sessionPerson.value)) throw new Stop({ kind: 'refused' });
      if (input.forgottenStamp !== null) {
        const forgotten = person.row[input.forgottenStamp];
        if (forgotten !== null && forgotten !== undefined && forgotten !== '') throw new Stop({ kind: 'refused' });
      }
      const named = 'full' in word.shownName ? shownNameOfFull(person.row[word.shownName.full]) : shownNameOf(person.row[word.shownName.first], word.shownName.last === undefined ? '' : person.row[word.shownName.last]);
      // The person's own say, sent with the review: it decides, and is kept where the word's paths end.
      const say = personSays(word, sent);
      // Shown by name only when the person chose it (a patient is "A patient" otherwise): empty is the page's fallback word.
      const shown = (say.showName ?? (await showsName(trx, view, table, row, word))) ? named : '';

      const at = now.toISOString();
      const column = (name: string) => reviews.columns.get(name);
      const moment = (name: string) => {
        const resolved = column(name);
        return resolved === undefined ? at : bindWriteValue(resolved, at, dialect);
      };
      const subjectKey = textOf(row[table.primaryKey[0]!]);
      const values: Row = {
        ...keyOf(reviews),
        app: input.app,
        subject_table: input.tableRef,
        subject_key: subjectKey,
        about_table: input.refOf(about.table),
        about_key: textOf(aboutKey),
        about_name: [...textOf(name?.value)].slice(0, 200).join(''),
        about_detail: detail === null || detail.value === null || detail.value === undefined ? null : [...textOf(detail.value)].slice(0, 200).join(''),
        stars: sent.stars,
        title: sent.title,
        body: sent.body,
        shown_name: shown,
        state: 'waiting',
        submitted_at: moment('submitted_at'),
        person_table: input.refOf(person.table),
        person_key: personKey,
      };
      // How it goes out: a row whose review was deleted takes none; the filter's reasons and the settings, read now.
      const moderation = input.moderation;
      let state: 'published' | 'waiting' = 'waiting';
      if (moderation !== undefined) {
        if (await moderation.wasDeleted()) throw new Stop({ kind: 'done' });
        // A review already there (its row's stamp emptied since) keeps what is kept beside it.
        const there = await trx.selectFrom(reviews.id).select('app' as never).where('app' as never, '=', input.app as never).where('subject_table' as never, '=', input.tableRef as never).where('subject_key' as never, '=', subjectKey as never).executeTakeFirst();
        if (there !== undefined) throw new Stop({ kind: 'done' });
        const since = new Date(now.getTime() - COPY_DAYS * 86_400_000).toISOString();
        const submitted = column('submitted_at');
        const others = (await trx
          .selectFrom(reviews.id)
          .select(['body', 'person_table', 'person_key'] as never)
          .where('app' as never, '=', input.app as never)
          .where('submitted_at' as never, '>=', (submitted === undefined ? since : bindWriteValue(submitted, since, dialect)) as never)
          .orderBy('submitted_at' as never, 'desc')
          .limit(COPY_READ)
          .execute()) as Row[];
        const copyKeys = new Set(others.filter((other) => !(textOf(other['person_table']) === values['person_table'] && textOf(other['person_key']) === personKey)).flatMap((other) => copyKey(typeof other['body'] === 'string' ? other['body'] : null) ?? []));
        const reasons = filterReview({ title: sent.title, body: sent.body, shownName: shown, locale: moderation.locale, own: moderation.own, spared: [...moderation.spared, textOf(name?.value), named], othersCopyKeys: copyKeys });
        const settings = word.publish === undefined ? NO_PUBLISH : await publishSettingsOf(trx, moderation.table, word.publish);
        const may = word.publish?.mayPublish === undefined ? true : (say.mayShow ?? yesNo((await followPath(trx, view, table, row, word.publish.mayPublish, 'column'))?.value) === true);
        const decision = decidePublish(settings, reasons, may);
        state = decision.state;
        values['state'] = state;
        await moderation.keepHold({ reasons, private: decision.private, mode: settings.mode, held: decision.held });
      }
      await keepSay(trx, dialect, view, table, row, word, say);
      try {
        await trx.insertInto(reviews.id).values(values as never).execute();
      } catch (error) {
        if (isUniqueViolation(error)) throw new Stop({ kind: 'done' });
        throw error;
      }
      // Published at once: in the totals in the same transaction.
      if (state === 'published' && moderation?.totals !== null && moderation?.totals !== undefined) await applyTotals(trx, dialect, moderation.totals, null, values);
      let stampIt = trx.updateTable(table.id).set({ [word.stamp]: bindWriteValue(stamp, at, dialect) } as never);
      for (const [key, value] of Object.entries(pk)) stampIt = stampIt.where(trx.dynamic.ref(key), '=', value as never);
      const result = await stampIt.where(trx.dynamic.ref(word.stamp), 'is', null).executeTakeFirst();
      if (Number(result.numUpdatedRows ?? 0) === 0) throw new Stop({ kind: 'done' });
      const after = ((await fetchByPk(trx, table, pk)) ?? { ...row, [word.stamp]: at }) as Row;
      return { kind: 'taken' as const, reviewedAt: at, before: row, after, state };
    });
  } catch (error) {
    if (error instanceof Stop) return error.outcome;
    throw error;
  }
}

/** What the person said themselves, for the word's paths that ask them: nothing for a path the word names none of. */
function personSays(word: Review, sent: ReviewSent): { mayShow: boolean | undefined; showName: boolean | undefined } {
  const mayShow = word.publish?.mayPublish === undefined ? undefined : sent.mayShow;
  // A name is shown only on a review that may be shown at all.
  const showName = word.publish?.showAs === undefined || sent.showName === undefined ? undefined : sent.showName && mayShow !== false;
  return { mayShow, showName };
}

/**
 * The person's say, written where the word's paths end, in the take's own transaction: their "you may show my
 * review" as given, and their name choice as the first of `showAs.name` when they chose their name. A "no name" leaves
 * a value that shows none as it is, and empties one that shows a name (where the column takes none).
 */
async function keepSay(db: Db, dialect: Dialect, view: SnapshotView, table: ResolvedTable, row: Row, word: Review, say: { mayShow: boolean | undefined; showName: boolean | undefined }): Promise<void> {
  const publish = word.publish;
  if (publish === undefined) return;
  const writes: { path: readonly string[]; value: (current: unknown, nullable: boolean) => unknown }[] = [];
  if (publish.mayPublish !== undefined && say.mayShow !== undefined) {
    const value = say.mayShow;
    writes.push({ path: publish.mayPublish, value: () => value });
  }
  if (publish.showAs !== undefined && say.showName !== undefined) {
    const { name } = publish.showAs;
    const chose = say.showName;
    writes.push({ path: publish.showAs.path, value: (current, nullable) => (chose ? name[0] : oneOf(current, name) && nullable ? null : current) });
  }
  for (const one of writes) {
    const reached = one.path.length === 1 ? { table, row } : await followPath(db, view, table, row, one.path.slice(0, -1), 'row');
    const columnName = one.path[one.path.length - 1]!;
    const column = reached?.table.columns.get(columnName);
    if (reached === null || reached === undefined || column === undefined || reached.table.primaryKey.length === 0) continue;
    const current = reached.row[columnName];
    const next = one.value(current, column.nullable);
    if (next === current) continue;
    // SQLite keeps a yes or no as 1 or 0, and binds no boolean.
    const bound = next === null ? null : typeof next === 'boolean' && dialect === 'sqlite' ? (next ? 1 : 0) : bindWriteValue(column, next, dialect);
    let update = db.updateTable(reached.table.id).set({ [columnName]: bound } as never);
    for (const key of reached.table.primaryKey) update = update.where(db.dynamic.ref(key), '=', reached.row[key] as never);
    await update.execute();
  }
}

/** Whether the review shows its person's name: always, unless the word's `showAs` says the person chose otherwise. */
async function showsName(db: Db, view: SnapshotView, table: ResolvedTable, row: Row, word: Review): Promise<boolean> {
  const showAs = word.publish?.showAs;
  if (showAs === undefined) return true;
  const found = await followPath(db, view, table, row, showAs.path, 'column');
  return found !== null && oneOf(found.value, showAs.name);
}

/** The name a review would show for this row's person, as `takeReview` would cut it (empty: the fallback word); null when the row reaches nobody. */
export async function shownNameFor(db: Db, view: SnapshotView, table: ResolvedTable, row: Row, word: Review): Promise<string | null> {
  const person = await followPath(db, view, table, row, word.person, 'row');
  if (person === null) return null;
  if (!(await showsName(db, view, table, row, word))) return '';
  return 'full' in word.shownName ? shownNameOfFull(person.row[word.shownName.full]) : shownNameOf(person.row[word.shownName.first], word.shownName.last === undefined ? '' : person.row[word.shownName.last]);
}

/** Whether a row may be reviewed now: not stamped, and its `when` holds. */
/**
 * Whether the person of a row proved who they are when it was made, by the word's `proved` path: true when the
 * word names none (every row's person counts as proved, as before the word had one).
 */
export async function reviewProved(db: Db, view: SnapshotView, table: ResolvedTable, row: Row, word: Review): Promise<boolean> {
  if (word.proved === undefined) return true;
  const found = await followPath(db, view, table, row, word.proved, 'column');
  return found !== null && yesNo(found.value) === true;
}

export async function reviewOpen(db: Db, view: SnapshotView, table: ResolvedTable, row: Row, word: Review): Promise<boolean> {
  const stamped = row[word.stamp];
  if (stamped !== null && stamped !== undefined && stamped !== '') return false;
  const when = await followPath(db, view, table, row, word.when.path, 'column');
  return when !== null && oneOf(when.value, word.when.in);
}

/** For a refusal of a database in use (two writers at once): the run is told to try again. */
export function lostToAnother(error: unknown): boolean {
  const code = (error as { code?: unknown; errno?: unknown } | null)?.code;
  const errno = (error as { errno?: unknown } | null)?.errno;
  return code === 'SQLITE_BUSY' || code === '40P01' || code === '40001' || errno === 1213 || code === 'ER_LOCK_DEADLOCK';
}

