// SPDX-License-Identifier: MIT
/**
 * A PAUSE THE MEMBER MAKES THEMSELF, by the rules of their plan (the app's
 * `plans.memberPause`): from a renewal, for a whole number of periods, ending
 * by itself. Told apart from a pause staff make (`staff.ts`), which has no end
 * and no row, and never moves the minimum term.
 *
 *   - WHAT IS SAID FIRST. `pauseTerms` answers the days, the fee and the end of
 *     the minimum term before and after, with a `quote` of them all. The pause
 *     is made only with the quote read, so what is booked is what was
 *     confirmed: a renewal taken meanwhile, or a plan edited, asks again.
 *   - WHEN. From the first renewal the plan's notice allows. "So many a year"
 *     is counted over the twelve months before the new one begins, so no turn
 *     of a year gives two.
 *   - THE FEE. The pause waits `unpaid`; its payment books it. Not paid by the
 *     day it would begin, it is dropped, and money that comes later is given
 *     back.
 *   - THE MINIMUM TERM. Where the plan says a pause moves it, the paused days
 *     are added to it, and only while it still runs when the pause begins: one
 *     already over is never brought back. Resumed early, the days not paused
 *     are taken off again. The sum is kept on the membership (`termMovedBy`)
 *     and read in one place (`terms.ts`).
 *   - THE END. The hourly run resumes it on its day: the service charges a
 *     fresh period, a pay-link member gets it due. A declined card is a failed
 *     charge like any other: past due under the rule in force, not paused, and
 *     tried again on the days below until it lapses.
 *
 * Only for a service that can bring a pause back without the member
 * (`resumesAtOnce`), or a pay link; never while a charge has failed.
 */
import { createHash } from 'node:crypto';

import { addInterval, isProviderError } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipPause, type MembershipSettings } from '@adminium/meta';

import { serviceAway, serviceLookup, type ActionAnswer, type ActionDeps } from './actions.js';
import { givePauseFeeBack, pauseFeeSeenTo, type PauseFeeDeps } from './give-back.js';
import { readPlan } from './link.js';
import { mirrorMember, mirrorNewPause, mirrorPause } from './mirror.js';
import { closePause, pauseLeft, termMovedBy } from './pause-rows.js';
import type { MembershipPlan } from './plans.js';
import { entryOf, settleMembership } from './settle.js';
import { pauseMembership, resumeMembership, type RefundFn } from './staff.js';
import { DAY_MS, ruleOnPastDue } from './states.js';
import { minimumTermEndsOn } from './terms.js';

const HOUR_MS = 3_600_000;

/** Days after a declined resume it is tried again; after the last, the membership lapses. */
export const RESUME_TRIES_DAYS = [1, 3, 7, 14] as const;

type Refusal = Extract<ActionAnswer, { ok: false }>;
const refused = (code: Refusal['code'], message: string): Refusal => ({ ok: false, code, message });
const CHANGED = 'This membership changed meanwhile. Look again.';

export interface PauseTerms {
  from: number;
  until: number;
  periods: number;
  shortest: number;
  longest: number;
  fee: string | null;
  currency: string;
  movesTerm: boolean;
  /** The end of the minimum term now, and after this pause; null for a plan with none, or one over. */
  termEndsAt: number | null;
  termEndsAfter: number | null;
  /** Pauses still open to the member in the twelve months this one falls in, itself counted. */
  left: number;
  /** What the member confirms: the terms above, in one word. */
  quote: string;
}

