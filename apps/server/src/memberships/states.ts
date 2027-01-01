// SPDX-License-Identifier: MIT
/**
 * THE STATE MACHINE AND THE ACCESS RULE. Pure: no database, no clock but the
 * one handed in.
 *
 * WHAT THE PROVIDER SAYS, READ BY DATE. The provider is the truth for its
 * members; the engine for pay-link and no-card-trial members. A provider's
 * status maps to the engine's as below, and an ended subscription whose
 * paid time is still ahead is `cancelling` (the member keeps what they paid
 * for), unless staff chose "cancel now". A pause the provider made on its own
 * (a trial that ended with no card) is `lapsed`, told apart from a pause
 * staff asked for.
 *
 * WHO IS CURRENT. A paid member to the end of what they paid for, plus a
 * margin while a renewal is in flight (a card is charged about an hour after
 * the invoice; a bank debit confirms days later): `past_due` starts only on a
 * failure the provider reports, never on the clock alone. Past due, the rule
 * in force when the membership turned so decides, and it is stored on the
 * membership then, so a change of the rule reaches only the next failure:
 * lock (not current), a grace of N days, or until the provider gives up,
 * capped at 30 days. A first charge after a trial that fails always locks:
 * that member never paid. Paused and cancelling members keep the days they
 * paid for.
 *
 * NOT YET STARTED. A membership bought to start on a later day (`startsAt`) is
 * `scheduled` until its first charge is paid: held, not current. The service
 * reads the same `delayed` for it as for a trial; the engine's own start tells
 * them apart, so none of a trial's words or dates ever touches it.
 */
import type { SubscriptionState } from '@adminium/add-on-contracts';
import type { Membership, MembershipRule, MembershipSettings, MembershipStatus } from '@adminium/meta';

export const DAY_MS = 86_400_000;

/** How many days before the end a pay-link renewal is written due, and a renewal reminder sent, until the admin says. */
export const RENEW_DAYS_DEFAULT = 7;

/** Why a person must look, stored by its key (`needs_look_reason`); the first three mean the membership is not current until they do. */
export const LOOKS = {
  binding: 'The subscription at the payment service is not the one this membership signed up for.',
  discounted: 'A discount applies at the payment service.',
  foreign: 'The subscription was changed at the payment service in a way Adminium never makes.',
  price: 'The payment service charges another price than the one this membership keeps.',
  amount: 'A period was charged another amount than the price this membership keeps.',
  noMoney: 'A period is marked paid at the payment service with no payment behind it.',
  mapping: "The app's memberships could not be read.",
  periodCount: 'The plan has a fixed number of payments and the member changed plans on the way: how many were paid on this one is not certain, so it was not ended.',
  currency: "The app's currency was changed while a change of plan or price was waiting for this member: they go on paying the price they have, in the currency they joined with.",
  chargedAfter: 'The payment service went on charging after the member had cancelled. It is cancelled for good now; nothing was refunded.',
  selfDeleted: 'The person who pays deleted their own details before that was refused, and the payment service went on charging them. Nothing was cancelled or refunded.',
  second: 'A second subscription for this membership was found at the payment service: it was cancelled and what it took refunded.',
  secondWaits: 'A second subscription for this membership was found at the payment service and cancelled. The refund of what it took is not confirmed yet: the payment service does not make it yet, or a debit or the refund is still on its way. Adminium asks again every day. If you give the money back yourself, look at the payment service first, then mark this as checked under Payments, Memberships: that ends the asking.',
  secondKept: 'A second subscription for this membership was found at the payment service and cancelled, but no refund of all it took was confirmed. Look there what went back, give the member what is missing, then mark this as checked under Payments, Memberships.',
} as const;
export type LookReason = keyof typeof LOOKS;
/** What became of a second subscription's money. A payment manager checks these off (`stray.ts`). */
export const SECOND_LOOKS = ['second', 'secondWaits', 'secondKept'] as const satisfies readonly LookReason[];
export type SecondLook = (typeof SECOND_LOOKS)[number];
/** The reasons that hold the membership's access until a person looks. */
export const BLOCKING_LOOKS: readonly LookReason[] = ['binding', 'discounted', 'foreign'];
const HELD_REASONS: readonly string[] = BLOCKING_LOOKS;

/** Whether a new reason takes the place of the one kept. A person charged with no way left to cancel, and money still to be given back, stay marked for that, unless the new one holds the access. */
export function takesLook(current: Pick<Membership, 'needsLook' | 'needsLookReason'>, reason: LookReason): boolean {
  if (!current.needsLook) return true;
  if (current.needsLookReason === reason) return false;
  return (current.needsLookReason !== 'selfDeleted' && current.needsLookReason !== 'secondKept') || BLOCKING_LOOKS.includes(reason);
}

/** A renewal in flight: the member stays current this long past the end of what they paid for. */
export const IN_FLIGHT_MARGIN_MS = 3 * DAY_MS;
/** …and this much longer while a bank debit is processing. */
export const BANK_DEBIT_MARGIN_MS = 14 * DAY_MS;
/** "Until the provider gives up" never means for ever. */
export const PROVIDER_RULE_CAP_MS = 30 * DAY_MS;

