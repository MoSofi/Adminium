// SPDX-License-Identifier: MIT
/**
 * CANCELS THAT WERE LOST, MADE GOOD.
 *
 * Before 0.4.7 a member paid through a service that ends a subscription only
 * at once (PayPal) could cancel, be told it was cancelled, and go on being
 * charged: the cancel was written here, and the next read of the service took
 * it off again. This looks once, on each connection, for the memberships that
 * happened to, and cancels them again: ended at the service now, what was paid
 * for kept to its end, or charged to the end of a minimum term and no further.
 *
 * ── ONLY WHERE IT IS CERTAIN ───────────────────────────────────────────────
 * All of it has to hold:
 *   - the membership still runs and nothing here says it is ending;
 *   - a cancel of it succeeded: made on the cancel page or by letter (the
 *     mark it leaves), signed in or by staff (the audit log), as one of "End
 *     every membership", or by erasing its member;
 *   - nobody did anything to it since: no cancel taken back, no trial joined,
 *     no other plan, no price accepted, nothing by staff. Any of those may
 *     mean the member stayed, and then it is left as it is;
 *   - its service, asked now, says it runs with no end set, and is one that
 *     ends only at once. At any other the cancel was kept there, and one no
 *     longer standing was taken back there.
 *
 * ── MONEY TAKEN SINCE ──────────────────────────────────────────────────────
 * A charge for time after the end the member had asked for is not given back
 * by itself: how much is owed, and how, is the business's to decide. The
 * membership is marked to look at, and the payment managers are told how many
 * there are.
 *
 * Looked for until every one could be asked of its service, then never again.
 */
import { isProviderError } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { auditRepo, membershipsRepo, paymentSettingsRepo, type Membership, type MembershipSettings } from '@adminium/meta';
import { z } from 'zod';

import { tellPaymentManagers } from '../payments/notices.js';
import { cancelAtEnd, cancelTakesAt } from './actions.js';
import { endEveryState } from './end-every.js';
import { readPlan } from './link.js';
import { entryOf } from './plans.js';
import { earliestFromReceipt } from './requests.js';
import type { SettleDeps } from './settle.js';
import type { UkNoticeDeps } from './uk.js';

const PAGE = 200;
/** While a service is away: asked again this often, not every run. */
const TRY_AGAIN_MS = 6 * 60 * 60_000;

const docSchema = z.object({ triedAt: z.number().int(), doneAt: z.number().int().nullable(), healed: z.number().int(), charged: z.number().int(), unsure: z.number().int() }).strict();
const docName = (connectionId: string): string => `membership-lost-cancels:${connectionId}`;

/** What the audit log calls a cancel that succeeded: the member's own, staff's, and a letter staff recorded. */
const CANCEL_ACTS = ['membership.cancel', 'payments.membership.cancel', 'payments.membership.record-cancel'] as const;
/** …and every other thing done to one membership that may mean its member stayed. */
const OTHER_ACTS = [
  'membership.undo-cancel',
  'membership.join',
  'membership.change',
  'membership.withdraw',
  'membership.accept-price',
  ...['undo-cancel', 'change', 'upgrade', 'pause', 'resume', 'move-price', 'end-trial', 'cancel-now', 'desk-payment'].map((act) => `payments.membership.${act}`),
];

export interface LostCancels {
  healed: number;
  /** Of those, charged for time after the end asked for. */
  charged: number;
  /** Cancelled once, and something done to it since: left as it is. */
  unsure: number;
  /** Their service could not be asked now. */
  away: number;
}

interface Suspect {
  membership: Membership;
  settings: MembershipSettings;
  entry: MembershipEntry;
}

/** The memberships of a connection that run at a service with nothing here saying they end. */
async function running(deps: SettleDeps, connectionId: string): Promise<Map<string, Suspect>> {
  const repo = membershipsRepo(deps.meta);
  const out = new Map<string, Suspect>();
  for (const settings of await repo.settingsOfConnection(connectionId)) {
    const entry = await entryOf(settings);
    if (entry === null) continue;
    let before: string | null = null;
    for (;;) {
      const page = await repo.ofTable(settings, { statuses: ['trialing', 'active', 'past_due'], before, limit: PAGE });
      for (const one of page) if (one.way === 'provider' && one.provider !== null && one.subscriptionRef !== null && !one.cancelAtPeriodEnd && one.endsOn === null) out.set(one.id, { membership: one, settings, entry });
      if (page.length < PAGE) break;
      before = page[page.length - 1]!.id;
    }
  }
  return out;
}

/** When each was last cancelled, as far as anything kept says, and when something else was last done to it. */
async function historyOf(deps: SettleDeps, suspects: ReadonlyMap<string, Suspect>): Promise<{ cancelled: Map<string, number>; touched: Map<string, number> }> {
  const cancelled = new Map<string, number>();
  const touched = new Map<string, number>();
  const later = (map: Map<string, number>, id: string, at: number) => void map.set(id, Math.max(map.get(id) ?? 0, at));
  for (const { membership } of suspects.values()) {
    // The cancel page's mark, and a letter's: taking the cancel back takes it off.
    if (membership.cancelledBy !== null && membership.cancelReceivedAt !== null) later(cancelled, membership.id, membership.cancelReceivedAt);
    // Erasing its member cancels it.
    if (membership.forgottenAt !== null) later(cancelled, membership.id, membership.forgottenAt);
  }
  for (const settings of new Map([...suspects.values()].map((one) => [one.settings.id, one.settings])).values()) {
    const every = await endEveryState(deps, settings);
    for (const id of every?.ended ?? []) {
      if (!suspects.has(id)) continue;
      later(cancelled, id, every!.at);
      if (every!.undone || every!.undoneAt !== null) later(touched, id, every!.undoneAt ?? every!.at);
    }
  }
  const cancels: readonly string[] = CANCEL_ACTS;
  for await (const act of auditRepo(deps.meta).actsNamed([...CANCEL_ACTS, ...OTHER_ACTS], ['data', 'payments'])) {
    const after = (act.changes as { after?: { membership?: unknown } } | null)?.after;
    const id = typeof after?.membership === 'string' ? after.membership : null;
    if (id === null || !suspects.has(id)) continue;
    later(cancels.includes(act.action) ? cancelled : touched, id, act.createdAt);
  }
  return { cancelled, touched };
}

