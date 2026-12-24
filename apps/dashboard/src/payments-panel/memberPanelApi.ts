// SPDX-License-Identifier: MIT
/**
 * The member panel's transport (`routes/payments/memberships.ts`), typed by
 * hand after the route's zod shapes until the generated client carries them.
 *
 * Small on purpose: the record page imports this file to learn whether a
 * record is a member with a membership, and the panel itself (with its words)
 * loads only when it is.
 */
import { api, ApiError } from '../app/api.js';

export const MEMBERSHIP_WAYS = ['provider', 'link', 'trial'] as const;
export type MembershipWay = (typeof MEMBERSHIP_WAYS)[number];

export const MEMBERSHIP_STATUSES = ['pending', 'scheduled', 'trialing', 'active', 'past_due', 'lapsed', 'paused', 'cancelling', 'ended'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const STAFF_ACTIONS = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'upgrade', 'desk-payment', 'cancel-now', 'move-price', 'end-trial', 'record-cancel'] as const;
export type StaffAction = (typeof STAFF_ACTIONS)[number];

/** The ways a desk payment may be recorded, where the business records them. */
export const DESK_WAYS = ['card', 'cash', 'bank-transfer', 'till-receipt'] as const;
export type DeskWay = (typeof DESK_WAYS)[number];
/** The front desk's own actions; the rest are a payment manager's. */
export const DESK_ACTIONS: readonly StaffAction[] = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'desk-payment', 'record-cancel'];

export const REHEARSE_STEPS = ['next-renewal', 'renewal-fails', 'service-gives-up', 'pay-outstanding', 'member-cancels', 'dispute'] as const;
export type RehearseStep = (typeof REHEARSE_STEPS)[number];

/** `memberView`: one membership as staff read it. Instants are ISO strings. */
export interface MemberView {
  id: string;
  memberKey: string | null;
  customerKey: string;
  way: MembershipWay;
  provider: string | null;
  mode: 'test' | 'live';
  status: MembershipStatus;
  planKey: string;
  nextPlanKey: string | null;
  priceAmount: string;
  currency: string;
  quantity: number;
  paidThrough: string | null;
  renewsOn: string | null;
  cancelAtPeriodEnd: boolean;
  /** When one that is cancelled ends: sooner than what is paid for, where the member gave notice. */
  endsAt?: string | null;
  trialEndsAt: string | null;
  /** The day it starts and is first charged, where that is after the day it was joined. */
  startsAt?: string | null;
  /** The day a member's own pause ends; null for one staff made. */
  pauseUntil?: string | null;
  pauseFrom: string | null;
  priceMoveFrom: string | null;
  needsLook: boolean;
  needsLookReason: string | null;
  signupOpen: boolean;
  /** Until when an open sign-up's page lasts; null when none is open or it lasts until used. */
  signupExpiresAt: string | null;
  /** When a past-due member's grace ends under the rule in force; null outside a grace. */
  graceEndsAt: string | null;
  createdAt: string;
  endedAt: string | null;
  /** How the cancel that stands arrived: the cancel page (no sign-in) or a letter staff recorded; null for one made signed in, or none. Absent from older servers. */
  cancelledBy?: 'form' | 'letter' | 'member' | null;
  /** When that cancel arrived. */
  cancelReceivedAt?: string | null;
}

/** A dearer price offered where it needs the member's yes, and whether they gave it. */
export interface PriceOfferView {
  amount: string;
  previous: string;
  currency: string;
  movesFrom: string;
  offeredAt: string;
  acceptedAt: string | null;
}

/** A cancellation for a serious reason (`requestView`): `reason` only for the owners, else null with `reasonHidden`. */
export interface CancelRequestView {
  id: string;
  membershipId: string;
  memberKey: string | null;
  planKey: string | null;
  source: 'form' | 'letter';
  state: 'open' | 'accepted' | 'refused';
  receivedAt: string;
  wishedOn: string | null;
  fallbackAt: string | null;
  endsAt: string | null;
  refund: string | null;
  note: string | null;
  decidedAt: string | null;
  reason: string | null;
  reasonHidden: boolean;
  /** Pre-filled: what ending it now gives back of the period running now; null when nothing was paid online for it. */
  unused: string | null;
  /** Pre-filled: what ending it on the day asked gives back of the period running then. */
  unusedAsked: string | null;
  currency: string | null;
}

/** `trial`: a no-card trial's credits, paid and worth nothing. */
export type PeriodKind = 'period' | 'difference' | 'fee' | 'trial';
export type PeriodState = 'open' | 'due' | 'paid' | 'failed' | 'refunded' | 'disputed' | 'void';

/** `periodView`: one period, joining fee, upgrade difference or trial's credits. */
export interface PeriodView {
  id: string;
  kind: PeriodKind;
  state: PeriodState;
  amount: string;
  currency: string;
  startsAt: string;
  endsAt: string;
  /** The online payment it was paid by, for the refund flow; null for one paid at the desk or not paid. */
  attemptId: string | null;
  periodKey: string | null;
  /** The service that charged it; null for a period paid by link or at the desk. */
  provider: string | null;
  /** The service's own words for its last failed charge; null once paid. */
  failureMessage: string | null;
  /** When the member's bank opened a dispute on it. */
  disputedAt: string | null;
}

