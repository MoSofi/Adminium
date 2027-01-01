// SPDX-License-Identifier: MIT
/**
 * MEMBERSHIPS ON AN APP'S PAGE: the plans a person may join, joining, what
 * they hold, and what they may do with it themselves.
 *
 *   GET  /public/memberships/available   the plans the key reads, and the ways open
 *   POST /public/memberships/start       join (a session that proved the mailbox; a proof is owed)
 *   GET  /public/memberships/mine        what the signed-in person holds, and what they may do
 *   POST /public/memberships/cancel      at the end of the paid period (or of the minimum term)
 *   POST /public/memberships/undo-cancel while the paid time runs
 *   POST /public/memberships/manage      the service's own card page, for this person only
 *   POST /public/memberships/change      another plan, at the renewal or (an upgrade) at once
 *   POST /public/memberships/preview     what an upgrade at once would charge now, before it is confirmed
 *   POST /public/memberships/join        a no-card trial into a paid membership
 *   POST /public/memberships/withdraw    within the legal withdrawal period (or a UK renewal cooling-off)
 *   POST /public/memberships/pause-preview what a pause would be: its days, its fee, and the minimum term before and after
 *   POST /public/memberships/pause       a pause as it was previewed (or the pay page of one waiting for its fee)
 *   POST /public/memberships/resume      a pause taken back before it begins, or ended now
 *   POST /public/memberships/accept-price a dearer price offered, accepted (where it needs the member's yes)
 *
 * WHO MAY. A membership is its member's to use and its payer's to change. A
 * guardian joins for a child they follow by naming them (`for`), while a link
 * that reaches joins the two, read then; the child is the member and the
 * guardian pays. From then on every action is the guardian's alone, whatever
 * becomes of the link: they are who the contract is with. The child reads that
 * they hold it, and no action, no offer and no payment service.
 *
 * WHO WAS LET IN. An app may ask that a row of its own names the person before
 * they join (`startRequires`, `memberships/admitted.ts`). Every action that
 * agrees to pay asks it of the member, before anything is made, counted or
 * charged: `not-admitted`, and never why. Ending, withdrawing, the card page
 * and a period already owed are not asked.
 *
 * Every one but `available` needs a session that proved the person's mailbox
 * (sign-in by link or by emailed code): a session that only found them by
 * their details reads "confirm the code first", never whether they are a
 * member. Nothing of the payment service is ever answered: no ref, no
 * customer, no price id. The member row is the engine's: written with
 * origin `membership`, the app's own writes to its columns refused.
 */
import { LOCALES } from '@adminium/i18n';
import { CANCEL_FIELDS, CANCEL_KINDS, checkCancellation } from '@adminium/legal-kit';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipSettings, type MembershipWay, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { isWriteConflict } from '../../crud/db-errors.js';
import type { Row } from '../../crud/mask.js';
import { canTakeBack, cancelAtEnd, CANCELLABLE_STATUSES, changePlan, manageCard, markCancelled, previewUpgrade, undoCancel, withdraw, withdrawalEnded, type ActionAnswer, type ActionDeps, type WithdrawAnswer } from '../../memberships/actions.js';
import { mayPayPeriod } from '../../memberships/admitted.js';
import { everPaid, noticeSum, type GiveBackDeps } from '../../memberships/give-back.js';
import { cancelEnds } from '../../memberships/notice-end.js';
import { planCurrency, planNow, planOf, renewalNoticeDays, type MembershipPlan } from '../../memberships/plans.js';
import { COOLING_OFF_DAYS, coolingOffPeriod, minimumTotal, UK_RULES_FROM, ukRulesOn } from '../../memberships/uk.js';
import { acceptPrice, openOffer } from '../../memberships/price-consent.js';
import { declinedResume } from '../../memberships/pause-rows.js';
import { askPause, endPause, pauseTerms, payPause } from '../../memberships/pauses.js';
import { membershipServiceIn, type MembershipServiceDeps } from '../../memberships/service.js';
import { entryOf, settleMembership } from '../../memberships/settle.js';
import { memberOf, payerOf } from '../../memberships/who.js';
import { joinFromTrial, startMembership, type SignupDeps, type StartAnswer } from '../../memberships/signup.js';
import { endsAtOf, isCurrent, LIVE_STATUSES, noticeEndOf, noticeIsOver, RENEW_DAYS_DEFAULT } from '../../memberships/states.js';
import { appZone, endLeavesWithdrawal, withdrawUntil } from '../../memberships/terms.js';
import type { CancelFormInput } from '../../memberships/cancel-form.js';
import type { NotificationPublisher } from '../../notifications/notify.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import { maskAddress, plausibleAddress } from '../../public-api/claim-code.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import type { BuyerRefusal } from '../../public-api/minors.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import type { StillToGive } from '../../payments/refunds.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

/** The person a proved session is, as the members table names them. */
export interface MembershipPerson {
  /** The claimed customer row's key, as the member row's customer column holds it. */
  customerKey: string;
  /** The address the session proved. */
  email: string;
}

