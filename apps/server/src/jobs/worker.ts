// SPDX-License-Identifier: MIT
/**
 * In-process polling worker over `adminium_jobs` (background path).
 *
 * Loop: claim via the portable UPDATE guard (`jobsRepo.claim`) → parse the
 * payload against the registered handler's schema → run the handler with a
 * progress/log/cancel context → `complete` or `fail` with exponential backoff
 * (base 30 s, doubling, capped at 1 h) until `maxAttempts`, after which the
 * row lands in terminal `failed` (the dead-letter state). One failing job
 * never kills the process; `stop()` drains in-flight jobs before resolving
 * (graceful shutdown).
 *
 * A stale lock means a crashed worker, so a live one has to keep saying it is
 * alive: while a handler is in flight its lock is refreshed every
 * `lockRefreshMs`. Without that a run longer than the stale window was
 * reclaimed mid-flight — by this worker's own free slot, as readily as by
 * another process.
 *
 * Progress is kept in-memory (`getProgress`) and published on `jobs:<jobId>`
 * — the meta schema has no progress column in wave 0001, and the worker runs
 * in-process with the API, so route reads stay consistent.
 */

import { hostname } from 'node:os';

import { jobWorkerName, jobsRepo, JOB_BACKOFF_BASE_MS, JOB_LOCK_REFRESH_MS, JOB_STALE_LOCK_MS, JOBS_BEFORE_A_TURN, type Job, type JobsRepo, type MetaDb, withPlainReads } from '@adminium/meta';

import { VisitorMap } from '../demo/per-visitor.js';
import type { RealtimeHub } from '../realtime/hub.js';
import type { JobHandlerContext, JobProgress, JobRegistry } from './registry.js';

/** Backoff ceiling: no retry waits longer than an hour. */
export const JOB_BACKOFF_MAX_MS = 3_600_000;

/** Default number of jobs executing concurrently in one worker. */
export const JOB_WORKER_CONCURRENCY = 2;

/** Places beside those, for the short looks that come back every second (`beside` in the registry). */
export const JOB_BESIDE_PLACES = 8;

/** Default idle delay between claim polls. */
export const JOB_POLL_INTERVAL_MS = 1_000;

/** How many finished-job progress snapshots to retain for route reads. */
const PROGRESS_RETENTION = 500;

/** Minimal structured logger (satisfied by `app.log` / pino). */
export interface WorkerLogger {
  info(obj: Record<string, unknown>, msg?: string): void;
  warn(obj: Record<string, unknown>, msg?: string): void;
  error(obj: Record<string, unknown>, msg?: string): void;
}

export interface JobWorkerOptions {
  meta: MetaDb;
  registry: JobRegistry;
  hub: RealtimeHub;
  /** Parallel job slots; default {@link JOB_WORKER_CONCURRENCY}. */
  concurrency?: number | undefined;
  /** Idle poll delay; default {@link JOB_POLL_INTERVAL_MS}. */
  pollIntervalMs?: number | undefined;
  /** `<hostname>:<pid>` unless overridden (tests). */
  workerId?: string | undefined;
  /** First-retry delay; default 30 s (/ repo constant). */
  backoffBaseMs?: number | undefined;
  /** Retry-delay ceiling; default 1 h. */
  backoffMaxMs?: number | undefined;
  /** How often a running job's lock is refreshed; default {@link JOB_LOCK_REFRESH_MS}. */
  lockRefreshMs?: number | undefined;
  /** Clock, injectable for deterministic backoff tests. */
  now?: (() => number) | undefined;
  logger?: WorkerLogger | undefined;
  /**
   * Asked before each job runs: null to run it, else the words it ends
   * `failed` with, unrun and not retried (a trial past its end date,
   * `trial/ended-jobs.ts`).
   */
  held?: ((kind: string) => string | null) | undefined;
  /** Told of a job that failed for the last time (`error-reports/reports.ts`); it must not throw. */
  onFailed?: ((kind: string, error: unknown) => void) | undefined;
}

interface RunningJob {
  /** Whether it has a place beside the queue's. */
  beside: boolean;
  controller: AbortController;
  promise: Promise<void>;
}

const noopLogger: WorkerLogger = { info() {}, warn() {}, error() {} };

/** Channel name for a job's realtime events. */
export function jobChannel(jobId: string): string {
  return `jobs:${jobId}`;
}

export class JobWorker {
  private readonly meta: MetaDb;
  private readonly jobs: JobsRepo;
  private readonly registry: JobRegistry;
  private readonly hub: RealtimeHub;
  private readonly concurrency: number;
  private readonly pollIntervalMs: number;
  private readonly backoffBaseMs: number;
  private readonly backoffMaxMs: number;
  private readonly lockRefreshMs: number;
  private readonly now: () => number;
  private readonly logger: WorkerLogger;
  private readonly held: (kind: string) => string | null;
  private readonly onFailed: ((kind: string, error: unknown) => void) | undefined;
  readonly workerId: string;

