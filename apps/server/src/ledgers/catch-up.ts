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
 *    holds the later ones back for its first {@link HOLDS_TRIES} tries and for
 *    {@link HOLDS_MS} after it was saved at most, so that a slow minute changes
 *    no order; after that the others go on without it.
 *    The later receipts of the SAME row always wait for its earlier ones.
 *  - AN ADD-ON THAT IS AWAY as a whole is no failed try: its ledger waits, and
 *    the days it is away are not counted.
 *  - A RULE THAT CANNOT BE ASKED (its app is switched off for the add-on, it
 *    names something the add-on does not have any more) holds back its own rows
 *    and nobody else's. Those who keep the add-ons are told at once why, and
 *    what to do; its days are not counted either.
 *  - IT ENDS. After {@link MOST_TRIES} tries, or for a receipt older than
 *    {@link OWN_DAYS} days, it is left to an operator, who is told. (Rows this
 *    old have often been put right by hand already.)
 *  - NOT PAST A SAVE THAT NEEDED IT FIRST. An action may say that everything
 *    before it is worked out first (`settledFirst`, a stock count): such a save
 *    has what waits worked out at once ({@link settleFirst}) and is refused
 *    while some is left. What could not be had by then does not hold it back
 *    for ever; the save goes past it, and from then on the row is never worked
 *    out by itself: the count may have it in it already, and it would be taken
 *    off twice. Somebody says whether it is, by asking for it or closing it.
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
import { readInstant } from '../crud/moments.js';
import { receiptOf, type Receipt } from '../crud/ledger-receipts.js';
import type { PostedOutcome } from '../crud/ledger-write.js';
import type { Row } from '../crud/mask.js';
import type { DeclaredPosting } from '../crud/ledger-points.js';
import type { RecordWriteService, WriteContext } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { AppError, isConnectionWideError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellPostings } from './announce.js';
import type { LedgerRuntime, ResolvedLedger } from './registry.js';
import { ledgersOf } from './rules.js';

export const CATCH_UP_SCHEDULE = 'ledger-catch-up';
export const CATCH_UP_JOB = 'ledger.catch-up';
export const CATCH_UP_JITTER_MS = 5_000;
/** How long after a save kept a row it is asked for again. */
export const SOON_MS = 15_000;
/** How many tries of one receipt hold back the later ones of its ledger. */
export const HOLDS_TRIES = 5;
/**
 * And how long after it was saved at most. While one is tried the next one is
 * not, so without an end by the clock their waits would add up.
 */
export const HOLDS_MS = 15 * 60_000;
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
/** How soon a rule that cannot be asked is looked at again. */
const STUCK_MS = 600_000;
/** How long a save that needs what waits worked out first waits for that. */
export const SETTLE_MS = 4_000;
/** How many rows are written down with what was tried of them. */
const REMEMBERED = 1_000;
const ACTOR = { kind: 'system' as const, id: null, label: 'Catch-up' };

/** The add-on is not there to be asked, for any rule. */
const AWAY = new Set(['add-on-unavailable']);
/**
 * Only this rule cannot be asked, whatever becomes of the others: its app is
 * switched off for the add-on (or a part of it), the add-on is not connected
 * to that app any more, the owner switched the rule off, or it names what the
 * add-on does not have.
 */
export const RULE_STOPS: ReadonlySet<string> = new Set(['switched-off-for-app', 'not-connected', 'rule-off', 'rule-invalid', 'no-such-action']);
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
  /** Since when its rule could not be asked: those days are not counted. */
  since: z.number().optional(),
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
  /** Tells them that a rule cannot be asked, and which: `table` is the one whose rows wait, by its name on screen. */
  cannotAsk?: ((input: { connectionId: string; addOn: string; table: string; reason: string; rows: number }) => Promise<void>) | undefined;
  log?: { info(data: Record<string, unknown>, message: string): void; warn(data: Record<string, unknown>, message: string): void } | undefined;
}

/** A ledger's receipts nobody planned, oldest first. */
export async function waitingReceipts(db: Db, ledger: Pick<ResolvedLedger, 'id' | 'receipts'>, options: { limit: number; after?: string | undefined; only?: readonly string[] | undefined }): Promise<(Receipt & { at: Date | null })[]> {
  const key = ledger.receipts.primaryKey[0] ?? 'id';
  let query = db
    .selectFrom(ledger.receipts.id as never)
    .selectAll()
    .where(sql.ref('state'), '=', 'unplanned' as never)
    .where(sql.ref('ledger'), '=', ledger.id as never)
    .orderBy(sql.ref(key))
    .limit(options.limit);
  const column = ledger.receipts.columns.get(key)!;
  if (options.after !== undefined) query = query.where(sql.ref(key), '>', normalizeWriteValue(column, options.after) as never);
  if (options.only !== undefined) query = query.where(sql.ref(key), 'in', options.only.map((id) => normalizeWriteValue(column, id)) as never);
  return ((await query.execute()) as Row[]).map((row) => ({ ...receiptOf(row), at: readInstant(row['at']) }));
}

