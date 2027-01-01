// SPDX-License-Identifier: MIT
/**
 * membershipsRepo — the memberships tables (0186): each membership, its
 * periods, the service's prices, the events it sent, the settings of each
 * member table, and who had a trial.
 *
 * A membership is never deleted, only ended; every move is a compare-and-set
 * on its version, so two writers never both win. Its live slot is taken in
 * the same insert that makes it, before any call to the service: a second
 * live membership for the same customer is refused by the unique key.
 */
import { createHash } from 'node:crypto';

import { sql } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { MEMBERSHIP_APP_WIDTH, MEMBERSHIP_KEY_WIDTH, MEMBERSHIP_REF_WIDTH, MEMBERSHIP_TABLE_WIDTH } from '../migrations/0186_memberships.js';
import { affected, isDuplicateKeyError, packJson, readBool, readJson, rowsInOrder, writeBool } from './util.js';

export const MEMBERSHIP_WAYS = ['provider', 'link', 'trial'] as const;
/** The UK subscription rules set by hand; null on the settings is "as the business's country says". */
export const MEMBERSHIP_UK_RULES = ['on', 'off'] as const;
export type MembershipUkRules = (typeof MEMBERSHIP_UK_RULES)[number];
/**
 * The notices the law asks for, the changes told to the rest of the server (`told-…`), and that the unused days of one
 * ended by a notice were seen to (`notice-refund`), each once per membership and moment (wave 0232). `notice-told` is
 * when a member was last told what their notice gives back: its moment moves on when they are told another sum.
 */
export const MEMBERSHIP_NOTICE_KINDS = ['ending', 'reminder', 'cooling-off', 'early-reminder', 'form-ending', 'us-price', 'price-offer', 'told-ended', 'told-pause', 'notice-refund', 'notice-told'] as const;
/** How a cancel that stands arrived (wave 0235): the public cancel page, a letter or an e-mail staff recorded, or the member (signed in, or erased). */
export const MEMBERSHIP_CANCELLED_BY = ['form', 'letter', 'member'] as const;
/** The ends that owe money back: a withdrawal from the contract or from a renewal, or a notice after the first term. */
export const MEMBERSHIP_WITHDRAWALS = ['contract', 'renewal', 'notice', 'refused'] as const;
export type MembershipWithdrawal = (typeof MEMBERSHIP_WITHDRAWALS)[number];
export type MembershipCancelledBy = (typeof MEMBERSHIP_CANCELLED_BY)[number];
export const MEMBERSHIP_REQUEST_STATES = ['open', 'accepted', 'refused'] as const;
export type MembershipRequestState = (typeof MEMBERSHIP_REQUEST_STATES)[number];
export type MembershipNoticeKind = (typeof MEMBERSHIP_NOTICE_KINDS)[number];
export type MembershipWay = (typeof MEMBERSHIP_WAYS)[number];