/** Whether the member's plan and service let them pause at all: what the screen offers it by. */
export async function mayPause(deps: ActionDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan | null): Promise<Refusal | null> {
  if (entry.pauses === undefined || plan?.pause == null) return refused('NOT_SUPPORTED', 'This membership cannot be paused online.');
  if (membership.way === 'trial') return refused('NOT_SUPPORTED', 'A trial cannot be paused.');
  // The app's currency was changed since they joined: what a pause costs now is no sum in the member's.
  if (plan.currency !== membership.currency && entry.plans.memberPause?.fee !== undefined) return refused('NOT_SUPPORTED', 'This membership cannot be paused online. Ask the business.');
  const now = (deps.now ?? Date.now)();
  if (membership.status !== 'active' || membership.cancelAtPeriodEnd || membership.endsOn !== null || membership.pauseFrom !== null || membership.paidThrough === null || membership.paidThrough <= now) return refused('NOT_NOW', 'Only a running membership can be paused.');
  const repo = membershipsRepo(deps.meta);
  const pauses = await repo.pausesOf(membership.id);
  if (pauses.some((one) => one.state === 'unpaid' || one.state === 'booked' || one.state === 'running')) return refused('NOT_NOW', 'A pause is booked already.');
  // A charge that failed, and nothing paid since, is settled first: a pause is no way round it.
  const periods = await repo.periodsOf(membership.id);
  const paidSince = Math.max(0, ...periods.filter((one) => one.kind === 'period' && (one.state === 'paid' || one.state === 'disputed')).map((one) => one.startsAt));
  if (periods.some((one) => one.state === 'failed' && one.startsAt > paidSince)) return refused('NOT_NOW', 'A payment has failed. Pay it first.');
  if (membership.way === 'provider') {
    const lookup = await serviceLookup(deps, membership);
    if (lookup === null) return serviceAway();
    if (lookup.provider.resumesAtOnce !== true) return refused('NOT_SUPPORTED', 'This payment service cannot pause a membership online. Ask the business.');
  }
  return null;
}

/** What a pause asked for now would be, or why there is none. `periods`: how long; the shortest when not said. */
export async function pauseTerms(deps: ActionDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan | null, periods: number | null): Promise<{ ok: true; terms: PauseTerms } | Refusal> {
  const refusal = await mayPause(deps, entry, membership, plan);
  if (refusal !== null) return refusal;
  const rules = plan!.pause!;
  const asked = periods ?? rules.shortest;
  if (!Number.isInteger(asked) || asked < rules.shortest || asked > rules.longest) return refused('NOT_NOW', rules.shortest === rules.longest ? `A pause is ${String(rules.longest)} periods long.` : `A pause is from ${String(rules.shortest)} to ${String(rules.longest)} periods long.`);
  const now = (deps.now ?? Date.now)();
  const earliest = now + rules.noticeDays * DAY_MS;
  let from = membership.paidThrough!;
  for (let step = 0; from < earliest && step < 400; step += 1) from = addInterval(from, plan!.interval, plan!.intervalCount);
  const until = addInterval(from, plan!.interval, plan!.intervalCount * asked);
  const since = addInterval(from, 'month', -12);
  const taken = (await membershipsRepo(deps.meta).pausesOf(membership.id)).filter((one) => one.state !== 'dropped' && one.fromAt > since).length;
  if (taken >= rules.aYear) return refused('PAUSES_USED', 'No more pauses are left for this membership this year.');
  const minimumEnd = minimumTermEndsOn(membership, plan);
  const termEndsAt = minimumEnd !== null && minimumEnd > now ? minimumEnd : null;
  const movesTerm = rules.movesTerm && termEndsAt !== null && termEndsAt > from;
  const terms = { from, until, periods: asked, shortest: rules.shortest, longest: rules.longest, fee: rules.fee, currency: membership.currency, movesTerm, termEndsAt, termEndsAfter: movesTerm ? minimumTermEndsOn({ ...membership, pauseUntil: until, termMovedBy: membership.termMovedBy + (until - from) }, plan) : termEndsAt, left: rules.aYear - taken };
  const quote = createHash('sha256').update(JSON.stringify([membership.id, from, until, terms.fee, movesTerm, terms.termEndsAfter])).digest('hex').slice(0, 32);
  return { ok: true, terms: { ...terms, quote } };
}

/** Books a pause by the quote the member read. With a fee it waits for it, and the answer is where to pay. */
export async function askPause(deps: ActionDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan | null, input: { periods: number; quote: string }): Promise<ActionAnswer> {
  const told = await pauseTerms(deps, entry, membership, plan, input.periods);
  if (!told.ok) return told;
  const { terms } = told;
  if (terms.quote !== input.quote) return refused('NOT_NOW', 'The dates of this pause have changed. Read them again.');
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const made = await repo.addPause({ membershipId: membership.id, connectionId: membership.connectionId, periods: terms.periods, fromAt: terms.from, untilAt: terms.until, movesTerm: terms.movesTerm, fee: terms.fee, currency: terms.currency, state: terms.fee === null ? 'booked' : 'unpaid' }, at);
  if (made === null) return refused('NOT_NOW', 'A pause is booked already.');
  let pause: MembershipPause = made;
  try {
    const pauseKey = await mirrorNewPause(deps, entry, membership, pause);
    await repo.movePause(pause.id, [pause.state], { pauseKey }, at);
    pause = { ...pause, pauseKey };
  } catch (error) {
    // No row to show or pay it by: as if never asked.
    await repo.movePause(pause.id, [pause.state], { state: 'dropped' }, at);
    throw error;
  }
  if (pause.fee !== null) return payFor(entry, pause);
  const booked = await bookNow(deps, entry, membership, pause, at);
  if (!booked.ok) await closePause(deps, entry, pause, 'dropped', at);
  return booked;
}

