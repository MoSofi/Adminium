// SPDX-License-Identifier: MIT
/**
 * WHAT WENT BACK, WRITTEN ON THE PAYMENT'S ROW, and the app's own limit on it.
 *
 * An app may say that no more goes back than was paid (a capped balance), and
 * count there what was given back by hand. Adminium asks that limit BEFORE it
 * sends money ({@link refundOverLimit}): the very write that would record the
 * refund is made and taken back. Once the money has moved, the record of it
 * is written whatever the limit or a lock says ({@link writeRefunded}), and
 * what it leaves below the limit is told, for a person to look at.
 */
import { compareAmounts, decimalToMinor, DEMO_PAYMENT_KEY, subtractAmounts } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { refundsRepo, sumAmounts, type MetaDb, type PaymentAttempt } from '@adminium/meta';

import { ConflictError } from '../errors.js';
import type { Row } from '../crud/mask.js';
import type { BalancePassed } from '../crud/write-context.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { exactAmount, fromMinorUnits, pkOfRowKey, resolvePayable } from './payables.js';
import type { RecordDeps } from './record-deps.js';

export type RefundWriteDeps = Pick<RecordDeps, 'meta' | 'sources' | 'writes' | 'log'>;

/** Where a payment's refunded total stands. */
interface RefundedAt {
  target: NonNullable<Awaited<ReturnType<RecordDeps['sources']['table']>>>;
  pk: Row;
  column: string;
  /** The column holds the whole that went back; false: only what no refund row of the app says. */
  whole: boolean;
  /** The app is told of each refund by a dated row too, which a limit of its own may count. */
  dated: boolean;
  minor: boolean;
  scale: number;
}

/** Only a live payment at a real service writes to the shop's tables; a test or demo one stays in Adminium. */
export function writesShop(attempt: Pick<PaymentAttempt, 'mode' | 'provider'>): boolean {
  return attempt.mode === 'live' && attempt.provider !== DEMO_PAYMENT_KEY;
}

/** The payments row of a recorded payment (`row:<table>:<rowKey>`); `kept-only`: its table keeps no refunds. */
async function refundedAt(deps: RefundWriteDeps, attempt: PaymentAttempt, key: string): Promise<RefundedAt | 'gone' | 'kept-only'> {
  const payable = await resolvePayable(deps.sources, attempt.payable, { mode: attempt.mode, taken: true });
  if (payable === null || payable.recordInto.kind !== 'table' || attempt.payable.connectionId === null) return 'gone';
  const into = payable.recordInto;
  // The column model writes the whole refunded total; an app that keeps refund rows takes only what no row of its says.
  const column = into.refunded ?? into.refundedElsewhere ?? null;
  if (column === null) return 'kept-only';
  const rest = key.slice('row:'.length);
  const found = await deps.sources.table(attempt.payable.connectionId, rest.slice(0, rest.indexOf(':')));
  if (found === null || !found.table.columns.has(column)) return 'gone';
  const pk = pkOfRowKey(found.table, rest.slice(rest.indexOf(':') + 1));
  if (pk === null) return 'gone';
  return { target: found, pk, column, whole: into.refunded !== null, dated: into.events != null, minor: into.amountUnit === 'minor', scale: currencyScale(attempt.takenCurrency ?? attempt.currency) };
}

/** Whether a write of money already moved took a balance of the app below its limit, or further below: one that was below already and is no lower is none of its doing. */
export const wentPast = (passed: readonly BalancePassed[]): boolean => passed.some((one) => one.refuses);

/** Puts a refund before a person as one the app's limit did not allow. What it says already stands, but that it is tried again. */
export async function flagPast(meta: MetaDb, refundId: string, at: number): Promise<void> {
  const refunds = refundsRepo(meta);
  const said = (await refunds.byId(refundId))?.problemCode;
  if (said === null || said === 'NOT_WRITTEN') await refunds.setProblem(refundId, 'OVER_LIMIT', at);
}

