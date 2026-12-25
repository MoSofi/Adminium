// SPDX-License-Identifier: MIT
/**
 * ROWS KEPT WITHOUT THE ADD-ON'S ANSWER, WORKED OUT LATER BY ADMINIUM ITSELF.
 *
 * Where an add-on says a row may stand unasked, a save goes through with a
 * receipt nobody planned (`crud/ledger-write.ts`). This asks again for each of
 * them, until there is an answer:
 *
 *  - ONCE EACH. The answer is written by the same write a save uses, under the
 *    row's lock, and only for a receipt that is unplanned still. So two
 *    servers, or this and an operator's own run, never write one twice.
 *  - IN ORDER. The oldest receipt of a ledger first. One that gets no answer
 *    holds the later ones back for its first {@link HOLDS_TRIES} tries, so that
 *    a slow minute changes no order; after that the others go on without it.
 *    The later receipts of the SAME row always wait for its earlier ones.
 *  - AN ADD-ON THAT IS AWAY, by a fault or by the owner's switch, is no failed
 *    try: its ledger waits as a whole, and the days it is away are not counted.
 *  - IT ENDS. After {@link MOST_TRIES} tries, or for a receipt older than
 *    {@link OWN_DAYS} days, it is left to an operator, who is told. (Rows this
 *    old have often been put right by hand already.)
 *
 * What was tried, and when to try again, is handed from job to job in its
 * payload; what waits is always read from the receipts. A lost payload costs
 * a try too many and nothing else.
 */
import type { FastifyInstance } from 'fastify';
import { connectionTenantConfig, jobsRepo, type EnqueueJobInput, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { isWriteConflict } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { receiptOf, type Receipt } from '../crud/ledger-receipts.js';
import type { PostedOutcome } from '../crud/ledger-write.js';
import type { Row } from '../crud/mask.js';
import type { RecordWriteService, WriteContext } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { AppError, isConnectionWideError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellPostings } from './announce.js';
import type { LedgerRuntime, ResolvedLedger } from './registry.js';

export const CATCH_UP_SCHEDULE = 'ledger-catch-up';
export const CATCH_UP_JOB = 'ledger.catch-up';
export const CATCH_UP_JITTER_MS = 5_000;
/** How long after a save kept a row it is asked for again. */
export const SOON_MS = 15_000;
/** How many tries of one receipt hold back the later ones of its ledger. */
export const HOLDS_TRIES = 5;
export const MOST_TRIES = 20;
export const OWN_DAYS = 7;
/** Every receipt is looked for again at least this often, whatever is known of them. */
const LOOK_MS = 3_600_000;
const FIRST_GAP_MS = 60_000;
const LONGEST_GAP_MS = 6 * 3_600_000;
/** How soon an add-on that was away is asked again. */
const AWAY_MS = 60_000;
const RUN_MS = 25_000;
/** This many receipts of a ledger without an answer end its part of a run: its code is not kept busy with what it cannot do. */
const FAILS_A_RUN = 3;
const PER_RUN = 500;
const ACTOR = { kind: 'system' as const, id: null, label: 'Catch-up' };

/** The add-on is not there to be asked: `add-on-off` is the owner's own switch. */
const AWAY = new Set(['add-on-unavailable', 'add-on-off']);
/** Refusals that pass by themselves: asked again in a minute, and no try counted. */
const TRANSIENT = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);

type Db = Kysely<SourceDatabase>;

const waitSchema = z.object({
  addOn: z.string(),
  ledger: z.string(),
  receipt: z.string(),
  tries: z.number().int(),
  /** When it is tried again; null: not by itself any more. */
  next: z.number().nullable(),
  reason: z.string(),
});
/** One receipt that was asked for and is waiting still. */
export type Wait = z.infer<typeof waitSchema>;

const awaySchema = z.object({ addOn: z.string(), ledger: z.string(), since: z.number() });
/** A ledger whose add-on was found away, and when first: kept until nothing of that time waits any more. */
export type Away = z.infer<typeof awaySchema>;

const payloadSchema = z.object({ connectionId: z.string().min(1).max(64), looked: z.number().optional(), more: z.boolean().optional(), waits: z.array(waitSchema).optional(), away: z.array(awaySchema).optional() }).strict();
type Payload = z.infer<typeof payloadSchema>;

export interface CatchUpDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data' | 'connections'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  ledgers: LedgerRuntime;
  writes: RecordWriteService;
  /** Where an answer is told (audit, screens, rules). */
  app?: FastifyInstance | undefined;
  /** Tells the operators of rows that are left to them now. */
  leftToThem?: ((input: { connectionId: string; addOn: string; rows: number }) => Promise<void>) | undefined;
  log?: { info(data: Record<string, unknown>, message: string): void; warn(data: Record<string, unknown>, message: string): void } | undefined;
}

