// SPDX-License-Identifier: MIT
/**
 * translationRunsRepo — adminium_translation_runs.
 *
 * One fill of one language of one package by a model: what it may spend
 * (`capTokens`), what it holds back for the call in flight
 * (`reservedTokens`), what it spent (`spentIn`, `spentOut`), how it stands
 * (`status`), the keys whose answer failed (`failedKeys`), and its working
 * state (`detail`, the server's own JSON).
 *
 * A run is worked through by a chain of short jobs; `jobId` names the one at
 * the head. Every write a batch makes is guarded by it, so a job that is no
 * longer the head (a pause left it waiting, a resume queued another) changes
 * nothing. What the words themselves are is in `adminium_translations`, each
 * row marked with the run that wrote it.
 */
import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumTranslationRunsTable } from '../schema/tables.js';
import { affected, packJson, readJsonOrNull, rowsInOrder } from './util.js';

/** `undone`: a person undid it: what it wrote and nobody approved or changed is gone, and it writes no more. */
export const TRANSLATION_RUN_STATUSES = ['queued', 'running', 'paused', 'done', 'cancelled', 'failed', 'undone'] as const;
export type TranslationRunStatus = (typeof TRANSLATION_RUN_STATUSES)[number];
/** A run that may still write: a batch may be in hand or queued. */
export const OPEN_RUN_STATUSES: readonly TranslationRunStatus[] = ['queued', 'running'];

export interface TranslationRun {
  id: string;
  scope: string;
  install: string;
  locale: string;
  connectionId: string | null;
  model: string | null;
  capTokens: number;
  reservedTokens: number;
  spentIn: number;
  spentOut: number;
  status: TranslationRunStatus;
  failedKeys: unknown;
  startedBy: string | null;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
  jobId: string | null;
  detail: unknown;
}

export interface CreateTranslationRunInput {
  scope: string;
  install: string;
  locale: string;
  connectionId: string | null;
  model: string | null;
  capTokens: number;
  startedBy: string | null;
  detail: unknown;
  status?: TranslationRunStatus | undefined;
}

export interface TranslationRunPatch {
  status?: TranslationRunStatus | undefined;
  capTokens?: number | undefined;
  detail?: unknown;
  failedKeys?: unknown;
  finishedAt?: number | null | undefined;
  jobId?: string | null | undefined;
  reservedTokens?: number | undefined;
}

/** Which row a write may touch: only while the run is in one of `statuses`, and only from the head job `jobId`. */
export interface TranslationRunGuard {
  statuses?: readonly TranslationRunStatus[] | undefined;
  jobId?: string | undefined;
}

const num = (value: number | string | bigint | null): number | null => (value === null ? null : Number(value));

function decode(row: Selectable<AdminiumTranslationRunsTable>): TranslationRun {
  return {
    id: row.id,
    scope: row.scope,
    install: row.install,
    locale: row.locale,
    connectionId: row.connectionId,
    model: row.model,
    capTokens: Number(row.capTokens),
    reservedTokens: Number(row.reservedTokens),
    spentIn: Number(row.spentIn),
    spentOut: Number(row.spentOut),
    status: (TRANSLATION_RUN_STATUSES as readonly string[]).includes(row.status) ? (row.status as TranslationRunStatus) : 'failed',
    failedKeys: readJsonOrNull(row.failedKeys),
    startedBy: row.startedBy,
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
    finishedAt: num(row.finishedAt),
    jobId: row.jobId,
    detail: readJsonOrNull(row.detail),
  };
}

