// SPDX-License-Identifier: MIT
/**
 * THE MEMBERSHIPS SWEEP: what a webhook that never came would have said about
 * a subscription. One job per service and mode (`memberships-sweep:<key>:<mode>`).
 * Each run:
 *
 *   1. reads the recurring half's own events list from a stored cursor, a few
 *      pages at most, and keeps each event about a membership (once: the same
 *      row a late webhook finds) and queues its settle;
 *   2. asks again about the memberships the events list may not reach: hourly
 *      those still pending or past due, daily every live one whose renewal
 *      passed with nothing read since (its settle moves the renewal on).
 *
 * The planner (every few minutes, beside the payments sweep's) queues a run
 * for each service and mode due one, and queues the settle again for kept
 * events nobody finished, backing off, until a person must look.
 *
 * ─── HOW OFTEN, AND THE READ BUDGET ────────────────────────────────────────
 *
 * Hourly while a membership of that service and mode is pending or past due
 * (or an event waits); daily while any is live; not at all when none is. Its
 * reads (the events list, and about three for each settle it queues) count
 * in the service's monthly read budget with the payments sweep's own, so a
 * busy month slows the payment look-ups that budget guards.
 */
import { isProviderError, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipsRepo, paymentSettingsRepo, type MembershipStatus, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import { keepMembershipEvent, type MembershipEventDeps } from './events.js';
import { enqueueMembershipSettle } from './settle-job.js';

export const MEMBERSHIPS_SWEEP_JOB = 'memberships.sweep';
/** One run waits at a time for a service and mode. */
export const membershipsSweepKey = (key: string, mode: PaymentMode): string => `memberships-sweep:${key}:${mode}`;
/** While a membership is pending or past due, or an event waits. */
export const MEMBERSHIP_SWEEP_SOON_MS = 60 * 60_000;
/** While any membership is live. */
export const MEMBERSHIP_SWEEP_DAILY_MS = 24 * 60 * 60_000;
/** Pages of missed events read per run. */
export const MEMBERSHIP_SWEEP_PAGES = 3;
/** A kept event nobody finished after this long has its settle queued again. */
export const MEMBERSHIP_REDRIVE_AFTER_MS = 10 * 60_000;
/** Tries before an event waits on a person. */
export const MEMBERSHIP_EVENT_MAX_TRIES = 20;
/** About what one settle reads of the service: the subscription, its periods, sometimes its sign-up. */
export const READS_PER_SETTLE = 3;

const WAITING: readonly MembershipStatus[] = ['pending', 'past_due'];

export const membershipSweepStateSchema = z
  .object({
    cursor: z.string().max(1024).nullable(),
    lastRunAt: z.number().int().nonnegative().nullable(),
    /** The last daily ask about every live membership whose renewal passed. */
    lastDailyAt: z.number().int().nonnegative().nullable(),
    /** `YYYY-MM` of the month `reads` counts. */
    month: z.string().regex(/^\d{4}-\d{2}$/),
    reads: z.number().int().nonnegative(),
  })
  .strict();
export type MembershipSweepState = z.infer<typeof membershipSweepStateSchema>;

export function membershipSweepDocName(key: string, mode: PaymentMode): string {
  return `membership-sweep:${key}:${mode}`;
}

function monthOf(at: number): string {
  return new Date(at).toISOString().slice(0, 7);
}

/** This sweep's reads of a service this month: the payments sweep counts them in the same budget. */
export async function membershipSweepReads(meta: MetaDb, key: string, mode: PaymentMode, at: number): Promise<number> {
  const state = await paymentSettingsRepo(meta).get(membershipSweepDocName(key, mode), membershipSweepStateSchema);
  return state === null || state.month !== monthOf(at) ? 0 : state.reads;
}

export type MembershipSweepDeps = MembershipEventDeps;

export interface MembershipSweepResult {
  events: number;
  asked: number;
  reads: number;
}

/** One run for one service and mode. */
export async function runMembershipSweep(deps: MembershipSweepDeps, key: string, mode: PaymentMode): Promise<MembershipSweepResult> {
  const at = (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const repo = membershipsRepo(deps.meta);
  const empty: MembershipSweepState = { cursor: null, lastRunAt: null, lastDailyAt: null, month: monthOf(at), reads: 0 };
  let state = (await docs.get(membershipSweepDocName(key, mode), membershipSweepStateSchema)) ?? empty;
  if (state.month !== monthOf(at)) state = { ...state, month: monthOf(at), reads: 0 };
  const result: MembershipSweepResult = { events: 0, asked: 0, reads: 0 };
  const lookup: SubscriptionLookup = await deps.subscriptionFor(key, mode);

  // 1. Missed events, from the cursor.
  if (lookup.ok) {
    let cursor = state.cursor;
    for (let page = 0; page < MEMBERSHIP_SWEEP_PAGES; page++) {
      const answer = await lookup.provider.listMissedEvents(cursor);
      result.reads += 1;
      if (isProviderError(answer)) break;
      for (const event of answer.events) {
        if (event.livemode !== (mode === 'live')) continue;
        if ((await keepMembershipEvent(deps, key, mode, event)) === 'kept') result.events += 1;
      }
      cursor = answer.cursor;
      if (!answer.more || cursor === null) break;
    }
    state = { ...state, cursor };
  }

  // 2. Asked again: hourly the waiting ones, daily every one whose renewal passed.
  const daily = at - (state.lastDailyAt ?? 0) >= MEMBERSHIP_SWEEP_DAILY_MS;
  const ask = await repo.toAskAgain(key, mode, { statuses: WAITING, renewedBefore: daily ? at : null });
  for (const membership of ask) {
    await enqueueMembershipSettle(deps, membership.id);
    result.asked += 1;
    result.reads += READS_PER_SETTLE;
  }

  await docs.set(membershipSweepDocName(key, mode), membershipSweepStateSchema, { ...state, lastRunAt: at, lastDailyAt: daily ? at : state.lastDailyAt, reads: state.reads + result.reads }, at);
  return result;
}

/** Whether a service and mode is due a run now, by what waits on it. */
export async function membershipSweepDue(meta: MetaDb, key: string, mode: PaymentMode, at: number): Promise<boolean> {
  const repo = membershipsRepo(meta);
  const state = await paymentSettingsRepo(meta).get(membershipSweepDocName(key, mode), membershipSweepStateSchema);
  const since = at - (state?.lastRunAt ?? 0);
  if ((await repo.countLiveOf(key, mode, WAITING)) > 0) return since >= MEMBERSHIP_SWEEP_SOON_MS;
  if ((await repo.countLiveOf(key, mode)) > 0) return since >= MEMBERSHIP_SWEEP_DAILY_MS;
  return false;
}

/** How long a kept event waits before its settle is queued again, by how often it was tried. */
function backoffMs(tries: number): number {
  return Math.min(MEMBERSHIP_REDRIVE_AFTER_MS * 2 ** Math.min(tries, 10), 6 * 60 * 60_000);
}

/**
 * Queues a run for every service and mode due one, and the settle again for
 * every kept event nobody finished; one tried too often waits on a person.
 */
export async function planMembershipSweeps(deps: Pick<MembershipSweepDeps, 'meta' | 'enqueue' | 'now'>): Promise<number> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  let queued = 0;
  for (const { provider, mode } of await repo.servicesInUse()) {
    if (!(await membershipSweepDue(deps.meta, provider, mode, at))) continue;
    try {
      await deps.enqueue({ kind: MEMBERSHIPS_SWEEP_JOB, payload: { key: provider, mode }, dedupeKey: membershipsSweepKey(provider, mode), maxAttempts: 3 });
      queued += 1;
    } catch {
      // Queued already, or the queue is away: the next plan tries again.
    }
  }
  for (const event of await repo.eventsDue(at - MEMBERSHIP_REDRIVE_AFTER_MS, 200)) {
    const tries = event.tries + 1;
    await repo.eventFailed(event.id, 'Not settled yet: its settle was queued again.', tries >= MEMBERSHIP_EVENT_MAX_TRIES ? null : at + backoffMs(tries));
    if (event.membershipId === null) continue;
    await enqueueMembershipSettle(deps, event.membershipId).catch(() => undefined);
  }
  return queued;
}

const sweepPayload = z.object({ key: z.string().min(1), mode: z.enum(['test', 'live']) });

export function registerMembershipsSweepHandler(registry: JobRegistry, deps: MembershipSweepDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_SWEEP_JOB, sweepPayload, async (payload) => ({ ...(await runMembershipSweep(deps, payload.key, payload.mode)) }), { internal: true });
}
