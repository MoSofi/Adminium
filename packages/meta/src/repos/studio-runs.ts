// SPDX-License-Identifier: AGPL-3.0-only
/**
 * studioRunsRepo — adminium_studio_runs (0233): the Adminium Studio runs this
 * server started, so a long job is polled by its own person alone, after a
 * restart too, and its results are kept once.
 *
 * KEEPING IS ONE CLAIM. The poll that finds a run done takes it from
 * `running` to `storing` in one statement; only the poll whose statement
 * took it keeps the results, then writes them with `finish`. A claim older
 * than `staleBefore` is a poll that died: the next takes it over. A poll
 * that fails while keeping gives the claim back (`release`).
 */
import type { MetaDb } from '../connect.js';
import { packJson, readJson } from './util.js';

export const STUDIO_RUN_STATES = ['running', 'storing', 'done', 'failed', 'refused', 'expired'] as const;
export type StudioRunState = (typeof STUDIO_RUN_STATES)[number];

/** How long a run's row is kept: a week from when it was made. */
export const STUDIO_RUN_KEEP_MS = 7 * 86_400_000;

export interface StudioRunRow {
  id: string;
  userId: string;
  preset: string;
  appKey: string | null;
  connectionId: string | null;
  state: StudioRunState;
  /** The results as this server answers them (file ids for pictures and files), once kept. */
  results: unknown[] | null;
  fileIds: string[];
  notes: string[];
  createdAt: number;
  claimedAt: number | null;
  finishedAt: number | null;
}

const stateOf = (value: string): StudioRunState => ((STUDIO_RUN_STATES as readonly string[]).includes(value) ? (value as StudioRunState) : 'running');
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);
const finished = (state: StudioRunState): boolean => state === 'done' || state === 'failed' || state === 'refused' || state === 'expired';

export function studioRunsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** A run Studio answered: running, or already done with its results kept. A second record of the same id changes nothing. */
    async record(input: { id: string; userId: string; preset: string; appKey: string | null; connectionId: string | null; state: StudioRunState; results?: unknown[] | null; fileIds?: string[]; notes?: string[] }, at: number): Promise<void> {
      const exists = await db.selectFrom('adminium_studio_runs').select('id').where('id', '=', input.id).executeTakeFirst();
      if (exists !== undefined) return;
      await db
        .insertInto('adminium_studio_runs')
        .values({
          id: input.id,
          userId: input.userId,
          preset: input.preset,
          appKey: input.appKey,
          connectionId: input.connectionId,
          state: input.state,
          results: input.results == null ? null : packJson(input.results),
          fileIds: packJson(input.fileIds ?? []),
          notes: packJson(input.notes ?? []),
          createdAt: at,
          claimedAt: null,
          finishedAt: finished(input.state) ? at : null,
        })
        .execute();
    },

    async find(id: string): Promise<StudioRunRow | null> {
      const row = await db.selectFrom('adminium_studio_runs').selectAll().where('id', '=', id).executeTakeFirst();
      if (row === undefined) return null;
      const results = row.results == null ? null : readJson<unknown>(row.results);
      return {
        id: row.id,
        userId: row.userId,
        preset: row.preset,
        appKey: row.appKey,
        connectionId: row.connectionId,
        state: stateOf(row.state),
        results: Array.isArray(results) ? results : null,
        fileIds: strings(row.fileIds == null ? [] : readJson(row.fileIds)),
        notes: strings(row.notes == null ? [] : readJson(row.notes)),
        createdAt: Number(row.createdAt),
        claimedAt: row.claimedAt == null ? null : Number(row.claimedAt),
        finishedAt: row.finishedAt == null ? null : Number(row.finishedAt),
      };
    },

    /** Takes a running run (or one whose claim is older than `staleBefore`) to keep its results: true for the poll that took it. */
    async claim(id: string, at: number, staleBefore: number): Promise<boolean> {
      const res = await db
        .updateTable('adminium_studio_runs')
        .set({ state: 'storing', claimedAt: at })
        .where('id', '=', id)
        .where((eb) => eb.or([eb('state', '=', 'running'), eb.and([eb('state', '=', 'storing'), eb('claimedAt', '<', staleBefore)])]))
        .executeTakeFirst();
      return Number(res.numUpdatedRows) > 0;
    },

    /** Gives a claim back: the next poll keeps the results. */
    async release(id: string): Promise<void> {
      await db.updateTable('adminium_studio_runs').set({ state: 'running', claimedAt: null }).where('id', '=', id).where('state', '=', 'storing').execute();
    },

    /** A run's end: done with its results as kept, or failed, refused or expired with none. */
    async finish(id: string, input: { state: Exclude<StudioRunState, 'running' | 'storing'>; results?: unknown[] | null; fileIds?: string[]; notes?: string[] }, at: number): Promise<void> {
      await db
        .updateTable('adminium_studio_runs')
        .set({
          state: input.state,
          results: input.results == null ? null : packJson(input.results),
          fileIds: packJson(input.fileIds ?? []),
          notes: packJson(input.notes ?? []),
          claimedAt: null,
          finishedAt: at,
        })
        .where('id', '=', id)
        .execute();
    },

    /** Rows made before `before` go (the nightly sweep: a week back). Answers how many. */
    async gc(before: number): Promise<number> {
      const res = await db.deleteFrom('adminium_studio_runs').where('createdAt', '<', before).executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}

export type StudioRunsRepo = ReturnType<typeof studioRunsRepo>;
