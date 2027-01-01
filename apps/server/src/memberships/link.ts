// SPDX-License-Identifier: MIT
/**
 * PAY-LINK MEMBERS: the periods the engine bills itself. Nobody charges a
 * pay link, so the engine writes each period and reads each payment:
 *
 *   - RENEWAL. `renew days before` the end (a week when the admin set
 *     none), the daily job writes the next period `due`: at the member's
 *     kept price, or the booked plan's price when a change waits for the
 *     renewal. It is the app's period payable like the first: its pay link,
 *     pay page and reminders are the payment half's. A plan with a fixed
 *     number of periods writes none past the last; the member ends at the end
 *     of what they paid for. A renewal voids an open difference.
 *   - PAID. A period's payment, once recorded, moves `paid_through` one period
 *     from the old end (a late payment starts nothing anew), turns the member
 *     `active` and clears the rule in force. A paid period of the booked plan,
 *     or a paid difference, puts the booked plan in force.
 *   - AN UPGRADE AT ONCE. A `difference` period, due now: the new price less
 *     the old over the time left of the period paid for, in whole minor units,
 *     rounded down, never below nothing or above the new price. One at a time:
 *     a second upgrade voids the first.
 *
 * A payment that lands on a period no longer due (voided, ended) moves
 * nothing here: the payment half keeps it for a person.
 */
import { addInterval, sameAmount } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipPeriod, type MetaDb, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { mirrorMember, mirrorNewPeriod, mirrorPeriodState, movePeriodRow, type MirrorDeps } from './mirror.js';
import { planCurrency, planNow, quantityTimes, type MembershipPlan } from './plans.js';
import { entryOf, paidThroughOf } from './settle.js';
import { servedOut } from './served.js';
import { MEMBERSHIPS_PERIOD_PAID_JOB } from './settle-job.js';
import { DAY_MS, RENEW_DAYS_DEFAULT, takesLook } from './states.js';
import { endTurnedAway, tellTurnedAway, turnsAway } from './turned-away.js';

/** How long before the end a renewal is written, when the admin set nothing. */
export { RENEW_DAYS_DEFAULT } from './states.js';

export type LinkDeps = MirrorDeps & { now?: () => number; /** An app's name as staff know it. */ appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined };

/** A plan as the app's plans table holds it now, in the currency it is sold in now, or null when its row does not read whole. An amount of it is the member's only where that is the membership's own currency. */
export async function readPlan(deps: LinkDeps, entry: MembershipEntry, membership: Pick<Membership, 'connectionId' | 'currency'>, key: string): Promise<MembershipPlan | null> {
  const row = await deps.sources.readRow(membership.connectionId, entry.plans.table, key);
  return row === null ? null : planNow(entry, key, row, await planCurrency(entry, membership.connectionId, deps.sources), membership.currency);
}

/** Marks a member whose booked change was overtaken by a change of the app's currency, unless something weightier is marked. */
const currencyLook = (membership: Pick<Membership, 'needsLook' | 'needsLookReason'>): Partial<Pick<Membership, 'needsLook' | 'needsLookReason'>> => (takesLook(membership, 'currency') ? { needsLook: true, needsLookReason: 'currency' } : {});