/** `planLine`: one plan as its row in the app's plans table reads now. */
export interface PlanLine {
  key: string;
  name: string;
  amount: string;
  currency: string;
  /** `day`, `week`, `month` or `year`. */
  interval: string;
  intervalCount: number;
  active: boolean;
}

/** `memberReply.data`. */
export interface MemberPanelView {
  membership: MemberView;
  /** Newest first, as the server sorts them. */
  periods: PeriodView[];
  actions: StaffAction[];
  /** What cancel now offers back of the period running now, or null when nothing was paid online for it. */
  unused: { periodId: string; amount: string } | null;
  /** The test panel's steps; empty for a live membership or a person who may not rehearse. */
  rehearse: RehearseStep[];
  /** The plan it is on, as its row reads now; null when the row is gone or does not read whole. */
  plan: PlanLine | null;
  /** The plans it may change to: the active ones of its currency, not its own. */
  plans: PlanLine[];
  /** Whether this person may give a period's payment back. */
  mayRefund: boolean;
  /** The ways a desk payment is recorded here: what this business records, and no other. */
  deskWays: DeskWay[];
  /** Whether a dearer price waits for the member's yes on this table. Absent from older servers. */
  priceConsent?: boolean;
  /** The newest price offered that needs the member's yes; null when none. Absent from older servers. */
  priceOffer?: PriceOfferView | null;
  /** Its cancellations for a serious reason, newest first. Absent from older servers. */
  requests?: CancelRequestView[];
}

/** A member's record: the members table's row, by its key. */
export interface MemberRecord {
  connectionId: string;
  table: string;
  memberKey: string;
}

export type MemberActionInput =
  | { id: string; action: 'pause' | 'resume' | 'cancel' | 'undo-cancel' | 'move-price' }
  | { id: string; action: 'change' | 'upgrade'; plan: string }
  | { id: string; action: 'desk-payment'; periodId: string; way: DeskWay; reference: string | null; key: string }
  | { id: string; action: 'cancel-now'; refund: string | null }
  | { id: string; action: 'end-trial'; endsAt: string }
  | { id: string; action: 'record-cancel'; receivedAt: string; kind: 'ordinary' | 'extraordinary'; reason: string | null; endsOn: string | null; locale?: string };

/** An action's answer: `offered` when a dearer price waits for the member's yes; `endsAt` and `request` for a recorded cancellation. */
export interface MemberActionAnswer {
  done: true;
  refunded: boolean | null;
  /** A refund the payment service did not make: owed to the member, with the service's reason for who manages payments. */
  /** The sum on its way. */
  amount?: string;
  owed?: { amount: string; reason: string | null };
  /** The payment is disputed: this sum waits for the bank to decide. */
  disputed?: string;
  /** The member withdrew at the same moment, which decided what goes back. */
  withdrew?: boolean;
  offered?: boolean;
  endsAt?: string | null;
  request?: boolean;
}

/** Every member panel query hangs off this key; one invalidate refreshes them. */
export const memberPanelKey = ['member-panel'] as const;

export function memberQueryKey(record: MemberRecord) {
  return [...memberPanelKey, record.connectionId, record.table, record.memberKey] as const;
}

/**
 * The record's membership, the newest; null when the record has none this
 * person may see. The server answers `{ data: null }` for that, a table that
 * is no member table included, as the Payment panel's question does. A 404 or
 * 403 (an older server, or no right to payments at all) reads as null too.
 */
export async function fetchMemberPanel(record: MemberRecord): Promise<MemberPanelView | null> {
  const query = new URLSearchParams({ connectionId: record.connectionId, table: record.table, memberKey: record.memberKey });
  try {
    return (await api.get<{ data: MemberPanelView | null }>(`/api/v1/payments/memberships/member?${query.toString()}`)).data ?? null;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

/** One membership by its id (the Studio's lists open it so). */
export async function fetchMemberById(id: string): Promise<MemberPanelView> {
  return (await api.get<{ data: MemberPanelView }>(`/api/v1/payments/memberships/member?${new URLSearchParams({ id }).toString()}`)).data;
}

export async function memberAction(input: MemberActionInput): Promise<MemberActionAnswer> {
  return (await api.post<{ data: MemberActionAnswer }>('/api/v1/payments/memberships/action', input)).data;
}

/** What an upgrade at once makes due now (`until` the paid period's end; null with none running), then each period's price. */
export interface UpgradePreview {
  amount: string;
  currency: string;
  until: string | null;
  then: string;
}

/** Asked before a payment manager confirms an upgrade at once; changes nothing. */
export async function previewUpgrade(id: string, plan: string): Promise<UpgradePreview> {
  return (await api.post<{ data: UpgradePreview }>('/api/v1/payments/memberships/preview', { id, plan })).data;
}

export async function rehearseStep(id: string, step: RehearseStep): Promise<{ done: true }> {
  return (await api.post<{ data: { done: true; refunded: null } }>('/api/v1/payments/memberships/rehearse', { id, step })).data;
}

/** What the payment service said of a refusal; only who manages payments is told. */
export function serviceSaidOf(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const said = (error.details as { said?: unknown } | null | undefined)?.said;
  return typeof said === 'string' && said !== '' ? said : null;
}

/** The refusal's reason (`not-now`, `service-away`, `same-plan`, `live-members`, …), when the server gave one. */
export function refusalReasonOf(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
  return typeof reason === 'string' ? reason : null;
}