/** Money already moved is written down, but a move of another row it would have set off was refused by that row's own rules: said in the log. */
export function tellLeft(log: RecordDeps['log'], attemptId: string | null, left: ReadonlySet<string>): void {
  if (left.size > 0) log?.warn({ attempt: attemptId, refused: [...left] }, 'money that moved was written down; a move of another row it sets off was refused, and is not made');
}

const valueOf = (at: RefundedAt, total: string): string | number | null => (at.minor ? decimalToMinor(total, at.scale) : total);

/** The write that says what went back: money already moved, so no lock and no limit refuses it. */
async function put(deps: RefundWriteDeps, at: RefundedAt, value: string | number, passed: BalancePassed[], inside?: () => Promise<void>, left?: Set<string>): Promise<number> {
  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const written = await writes.update({
    target: at.target.target,
    pk: at.pk,
    values: { [at.column]: value },
    context: { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Refund' }, request: null, moneyMoved: { passed, ...(left === undefined ? {} : { left }) } },
    skipIfNone: true,
    ...(inside === undefined ? {} : { inside: () => inside() }),
    announce: async () => {},
  });
  return written.count;
}

/** The row as it stands, by its key; undefined when it is gone. */
async function rowAt(at: RefundedAt): Promise<Row | undefined> {
  const { table, target } = at.target;
  return (await target.db
    .selectFrom(table.id)
    .select([...new Set([...table.primaryKey, at.column])].map((column) => target.db.dynamic.ref(column)))
    .where((eb) => eb.and(Object.entries(at.pk).map(([column, one]) => eb(target.db.dynamic.ref(column), '=', one))))
    .executeTakeFirst()) as Row | undefined;
}

export interface RefundedWrite {
  outcome: 'written' | 'kept-only' | 'gone';
  /** Whether this write took the app's limit below what it allows; null where it did not, and the limit is below it still or was not asked. */
  over: boolean | null;
  /** Whether this column is all the app's limits can see of a refund: not where refund rows or dated rows tell of it too. */
  alone: boolean;
}

/**
 * Writes what stands refunded: `total`, or `elsewhere` for an app that keeps
 * its refunds as rows. `inside` runs before the write is kept, told whether it
 * takes the app's limit below what it allows: a server that stops right after
 * has said so already, and one that throws there keeps nothing of the write.
 */
export async function writeRefunded(deps: RefundWriteDeps, attempt: PaymentAttempt, key: string, total: string, elsewhere: string, inside: (past: boolean) => Promise<void>): Promise<RefundedWrite> {
  const at = await refundedAt(deps, attempt, key);
  if (typeof at === 'string') return { outcome: at, over: null, alone: false };
  const alone = at.whole && !at.dated;
  const value = valueOf(at, at.whole ? total : elsewhere);
  if (value === null) return { outcome: 'gone', over: null, alone };
  const passed: BalancePassed[] = [];
  const left = new Set<string>();
  const count = await put(deps, at, value, passed, () => inside(wentPast(passed)), left);
  tellLeft(deps.log, attempt.id, left);
  if (count > 0) return { outcome: 'written', over: wentPast(passed) ? true : passed.length > 0 ? null : false, alone };
  // Nothing changed: the same total again (MySQL counts only changed rows), or the row deleted.
  return { outcome: (await rowAt(at)) === undefined ? 'gone' : 'written', over: null, alone };
}

/** The app's own limit on a payment, in the payment's currency and decimals. */
export interface RefundLimit {
  /** What was paid online. */
  paid: string;
  /** What of it went back already, by the app's own count: online, by hand or another way. */
  gone: string;
  /** What can still go back. */
  fits: string;
}

/** The limit's figures, `fits` being what can still go back of a payment. */
function limitOf(taken: string, fits: string, scale: number): RefundLimit {
  const paid = exactAmount(taken, scale) ?? taken;
  return { paid, gone: less(paid, fits, scale), fits };
}

/** a − b in the currency's decimals, nothing where b is as much or more. */
const less = (a: string, b: string, scale: number): string => exactAmount(compareAmounts(a, b) === 1 ? (subtractAmounts(a, b, scale) ?? '0') : '0', scale) ?? '0';

/**
 * The figures of a refund row the app's own limit refused before anything was
 * sent; null for any other refusal, and for a balance that is not what the
 * payment can still give back.
 */
export function limitSaid(error: unknown, attempt: PaymentAttempt, amount: string, minor: boolean): RefundLimit | null {
  if (!(error instanceof ConflictError) || error.code !== 'BALANCE_EXCEEDED' || attempt.takenAmount === null) return null;
  const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
  const { balance } = (error.details ?? {}) as { balance?: unknown };
  const fits = balance === null || balance === undefined ? null : minor ? fromMinorUnits(balance, scale) : exactAmount(balance, scale);
  if (fits === null || compareAmounts(fits, amount) !== -1) return null;
  return limitOf(attempt.takenAmount, fits, scale);
}

/** Thrown inside the write that asks, so nothing of it is kept. */
export class OnlyAsked extends Error {
  override readonly name = 'OnlyAsked';
}

/** How often the limit is asked again because another refund of the payment was recorded meanwhile. */
const ASK_TRIES = 4;

/** How far two sums of money may lie apart and still be one. */
const SAME_SUM = 1e-6;

/**
 * Whether the app's own limit would refuse the record of one more refund of
 * `amount`, and what still fits; null when it would not — or when that cannot
 * be told for sure, for then the refund is sent as ever and its record is
 * written afterwards. `committed`: what of the payment is given back or on
 * its way already, as the caller read it.
 *
 * Sure means: the payment is recorded in the app's table, the very write that
 * would record the refund was made (and taken back), a capped balance refused
 * it, and that balance moves by as much as goes back, so what fits is known.
 */
export async function refundOverLimit(deps: RefundWriteDeps, attempt: PaymentAttempt, amount: string, committed: string): Promise<RefundLimit | null> {
  const { recordedKey: key, takenAmount: taken } = attempt;
  if (attempt.state !== 'recorded' || key === null || !key.startsWith('row:') || taken === null || !writesShop(attempt)) return null;
  try {
    const at = await refundedAt(deps, attempt, key);
    // An app that keeps refunds as rows judges its own row, before anything is sent.
    if (typeof at === 'string' || !at.whole) return null;
    const all = sumAmounts([committed, amount]);
    const total = exactAmount(compareAmounts(all, taken) === 1 ? taken : all, at.scale);
    const value = total === null ? null : valueOf(at, total);
    if (value === null) return null;
    let more = 0;
    let passed: BalancePassed[] = [];
    // What the row said before is read beside the write: read again after it, and asked once more where another refund was recorded in between.
    for (let tries = 0; ; tries += 1) {
      const before = await rowAt(at);
      if (before === undefined) return null;
      passed = [];
      await put(deps, at, value, passed, () => Promise.reject(new OnlyAsked())).catch((error: unknown) => {
        if (!(error instanceof OnlyAsked)) throw error;
      });
      const after = await rowAt(at);
      more = Number(value) - Number(before[at.column] ?? 0);
      if (Number(after?.[at.column] ?? 0) === Number(before[at.column] ?? 0)) break;
      if (tries === ASK_TRIES) return null;
    }
    // A balance that does not move by what goes back is a rule of another kind, which says nothing of what fits: the money's own limits are gone by.
    const refused = passed.filter((one) => one.refuses && one.was !== null && Math.abs(one.was - one.now - more) <= SAME_SUM);
    if (refused.length === 0) return null;
    const past = Math.max(...refused.map((one) => -one.now));
    const pastBy = exactAmount((at.minor ? fromMinorUnits(Math.round(past), at.scale) : past.toFixed(at.scale)) ?? '0', at.scale) ?? '0';
    return limitOf(taken, less(amount, pastBy, at.scale), at.scale);
  } catch (error) {
    deps.log?.warn({ attempt: attempt.id, err: error }, 'the app’s limit on refunds could not be asked; the refund goes on as ever');
    return null;
  }
}
