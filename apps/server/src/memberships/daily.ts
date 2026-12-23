// SPDX-License-Identifier: MIT
/**
 * THE MEMBERSHIPS DAILY JOB: the moves time makes. Once an hour the schedule
 * queues one job per connection with memberships, as the leave morning does;
 * each run moves the memberships whose moment has passed:
 *
 *   - a trial with no card ends at its end (a join still open at the service
 *     keeps it, until that sign-up ends);
 *   - `cancelling` ends once it is paid through;
 *   - one whose member's notice has run out (`notice-end.ts`) ends then, and
 *     what is paid for after it is given back (`give-back.ts`);
 *   - a pay-link member who asked on the cancel page to end on a later day
 *     (`ends_on`) is cancelled once the period that reaches it is paid; so is
 *     one bound to a later end at a service that ends only at once;
 *   - a pay-link member's next period is written due ahead of the end
 *     (`link.ts`), and a member still unpaid at `paid_through` turns `past_due` under
 *     the rule in force, and ends once its grace (or, under lock, the 30 days a
 *     late payment may still come in) has passed;
 *   - a pay-link sign-up nobody paid ends after two days;
 *   - a pay-link membership bought to start later gets its joining fee and its
 *     first period due on that day (`link.ts`); one at a service is read from it
 *     then, until it says its first charge was taken;
 *   - a plan of a fixed number of periods, all paid, whose service was never
 *     told to stop, is told;
 *   - under the UK rules, a cancelled membership's end-of-contract notice,
 *     the reminders before a trial's first charge and before a renewal, and
 *     the renewal cooling-off notice go out (`uk.ts`);
 *   - a membership cancelled on the cancel page is told three days before it
 *     ends that signing in keeps it, and an accepted serious-reason cancel
 *     ends on the day asked (`requests.ts`);
 *   - where US notices are on, a moved price's second notice goes 7 to 30
 *     days before it is charged (`price-consent.ts`);
 *   - a member's own pause begins, and ends by itself on its day (`pauses.ts`);
 *   - every membership held at a payment service whose moment passed (a trial
 *     or a cancelling end, a grace end, a booked pause's start, a sign-up gone
 *     stale) is settled now:
 *     a fresh read of the service in this run, never a move down without one.
 *     With the service unreachable, or network features off, nothing moves.
 *
 * Before all of these, once: a sample's members that waited for a currency are
 * recorded (`sample.ts`), cancels a payment service was never told of are
 * made good (`lost-cancels.ts`), and people who deleted their own details and
 * are still charged are marked for a person to look at (`deleted-payers.ts`).
 *
 * Ending a pay-link membership voids its periods still due, which ends their
 * pay pages (the payments row-left watch); money that lands after that goes
 * to a person. Every move is compare-and-set on the version, so a run again,
 * or one racing a webhook, writes nothing twice. One membership that fails is
 * counted and stops nobody.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type EnqueueJobInput, type Membership, type MembershipSettings } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { DISPUTE_DECIDED_MS, isMarked } from '../payments/owed.js';
import { cancelAtEnd, canTakeBack, endByNotice } from './actions.js';
import { markDeletedPayers } from './deleted-payers.js';
import { deskMoneyTold, giveNoticeBack, neverSeenTo, type GiveBackDeps } from './give-back.js';
import { billStart, renewLink, RENEW_DAYS_DEFAULT, startLink } from './link.js';
import { healLostCancels } from './lost-cancels.js';
import { tellNoticeSum } from './notice-told.js';
import { beforeStart, termStart } from './terms.js';
import { cancelNow, swapDueMs, swapPrice } from './staff.js';
import { mirrorMember, mirrorPeriodState } from './mirror.js';
import { entryOf, lastPeriodPaid, ServiceAway, settleMembership, type SettleDeps } from './settle.js';
import { DAY_MS, isEnding, noticeIsOver, PROVIDER_RULE_CAP_MS, ruleOnPastDue } from './states.js';
import { turnsAway } from './turned-away.js';
import { ukCovers, ukNoticesOf, type UkNoticeDeps } from './uk.js';
import { sendUsPriceNotice } from './price-consent.js';
import { tellRequests } from './request-rows.js';
import { carryOutRequests, sendFormEnding } from './requests.js';
import { stepPauses } from './pauses.js';
import type { RefundFn } from './staff.js';

export const MEMBERSHIPS_DAILY_JOB = 'memberships.daily';
export const MEMBERSHIPS_DAILY_SCHEDULE = 'memberships-daily';
export const MEMBERSHIPS_DAILY_CRON = '0 * * * *';
/** A sign-up nobody finished (a pay link unpaid, a service's page with no end of its own). */
export const STALE_PENDING_MS = 2 * DAY_MS;
const HOUR_MS = 3_600_000;
/** Memberships read per page. */
const PAGE = 200;