/** The statuses whose member holds the live slot and may be charged again. */
export const LIVE_STATUSES: readonly MembershipStatus[] = ['pending', 'scheduled', 'trialing', 'active', 'past_due', 'lapsed', 'paused', 'cancelling'];

export interface ProviderReading {
  status: MembershipStatus;
  /** The end of the current period, as the provider will renew it: null when it will not renew. */
  renewsOn: number | null;
  cancelAtPeriodEnd: boolean;
  /** While a delayed first charge waits: when it is taken. */
  trialEndsAt: number | null;
}

/**
 * The engine's status for what a provider reports, read by date. `paidThrough`
 * is the end of what the member paid for as the engine holds it (its paid
 * periods, less a refunded or lost one).
 */
export function readProviderState(state: Pick<SubscriptionState, 'status' | 'currentPeriodEnd' | 'firstChargeAt' | 'cancelAtPeriodEnd' | 'cancelAt' | 'pausedBy'>, paidThrough: number | null, now: number, opts: { staffEndedNow?: boolean; startsAt?: number | null; trialEndsAt?: number | null } = {}): ProviderReading {
  // A trial cancelled at a service that ends only at once runs to its own end here.
  const until = paidThrough ?? opts.trialEndsAt ?? null;
  const ahead = until !== null && until > now;
  const ending = state.cancelAtPeriodEnd || state.cancelAt !== null;
  const renewsOn = ending || state.status === 'ended' || state.status === 'lapsed' || state.status === 'paused' ? null : state.currentPeriodEnd;
  const reading = (status: MembershipStatus, trialEndsAt: number | null = null): ProviderReading => ({ status, renewsOn: status === 'pending' ? null : renewsOn, cancelAtPeriodEnd: ending, trialEndsAt });
  switch (state.status) {
    case 'pending':
      return reading('pending');
    case 'delayed':
      // One that starts later: the wait is for its start, and it renews on no day until it runs.
      if (opts.startsAt != null) return { ...reading(ending ? 'cancelling' : 'scheduled'), renewsOn: null };
      // A trial with a card: the first charge is taken at the trial's end. Asked to end, it ends then, unpaid.
      return reading(ending ? 'cancelling' : 'trialing', state.firstChargeAt);
    case 'active':
      return reading(ending ? 'cancelling' : 'active');
    case 'past_due':
      return reading('past_due');
    case 'lapsed':
      return reading('lapsed');
    case 'paused':
      // The provider's own pause (no card at a trial's end) is not a pause staff asked for: nothing was paid.
      return reading(state.pausedBy === 'rule' ? 'lapsed' : 'paused');
    case 'ended':
      return reading(ahead && opts.staffEndedNow !== true ? 'cancelling' : 'ended');
  }
}

export interface PastDueRule {
  rule: MembershipRule;
  /** Until when a past-due member stays current; null under lock. */
  graceEndsAt: number | null;
}

/**
 * The rule in force from the moment a membership turns `past_due`, to store
 * on it. Null when the business has chosen none (memberships cannot be on
 * then; read as lock).
 */
export function ruleOnPastDue(settings: Pick<MembershipSettings, 'failedRule' | 'graceDays' | 'linkGraceDays'>, membership: Pick<Membership, 'way' | 'paidThrough'>, now: number): PastDueRule {
  // A member who never paid (a trial whose first charge failed) gets no free time, whatever the rule.
  if (membership.paidThrough === null) return { rule: 'lock', graceEndsAt: null };
  switch (settings.failedRule) {
    case 'grace':
      return { rule: 'grace', graceEndsAt: settings.graceDays === null ? null : now + settings.graceDays * DAY_MS };
    case 'provider':
      // Nobody retries a pay link: its members get the grace set for them instead.
      if (membership.way === 'link') return { rule: 'provider', graceEndsAt: settings.linkGraceDays === null ? null : now + settings.linkGraceDays * DAY_MS };
      return { rule: 'provider', graceEndsAt: now + PROVIDER_RULE_CAP_MS };
    default:
      return { rule: 'lock', graceEndsAt: null };
  }
}

type Ending = Pick<Membership, 'status'> & Partial<Pick<Membership, 'cancelAtPeriodEnd' | 'endsOn' | 'noticeEnd'>>;

/** Whether a cancel stands on a membership: ending with what is paid, or on a later day. */
export function isEnding(membership: Ending): boolean {
  return membership.cancelAtPeriodEnd === true || membership.status === 'cancelling' || membership.endsOn != null;
}

/** The moment a notice ends it (`notice-end.ts`), or null. Only while it is ending: what is left of one taken back says nothing. */
export function noticeEndOf(membership: Ending): number | null {
  return membership.status !== 'ended' && isEnding(membership) ? (membership.noticeEnd ?? null) : null;
}

/** An end known otherwise, or the notice's when that is sooner. */
export function cappedByNotice(membership: Ending, end: number | null): number | null {
  const notice = noticeEndOf(membership);
  return notice === null || (end !== null && end <= notice) ? end : notice;
}