/** A ledger's receipts nobody planned, oldest first. */
export async function waitingReceipts(db: Db, ledger: Pick<ResolvedLedger, 'id' | 'receipts'>, options: { limit: number; after?: string | undefined }): Promise<(Receipt & { at: Date | null })[]> {
  const key = ledger.receipts.primaryKey[0] ?? 'id';
  let query = db
    .selectFrom(ledger.receipts.id as never)
    .selectAll()
    .where(sql.ref('state'), '=', 'unplanned' as never)
    .where(sql.ref('ledger'), '=', ledger.id as never)
    .orderBy(sql.ref(key))
    .limit(options.limit);
  if (options.after !== undefined) query = query.where(sql.ref(key), '>', normalizeWriteValue(ledger.receipts.columns.get(key)!, options.after) as never);
  return ((await query.execute()) as Row[]).map((row) => ({ ...receiptOf(row), at: instantOf(row['at']) }));
}

function instantOf(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  // (SQLite keeps an instant as text, in UTC, and may write no zone.)
  const text = typeof value === 'string' && /^\d{4}-\d\d-\d\d[ T][\d:.]+$/.test(value) ? `${value.replace(' ', 'T')}Z` : value;
  const at = text instanceof Date ? text : new Date(text as string | number);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Whether a receipt is waiting still: another server, or an operator, may have had its answer meanwhile. */
async function waitsStill(db: Db, ledger: Pick<ResolvedLedger, 'receipts'>, receipt: Receipt): Promise<boolean> {
  const row = (await db
    .selectFrom(ledger.receipts.id as never)
    .select(sql.ref('state').as('state'))
    .where(sql.ref(ledger.receipts.primaryKey[0] ?? 'id'), '=', receipt.id as never)
    .executeTakeFirst()) as { state: unknown } | undefined;
  return row?.state === 'unplanned';
}

/** The row a receipt is about, by its table's name now. */
function sourceOf(ledgers: LedgerRuntime, view: SnapshotView, receipt: Receipt): ResolvedTable | null {
  const id = ledgers.tableOfRef?.(view.connectionId, receipt.sourceTable) ?? null;
  if (id === null) return null;
  try {
    const table = view.table(id);
    return table.primaryKey.length === 1 ? table : null;
  } catch {
    return null;
  }
}

/** `answered`: by this call. `elsewhere`: somebody had it first. Else why it waits still. */
export type CaughtUp = { state: 'answered'; planned: number } | { state: 'elsewhere' } | { state: 'waits'; reason: string; passing?: true };

/**
 * Asks once for one receipt: the one way both the job and an operator's run
 * go. An error that is no refusal is thrown.
 */
export async function catchUpOne(
  deps: Pick<CatchUpDeps, 'meta' | 'manager' | 'ledgers' | 'writes'>,
  input: { view: SnapshotView; ledger: ResolvedLedger; receipt: Receipt; context: WriteContext; tell: (postings: PostedOutcome[]) => Promise<void> },
): Promise<CaughtUp> {
  const { view, ledger, receipt } = input;
  const { db, dialect } = await deps.manager.data(view.connectionId);
  if (!(await waitsStill(db, ledger, receipt))) return { state: 'elsewhere' };
  const source = sourceOf(deps.ledgers, view, receipt);
  if (source === null) return { state: 'waits', reason: 'source-gone' };
  const key = source.primaryKey[0]!;
  try {
    const posted = await deps.writes.post({
      target: { connectionId: view.connectionId, view, table: source, db, dialect, timezone: (await connectionTenantConfig(deps.meta, view.connectionId))?.timezone ?? 'UTC' },
      pk: { [key]: normalizeWriteValue(source.columns.get(key)!, receipt.sourceRow) },
      posting: receipt.posting,
      phase: receipt.phase,
      catchUp: true,
      context: input.context,
      announce: async (_row, postings) => {
        await input.tell([...postings]);
      },
    });
    if (posted.length > 0) return { state: 'answered', planned: posted.reduce((sum, outcome) => sum + Math.max(1, outcome.lines.length), 0) };
  } catch (error) {
    if (isConnectionWideError(error)) throw error;
    if (isWriteConflict(error) || (error instanceof AppError && TRANSIENT.has(error.code))) return { state: 'waits', reason: error instanceof AppError ? error.code : 'WRITE_CONFLICT', passing: true };
    if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
    const reason = (error.details as { reason?: unknown } | undefined)?.reason;
    return { state: 'waits', reason: typeof reason === 'string' ? reason : error.code };
  }
  // Nothing was asked: somebody was quicker, or its row is gone, or its rule is off or not there any more.
  return (await waitsStill(db, ledger, receipt)) ? { state: 'waits', reason: 'nothing-to-plan' } : { state: 'elsewhere' };
}

export interface CatchUpRun {
  planned: number;
  waits: Wait[];
  away: Away[];
  /** There was more than one run takes on. */
  more: boolean;
}

/** Reasons no later try is likelier to mend than the first: they hold nobody back. */
const OWN_FAULT = new Set(['nothing-to-plan', 'source-gone']);
const waitKey = (addOn: string, ledger: string, receipt: string | number): string => `${addOn}\u0000${ledger}\u0000${String(receipt)}`;

/** One run over a connection's ledgers. `before`: what the last run left waiting. */
export async function runCatchUp(deps: CatchUpDeps, connectionId: string, before: readonly Wait[] = [], options: { away?: readonly Away[] | undefined; now?: (() => number) | undefined; runMs?: number | undefined; perRun?: number | undefined } = {}): Promise<CatchUpRun> {
  const out: CatchUpRun = { planned: 0, waits: [], away: [], more: false };
  await deps.ledgers.refresh?.();
  const view = await deps.viewFor(connectionId);
  if (view === null) return { ...out, waits: [...before], away: [...(options.away ?? [])] };
  const now = options.now ?? Date.now;
  const started = Date.now();
  const late = () => Date.now() - started > (options.runMs ?? RUN_MS);
  const known = new Map(before.map((wait) => [waitKey(wait.addOn, wait.ledger, wait.receipt), wait]));
  const { db } = await deps.manager.data(connectionId);
  for (const ledger of deps.ledgers.ledgersHere?.(view) ?? []) {
    const { addOn, id } = ledger;
    let after: string | undefined;
    let away = false;
    let since = options.away?.find((one) => one.addOn === addOn && one.ledger === id)?.since;
    let held = false;
    let asked = 0;
    let given = 0;
    let failed = 0;
    /** Rows an earlier receipt of which waits still. */
    const behind = new Set<string>();
    for (;;) {
      const page = await waitingReceipts(db, ledger, { limit: 200, after });
      for (const receipt of page) {
        after = String(receipt.id);
        const was = known.get(waitKey(addOn, id, receipt.id));
        const wait = (more: Omit<Wait, 'addOn' | 'ledger' | 'receipt'>): void => {
          out.waits.push({ addOn, ledger: id, receipt: String(receipt.id), ...more });
        };
        known.delete(waitKey(addOn, id, receipt.id));
        const row = `${receipt.sourceTable}\u0000${receipt.sourceRow}`;
        const full = asked >= (options.perRun ?? PER_RUN) || late();
        if (full) out.more = true;
        const waiting = was !== undefined && (was.next === null || was.next > now());
        if (full || away || held || behind.has(row) || waiting) {
          behind.add(row);
          if (was !== undefined) wait(was);
          // Told to wait in its first tries: the later ones wait with it.
          if (waiting && was.next !== null && was.tries <= HOLDS_TRIES && !OWN_FAULT.has(was.reason)) held = true;
          continue;
        }
        if (receipt.at !== null && (since ?? now()) - receipt.at.getTime() > OWN_DAYS * 86_400_000) {
          behind.add(row);
          wait({ tries: was?.tries ?? 0, next: null, reason: was?.reason ?? 'too-old' });
          given += 1;
          continue;
        }
        asked += 1;
        let answer: CaughtUp;
        try {
          answer = await catchUpOne(deps, {
            view,
            ledger,
            receipt,
            context: { origin: 'automation', hops: 0, actor: ACTOR, request: null },
            tell: async (postings) => {
              if (deps.app !== undefined) await tellPostings(deps.app, { connectionId, view, postings, origin: 'automation', actor: ACTOR });
            },
          });
        } catch (error) {
          if (isConnectionWideError(error)) throw error;
          deps.log?.warn({ err: error, connectionId, addOn, ledger: id, source: receipt.sourceTable, row: receipt.sourceRow, posting: receipt.posting }, 'a row kept without the add-on could not be worked out');
          answer = { state: 'waits', reason: 'error' };
        }
        if (answer.state === 'answered') out.planned += answer.planned;
        if (answer.state !== 'waits') continue;
        behind.add(row);
        if (AWAY.has(answer.reason)) {
          away = true;
          since ??= now();
          wait({ tries: was?.tries ?? 0, next: now() + AWAY_MS, reason: answer.reason });
          continue;
        }
        if (answer.passing === true) {
          held = true;
          wait({ tries: was?.tries ?? 0, next: now() + FIRST_GAP_MS, reason: answer.reason });
          continue;
        }
        const tries = (was?.tries ?? 0) + 1;
        const over = tries >= MOST_TRIES;
        if (over) given += 1;
        if (!OWN_FAULT.has(answer.reason) && ((!over && tries <= HOLDS_TRIES) || (failed += 1) >= FAILS_A_RUN)) held = true;
        wait({ tries, next: over ? null : now() + Math.min(FIRST_GAP_MS * 2 ** (tries - 1), LONGEST_GAP_MS), reason: answer.reason });
      }
      if (page.length < 200 || (out.more && page.length > 0)) break;
    }
    if (since !== undefined && (behind.size > 0 || out.more)) out.away.push({ addOn, ledger: id, since });
    if (given > 0) {
      deps.log?.warn({ connectionId, addOn, ledger: id, rows: given }, 'rows kept without the add-on are left to an operator: it gave no answer for them');
      // Told once while any of its rows are left to them, not again for each.
      if (!before.some((wait) => wait.addOn === addOn && wait.ledger === id && wait.next === null)) await deps.leftToThem?.({ connectionId, addOn, rows: given }).catch(() => undefined);
    }
  }
  // Not come to in this run: what is known of them is handed on.
  if (out.more) out.waits.push(...known.values());
  if (out.planned > 0) deps.log?.info({ connectionId, planned: out.planned }, 'rows kept without the add-on were worked out');
  return out;
}

export function catchUpJob(connectionId: string, state: Omit<Payload, 'connectionId'> = {}, runAt?: number): EnqueueJobInput {
  return { kind: CATCH_UP_JOB, payload: { connectionId, ...state }, dedupeKey: `${CATCH_UP_JOB}:${connectionId}`, maxAttempts: 1, ...(runAt === undefined ? {} : { runAt }) };
}

/** What the last run of a connection wrote down, or null. */
export async function lastCatchUp(meta: MetaDb, connectionId: string, now: number = Date.now()): Promise<Payload | null> {
  const recent = await jobsRepo(meta).recentPayloads(CATCH_UP_JOB, now - 3 * LOOK_MS);
  const found = recent.map((payload) => payloadSchema.safeParse(payload)).find((payload) => payload.success && payload.data.connectionId === connectionId && payload.data.looked !== undefined);
  return found?.success === true ? found.data : null;
}

export function registerCatchUpHandler(registry: JobRegistry, deps: CatchUpDeps): void {
  registry.registerJobHandler(
    CATCH_UP_JOB,
    payloadSchema,
    async (payload, ctx) => {
      const { connectionId } = payload;
      const last = await lastCatchUp(deps.meta, connectionId);
      const looked = Date.now();
      const run = await runCatchUp(deps, connectionId, last?.waits, { away: last?.away });
      await jobsRepo(deps.meta).setPayload(ctx.jobId, { connectionId, looked, ...(run.more ? { more: true } : {}), ...(run.waits.length === 0 ? {} : { waits: run.waits.slice(0, 1_000) }), ...(run.away.length === 0 ? {} : { away: run.away }) });
      return { planned: run.planned, waiting: run.waits.length };
    },
    { internal: true },
  );
}

export interface CatchUpWatch {
  /** A save kept a row: it is asked for again soon. Never throws. */
  kept(connectionId: string): Promise<void>;
  /** The minute's tick. Answers how many jobs it asked for. */
  tick(now?: number): Promise<number>;
}

export function createCatchUpWatch(deps: CatchUpDeps & { enqueue: (input: EnqueueJobInput) => Promise<{ status: string }> }): CatchUpWatch {
  /** Kept while a run was under way, which may have been past them: the next tick asks again. */
  const wanted = new Set<string>();
  /** The connections this server has looked at since it started. */
  const seen = new Set<string>();
  const ask = async (connectionId: string, runAt?: number): Promise<void> => {
    wanted.add(connectionId);
    const job = await deps.enqueue(catchUpJob(connectionId, {}, runAt));
    if (job.status === 'pending') wanted.delete(connectionId);
  };
  return {
    async kept(connectionId) {
      await ask(connectionId, Date.now() + SOON_MS).catch((error: unknown) => {
        deps.log?.warn({ err: error, connectionId }, 'a kept row could not be asked for soon; the next minute tries again');
      });
    },
    async tick(now = Date.now()) {
      let queued = 0;
      await deps.ledgers.refresh?.();
      for (const connection of await deps.manager.connections.list()) {
        if (connection.disabled) continue;
        const view = await deps.viewFor(connection.id).catch(() => null);
        if (view === null || (deps.ledgers.ledgersHere?.(view) ?? []).length === 0) continue;
        const last = seen.has(connection.id) && !wanted.has(connection.id) ? await lastCatchUp(deps.meta, connection.id, now) : null;
        const due = last === null || last.more === true || now - last.looked! >= LOOK_MS || (last.waits ?? []).some((wait) => wait.next !== null && wait.next <= now);
        if (!due) continue;
        await ask(connection.id);
        seen.add(connection.id);
        queued += 1;
      }
      return queued;
    },
  };
}