/** `scheduled`: made, and starting on a later day (`startsAt`): held, not current, nothing charged yet. */
export const MEMBERSHIP_STATUSES = ['pending', 'scheduled', 'trialing', 'active', 'past_due', 'lapsed', 'paused', 'cancelling', 'ended'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MEMBERSHIP_RULES = ['lock', 'grace', 'provider'] as const;
export type MembershipRule = (typeof MEMBERSHIP_RULES)[number];

export const MEMBERSHIP_PERIOD_KINDS = ['period', 'difference', 'fee', 'trial'] as const;
export type MembershipPeriodKind = (typeof MEMBERSHIP_PERIOD_KINDS)[number];

export const MEMBERSHIP_PERIOD_STATES = ['open', 'due', 'paid', 'failed', 'refunded', 'disputed', 'void'] as const;
export type MembershipPeriodState = (typeof MEMBERSHIP_PERIOD_STATES)[number];

/** An app's member table on a connection. */
export interface MemberTableName {
  connectionId: string;
  appKey: string;
  membersTable: string;
}

export interface Membership extends MemberTableName {
  id: string;
  memberKey: string | null;
  customerKey: string;
  way: MembershipWay;
  provider: string | null;
  mode: 'test' | 'live';
  signupRef: string | null;
  signupExpiresAt: number | null;
  subscriptionRef: string | null;
  customerRef: string | null;
  planKey: string;
  priceId: string | null;
  priceRef: string | null;
  priceAmount: string;
  currency: string;
  quantity: number;
  status: MembershipStatus;
  paidThrough: number | null;
  renewsOn: number | null;
  cancelAtPeriodEnd: boolean;
  nextPlanKey: string | null;
  trialEndsAt: number | null;
  trialWithCard: boolean;
  rule: MembershipRule | null;
  graceEndsAt: number | null;
  /** A pause booked to start then (at paid-through), or the moment it began; null when none. */
  pauseFrom: number | null;
  /** The first renewal charged at the plan's new price, or null. */
  priceMoveFrom: number | null;
  /** When the person asked to be forgotten: the address and refs are emptied once it ends. */
  forgottenAt: number | null;
  /** A keyed hash of the address a live sign-up started from, kept while the card-testing window runs. */
  startAddress: string | null;
  /** Cards declined on its sign-up. */
  declines: number;
  legalVersion: string | null;
  legalAcceptedAt: number | null;
  earlyStart: boolean;
  /** The first gated read that returned rows through it (wave 0231); null until then. */
  firstAccessAt: number | null;
  /** The later end the member asked for on the cancel page (wave 0232); null for the earliest. */
  endsOn: number | null;
  /** How a cancel that stands arrived (wave 0235): the cancel page or a letter; null for one made signed in. */
  cancelledBy: MembershipCancelledBy | null;
  /** When that cancel arrived (wave 0235). */
  cancelReceivedAt: number | null;
  /** When it starts (wave 0241), where that is not when it was made; null otherwise. Read it through the server's `termStart`. */
  startsAt: number | null;
  /** The joining fee agreed, for a pay-link membership that starts later (wave 0241); null otherwise. */
  joiningFee: string | null;
  /**
   * The day a notice ends it (wave 0270), before what is paid for does; null for every other cancel. It counts only while
   * the membership is ending, and stays on one it ended: what is owed back is counted from it.
   */
  noticeEnd: number | null;
  /** That it ended by a withdrawal (wave 0244), from the contract or from a renewal in its cooling-off, or by a notice (wave 0270); null for any other end. */
  withdrawal: MembershipWithdrawal | null;
  /** When the member withdrew (wave 0272): after its end where that came first. Null for any other end, and for a withdrawal from before this was kept. */
  withdrawnAt: number | null;
  /** The day a member's own pause ends, when it resumes by itself (wave 0242); null for a pause staff made, or none. */
  pauseUntil: number | null;
  /** What its pauses added to the minimum term, in milliseconds (wave 0242). Read it through the server's `minimumTermEnd`. */
  termMovedBy: number;
  /** The row key of who pays (wave 0241), in the member's own table; null when the member does. */
  payerKey: string | null;
  needsLook: boolean;
  needsLookReason: string | null;
  /** Whether it holds its customer's live slot: every membership but an ended one. */
  live: boolean;
  version: number;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
}

/** What a new membership is made with: the rest starts empty. */
export interface MembershipStart extends MemberTableName {
  customerKey: string;
  way: MembershipWay;
  provider: string | null;
  mode: 'test' | 'live';
  planKey: string;
  priceAmount: string;
  currency: string;
  quantity: number;
  status: MembershipStatus;
  /** Where two plans may be held, the slot is per plan. */
  slotPerPlan?: boolean;
  memberKey?: string | null;
  priceId?: string | null;
  priceRef?: string | null;
  trialEndsAt?: number | null;
  trialWithCard?: boolean;
  legalVersion?: string | null;
  legalAcceptedAt?: number | null;
  earlyStart?: boolean;
  /** When it starts, where that is later than now. */
  startsAt?: number | null;
  /** The joining fee to charge on that day, for a pay-link membership. */
  joiningFee?: string | null;
  /** Who pays, where that is not the customer. */
  payerKey?: string | null;
  /** A keyed hash of the address a live sign-up starts from. */
  startAddress?: string | null;
}

/** What a move may change. An `ended` status ends it: its slot is let go, its refs are kept. */
export type MembershipMove = Partial<
  Pick<
    Membership,
    | 'memberKey'
    | 'way'
    | 'provider'
    | 'signupRef'
    | 'signupExpiresAt'
    | 'subscriptionRef'
    | 'customerRef'
    | 'planKey'
    | 'priceId'
    | 'priceRef'
    | 'priceAmount'
    | 'currency'
    | 'quantity'
    | 'status'
    | 'paidThrough'
    | 'renewsOn'
    | 'cancelAtPeriodEnd'
    | 'nextPlanKey'
    | 'trialEndsAt'
    | 'trialWithCard'
    | 'rule'
    | 'graceEndsAt'
    | 'pauseFrom'
    | 'priceMoveFrom'
    | 'forgottenAt'
    | 'legalVersion'
    | 'legalAcceptedAt'
    | 'earlyStart'
    | 'endsOn'
    | 'cancelledBy'
    | 'cancelReceivedAt'
    | 'startsAt'
    | 'pauseUntil'
    | 'termMovedBy'
    | 'noticeEnd'
    | 'withdrawal'
    | 'withdrawnAt'
    | 'needsLook'
    | 'needsLookReason'
  >
>;

export interface MembershipPeriod {
  id: string;
  membershipId: string;
  kind: MembershipPeriodKind;
  attemptId: string | null;
  providerRef: string | null;
  periodKey: string | null;
  amount: string;
  currency: string;
  startsAt: number;
  endsAt: number;
  state: MembershipPeriodState;
  recordedKey: string | null;
  /** The service's own words for the last failed charge of the period; null once paid. */
  failureMessage: string | null;
  /** When the member's bank opened a dispute on its charge. */
  disputedAt: number | null;
  /** What staff give back of its charge as they end the membership, written before the end; it counts only once that has ended. */
  endRefund: string | null;
  /** When it was written down first, before the payment service was told of the end. */
  endRefundAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface MembershipPrice {
  id: string;
  connectionId: string;
  appKey: string;
  provider: string;
  mode: 'test' | 'live';
  productKey: string;
  planKey: string;
  amount: string;
  currency: string;
  period: 'day' | 'week' | 'month' | 'year';
  periodCount: number;
  maxCycles: number | null;
  productRef: string;
  priceRef: string;
  cyclesEnforced: boolean;
  createdAt: number;
}

/** The terms a price is made for: the same terms, the same price. */
export type MembershipPriceTerms = Pick<MembershipPrice, 'connectionId' | 'appKey' | 'provider' | 'mode' | 'productKey' | 'planKey' | 'amount' | 'currency' | 'period' | 'periodCount' | 'maxCycles'>;

export interface MembershipEvent {
  id: string;
  provider: string;
  mode: 'test' | 'live';
  eventId: string;
  type: string;
  membershipId: string | null;
  body: unknown;
  receivedAt: number;
  processedAt: number | null;
  tries: number;
  nextTryAt: number | null;
  lastError: string | null;
}

export interface MembershipSettings extends MemberTableName {
  id: string;
  /** The word as the app maps it, its tables made real. */
  mapping: unknown;
  enabled: boolean;
  upgradesAtOnce: boolean;
  trialsOn: boolean;
  trialsNeedCard: boolean;
  trialCredits: boolean;
  failedRule: MembershipRule | null;
  graceDays: number | null;
  linkGraceDays: number | null;
  renewDaysBefore: number | null;
  ways: MembershipWay[];
  /** Whether the UK subscription rules apply (wave 0232): on, off, or null for the business's country. */
  ukRules: MembershipUkRules | null;
  /** Whether a dearer price waits for the member's yes (wave 0235): on, off, or null for the business's country. */
  priceConsent: MembershipUkRules | null;
  /** Whether the US second price notice goes out (wave 0235): on, off, or null for the business's country. */
  usNotices: MembershipUkRules | null;
  version: number;
  updatedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

/** What a person may change of the settings. */
export type MembershipSettingsChange = Partial<
  Pick<MembershipSettings, 'enabled' | 'upgradesAtOnce' | 'trialsOn' | 'trialsNeedCard' | 'trialCredits' | 'failedRule' | 'graceDays' | 'linkGraceDays' | 'renewDaysBefore' | 'ways' | 'ukRules' | 'priceConsent' | 'usNotices'>
>;

/** An extraordinary cancel waiting for the owner's decision (wave 0235). The reason and address stay sealed here. */
export interface MembershipCancelRequest extends MemberTableName {
  id: string;
  membershipId: string;
  source: MembershipCancelledBy;
  reason: string;
  address: string | null;
  locale: string;
  receivedAt: number;
  wishedOn: number | null;
  fallbackAt: number | null;
  state: MembershipRequestState;
  endsAt: number | null;
  refund: string | null;
  note: string | null;
  decidedBy: string | null;
  decidedAt: number | null;
  /** The app's row that tells it of the request (wave 0243); null where it keeps none, or until it is made. */
  rowKey: string | null;
  /** What that row says; null while there is none. */
  rowState: 'open' | 'decided' | null;
  doneAt: number | null;
  version: number;
  createdAt: number;
  updatedAt: number;
}

/** A dearer price offered to a member, and their yes (wave 0235). */
export interface MembershipPriceOffer {
  id: string;
  membershipId: string;
  amount: string;
  previous: string;
  currency: string;
  movesFrom: number;
  offeredBy: string | null;
  offeredAt: number;
  acceptedAt: number | null;
  closedAt: number | null;
}

export const MEMBERSHIP_PAUSE_STATES = ['unpaid', 'booked', 'running', 'over', 'dropped'] as const;
export type MembershipPauseState = (typeof MEMBERSHIP_PAUSE_STATES)[number];

/** A pause a member asked for (wave 0242). */
export interface MembershipPause {
  id: string;
  membershipId: string;
  connectionId: string;
  /** The app's row that shows it. */
  pauseKey: string | null;
  periods: number;
  fromAt: number;
  untilAt: number;
  /** Whether its days are added to the minimum term. */
  movesTerm: boolean;
  fee: string | null;
  currency: string;
  attemptId: string | null;
  state: MembershipPauseState;
  /** When the payment service was told to pause. */
  toldAt: number | null;
  tries: number;
  /** A declined resume is tried again then; null when none waits. */
  nextTryAt: number | null;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
}

/** A start refused: the customer holds a live membership of this table already. */
export interface SlotTaken {
  ok: false;
  code: 'SLOT_TAKEN';
  holder: Membership | null;
}

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);
const modeOf = (value: unknown): 'test' | 'live' => (value === 'live' ? 'live' : 'test');
const numOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

/** The key of a customer's live slot: one per member table (per plan where two may be held). */
export function membershipSlot(name: MemberTableName, customerKey: string, planKey: string | null): string {
  return createHash('sha256').update([name.connectionId, name.appKey, name.membersTable, customerKey, planKey ?? ''].join('\u0000')).digest('hex');
}

/** The hash a set of price terms is found by. */
export function membershipTermsHash(terms: MembershipPriceTerms): string {
  const parts = [terms.connectionId, terms.appKey, terms.provider, terms.mode, terms.productKey, terms.planKey, terms.amount, terms.currency, terms.period, String(terms.periodCount), terms.maxCycles === null ? '' : String(terms.maxCycles)];
  return createHash('sha256').update(parts.join('\u0000')).digest('hex');
}

function fits(name: MemberTableName, keys: readonly (string | null | undefined)[], refs: readonly (string | null | undefined)[] = []): void {
  if (name.appKey.length > MEMBERSHIP_APP_WIDTH || name.membersTable.length > MEMBERSHIP_TABLE_WIDTH) throw new Error('A member table name is longer than its columns.');
  if (keys.some((key) => typeof key === 'string' && key.length > MEMBERSHIP_KEY_WIDTH)) throw new Error('A row key is longer than its column.');
  if (refs.some((ref) => typeof ref === 'string' && ref.length > MEMBERSHIP_REF_WIDTH)) throw new Error("A service's ref is longer than its column.");
}

function membershipOf(row: Record<string, unknown>): Membership {
  return {
    id: String(row['id']),
    connectionId: String(row['connectionId']),
    appKey: String(row['appKey']),
    membersTable: String(row['membersTable']),
    memberKey: (row['memberKey'] as string | null) ?? null,
    customerKey: String(row['customerKey']),
    way: oneOf(MEMBERSHIP_WAYS, row['way'], 'provider'),
    provider: (row['provider'] as string | null) ?? null,
    mode: modeOf(row['mode']),
    signupRef: (row['signupRef'] as string | null) ?? null,
    signupExpiresAt: numOrNull(row['signupExpiresAt']),
    subscriptionRef: (row['subscriptionRef'] as string | null) ?? null,
    customerRef: (row['customerRef'] as string | null) ?? null,
    planKey: String(row['planKey']),
    priceId: (row['priceId'] as string | null) ?? null,
    priceRef: (row['priceRef'] as string | null) ?? null,
    priceAmount: String(row['priceAmount']),
    currency: String(row['currency']),
    quantity: Number(row['quantity']),
    status: oneOf(MEMBERSHIP_STATUSES, row['status'], 'pending'),
    paidThrough: numOrNull(row['paidThrough']),
    renewsOn: numOrNull(row['renewsOn']),
    cancelAtPeriodEnd: readBool(row['cancelAtPeriodEnd']),
    nextPlanKey: (row['nextPlanKey'] as string | null) ?? null,
    trialEndsAt: numOrNull(row['trialEndsAt']),
    trialWithCard: readBool(row['trialWithCard']),
    rule: row['rule'] === null || row['rule'] === undefined ? null : oneOf(MEMBERSHIP_RULES, row['rule'], 'lock'),
    graceEndsAt: numOrNull(row['graceEndsAt']),
    pauseFrom: numOrNull(row['pauseFrom']),
    priceMoveFrom: numOrNull(row['priceMoveFrom']),
    forgottenAt: numOrNull(row['forgottenAt']),
    startAddress: (row['startAddress'] as string | null) ?? null,
    declines: Number(row['declines'] ?? 0),
    legalVersion: (row['legalVersion'] as string | null) ?? null,
    legalAcceptedAt: numOrNull(row['legalAcceptedAt']),
    earlyStart: readBool(row['earlyStart']),
    firstAccessAt: numOrNull(row['firstAccessAt']),
    endsOn: numOrNull(row['endsOn']),
    cancelledBy: row['cancelledBy'] === null || row['cancelledBy'] === undefined ? null : oneOf(MEMBERSHIP_CANCELLED_BY, row['cancelledBy'], 'form'),
    cancelReceivedAt: numOrNull(row['cancelReceivedAt']),
    startsAt: numOrNull(row['startsAt']),
    joiningFee: (row['joiningFee'] as string | null) ?? null,
    noticeEnd: numOrNull(row['noticeEnd']),
    withdrawal: MEMBERSHIP_WITHDRAWALS.find((one) => one === row['withdrawal']) ?? null,
    withdrawnAt: numOrNull(row['withdrawnAt']),
    pauseUntil: numOrNull(row['pauseUntil']),
    termMovedBy: Number(row['termMovedBy'] ?? 0),
    payerKey: (row['payerKey'] as string | null) ?? null,
    needsLook: readBool(row['needsLook']),
    needsLookReason: (row['needsLookReason'] as string | null) ?? null,
    live: row['liveSlot'] !== null && row['liveSlot'] !== undefined,
    version: Number(row['version']),
    createdAt: Number(row['createdAt']),
    updatedAt: Number(row['updatedAt']),
    endedAt: numOrNull(row['endedAt']),
  };
}

function periodOf(row: Record<string, unknown>): MembershipPeriod {
  return {
    id: String(row['id']),
    membershipId: String(row['membershipId']),
    kind: oneOf(MEMBERSHIP_PERIOD_KINDS, row['kind'], 'period'),
    attemptId: (row['attemptId'] as string | null) ?? null,
    providerRef: (row['providerRef'] as string | null) ?? null,
    periodKey: (row['periodKey'] as string | null) ?? null,
    amount: String(row['amount']),
    currency: String(row['currency']),
    startsAt: Number(row['startsAt']),
    endsAt: Number(row['endsAt']),
    state: oneOf(MEMBERSHIP_PERIOD_STATES, row['state'], 'open'),
    recordedKey: (row['recordedKey'] as string | null) ?? null,
    failureMessage: (row['failureMessage'] as string | null) ?? null,
    disputedAt: numOrNull(row['disputedAt']),
    endRefund: (row['endRefund'] as string | null) ?? null,
    endRefundAt: numOrNull(row['endRefundAt']),
    createdAt: Number(row['createdAt']),
    updatedAt: Number(row['updatedAt']),
  };
}

function priceOf(row: Record<string, unknown>): MembershipPrice {
  return {
    id: String(row['id']),
    connectionId: String(row['connectionId']),
    appKey: String(row['appKey']),
    provider: String(row['provider']),
    mode: modeOf(row['mode']),
    productKey: String(row['productKey']),
    planKey: String(row['planKey']),
    amount: String(row['amount']),
    currency: String(row['currency']),
    period: oneOf(['day', 'week', 'month', 'year'] as const, row['period'], 'month'),
    periodCount: Number(row['periodCount']),
    maxCycles: numOrNull(row['maxCycles']),
    productRef: String(row['productRef']),
    priceRef: String(row['priceRef']),
    cyclesEnforced: readBool(row['cyclesEnforced']),
    createdAt: Number(row['createdAt']),
  };
}

function eventOf(row: Record<string, unknown>): MembershipEvent {
  return {
    id: String(row['id']),
    provider: String(row['provider']),
    mode: modeOf(row['mode']),
    eventId: String(row['eventId']),
    type: String(row['type']),
    membershipId: (row['membershipId'] as string | null) ?? null,
    body: readJson(row['body']),
    receivedAt: Number(row['receivedAt']),
    processedAt: numOrNull(row['processedAt']),
    tries: Number(row['tries']),
    nextTryAt: numOrNull(row['nextTryAt']),
    lastError: (row['lastError'] as string | null) ?? null,
  };
}

function settingsOf(row: Record<string, unknown>): MembershipSettings {
  const ways = String(row['ways'] ?? '')
    .split(',')
    .filter((one): one is MembershipWay => MEMBERSHIP_WAYS.includes(one as MembershipWay));
  return {
    id: String(row['id']),
    connectionId: String(row['connectionId']),
    appKey: String(row['appKey']),
    membersTable: String(row['membersTable']),
    mapping: readJson(row['mapping']),
    enabled: readBool(row['enabled']),
    upgradesAtOnce: readBool(row['upgradesAtOnce']),
    trialsOn: readBool(row['trialsOn']),
    trialsNeedCard: readBool(row['trialsNeedCard']),
    trialCredits: readBool(row['trialCredits']),
    failedRule: row['failedRule'] === null || row['failedRule'] === undefined ? null : oneOf(MEMBERSHIP_RULES, row['failedRule'], 'lock'),
    graceDays: numOrNull(row['graceDays']),
    linkGraceDays: numOrNull(row['linkGraceDays']),
    renewDaysBefore: numOrNull(row['renewDaysBefore']),
    ways,
    ukRules: row['ukRules'] === null || row['ukRules'] === undefined ? null : oneOf(MEMBERSHIP_UK_RULES, row['ukRules'], 'off'),
    priceConsent: row['priceConsent'] === null || row['priceConsent'] === undefined ? null : oneOf(MEMBERSHIP_UK_RULES, row['priceConsent'], 'off'),
    usNotices: row['usNotices'] === null || row['usNotices'] === undefined ? null : oneOf(MEMBERSHIP_UK_RULES, row['usNotices'], 'off'),
    version: Number(row['version']),
    updatedBy: (row['updatedBy'] as string | null) ?? null,
    createdAt: Number(row['createdAt']),
    updatedAt: Number(row['updatedAt']),
  };
}

function requestOf(row: Record<string, unknown>): MembershipCancelRequest {
  return {
    id: String(row['id']),
    membershipId: String(row['membershipId']),
    connectionId: String(row['connectionId']),
    appKey: String(row['appKey']),
    membersTable: String(row['membersTable']),
    source: oneOf(MEMBERSHIP_CANCELLED_BY, row['source'], 'form'),
    reason: String(row['reason']),
    address: (row['address'] as string | null) ?? null,
    locale: String(row['locale']),
    receivedAt: Number(row['receivedAt']),
    wishedOn: numOrNull(row['wishedOn']),
    fallbackAt: numOrNull(row['fallbackAt']),
    state: oneOf(MEMBERSHIP_REQUEST_STATES, row['state'], 'open'),
    endsAt: numOrNull(row['endsAt']),
    refund: (row['refund'] as string | null) ?? null,
    note: (row['note'] as string | null) ?? null,
    decidedBy: (row['decidedBy'] as string | null) ?? null,
    decidedAt: numOrNull(row['decidedAt']),
    doneAt: numOrNull(row['doneAt']),
    rowKey: (row['rowKey'] as string | null) ?? null,
    rowState: row['rowState'] === 'open' || row['rowState'] === 'decided' ? row['rowState'] : null,
    version: Number(row['version']),
    createdAt: Number(row['createdAt']),
    updatedAt: Number(row['updatedAt']),
  };
}

function pauseOf(row: Record<string, unknown>): MembershipPause {
  return {
    id: String(row['id']),
    membershipId: String(row['membershipId']),
    connectionId: String(row['connectionId']),
    pauseKey: (row['pauseKey'] as string | null) ?? null,
    periods: Number(row['periods']),
    fromAt: Number(row['fromAt']),
    untilAt: Number(row['untilAt']),
    movesTerm: readBool(row['movesTerm']),
    fee: (row['fee'] as string | null) ?? null,
    currency: String(row['currency']),
    attemptId: (row['attemptId'] as string | null) ?? null,
    state: oneOf(MEMBERSHIP_PAUSE_STATES, row['state'], 'over'),
    toldAt: numOrNull(row['toldAt']),
    tries: Number(row['tries']),
    nextTryAt: numOrNull(row['nextTryAt']),
    createdAt: Number(row['createdAt']),
    updatedAt: Number(row['updatedAt']),
    endedAt: numOrNull(row['endedAt']),
  };
}

function offerOf(row: Record<string, unknown>): MembershipPriceOffer {
  return {
    id: String(row['id']),
    membershipId: String(row['membershipId']),
    amount: String(row['amount']),
    previous: String(row['previous']),
    currency: String(row['currency']),
    movesFrom: Number(row['movesFrom']),
    offeredBy: (row['offeredBy'] as string | null) ?? null,
    offeredAt: Number(row['offeredAt']),
    acceptedAt: numOrNull(row['acceptedAt']),
    closedAt: numOrNull(row['closedAt']),
  };
}

/** The columns a move writes, as the table names them. */
function moveColumns(meta: MetaDb, move: MembershipMove): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(move)) {
    if (value === undefined) continue;
    out[key] = typeof value === 'boolean' ? writeBool(meta, value) : value;
  }
  return out;
}