export type MembershipsDailyDeps = SettleDeps &
  Pick<UkNoticeDeps, 'contact' | 'logger'> & {
    /** A refund an owner pre-filled when accepting a serious reason for a later day, given when that day comes. */
    refund?: RefundFn | undefined;
    /** The days paid for after a notice, given back when it has run out (`give-back.ts`). */
    giveBack?: RefundFn | undefined;
    /** What the payment service says it gave back of a payment (`give-back.ts`). */
    heard?: GiveBackDeps['heard'];
    /** An app's name as staff know it, where they are told of money owed back. */
    appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined;
    /** Records the sample members that had no currency to be recorded in (`sample.ts`). */
    waitingSample?: ((connectionId: string) => Promise<unknown>) | undefined;
  };

export interface MembershipsDailyTally {
  ended: number;
  /** Pay-link memberships that started on their day, billed. */
  started: number;
  /** Lost cancels made good (`lost-cancels.ts`). */
  healed: number;
  /** Still charged after the person who pays deleted their own details, marked (`deleted-payers.ts`). */
  marked: number;
  /** Pay-link renewals written due. */
  renewed: number;
  /** Members' own pauses moved on: begun, over, dropped, or tried again. */
  resumed: number;
  /** Booked pauses begun. */
  paused: number;
  /** Prices moved by staff, swapped at the service. */
  priced: number;
  pastDue: number;
  settled: number;
  /** Held at a service that could not be asked: left as they were. */
  away: number;
  /** Notices the law asks for, sent (`uk.ts`, `requests.ts`, `price-consent.ts`). */
  notices: number;
  /** Accepted serious-reason cancels carried out on the day asked. */
  decided: number;
  failed: number;
}

type Due = 'notice' | 'start' | 'end' | 'past-due' | 'settle' | 'renew' | 'pause' | 'price' | 'ends-on' | null;

/** What time asks of one membership now. `swapLead`: how long before its day a moved price is due at the member's service, null with none to hand over (`swapDueMs`). */
export function dueOf(membership: Membership, now: number, renewDaysBefore: number | null = null, swapLead: number | null = null): Due {
  const { status, way } = membership;
  const stale = membership.signupExpiresAt === null ? membership.createdAt + STALE_PENDING_MS <= now : membership.signupExpiresAt <= now;
  const paidOut = membership.paidThrough !== null && membership.paidThrough <= now;
  // A member's notice has run out, before what is paid for does.
  if (noticeIsOver(membership, now)) return 'notice';
  if (way === 'provider') {
    if (status === 'pending') return stale ? (membership.signupRef === null ? 'end' : 'settle') : null;
    if (status === 'trialing') return membership.trialEndsAt !== null && membership.trialEndsAt <= now && (membership.subscriptionRef !== null || stale) ? 'settle' : null;
    // Its first charge is taken on the day it starts: read from the service from then on, until it says so.
    if (status === 'scheduled') return beforeStart(membership, now) ? null : 'settle';
    if (status === 'cancelling') return !beforeStart(membership, now) && (paidOut || membership.paidThrough === null) ? 'settle' : null;
    // Cancelled during a pause nobody ends, and the end it was bound to has come.
    if (status === 'paused' && membership.endsOn !== null && membership.endsOn <= now) return 'ends-on';
    if (status === 'past_due') return membership.graceEndsAt !== null && membership.graceEndsAt <= now ? 'settle' : null;
    // A later end this service cannot be told ahead: told once the period that reaches it is paid.
    if (status === 'active' && membership.endsOn !== null && membership.paidThrough !== null && membership.paidThrough >= membership.endsOn) return 'ends-on';
    // A pause booked from paid-through begins there, read from the service then.
    if (status === 'active' && membership.pauseFrom !== null && membership.pauseFrom <= now) return 'settle';
    // A price moved by staff: swapped at the service some days before the renewal it starts at.
    if (status === 'active' && membership.priceMoveFrom !== null && swapLead !== null && membership.priceMoveFrom - swapLead <= now) return 'price';
    return null;
  }
  if (way === 'trial') {
    if (status === 'trialing') return membership.trialEndsAt === null || membership.trialEndsAt <= now ? 'end' : null;
    if (status === 'cancelling') return (membership.trialEndsAt ?? membership.paidThrough ?? 0) <= now ? 'end' : null;
    return null;
  }
  // A pay link: nobody charges it, so time alone moves it.
  if (status === 'pending') return membership.createdAt + STALE_PENDING_MS <= now ? 'end' : null;
  if (status === 'scheduled') return beforeStart(membership, now) ? null : 'start';
  if (status === 'active') {
    // A pause booked from paid-through begins there.
    if (membership.pauseFrom !== null && membership.pauseFrom <= now) return 'pause';
    // A later end asked for on the cancel page, reached by what is paid: cancelled at that end, nothing more written.
    if (membership.endsOn !== null && membership.paidThrough !== null && membership.paidThrough >= membership.endsOn) return 'ends-on';
    if (paidOut) return 'past-due';
    // Its next period, written due ahead of the end (once: the renewal finds it written).
    return !membership.cancelAtPeriodEnd && membership.paidThrough !== null && membership.paidThrough - (renewDaysBefore ?? RENEW_DAYS_DEFAULT) * DAY_MS <= now ? 'renew' : null;
  }
  if (status === 'cancelling') return !beforeStart(membership, now) && (paidOut || membership.paidThrough === null) ? 'end' : null;
  if (status === 'past_due') {
    // Under lock nothing is current, but a late payment may still bring the member back for the 30 days a rule may run.
    const until = membership.graceEndsAt ?? (membership.paidThrough ?? termStart(membership)) + PROVIDER_RULE_CAP_MS;
    return until <= now ? 'end' : null;
  }
  return null;
}

