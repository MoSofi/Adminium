// SPDX-License-Identifier: MIT
/**
 * REMOVING A STRANGER'S FORM ANSWERS, as the engine does it.
 *
 * {@link deleteFormAnswers} is the one function every engine path that
 * deletes answers goes through: a person's erasure (`privacy/erase.ts`) and
 * the keeping sweep below. An answer's files go with it, first: the
 * strangers' file store removes their bytes and its rows (`files.ts`
 * `removeAnswerFiles`, which never throws), then the add-on's own file rows
 * that name the answers are deleted here whatever the store managed (their
 * link to the answer has no delete action, so Postgres and MySQL would
 * refuse the answers' delete while one is left). No path that deletes
 * answers can leave their files behind. The rows are deleted as the
 * system, in batches, never through a staff save (no role's reach, no rule
 * fired: an answer is Adminium's own record, written by Adminium alone).
 *
 * THE KEEPING SWEEP ({@link sweepFormAnswers}). A forms add-on says how long
 * its answers are kept in its own settings table (`answers_months`: a whole
 * number of months; empty keeps them until somebody removes them). The engine
 * reads it, and once a day deletes every answer submitted longer ago than
 * that, through the same function. The add-on runs no timer of its own.
 *
 * THE SAME SWEEP PUTS OLD INVITATIONS RIGHT ({@link forgetUnlinkedAnswerTimes}).
 * Before invitations stopped recording it, an answer with no name and its
 * invitation were stamped with one instant, which could be matched.
 */
import type { Dialect } from '@adminium/engine';
import { ANSWER_INVITATION_COLUMN } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { FastifyBaseLogger } from 'fastify';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { bindWriteValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { ANSWERS_MONTHS_COLUMN, formsAddOnsOn, storedFormsAddOns, type FormsAddOnTables } from './installed.js';
import { again } from '../privacy/again.js';

/** How many answers one statement deletes. */
const BATCH = 200;

/** What removes the strangers' files of some answers of one forms add-on (`FormsFiles.removeAnswerFiles`): never throws. */
export type AnswerFilesRemover = (connectionId: string, addOn: string, answerKeys: readonly string[]) => Promise<number>;

/** Where a forms add-on's answers are, and the files that hang off them. */
export interface AnswersTarget {
  db: Kysely<SourceDatabase>;
  answers: ResolvedTable;
  /** The strangers' files of the answers; null when the add-on keeps none. */
  files: ResolvedTable | null;
  /** The database and the add-on, as the file store names the answers' owner. */
  connectionId: string;
  addOn: string;
  /** The file store's remover; absent, only the add-on's file rows go. */
  removeFiles?: AnswerFilesRemover | undefined;
}

/** The answers' keys, in groups a statement takes. */
function batches<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += BATCH) out.push(items.slice(at, at + BATCH));
  return out;
}

/**
 * Deletes these answers (by their primary key's values) and everything that
 * goes with them. Answers how many answers were deleted, and how many of
 * their files the store removed.
 */
export async function deleteFormAnswers(target: AnswersTarget, keys: readonly unknown[]): Promise<{ answers: number; files: number }> {
  const key = target.answers.primaryKey[0];
  if (key === undefined || keys.length === 0) return { answers: 0, files: 0 };
  let deleted = 0;
  let files = 0;
  for (const group of batches(keys)) {
    // Their files first: the store's bytes and rows, then the add-on's rows that name these answers.
    if (target.removeFiles !== undefined) files += await target.removeFiles(target.connectionId, target.addOn, group.map(String));
    const { files: theirs } = target;
    if (theirs !== null && theirs.columns.has('answer_id')) {
      await again(() => target.db
        .deleteFrom(theirs.id as never)
        .where(sql.ref('answer_id'), 'in', group as never)
        .execute(), target.db);
    }
    const result = await again(() => target.db
      .deleteFrom(target.answers.id as never)
      .where(sql.ref(key), 'in', group as never)
      .executeTakeFirst(), target.db);
    deleted += Number(result.numDeletedRows);
  }
  return { answers: deleted, files };
}

/** The instant `months` calendar months before `now` (the same day of the month, at the same time, in UTC). */
export function monthsBefore(now: number, months: number): number {
  const at = new Date(now);
  const day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() - months);
  // The 31st of a month that has 30 days is its last day.
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  at.setUTCDate(Math.min(day, last));
  return at.getTime();
}

/** How many months a forms add-on keeps its answers; null keeps them until somebody removes them. */
export async function answersMonths(db: Kysely<SourceDatabase>, addOn: Pick<FormsAddOnTables, 'settings'>): Promise<number | null> {
  const settings = addOn.settings;
  if (settings === null || !settings.columns.has(ANSWERS_MONTHS_COLUMN)) return null;
  let query = db.selectFrom(settings.id as never).select(sql.ref(ANSWERS_MONTHS_COLUMN).as('months') as never);
  for (const column of settings.primaryKey) query = query.orderBy(sql.ref(column) as never);
  const row = (await query.limit(1).executeTakeFirst()) as { months?: unknown } | undefined;
  const months = Number(row?.months);
  return row?.months === null || row?.months === undefined || !Number.isInteger(months) || months < 1 ? null : months;
}