export function membershipsRepo(meta: MetaDb) {
  const { db } = meta;
  const ofTable = (name: MemberTableName) => db.selectFrom('adminium_memberships').selectAll().where('connectionId', '=', name.connectionId).where('appKey', '=', name.appKey).where('membersTable', '=', name.membersTable);

  const repo = {
    /** A membership made, its customer's live slot taken in the same insert. Refused while the customer holds one already. */
    async start(input: MembershipStart, at: number = Date.now()): Promise<{ ok: true; membership: Membership } | SlotTaken> {
      fits(input, [input.customerKey, input.planKey, input.memberKey, input.payerKey], [input.priceRef]);
      const slot = membershipSlot(input, input.customerKey, input.slotPerPlan === true ? input.planKey : null);
      const id = newId('mbr');
      try {
        await db
          .insertInto('adminium_memberships')
          .values({
            id,
            connectionId: input.connectionId,
            appKey: input.appKey,
            membersTable: input.membersTable,
            memberKey: input.memberKey ?? null,
            customerKey: input.customerKey,
            way: input.way,
            provider: input.provider,
            mode: input.mode,
            signupRef: null,
            signupExpiresAt: null,
            subscriptionRef: null,
            customerRef: null,
            planKey: input.planKey,
            priceId: input.priceId ?? null,
            priceRef: input.priceRef ?? null,
            priceAmount: input.priceAmount,
            currency: input.currency,
            quantity: input.quantity,
            status: input.status,
            paidThrough: null,
            renewsOn: null,
            cancelAtPeriodEnd: writeBool(meta, false),
            nextPlanKey: null,
            trialEndsAt: input.trialEndsAt ?? null,
            trialWithCard: writeBool(meta, input.trialWithCard === true),
            rule: null,
            graceEndsAt: null,
            pauseFrom: null,
            priceMoveFrom: null,
            forgottenAt: null,
            startAddress: input.startAddress ?? null,
            declines: 0,
            legalVersion: input.legalVersion ?? null,
            legalAcceptedAt: input.legalAcceptedAt ?? null,
            earlyStart: writeBool(meta, input.earlyStart === true),
            startsAt: input.startsAt ?? null,
            joiningFee: input.joiningFee ?? null,
            payerKey: input.payerKey ?? null,
            needsLook: writeBool(meta, false),
            needsLookReason: null,
            liveSlot: slot,
            version: 1,
            createdAt: at,
            updatedAt: at,
            endedAt: null,
          })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const holder = await db.selectFrom('adminium_memberships').selectAll().where('liveSlot', '=', slot).executeTakeFirst();
        return { ok: false, code: 'SLOT_TAKEN', holder: holder === undefined ? null : membershipOf(holder as never) };
      }
      return { ok: true, membership: (await repo.get(id))! };
    },

    /** One more card declined on its sign-up. Answers how many now. */
    async noteDecline(id: string, at: number = Date.now()): Promise<number> {
      await db.updateTable('adminium_memberships').set({ declines: sql`declines + 1`, updatedAt: at } as never).where('id', '=', id).execute();
      const row = await db.selectFrom('adminium_memberships').select('declines').where('id', '=', id).executeTakeFirst();
      return row === undefined ? 0 : Number(row.declines);
    },

    /** Forgets the start address of every membership made before `before` (the breakers' window is over). Returns how many. */
    async clearStartAddresses(before: number): Promise<number> {
      const res = await db.updateTable('adminium_memberships').set({ startAddress: null }).where('startAddress', 'is not', null).where('createdAt', '<', before).executeTakeFirst();
      return affected(res.numUpdatedRows);
    },

    async get(id: string): Promise<Membership | null> {
      const row = await db.selectFrom('adminium_memberships').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : membershipOf(row as never);
    },

    /** The membership a sign-up was made for: the one thing a subscription is bound by. */
    async bySignup(provider: string, mode: 'test' | 'live', signupRef: string): Promise<Membership | null> {
      const row = await db.selectFrom('adminium_memberships').selectAll().where('provider', '=', provider).where('mode', '=', mode).where('signupRef', '=', signupRef).executeTakeFirst();
      return row === undefined ? null : membershipOf(row as never);
    },

    async bySubscription(provider: string, mode: 'test' | 'live', subscriptionRef: string): Promise<Membership | null> {
      const row = await db.selectFrom('adminium_memberships').selectAll().where('provider', '=', provider).where('mode', '=', mode).where('subscriptionRef', '=', subscriptionRef).executeTakeFirst();
      return row === undefined ? null : membershipOf(row as never);
    },

    /** The live membership a customer holds in a member table, or null. */
    async liveFor(name: MemberTableName, customerKey: string, planKey: string | null = null): Promise<Membership | null> {
      const row = await db.selectFrom('adminium_memberships').selectAll().where('liveSlot', '=', membershipSlot(name, customerKey, planKey)).executeTakeFirst();
      return row === undefined ? null : membershipOf(row as never);
    },

    /** Every membership of one member row, newest first: the live one and those it had before. */
    async forMember(name: MemberTableName, memberKey: string): Promise<Membership[]> {
      const rows = await ofTable(name).where('memberKey', '=', memberKey).orderBy('createdAt', 'desc').orderBy('id', 'desc').execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /** The memberships of many member rows, by member key, newest first: asked in one read of so many. */
    async forMembers(name: MemberTableName, memberKeys: readonly string[]): Promise<Map<string, Membership[]>> {
      const out = new Map<string, Membership[]>();
      for (let i = 0; i < memberKeys.length; i += 200) {
        const rows = await ofTable(name).where('memberKey', 'in', memberKeys.slice(i, i + 200)).orderBy('createdAt', 'desc').orderBy('id', 'desc').execute();
        for (const row of rows) {
          const one = membershipOf(row as never);
          out.set(one.memberKey!, [...(out.get(one.memberKey!) ?? []), one]);
        }
      }
      return out;
    },

    /**
     * The first access of each membership named, stamped once (wave 0231): never moved again, and never a move (no
     * version, no slot). Answers how many were stamped now.
     */
    async markFirstAccess(ids: readonly string[], at: number = Date.now()): Promise<number> {
      if (ids.length === 0) return 0;
      const res = await db.updateTable('adminium_memberships').set({ firstAccessAt: at }).where('id', 'in', [...ids]).where('firstAccessAt', 'is', null).executeTakeFirst();
      return Number(res.numUpdatedRows ?? 0);
    },

    /** Every membership of a customer in a member table, newest first. */
    async forCustomer(name: MemberTableName, customerKey: string): Promise<Membership[]> {
      const rows = await ofTable(name).where('customerKey', '=', customerKey).orderBy('createdAt', 'desc').orderBy('id', 'desc').execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /** Every membership a person pays for whose member is somebody else, newest first. */
    async forPayer(name: MemberTableName, payerKey: string): Promise<Membership[]> {
      const rows = await ofTable(name).where('payerKey', '=', payerKey).orderBy('createdAt', 'desc').orderBy('id', 'desc').execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /**
     * A move, if the membership is still at `version`: the new one, or null
     * when another writer moved it first (read again and decide again). An
     * `ended` status lets the slot go and stamps the end; nothing moves an
     * ended membership again.
     */
    async move(id: string, version: number, move: MembershipMove, at: number = Date.now()): Promise<Membership | null> {
      if (move.planKey !== undefined || move.memberKey !== undefined || move.nextPlanKey !== undefined) fits({ connectionId: '', appKey: '', membersTable: '' }, [move.planKey, move.memberKey, move.nextPlanKey]);
      fits({ connectionId: '', appKey: '', membersTable: '' }, [], [move.signupRef, move.subscriptionRef, move.customerRef, move.priceRef]);
      const ending = move.status === 'ended';
      const values = { ...moveColumns(meta, move), version: version + 1, updatedAt: at, ...(ending ? { liveSlot: null, endedAt: at } : {}) };
      const result = await db
        .updateTable('adminium_memberships')
        .set(values as never)
        .where('id', '=', id)
        .where('version', '=', version)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      if (affected(result.numUpdatedRows) === 0) return null;
      return repo.get(id);
    },

    /**
     * Marks a membership as needing a look, or takes the mark off (`reason` null): also one that has ended, which `move`
     * never changes. Null when another writer moved it first.
     */
    async setLook(id: string, version: number, reason: string | null, at: number = Date.now()): Promise<Membership | null> {
      const result = await db
        .updateTable('adminium_memberships')
        .set({ needsLook: writeBool(meta, reason !== null), needsLookReason: reason, version: version + 1, updatedAt: at } as never)
        .where('id', '=', id)
        .where('version', '=', version)
        .executeTakeFirst();
      return affected(result.numUpdatedRows) === 0 ? null : repo.get(id);
    },

    /**
     * An ended membership of a person who asked to be forgotten: its service refs emptied. False when there were none.
     * `keepSignup`: all but its sign-up's, whose page may still be paid.
     */
    async forgetEnded(id: string, at: number = Date.now(), keepSignup = false): Promise<boolean> {
      const row = await repo.get(id);
      if (row === null || row.endedAt === null || (row.customerRef === null && row.subscriptionRef === null && (keepSignup ? row.forgottenAt !== null : row.signupRef === null))) return false;
      const result = await db
        .updateTable('adminium_memberships')
        .set({ customerRef: null, subscriptionRef: null, ...(keepSignup ? {} : { signupRef: null }), startAddress: null, forgottenAt: row.forgottenAt ?? at, version: row.version + 1, updatedAt: at } as never)
        .where('id', '=', id)
        .where('version', '=', row.version)
        .where('endedAt', 'is not', null)
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /** How many live memberships are paid through one service, on every database: what removing its add-on asks. */
    async countLiveByProvider(provider: string): Promise<number> {
      const row = await db
        .selectFrom('adminium_memberships')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('way', '=', 'provider')
        .where('provider', '=', provider)
        .where('liveSlot', 'is not', null)
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** How many live memberships a member table has — or every table of an app, or only those paid through a service. */
    async countLive(scope: { connectionId: string; appKey: string; membersTable?: string; way?: MembershipWay; provider?: string }): Promise<number> {
      let query = db
        .selectFrom('adminium_memberships')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('connectionId', '=', scope.connectionId)
        .where('appKey', '=', scope.appKey)
        .where('liveSlot', 'is not', null);
      if (scope.membersTable !== undefined) query = query.where('membersTable', '=', scope.membersTable);
      if (scope.way !== undefined) query = query.where('way', '=', scope.way);
      if (scope.provider !== undefined) query = query.where('provider', '=', scope.provider);
      const row = await query.executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** How many live memberships are paid through a service, on any connection: the service may not be removed while one is. */
    async countLiveWith(provider: string): Promise<number> {
      const row = await db
        .selectFrom('adminium_memberships')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('provider', '=', provider)
        .where('way', '=', 'provider')
        .where('liveSlot', 'is not', null)
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /**
     * Live memberships in one mode counted by app: those needing a look (for
     * one reason, when given), or in one status. Counts only, never a member.
     */
    async countLiveByApp(mode: 'test' | 'live', which: { needsLookReason?: string | null; status?: MembershipStatus }): Promise<{ connectionId: string; appKey: string; provider: string | null; n: number }[]> {
      let query = db
        .selectFrom('adminium_memberships')
        .select(['connectionId', 'appKey', 'provider', (eb) => eb.fn.countAll<number | string | bigint>().as('n')])
        .where('mode', '=', mode)
        .where('liveSlot', 'is not', null);
      if (which.needsLookReason !== undefined) {
        query = query.where('needsLook', '=', writeBool(meta, true) as never);
        if (which.needsLookReason !== null) query = query.where('needsLookReason', '=', which.needsLookReason);
      }
      if (which.status !== undefined) query = query.where('status', '=', which.status);
      const rows = await query.groupBy(['connectionId', 'appKey', 'provider']).orderBy('connectionId').orderBy('appKey').execute();
      return rows.map((row) => ({ connectionId: String(row.connectionId), appKey: String(row.appKey), provider: row.provider === null ? null : String(row.provider), n: Number(row.n) }));
    },

    /** Events received since `since` about memberships that have ended: the service may still be charging for one. */
    async eventsOfEndedSince(since: number, limit = 50): Promise<{ provider: string; mode: 'test' | 'live'; membershipId: string }[]> {
      const rows = await db
        .selectFrom('adminium_membership_events as e')
        .innerJoin('adminium_memberships as m', 'm.id', 'e.membershipId')
        .select(['e.provider', 'e.mode', 'e.membershipId'])
        .distinct()
        .where('m.status', '=', 'ended')
        .where('e.receivedAt', '>=', since)
        .where('e.receivedAt', '>', (eb) => eb.ref('m.updatedAt'))
        .limit(limit)
        .execute();
      return rows.map((row) => ({ provider: String(row.provider), mode: row.mode === 'live' ? 'live' : 'test', membershipId: String(row.membershipId) }));
    },

    /** Live memberships of a service and mode whose renewal fell between two times: renewals that were due then. */
    async countRenewedBetween(provider: string, mode: 'test' | 'live', from: number, to: number): Promise<number> {
      const row = await db
        .selectFrom('adminium_memberships')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('provider', '=', provider)
        .where('mode', '=', mode)
        .where('liveSlot', 'is not', null)
        .where('renewsOn', '>=', from)
        .where('renewsOn', '<', to)
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** Live memberships, a page at a time by id: what the integrity check walks. */
    async livePage(after: string | null, limit = 200, connectionId: string | null = null): Promise<Membership[]> {
      let query = db.selectFrom('adminium_memberships').selectAll().where('liveSlot', 'is not', null);
      if (connectionId !== null) query = query.where('connectionId', '=', connectionId);
      if (after !== null) query = query.where('id', '>', after);
      const rows = await query.orderBy('id', 'asc').limit(limit).execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /**
     * How many of a member table's memberships stand in each status, and how
     * many need a look: Studio's card. `ending`: those marked to end at their
     * period's end whose status does not say so already (not `cancelling`,
     * not `ended`), so each is counted once beside the `cancelling` ones.
     */
    async countsOf(name: MemberTableName): Promise<{ byStatus: Partial<Record<MembershipStatus, number>>; needsLook: number; pausing: number; ending: number; signupsOpen: number }> {
      const scoped = () => db.selectFrom('adminium_memberships').where('connectionId', '=', name.connectionId).where('appKey', '=', name.appKey).where('membersTable', '=', name.membersTable);
      const rows = await scoped().select(['status']).select((eb) => eb.fn.countAll<number>().as('n')).groupBy('status').execute();
      const byStatus: Partial<Record<MembershipStatus, number>> = {};
      for (const row of rows) byStatus[row.status as MembershipStatus] = Number(row.n);
      const one = async (narrow: (q: ReturnType<typeof scoped>) => ReturnType<typeof scoped>) => Number((await narrow(scoped()).select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
      return {
        byStatus,
        needsLook: await one((q) => q.where('needsLook', '=', writeBool(meta, true) as never)),
        pausing: await one((q) => q.where('pauseFrom', 'is not', null).where('status', '!=', 'paused')),
        ending: await one((q) => q.where('cancelAtPeriodEnd', '=', writeBool(meta, true) as never).where('status', 'not in', ['ended', 'cancelling'])),
        signupsOpen: await one((q) => q.where('signupRef', 'is not', null).where('subscriptionRef', 'is', null).where('status', '!=', 'ended')),
      };
    },

    /** A member table's memberships, newest first, a page at a time; narrowed to some statuses or to those needing a look. */
    async ofTable(name: MemberTableName, query: { statuses?: readonly MembershipStatus[]; needsLook?: boolean; before?: string | null; limit?: number } = {}): Promise<Membership[]> {
      let q = db.selectFrom('adminium_memberships').selectAll().where('connectionId', '=', name.connectionId).where('appKey', '=', name.appKey).where('membersTable', '=', name.membersTable);
      if (query.statuses !== undefined && query.statuses.length > 0) q = q.where('status', 'in', [...query.statuses]);
      if (query.needsLook === true) q = q.where('needsLook', '=', writeBool(meta, true) as never);
      if (query.before != null) q = q.where('id', '<', query.before);
      const rows = await q.orderBy('id', 'desc').limit(Math.min(200, query.limit ?? 50)).execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /** Each service and mode some live membership is paid through: what the sweep visits. */
    async servicesInUse(): Promise<{ provider: string; mode: 'test' | 'live' }[]> {
      const rows = await db
        .selectFrom('adminium_memberships')
        .select(['provider', 'mode'])
        .distinct()
        .where('way', '=', 'provider')
        .where('provider', 'is not', null)
        .where('liveSlot', 'is not', null)
        .execute();
      return rows.map((row) => ({ provider: String(row.provider), mode: row.mode === 'live' ? 'live' : 'test' }));
    },

    /** Live memberships paid through a service and mode, counted: all of them, or only those in `statuses`. */
    async countLiveOf(provider: string, mode: 'test' | 'live', statuses?: readonly MembershipStatus[]): Promise<number> {
      if (statuses !== undefined && statuses.length === 0) return 0;
      let query = db
        .selectFrom('adminium_memberships')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('provider', '=', provider)
        .where('mode', '=', mode)
        .where('way', '=', 'provider')
        .where('liveSlot', 'is not', null);
      if (statuses !== undefined) query = query.where('status', 'in', [...statuses]);
      const row = await query.executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /**
     * Live memberships of a service and mode to ask about again: those in
     * `statuses`, and (when `renewedBefore` is given) those whose renewal
     * passed before it with nothing read since. Oldest move first.
     */
    async toAskAgain(provider: string, mode: 'test' | 'live', ask: { statuses: readonly MembershipStatus[]; renewedBefore: number | null }, limit = 500): Promise<Membership[]> {
      if (ask.statuses.length === 0 && ask.renewedBefore === null) return [];
      const rows = await db
        .selectFrom('adminium_memberships')
        .selectAll()
        .where('provider', '=', provider)
        .where('mode', '=', mode)
        .where('way', '=', 'provider')
        .where('liveSlot', 'is not', null)
        .where((eb) => {
          const either = [];
          if (ask.statuses.length > 0) either.push(eb('status', 'in', [...ask.statuses]));
          if (ask.renewedBefore !== null) either.push(eb.and([eb('renewsOn', 'is not', null), eb('renewsOn', '<', ask.renewedBefore)]));
          return eb.or(either);
        })
        .orderBy('updatedAt', 'asc')
        .orderBy('id', 'asc')
        .limit(limit)
        .execute();
      return rows.map((row) => membershipOf(row as never));
    },

    // ─── Periods ─────────────────────────────────────────────────────────

    /** A period added to a membership. A service's invoice is kept once: the same ref answers the period already kept. */
    async addPeriod(input: Omit<MembershipPeriod, 'id' | 'createdAt' | 'updatedAt' | 'recordedKey' | 'failureMessage' | 'disputedAt' | 'endRefund' | 'endRefundAt'>, at: number = Date.now()): Promise<MembershipPeriod> {
      fits({ connectionId: '', appKey: '', membersTable: '' }, [input.periodKey], [input.providerRef]);
      const id = newId('mbp');
      try {
        await db
          .insertInto('adminium_membership_periods')
          .values({ id, ...input, recordedKey: null, failureMessage: null, disputedAt: null, createdAt: at, updatedAt: at })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error) || input.providerRef === null) throw error;
        const kept = await db.selectFrom('adminium_membership_periods').selectAll().where('membershipId', '=', input.membershipId).where('providerRef', '=', input.providerRef).executeTakeFirst();
        if (kept === undefined) throw error;
        return periodOf(kept as never);
      }
      return (await repo.period(id))!;
    },

    async period(id: string): Promise<MembershipPeriod | null> {
      const row = await db.selectFrom('adminium_membership_periods').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : periodOf(row as never);
    },

    async periodByRef(membershipId: string, providerRef: string): Promise<MembershipPeriod | null> {
      const row = await db.selectFrom('adminium_membership_periods').selectAll().where('membershipId', '=', membershipId).where('providerRef', '=', providerRef).executeTakeFirst();
      return row === undefined ? null : periodOf(row as never);
    },

    /** The period a payment attempt pays, or null. */
    async periodByAttempt(attemptId: string): Promise<MembershipPeriod | null> {
      const row = await db.selectFrom('adminium_membership_periods').selectAll().where('attemptId', '=', attemptId).executeTakeFirst();
      return row === undefined ? null : periodOf(row as never);
    },

    /** A membership's periods, oldest first. */
    /** The periods mirrored to an app row of this key (in any periods table: the caller picks its own). */
    async periodsByKey(periodKey: string): Promise<MembershipPeriod[]> {
      const rows = await db.selectFrom('adminium_membership_periods').selectAll().where('periodKey', '=', periodKey).orderBy('createdAt', 'asc').limit(50).execute();
      return rows.map((row) => periodOf(row as never));
    },

    async periodsOf(membershipId: string): Promise<MembershipPeriod[]> {
      const rows = await db.selectFrom('adminium_membership_periods').selectAll().where('membershipId', '=', membershipId).orderBy('startsAt', 'asc').orderBy('id', 'asc').execute();
      return rows.map((row) => periodOf(row as never));
    },

    /** A period moved, if it still stands in one of `from`: false when it moved already. */
    async movePeriod(id: string, from: readonly MembershipPeriodState[], move: Partial<Pick<MembershipPeriod, 'state' | 'amount' | 'attemptId' | 'periodKey' | 'recordedKey' | 'endsAt' | 'failureMessage' | 'disputedAt'>>, at: number = Date.now()): Promise<boolean> {
      if (from.length === 0) return false;
      const result = await db
        .updateTable('adminium_membership_periods')
        .set({ ...move, updatedAt: at } as never)
        .where('id', '=', id)
        .where('state', 'in', [...from])
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    // ─── Prices ──────────────────────────────────────────────────────────

    /** The price kept for a set of terms, or null: the same terms are never made twice. */
    async priceFor(terms: MembershipPriceTerms): Promise<MembershipPrice | null> {
      const row = await db.selectFrom('adminium_membership_prices').selectAll().where('provider', '=', terms.provider).where('mode', '=', terms.mode).where('termsHash', '=', membershipTermsHash(terms)).executeTakeFirst();
      return row === undefined ? null : priceOf(row as never);
    },

    async price(id: string): Promise<MembershipPrice | null> {
      const row = await db.selectFrom('adminium_membership_prices').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : priceOf(row as never);
    },

    /** The price made last for a plan at a service, in one currency, or null. */
    async latestPrice(of: Pick<MembershipPriceTerms, 'connectionId' | 'appKey' | 'provider' | 'mode' | 'planKey' | 'currency'>): Promise<MembershipPrice | null> {
      const row = await db
        .selectFrom('adminium_membership_prices')
        .selectAll()
        .where('provider', '=', of.provider)
        .where('mode', '=', of.mode)
        .where('connectionId', '=', of.connectionId)
        .where('appKey', '=', of.appKey)
        .where('planKey', '=', of.planKey)
        .where('currency', '=', of.currency)
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirst();
      return row === undefined ? null : priceOf(row as never);
    },

    /** The price kept for a service's own ref, or null: one the engine never made. */
    async priceByRef(provider: string, mode: 'test' | 'live', priceRef: string): Promise<MembershipPrice | null> {
      const row = await db.selectFrom('adminium_membership_prices').selectAll().where('provider', '=', provider).where('mode', '=', mode).where('priceRef', '=', priceRef).executeTakeFirst();
      return row === undefined ? null : priceOf(row as never);
    },

    /** A price kept for its terms. Two writers making the same terms keep the first; both answer it. */
    async keepPrice(terms: MembershipPriceTerms, made: { productRef: string; priceRef: string; cyclesEnforced: boolean }, at: number = Date.now()): Promise<MembershipPrice> {
      fits({ connectionId: terms.connectionId, appKey: terms.appKey, membersTable: '' }, [terms.productKey, terms.planKey], [made.productRef, made.priceRef]);
      try {
        await db
          .insertInto('adminium_membership_prices')
          .values({
            id: newId('mpr'),
            ...terms,
            termsHash: membershipTermsHash(terms),
            productRef: made.productRef,
            priceRef: made.priceRef,
            cyclesEnforced: writeBool(meta, made.cyclesEnforced),
            createdAt: at,
          })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      const kept = await repo.priceFor(terms);
      if (kept === null) throw new Error('A price for these terms was neither kept nor found.');
      return kept;
    },

    // ─── Events ──────────────────────────────────────────────────────────

    /** An event kept, once per service and mode: null when it was kept already (a delivery sent again). */
    async keepEvent(input: { provider: string; mode: 'test' | 'live'; eventId: string; type: string; membershipId: string | null; body: unknown }, at: number = Date.now()): Promise<MembershipEvent | null> {
      fits({ connectionId: '', appKey: '', membersTable: '' }, [], [input.eventId]);
      const id = newId('mbe');
      try {
        await db
          .insertInto('adminium_membership_events')
          .values({ id, provider: input.provider, mode: input.mode, eventId: input.eventId, type: input.type.slice(0, 120), membershipId: input.membershipId, body: packJson(input.body), receivedAt: at, processedAt: null, tries: 0, nextTryAt: at, lastError: null })
          .execute();
      } catch (error) {
        if (isDuplicateKeyError(error)) return null;
        throw error;
      }
      return repo.event(id);
    },

    async event(id: string): Promise<MembershipEvent | null> {
      const row = await db.selectFrom('adminium_membership_events').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : eventOf(row as never);
    },

    /** An event done with. */
    async eventDone(id: string, membershipId: string | null, at: number = Date.now()): Promise<void> {
      await db.updateTable('adminium_membership_events').set({ processedAt: at, nextTryAt: null, lastError: null, membershipId }).where('id', '=', id).execute();
    },

    /**
     * Every event of a membership received by `upTo`, done with: its settle read
     * the service after they came. One received later waits for the next settle.
     */
    async eventsDoneFor(membershipId: string, upTo: number, at: number = Date.now()): Promise<number> {
      const result = await db
        .updateTable('adminium_membership_events')
        .set({ processedAt: at, nextTryAt: null, lastError: null })
        .where('membershipId', '=', membershipId)
        .where('processedAt', 'is', null)
        .where('receivedAt', '<=', upTo)
        .executeTakeFirst();
      return affected(result.numUpdatedRows);
    },

    /** An event that could not be done yet: tried again at `nextTryAt` (null: never again, a person must look). */
    async eventFailed(id: string, error: string, nextTryAt: number | null): Promise<void> {
      const row = await db.selectFrom('adminium_membership_events').select('tries').where('id', '=', id).executeTakeFirst();
      if (row === undefined) return;
      await db
        .updateTable('adminium_membership_events')
        .set({ tries: Number(row.tries) + 1, nextTryAt, lastError: error.slice(0, 500) })
        .where('id', '=', id)
        .execute();
    },

    /** Events due to be tried again, oldest first. */
    async eventsDue(at: number, limit = 50): Promise<MembershipEvent[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_membership_events',
        db
          .selectFrom('adminium_membership_events')
          .select('id')
          .where('processedAt', 'is', null)
          .where('nextTryAt', 'is not', null)
          .where('nextTryAt', '<=', at)
          .orderBy('nextTryAt', 'asc')
          .orderBy('id', 'asc')
          .limit(limit),
      );
      return rows.map((row) => eventOf(row as never));
    },

    /** How many events wait on a person: tried and given up. */
    async countStuckEvents(): Promise<number> {
      const row = await db
        .selectFrom('adminium_membership_events')
        .select((eb) => eb.fn.countAll<number | string | bigint>().as('n'))
        .where('processedAt', 'is', null)
        .where('nextTryAt', 'is', null)
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    // ─── Settings ────────────────────────────────────────────────────────

    async settingsFor(name: MemberTableName): Promise<MembershipSettings | null> {
      const row = await db
        .selectFrom('adminium_membership_settings')
        .selectAll()
        .where('connectionId', '=', name.connectionId)
        .where('appKey', '=', name.appKey)
        .where('membersTable', '=', name.membersTable)
        .executeTakeFirst();
      return row === undefined ? null : settingsOf(row as never);
    },

    /** An app's member tables on a connection, each with its settings. */
    async settingsOfApp(connectionId: string, appKey: string): Promise<MembershipSettings[]> {
      const rows = await db.selectFrom('adminium_membership_settings').selectAll().where('connectionId', '=', connectionId).where('appKey', '=', appKey).orderBy('membersTable', 'asc').execute();
      return rows.map((row) => settingsOf(row as never));
    },

    /** The connections some member table is on: what the daily job visits. */
    async connectionsWithSettings(): Promise<string[]> {
      const rows = await db.selectFrom('adminium_membership_settings').select('connectionId').distinct().orderBy('connectionId', 'asc').execute();
      return rows.map((row) => row.connectionId);
    },

    /** Every member table on a connection. */
    async settingsOfConnection(connectionId: string): Promise<MembershipSettings[]> {
      const rows = await db.selectFrom('adminium_membership_settings').selectAll().where('connectionId', '=', connectionId).orderBy('appKey', 'asc').orderBy('membersTable', 'asc').execute();
      return rows.map((row) => settingsOf(row as never));
    },

    /**
     * A member table's settings as an install or update leaves them: made
     * switched off, with no rule and the ways the app offers; an existing row
     * keeps every choice a person made and takes the app's new mapping.
     */
    async installSettings(name: MemberTableName, mapping: unknown, ways: readonly MembershipWay[], at: number = Date.now()): Promise<MembershipSettings> {
      fits(name, []);
      const existing = await repo.settingsFor(name);
      if (existing !== null) {
        await db
          .updateTable('adminium_membership_settings')
          .set({ mapping: packJson(mapping), version: existing.version + 1, updatedAt: at })
          .where('id', '=', existing.id)
          .execute();
        return (await repo.settingsFor(name))!;
      }
      try {
        await db
          .insertInto('adminium_membership_settings')
          .values({
            id: newId('mst'),
            connectionId: name.connectionId,
            appKey: name.appKey,
            membersTable: name.membersTable,
            mapping: packJson(mapping),
            enabled: writeBool(meta, false),
            upgradesAtOnce: writeBool(meta, false),
            trialsOn: writeBool(meta, false),
            trialsNeedCard: writeBool(meta, true),
            trialCredits: writeBool(meta, false),
            failedRule: null,
            graceDays: null,
            linkGraceDays: null,
            renewDaysBefore: null,
            ways: ways.filter((way) => MEMBERSHIP_WAYS.includes(way)).join(','),
            version: 1,
            updatedBy: null,
            createdAt: at,
            updatedAt: at,
          })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      return (await repo.settingsFor(name))!;
    },

    /** A person's change of the settings, if they are still at `version`: null when another change came first. */
    async changeSettings(id: string, version: number, change: MembershipSettingsChange, by: string | null, at: number = Date.now()): Promise<MembershipSettings | null> {
      const values: Record<string, unknown> = { version: version + 1, updatedAt: at, updatedBy: by };
      for (const [key, value] of Object.entries(change)) {
        if (value === undefined) continue;
        if (key === 'ways') values[key] = (value as MembershipWay[]).filter((way) => MEMBERSHIP_WAYS.includes(way)).join(',');
        else values[key] = typeof value === 'boolean' ? writeBool(meta, value) : value;
      }
      const result = await db.updateTable('adminium_membership_settings').set(values as never).where('id', '=', id).where('version', '=', version).executeTakeFirst();
      if (affected(result.numUpdatedRows) === 0) return null;
      const row = await db.selectFrom('adminium_membership_settings').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : settingsOf(row as never);
    },

    /** A member table's settings dropped (its app uninstalled, or its word removed). Answers whether one went. */
    async dropSettings(name: MemberTableName): Promise<boolean> {
      const result = await db
        .deleteFrom('adminium_membership_settings')
        .where('connectionId', '=', name.connectionId)
        .where('appKey', '=', name.appKey)
        .where('membersTable', '=', name.membersTable)
        .executeTakeFirst();
      return affected(result.numDeletedRows) > 0;
    },

    // ─── Trials ──────────────────────────────────────────────────────────

    async hadTrial(connectionId: string, appKey: string, addressHash: string): Promise<boolean> {
      const row = await db.selectFrom('adminium_trial_history').select('id').where('connectionId', '=', connectionId).where('appKey', '=', appKey).where('addressHash', '=', addressHash).executeTakeFirst();
      return row !== undefined;
    },

    /** A trial noted for an address: false when it had one already. */
    async noteTrial(connectionId: string, appKey: string, addressHash: string, at: number = Date.now()): Promise<boolean> {
      try {
        await db.insertInto('adminium_trial_history').values({ id: newId('trh'), connectionId, appKey, addressHash, createdAt: at }).execute();
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) return false;
        throw error;
      }
    },

    // ─── Notices the law asks for (wave 0232) ───────────────────────────────

    /** Whether a notice about this moment went to the membership's member. */
    async noticeSent(membershipId: string, kind: MembershipNoticeKind, about: number): Promise<boolean> {
      const row = await db.selectFrom('adminium_membership_notices').select('id').where('membershipId', '=', membershipId).where('kind', '=', kind).where('about', '=', about).executeTakeFirst();
      return row !== undefined;
    },

    /** When the notice about this moment was taken, or null. */
    async noticeAt(membershipId: string, kind: MembershipNoticeKind, about: number): Promise<number | null> {
      const row = await db.selectFrom('adminium_membership_notices').select('sentAt').where('membershipId', '=', membershipId).where('kind', '=', kind).where('about', '=', about).executeTakeFirst();
      return row === undefined ? null : Number(row.sentAt);
    },

    /** Says a notice again, at a later moment: false when another run said it first. */
    async noticeAgain(membershipId: string, kind: MembershipNoticeKind, about: number, from: number, at: number): Promise<boolean> {
      const res = await db.updateTable('adminium_membership_notices').set({ sentAt: at }).where('membershipId', '=', membershipId).where('kind', '=', kind).where('about', '=', about).where('sentAt', '=', from).executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /** A notice taken to send: false when it was taken before (the unique key is the once). */
    async takeNotice(membershipId: string, kind: MembershipNoticeKind, about: number, at: number = Date.now()): Promise<boolean> {
      try {
        await db.insertInto('adminium_membership_notices').values({ id: newId('mbn'), membershipId, kind, about, sentAt: at }).execute();
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) return false;
        throw error;
      }
    },

    /** A notice taken but not sent after all (no mail could be queued): given back, so the next run tries again. */
    async giveBackNotice(membershipId: string, kind: MembershipNoticeKind, about: number): Promise<void> {
      await db.deleteFrom('adminium_membership_notices').where('membershipId', '=', membershipId).where('kind', '=', kind).where('about', '=', about).execute();
    },

    // ─── Cancel requests for a serious reason (wave 0235) ────────────────────

    /** An extraordinary cancel recorded, open until the owner decides. */
    async addCancelRequest(
      input: Pick<MembershipCancelRequest, 'membershipId' | 'connectionId' | 'appKey' | 'membersTable' | 'source' | 'reason' | 'address' | 'locale' | 'receivedAt' | 'wishedOn' | 'fallbackAt'>,
      at: number = Date.now(),
    ): Promise<MembershipCancelRequest> {
      const id = newId('mcq');
      await db
        .insertInto('adminium_membership_cancel_requests')
        .values({ id, ...input, state: 'open', endsAt: null, refund: null, note: null, decidedBy: null, decidedAt: null, doneAt: null, version: 1, createdAt: at, updatedAt: at })
        .execute();
      return (await repo.cancelRequest(id))!;
    },

    async cancelRequest(id: string): Promise<MembershipCancelRequest | null> {
      const row = await db.selectFrom('adminium_membership_cancel_requests').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : requestOf(row as never);
    },

    /** A member table's requests, newest first: the open ones, or the decided ones. */
    async cancelRequestsOf(name: MemberTableName, query: { open: boolean; limit?: number }): Promise<MembershipCancelRequest[]> {
      let q = db.selectFrom('adminium_membership_cancel_requests').selectAll().where('connectionId', '=', name.connectionId).where('appKey', '=', name.appKey).where('membersTable', '=', name.membersTable);
      q = query.open ? q.where('state', '=', 'open') : q.where('state', '<>', 'open');
      const rows = await q.orderBy('receivedAt', 'desc').orderBy('id', 'desc').limit(query.limit ?? 50).execute();
      return rows.map((row) => requestOf(row as never));
    },

    /** How many requests of a member table wait for a decision. */
    async countOpenRequests(name: MemberTableName): Promise<number> {
      const row = await db
        .selectFrom('adminium_membership_cancel_requests')
        .select((eb) => eb.fn.countAll().as('n'))
        .where('connectionId', '=', name.connectionId)
        .where('appKey', '=', name.appKey)
        .where('membersTable', '=', name.membersTable)
        .where('state', '=', 'open')
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** A membership's requests, newest first. */
    async cancelRequestsFor(membershipId: string): Promise<MembershipCancelRequest[]> {
      const rows = await db.selectFrom('adminium_membership_cancel_requests').selectAll().where('membershipId', '=', membershipId).orderBy('receivedAt', 'desc').orderBy('id', 'desc').limit(20).execute();
      return rows.map((row) => requestOf(row as never));
    },

    /** The owner's decision, compare-and-set on the version: null when another decided first. */
    async decideRequest(id: string, version: number, decision: Pick<MembershipCancelRequest, 'state' | 'endsAt' | 'refund' | 'note' | 'decidedBy'> & { doneAt?: number | null }, at: number = Date.now()): Promise<MembershipCancelRequest | null> {
      const result = await db
        .updateTable('adminium_membership_cancel_requests')
        .set({ ...decision, decidedAt: at, version: version + 1, updatedAt: at })
        .where('id', '=', id)
        .where('version', '=', version)
        .where('state', '=', 'open')
        .executeTakeFirst();
      if (affected(result.numUpdatedRows) === 0) return null;
      return repo.cancelRequest(id);
    },

    /** Accepted ends whose day has come, on a connection: carried out by the hourly run. */
    async requestsDue(connectionId: string, at: number, limit = 100): Promise<MembershipCancelRequest[]> {
      const rows = await db
        .selectFrom('adminium_membership_cancel_requests')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('state', '=', 'accepted')
        .where('doneAt', 'is', null)
        .where('endsAt', '<=', at)
        .orderBy('endsAt')
        .limit(limit)
        .execute();
      return rows.map((row) => requestOf(row as never));
    },

    /** Requests whose app row does not say yet what they are: open ones with no row, decided ones whose row still reads open. */
    async requestsToTell(connectionId: string, limit = 200): Promise<MembershipCancelRequest[]> {
      const rows = await db
        .selectFrom('adminium_membership_cancel_requests')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where((eb) => eb.or([eb.and([eb('state', '=', 'open'), eb('rowState', 'is', null)]), eb.and([eb('state', '<>', 'open'), eb('rowState', '=', 'open')])]))
        .orderBy('receivedAt', 'desc')
        .orderBy('id', 'desc')
        .limit(limit)
        .execute();
      return rows.map((row) => requestOf(row as never));
    },

    /** The app's row of a request, and what it now says. Never the request's own version: its decision is not touched. */
    async requestTold(id: string, rowKey: string, rowState: 'open' | 'decided'): Promise<boolean> {
      const result = await db.updateTable('adminium_membership_cancel_requests').set({ rowKey, rowState }).where('id', '=', id).executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /** An accepted end carried out: once. */
    async requestDone(id: string, at: number = Date.now()): Promise<boolean> {
      const result = await db.updateTable('adminium_membership_cancel_requests').set({ doneAt: at, updatedAt: at }).where('id', '=', id).where('doneAt', 'is', null).executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    // ─── Price offers (wave 0235) ───────────────────────────────────────────

    /** A dearer price offered: an offer still open on the membership is closed by it. */
    async offerPrice(input: Pick<MembershipPriceOffer, 'membershipId' | 'amount' | 'previous' | 'currency' | 'movesFrom' | 'offeredBy'>, at: number = Date.now()): Promise<MembershipPriceOffer> {
      await db.updateTable('adminium_membership_price_offers').set({ closedAt: at }).where('membershipId', '=', input.membershipId).where('closedAt', 'is', null).where('acceptedAt', 'is', null).execute();
      const id = newId('mpf');
      await db.insertInto('adminium_membership_price_offers').values({ id, ...input, offeredAt: at, acceptedAt: null, closedAt: null }).execute();
      return (await repo.priceOffer(id))!;
    },

    async priceOffer(id: string): Promise<MembershipPriceOffer | null> {
      const row = await db.selectFrom('adminium_membership_price_offers').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : offerOf(row as never);
    },

    /** A membership's newest offer not taken back: open, or accepted. */
    async latestOffer(membershipId: string): Promise<MembershipPriceOffer | null> {
      const row = await db.selectFrom('adminium_membership_price_offers').selectAll().where('membershipId', '=', membershipId).where('closedAt', 'is', null).orderBy('offeredAt', 'desc').orderBy('id', 'desc').limit(1).executeTakeFirst();
      return row === undefined ? null : offerOf(row as never);
    },

    /**
     * The newest offer of each membership of a member table, not taken back: open, or accepted. By plan when one is
     * named; the newest first, a page at a time (`after`: the last of the page before).
     */
    async offersOf(name: MemberTableName, query: { planKey?: string | undefined; after?: { offeredAt: number; id: string } | undefined; limit: number }): Promise<{ offer: MembershipPriceOffer; membership: Membership }[]> {
      let q = db
        .selectFrom('adminium_membership_price_offers as o')
        .innerJoin('adminium_memberships as m', 'm.id', 'o.membershipId')
        .select(['o.id as offerId', 'm.id as memberId'])
        .where('m.connectionId', '=', name.connectionId)
        .where('m.appKey', '=', name.appKey)
        .where('m.membersTable', '=', name.membersTable)
        .where('o.closedAt', 'is', null)
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom('adminium_membership_price_offers as n')
                .select('n.id')
                .whereRef('n.membershipId', '=', 'o.membershipId')
                .where('n.closedAt', 'is', null)
                .where((later) => later.or([later('n.offeredAt', '>', later.ref('o.offeredAt')), later.and([later('n.offeredAt', '=', later.ref('o.offeredAt')), later('n.id', '>', later.ref('o.id'))])])),
            ),
          ),
        );
      if (query.planKey !== undefined) q = q.where('m.planKey', '=', query.planKey);
      const { after } = query;
      if (after !== undefined) q = q.where((eb) => eb.or([eb('o.offeredAt', '<', after.offeredAt), eb.and([eb('o.offeredAt', '=', after.offeredAt), eb('o.id', '<', after.id)])]));
      const page = await q.orderBy('o.offeredAt', 'desc').orderBy('o.id', 'desc').limit(query.limit).execute();
      const out: { offer: MembershipPriceOffer; membership: Membership }[] = [];
      for (const one of page) {
        const offer = await repo.priceOffer(one.offerId);
        const membership = await repo.get(one.memberId);
        if (offer !== null && membership !== null) out.push({ offer, membership });
      }
      return out;
    },

    /** The member's yes: once, while the offer is open. */
    async acceptOffer(id: string, at: number = Date.now()): Promise<boolean> {
      const result = await db.updateTable('adminium_membership_price_offers').set({ acceptedAt: at }).where('id', '=', id).where('acceptedAt', 'is', null).where('closedAt', 'is', null).executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /** An offer taken back (staff moved the price again, or back). */
    async closeOffers(membershipId: string, at: number = Date.now()): Promise<number> {
      const result = await db.updateTable('adminium_membership_price_offers').set({ closedAt: at }).where('membershipId', '=', membershipId).where('closedAt', 'is', null).where('acceptedAt', 'is', null).executeTakeFirst();
      return affected(result.numUpdatedRows);
    },

    // ─── Pauses a member makes (wave 0242) ──────────────────────────────────

    /** A pause asked for. Null while the membership has one open already: two asked at once are never both kept. */
    async addPause(input: Pick<MembershipPause, 'membershipId' | 'connectionId' | 'periods' | 'fromAt' | 'untilAt' | 'movesTerm' | 'fee' | 'currency'> & { state: 'unpaid' | 'booked' }, at: number = Date.now()): Promise<MembershipPause | null> {
      const id = newId('mps');
      try {
        await db
          .insertInto('adminium_membership_pauses')
          .values({ id, ...input, movesTerm: writeBool(meta, input.movesTerm), pauseKey: null, attemptId: null, openSlot: input.membershipId, toldAt: null, tries: 0, nextTryAt: null, createdAt: at, updatedAt: at, endedAt: null })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        return null;
      }
      return repo.pause(id);
    },

    async pause(id: string): Promise<MembershipPause | null> {
      const row = await db.selectFrom('adminium_membership_pauses').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : pauseOf(row as never);
    },

    /** A membership's pauses, newest first. */
    async pausesOf(membershipId: string): Promise<MembershipPause[]> {
      const rows = await db.selectFrom('adminium_membership_pauses').selectAll().where('membershipId', '=', membershipId).orderBy('fromAt', 'desc').orderBy('id', 'desc').execute();
      return rows.map((row) => pauseOf(row as never));
    },

    /** The pause shown by an app's row of this key (in any app's table: the caller picks its own). */
    async pausesByKey(connectionId: string, pauseKey: string): Promise<MembershipPause[]> {
      const rows = await db.selectFrom('adminium_membership_pauses').selectAll().where('connectionId', '=', connectionId).where('pauseKey', '=', pauseKey).limit(50).execute();
      return rows.map((row) => pauseOf(row as never));
    },

    /** What the hourly run looks at on a connection: every open pause, and every declined resume to try again. */
    async pausesToStep(connectionId: string, limit = 1000): Promise<MembershipPause[]> {
      const rows = await db
        .selectFrom('adminium_membership_pauses')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where((eb) => eb.or([eb('state', 'in', ['unpaid', 'booked', 'running']), eb('nextTryAt', 'is not', null)]))
        .orderBy('updatedAt', 'asc')
        .orderBy('id', 'asc')
        .limit(limit)
        .execute();
      return rows.map((row) => pauseOf(row as never));
    },

    /** The pauses dropped since `since` and before `before` whose fee was paid online: each was to be given back. */
    async pausesDropped(connectionId: string, since: number, before: number, limit = 1000): Promise<MembershipPause[]> {
      const rows = await db
        .selectFrom('adminium_membership_pauses')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('state', '=', 'dropped')
        .where('attemptId', 'is not', null)
        .where('endedAt', '>=', since)
        .where('endedAt', '<', before)
        .orderBy('endedAt', 'desc')
        .limit(limit)
        .execute();
      return rows.map((row) => pauseOf(row as never));
    },

    /** A pause moved, if it still stands in one of `from`: false when it moved already. Over or dropped, its slot is let go. */
    async movePause(id: string, from: readonly MembershipPauseState[], move: Partial<Pick<MembershipPause, 'state' | 'pauseKey' | 'fromAt' | 'untilAt' | 'attemptId' | 'toldAt' | 'tries' | 'nextTryAt' | 'endedAt'>>, at: number = Date.now()): Promise<boolean> {
      if (from.length === 0) return false;
      const closed = move.state === 'over' || move.state === 'dropped';
      const result = await db
        .updateTable('adminium_membership_pauses')
        .set({ ...move, ...(closed ? { openSlot: null, endedAt: move.endedAt ?? at } : {}), updatedAt: at } as never)
        .where('id', '=', id)
        .where('state', 'in', [...from])
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /**
     * The memberships withdrawn from, ended by a notice or turned away since `since` on a connection, with a charge at a
     * service still on its way, or turned away with none on record: only those are asked about again, oldest first, so
     * no number of others hides one.
     */
    async withdrawnSince(connectionId: string, since: number, limit = 1000): Promise<Membership[]> {
      const rows = await db
        .selectFrom('adminium_memberships')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('withdrawal', 'is not', null)
        .where('endedAt', '>=', since)
        .where((eb) => {
          const periods = eb.selectFrom('adminium_membership_periods').select('adminium_membership_periods.id').whereRef('adminium_membership_periods.membershipId', '=', 'adminium_memberships.id');
          return eb.or([
            eb.exists(periods.where('adminium_membership_periods.state', '=', 'due').where('adminium_membership_periods.providerRef', 'is not', null)),
            // Withdrawn from after its end, which had closed what was due: a debit on its way then may still come.
            eb.and([eb('withdrawnAt', '>', eb.ref('endedAt')), eb.exists(periods.where('adminium_membership_periods.state', '=', 'void').where('adminium_membership_periods.attemptId', 'is', null).where('adminium_membership_periods.providerRef', 'is not', null))]),
            // Turned away before its charge was written down.
            eb.and([eb('withdrawal', '=', 'refused'), eb('way', '=', 'provider'), eb.not(eb.exists(periods))]),
          ]);
        })
        .orderBy('endedAt')
        .limit(limit)
        .execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /**
     * What staff give back of a period's charge as they end its membership (null: nothing), while that still runs. False
     * once it has ended: what was written then stands. Written again, it keeps the moment it was written first.
     */
    async setEndRefund(periodId: string, amount: string | null, at: number = Date.now()): Promise<boolean> {
      const result = await db
        .updateTable('adminium_membership_periods')
        .set((eb) => ({ endRefund: amount, endRefundAt: amount === null ? null : eb.fn.coalesce('endRefundAt', eb.val(at)), updatedAt: at }) as never)
        .where('id', '=', periodId)
        .where((eb) => eb.exists(eb.selectFrom('adminium_memberships').select('adminium_memberships.id').whereRef('adminium_memberships.id', '=', 'adminium_membership_periods.membershipId').where('adminium_memberships.endedAt', 'is', null)))
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /** The same for a membership that has ended with `was` given back (null: nothing), once: a refund decided on afterwards, or promised for more before. */
    async addEndRefund(periodId: string, amount: string, at: number = Date.now(), was: string | null = null): Promise<boolean> {
      const result = await db
        .updateTable('adminium_membership_periods')
        .set({ endRefund: amount, updatedAt: at })
        .where('id', '=', periodId)
        .where((eb) => (was === null ? eb('endRefund', 'is', null) : eb('endRefund', '=', was)))
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },

    /** The memberships still running with a refund written down for an end before `before` that never came. */
    async endRefundsLeft(connectionId: string, before: number, limit = 200): Promise<{ membership: Membership; period: MembershipPeriod }[]> {
      const rows = await db
        .selectFrom('adminium_membership_periods')
        .innerJoin('adminium_memberships', 'adminium_memberships.id', 'adminium_membership_periods.membershipId')
        .selectAll('adminium_membership_periods')
        .where('adminium_memberships.connectionId', '=', connectionId)
        .where('adminium_memberships.endedAt', 'is', null)
        .where('adminium_membership_periods.endRefund', 'is not', null)
        .where('adminium_membership_periods.updatedAt', '<', before)
        .orderBy('adminium_membership_periods.updatedAt')
        .limit(limit)
        .execute();
      const out: { membership: Membership; period: MembershipPeriod }[] = [];
      for (const row of rows) {
        const period = periodOf(row as never);
        const membership = await repo.get(period.membershipId);
        if (membership !== null) out.push({ membership, period });
      }
      return out;
    },

    /**
     * The paid charges of memberships that ended since `since` and owe money back: withdrawn from, turned away, or ended
     * by staff with a refund. What was paid at the desk is among them (no `attemptId`) where the member withdrew. Oldest
     * first and after `cursor`; whether each was seen to already is for the caller to say.
     */
    async endedCharges(connectionId: string, since: number, cursor: { endedAt: number; id: string } | null = null, limit = 500): Promise<{ endedAt: number; period: MembershipPeriod }[]> {
      let query = db
        .selectFrom('adminium_membership_periods')
        .innerJoin('adminium_memberships', 'adminium_memberships.id', 'adminium_membership_periods.membershipId')
        .selectAll('adminium_membership_periods')
        .select('adminium_memberships.endedAt as membershipEndedAt')
        .where('adminium_memberships.connectionId', '=', connectionId)
        .where('adminium_memberships.status', '=', 'ended')
        .where('adminium_memberships.endedAt', '>=', since)
        .where((eb) => eb.or([eb('adminium_membership_periods.attemptId', 'is not', null), eb.and([eb('adminium_memberships.way', '=', 'link'), eb('adminium_memberships.withdrawal', 'in', ['contract', 'renewal'])])]))
        .where('adminium_membership_periods.state', 'in', ['paid', 'disputed'])
        .where((eb) => eb.or([eb('adminium_membership_periods.endRefund', 'is not', null), eb('adminium_memberships.withdrawal', 'in', ['contract', 'renewal', 'refused'])]));
      if (cursor !== null) query = query.where((eb) => eb.or([eb('adminium_memberships.endedAt', '>', cursor.endedAt), eb.and([eb('adminium_memberships.endedAt', '=', cursor.endedAt), eb('adminium_membership_periods.id', '>', cursor.id)])]));
      const rows = await query.orderBy('adminium_memberships.endedAt').orderBy('adminium_membership_periods.id').limit(limit).execute();
      return rows.map((row) => ({ endedAt: Number(row.membershipEndedAt), period: periodOf(row as never) }));
    },

    /**
     * A withdrawal from a membership that had ended before, by its business or by itself: it counts all the same. Null where
     * it ended by a withdrawal already, by a notice, or because its member was turned away.
     */
    async withdrawEnded(id: string, withdrawal: MembershipWithdrawal, at: number = Date.now()): Promise<Membership | null> {
      const result = await db
        .updateTable('adminium_memberships')
        .set((eb) => ({ withdrawal, withdrawnAt: at, version: eb('version', '+', 1), updatedAt: at }) as never)
        .where('id', '=', id)
        .where('status', '=', 'ended')
        .where('withdrawal', 'is', null)
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0 ? repo.get(id) : null;
    },

    /** The memberships ended by a notice whose unused days nobody has seen to yet, however long ago, oldest first and after `cursor` (an id's end and id). */
    async noticeRefundsOpen(connectionId: string, cursor: { endedAt: number; id: string } | null = null, limit = 200): Promise<Membership[]> {
      let query = db
        .selectFrom('adminium_memberships')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('status', '=', 'ended')
        .where('withdrawal', '=', 'notice')
        .where('noticeEnd', 'is not', null)
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom('adminium_membership_notices')
                .select('adminium_membership_notices.id')
                .whereRef('adminium_membership_notices.membershipId', '=', 'adminium_memberships.id')
                .whereRef('adminium_membership_notices.about', '=', 'adminium_memberships.noticeEnd')
                .where('adminium_membership_notices.kind', '=', 'notice-refund'),
            ),
          ),
        );
      if (cursor !== null) query = query.where((eb) => eb.or([eb('endedAt', '>', cursor.endedAt), eb.and([eb('endedAt', '=', cursor.endedAt), eb('id', '>', cursor.id)])]));
      const rows = await query.orderBy('endedAt').orderBy('id').limit(limit).execute();
      return rows.map((row) => membershipOf(row as never));
    },

    /** The memberships that ended since `since` on a connection: the run's look at endings it did not make itself. */
    async endedSince(connectionId: string, since: number, limit = 500): Promise<Membership[]> {
      const rows = await db.selectFrom('adminium_memberships').selectAll().where('connectionId', '=', connectionId).where('status', '=', 'ended').where('endedAt', '>=', since).orderBy('endedAt').limit(limit).execute();
      return rows.map((row) => membershipOf(row as never));
    },
  };
  return repo;
}

export type MembershipsRepo = ReturnType<typeof membershipsRepo>;