/** Ends a membership the engine holds, with its periods still due voided (and so their pay pages). */
async function endHeld(deps: MembershipsDailyDeps, entry: MembershipEntry, membership: Membership, now: number): Promise<boolean> {
  const repo = membershipsRepo(deps.meta);
  const ended = await repo.move(membership.id, membership.version, { status: 'ended' }, now);
  if (ended === null) return false;
  for (const period of await repo.periodsOf(membership.id)) {
    if (period.state !== 'due') continue;
    if (!(await repo.movePeriod(period.id, ['due'], { state: 'void' }, now))) continue;
    if (period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'void');
  }
  if (ended.memberKey !== null) await mirrorMember(deps, entry, ended);
  return true;
}

/** One connection's run. */
export async function runMembershipsDaily(deps: MembershipsDailyDeps, connectionId: string): Promise<MembershipsDailyTally> {
  const tally = noTally();
  const repo = membershipsRepo(deps.meta);
  const now = () => (deps.now ?? Date.now)();
  const tables = await repo.settingsOfConnection(connectionId);
  if (tables.length === 0) return tally;
  const entries = new Map<string, { settings: MembershipSettings; entry: MembershipEntry | null }>();
  for (const settings of tables) entries.set(`${settings.appKey}\u0000${settings.membersTable}`, { settings, entry: await entryOf(settings) });
  // A sample's members that had no currency to be recorded in: now, where there is one.
  await deps.waitingSample?.(connectionId).catch(() => undefined);
  // Cancels a payment service was never told of, looked for once.
  try {
    tally.healed += (await healLostCancels(deps, connectionId))?.healed ?? 0;
  } catch {
    tally.failed += 1;
  }
  // People who deleted their own details while they paid, and are still charged, looked for once.
  try {
    tally.marked += (await markDeletedPayers(deps, connectionId))?.marked ?? 0;
  } catch {
    tally.failed += 1;
  }
  let after: string | null = null;
  for (;;) {
    const page = await repo.livePage(after, PAGE, connectionId);
    if (page.length === 0) break;
    after = page[page.length - 1]!.id;
    for (const membership of page) {
      const at = now();
      const kept = entries.get(`${membership.appKey}\u0000${membership.membersTable}`);
      if (kept === undefined || kept.entry === null) continue;
      if (membership.pauseFrom !== null) await deps.changes?.tell(membership).catch(() => false);
      try {
        await stepOne(deps, kept.settings, kept.entry, membership, at, tally);
      } catch {
        tally.failed += 1;
      }
      // The notices the law asks for, read after time moved it.
      try {
        const now = (await repo.get(membership.id)) ?? membership;
        if (ukCovers(now)) tally.notices += await ukNoticesOf(deps, kept.entry, kept.settings, now, at);
        if ((await sendFormEnding(deps, kept.entry, now, at)) === 'sent') tally.notices += 1;
        if ((await sendUsPriceNotice(deps, kept.entry, kept.settings, now, at)) === 'sent') tally.notices += 1;
      } catch {
        tally.failed += 1;
      }
    }
    if (page.length < PAGE) break;
  }
  await stepPauses(deps, connectionId, tally);
  tally.failed += (await tellRequests(deps, connectionId)).failed;
  // Ended by its notice, and the server stopped before the money was seen to: now, however long ago and however many.
  for (let open = await repo.noticeRefundsOpen(connectionId); open.length > 0; ) {
    for (const one of open) {
      await giveNoticeBack({ ...deps, refund: deps.giveBack ?? (async () => false) }, one).catch(() => {
        tally.failed += 1;
      });
    }
    const last = open[open.length - 1]!;
    open = await repo.noticeRefundsOpen(connectionId, { endedAt: last.endedAt ?? 0, id: last.id });
  }
  // A bank debit on its way when its member withdrew, with no word from the service since: asked again for two months.
  for (const one of await repo.withdrawnSince(connectionId, now() - 60 * DAY_MS)) {
    if (one.way === 'provider') await settleMembership(deps, one.id).catch(() => undefined);
  }
  // An end by staff that was cut short with its refund written down: ended at its service, it is ended here too, and the refund given. Else the service was never told, and it is theirs to press again.
  for (const { membership, period } of await repo.endRefundsLeft(connectionId, now() - HOUR_MS)) {
    if (membership.way === 'provider' && (await settleMembership(deps, membership.id).then(() => false, () => true))) continue;
    const left = await repo.get(membership.id);
    const entry = entries.get(`${membership.appKey}\u0000${membership.membersTable}`)?.entry ?? null;
    if (left !== null && entry !== null && left.status === 'cancelling' && left.way === 'provider' && !canTakeBack(left)) {
      const ended = await cancelNow({ ...deps, refund: deps.refund ?? (async () => false) }, entry, left, period.endRefund, 'itself').catch(() => null);
      if (ended === null || (!ended.ok && ended.code === 'SERVICE_AWAY')) continue;
      if (ended.ok) tally.ended += 1;
    }
    await repo.setEndRefund(period.id, null, now());
  }
  // Ended with money to give back that was neither asked for nor marked, because the server was stopped right after: for two months.
  // Sent only where the payment service says what it gave back already; else a person is told. What was paid at the desk is told too.
  for (let page = await repo.endedCharges(connectionId, now() - 60 * DAY_MS); page.length > 0; ) {
    for (const { period } of page) {
      const membership = await repo.get(period.membershipId);
      if (membership !== null && period.attemptId === null) {
        await deskMoneyTold({ ...deps, refund: async () => false }, membership, period).catch(() => {
          tally.failed += 1;
        });
        continue;
      }
      if (membership === null || period.attemptId === null || !(await neverSeenTo(deps.meta, membership, period))) continue;
      await deps.withdrawnCharge?.(period.attemptId).catch(() => {
        tally.failed += 1;
      });
    }
    const last = page[page.length - 1]!;
    page = await repo.endedCharges(connectionId, now() - 60 * DAY_MS, { endedAt: last.endedAt, id: last.period.id });
  }
  // The money of an end waited for a dispute: looked at once it was decided, whoever was told of that. Asked for once (one
  // key a period); one marked owed for a person is staff's.
  for (const held of await paymentAttemptsRepo(deps.meta).disputesClosed(now() - DISPUTE_DECIDED_MS, 1000)) {
    if (held.payable.connectionId !== connectionId || held.payable.kind !== 'profile' || isMarked(held)) continue;
    await deps.withdrawnCharge?.(held.id).catch(() => undefined);
  }
  // What ended or was paused while nobody was told (a server stopped in between): the last three days' ends, every pause.
  if (deps.changes !== undefined) for (const one of await repo.endedSince(connectionId, now() - 3 * DAY_MS)) await deps.changes.tell(one).catch(() => false);
  try {
    tally.decided += await carryOutRequests(deps, connectionId, now());
  } catch {
    tally.failed += 1;
  }
  return tally;
}