const payFor = (entry: MembershipEntry, pause: MembershipPause): ActionAnswer =>
  entry.pauses === undefined || pause.pauseKey === null ? refused('NOT_NOW', 'Nothing is due on this membership.') : { ok: true, pay: { periodsTable: entry.pauses.table, periodKey: pause.pauseKey } };

/** The pay page of a pause still waiting for its fee, asked for again. */
export async function payPause(deps: ActionDeps, entry: MembershipEntry, membership: Membership): Promise<ActionAnswer> {
  const waiting = (await membershipsRepo(deps.meta).pausesOf(membership.id)).find((one) => one.state === 'unpaid');
  if (waiting === undefined || waiting.fromAt <= (deps.now ?? Date.now)()) return refused('NOT_NOW', 'No pause is waiting for its fee.');
  return payFor(entry, waiting);
}

/** Puts a booked pause on the membership; the service is told once the period before it is paid. */
async function bookNow(deps: ActionDeps, entry: MembershipEntry, membership: Membership, pause: MembershipPause, at: number): Promise<ActionAnswer> {
  const repo = membershipsRepo(deps.meta);
  if (membership.status !== 'active' || membership.cancelAtPeriodEnd || membership.endsOn !== null || membership.pauseFrom !== null || membership.paidThrough === null) return refused('NOT_NOW', CHANGED);
  const moved = termMovedBy(await repo.pausesOf(membership.id));
  if (pause.fromAt === membership.paidThrough) {
    const paused = await pauseMembership(deps, entry, membership, { pauseUntil: pause.untilAt, termMovedBy: moved });
    if (paused.ok) await repo.movePause(pause.id, ['booked'], { toldAt: at }, at);
    return paused;
  }
  // From a later renewal: the ones before it are charged as ever.
  const after = await repo.move(membership.id, membership.version, { pauseFrom: pause.fromAt, pauseUntil: pause.untilAt, termMovedBy: moved }, at);
  if (after === null) return refused('NOT_NOW', CHANGED);
  await mirrorMember(deps, entry, after);
  return { ok: true };
}

/** `appName`, `hub`: who is told of a fee the service does not give back, and how. */
export type PauseDeps = ActionDeps & { refund?: RefundFn | undefined } & Pick<PauseFeeDeps, 'appName' | 'hub' | 'heard'>;

/**
 * The member ends their own pause: one not begun is taken back, nothing
 * charged and its fee given back; one running resumes now, with a fresh period
 * charged. One whose card was declined on its day is tried again now.
 */
export async function endPause(deps: PauseDeps, entry: MembershipEntry, settings: Pick<MembershipSettings, 'failedRule' | 'graceDays' | 'linkGraceDays'>, membership: Membership, plan: MembershipPlan | null): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  const pauses = await membershipsRepo(deps.meta).pausesOf(membership.id);
  const declined = pauses.find((one) => one.nextTryAt !== null || (one.tries > 0 && membership.status === 'lapsed'));
  if (declined !== undefined) return comeBack(deps, entry, settings, membership, declined, plan, at);
  const open = pauses.find((one) => one.state === 'unpaid' || one.state === 'booked' || one.state === 'running');
  // A pause staff made is theirs to end.
  if (open === undefined) return refused('NOT_NOW', 'This membership is not paused.');
  if (open.state === 'unpaid') {
    await closePause(deps, entry, open, 'dropped', at);
    return { ok: true };
  }
  const notBegun = membership.status !== 'paused';
  const answer = await resumeMembership(deps, entry, membership, plan);
  if (answer.ok && notBegun) await givePauseFeeBack(deps, membership, open, open.attemptId);
  return answer;
}