/** Whether a receipt was written so lately that others wait for it. */
const lately = (receipt: { at: Date | null }, now: number): boolean => receipt.at === null || now - receipt.at.getTime() < HOLDS_MS;
/** Asked for in vain and kept a while ago: whoever counts need not wait for it, and a person may settle it. Adminium goes on asking. */
export const askedInVain = (receipt: { at: Date | null }, was: Wait | undefined, now: number = Date.now()): boolean => was !== undefined && was.tries > 0 && was.next !== null && !AWAY.has(was.reason) && !RULE_STOPS.has(was.reason) && !lately(receipt, now);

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

/** The table whose rule left a receipt, and the rule as it is now; null when either is not there any more. */
function ruleOf(ledgers: LedgerRuntime, view: SnapshotView, receipt: Receipt): { table: ResolvedTable; posting: DeclaredPosting } | null {
  const id = ledgers.tableOfRef?.(view.connectionId, receipt.lineTable === '' ? receipt.sourceTable : receipt.lineTable) ?? null;
  if (id === null) return null;
  try {
    const table = view.table(id);
    const posting = table.table?.postings?.find((one) => one.id === receipt.posting);
    return posting === undefined ? null : { table, posting: posting as DeclaredPosting };
  } catch {
    return null;
  }
}

/** Why a receipt's own rule cannot be asked now, though its add-on can; null when it can, when it is gone, and when the add-on is away as a whole. */
export function ruleStops(ledgers: LedgerRuntime, view: SnapshotView, receipt: Receipt): string | null {
  const rule = ruleOf(ledgers, view, receipt);
  if (rule === null) return null;
  const now = ledgers.resolve(view, rule.table, rule.posting);
  if (now.state === 'idle') return 'not-connected';
  // (What was taken is given back though the rule is off.)
  if (now.state === 'off') return receipt.phase === 'reverse' ? null : 'rule-off';
  return now.state === 'unavailable' && RULE_STOPS.has(now.cause) ? now.cause : null;
}

/** The last receipt after `from` of an action that needs everything before it worked out: what waits from before it may be in it already. Null: none. */
export async function lastPast(db: Db, ledgers: LedgerRuntime, connectionId: string, ledger: ResolvedLedger, from: Receipt): Promise<number | null> {
  const manifest = ledgers.manifestOf(connectionId, ledger.addOn);
  const actions = manifest === null ? [] : Object.entries(ledgersOf(manifest).find((one) => one.id === ledger.id)?.actions ?? {}).flatMap(([name, action]) => (action.settledFirst === true ? [name] : []));
  if (actions.length === 0) return null;
  const key = ledger.receipts.primaryKey[0] ?? 'id';
  const row = (await db
    .selectFrom(ledger.receipts.id as never)
    .select(sql<unknown>`max(${sql.ref(key)})`.as('last'))
    .where(sql.ref(key), '>', from.id as never)
    .where(sql.ref('ledger'), '=', ledger.id as never)
    .where(sql.ref('action'), 'in', actions as never)
    .where(sql.ref('phase'), '<>', 'reverse' as never)
    .executeTakeFirst()) as { last: unknown } | undefined;
  return row === undefined || row.last === null ? null : Number(row.last);
}