/** What time asks of one membership, done now; counted in the tally. */
export async function stepOne(deps: MembershipsDailyDeps, settings: MembershipSettings, entry: MembershipEntry, membership: Membership, at: number, tally: MembershipsDailyTally): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  // A refund made since a member was told what their notice gives back: they are told the new sum, before the day too.
  await tellNoticeSum(deps, entry, membership, at);
  let due = dueOf(membership, at, settings.renewDaysBefore, membership.priceMoveFrom === null ? null : await swapDueMs(deps, entry, membership));
  // The day before a first charge nobody here makes: asked whether its member is still let in, and settled at once where not (`turned-away.ts`).
  if (due === null && membership.way === 'provider' && membership.subscriptionRef !== null && (membership.status === 'scheduled' || membership.status === 'trialing') && (await turnsAway(deps, entry, membership, at))) due = 'settle';
  // A start cut short between its move and its bill: billed now.
  if (due === null && membership.way === 'link' && membership.status === 'past_due' && membership.startsAt !== null && membership.paidThrough === null) await billStart(deps, entry, membership, at);
  // A day left by a cancel that never reached the service: the membership goes on, and the day would end a later cancel at once.
  if (due === null && membership.noticeEnd !== null && !isEnding(membership) && membership.updatedAt <= at - HOUR_MS) await repo.move(membership.id, membership.version, { noticeEnd: null }, at);
  if (due === 'notice') {
    const ended = await endByNotice({ ...deps, refund: deps.giveBack ?? (async () => false) }, entry, membership, membership.noticeEnd!);
    if (ended.ok) tally.ended += 1;
    else tally.away += 1;
  } else if (due === 'settle') {
    const outcome = await settleMembership(deps, membership.id).catch((error: unknown) => {
      if (error instanceof ServiceAway) return null;
      throw error;
    });
    if (outcome === null) tally.away += 1;
    else tally.settled += 1;
  } else if (due === 'start') {
    if (await startLink(deps, entry, membership, at)) tally.started += 1;
  } else if (due === null && membership.way === 'provider' && membership.status === 'active' && !membership.cancelAtPeriodEnd && membership.endsOn === null && (await lastPeriodPaid(deps, entry, membership).then((last) => last === 'yes' || (last === 'unsure' && !membership.needsLook)))) {
    // Its fixed number of periods is paid and its service was not told: told now, not once it has charged another. One nobody can count is marked for a person.
    const outcome = await settleMembership(deps, membership.id).catch((error: unknown) => {
      if (error instanceof ServiceAway) return null;
      throw error;
    });
    if (outcome === null) tally.away += 1;
    else tally.settled += 1;
  } else if (due === 'pause') {
    const paused = await repo.move(membership.id, membership.version, { status: 'paused', renewsOn: null }, at);
    if (paused !== null) {
      tally.paused += 1;
      await mirrorMember(deps, entry, paused);
    }
  } else if (due === 'price') {
    if ((await swapPrice(deps, entry, membership, at)) === 'swapped') tally.priced += 1;
  } else if (due === 'renew') {
    if ((await renewLink(deps, entry, membership, settings.renewDaysBefore, at)) === 'written') tally.renewed += 1;
  } else if (due === 'ends-on' && membership.way === 'provider') {
    const told = await cancelAtEnd(deps, entry, membership, null, membership.noticeEnd);
    if (told.ok) tally.settled += 1;
    else tally.away += 1;
  } else if (due === 'ends-on') {
    const moved = await repo.move(membership.id, membership.version, { cancelAtPeriodEnd: true, status: 'cancelling', renewsOn: null }, at);
    if (moved !== null && moved.memberKey !== null) await mirrorMember(deps, entry, moved);
  } else if (due === 'end') {
    if (await endHeld(deps, entry, membership, at)) tally.ended += 1;
  } else if (due === 'past-due') {
    const rule = ruleOnPastDue(settings, membership, at);
    const moved = await repo.move(membership.id, membership.version, { status: 'past_due', rule: rule.rule, graceEndsAt: rule.graceEndsAt }, at);
    if (moved !== null) {
      tally.pastDue += 1;
      if (moved.memberKey !== null) await mirrorMember(deps, entry, moved);
    }
  }
}