  // A visitor's own in a public demo, whose copies may hold jobs of one id.
  private readonly running = new VisitorMap<string, RunningJob>();
  private readonly progressByJob = new VisitorMap<string, JobProgress>();
  /** The jobs taken one after the other ahead of what waits below them, and the lowest priority among them. */
  private ahead = { jobs: 0, lowest: 0 };
  private stopped = true;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(opts: JobWorkerOptions) {
    this.meta = opts.meta;
    this.jobs = jobsRepo(opts.meta);
    this.registry = opts.registry;
    this.hub = opts.hub;
    this.concurrency = opts.concurrency ?? JOB_WORKER_CONCURRENCY;
    this.pollIntervalMs = opts.pollIntervalMs ?? JOB_POLL_INTERVAL_MS;
    this.backoffBaseMs = opts.backoffBaseMs ?? JOB_BACKOFF_BASE_MS;
    this.backoffMaxMs = opts.backoffMaxMs ?? JOB_BACKOFF_MAX_MS;
    this.lockRefreshMs = opts.lockRefreshMs ?? JOB_LOCK_REFRESH_MS;
    this.now = opts.now ?? Date.now;
    this.logger = opts.logger ?? noopLogger;
    this.held = opts.held ?? (() => null);
    this.onFailed = opts.onFailed;
    this.workerId = jobWorkerName(opts.workerId ?? `${hostname()}:${process.pid}`);
  }

  /** Jobs currently executing in this worker. */
  get activeCount(): number {
    return this.running.size;
  }

  /** Last reported progress for a job known to this process, else `null`. */
  getProgress(jobId: string): JobProgress | null {
    return this.progressByJob.get(jobId) ?? null;
  }

  /**
   * Cooperative cancel: aborts the run's signal if this worker is executing
   * the job. Returns whether a running job was signalled.
   */
  requestCancel(jobId: string): boolean {
    const entry = this.running.get(jobId);
    if (entry === undefined) return false;
    entry.controller.abort();
    return true;
  }