export interface MembershipsPublicDeps {
  meta: MetaDb;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit, opts?: { proof?: 'pay-start' | 'claim' }): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  auditWrite(request: FastifyRequest, ok: Ok, action: string, changes: Record<string, unknown>): Promise<void>;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** The person of a session that proved the mailbox; null once it has replied (not signed in, not proved). */
  person(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<MembershipPerson | null>;
  /** The row key of a child the signed-in person follows now, as their guardian; null once it has replied (no link that reaches, or a key with no guardians). */
  childOf(request: FastifyRequest, reply: FastifyReply, ok: Ok, child: string): Promise<string | null>;
  /** Why the signed-in person may not buy (a minor, or an age nobody knows), in an app that tells its minors by birth date; null: they may. */
  buyerRefused?(ok: Ok): Promise<BuyerRefusal | null>;
  /** Whether the app let this person join (`memberships.startRequires`); true where it asks for nothing. */
  admitted(entry: MembershipEntry, who: { connectionId: string; appKey: string; customerKey: string }): Promise<boolean>;
  /** The signed-in person's own row key, read quietly: null with no session that proved a mailbox. */
  quietPerson(request: FastifyRequest, ok: Ok): Promise<string | null>;
  /** The rows of a table the key reads (its plans), each by its key, at most a page; null when the key reads no entry of it. */
  readTable(request: FastifyRequest, ok: Ok, table: string): Promise<{ key: string; row: Row }[] | null>;
  /** The connection's currency, for a plans table that keeps none. */
  currencyOf(connectionId: string): Promise<string | null>;
  /** A value of the app's settings row: where a business keeps its own currency. */
  settingOf?(connectionId: string, table: string, column: string): Promise<unknown>;
  /** The person rehearsing their app's checkout on this request: a membership they start is a test one. */
  rehearsing(request: FastifyRequest): Promise<string | null>;
  /** The app's customer address, for the way back from the service's page; null when it has none. */
  guestBase(connectionId: string, appKey: string): Promise<string | null>;
  /** Whether the app's payments are switched on (its periods payable): switched off, no sign-up starts and `available` says so; the gate goes on answering. */
  appPaysOnline?(connectionId: string, appKey: string, periodsTable: string): Promise<boolean>;
  /** A pay-link membership's period: its pay page (a test one for a test membership, for the person rehearsing), or null when it cannot be paid online now. */
  payPeriod(request: FastifyRequest, period: { connectionId: string; appKey: string; periodsTable: string; periodKey: string; mode: 'test' | 'live' }): Promise<string | null>;
  /** A real start is counted by its address and for the install; false: one too many. */
  countStart?(request: FastifyRequest): Promise<boolean>;
  /** The keyed hash of the address a request came from, which a sign-up's declines are counted against. */
  startAddress?(request: FastifyRequest): string | null;
  /** Whether payments started from apps' screens are paused (cards declined from many addresses). */
  startsPaused?(): Promise<boolean>;
  /** The public cancel form's work, queued to run after the request answered (`memberships/cancel-form.ts`). */
  cancelForm?(input: CancelFormInput): Promise<void>;
  /** The language a person's mail goes in: the one asked for, else the request's, else the workspace's. */
  mailLocale?(request: FastifyRequest, asked: string | undefined): Promise<string>;
  /** A period's charge given back, through the refund flow. */
  refund(attemptId: string, amount: string, key: string, still?: StillToGive): Promise<boolean>;
  /** The fee of a pause taken back before it began, given back; `refund` where none is said. */
  refundPause?(attemptId: string, amount: string, key: string, still?: StillToGive): Promise<boolean>;
  /** How the staff are told of a fee nobody could give back. */
  staff?: { hub?: NotificationPublisher | undefined; appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined } | undefined;
  /** `heard`: what the payment service says it gave back of a payment, asked before money goes back by itself. */
  signup: SignupDeps & ActionDeps & Pick<GiveBackDeps, 'heard'>;
  service: MembershipServiceDeps;
  now?: () => number;
}

const ref = z.string().min(1).max(63);
const locale = z.enum(LOCALES.map((one) => one.tag) as [string, ...string[]]);
export const membershipsTableQuery = z.object({ members: ref.optional() }).strict();
export const membershipStartBody = z
  .object({
    members: ref.optional(),
    plan: z.string().min(1).max(200),
    way: z.enum(['provider', 'trial', 'link']),
    /** The child it is for, by their key: a guardian joins and pays, the child is the member. Left out: the person themself. */
    for: z.string().min(1).max(200).optional(),
    quantity: z.number().int().min(1).max(50).optional(),
    /** The legal texts the person accepted, and whether they asked to start before the withdrawal period ends. */
    legal: z.object({ version: z.string().min(1).max(64), earlyStart: z.boolean() }).strict().optional(),
    locale: locale.optional(),
  })
  .strict();
export const membershipActionBody = z.object({ id: z.string().min(1).max(64), locale: locale.optional() }).strict();
/**
 * The public cancel form (§ 312k(2) BGB), with no session: the type of
 * cancellation and, for an extraordinary one, its reason; the name and the
 * address; the plan where a person may hold two; and the end — a day, or none
 * for the earliest possible.
 */
export const membershipCancelFormBody = z
  .object({
    members: ref.optional(),
    name: z.string().trim().min(1).max(CANCEL_FIELDS.name.max),
    email: z.string().trim().min(3).max(CANCEL_FIELDS.email.max),
    /** The plan cancelled, where a person may hold two. */
    plan: z.string().min(1).max(200).optional(),
    /** The member's first name, where the person pays for several of one plan (a parent for two children). */
    member: z.string().trim().max(CANCEL_FIELDS.member.max).optional(),
    /** The type of cancellation: ordinary unless said. */
    kind: z.enum(CANCEL_KINDS).optional(),
    /** The serious reason of an extraordinary cancellation; plain text. */
    reason: z.string().trim().max(CANCEL_FIELDS.reason.max).optional(),
    /** The day it should end (`YYYY-MM-DD`); none for the earliest possible. */
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    locale: locale.optional(),
  })
  .strict();
/**
 * The same answer for any address: where the receipt goes (masked), when the
 * cancellation arrived, and what was sent, for the page to show and to save
 * (§ 312k(3) BGB). Never whether a membership matched.
 */
export const membershipCancelFormReply = z.object({
  data: z.object({
    sentTo: z.string(),
    receivedAt: z.string(),
    kind: z.enum(CANCEL_KINDS),
    endsOn: z.string().nullable(),
    plan: z.string().nullable(),
  }),
});
export const membershipChangeBody = z.object({ id: z.string().min(1).max(64), plan: z.string().min(1).max(200), when: z.enum(['renewal', 'now']) }).strict();
export const membershipPreviewBody = z.object({ id: z.string().min(1).max(64), plan: z.string().min(1).max(200) }).strict();
/** `periods`: how long, in whole periods of the plan; the shortest when left out. */
export const membershipPausePreviewBody = z.object({ id: z.string().min(1).max(64), periods: z.number().int().min(1).max(60).optional() }).strict();
/** With `periods` and the `quote` the preview gave: the pause as it was read. With neither: the pay page of a pause waiting for its fee. */
export const membershipPauseBody = z
  .object({ id: z.string().min(1).max(64), periods: z.number().int().min(1).max(60).optional(), quote: z.string().regex(/^[0-9a-f]{32}$/).optional() })
  .strict()
  .refine((body) => (body.periods === undefined) === (body.quote === undefined), 'a pause is confirmed with its length and the quote of its preview');
export const membershipPausePreviewReply = z.object({
  data: z.object({
    /** The first day it is paused (the renewal it begins at), and the day it resumes and is charged again. */
    from: z.string(),
    until: z.string(),
    periods: z.number(),
    /** The lengths the plan allows. */
    shortest: z.number(),
    longest: z.number(),
    /** Pauses left in the twelve months this one falls in, itself counted. */
    left: z.number(),
    /** What it costs, paid before it is booked; null for nothing. */
    fee: z.string().nullable(),
    currency: z.string(),
    /** Whether the end of the minimum term moves, and that end before and after; null where none runs. */
    movesTerm: z.boolean(),
    termEndsAt: z.string().nullable(),
    termEndsAfter: z.string().nullable(),
    /** Send it back with the pause: it stands for all of the above. */
    quote: z.string(),
  }),
});
export const membershipPreviewReply = z.object({
  data: z.object({
    /** What the upgrade charges now, in `currency`. */
    amount: z.string(),
    currency: z.string(),
    /** The end of the paid period the charge runs to; null when nothing runs (a trial). */
    until: z.string().nullable(),
    /** What each period costs after it. */
    then: z.string(),
  }),
});