/** Resumes a membership whose pause is over: charged at its service, or due by link. */
async function comeBack(deps: ActionDeps, entry: MembershipEntry, settings: Pick<MembershipSettings, 'failedRule' | 'graceDays' | 'linkGraceDays'>, membership: Membership, pause: MembershipPause, plan: MembershipPlan | null, at: number): Promise<ActionAnswer> {
  const repo = membershipsRepo(deps.meta);
  if (membership.way !== 'provider') return resumeMembership(deps, entry, membership, plan, { startsAt: pause.untilAt });
  const lookup = membership.subscriptionRef === null ? null : await serviceLookup(deps, membership);
  if (lookup === null) return serviceAway();
  const answer = await lookup.provider.resume(membership.subscriptionRef!, { idempotencyKey: `mbk:${pause.id}:${String(pause.tries)}` });
  if (isProviderError(answer)) return serviceAway(answer);
  const paid = answer.status !== 'paused' && answer.status !== 'ended';
  // A failed charge from the first try on: the pause itself is over, whatever the card says.
  const wait = RESUME_TRIES_DAYS[pause.tries];
  const rest = { tries: pause.tries + 1, nextTryAt: paid || wait === undefined ? null : pause.untilAt + wait * DAY_MS };
  if (pause.state === 'over') await repo.movePause(pause.id, ['over'], paid ? { tries: 0, nextTryAt: null } : rest, at);
  else if (await repo.movePause(pause.id, ['booked', 'running'], { state: 'over', endedAt: pause.untilAt, ...(paid ? {} : rest) }, at)) await mirrorPause(deps, entry, pause, 'over');
  let current = await repo.get(membership.id);
  for (let tries = 0; tries < 5 && current !== null && current.status !== 'ended'; tries += 1) {
    const rule = ruleOnPastDue(settings, current, at);
    const change = paid
      ? { pauseFrom: null, pauseUntil: null }
      : { pauseFrom: null, pauseUntil: null, renewsOn: null, ...(rest.nextTryAt === null ? { status: 'lapsed' as const, rule: null, graceEndsAt: null } : current.status === 'past_due' ? {} : { status: 'past_due' as const, rule: rule.rule, graceEndsAt: rule.graceEndsAt }) };
    const moved = await repo.move(current.id, current.version, change, at);
    if (moved !== null) {
      await mirrorMember(deps, entry, moved);
      break;
    }
    current = await repo.get(membership.id);
  }
  // What the service says of the charge, its failed period too.
  await settleMembership(deps, membership.id).catch(() => undefined);
  return paid ? { ok: true } : refused('NOT_NOW', 'The card was declined. Change the card and try again.');
}

/** What the hourly run does about one pause. */
async function stepPause(deps: PauseDeps, entry: MembershipEntry, settings: MembershipSettings, pause: MembershipPause, at: number): Promise<boolean> {
  const repo = membershipsRepo(deps.meta);
  const membership = await repo.get(pause.membershipId);
  if (membership === null) return false;
  const leaving = membership.status === 'ended' || membership.status === 'cancelling';
  if (pause.state === 'over') {
    // A declined resume, on one of its days.
    if (leaving || membership.status === 'active') return repo.movePause(pause.id, ['over'], { nextTryAt: null }, at);
    if (pause.nextTryAt === null || pause.nextTryAt > at) return false;
    return (await comeBack(deps, entry, settings, membership, pause, await readPlan(deps, entry, membership, membership.planKey), at)).ok;
  }
  if (pause.state === 'unpaid') {
    if (leaving || pause.fromAt <= at) return closePause(deps, entry, pause, 'dropped', at);
    // Its fee recorded by hand moved the app's row, and no payment of ours says so: booked now.
    const row = pause.pauseKey === null || entry.pauses === undefined ? null : await deps.sources.readRow(membership.connectionId, entry.pauses.table, pause.pauseKey);
    if (row === null || String(row[entry.pauses!.state.column]) !== entry.pauses!.state.booked || !(await repo.movePause(pause.id, ['unpaid'], { state: 'booked' }, at))) return false;
    return (await bookNow(deps, entry, membership, { ...pause, state: 'booked' }, at)).ok;
  }
  if (leaving) {
    const begun = pause.fromAt < at;
    const closed = await closePause(deps, entry, pause, begun ? 'over' : 'dropped', at);
    if (closed && !begun) await givePauseFeeBack(deps, membership, pause, pause.attemptId);
    return closed;
  }
  // Staff resumed it, or it was moved by hand: it is no pause any more.
  if (membership.pauseFrom === null && pause.toldAt !== null) return (await pauseLeft(deps, entry, membership, at)) !== null;
  if (membership.status === 'paused') {
    if (pause.untilAt <= at) return (await comeBack(deps, entry, settings, membership, pause, await readPlan(deps, entry, membership, membership.planKey), at)).ok;
    if (pause.state !== 'booked') return false;
    const running = await repo.movePause(pause.id, ['booked'], { state: 'running' }, at);
    if (running) await mirrorPause(deps, entry, pause, 'running');
    return running;
  }
  if (membership.status !== 'active' || membership.paidThrough === null || pause.toldAt !== null) return false;
  // Booked and not yet told: its renewal was paid, so the service is told now; one that renewed past it moves on with the renewal.
  if (membership.paidThrough < pause.fromAt) return false;
  let due = pause;
  if (membership.paidThrough > pause.fromAt) {
    const plan = await readPlan(deps, entry, membership, membership.planKey);
    if (plan === null) return false;
    const dates = { fromAt: membership.paidThrough, untilAt: addInterval(membership.paidThrough, plan.interval, plan.intervalCount * pause.periods) };
    if (!(await repo.movePause(pause.id, ['booked'], dates, at))) return false;
    due = { ...pause, ...dates };
    await mirrorPause(deps, entry, due, 'booked');
  }
  const free = membership.pauseFrom === null ? membership : await repo.move(membership.id, membership.version, { pauseFrom: null, pauseUntil: null }, at);
  return free === null ? false : (await bookNow(deps, entry, free, due, at)).ok;
}