/** One unit's price of a sum for so many, or null where it does not divide evenly. */
function unitOf(sum: string, quantity: number): string | null {
  const minor = BigInt(sum.replace('.', ''));
  if (quantity < 1 || minor % BigInt(quantity) !== 0n) return null;
  const scale = decimals(sum);
  const text = (minor / BigInt(quantity)).toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

/**
 * An upgrade's difference, now: (new − old) × time left ÷ the period, in
 * whole minor units, rounded down, within nothing and the new price. All
 * amounts in one currency's decimals.
 */
export function differenceOf(input: { oldAmount: string; newAmount: string; quantity: number; left: number; span: number }): string {
  const scale = Math.max(decimals(input.oldAmount), decimals(input.newAmount));
  const minor = (amount: string): bigint => {
    const [whole = '0', fraction = ''] = quantityTimes(amount, input.quantity).split('.');
    return BigInt(whole + fraction.padEnd(scale, '0'));
  };
  const fresh = minor(input.newAmount);
  const span = BigInt(Math.max(1, Math.floor(input.span / 1000)));
  const left = BigInt(Math.max(0, Math.min(Math.floor(input.left / 1000), Number(span))));
  let owed = ((fresh - minor(input.oldAmount)) * left) / span;
  if (owed < 0n) owed = 0n;
  if (owed > fresh) owed = fresh;
  const text = owed.toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

function decimals(amount: string): number {
  return amount.split('.')[1]?.length ?? 0;
}

const isZero = (amount: string): boolean => /^0+(\.0+)?$/.test(amount);

/** Voids a pay-link member's open differences, here and in the app (which ends their pay pages). */
export async function voidDifferences(deps: LinkDeps, entry: MembershipEntry, membership: Pick<Membership, 'id' | 'connectionId'>, at: number): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  let voided = 0;
  for (const period of await repo.periodsOf(membership.id)) {
    if (period.kind !== 'difference' || period.state !== 'due') continue;
    if (!(await repo.movePeriod(period.id, ['due'], { state: 'void' }, at))) continue;
    voided += 1;
    if (period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'void');
  }
  return voided;
}

/**
 * A pay-link member who cancels: their open difference and a renewal written
 * ahead are voided (and so their pay pages). One that is void here and still
 * due in the app, because the write there failed the first time, is voided
 * there too; with nothing left to do, nothing is written. Answers how many it
 * voided, here or there. `all`: whatever is due, for a membership ended now.
 */
export async function voidAhead(deps: LinkDeps, entry: MembershipEntry, membership: Pick<Membership, 'id' | 'connectionId' | 'paidThrough'>, at: number, all = false): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  let voided = 0;
  for (const period of await repo.periodsOf(membership.id)) {
    if (period.state === 'void' && period.periodKey !== null && (await movePeriodRow(deps, entry, membership.connectionId, period.periodKey, 'void', 'due')) === 'written') voided += 1;
    if (period.state !== 'due') continue;
    const ahead = all || period.kind === 'difference' || (period.kind === 'period' && membership.paidThrough !== null && period.startsAt >= membership.paidThrough);
    if (!ahead || !(await repo.movePeriod(period.id, ['due'], { state: 'void' }, at))) continue;
    voided += 1;
    if (period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'void');
  }
  return voided;
}

/** Writes a period due, here and in the app. */
export async function writeDue(deps: LinkDeps, entry: MembershipEntry, membership: Membership, period: Pick<MembershipPeriod, 'kind' | 'amount' | 'startsAt' | 'endsAt'>, at: number, planKey: string = membership.planKey): Promise<MembershipPeriod> {
  const repo = membershipsRepo(deps.meta);
  const made = await repo.addPeriod({ membershipId: membership.id, attemptId: null, providerRef: null, periodKey: null, currency: membership.currency, state: 'due', ...period }, at);
  const periodKey = await mirrorNewPeriod(deps, entry, membership, made, planKey);
  await repo.movePeriod(made.id, ['due'], { periodKey }, at);
  return { ...made, periodKey };
}

/**
 * A pay-link membership whose day has come: billed now, and past due under
 * lock until its first period is paid, as any fresh period nobody paid for.
 * False when another run moved it first.
 */
