// SPDX-License-Identifier: MIT
/**
 * Typed job-handler registry (job kinds). Each kind pairs a Zod payload
 * schema with an async handler; the worker parses the stored payload
 * against the schema before every run (the queue row is `json`).
 */

import { setTimeout as sleep } from 'node:timers/promises';

import { z, type ZodType } from 'zod';

/** Last reported progress of a job (`progress` event data). */
export interface JobProgress {
  /** Integer 0–100. */
  pct: number;
  step?: string | undefined;
  message?: string | undefined;
}

/** Per-run context handed to a handler alongside its parsed payload. */
export interface JobHandlerContext {
  jobId: string;
  kind: string;
  /** 1-based attempt number (equals the row's `attempts` after claim). */
  attempt: number;
  maxAttempts: number;
  /**
   * Cooperative cancellation: aborted by `POST /jobs/:id/cancel` and by
   * worker drain timeouts. Handlers check it between batches.
   */
  signal: AbortSignal;
  /** Report progress: persisted by the worker and published on `jobs:<id>`. */
  progress(pct: number, info?: { step?: string; message?: string }): void;
  /** Structured log line under the worker's logger, tagged with the job id. */
  log(message: string, data?: Record<string, unknown>): void;
}

/** A job handler: parsed payload in, optional result out (result unused in M2). */
export type JobHandler<T> = (payload: T, ctx: JobHandlerContext) => Promise<unknown> | unknown;

export interface RegisteredJobHandler {
  kind: string;
  schema: ZodType<unknown>;
  handler: JobHandler<never>;
  /**
   * Internal kinds are enqueued only by their dedicated route via `enqueue()`,
   * never by the generic `POST /jobs` endpoint. Their payloads carry security
   * decisions (e.g. export-run's `unmasked`) that the dedicated route derives
   * from the caller's authority; letting a `jobs:manage` holder hand-craft that
   * payload through `POST /jobs` would bypass the finer-grained RBAC and the
   * PII-capability capture on those routes.
   */
  internal: boolean;
  /**
   * Hidden kinds are the server operator's, not the instance's: the jobs
   * routes never list, show or cancel them (`operator/events.ts`).
   */
  hidden: boolean;
  /** Runs in places of its own, beside the queue's ({@link RegisterJobHandlerOptions.beside}). */
  beside: boolean;
  /** {@link RegisterJobHandlerOptions.unrun}, with the payload as it is stored. Never throws. */
  unrun(payload: unknown): Promise<void>;
  /** Run the handler with an already-`schema`-parsed payload. */
  run(parsedPayload: unknown, ctx: JobHandlerContext): Promise<unknown>;
}

export interface RegisterJobHandlerOptions<T = never> {
  /** Mark a kind enqueueable only internally — refused by `POST /jobs`. */
  internal?: boolean;
  /** Keep a kind out of the jobs routes altogether (implies nothing about `internal`). */
  hidden?: boolean;
  /**
   * A short look at something outside that comes back every second, for as long
   * as it takes and for as many as there are: a charge on a card reader. It
   * runs in places of its own, so that it never keeps other work waiting.
   */
  beside?: boolean;
  /**
   * A job of this kind ended before it ran: a person cancelled it, or the
   * server holds such work. For one that somebody was told is on its way.
   */
  unrun?: (payload: T) => Promise<void>;
  /**
   * A later registration of this kind takes its place. Only for kinds that are
   * rebuilt while the server runs: an add-on's event halves, on every install,
   * update and switch.
   */
  replace?: boolean;
}

/** Creates an isolated registry (one per server; fresh per test). */
export function createJobRegistry() {
  const handlers = new Map<string, RegisteredJobHandler>();

  return {
    /** Register `handler` for `kind`; duplicate kinds are a programmer error. */
    registerJobHandler<T>(
      kind: string,
      schema: ZodType<T>,
      handler: JobHandler<T>,
      opts: RegisterJobHandlerOptions<T> = {},
    ): void {
      if (kind.length === 0 || kind.length > 60) {
        throw new Error(`job kind must be 1–60 chars, got "${kind}"`);
      }
      if (handlers.has(kind) && opts.replace !== true) {
        throw new Error(`job handler for kind "${kind}" is already registered`);
      }
      handlers.set(kind, {
        kind,
        schema,
        handler: handler as JobHandler<never>,
        internal: opts.internal ?? false,
        hidden: opts.hidden ?? false,
        beside: opts.beside ?? false,
        unrun: async (payload) => {
          const parsed = opts.unrun === undefined ? null : schema.safeParse(payload);
          if (parsed?.success === true) await opts.unrun!(parsed.data).catch(() => undefined);
        },
        run: async (parsedPayload, ctx) => await handler(parsedPayload as T, ctx),
      });
    },

    has(kind: string): boolean {
      return handlers.has(kind);
    },

    /** Forgets a kind that was registered to be replaced, once nothing provides it any more. */
    unregister(kind: string): boolean {
      return handlers.delete(kind);
    },

    get(kind: string): RegisteredJobHandler | undefined {
      return handlers.get(kind);
    },

    kinds(): string[] {
      return [...handlers.keys()];
    },

    /** The kinds the jobs routes never show ({@link RegisterJobHandlerOptions.hidden}). */
    hiddenKinds(): string[] {
      return [...handlers.values()].filter((entry) => entry.hidden).map((entry) => entry.kind);
    },

    /** The kinds that run beside the others ({@link RegisterJobHandlerOptions.beside}). */
    besideKinds(): string[] {
      return [...handlers.values()].filter((entry) => entry.beside).map((entry) => entry.kind);
    },
  };
}

export type JobRegistry = ReturnType<typeof createJobRegistry>;

// --- demo handler ----------------------------------------------------------------

/** Kind of the built-in demo/progress-exercise handler. */
export const NOOP_PROGRESS_KIND = 'noop-progress';

/**
 * Payload of `noop-progress`: walks progress 0→100 in `steps` increments.
 * `failAttempts` makes the first N attempts throw (retry/backoff demos);
 * `stepDelayMs` spaces the steps out (cancellation demos).
 */
export const noopProgressPayloadSchema = z.object({
  steps: z.number().int().min(1).max(100).default(4),
  stepDelayMs: z.number().int().min(0).max(60_000).default(0),
  failAttempts: z.number().int().min(0).max(100).default(0),
  /** Owner convention: `payload.userId` marks the enqueuing user. */
  userId: z.string().optional(),
});
export type NoopProgressPayload = z.infer<typeof noopProgressPayloadSchema>;

/** Thrown by handlers that notice `ctx.signal` mid-run. */
export class JobCancelledError extends Error {
  override readonly name = 'JobCancelledError';

  constructor(jobId: string) {
    super(`job ${jobId} cancelled`);
  }
}

/** Registers the demo `noop-progress` handler (tests, dev demos). */
export function registerNoopProgressHandler(registry: JobRegistry): void {
  registry.registerJobHandler(NOOP_PROGRESS_KIND, noopProgressPayloadSchema, async (payload, ctx) => {
    if (ctx.attempt <= payload.failAttempts) {
      throw new Error(`noop-progress simulated failure (attempt ${ctx.attempt})`);
    }
    for (let step = 0; step <= payload.steps; step += 1) {
      if (ctx.signal.aborted) throw new JobCancelledError(ctx.jobId);
      const pct = Math.round((step / payload.steps) * 100);
      ctx.progress(pct, { step: `step-${step}`, message: `${step} of ${payload.steps} steps done` });
      if (payload.stepDelayMs > 0 && step < payload.steps) await sleep(payload.stepDelayMs);
    }
    return { steps: payload.steps };
  });
}