/** Why a receipt is never asked for by itself again, as far as its place and its age say it; null when they don't. */
export function givenUp(receipt: Receipt & { at: Date | null }, about: { past: number | null; from: number }): 'counted-since' | 'too-old' | null {
  if (about.past !== null && Number(receipt.id) < about.past) return 'counted-since';
  return receipt.at !== null && about.from - receipt.at.getTime() > OWN_DAYS * 86_400_000 ? 'too-old' : null;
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
  const stops = ruleStops(deps.ledgers, view, receipt);
  if (stops !== null) return { state: 'waits', reason: stops };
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

/** The same, asked by Adminium itself; an error that is no refusal is one more reason to wait. */
async function catchUpAsSystem(deps: CatchUpDeps, view: SnapshotView, ledger: ResolvedLedger, receipt: Receipt): Promise<CaughtUp> {
  const { connectionId } = view;
  try {
    return await catchUpOne(deps, {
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
    deps.log?.warn({ err: error, connectionId, addOn: ledger.addOn, ledger: ledger.id, source: receipt.sourceTable, row: receipt.sourceRow, posting: receipt.posting }, 'a row kept without the add-on could not be worked out');
    return { state: 'waits', reason: 'error' };
  }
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
  const nameOf = (receipt: Receipt): string => {
    const table = ruleOf(deps.ledgers, view, receipt)?.table.table;
    return table?.label ?? table?.name ?? receipt.sourceTable;
  };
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
    /** The rules that cannot be asked, and how many of their rows wait: told once. */
    const stuck = new Map<string, { table: string; reason: string; rows: number }>();
    let past: number | null | undefined;
    for (;;) {
      const page = await waitingReceipts(db, ledger, { limit: 200, after });
      if (page.length > 0 && past === undefined) past = await lastPast(db, deps.ledgers, connectionId, ledger, page[0]!);
      for (const receipt of page) {
        after = String(receipt.id);
        const was = known.get(waitKey(addOn, id, receipt.id));
        const wait = (more: Omit<Wait, 'addOn' | 'ledger' | 'receipt'>): void => {
          out.waits.push({ addOn, ledger: id, receipt: String(receipt.id), ...(was?.since === undefined ? {} : { since: was.since }), ...more });
        };
        known.delete(waitKey(addOn, id, receipt.id));
        const row = `${receipt.sourceTable}\u0000${receipt.sourceRow}`;
        const gone = givenUp(receipt, { past: past ?? null, from: was?.since ?? since ?? now() });
        if (gone === 'counted-since' && was?.next !== null) {
          behind.add(row);
          wait({ tries: was?.tries ?? 0, next: null, reason: gone });
          given += 1;
          continue;
        }
        // Asked of the rules in memory each time: it costs nothing, and one that can be asked again is heard of at once.
        const stops = was?.next === null ? null : ruleStops(deps.ledgers, view, receipt);
        if (stops !== null) {
          behind.add(row);
          const table = nameOf(receipt);
          const one = stuck.get(`${table}\u0000${stops}`) ?? { table, reason: stops, rows: 0 };
          one.rows += 1;
          stuck.set(`${table}\u0000${stops}`, one);
          wait({ tries: was?.tries ?? 0, since: was?.since ?? now(), next: now() + STUCK_MS, reason: stops });
          continue;
        }
        const full = asked >= (options.perRun ?? PER_RUN) || late();
        if (full) out.more = true;
        // (One whose rule can be asked again has nothing to wait for.)
        const waiting = was !== undefined && !RULE_STOPS.has(was.reason) && (was.next === null || was.next > now());
        if (full || away || held || behind.has(row) || waiting) {
          behind.add(row);
          if (was !== undefined) wait(was);
          // Told to wait in its first tries: the later ones wait with it.
          if (waiting && lately(receipt, now()) && was.next !== null && was.tries <= HOLDS_TRIES && !OWN_FAULT.has(was.reason)) held = true;
          continue;
        }
        if (gone !== null) {
          behind.add(row);
          wait({ tries: was?.tries ?? 0, next: null, reason: was === undefined || RULE_STOPS.has(was.reason) ? gone : was.reason });
          given += 1;
          continue;
        }
        // (Looked at again just before: a count may have gone past it since this run began.)
        if (was !== undefined && (await lastPast(db, deps.ledgers, connectionId, ledger, receipt)) !== null) {
          behind.add(row);
          wait({ tries: was.tries, next: null, reason: 'counted-since' });
          given += 1;
          continue;
        }
        asked += 1;
        const answer = await catchUpAsSystem(deps, view, ledger, receipt);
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
        if (!OWN_FAULT.has(answer.reason) && ((!over && tries <= HOLDS_TRIES && lately(receipt, now())) || (failed += 1) >= FAILS_A_RUN)) held = true;
        wait({ tries, next: over ? null : now() + Math.min(FIRST_GAP_MS * 2 ** (tries - 1), LONGEST_GAP_MS), reason: answer.reason });
      }
      if (page.length < 200 || (out.more && page.length > 0)) break;
    }
    for (const one of stuck.values()) {
      if (before.some((wait) => wait.addOn === addOn && wait.ledger === id && wait.reason === one.reason)) continue;
      deps.log?.warn({ connectionId, addOn, ledger: id, ...one }, 'rows kept without the add-on wait for a rule that cannot be asked');
      await deps.cannotAsk?.({ connectionId, addOn, ...one }).catch(() => undefined);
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

/**
 * Works out at once what waits in a ledger, for a save that needs it first,
 * and answers how many rows still hold that save back. Those that nobody can
 * say when, or whether, they are worked out do not: a rule that cannot be
 * asked, a row that had its first tries, one left to somebody already, one
 * kept {@link HOLDS_MS} ago that gives no answer now either.
 * `work: false`: only counts.
 */
export async function settleFirst(deps: CatchUpDeps, view: SnapshotView, ledger: ResolvedLedger, options: { work: boolean; ms?: number | undefined }): Promise<number> {
  const { connectionId } = view;
  const { db } = await deps.manager.data(connectionId);
  let page = await waitingReceipts(db, ledger, { limit: 200 });
  if (page.length === 0) return 0;
  const last = await lastCatchUp(deps.meta, connectionId);
  const known = new Map((last?.waits ?? []).filter((wait) => wait.addOn === ledger.addOn && wait.ledger === ledger.id).map((wait) => [wait.receipt, wait]));
  const past = await lastPast(db, deps.ledgers, connectionId, ledger, page[0]!);
  const since = last?.away?.find((one) => one.addOn === ledger.addOn && one.ledger === ledger.id)?.since;
  const end = Date.now() + (options.ms ?? SETTLE_MS);
  const passed = new Set<string>();
  let waiting = 0;
  while (page.length > 0) {
    for (const receipt of page) {
      const row = `${receipt.sourceTable}\u0000${receipt.sourceRow}`;
      const was = known.get(String(receipt.id));
      const over =
        passed.has(row) ||
        was?.next === null ||
        (was !== undefined && (was.tries >= HOLDS_TRIES || OWN_FAULT.has(was.reason))) ||
        ruleStops(deps.ledgers, view, receipt) !== null ||
        givenUp(receipt, { past, from: was?.since ?? since ?? Date.now() }) !== null;
      if (over) {
        passed.add(row);
        continue;
      }
      // In order: once one is not answered, the later ones wait behind it.
      if (!options.work || waiting > 0) {
        if (askedInVain(receipt, was)) {
          passed.add(row);
          continue;
        }
        waiting += 1;
        continue;
      }
      let answer: CaughtUp;
      do {
        answer = await catchUpAsSystem(deps, view, ledger, receipt);
        if (answer.state !== 'waits' || answer.passing !== true) break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      } while (Date.now() < end);
      if (answer.state === 'waits') {
        const unanswered = answer.passing !== true && !AWAY.has(answer.reason) && !lately(receipt, Date.now());
        if (unanswered || RULE_STOPS.has(answer.reason) || OWN_FAULT.has(answer.reason)) passed.add(row);
        else waiting += 1;
      }
      // No more time: whatever is left is counted, and worked out by the next one.
      if (Date.now() >= end) options = { ...options, work: false };
    }
    if (page.length < 200) break;
    page = await waitingReceipts(db, ledger, { limit: 200, after: String(page[page.length - 1]!.id) });
  }
  return waiting;
}

export function catchUpJob(connectionId: string, state: Omit<Payload, 'connectionId'> = {}, runAt?: number): EnqueueJobInput {
  return { kind: CATCH_UP_JOB, payload: { connectionId, ...state }, dedupeKey: `${CATCH_UP_JOB}:${connectionId}`, maxAttempts: 1, ...(runAt === undefined ? {} : { runAt }) };
}

/** What the last run of a connection wrote down, or null. */
export async function lastCatchUp(meta: MetaDb, connectionId: string, now: number = Date.now()): Promise<Payload | null> {
  // (A server that was off for days still knows what it had given up on.)
  for (const back of [3 * LOOK_MS, OWN_DAYS * 86_400_000]) {
    const recent = await jobsRepo(meta).recentPayloads(CATCH_UP_JOB, now - back);
    const found = recent.map((payload) => payloadSchema.safeParse(payload)).find((payload) => payload.success && payload.data.connectionId === connectionId && payload.data.looked !== undefined);
    if (found?.success === true) return found.data;
  }
  return null;
}

/**
 * What a run writes down of the rows that wait, when they are more than fit:
 * first those with tries behind them, whose number nothing else keeps; then
 * those of a rule that cannot be asked; last those their place or their age
 * gives up on, which is read off them again each time.
 */
export function remembered(waits: readonly Wait[]): Wait[] {
  const rank = (wait: Wait): number => (wait.reason === 'too-old' || wait.reason === 'counted-since' ? 2 : RULE_STOPS.has(wait.reason) ? 1 : 0);
  return [0, 1, 2].flatMap((at) => waits.filter((wait) => rank(wait) === at)).slice(0, REMEMBERED);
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
      await jobsRepo(deps.meta).setPayload(ctx.jobId, { connectionId, looked, ...(run.more ? { more: true } : {}), ...(run.waits.length === 0 ? {} : { waits: remembered(run.waits) }), ...(run.away.length === 0 ? {} : { away: run.away }) });
      return { planned: run.planned, waiting: run.waits.length };
    },
    { internal: true },
  );
}

export interface CatchUpWatch {
  /** A save kept a row: it is asked for again soon. Never throws. */
  kept(connectionId: string): Promise<void>;
  /** Its add-on answers again (switched on, connected): what waits is asked for at once. Never throws. */
  answers(connectionId: string): Promise<void>;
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
    async answers(connectionId) {
      await ask(connectionId).catch((error: unknown) => {
        deps.log?.warn({ err: error, connectionId }, 'the rows an add-on left waiting could not be asked for at once; the next minute tries again');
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