/**
 * Takes the answering time off every invitation whose `answered_at` is the
 * very instant of an answer of the same form that names no invitation: the
 * one pattern that ties an unlinked answer to a person. It becomes the time
 * the invitation was sent, as a new one is spent (`invitation.ts`). A linked
 * answer's invitation keeps its time, whatever the survey says today, and so
 * does one whose answer is gone. Answers how many changed; a second pass
 * changes none.
 */
export async function forgetUnlinkedAnswerTimes(db: Kysely<SourceDatabase>, invitations: ResolvedTable, answers: ResolvedTable): Promise<number> {
  const needed = [invitations.columns.has('answered_at'), invitations.columns.has('invited_at'), invitations.columns.has('form_id'), answers.columns.has('form_id'), answers.columns.has('submitted_at')];
  if (needed.includes(false)) return 0;
  const unnamed = answers.columns.has(ANSWER_INVITATION_COLUMN) ? sql`and ${sql.ref(`unlinked.${ANSWER_INVITATION_COLUMN}`)} is null` : sql``;
  const result = await db
    .updateTable(invitations.id as never)
    .set({ answered_at: sql.ref('invited_at') } as never)
    .where(sql<boolean>`${sql.ref('answered_at')} is not null and ${sql.ref('answered_at')} <> ${sql.ref('invited_at')}`)
    .where(
      sql<boolean>`exists (select 1 from ${sql.table(answers.id)} as ${sql.id('unlinked')} where ${sql.ref('unlinked.form_id')} = ${sql.ref(`${invitations.id}.form_id`)} and ${sql.ref('unlinked.submitted_at')} = ${sql.ref(`${invitations.id}.answered_at`)} ${unnamed})`,
    )
    .executeTakeFirst();
  return Number(result.numUpdatedRows);
}

export interface FormAnswersSweepDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  now?: (() => number) | undefined;
  /** The snapshot of a database; the stored one when absent. */
  viewFor?: ((connectionId: string) => Promise<SnapshotView | null>) | undefined;
  /** The strangers' file store's remover: an old answer's files go with it. */
  answerFiles?: AnswerFilesRemover | undefined;
  log?: Pick<FastifyBaseLogger, 'info' | 'warn'> | undefined;
}

/** Deletes the answers each forms add-on keeps no longer (see the header). Answers how many went, per add-on. */
export async function sweepFormAnswers(deps: FormAnswersSweepDeps): Promise<Record<string, number>> {
  const now = (deps.now ?? Date.now)();
  const stored = await storedFormsAddOns(deps.meta);
  const out: Record<string, number> = {};
  for (const connectionId of [...new Set(stored.map((one) => one.connectionId))].sort()) {
    let view: SnapshotView | null;
    try {
      view = deps.viewFor === undefined ? await loadSnapshotView(deps.meta, connectionId, { forOthers: true }) : await deps.viewFor(connectionId);
    } catch {
      view = null;
    }
    if (view === null) continue;
    let handle: { db: Kysely<SourceDatabase>; dialect: Dialect };
    try {
      handle = await deps.manager.data(connectionId);
    } catch {
      // A database that cannot be reached now is swept on a later day.
      continue;
    }
    for (const addOn of await formsAddOnsOn(deps.meta, connectionId, view, stored)) {
      const answers = addOn.answers;
      const submitted = answers?.columns.get('submitted_at');
      const key = answers?.primaryKey[0];
      if (answers === null || submitted === undefined || key === undefined) continue;
      // Before any answer is deleted below, and whatever the add-on keeps: a failure here never stops the keeping sweep.
      if (addOn.invitations !== null) {
        try {
          const forgotten = await forgetUnlinkedAnswerTimes(handle.db, addOn.invitations, answers);
          if (forgotten > 0) deps.log?.info({ addOn: addOn.key, connectionId, forgotten }, 'forms: took the answering time off invitations of unlinked answers');
        } catch (err) {
          deps.log?.warn({ err, addOn: addOn.key, connectionId }, 'forms: could not take the answering time off old invitations; tried again tomorrow');
        }
      }
      const months = await answersMonths(handle.db, addOn);
      if (months === null) continue;
      const before = bindWriteValue(submitted, new Date(monthsBefore(now, months)).toISOString(), handle.dialect);
      let gone = 0;
      for (;;) {
        const due = (await handle.db
          .selectFrom(answers.id as never)
          .select(sql.ref(key).as('key') as never)
          .where(sql.ref('submitted_at'), '<', before as never)
          .limit(BATCH * 5)
          .execute()) as { key: unknown }[];
        if (due.length === 0) break;
        const { answers: deleted } = await deleteFormAnswers({ db: handle.db, answers, files: addOn.files, connectionId, addOn: addOn.key, removeFiles: deps.answerFiles }, due.map((row) => row.key));
        gone += deleted;
        if (deleted === 0 || due.length < BATCH * 5) break;
      }
      if (gone > 0) out[addOn.key] = (out[addOn.key] ?? 0) + gone;
    }
  }
  return out;
}