/** Whether a membership's service ends subscriptions only at once, and still runs this one with no end set. Null: it cannot be asked now. */
async function runsOnUnaware(deps: SettleDeps, membership: Membership): Promise<boolean | null> {
  const lookup = await deps.subscriptionFor(membership.provider!, membership.mode);
  if (!lookup.ok) return null;
  const state = await lookup.provider.status(membership.subscriptionRef!);
  if (isProviderError(state)) return state.code === 'NOT_FOUND' ? false : null;
  if (!['delayed', 'active', 'past_due'].includes(state.status) || state.cancelAtPeriodEnd || state.cancelAt !== null) return false;
  // Asked to take back a cancel there is none of: nothing changes at a service that can, and one that ends only at once says it never can.
  const undo = await lookup.provider.undoCancel(membership.subscriptionRef!);
  if (!isProviderError(undo)) return false;
  return undo.code === 'NOT_SUPPORTED' ? true : null;
}

/** Looks for lost cancels on a connection and makes the certain ones good. Null when it was all done before, or tried lately. */
export async function healLostCancels(deps: SettleDeps & Pick<UkNoticeDeps, 'contact'>, connectionId: string): Promise<LostCancels | null> {
  const now = () => (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const before = await docs.get(docName(connectionId), docSchema);
  if (before !== null && (before.doneAt !== null || now() - before.triedAt < TRY_AGAIN_MS)) return null;
  const tally: LostCancels = { healed: 0, charged: 0, unsure: 0, away: 0 };
  const chargedByApp = new Map<string, number>();
  const suspects = await running(deps, connectionId);
  const { cancelled, touched } = suspects.size === 0 ? { cancelled: new Map<string, number>(), touched: new Map<string, number>() } : await historyOf(deps, suspects);
  for (const [id, cancelledAt] of cancelled) {
    const { membership, entry } = suspects.get(id)!;
    const unaware = await runsOnUnaware(deps, membership);
    if (unaware === null) tally.away += 1;
    if (unaware !== true) continue;
    if ((touched.get(id) ?? 0) > cancelledAt) {
      tally.unsure += 1;
      continue;
    }
    const repo = membershipsRepo(deps.meta);
    const plan = await readPlan(deps, entry, membership, membership.planKey);
    const periods = await repo.periodsOf(id);
    // The end the cancel should have had, as of the day it was made: what was charged for time after it was not owed.
    const inTrial = membership.trialEndsAt !== null && cancelledAt < membership.trialEndsAt;
    const end = inTrial ? membership.trialEndsAt : earliestFromReceipt(membership, plan, periods, cancelledAt);
    const charged = end !== null && periods.some((one) => one.kind === 'period' && (one.state === 'paid' || one.state === 'disputed') && one.startsAt >= end);
    const answer = await cancelAtEnd(deps, entry, membership, cancelTakesAt(membership, plan));
    if (!answer.ok) {
      tally.away += 1;
      continue;
    }
    tally.healed += 1;
    if (!charged) continue;
    tally.charged += 1;
    chargedByApp.set(membership.appKey, (chargedByApp.get(membership.appKey) ?? 0) + 1);
    for (let tries = 0, current = await repo.get(id); tries < 5 && current !== null && current.status !== 'ended' && !current.needsLook; tries += 1) {
      if ((await repo.move(current.id, current.version, { needsLook: true, needsLookReason: 'chargedAfter' }, now())) !== null) break;
      current = await repo.get(id);
    }
  }
  for (const [appKey, count] of chargedByApp) {
    const app = (await deps.contact?.(connectionId, appKey).catch(() => null))?.name ?? appKey;
    await tellPaymentManagers(
      { meta: deps.meta, now },
      {
        kind: 'payments.needs-look',
        about: `memberships-charged-after:${connectionId}:${appKey}:${String(Math.floor(now() / 60_000))}`,
        urgent: true,
        words: () => ({
          title: { key: 'memberships.title', fallback: 'Memberships need a look' },
          body: {
            key: 'memberships.chargedAfter',
            fallback: 'Memberships of {app} that PayPal went on charging after the member had cancelled: {n}. They are cancelled for good now, and nothing was refunded. See Payments → Memberships, and give back what was charged after each cancellation.',
          },
          values: { app, n: String(count) },
        }),
      },
    ).catch(() => 0);
  }
  const at = now();
  await docs.set(docName(connectionId), docSchema, { triedAt: at, doneAt: tally.away === 0 ? at : null, healed: (before?.healed ?? 0) + tally.healed, charged: (before?.charged ?? 0) + tally.charged, unsure: tally.unsure }, at);
  if (tally.healed + tally.unsure > 0) deps.app?.log.warn({ connectionId, ...tally }, 'memberships: cancels a payment service was never told of');
  return tally;
}