/** Every open pause on a connection, and every declined resume whose day has come. One that fails stops nobody. */
export async function stepPauses(deps: PauseDeps, connectionId: string, tally: { resumed: number; failed: number }): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  for (const pause of await repo.pausesToStep(connectionId)) {
    try {
      const membership = await repo.get(pause.membershipId);
      const settings = membership === null ? null : await repo.settingsFor(membership);
      const entry = await entryOf(settings);
      if (settings === null || entry === null) continue;
      if (await stepPause(deps, entry, settings, pause, (deps.now ?? Date.now)())) tally.resumed += 1;
    } catch {
      tally.failed += 1;
    }
  }
  // Dropped before it began, and nobody saw to its fee (a server stopped in between, or staff resumed the membership): a person is told, for two months.
  const now = (deps.now ?? Date.now)();
  for (const pause of await repo.pausesDropped(connectionId, now - 60 * DAY_MS, now - HOUR_MS)) {
    try {
      const membership = await repo.get(pause.membershipId);
      if (membership !== null && !(await pauseFeeSeenTo(deps.meta, pause.attemptId!))) await givePauseFeeBack(deps, membership, pause, pause.attemptId, { since: pause.endedAt ?? now, person: true });
    } catch {
      tally.failed += 1;
    }
  }
}

/**
 * A pause's fee, recorded: the pause is booked. Paid too late (dropped, begun
 * without it, a membership that is ending or behind), the fee is given back.
 */
export async function pauseFeePaid(deps: PauseDeps, attemptId: string): Promise<'booked' | 'given-back' | 'not-ours'> {
  const at = (deps.now ?? Date.now)();
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || attempt.payable.kind !== 'profile' || attempt.payable.connectionId === null) return 'not-ours';
  const repo = membershipsRepo(deps.meta);
  for (const pause of await repo.pausesByKey(attempt.payable.connectionId, attempt.payable.rowKey)) {
    const membership = await repo.get(pause.membershipId);
    const entry = membership === null ? null : await entryOf(await repo.settingsFor(membership));
    if (membership === null || entry?.pauses === undefined || entry.pauses.table !== attempt.payable.tableName) continue;
    if (pause.attemptId === attemptId) return pause.state === 'dropped' ? 'given-back' : 'booked';
    if (pause.state === 'unpaid' && (await repo.movePause(pause.id, ['unpaid'], { state: 'booked', attemptId }, at))) {
      const booked = pause.fromAt > at ? await bookNow(deps, entry, membership, { ...pause, state: 'booked', attemptId }, at) : refused('NOT_NOW', CHANGED);
      // The service away for now: the hourly run tells it. Anything else, and there is no pause to pay for.
      if (booked.ok || booked.code === 'SERVICE_AWAY') {
        await mirrorPause(deps, entry, pause, 'booked');
        return 'booked';
      }
      await closePause(deps, entry, { ...pause, state: 'booked' }, 'dropped', at);
    }
    await givePauseFeeBack(deps, membership, pause, attemptId);
    return 'given-back';
  }
  return 'not-ours';
}