export async function startLink(deps: LinkDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<boolean> {
  if (membership.way !== 'link' || membership.status !== 'scheduled' || membership.startsAt === null || membership.startsAt > at) return false;
  const moved = await membershipsRepo(deps.meta).move(membership.id, membership.version, { status: 'past_due', rule: 'lock', graceEndsAt: null }, at);
  if (moved === null) return false;
  await billStart(deps, entry, moved, at);
  await mirrorMember(deps, entry, moved);
  return true;
}

/** The joining fee agreed (a period of its own: it pays for no time) and the first period, each due once. */
export async function billStart(deps: LinkDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<void> {
  if (membership.startsAt === null) return;
  const periods = await membershipsRepo(deps.meta).periodsOf(membership.id);
  const plan = await readPlan(deps, entry, membership, membership.planKey);
  if (plan === null) return;
  const starts = membership.startsAt;
  if (membership.joiningFee !== null && !periods.some((one) => one.kind === 'fee')) await writeDue(deps, entry, membership, { kind: 'fee', amount: membership.joiningFee, startsAt: starts, endsAt: starts }, at);
  if (!periods.some((one) => one.kind === 'period')) await writeDue(deps, entry, membership, { kind: 'period', amount: quantityTimes(membership.priceAmount, membership.quantity), startsAt: starts, endsAt: addInterval(starts, plan.interval, plan.intervalCount) }, at);
}

export type RenewOutcome = 'written' | 'waiting' | 'last' | 'unreadable';

/** The next period of a pay-link member, due, once its time has come. */
export async function renewLink(deps: LinkDeps, entry: MembershipEntry, membership: Membership, renewDaysBefore: number | null, at: number): Promise<RenewOutcome> {
  if (membership.way !== 'link' || membership.status !== 'active' || membership.cancelAtPeriodEnd || membership.paidThrough === null) return 'waiting';
  const through = membership.paidThrough;
  // A pause booked from the end: nothing is billed.
  if (membership.pauseFrom !== null && membership.pauseFrom <= through) return 'waiting';
  if (at < through - (renewDaysBefore ?? RENEW_DAYS_DEFAULT) * DAY_MS) return 'waiting';
  const repo = membershipsRepo(deps.meta);
  const periods = await repo.periodsOf(membership.id);
  // Written once: a period from the end on, due or paid, is the renewal.
  if (periods.some((period) => period.kind === 'period' && period.startsAt >= through && ['due', 'paid', 'disputed'].includes(period.state))) return 'waiting';
  const current = await readPlan(deps, entry, membership, membership.planKey);
  if (current === null) return 'unreadable';
  // A plan of a fixed number of periods: past the last, the member ends at what they paid for.
  const last = await servedOut(deps, entry, membership, current.maxPeriods);
  if (last === 'unsure' && !membership.needsLook) {
    // Never ended early on a guess: a person counts, and the next period is written meanwhile.
    membership = (await repo.move(membership.id, membership.version, { needsLook: true, needsLookReason: 'periodCount' }, at)) ?? membership;
  }
  if (last === 'yes') {
    const ending = await repo.move(membership.id, membership.version, { status: 'cancelling', cancelAtPeriodEnd: true, renewsOn: null }, at);
    if (ending !== null) await mirrorMember(deps, entry, ending);
    return 'last';
  }
  const next = membership.nextPlanKey === null ? null : await readPlan(deps, entry, membership, membership.nextPlanKey);
  if (membership.nextPlanKey !== null && next === null) return 'unreadable';
  // Booked before the app's currency was changed: what the plan costs now is no sum in the member's. They go on as they are, and a person is told.
  const booked = next?.currency === membership.currency ? next : null;
  const plan = booked ?? current;
  // The member keeps their price on their own plan, until a price moved by staff is due; a booked plan is billed at its price now.
  const due = booked === null && membership.priceMoveFrom !== null && through >= membership.priceMoveFrom;
  const moving = due && current.currency === membership.currency;
  const overtaken = next !== booked || due !== moving;
  const unit = booked !== null ? booked.amount : moving ? current.amount : membership.priceAmount;
  await voidDifferences(deps, entry, membership, at);
  await writeDue(deps, entry, membership, { kind: 'period', amount: quantityTimes(unit, membership.quantity), startsAt: through, endsAt: addInterval(through, plan.interval, plan.intervalCount) }, at, plan.key);
  const renews = await repo.move(membership.id, membership.version, { renewsOn: through, ...(moving ? { priceAmount: current.amount } : {}), ...(due ? { priceMoveFrom: null } : {}), ...(next === booked ? {} : { nextPlanKey: null }), ...(overtaken ? currencyLook(membership) : {}) }, at);
  if (renews !== null) await mirrorMember(deps, entry, renews);
  return 'written';
}

/** An upgrade at once for a pay-link member: its difference, due now. Null when nothing is owed (the change waits for the renewal). */
export async function upgradeLinkNow(deps: LinkDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan, at: number): Promise<MembershipPeriod | null> {
  const repo = membershipsRepo(deps.meta);
  const periods = await repo.periodsOf(membership.id);
  const paying = periods.find((period) => period.kind === 'period' && (period.state === 'paid' || period.state === 'disputed') && period.startsAt <= at && at < period.endsAt);
  if (paying === undefined) return null;
  const owed = differenceOf({ oldAmount: membership.priceAmount, newAmount: plan.amount, quantity: membership.quantity, left: paying.endsAt - at, span: paying.endsAt - paying.startsAt });
  if (isZero(owed)) return null;
  // One difference at a time: a second upgrade replaces the first.
  await voidDifferences(deps, entry, membership, at);
  return await writeDue(deps, entry, membership, { kind: 'difference', amount: owed, startsAt: at, endsAt: paying.endsAt }, at, plan.key);
}

/**
 * A recorded payment of a membership's period: the period paid, and the
 * member moved by what they have now paid for. Not a membership's: nothing.
 */
export async function linkPeriodPaid(deps: LinkDeps, attemptId: string): Promise<'moved' | 'not-ours' | 'not-due'> {
  const at = (deps.now ?? Date.now)();
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null || attempt.payable.kind !== 'profile') return 'not-ours';
  const found = await periodOfPayable(deps, attempt);
  if (found === null) return 'not-ours';
  if (attempt.subscription === true) return serviceChargeWritten(deps, found, attempt);
  // A checkout opened while they were let in, paid after they were not: ended with its page closed, and what comes next finds the payment and gives it back (`turned-away.ts`, `give-back.ts`).
  if (found.period.state === 'due' && (await turnsAway(deps, found.entry, found.membership, at, true))) {
    await tellTurnedAway(deps, found.membership, true);
    await endTurnedAway(deps, found.entry, found.membership, at);
    return 'moved';
  }
  return periodPaid(deps, found.entry, found.membership, found.period, attempt.id, at);
}

/**
 * A service's charge of a period, written into the app's payments table: the
 * engine paid the period when it settled (`settle.ts`), and the app's row
 * reads paid now that its payment is there. Its balance column may be a plain
 * one that no payment lowers, so the payment alone would leave it due. A
 * payment kept in meta only (a test payment of a row that is not sample data)
 * moves no row.
 */
async function serviceChargeWritten(deps: LinkDeps, found: { period: MembershipPeriod; membership: Membership; entry: MembershipEntry }, attempt: PaymentAttempt): Promise<'moved' | 'not-due'> {
  const { period, membership, entry } = found;
  if (period.state !== 'paid' || period.periodKey === null || attempt.recordedKey === null || !attempt.recordedKey.startsWith('row:')) return 'not-due';
  return (await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'paid', 'due')) ? 'moved' : 'not-due';
}

