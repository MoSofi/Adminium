// SPDX-License-Identifier: MIT
/**
 * jobsRepo — adminium_jobs, the table-backed queue.
 *
 * Portable claim: a candidate SELECT followed by `UPDATE … WHERE id = ?
 * AND status = 'pending'` — affected-rows 0 means another worker won; try
 * the next candidate. No `SELECT … FOR UPDATE SKIP LOCKED` (not on
 * SQLite), no `UPDATE … LIMIT` (not portable).
 */

import { createHash } from 'node:crypto';

import { sql, type Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { jobPriorityOf } from '../job-order.js';
import { jobPayloadSchema, jobStatusSchema, type JobStatus } from '../schema/json-payloads.js';
import type { AdminiumJobsTable } from '../schema/tables.js';
import { DAY_MS, packJson, readJson, rowsInOrder } from './util.js';

/** A running job whose lock is older than this is reclaimable. */
export const JOB_STALE_LOCK_MS = 5 * 60_000;

/**
 * How often a worker refreshes the lock of a job it is running. A fifth of
 * the stale window: four refreshes in a row have to fail before a live run
 * looks abandoned.
 */
export const JOB_LOCK_REFRESH_MS = JOB_STALE_LOCK_MS / 5;

/** First-retry delay; retry n waits `backoffBaseMs * 2^(n-1)` (server backoff spec). */
export const JOB_BACKOFF_BASE_MS = 30_000;

/** The job that goes on with an erasure (`privacy/erase-plan.ts` in the server). */
const ERASE_AGAIN = 'privacy.erase.again';
/** What the columns hold. PostgreSQL and MySQL refuse a longer text, SQLite keeps any. */
export const JOB_DEDUPE_KEY_WIDTH = 120;
export const JOB_LOCKED_BY_WIDTH = 60;

/** The text's beginning, for a person who reads the table, and a hash of all of it: the same text always gives the same, two texts never do. */
function hashed(text: string, width: number, digits: number): string {
  const digest = createHash('sha256').update(text).digest('hex').slice(0, digits);
  // Never half of a character that takes two places.
  return `${text.slice(0, width - digits - 1).replace(/[\uD800-\uDBFF]$/, '')}~${digest}`;
}

/** A dedupe key as the table holds it where the key itself does not fit, or MySQL takes it for another's. */
const hashedKey = (key: string): string => hashed(key, JOB_DEDUPE_KEY_WIDTH, 40);

/** The name a worker locks its jobs with: a long host name is shortened, or no job of that server could be claimed. */
export function jobWorkerName(name: string): string {
  return name.length <= JOB_LOCKED_BY_WIDTH ? name : hashed(name, JOB_LOCKED_BY_WIDTH, 16);
}

export interface Job {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  priority: number;
  runAt: number;
  attempts: number;
  maxAttempts: number;
  lockedBy: string | null;
  lockedAt: number | null;
  dedupeKey: string | null;
  lastError: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface EnqueueJobInput {
  kind: string;
  payload: Record<string, unknown>;
  runAt?: number;
  /** Its kind's own when left out (`job-order.ts`). */
  priority?: number;
  maxAttempts?: number;
  /**
   * Collapses duplicates while a job with the same key is pending/running. Any
   * length: names of tables and rows go in whole, never cut or hashed by the
   * caller. One that does not fit its column is shortened here.
   */
  dedupeKey?: string | null;
}

function mapJob(row: Selectable<AdminiumJobsTable>): Job {
  return {
    id: row.id,
    kind: row.kind,
    payload: readJson<Record<string, unknown>>(row.payload),
    status: jobStatusSchema.parse(row.status),
    priority: row.priority,
    runAt: row.runAt,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    lockedBy: row.lockedBy,
    lockedAt: row.lockedAt,
    dedupeKey: row.dedupeKey,
    lastError: row.lastError,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  };
}

export function jobsRepo(meta: MetaDb) {
  const { db } = meta;

  async function findById(id: string): Promise<Job | null> {
    const row = await db.selectFrom('adminium_jobs').selectAll().where('id', '=', id).executeTakeFirst();
    return row ? mapJob(row) : null;
  }

  /** Whether a row the database found for `key` is this key's: MySQL also finds one that differs by capitals or accents alone. */
  const isOf = (row: { dedupeKey: string | null }, key: string): boolean => row.dedupeKey === key || row.dedupeKey === hashedKey(key);

  return {
    findById,

    /**
     * Enqueue a job. With a `dedupeKey`, an existing pending/running job with
     * the same key is returned instead of inserting (the unique index is the
     * hard guarantee underneath). A key is looked for whole and shortened: SQLite
     * may hold a long one whole, queued before long keys were shortened.
     */
    async enqueue(input: EnqueueJobInput, at: number = Date.now()): Promise<Job> {
      const payload = jobPayloadSchema.parse(input.payload);
      const key = input.dedupeKey ?? null;
      let dedupeKey = key;
      if (key !== null) {
        const found = await db
          .selectFrom('adminium_jobs')
          .selectAll()
          .where('dedupeKey', 'in', [key, hashedKey(key)])
          .execute();
        const existing = found.find((row) => isOf(row, key));
        if (existing) return mapJob(existing);
        // Found, and not this key's: `SKU-a` waits while `SKU-A` is asked for on MySQL, whose unique index would refuse it.
        if (key.length > JOB_DEDUPE_KEY_WIDTH || found.length > 0) dedupeKey = hashedKey(key);
      }
      const row = {
        id: newId('job'),
        kind: input.kind,
        payload: packJson(payload),
        status: 'pending',
        priority: input.priority ?? jobPriorityOf(input.kind),
        runAt: input.runAt ?? at,
        attempts: 0,
        maxAttempts: input.maxAttempts ?? 3,
        lockedBy: null,
        lockedAt: null,
        dedupeKey,
        lastError: null,
        createdAt: at,
        startedAt: null,
        finishedAt: null,
      };
      await db.insertInto('adminium_jobs').values(row).execute();
      return mapJob(row as Selectable<AdminiumJobsTable>);
    },

    /** The jobs of a kind that were not called off, oldest first: to run, running, ended or given up. */
    async keptOfKind(kind: string): Promise<Job[]> {
      const rows = await rowsInOrder(db, 'adminium_jobs', db.selectFrom('adminium_jobs').select('id').where('kind', '=', kind).where('status', '<>', 'cancelled').orderBy('createdAt').orderBy('id'));
      return rows.map(mapJob);
    },

    /** The jobs of a kind still to run or running: how many checks are under way (the per-source bound). */
    async activeOfKind(kind: string): Promise<Job[]> {
      const rows = await db.selectFrom('adminium_jobs').selectAll().where('kind', '=', kind).where('status', 'in', ['pending', 'running']).execute();
      return rows.map(mapJob);
    },

    /** Whether a job that holds one of these keys is running, or due and waiting for its turn. One put off after a failure is neither. */
    async anyDue(dedupeKeys: readonly string[], at: number = Date.now()): Promise<boolean> {
      for (let from = 0; from < dedupeKeys.length; from += 250) {
        const spelled = new Set(dedupeKeys.slice(from, from + 250).flatMap((key) => [key, hashedKey(key)]));
        const rows = await db
          .selectFrom('adminium_jobs')
          .select('dedupeKey')
          .where('dedupeKey', 'in', [...spelled])
          .where('status', 'in', ['pending', 'running'])
          .where('runAt', '<=', at)
          .execute();
        if (rows.some((row) => row.dedupeKey !== null && spelled.has(row.dedupeKey))) return true;
      }
      return false;
    },

    /** The job holding `dedupeKey` that has not finished yet (waiting or running), or null. */
    async active(dedupeKey: string): Promise<Job | null> {
      const rows = await db
        .selectFrom('adminium_jobs')
        .selectAll()
        .where('dedupeKey', 'in', [dedupeKey, hashedKey(dedupeKey)])
        .where('status', 'in', ['pending', 'running'])
        .execute();
      const row = rows.find((one) => isOf(one, dedupeKey));
      return row === undefined ? null : mapJob(row);
    },

    /** Whether a job whose `dedupeKey` begins with `prefix` has not finished yet, the one of the key `but` apart: a chain of jobs that number their keys. */
    async anyActiveOf(prefix: string, but?: string): Promise<boolean> {
      let query = db.selectFrom('adminium_jobs').select('id').where('dedupeKey', 'like', `${prefix}%`).where('status', 'in', ['pending', 'running']);
      if (but !== undefined) query = query.where('dedupeKey', '<>', but);
      return (await query.limit(1).executeTakeFirst()) !== undefined;
    },

    /**
     * Claim the next due job for `workerId` using the portable UPDATE guard.
     * Considers pending jobs due at `at` (priority desc, run_at asc, id asc)
     * and stale running jobs (lock older than `staleLockMs`). Returns null
     * when nothing is claimable.
     *
     * With `turnBelow`, the jobs of a priority from 0 up to below it come
     * first this once, the longest waiting of them before the others: their
     * turn after several jobs that went ahead (`job-order.ts`). Where none of
     * them is due, the order is the usual one.
     *
     * `kinds`: only jobs of these, or none of these.
     */
    async claim(
      workerId: string,
      at: number = Date.now(),
      staleLockMs: number = JOB_STALE_LOCK_MS,
      turnBelow: number | null = null,
      kinds: { only?: readonly string[]; not?: readonly string[] } = {},
    ): Promise<Job | null> {
      const priority = sql.ref('priority');
      const theirTurn = sql`${priority} >= 0 and ${priority} < ${sql.lit(turnBelow ?? 0)}`;
      // What the guard needs, never the payload: a sort carrying one past MySQL's sort buffer would stop every job.
      const candidates = await db
        .selectFrom('adminium_jobs')
        .select(['id', 'status', 'attempts', 'lockedAt'])
        .where((eb) =>
          eb.or([
            eb.and([eb('status', '=', 'pending'), eb('runAt', '<=', at)]),
            eb.and([eb('status', '=', 'running'), eb('lockedAt', '<', at - staleLockMs)]),
          ]),
        )
        .$if(kinds.only !== undefined, (query) => query.where('kind', 'in', kinds.only!))
        .$if((kinds.not?.length ?? 0) > 0, (query) => query.where('kind', 'not in', kinds.not!))
        .$if(turnBelow !== null, (query) => query.orderBy(sql`case when ${theirTurn} then 0 else 1 end`))
        .orderBy(turnBelow === null ? sql`${priority}` : sql`case when ${theirTurn} then 0 else ${priority} end`, 'desc')
        .orderBy('runAt', 'asc')
        .orderBy('id', 'asc')
        .limit(5)
        .execute();

      for (const candidate of candidates) {
        let guard = db
          .updateTable('adminium_jobs')
          .set({
            status: 'running',
            lockedBy: jobWorkerName(workerId),
            lockedAt: at,
            startedAt: at,
            attempts: candidate.attempts + 1,
          })
          .where('id', '=', candidate.id)
          .where('status', '=', candidate.status);
        // Reclaiming a stale lock: make sure nobody re-locked it meanwhile.
        if (candidate.status === 'running') {
          guard = guard.where('lockedAt', '=', candidate.lockedAt);
        }
        const res = await guard.executeTakeFirst();
        if (Number(res.numUpdatedRows) === 1) {
          return await findById(candidate.id);
        }
        // Affected-rows 0: another worker won this candidate — try the next.
      }
      return null;
    },

    /**
     * Push a running job's lock forward: what a worker does while its handler
     * is still in flight, so a long run is never mistaken for a crashed one.
     * Guarded on the holder — `false` means the lock is no longer `workerId`'s
     * (reclaimed, or the job ended).
     */
    async refreshLock(id: string, workerId: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_jobs')
        .set({ lockedAt: at })
        .where('id', '=', id)
        .where('status', '=', 'running')
        .where('lockedBy', '=', jobWorkerName(workerId))
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** Success: terminal state; dedupe key released for reuse. */
    async complete(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_jobs')
        .set({ status: 'succeeded', finishedAt: at, dedupeKey: null, lockedBy: null, lockedAt: null })
        .where('id', '=', id)
        .where('status', '=', 'running')
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Failure: retries with exponential backoff until `max_attempts`, then
     * lands in terminal `failed` (dedupe key released).
     */
    async fail(
      id: string,
      error: string,
      at: number = Date.now(),
      backoffBaseMs: number = JOB_BACKOFF_BASE_MS,
    ): Promise<Job | null> {
      const job = await findById(id);
      if (!job || job.status !== 'running') return null;
      if (job.attempts >= job.maxAttempts) {
        await db
          .updateTable('adminium_jobs')
          .set({ status: 'failed', finishedAt: at, lastError: error, dedupeKey: null, lockedBy: null, lockedAt: null })
          .where('id', '=', id)
          .where('status', '=', 'running')
          .execute();
      } else {
        const delay = backoffBaseMs * 2 ** Math.max(0, job.attempts - 1);
        await db
          .updateTable('adminium_jobs')
          .set({ status: 'pending', runAt: at + delay, lastError: error, lockedBy: null, lockedAt: null })
          .where('id', '=', id)
          .where('status', '=', 'running')
          .execute();
      }
      return await findById(id);
    },

    /** A job that failed for good, started again from its first try. False when it is not failed (any more). */
    async startAgain(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_jobs')
        .set({ status: 'pending', attempts: 0, runAt: at, finishedAt: null, lastError: null, lockedBy: null, lockedAt: null })
        .where('id', '=', id)
        .where('status', '=', 'failed')
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async cancel(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_jobs')
        .set({ status: 'cancelled', finishedAt: at, dedupeKey: null, lockedBy: null, lockedAt: null })
        .where('id', '=', id)
        .where('status', '=', 'pending')
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Replace a job's payload while it runs: what it hands on to the next job
     * of its kind (the rows a minute job leaves alone for a while). Checked
     * like any payload.
     */
    async setPayload(id: string, payload: Record<string, unknown>): Promise<void> {
      await db.updateTable('adminium_jobs').set({ payload: packJson(jobPayloadSchema.parse(payload)) }).where('id', '=', id).execute();
    },

    /**
     * The payloads of the jobs of a kind that ended — succeeded, or failed for
     * good (what a failed job handed on before it stopped counts too) — due
     * since `since`, newest first.
     */
    async recentPayloads(kind: string, since: number, limit = 200): Promise<Record<string, unknown>[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_jobs',
        db
          .selectFrom('adminium_jobs')
          .select('id')
          .where('status', 'in', ['succeeded', 'failed'])
          .where('runAt', '>=', since)
          .where('kind', '=', kind)
          .orderBy('runAt', 'desc')
          .limit(limit),
      );
      return rows.map((row) => readJson<Record<string, unknown>>(row.payload));
    },

    /**
     * The jobs of a kind that are still to run, running, or that succeeded,
     * due or finished at or after `since`: what a day's mail through a relay
     * counts against its caps. Oldest first.
     */
    async ofKindSince(kind: string, since: number): Promise<Job[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_jobs',
        db
          .selectFrom('adminium_jobs')
          .select('id')
          .where('kind', '=', kind)
          .where('status', 'in', ['pending', 'running', 'succeeded'])
          .where((eb) => eb.or([eb('runAt', '>=', since), eb('finishedAt', '>=', since)]))
          .orderBy('runAt', 'asc'),
      );
      return rows.map(mapJob);
    },

    /**
     * Retention `jobs` policy: succeeded/cancelled past `retentionDays`,
     * failed kept twice as long. A failed erasure that still has something to
     * do (`privacy.erase.again`: its payload is emptied once nothing is left)
     * is kept until somebody finishes it: it alone says that it is not.
     */
    async gc(at: number = Date.now(), retentionDays = 30): Promise<number> {
      const cutoff = at - retentionDays * DAY_MS;
      const failedCutoff = at - 2 * retentionDays * DAY_MS;
      const res = await db
        .deleteFrom('adminium_jobs')
        .where((eb) =>
          eb.or([
            eb.and([eb('status', 'in', ['succeeded', 'cancelled']), eb('finishedAt', '<', cutoff)]),
            eb.and([eb('status', '=', 'failed'), eb('finishedAt', '<', failedCutoff), eb('kind', '<>', ERASE_AGAIN)]),
          ]),
        )
        .executeTakeFirst();
      const erasures = await db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', ERASE_AGAIN).where('status', '=', 'failed').where('finishedAt', '<', failedCutoff).execute();
      const over = erasures.filter((row) => Object.keys(readJson<object>(row.payload)).length === 0).map((row) => row.id);
      if (over.length > 0) await db.deleteFrom('adminium_jobs').where('id', 'in', over).execute();
      return Number(res.numDeletedRows) + over.length;
    },
  };
}

export type JobsRepo = ReturnType<typeof jobsRepo>;