export function translationRunsRepo(meta: MetaDb) {
  const { db } = meta;

  return {
    async create(input: CreateTranslationRunInput, at: number = Date.now()): Promise<TranslationRun> {
      const id = newId('trr');
      await db
        .insertInto('adminium_translation_runs')
        .values({
          id,
          scope: input.scope,
          install: input.install,
          locale: input.locale,
          connectionId: input.connectionId,
          model: input.model,
          capTokens: input.capTokens,
          reservedTokens: 0,
          spentIn: 0,
          spentOut: 0,
          status: input.status ?? 'queued',
          failedKeys: null,
          startedBy: input.startedBy,
          createdAt: at,
          updatedAt: at,
          finishedAt: null,
          jobId: null,
          detail: packJson(input.detail),
        })
        .execute();
      const made = await this.get(id);
      if (made === null) throw new Error(`translation run vanished after insert: ${id}`);
      return made;
    },

    async get(id: string): Promise<TranslationRun | null> {
      const row = await db.selectFrom('adminium_translation_runs').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /** One language's runs of one package and install, the newest first. */
    async list(which: { scope: string; install: string; locale: string; limit?: number | undefined }): Promise<TranslationRun[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_translation_runs',
        db
          .selectFrom('adminium_translation_runs')
          .select('id')
          .where('scope', '=', which.scope)
          .where('install', '=', which.install)
          .where('locale', '=', which.locale)
          .orderBy('createdAt', 'desc')
          .orderBy('id', 'desc')
          .limit(which.limit ?? 20),
      );
      return rows.map(decode);
    },

    /** Every run in one of `statuses`: what a start looks through for runs to pick up again. */
    async listByStatus(statuses: readonly TranslationRunStatus[]): Promise<TranslationRun[]> {
      if (statuses.length === 0) return [];
      const rows = await rowsInOrder(db, 'adminium_translation_runs', db.selectFrom('adminium_translation_runs').select('id').where('status', 'in', [...statuses]).orderBy('createdAt', 'asc'));
      return rows.map(decode);
    },

    /** Changes a run, only as `guard` allows; false when it did not (another status, another head). */
    async update(id: string, patch: TranslationRunPatch, guard: TranslationRunGuard = {}, at: number = Date.now()): Promise<boolean> {
      let query = db
        .updateTable('adminium_translation_runs')
        .set({
          ...(patch.status === undefined ? {} : { status: patch.status }),
          ...(patch.capTokens === undefined ? {} : { capTokens: patch.capTokens }),
          ...(patch.detail === undefined ? {} : { detail: packJson(patch.detail) }),
          ...(patch.failedKeys === undefined ? {} : { failedKeys: packJson(patch.failedKeys) }),
          ...(patch.finishedAt === undefined ? {} : { finishedAt: patch.finishedAt }),
          ...(patch.jobId === undefined ? {} : { jobId: patch.jobId }),
          ...(patch.reservedTokens === undefined ? {} : { reservedTokens: patch.reservedTokens }),
          updatedAt: at,
        })
        .where('id', '=', id);
      if (guard.statuses !== undefined) query = query.where('status', 'in', [...guard.statuses]);
      if (guard.jobId !== undefined) query = query.where('jobId', '=', guard.jobId);
      return affected((await query.executeTakeFirst()).numUpdatedRows) > 0;
    },

    /**
     * Holds `tokens` back for the call the head job is about to make; false when the job is no longer the head or
     * the run no longer runs. One call at a time per run, so the hold is set, not added.
     */
    async reserve(id: string, tokens: number, jobId: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_translation_runs')
        .set({ reservedTokens: Math.max(0, Math.ceil(tokens)), updatedAt: at })
        .where('id', '=', id)
        .where('jobId', '=', jobId)
        .where('status', 'in', ['queued', 'running', 'paused', 'cancelled'])
        .executeTakeFirst();
      return affected(res.numUpdatedRows) > 0;
    },

    /** Counts what a call spent and lets its hold go. Counted whatever became of the run: the provider was paid. */
    async settle(id: string, spent: { input: number; output: number }, at: number = Date.now()): Promise<void> {
      const input = Math.max(0, Math.ceil(spent.input));
      const output = Math.max(0, Math.ceil(spent.output));
      await db
        .updateTable('adminium_translation_runs')
        .set((eb) => ({ spentIn: eb('spentIn', '+', input), spentOut: eb('spentOut', '+', output), reservedTokens: 0, updatedAt: at }))
        .where('id', '=', id)
        .execute();
    },
  };
}

export type TranslationRunsRepo = ReturnType<typeof translationRunsRepo>;