/** An empty tally. */
export const noTally = (): MembershipsDailyTally => ({ ended: 0, started: 0, healed: 0, marked: 0, renewed: 0, resumed: 0, paused: 0, priced: 0, pastDue: 0, settled: 0, away: 0, notices: 0, decided: 0, failed: 0 });

const payloadSchema = z.object({ connectionId: z.string().min(1).max(64) }).strict();

/** One job per connection with memberships, once an hour. */
export async function enqueueMembershipsDaily(deps: Pick<MembershipsDailyDeps, 'meta'>, enqueue: (input: EnqueueJobInput) => Promise<unknown>, at: number): Promise<number> {
  const hour = new Date(at).toISOString().slice(0, 13);
  let made = 0;
  for (const connectionId of await membershipsRepo(deps.meta).connectionsWithSettings()) {
    await enqueue({ kind: MEMBERSHIPS_DAILY_JOB, payload: { connectionId }, dedupeKey: `memberships-daily:${connectionId}:${hour}`, maxAttempts: 3 });
    made += 1;
  }
  return made;
}

export function registerMembershipsDailyJob(registry: JobRegistry, deps: MembershipsDailyDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_DAILY_JOB, payloadSchema, async (payload) => ({ ...(await runMembershipsDaily(deps, payload.connectionId)) }), { internal: true });
}