/**
 * A due period, paid: online (its attempt) or at the desk (no attempt, D28).
 * Paid-through moves on, the member is active again, and a booked plan whose
 * price the period carries comes into force.
 */
export async function periodPaid(deps: LinkDeps, entry: MembershipEntry, membership: Membership, period: MembershipPeriod, attemptId: string | null, at: number): Promise<'moved' | 'not-due'> {
  const repo = membershipsRepo(deps.meta);
  if (period.state !== 'due' || membership.status === 'ended') return 'not-due';
  if (!(await repo.movePeriod(period.id, ['due'], { state: 'paid', attemptId }, at))) return 'not-due';
  if (period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'paid');
  const paidThrough = paidThroughOf(await repo.periodsOf(membership.id));
  // A paid period of the booked plan, or a paid difference, puts it in force at its price now.
  let change: Partial<Pick<Membership, 'planKey' | 'priceAmount' | 'nextPlanKey' | 'needsLook' | 'needsLookReason'>> = {};
  if (membership.nextPlanKey !== null && (period.kind === 'difference' || period.kind === 'period')) {
    const booked = await readPlan(deps, entry, membership, membership.nextPlanKey);
    if (booked !== null && booked.currency !== membership.currency) {
      // The app's currency was changed while they paid: what they paid for is theirs, at the price it was billed at; of a difference only the rest of a period is known, so the old price stands and a person looks.
      const billed = period.kind === 'period' && !sameAmount(period.amount, quantityTimes(membership.priceAmount, membership.quantity)) ? unitOf(period.amount, membership.quantity) : null;
      const ofPlan = billed === null || entry.periods.plan === undefined || period.periodKey === null ? null : (await deps.sources.readRow(membership.connectionId, entry.periods.table, period.periodKey))?.[entry.periods.plan];
      // Another plan was booked since, or the app does not say which one was billed: a person puts it right.
      if (billed !== null && String(ofPlan ?? '') !== booked.key) change = currencyLook(membership);
      else if (billed !== null) change = { planKey: booked.key, priceAmount: billed, nextPlanKey: null };
      else if (period.kind === 'difference') change = { planKey: booked.key, nextPlanKey: null, ...currencyLook(membership) };
    }
    // A renewal billed before the change was booked is still the old plan's.
    const ofBooked = booked !== null && booked.currency === membership.currency && (period.kind === 'difference' || sameAmount(period.amount, quantityTimes(booked.amount, membership.quantity)));
    if (booked !== null && ofBooked) change = { planKey: booked.key, priceAmount: booked.amount, nextPlanKey: null };
  }
  let current: Membership | null = membership;
  for (let tries = 0; tries < 5 && current !== null; tries++) {
    // A joining fee pays for no time: with no period paid yet, the member stands where they stood.
    const status = current.status === 'cancelling' ? 'cancelling' : paidThrough === null ? current.status : 'active';
    const moved = await repo.move(current.id, current.version, { status, paidThrough, ...(paidThrough === null ? {} : { rule: null, graceEndsAt: null }), ...change }, at);
    if (moved !== null) {
      await mirrorMember(deps, entry, moved);
      return 'moved';
    }
    current = await repo.get(current.id);
  }
  return 'moved';
}