  /** Start the poll loop; idempotent. */
  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.schedulePoll(0);
  }

  /** Looks at the queue now instead of at the next poll: somebody waits for what was just queued. Nothing where the loop does not run. */
  nudge(): void {
    if (this.stopped || this.pollTimer === null) return;
    clearTimeout(this.pollTimer);
    void this.poll();
  }

  /**
   * Graceful drain: stop claiming, wait up to `drainTimeoutMs` for in-flight
   * jobs, then abort stragglers and wait for them to settle.
   */
  async stop(opts: { drainTimeoutMs?: number } = {}): Promise<void> {
    this.stopped = true;
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    const drainTimeoutMs = opts.drainTimeoutMs ?? 10_000;
    const inFlight = () => [...this.running.values()].map((r) => r.promise);
    if (this.running.size === 0) return;
    const drained = await withTimeout(Promise.all(inFlight()), drainTimeoutMs);
    if (!drained) {
      this.logger.warn(
        { workerId: this.workerId, jobs: [...this.running.keys()] },
        'drain timeout — aborting in-flight jobs',
      );
      for (const entry of this.running.values()) entry.controller.abort();
      await Promise.all(inFlight());
    }
  }

  /**
   * Deterministic single pass (tests/manual ticks): claims due jobs up to the
   * concurrency limit and resolves when all of them finished. Returns how
   * many jobs this call executed.
   */
  async runOnce(): Promise<number> {
    const batch: Promise<void>[] = [];
    await this.fill((promise) => batch.push(promise));
    await Promise.all(batch);
    return batch.length;
  }

  /** When the next waiting job of this queue may run; null when none waits. */
  async nextDue(): Promise<number | null> {
    const row = await this.meta.db.selectFrom('adminium_jobs').select('runAt').where('status', '=', 'pending').orderBy('runAt').limit(1).executeTakeFirst();
    return row === undefined ? null : Number(row.runAt);
  }

  // --- internals -----------------------------------------------------------------

  /** Takes jobs until the places are full or nothing is due: the queue's own first, then those beside them. */
  private async fill(launched: (promise: Promise<void>) => void, over: () => boolean = () => false): Promise<void> {
    const kinds = this.registry.besideKinds();
    for (const beside of kinds.length === 0 ? [false] : [false, true]) {
      while (!over() && this.busy(beside) < (beside ? JOB_BESIDE_PLACES : this.concurrency)) {
        const job = beside ? await this.jobs.claim(this.workerId, this.now(), JOB_STALE_LOCK_MS, null, { only: kinds }) : await this.next(kinds);
        if (job === null) break;
        if (this.alreadyRunning(job)) continue;
        launched(this.launch(job, beside));
      }
    }
  }

  private busy(beside: boolean): number {
    return [...this.running.values()].filter((one) => one.beside === beside).length;
  }

  /**
   * The next job: the highest priority first, and after several of those in a
   * row one of a lower, so that a steady stream of refunds and imports never
   * keeps the mail from going out.
   */
  private async next(beside: readonly string[]): Promise<Job | null> {
    const { jobs, lowest } = this.ahead;
    const turn = jobs >= JOBS_BEFORE_A_TURN;
    const job = await this.jobs.claim(this.workerId, this.now(), JOB_STALE_LOCK_MS, turn ? lowest : null, { not: beside });
    this.ahead = job === null || job.priority <= 0 || turn ? { jobs: 0, lowest: 0 } : { jobs: jobs + 1, lowest: jobs === 0 ? job.priority : Math.min(lowest, job.priority) };
    return job;
  }

  private schedulePoll(delayMs: number): void {
    if (this.stopped) return;
    this.pollTimer = setTimeout(() => {
      void this.poll();
    }, delayMs);
    this.pollTimer.unref?.();
  }

  /** One look at the queue, and the timer for the next: work of its own, never part of the save that nudged it. */
  private poll(): Promise<void> {
    return withPlainReads(() => this.look());
  }

  private async look(): Promise<void> {
    // Under way: a nudge meanwhile starts no second loop.
    this.pollTimer = null;
    if (this.stopped) return;
    try {
      await this.fill(() => undefined, () => this.stopped);
    } catch (err) {
      // e.g. meta DB briefly unreachable — log and keep polling.
      this.logger.error({ workerId: this.workerId, err }, 'job poll failed');
    }
    this.schedulePoll(this.pollIntervalMs);
  }

  /**
   * A claim that handed back a job this worker is still running: its lock went
   * stale because the refreshes did not land (the meta store was unreachable
   * for the whole window). The claim itself has just renewed the lock, which
   * is all that was missing — a second run beside the first would end the row
   * under it and take its cancel handle.
   */
  private alreadyRunning(job: Job): boolean {
    if (!this.running.has(job.id)) return false;
    this.logger.warn({ jobId: job.id, kind: job.kind }, 'job lock went stale while its handler was running');
    return true;
  }

  /** Keeps the lock of a job in flight fresh; the returned function stops it. */
  private keepLock(job: Job): () => void {
    const timer = setInterval(() => {
      this.jobs.refreshLock(job.id, this.workerId, this.now()).then(
        (held) => {
          if (!held && this.running.has(job.id)) {
            this.logger.warn({ jobId: job.id, kind: job.kind }, 'job lock is no longer held by this worker');
          }
        },
        (err: unknown) => {
          // The next tick tries again; the window is several ticks wide.
          this.logger.warn({ jobId: job.id, kind: job.kind, err }, 'job lock refresh failed');
        },
      );
    }, this.lockRefreshMs);
    timer.unref?.();
    return () => {
      clearInterval(timer);
    };
  }

  /** Registers the job as running and executes it; never rejects. */
  private launch(job: Job, beside: boolean): Promise<void> {
    const controller = new AbortController();
    const releaseLock = this.keepLock(job);
    const promise = withPlainReads(() => this.execute(job, controller))
      .catch((err: unknown) => {
        // `execute` handles handler errors itself; this only catches bugs in
        // the completion/failure bookkeeping.
        this.logger.error({ jobId: job.id, kind: job.kind, err }, 'job bookkeeping failed');
      })
      .finally(() => {
        releaseLock();
        this.running.delete(job.id);
      });
    this.running.set(job.id, { beside, controller, promise });
    return promise;
  }

  private async execute(job: Job, controller: AbortController): Promise<void> {
    const channel = jobChannel(job.id);
    const heldBy = this.held(job.kind);
    if (heldBy !== null) {
      await this.markHeld(job, heldBy);
      return;
    }
    try {
      const entry = this.registry.get(job.kind);
      if (entry === undefined) {
        throw new Error(`no handler registered for job kind "${job.kind}"`);
      }
      const payload = entry.schema.parse(job.payload);
      const ctx: JobHandlerContext = {
        jobId: job.id,
        kind: job.kind,
        attempt: job.attempts,
        maxAttempts: job.maxAttempts,
        signal: controller.signal,
        progress: (pct, info) => {
          this.reportProgress(job, pct, info);
        },
        log: (message, data = {}) => {
          this.logger.info({ jobId: job.id, kind: job.kind, ...data }, message);
        },
      };
      await entry.run(payload, ctx);
      if (controller.signal.aborted) {
        await this.markCancelled(job);
        return;
      }
      await this.jobs.complete(job.id, this.now());
      this.setProgress(job.id, { pct: 100 });
      this.hub.publish(channel, 'completed', { jobId: job.id, kind: job.kind }, this.now());
      this.logger.info({ jobId: job.id, kind: job.kind, attempt: job.attempts }, 'job succeeded');
    } catch (err) {
      if (controller.signal.aborted) {
        await this.markCancelled(job);
        return;
      }
      await this.handleFailure(job, err);
    }
  }

  /** Retry with capped exponential backoff, or dead-letter at maxAttempts. */
  private async handleFailure(job: Job, err: unknown): Promise<void> {
    const message = err instanceof Error ? err.message : String(err);
    const at = this.now();
    // Delay for retry n (attempts = n after claim): base * 2^(n-1), capped.
    // `jobsRepo.fail` recomputes `base' * 2^(n-1)`, so pass base' = delay / 2^(n-1).
    const exponent = 2 ** Math.max(0, job.attempts - 1);
    const delay = Math.min(this.backoffBaseMs * exponent, this.backoffMaxMs);
    const updated = await this.jobs.fail(job.id, message, at, delay / exponent);
    const dead = updated?.status === 'failed';
    this.hub.publish(
      jobChannel(job.id),
      'failed',
      {
        jobId: job.id,
        kind: job.kind,
        error: message,
        attempt: job.attempts,
        maxAttempts: job.maxAttempts,
        final: dead,
        nextRunAt: dead ? null : (updated?.runAt ?? null),
      },
      at,
    );
    const logData = { jobId: job.id, kind: job.kind, attempt: job.attempts, err: message };
    if (dead) this.onFailed?.(job.kind, err);
    if (dead) this.logger.error(logData, 'job dead-lettered');
    else this.logger.warn(logData, 'job failed — will retry');
  }

  /**
   * Terminal `cancelled` for a job this worker was running (repo `cancel`
   * only covers pending rows). Guarded on our own lock so a reclaimed stale
   * job is never clobbered.
   */
  private async markCancelled(job: Job): Promise<void> {
    const at = this.now();
    await this.meta.db
      .updateTable('adminium_jobs')
      .set({ status: 'cancelled', finishedAt: at, dedupeKey: null, lockedBy: null, lockedAt: null })
      .where('id', '=', job.id)
      .where('status', '=', 'running')
      .where('lockedBy', '=', this.workerId)
      .execute();
    this.hub.publish(jobChannel(job.id), 'cancelled', { jobId: job.id, kind: job.kind }, at);
    this.logger.info({ jobId: job.id, kind: job.kind }, 'job cancelled');
  }

  /** Terminal `failed`, unrun and not retried, for a job {@link JobWorkerOptions.held} answered no to. */
  private async markHeld(job: Job, words: string): Promise<void> {
    const at = this.now();
    await this.meta.db
      .updateTable('adminium_jobs')
      .set({ status: 'failed', lastError: words, finishedAt: at, dedupeKey: null, lockedBy: null, lockedAt: null })
      .where('id', '=', job.id)
      .where('status', '=', 'running')
      .where('lockedBy', '=', this.workerId)
      .execute();
    this.hub.publish(jobChannel(job.id), 'failed', { jobId: job.id, kind: job.kind, error: words, attempt: job.attempts, maxAttempts: job.maxAttempts, final: true, nextRunAt: null }, at);
    await this.registry.get(job.kind)?.unrun(job.payload);
    this.logger.info({ jobId: job.id, kind: job.kind }, 'job not run: held');
  }

  private reportProgress(job: Job, pct: number, info?: { step?: string; message?: string }): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const progress: JobProgress = { pct: clamped, step: info?.step, message: info?.message };
    this.setProgress(job.id, progress);
    this.hub.publish(
      jobChannel(job.id),
      'progress',
      { pct: clamped, step: info?.step ?? null, message: info?.message ?? null },
      this.now(),
    );
  }

  /** Insertion-ordered map as a tiny LRU: oldest snapshots fall off first. */
  private setProgress(jobId: string, progress: JobProgress): void {
    this.progressByJob.delete(jobId);
    this.progressByJob.set(jobId, progress);
    while (this.progressByJob.size > PROGRESS_RETENTION) {
      const oldest = this.progressByJob.keys().next().value;
      if (oldest === undefined) break;
      this.progressByJob.delete(oldest);
    }
  }
}

/** Resolves `true` when `promise` settles before `ms`, else `false`. */
async function withTimeout(promise: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise.then(() => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), ms);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