/** Whether a notice has run out: the membership gives nothing any more, whether or not the hourly run has ended it. */
export function noticeIsOver(membership: Ending, now: number): boolean {
  const notice = noticeEndOf(membership);
  return notice !== null && notice <= now;
}

/** The end a cancelled membership comes to: the notice's, else the later day asked for, else what was paid (or the trial). Null while it goes on. */
export function endingOf(membership: Ending & Pick<Membership, 'paidThrough' | 'trialEndsAt'> & Partial<Pick<Membership, 'startsAt'>>): number | null {
  if (!isEnding(membership)) return null;
  return cappedByNotice(membership, membership.endsOn ?? membership.paidThrough ?? membership.trialEndsAt ?? membership.startsAt ?? null);
}

/** Whether the member has what the membership gives, now. Reads the engine's record only. */
export function isCurrent(
  membership: Pick<Membership, 'status' | 'paidThrough' | 'trialEndsAt' | 'rule' | 'graceEndsAt' | 'needsLook' | 'needsLookReason' | 'way'> & Partial<Pick<Membership, 'signupRef' | 'signupExpiresAt' | 'subscriptionRef' | 'cancelAtPeriodEnd' | 'endsOn' | 'noticeEnd'>>,
  now: number,
  opts: { bankDebitProcessing?: boolean } = {},
): boolean {
  // A subscription whose binding is in doubt, discounted or reshaped at the service gives nothing until a person looks.
  if (membership.needsLook && membership.needsLookReason !== null && HELD_REASONS.includes(membership.needsLookReason)) return false;
  // A notice that has run out: over by the clock, not by the run that ends it.
  if (noticeIsOver(membership, now)) return false;
  const through = membership.paidThrough;
  switch (membership.status) {
    case 'trialing':
      if (membership.trialEndsAt !== null && now < membership.trialEndsAt) return true;
      // A trial with a join still open at the service stays current until that sign-up ends.
      return membership.way === 'provider' && membership.subscriptionRef === null && membership.signupRef != null && membership.signupExpiresAt != null && now < membership.signupExpiresAt;
    case 'active': {
      if (through === null) return false;
      // A pay-link member's renewal is a link nobody is charging: paid time is the whole of it.
      const margin = membership.way === 'link' ? 0 : IN_FLIGHT_MARGIN_MS + (opts.bankDebitProcessing === true ? BANK_DEBIT_MARGIN_MS : 0);
      return now < through + margin;
    }
    case 'past_due':
      if (membership.rule === null || membership.rule === 'lock' || membership.graceEndsAt === null) return false;
      return now < membership.graceEndsAt;
    case 'paused':
      return through !== null && now < through;
    case 'cancelling': {
      // A trial with a card, cancelled: nothing paid, and the member keeps the trial to its end.
      const end = through ?? membership.trialEndsAt;
      return end !== null && now < end;
    }
    default:
      return false;
  }
}

/** When an ending membership ends ({@link endingOf}); when it ended, once it has: on the day of its notice, not when the run came by. */
export function endsAtOf(membership: Ending & Pick<Membership, 'paidThrough' | 'trialEndsAt' | 'endedAt'> & Partial<Pick<Membership, 'startsAt' | 'withdrawal'>>): number | null {
  if (membership.status === 'ended') return (membership.withdrawal === 'notice' ? membership.noticeEnd : null) ?? membership.endedAt;
  return endingOf(membership);
}

/** The move a reading makes of the membership: only what changed, and the rule stored on entering or leaving past due. */
export function moveFor(
  membership: Pick<Membership, 'status' | 'paidThrough' | 'renewsOn' | 'cancelAtPeriodEnd' | 'trialEndsAt' | 'rule' | 'graceEndsAt' | 'way'>,
  reading: ProviderReading,
  paidThrough: number | null,
  settings: Pick<MembershipSettings, 'failedRule' | 'graceDays' | 'linkGraceDays'>,
  now: number,
): Partial<Pick<Membership, 'status' | 'paidThrough' | 'renewsOn' | 'cancelAtPeriodEnd' | 'trialEndsAt' | 'rule' | 'graceEndsAt'>> {
  const move: ReturnType<typeof moveFor> = {};
  if (reading.status !== membership.status) move.status = reading.status;
  if (paidThrough !== membership.paidThrough) move.paidThrough = paidThrough;
  if (reading.renewsOn !== membership.renewsOn) move.renewsOn = reading.renewsOn;
  if (reading.cancelAtPeriodEnd !== membership.cancelAtPeriodEnd) move.cancelAtPeriodEnd = reading.cancelAtPeriodEnd;
  if (reading.status === 'trialing' && reading.trialEndsAt !== membership.trialEndsAt) move.trialEndsAt = reading.trialEndsAt;
  if (reading.status === 'past_due' && membership.status !== 'past_due') {
    const stored = ruleOnPastDue(settings, { way: membership.way, paidThrough }, now);
    move.rule = stored.rule;
    move.graceEndsAt = stored.graceEndsAt;
  } else if (reading.status !== 'past_due' && (membership.rule !== null || membership.graceEndsAt !== null)) {
    move.rule = null;
    move.graceEndsAt = null;
  }
  return move;
}