const planLine = z.object({
  key: z.string(),
  name: z.string(),
  amount: z.string(),
  currency: z.string(),
  period: z.enum(['day', 'week', 'month', 'year']),
  periodCount: z.number(),
  trialDays: z.number(),
  joiningFee: z.string().nullable(),
  minimumPeriods: z.number().nullable(),
  /** Months of notice a member gives once the first term is over; null when a cancel ends with what is paid. */
  noticeMonths: z.number().nullable(),
  maxPeriods: z.number().nullable(),
  maxQuantity: z.number(),
  /** The least a member pays by doing nothing (one place): the price over the minimum term, one period at least, and the joining fee. */
  minimumTotal: z.string(),
  /** How many days before a renewal a reminder is sent where the rules ask for one (a yearly plan's a month at least). */
  reminderDays: z.number(),
});
export const membershipsAvailableReply = z.object({
  data: z.object({
    plans: z.array(planLine),
    /** Whether the UK subscription rules apply to what is joined here now: the join page then shows the key information. */
    ukRules: z.boolean(),
    /** Which ways are open now: `false` for all of them while no live service is on. */
    /** `trialCredits`: whether a free trial without a card gives the plan's credits. */
    ways: z.object({ provider: z.boolean(), trial: z.boolean(), trialWithCard: z.boolean(), link: z.boolean(), trialCredits: z.boolean() }),
    /**
     * Whether the app let the signed-in person join; null while nobody is signed in. True where the app asks for
     * nothing. False says "not now", never why. For a child, `start` answers.
     */
    admitted: z.boolean().nullable(),
  }),
});
export const membershipStartReply = z.object({
  data: z.object({
    id: z.string(),
    /** `page`: go to `url` (the service's page, or the pay page); `trialing`: the trial has started; `scheduled`: joined, and nothing is due before it starts. */
    next: z.enum(['page', 'trialing', 'scheduled']),
    url: z.string().nullable(),
    /** The day it starts and is first charged, where that is after the withdrawal period; null when it starts at once. */
    startsAt: z.string().nullable(),
  }),
});
const ACTIONS = ['pay', 'cancel', 'undo-cancel', 'manage', 'change', 'upgrade', 'join', 'withdraw', 'accept-price', 'pause', 'pay-pause', 'resume'] as const;
const mineLine = z.object({
  id: z.string(),
  /** Whom it is for, by their key, where the person signed in pays for somebody else (a guardian for a child); null for their own. */
  for: z.string().nullable(),
  /** Somebody else pays for it (a guardian): the person signed in is its member and may do nothing to it. */
  paidByOther: z.boolean(),
  status: z.enum(['pending', 'scheduled', 'trialing', 'active', 'past_due', 'lapsed', 'paused', 'cancelling', 'ended']),
  current: z.boolean(),
  plan: z.string(),
  nextPlan: z.string().nullable(),
  quantity: z.number(),
  way: z.enum(['provider', 'trial', 'link']),
  paidThrough: z.string().nullable(),
  renewsAt: z.string().nullable(),
  trialEndsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  /** What goes back to the person signed in on that day, of what is paid for after it (a notice after the first term); null for nothing. */
  givesBack: z.object({ amount: z.string(), currency: z.string() }).nullable(),
  /** When it was joined. */
  startedAt: z.string(),
  /** The day it starts, where that is after the day it was joined; null for one that started at once. Until then it is `scheduled`. */
  startsAt: z.string().nullable(),
  /** The payment service that charges it, or null (a pay link, a no-card trial). */
  service: z.string().nullable(),
  graceEndsAt: z.string().nullable(),
  pausesAt: z.string().nullable(),
  /**
   * The member's own pause: waiting for its fee, booked, running, or over with the card declined (`declined`: change the
   * card and `resume`); null for none, and for one staff made (`pausesAt` alone).
   */
  pause: z.object({ state: z.enum(['unpaid', 'booked', 'running', 'declined']), from: z.string(), until: z.string(), fee: z.string().nullable(), movesTerm: z.boolean() }).nullable(),
  /** When a cancel asked now would take effect, or null when it cannot be cancelled. */
  cancelTakesAt: z.string().nullable(),
  /** What a cancel asked now would give back on that day; null for nothing. */
  cancelGivesBack: z.object({ amount: z.string(), currency: z.string() }).nullable(),
  /** A dearer price offered that changes only with the member's yes (`accept-price`); null when none waits. Amounts are per period, before the quantity. */
  priceOffer: z.object({ amount: z.string(), previous: z.string(), currency: z.string(), from: z.string() }).nullable(),
  /** Until when withdraw stands for a UK renewal cooling-off; null outside one. */
  coolingOffUntil: z.string().nullable(),
  /** What the person may do now. */
  actions: z.array(z.enum(ACTIONS)),
});
export const membershipsMineReply = z.object({ data: z.object({ member: z.boolean(), memberships: z.array(mineLine) }) });
export const membershipActionReply = z.object({
  data: z.object({
    done: z.literal(true),
    url: z.string().nullable(),
    refund: z.string().nullable().optional().describe('Of a withdrawal: what still comes back to the member, in the membership’s currency, beyond what was given back before. Null when nothing more does.'),
    pending: z.boolean().optional().describe('Of a withdrawal: a payment is still on its way at the member’s bank, and goes back once it arrives.'),
  }),
});

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());