/** The membership period an attempt paid, through the member table whose periods table it is. */
async function periodOfPayable(deps: LinkDeps, attempt: PaymentAttempt): Promise<{ period: MembershipPeriod; membership: Membership; entry: MembershipEntry } | null> {
  const repo = membershipsRepo(deps.meta);
  if (attempt.payable.connectionId === null) return null;
  for (const settings of await repo.settingsOfConnection(attempt.payable.connectionId)) {
    const entry = await entryOf(settings);
    if (entry === null || entry.periods.table !== attempt.payable.tableName) continue;
    for (const period of await repo.periodsByKey(attempt.payable.rowKey)) {
      const membership = await repo.get(period.membershipId);
      if (membership === null || membership.connectionId !== settings.connectionId || membership.appKey !== settings.appKey || membership.membersTable !== settings.membersTable) continue;
      return { period, membership, entry };
    }
  }
  return null;
}

/**
 * Whether an attempt paid a row the job below moves to paid (a period, a
 * pause), after the payment is recorded: such a row's balance may be a plain
 * column no payment lowers.
 */
export async function movedByPeriodPaid(meta: MetaDb, attempt: Pick<PaymentAttempt, 'payable'>): Promise<boolean> {
  const { kind, connectionId, tableName } = attempt.payable;
  if (kind !== 'profile' || connectionId === null) return false;
  for (const settings of await membershipsRepo(meta).settingsOfConnection(connectionId)) {
    const entry = await entryOf(settings);
    if (entry !== null && (entry.periods.table === tableName || entry.pauses?.table === tableName)) return true;
  }
  return false;
}

const payloadSchema = z.object({ attemptId: z.string().min(1).max(64) }).strict();

/** `after`: what a payment is offered to next, with what came of it here: a pause's fee, a charge of a membership withdrawn from. */
export function registerPeriodPaidJob(registry: JobRegistry, deps: LinkDeps, after: (attemptId: string, outcome: string) => Promise<string>): void {
  registry.registerJobHandler(
    MEMBERSHIPS_PERIOD_PAID_JOB,
    payloadSchema,
    async (payload) => {
      const outcome = await linkPeriodPaid(deps, payload.attemptId);
      return { outcome: await after(payload.attemptId, outcome) };
    },
    { internal: true },
  );
}
