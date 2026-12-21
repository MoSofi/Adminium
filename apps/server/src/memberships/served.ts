// SPDX-License-Identifier: MIT
/**
 * HOW OFTEN A PLAN OF A FIXED NUMBER OF PAYMENTS HAS BEEN PAID, asked before a
 * service is told to stop, before a pay link's next period is written and
 * before a renewal is announced. One count for the three.
 *
 * ── ONLY THE PLAN THAT RUNS NOW ────────────────────────────────────────────
 * A member may have paid a year on another plan before changing to one of 12
 * payments: they owe that plan its 12. So a period counts only when it was
 * paid on the membership's plan of today, whatever its price was then. The
 * app's own period row says which plan it was for, where the app keeps it
 * (`periods.plan`).
 *
 * Where rows do not say, the audit log does, as far as it is certain:
 *   - it still holds the joining of this membership (or an older one) and no
 *     change of plan since: every period was this plan's;
 *   - it holds a change: counted from the first period after the last one, when
 *     every period since was charged at the price of today and the one before
 *     at another, so the change is seen to have taken effect.
 * Anything else is `unsure`: nobody is ended early on a guess, and a person is
 * asked to look. Too few periods of any plan at all is never unsure.
 *
 * ── WHAT COUNTS ────────────────────────────────────────────────────────────
 * A stretch of time paid for once: paid, disputed, or refunded. A plan of 12
 * payments is agreed to run 12 periods, so giving one back is no reason to
 * charge a thirteenth. A pay link bills a refunded stretch again: the same
 * stretch, counted once, so a payment taken twice ends nobody a period early.
 * A failed or voided one was never served.
 *
 * A plan about to be left ends nobody: at the renewal the next plan takes
 * over, and its own count begins there.
 */
import { sameAmount } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { auditRepo, membershipsRepo, type Membership, type MembershipPeriod } from '@adminium/meta';

import type { MirrorDeps } from './mirror.js';
import { quantityTimes } from './plans.js';

type Deps = Pick<MirrorDeps, 'meta' | 'sources'>;
type Counted = Pick<Membership, 'id' | 'connectionId' | 'planKey' | 'nextPlanKey' | 'priceAmount' | 'quantity' | 'createdAt'>;
export type Served = 'yes' | 'no' | 'unsure';

const PLAN_CHANGES: readonly string[] = ['membership.change', 'payments.membership.change', 'payments.membership.upgrade'];
const PRICE_MOVES: readonly string[] = ['payments.membership.move-price', 'membership.accept-price'];
/** A joining is written to the log once its sign-up page is made. */
const START_LOGGED_WITHIN_MS = 10 * 60_000;

const stretches = (periods: Iterable<MembershipPeriod>): Set<number> => new Set([...periods].map((one) => one.startsAt));

/**
 * Whether the plan that runs now has been paid `most` times (null: it has no
 * such number). `leaving`: another plan takes over at the renewal.
 */
export async function servedOut(deps: Deps, entry: Pick<MembershipEntry, 'periods'>, membership: Counted, most: number | null, leaving = membership.nextPlanKey !== null): Promise<Served> {
  if (most === null || leaving) return 'no';
  const served = (await membershipsRepo(deps.meta).periodsOf(membership.id))
    .filter((one) => one.kind === 'period' && (one.state === 'paid' || one.state === 'disputed' || one.state === 'refunded'))
    .sort((a, b) => a.startsAt - b.startsAt);
  if (stretches(served).size < most) return 'no';

  const plans = await Promise.all(served.map((one) => planOfPeriod(deps, entry, membership.connectionId, one)));
  const ours = stretches(served.filter((_, at) => plans[at] === membership.planKey));
  if (ours.size >= most) return 'yes';
  const perhaps = stretches(served.filter((_, at) => plans[at] === membership.planKey || plans[at] === null));
  if (perhaps.size < most) return 'no';

  const counted = await byHistory(deps, membership, served, plans.some((one) => one !== null && one !== membership.planKey));
  return counted === null ? 'unsure' : counted >= most ? 'yes' : 'no';
}

/** The plan a period's own row in the app names; null when it names none. An app that cannot be read throws, and is asked again. */
async function planOfPeriod(deps: Deps, entry: Pick<MembershipEntry, 'periods'>, connectionId: string, period: MembershipPeriod): Promise<string | null> {
  if (entry.periods.plan === undefined || period.periodKey === null) return null;
  const plan = (await deps.sources.readRow(connectionId, entry.periods.table, period.periodKey))?.[entry.periods.plan];
  return plan === null || plan === undefined ? null : String(plan);
}

/** Counted by what the audit log says was done to the membership; null when that does not make it certain. */
async function byHistory(deps: Deps, membership: Counted, served: readonly MembershipPeriod[], otherPlanSeen: boolean): Promise<number | null> {
  const log = auditRepo(deps.meta);
  let changedAt: number | null = null;
  let priceMoved = false;
  for await (const act of log.actsNamed([...PLAN_CHANGES, ...PRICE_MOVES], ['data', 'payments'])) {
    if ((act.changes as { after?: { membership?: unknown } } | null)?.after?.membership !== membership.id) continue;
    if (PLAN_CHANGES.includes(act.action)) changedAt = act.createdAt;
    else priceMoved = true;
  }
  if (changedAt === null) {
    if (otherPlanSeen) return null;
    // Entries go by age alone, so one as old as this membership means none about it is gone.
    for await (const start of log.actsNamed(['membership.start'], ['data'], 1)) return start.createdAt <= membership.createdAt + START_LOGGED_WITHIN_MS ? stretches(served).size : null;
    return null;
  }
  if (priceMoved) return null;
  const now = quantityTimes(membership.priceAmount, membership.quantity);
  const before = served.filter((one) => one.startsAt <= changedAt);
  const after = served.filter((one) => one.startsAt > changedAt);
  // The very first may carry a joining fee, so its price alone proves no other plan.
  const left = before.length < 2 ? undefined : before[before.length - 1];
  if (left === undefined || sameAmount(left.amount, now) || after.some((one) => !sameAmount(one.amount, now))) return null;
  return stretches(after).size;
}