export function registerMembershipsPublic(app: FastifyInstance, deps: MembershipsPublicDeps): void {
  const { meta, fail } = deps;
  const now = () => (deps.now ?? Date.now)();
  const repo = membershipsRepo(meta);

  /** The app's member table this request is about: the one named, or its only one. */
  async function tableOf(reply: FastifyReply, ok: Ok, members: string | undefined): Promise<{ settings: MembershipSettings; entry: MembershipEntry } | null> {
    const appKey = ok.key.managedBy;
    const all = appKey === null ? [] : await repo.settingsOfApp(ok.key.connectionId, appKey);
    const settings = members === undefined ? (all.length === 1 ? all[0] : undefined) : all.find((one) => one.membersTable === members);
    const entry = settings === undefined ? null : await entryOf(settings);
    if (settings === undefined || entry === null) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    return { settings, entry };
  }

  /** The plans of the entry the key reads, by their key. */
  async function plansOf(request: FastifyRequest, ok: Ok, entry: MembershipEntry): Promise<MembershipPlan[] | null> {
    const rows = await deps.readTable(request, ok, entry.plans.table);
    if (rows === null) return null;
    // A column of the plan's row is read by the plan itself; the business's own currency from its settings row.
    const currency = await planCurrency(entry, ok.key.connectionId, { connectionCurrency: deps.currencyOf, setting: async (...at) => deps.settingOf?.(...at) });
    if ('setting' in entry.plans.currency && currency === null) return [];
    const plans: MembershipPlan[] = [];
    for (const { key, row } of rows) {
      const plan = planOf(entry, key, row, currency);
      if (plan !== null) plans.push(plan);
    }
    return plans;
  }

  /** Reads the plan a member has, in the currency it is sold in now: its terms are theirs also where the app's currency was changed since and the price has other decimals. */
  async function ownPlans(request: FastifyRequest, ok: Ok, entry: MembershipEntry): Promise<(membership: Pick<Membership, 'planKey' | 'currency'>) => MembershipPlan | null> {
    const rows = (await deps.readTable(request, ok, entry.plans.table)) ?? [];
    const currency = await planCurrency(entry, ok.key.connectionId, { connectionCurrency: deps.currencyOf, setting: async (...at) => deps.settingOf?.(...at) });
    return (membership) => {
      const kept = rows.find((one) => one.key === membership.planKey);
      return kept === undefined ? null : planNow(entry, kept.key, kept.row, currency, membership.currency);
    };
  }

  async function modeOf(request: FastifyRequest): Promise<'live' | 'test'> {
    return (await deps.rehearsing(request)) !== null ? 'test' : 'live';
  }

  /** Whether sign-ups of this mode may start: a live one only while the app's payments are on. A rehearsal walks either way, as a test payment does. */
  async function signupsOpen(ok: Ok, entry: MembershipEntry, mode: 'live' | 'test'): Promise<boolean> {
    return mode === 'test' || deps.appPaysOnline === undefined || (await deps.appPaysOnline(ok.key.connectionId, ok.key.managedBy!, entry.periods.table));
  }

  /** The service a sign-up of this mode goes to, or null: none ready, or sign-ups stopped. */
  async function signupService(ok: Ok, entry: MembershipEntry, mode: 'live' | 'test'): Promise<string | null> {
    return (await signupsOpen(ok, entry, mode)) ? await membershipServiceIn(deps.service, mode) : null;
  }

  /** A membership's period, by its pay page: what the person goes to. */
  const payPage = (request: FastifyRequest, ok: Ok, periodsTable: string, periodKey: string, mode: 'test' | 'live') =>
    deps.payPeriod(request, { connectionId: ok.key.connectionId, appKey: ok.key.managedBy!, periodsTable, periodKey, mode });

  /**
   * The membership a person names by its id, to do something to it: one they pay for, of this app's table, or a 404
   * like any row not theirs. One they are the member of and somebody else pays for is not theirs to change (403).
   */
  async function theirs(reply: FastifyReply, ok: Ok, person: MembershipPerson, id: string): Promise<{ membership: Membership; settings: MembershipSettings; entry: MembershipEntry } | null> {
    const membership = await repo.get(id);
    const settings = membership === null ? null : await repo.settingsFor(membership);
    const entry = settings === null ? null : await entryOf(settings);
    if (membership === null || settings === null || entry === null || membership.connectionId !== ok.key.connectionId || membership.appKey !== ok.key.managedBy || (memberOf(membership) !== person.customerKey && payerOf(membership) !== person.customerKey)) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    if (payerOf(membership) !== person.customerKey) {
      fail(reply, 403, 'PUBLIC_MEMBERSHIP_REFUSED', 'Only the person who pays for this membership can change it.', { reason: 'not-payer' });
      return null;
    }
    return { membership, settings, entry };
  }

  /** Whether the person signed in may buy: the one who pays, a guardian for a child as much as anybody for themself. False once it has replied. */
  async function mayBuy(reply: FastifyReply, ok: Ok): Promise<boolean> {
    const refusal = (await deps.buyerRefused?.(ok)) ?? null;
    if (refusal === null) return true;
    fail(reply, 403, 'PUBLIC_BUYER_REFUSED', refusal.message, { reason: refusal.reason });
    return false;
  }

  /** Whether the app let the person of this request join; null with nobody signed in. */
  async function letIn(request: FastifyRequest, ok: Ok, entry: MembershipEntry): Promise<boolean | null> {
    if (ok.session === null) return null;
    const customerKey = await deps.quietPerson(request, ok);
    if (customerKey === null) return null;
    return deps.admitted(entry, { connectionId: ok.key.connectionId, appKey: ok.key.managedBy!, customerKey });
  }

  /** The refusal of a person the app has not let in: never why, nor whether it ever will. */
  const NOT_ADMITTED: Extract<ActionAnswer, { ok: false }> = { ok: false, code: 'NOT_ADMITTED', message: 'You cannot join yet.' };
  /** The actions that ask it, beside `start`: each leads to a charge the person is not under yet. `pay` asks while nothing was paid. */
  const LETS_IN: ReadonlySet<string> = new Set(['join', 'change', 'resume', 'undo-cancel', 'accept-price']);
  /** Whether an action on a membership may go on: its member is let in, or the action is not one that asks. */
  async function mayAct(name: string, entry: MembershipEntry, membership: Membership): Promise<boolean> {
    if (entry.startRequires === undefined) return true;
    if (name === 'pay') return mayPayPeriod({ meta, admitted: deps.admitted }, entry, membership);
    return !LETS_IN.has(name) || deps.admitted(entry, { connectionId: membership.connectionId, appKey: membership.appKey, customerKey: memberOf(membership) });
  }

  /** The actions that agree to pay something: refused to whoever may not buy. Ending, withdrawing, and taking either back are not. */
  const SELLS: ReadonlySet<string> = new Set(['pay', 'join', 'change', 'pause', 'accept-price']);

  const refusedStatus = (code: string): number => (code === 'SERVICE_AWAY' ? 503 : 409);
  const refuse = (reply: FastifyReply, answer: Extract<StartAnswer | ActionAnswer, { ok: false }>) => {
    // Apps know this one as a change that cannot be made now.
    const code = answer.code === 'OTHER_CURRENCY' ? 'NOT_NOW' : answer.code;
    return fail(reply, refusedStatus(code), 'PUBLIC_MEMBERSHIP_REFUSED', answer.message, { reason: code.toLowerCase().replaceAll('_', '-') });
  };

  /** What a person may do with one membership, now. */
  function actionsOf(membership: Membership, settings: MembershipSettings, service: boolean, at: number, due: boolean, atOnce = true, extra: { offer?: boolean; cooling?: boolean; bought?: boolean } = {}): (typeof ACTIONS)[number][] {
    const out: (typeof ACTIONS)[number][] = [];
    // A pay-link member's period due (the first, a renewal, a difference): its pay page.
    if (membership.way === 'link' && membership.status !== 'ended' && due) out.push('pay');
    const running = CANCELLABLE_STATUSES.includes(membership.status);
    if (running && !membership.cancelAtPeriodEnd && membership.endsOn === null) out.push('cancel');
    // A card membership ended at once at its service (a paused one) keeps only its paid days: nothing to take back there.
    // A later end asked for on the cancel page (`ends_on`) is a cancel too, and taken back the same way.
    if (canTakeBack(membership) && !noticeIsOver(membership, at)) out.push('undo-cancel');
    if (membership.way === 'provider' && membership.customerRef !== null && service) out.push('manage');
    if (['active', 'trialing'].includes(membership.status) && !membership.cancelAtPeriodEnd) {
      out.push('change');
      // A member whose service changes the price from the next period only is never offered an upgrade at once.
      if (settings.upgradesAtOnce && atOnce) out.push('upgrade');
    }
    if (membership.way === 'trial' && membership.status === 'trialing' && service && settings.ways.includes('provider')) out.push('join');
    // An end by staff, or by a cancel of their own, leaves the right to withdraw until its days are over; not where nothing was ever paid.
    if ((membership.status !== 'ended' || (endLeavesWithdrawal(membership) && extra.bought === true)) && (at <= withdrawUntil(membership) || extra.cooling === true)) out.push('withdraw');
    if (extra.offer === true) out.push('accept-price');
    return out;
  }

  for (const path of ['/public/memberships/available', '/public/memberships/start', '/public/memberships/mine', '/public/memberships/cancel-form']) app.options(path, { schema: { hide: true } }, deps.preflight);

  app.get<{ Querystring: z.infer<typeof membershipsTableQuery> }>(
    '/public/memberships/available',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads plans the key already reads, and which ways are open; writes nothing.') }, schema: { querystring: membershipsTableQuery, response: { 200: membershipsAvailableReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const found = await tableOf(reply, ok, request.query.members);
      if (found === null) return reply;
      const plans = await plansOf(request, ok, found.entry);
      if (plans === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const { settings } = found;
      const service = settings.enabled && (await signupService(ok, found.entry, await modeOf(request))) !== null;
      const open = settings.enabled && service;
      return reply.send({
        data: {
          plans: plans
            .filter((plan) => plan.active)
            .map((plan) => ({
              key: plan.key,
              name: plan.name,
              amount: plan.amount,
              currency: plan.currency,
              period: plan.interval,
              periodCount: plan.intervalCount,
              trialDays: settings.trialsOn ? plan.trialDays : 0,
              joiningFee: plan.joiningFee,
              minimumPeriods: plan.minimumPeriods,
              noticeMonths: plan.noticeMonths ?? null,
              maxPeriods: plan.maxPeriods,
              maxQuantity: plan.maxQuantity,
              minimumTotal: minimumTotal(plan, 1, plan.joiningFee),
              reminderDays: renewalNoticeDays(settings.renewDaysBefore ?? RENEW_DAYS_DEFAULT, plan),
            })),
          // A membership joined now is made after 1 January 2027 once that day has come.
          ukRules: now() >= UK_RULES_FROM && (await ukRulesOn(meta, settings)),
          ways: {
            provider: open && settings.ways.includes('provider'),
            trial: open && settings.trialsOn && !settings.trialsNeedCard,
            trialWithCard: open && settings.trialsOn && settings.trialsNeedCard && settings.ways.includes('provider'),
            link: open && settings.ways.includes('link'),
            trialCredits: settings.trialCredits && found.entry.periods.trials === true,
          },
          admitted: await letIn(request, ok, found.entry),
        },
      });
    },
  );

  app.post<{ Body: z.infer<typeof membershipStartBody> }>(
    '/public/memberships/start',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: membershipStartBody, response: { 200: membershipStartReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write', { proof: 'pay-start' });
      if (ok === null) return reply;
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const found = await tableOf(reply, ok, request.body.members);
      if (found === null) return reply;
      const { settings, entry } = found;
      if (!(await mayBuy(reply, ok))) return reply;
      // A guardian for a child: only where the app keeps who pays, and only one they follow now.
      let child: string | null = null;
      if (request.body.for !== undefined) {
        if (entry.member.payer === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        child = await deps.childOf(request, reply, ok, request.body.for);
        if (child === null) return reply;
      }
      // Before anything is made, counted or sent to a service: nobody pays before the app let them in.
      if (!(await deps.admitted(entry, { connectionId: ok.key.connectionId, appKey: ok.key.managedBy!, customerKey: child ?? person.customerKey }))) return refuse(reply, NOT_ADMITTED);
      // The plan read again, as the key reads it: never a price the browser sent.
      const plan = (await plansOf(request, ok, entry))?.find((one) => one.key === request.body.plan) ?? null;
      if (plan === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      if (entry.member.legal !== undefined && request.body.legal === undefined) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'Accept the terms first.', { column: 'legal' });
      // A person rehearsing starts a test membership: its rows in the app are their sample rows.
      const rehearsedBy = await deps.rehearsing(request);
      const mode = rehearsedBy !== null ? 'test' : 'live';
      // A real start is counted by its address and for the install, a trial too: one too many waits.
      if (mode === 'live' && deps.countStart !== undefined && !(await deps.countStart(request))) return fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
      // While cards are being tested against this install, no card is taken from its screens: a no-card trial still starts.
      if (mode === 'live' && request.body.way !== 'trial' && deps.startsPaused !== undefined && (await deps.startsPaused())) return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'Memberships cannot be paid online now.' });
      // The app's payments switched off: no sign-up starts, a no-card trial neither.
      if (!(await signupsOpen(ok, entry, mode))) return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'Memberships cannot be paid online now.' });
      const base = await deps.guestBase(ok.key.connectionId, ok.key.managedBy!);
      const service = await membershipServiceIn(deps.service, mode);
      const back = base === null ? null : `${base.replace(/\/+$/, '')}${entry.returnTo}`;
      if (back === null && request.body.way === 'provider') return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'Memberships cannot be paid online now.' });
      const started = await startMembership(deps.signup, {
        connectionId: ok.key.connectionId,
        appKey: ok.key.managedBy!,
        entry,
        settings,
        customerKey: child ?? person.customerKey,
        payerKey: child === null ? null : person.customerKey,
        email: person.email,
        locale: request.body.locale ?? null,
        plan,
        way: request.body.way as MembershipWay,
        quantity: request.body.quantity ?? 1,
        legal: request.body.legal === undefined ? null : { version: request.body.legal.version, acceptedAt: now(), earlyStart: request.body.legal.earlyStart },
        mode,
        rehearsedBy,
        service,
        successUrl: back ?? '',
        cancelUrl: back === null ? '' : `${back}${back.includes('?') ? '&' : '?'}left=1`,
        startAddress: mode === 'live' ? (deps.startAddress?.(request) ?? null) : null,
      });
      if (!started.ok) return refuse(reply, started);
      await deps.auditWrite(request, ok, 'membership.start', { plan: plan.key, way: request.body.way, mode, ...(child === null ? {} : { for: child }) });
      if (started.next === 'trialing') return reply.send({ data: { id: started.membershipId, next: 'trialing', url: null, startsAt: null } });
      if (started.next === 'scheduled') return reply.send({ data: { id: started.membershipId, next: 'scheduled', url: null, startsAt: iso(started.startsAt) } });
      if (started.next === 'page') return reply.send({ data: { id: started.membershipId, next: 'page', url: started.url, startsAt: iso((await repo.get(started.membershipId))?.startsAt ?? null) } });
      const url = await payPage(request, ok, started.periodsTable, started.periodKey, mode);
      if (url === null) return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'Memberships cannot be paid online now.' });
      return reply.send({ data: { id: started.membershipId, next: 'page', url, startsAt: null } });
    },
  );

  /*
   * The public cancel form: no session, a name and an address. The same
   * answer for every address, before anything depends on it; the job does
   * the rest (`memberships/cancel-form.ts`).
   */
  app.post<{ Body: z.infer<typeof membershipCancelFormBody> }>(
    '/public/memberships/cancel-form',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: membershipCancelFormBody, response: { 202: membershipCancelFormReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write', { proof: 'claim' });
      if (ok === null) return reply;
      const found = await tableOf(reply, ok, request.body.members);
      if (found === null) return reply;
      const address = request.body.email;
      // The shape of an address only: nothing about whose it is.
      if (!plausibleAddress(address)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That address cannot be used.');
      const kind = request.body.kind ?? 'ordinary';
      // The name and the reason are quoted back in the receipt: plain text, as the page's own check holds them.
      const problems = checkCancellation({ kind, name: request.body.name, member: request.body.member ?? null, reason: request.body.reason ?? null, email: address, endsOn: request.body.endsOn ?? null });
      const field = (['name', 'member', 'reason', 'endsOn'] as const).find((one) => problems[one] !== undefined);
      if (field !== undefined) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', field === 'reason' && problems.reason === 'missing' ? 'Say the serious reason.' : 'That cannot be sent as it is.', { column: field, problem: problems[field]! });
      if (deps.cancelForm === undefined) return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'Memberships cannot be cancelled online now.' });
      const locale = deps.mailLocale === undefined ? (request.body.locale ?? 'en_US') : await deps.mailLocale(request, request.body.locale);
      const receivedAt = now();
      const endsOn = request.body.endsOn ?? null;
      const plan = request.body.plan ?? null;
      const member = request.body.member === undefined || request.body.member === '' ? null : request.body.member;
      await deps.cancelForm({ keyId: ok.key.keyId, members: found.entry.members, name: request.body.name, address, plan, locale, receivedAt, kind, reason: kind === 'extraordinary' ? (request.body.reason ?? null) : null, endsOn, member });
      await deps.auditWrite(request, ok, 'membership.cancel-form', { members: found.entry.members, kind });
      return reply.code(202).send({ data: { sentTo: maskAddress(address), receivedAt: new Date(receivedAt).toISOString(), kind, endsOn, plan } });
    },
  );

  app.get<{ Querystring: z.infer<typeof membershipsTableQuery> }>(
    '/public/memberships/mine',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads what the signed-in person holds; a pending sign-up is settled by the settle job, audited there.') }, schema: { querystring: membershipsTableQuery, response: { 200: membershipsMineReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const found = await tableOf(reply, ok, request.query.members);
      if (found === null) return reply;
      const { settings, entry } = found;
      const mode = await modeOf(request);
      const name = { connectionId: ok.key.connectionId, appKey: ok.key.managedBy!, membersTable: entry.members };
      // Their own, and those they pay for whose member is somebody else.
      const both = async () => [...(await repo.forCustomer(name, person.customerKey)), ...(entry.member.payer === undefined ? [] : await repo.forPayer(name, person.customerKey))].filter((one) => one.mode === mode);
      let held = await both();
      // Coming back from the service's page: a sign-up still open (a start, or a trial's join) is asked how it stands, as a return settles a payment.
      const signingUp = (one: Membership) => one.way === 'provider' && one.status !== 'ended' && one.signupRef !== null && one.subscriptionRef === null;
      if (held.some((one) => (one.status === 'pending' && one.way === 'provider') || signingUp(one))) {
        for (const one of held) if ((one.status === 'pending' && one.way === 'provider') || signingUp(one)) await settleMembership(deps.signup, one.id).catch(() => null);
        held = await both();
      }
      const at = now();
      const service = (await membershipServiceIn(deps.service, mode)) !== null;
      const shown = held.filter((one) => LIVE_STATUSES.includes(one.status) || (one.endedAt !== null && at - one.endedAt < 90 * 86_400_000));
      const dues = new Set<string>();
      for (const one of shown) if (one.way === 'link' && (await duePeriodOf(one.id)) !== null) dues.add(one.id);
      const atOnce = new Set<string>();
      for (const one of shown) if (one.way !== 'provider' || one.provider === null || (await changesAtOnce(one.provider, one.mode))) atOnce.add(one.id);
      // A dearer price waiting for a yes, and a UK renewal cooling-off running, per membership.
      const offers = new Map<string, NonNullable<Awaited<ReturnType<typeof openOffer>>>>();
      const cooling = new Map<string, number>();
      for (const one of shown) {
        const offer = await openOffer(meta, one);
        if (offer !== null) offers.set(one.id, offer);
        const period = await coolingOffPeriod(deps.signup, entry, settings, one, at).catch(() => null);
        if (period !== null && endLeavesWithdrawal(one)) cooling.set(one.id, period.period.startsAt + COOLING_OFF_DAYS * 86_400_000);
      }
      const bought = new Set<string>();
      for (const one of shown) if (one.status === 'ended' && endLeavesWithdrawal(one) && (at <= withdrawUntil(one) || cooling.has(one.id)) && (await everPaid(meta, entry.periods.table, one))) bought.add(one.id);
      const pays = (one: Membership) => payerOf(one) === person.customerKey;
      // A minor agrees to pay nothing: such an action is not drawn. One whose age is not known is asked for it when they press.
      const minor = ((await deps.buyerRefused?.(ok)) ?? null)?.reason === 'minor';
      const lines = shown.map((one) => ({ one, actions: !pays(one) ? [] : actionsOf(one, settings, service, at, dues.has(one.id), atOnce.has(one.id), { offer: offers.has(one.id), cooling: cooling.has(one.id), bought: bought.has(one.id) }) }));
      // The plans, read once, for when a cancel would take effect (a minimum term may hold it), and what a plan sells (LA27).
      // A pause of their own, and whether another may be asked for: only where the app has pauses.
      const pauses = new Map<string, z.infer<typeof mineLine>['pause']>();
      if (entry.pauses !== undefined) {
        const rules = await ownPlans(request, ok, entry);
        for (const line of lines) {
          if (!pays(line.one) && memberOf(line.one) !== person.customerKey) continue;
          const kept = await repo.pausesOf(line.one.id);
          const declined = await declinedResume(meta, line.one);
          const open = declined ?? kept.find((one) => one.state === 'unpaid' || one.state === 'booked' || one.state === 'running');
          if (open !== undefined) pauses.set(line.one.id, { state: declined !== null ? 'declined' : (open.state as 'unpaid' | 'booked' | 'running'), from: new Date(open.fromAt).toISOString(), until: new Date(open.untilAt).toISOString(), fee: open.fee, movesTerm: open.movesTerm });
          if (!pays(line.one)) continue;
          if (open !== undefined) line.actions.push(...(open.state === 'unpaid' && open.fromAt > at ? (['pay-pause'] as const) : []), 'resume');
          else if ((await pauseTerms(deps.signup, entry, line.one, rules(line.one), null)).ok) line.actions.push('pause');
        }
      }
      if (minor) for (const line of lines) line.actions = line.actions.filter((one) => !SELLS.has(one) && one !== 'upgrade' && one !== 'pay-pause');
      // What a person not let in may not do is not drawn: the member of each is asked once.
      if (entry.startRequires !== undefined) {
        for (const line of lines) {
          const kept: typeof line.actions = [];
          for (const one of line.actions) if (await mayAct(one === 'upgrade' ? 'change' : one, entry, line.one)) kept.push(one);
          line.actions = kept;
        }
      }
      const sells = entry.plans.content != null && lines.some((line) => line.actions.includes('withdraw') && line.one.earlyStart && line.one.firstAccessAt !== null);
      const plans = sells || lines.some((line) => line.actions.includes('cancel')) ? await ownPlans(request, ok, entry) : null;
      // A recorded plan's right of withdrawal ended at first access, with the member's consent: not offered.
      for (const line of lines) {
        if (line.actions.includes('withdraw') && withdrawalEnded(line.one, plans?.(line.one) ?? null)) line.actions = line.actions.filter((one) => one !== 'withdraw');
      }
      // When a cancel would take effect, and what goes back then: the same day and sum the cancel itself comes to.
      const zone = await appZone(meta, ok.key.connectionId);
      const leaving = new Map<string, { takesAt: number | null; cancelBack: string | null; back: string | null }>();
      for (const { one, actions } of lines) {
        const ends = actions.includes('cancel') ? cancelEnds(one, plans?.(one) ?? null, { receivedAt: at, zone }) : null;
        const early = pays(one) ? (ends?.noticeEnd ?? noticeEndOf(one)) : null;
        const sum = early === null ? null : await noticeSum(meta, await repo.periodsOf(one.id), early, zone);
        leaving.set(one.id, { takesAt: ends?.endsAt ?? null, cancelBack: ends === null ? null : sum, back: ends === null ? sum : null });
      }
      const money = (one: Membership, amount: string | null) => (amount === null ? null : { amount, currency: one.currency });
      return reply.send({
        data: {
          member: shown.some((one) => memberOf(one) === person.customerKey && isCurrent(one, at)),
          memberships: lines.map(({ one, actions }) => ({
            id: one.id,
            for: memberOf(one) === person.customerKey ? null : memberOf(one),
            paidByOther: !pays(one),
            status: one.status,
            current: isCurrent(one, at),
            plan: one.planKey,
            nextPlan: one.nextPlanKey,
            quantity: one.quantity,
            way: one.way,
            paidThrough: iso(one.paidThrough),
            renewsAt: iso(one.cancelAtPeriodEnd ? null : one.renewsOn),
            trialEndsAt: iso(one.trialEndsAt),
            // A trial with a card that was cancelled paid nothing: it ends with the trial.
            endsAt: iso(endsAtOf(one)),
            givesBack: money(one, leaving.get(one.id)?.back ?? null),
            startedAt: new Date(one.createdAt).toISOString(),
            startsAt: iso(one.startsAt),
            service: one.way === 'provider' && pays(one) ? one.provider : null,
            graceEndsAt: one.status === 'past_due' ? iso(one.graceEndsAt) : null,
            pausesAt: one.status === 'ended' ? null : iso(one.pauseFrom),
            pause: pauses.get(one.id) ?? null,
            cancelTakesAt: iso(leaving.get(one.id)?.takesAt ?? null),
            cancelGivesBack: money(one, leaving.get(one.id)?.cancelBack ?? null),
            priceOffer: ((offer) => (offer === undefined ? null : { amount: offer.amount, previous: offer.previous, currency: offer.currency, from: new Date(offer.movesFrom).toISOString() }))(pays(one) ? offers.get(one.id) : undefined),
            coolingOffUntil: iso(pays(one) ? (cooling.get(one.id) ?? null) : null),
            actions,
          })),
        },
      });
    },
  );

  /** One action of a person on their own membership: the session, the row, the action, the audit. */
  function action<B extends { id: string }>(path: string, body: z.ZodType<B>, run: (input: { request: FastifyRequest; ok: Ok; person: MembershipPerson; membership: Membership; settings: MembershipSettings; entry: MembershipEntry; body: B }) => Promise<ActionAnswer | WithdrawAnswer>) {
    app.options(path, { schema: { hide: true } }, deps.preflight);
    app.post(path, { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body, response: { 200: membershipActionReply, ...errors } } }, async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const parsed = request.body as B;
      const found = await theirs(reply, ok, person, parsed.id);
      if (found === null) return reply;
      if (SELLS.has(path.split('/').pop()!) && !(await mayBuy(reply, ok))) return reply;
      if (!(await mayAct(path.split('/').pop()!, found.entry, found.membership))) return refuse(reply, NOT_ADMITTED);
      const answer = await run({ request, ok, person, ...found, body: parsed }).catch((error: unknown) => {
        if (isWriteConflict(error)) return null;
        throw error;
      });
      // Somebody saved the same rows at that moment, every time it was tried.
      if (answer === null) return fail(reply, 409, 'PUBLIC_SLOT_BUSY', 'Somebody changed this at the same moment. Try again in a moment.');
      if (!answer.ok) return refuse(reply, answer);
      // A period now due (an upgrade's difference): its pay page.
      const pay = 'pay' in answer ? answer.pay : undefined;
      let url = 'url' in answer ? (answer.url ?? null) : null;
      if (pay !== undefined) url = await payPage(request, ok, pay.periodsTable, pay.periodKey, found.membership.mode);
      if (pay !== undefined && url === null && (path.endsWith('/pay') || path.endsWith('/pause'))) return refuse(reply, { ok: false, code: 'SERVICE_AWAY', message: 'This cannot be paid online now. Try again later.' });
      await deps.auditWrite(request, ok, `membership.${path.split('/').pop()!}`, { membership: found.membership.id });
      return reply.send({ data: { done: true, url, ...('pending' in answer ? { refund: answer.refund, pending: answer.pending } : {}) } });
    });
  }

  async function planFor(request: FastifyRequest, ok: Ok, entry: MembershipEntry, key: string): Promise<MembershipPlan | null> {
    return (await plansOf(request, ok, entry))?.find((one) => one.key === key) ?? null;
  }

  /** Whether a member's service changes the price at once; one that cannot be reached is asked again when the member acts. */
  async function changesAtOnce(provider: string, mode: 'live' | 'test'): Promise<boolean> {
    const lookup = await deps.service.subscriptionFor(provider, mode);
    return !lookup.ok || lookup.provider.changesAtOnce !== false;
  }

  /** The oldest period of a membership still due, to be paid by its pay link. */
  async function duePeriodOf(membershipId: string): Promise<{ periodKey: string } | null> {
    const all = (await repo.periodsOf(membershipId)).filter((period) => period.state === 'due' && period.periodKey !== null);
    // A joining fee billed on its own is paid first: the period paid makes the member current.
    const due = all.find((period) => period.kind === 'fee') ?? all[0];
    return due === undefined ? null : { periodKey: due.periodKey! };
  }

  action('/public/memberships/pay', membershipActionBody, async ({ membership, entry }) => {
    if (membership.way !== 'link' || membership.status === 'ended') return { ok: false, code: 'NOT_NOW', message: 'Nothing is due on this membership.' };
    const due = await duePeriodOf(membership.id);
    if (due === null) return { ok: false, code: 'NOT_NOW', message: 'Nothing is due on this membership.' };
    return { ok: true, pay: { periodsTable: entry.periods.table, periodKey: due.periodKey } };
  });
  action('/public/memberships/cancel', membershipActionBody, async ({ request, ok, membership, entry }) => {
    const plan = (await ownPlans(request, ok, entry))(membership);
    const ends = cancelEnds(membership, plan, { receivedAt: now(), zone: await appZone(meta, ok.key.connectionId) });
    const answer = await cancelAtEnd(deps.signup, entry, membership, ends.paid, ends.noticeEnd);
    // One that ends because staff ended every membership is cancelled by its member too.
    return (await markCancelled(deps.signup, membership.id, 'member', now())) ? { ok: true } : answer;
  });
  action('/public/memberships/undo-cancel', membershipActionBody, async ({ membership, entry }) => undoCancel(deps.signup, entry, membership));
  action('/public/memberships/manage', membershipActionBody, async ({ ok, membership, entry, body }) => {
    const base = await deps.guestBase(ok.key.connectionId, ok.key.managedBy!);
    if (base === null) return { ok: false, code: 'SERVICE_AWAY', message: 'This cannot be done online now. Try again later.' };
    return manageCard(deps.signup, membership, { returnUrl: `${base.replace(/\/+$/, '')}${entry.returnTo}`, locale: body.locale ?? null });
  });
  action('/public/memberships/change', membershipChangeBody, async ({ request, ok, membership, settings, entry, body }) => {
    const plan = await planFor(request, ok, entry, body.plan);
    if (plan === null || !plan.active) return { ok: false, code: 'NOT_NOW', message: 'The plan cannot be changed now.' };
    const base = await deps.guestBase(ok.key.connectionId, ok.key.managedBy!);
    return changePlan(deps.signup, entry, membership, {
      plan,
      current: await planFor(request, ok, entry, membership.planKey),
      settings,
      when: body.when,
      returnUrl: base === null ? '' : `${base.replace(/\/+$/, '')}${entry.returnTo}`,
    });
  });

  /*
   * What an upgrade at once would charge now: the figure the member reads
   * before confirming. Writes nothing, here or at the service.
   */
  app.options('/public/memberships/preview', { schema: { hide: true } }, deps.preflight);
  app.post<{ Body: z.infer<typeof membershipPreviewBody> }>(
    '/public/memberships/preview',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads what an upgrade would charge; the member and their membership are not changed.') }, schema: { body: membershipPreviewBody, response: { 200: membershipPreviewReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const found = await theirs(reply, ok, person, request.body.id);
      if (found === null) return reply;
      const { membership, settings, entry } = found;
      if (!(await mayAct('change', entry, membership))) return refuse(reply, NOT_ADMITTED);
      const plan = await planFor(request, ok, entry, request.body.plan);
      if (plan === null || !plan.active) return refuse(reply, { ok: false, code: 'NOT_NOW', message: 'The plan cannot be changed now.' });
      const told = await previewUpgrade(deps.signup, entry, membership, { plan, current: await planFor(request, ok, entry, membership.planKey), settings });
      if (!told.ok) return refuse(reply, told);
      return reply.send({ data: { amount: told.amount, currency: told.currency, until: iso(told.until), then: told.then } });
    },
  );
  action('/public/memberships/join', membershipActionBody, async ({ request, ok, person, membership, settings, entry, body }) => {
    const plan = await planFor(request, ok, entry, membership.planKey);
    const base = await deps.guestBase(ok.key.connectionId, ok.key.managedBy!);
    const service = await signupService(ok, entry, membership.mode);
    if (plan === null || base === null) return { ok: false, code: 'NOT_NOW', message: 'This trial cannot be joined online now.' };
    const back = `${base.replace(/\/+$/, '')}${entry.returnTo}`;
    const joined = await joinFromTrial(
      deps.signup,
      { connectionId: membership.connectionId, appKey: membership.appKey, entry, settings, customerKey: membership.customerKey, email: person.email, locale: body.locale ?? null, plan, mode: membership.mode, service, successUrl: back, cancelUrl: `${back}${back.includes('?') ? '&' : '?'}left=1` },
      membership,
    );
    if (!joined.ok) return { ok: false, code: joined.code === 'SERVICE_AWAY' ? 'SERVICE_AWAY' : 'NOT_NOW', message: joined.message };
    return { ok: true, url: joined.next === 'page' ? joined.url : null };
  });
  app.options('/public/memberships/pause-preview', { schema: { hide: true } }, deps.preflight);
  app.post<{ Body: z.infer<typeof membershipPausePreviewBody> }>(
    '/public/memberships/pause-preview',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads what a pause would be; the membership is not changed.') }, schema: { body: membershipPausePreviewBody, response: { 200: membershipPausePreviewReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const found = await theirs(reply, ok, person, request.body.id);
      if (found === null) return reply;
      const told = await pauseTerms(deps.signup, found.entry, found.membership, (await ownPlans(request, ok, found.entry))(found.membership), request.body.periods ?? null);
      if (!told.ok) return refuse(reply, told);
      const { terms } = told;
      return reply.send({ data: { ...terms, from: new Date(terms.from).toISOString(), until: new Date(terms.until).toISOString(), termEndsAt: iso(terms.termEndsAt), termEndsAfter: iso(terms.termEndsAfter) } });
    },
  );
  action('/public/memberships/pause', membershipPauseBody, async ({ request, ok, membership, entry, body }) =>
    body.periods === undefined || body.quote === undefined ? payPause(deps.signup, entry, membership) : askPause(deps.signup, entry, membership, (await ownPlans(request, ok, entry))(membership), { periods: body.periods, quote: body.quote }),
  );
  action('/public/memberships/resume', membershipActionBody, async ({ request, ok, membership, settings, entry }) => endPause({ ...deps.signup, ...deps.staff, refund: deps.refundPause ?? deps.refund }, entry, settings, membership, (await ownPlans(request, ok, entry))(membership)));
  action('/public/memberships/withdraw', membershipActionBody, async ({ membership, entry }) => withdraw({ ...deps.signup, refund: deps.refund }, entry, membership));
  action('/public/memberships/accept-price', membershipActionBody, async ({ membership, entry }) => acceptPrice(deps.signup, entry, membership));
}
