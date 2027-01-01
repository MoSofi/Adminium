// SPDX-License-Identifier: MIT
/**
 * Admin → Payments → Memberships, and the member panel an app's staff open.
 *
 *   GET   /payments/memberships                 every member table: its settings and counts
 *   PATCH /payments/memberships/settings        the admin's switches for one member table
 *   GET   /payments/memberships/members         one table's memberships (a status, or those needing a look)
 *   GET   /payments/memberships/member          one membership with its periods, and what this person may do
 *   POST  /payments/memberships/action          one action on one membership
 *   POST  /payments/memberships/preview         what an upgrade at once would make due now
 *   POST  /payments/memberships/trials-early    end every no-card trial on a date, or take that back
 *   POST  /payments/memberships/end-every       end every membership at its period's end, take that back, or try again what is left
 *   POST  /payments/memberships/rehearse        walk a test membership through a renewal, a failure, a cancel
 *   GET   /payments/memberships/requests        one table's cancellations for a serious reason, open or decided
 *   POST  /payments/memberships/request         the owner's decision on one: accept (now, or on the day asked) or refuse
 *
 * ─── WHO MAY DO WHAT ─────────────────────────────────────────────────
 *
 * The settings, the counts and the lists are the payment managers'
 * (`payments.manage`, or `payments.view` to read). The front desk's right on
 * the install's members (`memberships:@:manage`) opens the panel of a member
 * whose row they read, and pause, resume, cancel at the end and undo it,
 * change at renewal, and a desk payment. Cancel now, a price move, ending a
 * trial early and every bulk action stay `payments.manage`. A refund is the
 * refund flow's own (`/payments/refunds`), by the period's payment. Every
 * change is a signed-in person's, never an API key's, and audited.
 *
 * A cancellation that came by letter or e-mail is recorded by the front desk
 * too (`record-cancel`), with the moment it arrived. A serious reason is read
 * and decided by the owners (Super Admins) only: the other payment managers
 * see that a request waits, never its reason.
 *
 * Switching memberships on is refused while the operator has payments off,
 * and before the rule for a failed renewal is chosen; switching on switches
 * on the app's periods table for payments, so a period can be paid online.
 * Switching off while live provider members pay is refused: the screen
 * offers ending every membership at its period's end first.
 */
import { PAYMENT_MODES, PORTAL_WARNINGS, type DemoSubscriptionBackend } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { keptPaymentsRepo, manifestsRepo, MEMBERSHIP_CANCELLED_BY, MEMBERSHIP_REQUEST_STATES, MEMBERSHIP_STATUSES, MEMBERSHIP_WAYS, membershipsRepo, payableProfilesRepo, type DsnCrypto, type Membership, type MembershipCancelRequest, type MembershipSettings, type MembershipSettingsChange, type MetaDb } from '@adminium/meta';
import { CANCEL_FIELDS, CANCEL_KINDS } from '@adminium/legal-kit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { tableRulesFor } from '../../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import { DESK_HAND_WAYS, handWaysNow, receiptOf, requireHandWay } from '../../payments/hand-ways.js';
import { HAND_REFERENCE_PREFIX } from '../../crud/write-service.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { grantKeyOn, installOnConnection } from '../../installs/resolve.js';
import { roleSlugFor } from '../../apps/manifest-roles.js';
import { NO_SECRETS } from '../../privacy/sources.js';
import { heldRoles } from '../../rbac/held-roles.js';
import { cancelAtEnd, cancelStands, CANCELLABLE_STATUSES, changePlan, checkPortals, portalWarningsOf, previewUpgrade, undoCancel, type ActionAnswer, type ActionDeps, type ActionRefused } from '../../memberships/actions.js';
import type { GiveBackDeps } from '../../memberships/give-back.js';
import { readPlan } from '../../memberships/link.js';
import { longTermPlans, planCurrency, planNow, type MembershipPlan } from '../../memberships/plans.js';
import { entryOf } from '../../memberships/settle.js';
import { checkSecondOff } from '../../memberships/stray.js';
import { cancelNow, deskPaid, endTrialEarly, movePrice, pauseMembership, resumeMembership, runningPeriod, unusedPart, type RefundFn, type EndRefund } from '../../memberships/staff.js';
import { decideRequest, recordLetter, refundOf, DECISION_NOTE_MAX } from '../../memberships/requests.js';
import { endingOf, memberPageOf } from '../../memberships/uk.js';
import { priceConsentOn } from '../../memberships/price-consent.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { LOCALES } from '@adminium/i18n';
import { askEndEvery, END_EVERY_UNDO_MS, endEveryJob, endEveryNow } from '../../memberships/end-every.js';
import { rehearse, rehearseStepsOf, REHEARSE_STEPS } from '../../memberships/rehearse.js';
import { endTrialsEarly, trialsEarlyState, undoEndTrialsEarly } from '../../memberships/trials.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { pkOfRowKey, resolvePayable, type PayableSources } from '../../payments/payables.js';
import { createPublicViews } from '../../public-api/runtime.js';
import type { PermissionSet } from '../../rbac/resolver.js';
import { mayRecordOn } from '../../payments/record-right.js';
import { sampleListsOfPaid, setPaidStatus, writePaymentRow } from '../../payments/record.js';
import type { StillToGive } from '../../payments/refunds.js';
import { appMembershipsPermission, PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import type { TrialPolicy } from '../../trial/policy.js';
import { refuseUnlessAllowed } from '../../trial/refuse.js';

export interface MembershipStaffDeps {
  meta: MetaDb;
  sources: PayableSources;
  actions: ActionDeps & Partial<Pick<GiveBackDeps, 'appName' | 'hub'>>;
  /** A period's charge given back through the refund flow, as this person. */
  refund(request: FastifyRequest, attemptId: string, amount: string, key: string, still?: StillToGive): Promise<boolean>;
  policy: Pick<TrialPolicy, 'allows'>;
  app: FastifyInstance;
  /** The demo payment service the test panel walks test memberships through; null where it is off. */
  demo: DemoSubscriptionBackend | null;
  /** The rows of an app's plans table, by their key, at most a page: what a change of plan picks from. None when not given. */
  plansOf?: (connectionId: string, table: string) => Promise<{ key: string; row: Record<string, unknown> }[]>;
  /** Whether this person reaches a member's row under their own grants and row limits; the record page's own check when not given. */
  reachesRow?: (request: FastifyRequest, connectionId: string, table: string, key: string) => Promise<boolean>;
  /** The payment services with a recurring half loaded, by key: whose card page warnings Studio shows. None when not given. */
  subscriptionServices?: () => readonly string[];
  /** What seals a serious reason and the address it came from (the cancel page's own); without it, none is read or recorded. */
  crypto?: DsnCrypto;
}

const planLine = z.object({ key: z.string(), name: z.string(), amount: z.string(), currency: z.string(), interval: z.string(), intervalCount: z.number().int(), active: z.boolean() });

const id = z.string().min(1).max(64);
const settingsView = z.object({
  id: z.string(),
  version: z.number().int(),
  connectionId: z.string(),
  appKey: z.string(),
  membersTable: z.string(),
  enabled: z.boolean(),
  upgradesAtOnce: z.boolean(),
  trialsOn: z.boolean(),
  trialsNeedCard: z.boolean(),
  trialCredits: z.boolean(),
  failedRule: z.enum(['lock', 'grace', 'provider']).nullable(),
  graceDays: z.number().int().nullable(),
  linkGraceDays: z.number().int().nullable(),
  renewDaysBefore: z.number().int().nullable(),
  ways: z.array(z.enum(MEMBERSHIP_WAYS)),
  /** The UK subscription rules set by hand, or null: as the business's country says. */
  ukRules: z.enum(['on', 'off']).nullable(),
  /** Whether a dearer price waits for the member's yes, set by hand; null: as the business's country says (Germany). */
  priceConsent: z.enum(['on', 'off']).nullable(),
  /** Whether the US second price notice goes out, set by hand; null: as the business's country says (the United States). */
  usNotices: z.enum(['on', 'off']).nullable(),
});
const countsView = z.object({
  current: z.number().int(),
  trial: z.number().int(),
  pastDue: z.number().int(),
  ending: z.number().int(),
  lapsed: z.number().int(),
  paused: z.number().int(),
  pausing: z.number().int(),
  signupsOpen: z.number().int(),
  needsLook: z.number().int(),
  ended: z.number().int(),
  /** Cancellations for a serious reason waiting for the owner's decision. */
  requests: z.number().int(),
});
const endEveryView = z.object({ at: z.string(), count: z.number().int(), undone: z.boolean(), undoUntil: z.string().nullable(), atOnce: z.number().int(), running: z.boolean(), undoing: z.boolean(), undoneAt: z.string().nullable(), back: z.number().int(), left: z.object({ own: z.number().int(), atOnce: z.number().int(), over: z.number().int() }).nullable(), stopped: z.object({ undo: z.boolean(), left: z.number().int(), at: z.string() }).nullable() }).nullable();
/** An active plan whose minimum term binds members longer than 24 months, warned of on the card. */
const longTermView = z.object({ key: z.string(), name: z.string(), months: z.number().int() });
/** What a service's default card page lets a member do beyond the engine's own, as the service last said: the admin closes it at the service. */
const portalWarningView = z.object({ provider: z.string(), mode: z.enum(PAYMENT_MODES), warnings: z.array(z.enum(PORTAL_WARNINGS)) });
const tablesReply = z.object({
  data: z.object({
    canManage: z.boolean(),
    tables: z.array(z.object({ settings: settingsView, counts: countsView, endEvery: endEveryView, trialsEarly: z.object({ endsAt: z.string(), count: z.number().int() }).nullable(), longTerms: z.array(longTermView), trialCredits: z.boolean(), portalWarnings: z.array(portalWarningView) })),
  }),
});

const memberView = z.object({
  id: z.string(),
  memberKey: z.string().nullable(),
  customerKey: z.string(),
  way: z.enum(MEMBERSHIP_WAYS),
  provider: z.string().nullable(),
  mode: z.enum(['test', 'live']),
  status: z.enum(MEMBERSHIP_STATUSES),
  planKey: z.string(),
  nextPlanKey: z.string().nullable(),
  priceAmount: z.string(),
  currency: z.string(),
  quantity: z.number().int(),
  paidThrough: z.string().nullable(),
  renewsOn: z.string().nullable(),
  cancelAtPeriodEnd: z.boolean(),
  /** When one that is cancelled ends: with what is paid, on a later day asked for, or by the member's notice; null while it goes on. */
  endsAt: z.string().nullable(),
  trialEndsAt: z.string().nullable(),
  /** The day it starts and is first charged, where that is after the day it was joined; null otherwise. */
  startsAt: z.string().nullable(),
  pauseFrom: z.string().nullable(),
  /** The day a member's own pause ends and it resumes by itself; null for one staff made. */
  pauseUntil: z.string().nullable(),
  priceMoveFrom: z.string().nullable(),
  needsLook: z.boolean(),
  needsLookReason: z.string().nullable(),
  signupOpen: z.boolean(),
  /** Until when an open sign-up's page lasts; null when none is open or it lasts until used. */
  signupExpiresAt: z.string().nullable(),
  /** When a past-due member's grace ends under the rule in force; null outside a grace. */
  graceEndsAt: z.string().nullable(),
  createdAt: z.string(),
  endedAt: z.string().nullable(),
  /** How the cancel that stands arrived: the cancel page (signed in or not) or a letter staff recorded; null for one made signed in, or none. */
  cancelledBy: z.enum(MEMBERSHIP_CANCELLED_BY).nullable(),
  /** When that cancel arrived. */
  cancelReceivedAt: z.string().nullable(),
});
/** The requests a role's count looks at: more waiting than that is a number nobody acts on one by one. */
const COUNTED_MOST = 200;

/** Every price offered on a member table that needs a yes, and the answer to each: the newest of each membership. */
const offersReply = z.object({
  data: z.object({
    offers: z.array(
      z.object({
        /** The membership, and the app's own row of it. */
        id: z.string(),
        memberKey: z.string().nullable(),
        planKey: z.string(),
        status: z.string(),
        amount: z.string(),
        previous: z.string(),
        currency: z.string(),
        movesFrom: z.string(),
        offeredAt: z.string(),
        /** The day they said yes; null while they have not. */
        acceptedAt: z.string().nullable(),
      }),
    ),
    /** `after` of the next page; null on the last. */
    next: z.string().nullable(),
  }),
});

/** A dearer price offered where it needs the member's yes, and whether they gave it. */
const offerView = z.object({ amount: z.string(), previous: z.string(), currency: z.string(), movesFrom: z.string(), offeredAt: z.string(), acceptedAt: z.string().nullable() }).nullable();
/** A cancellation for a serious reason. `reason` only for the owners; `null` with `reasonHidden` for everyone else. */
const requestView = z.object({
  id: z.string(),
  membershipId: z.string(),
  memberKey: z.string().nullable(),
  planKey: z.string().nullable(),
  source: z.enum(MEMBERSHIP_CANCELLED_BY),
  state: z.enum(MEMBERSHIP_REQUEST_STATES),
  receivedAt: z.string(),
  wishedOn: z.string().nullable(),
  fallbackAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  refund: z.string().nullable(),
  note: z.string().nullable(),
  decidedAt: z.string().nullable(),
  reason: z.string().nullable(),
  reasonHidden: z.boolean(),
  /** What ending it now would give back of the period running now, pre-filled; null when nothing was paid online for it. */
  unused: z.string().nullable(),
  /** What ending it on the day asked would give back of the period running then, pre-filled; null as above, or with no day asked. */
  unusedAsked: z.string().nullable(),
  currency: z.string().nullable(),
});
const requestsReply = z.object({ data: z.object({ requests: z.array(requestView), mayDecide: z.boolean() }) });
const decisionBody = z.discriminatedUnion('decision', [
  z.object({ id, decision: z.literal('accept'), end: z.enum(['now', 'asked']), refund: z.string().regex(/^\d{1,12}(\.\d{1,4})?$/).nullable() }).strict(),
  z.object({ id, decision: z.literal('refuse'), note: z.string().trim().min(1).max(DECISION_NOTE_MAX) }).strict(),
]);
/** A refund the payment service did not make: how much is owed to the member, and why, in the service's words. */
const owedView = z.object({ amount: z.string(), reason: z.string().nullable() });
/** What became of the refund staff gave with an end: `refunded` with the `amount` on its way, or what is owed. */
const refundReply = {
  refunded: z.boolean().nullable(),
  amount: z.string().optional(),
  owed: owedView.optional(),
  /** The payment is disputed: this sum waits for the bank to decide, and nobody pays it another way. */
  disputed: z.string().optional(),
  /** The member withdrew at the same moment: that decided what goes back. */
  withdrew: z.boolean().optional(),
};
const decisionReply = z.object({ data: z.object({ request: requestView, ...refundReply }) });
const periodView = z.object({
  id: z.string(),
  kind: z.enum(['period', 'difference', 'fee', 'trial']),
  state: z.enum(['open', 'due', 'paid', 'failed', 'refunded', 'disputed', 'void']),
  amount: z.string(),
  currency: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  /** The online payment it was paid by, for the refund flow; null for one paid at the desk or not paid. */
  attemptId: z.string().nullable(),
  periodKey: z.string().nullable(),
  /** The service that charged it; null for a period paid by link or at the desk. */
  provider: z.string().nullable(),
  /** The service's own words for its last failed charge; null once paid. */
  failureMessage: z.string().nullable(),
  /** When the member's bank opened a dispute on it. */
  disputedAt: z.string().nullable(),
});
export const STAFF_ACTIONS = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'upgrade', 'desk-payment', 'cancel-now', 'move-price', 'end-trial', 'record-cancel'] as const;
const DESK_ACTIONS: readonly (typeof STAFF_ACTIONS)[number][] = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'desk-payment', 'record-cancel'];
const memberReply = z.object({
  data: z.object({
    membership: memberView,
    periods: z.array(periodView),
    actions: z.array(z.enum(STAFF_ACTIONS)),
    /** The ways a desk payment is recorded here (`payments/hand-ways.ts`). */
    deskWays: z.array(z.enum(DESK_HAND_WAYS)),
    /** What cancel now offers back of the period running now, or null when nothing was paid online for it. */
    unused: z.object({ periodId: z.string(), amount: z.string() }).nullable(),
    /** The test panel's steps for a test membership; empty for a live one, or for a person who may not rehearse. */
    rehearse: z.array(z.enum(REHEARSE_STEPS)),
    /** The plan it is on, as its row reads now; null when the row is gone or does not read whole. */
    plan: planLine.nullable(),
    /** The plans it may change to: the active ones of its currency, not its own. */
    plans: z.array(planLine),
    /** Whether this person may give a period's payment back (the refund flow's right). */
    mayRefund: z.boolean(),
    /** The newest price offered that needs the member's yes, and their answer; null when none. */
    priceOffer: offerView,
    /** Whether a dearer price waits for the member's yes on this table (the switch, or a German shop). */
    priceConsent: z.boolean(),
    /** Cancellations of it for a serious reason, newest first (the reason only for the owners). */
    requests: z.array(requestView),
  }),
});
/** A record page's question: the membership of this record, or null when it has none this person may see. */
const recordReply = z.object({ data: memberReply.shape.data.nullable() });
const membersReply = z.object({ data: z.object({ memberships: z.array(memberView), more: z.boolean() }) });

const actionBody = z.discriminatedUnion('action', [
  z.object({ id, action: z.enum(['pause', 'resume', 'cancel', 'undo-cancel', 'move-price']) }).strict(),
  z.object({ id, action: z.literal('change'), plan: z.string().min(1).max(255) }).strict(),
  z.object({ id, action: z.literal('upgrade'), plan: z.string().min(1).max(255) }).strict(),
  z.object({ id, action: z.literal('desk-payment'), periodId: id, way: z.enum(DESK_HAND_WAYS), reference: z.string().max(64).nullable(), key: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/) }).strict(),
  z.object({ id, action: z.literal('cancel-now'), refund: z.string().regex(/^\d{1,12}(\.\d{1,4})?$/).nullable() }).strict(),
  z.object({ id, action: z.literal('end-trial'), endsAt: z.string().datetime() }).strict(),
  /** A cancellation that arrived by letter or e-mail, with the moment it arrived: that moment sets the end. */
  z
    .object({
      id,
      action: z.literal('record-cancel'),
      receivedAt: z.string().datetime(),
      kind: z.enum(CANCEL_KINDS),
      reason: z.string().trim().max(CANCEL_FIELDS.reason.max).nullable(),
      endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      locale: z.enum(LOCALES.map((one) => one.tag) as [string, ...string[]]).optional(),
    })
    .strict(),
]);
const actionReply = z.object({
  data: z.object({
    done: z.literal(true),
    ...refundReply,
    /** A dearer price that needs the member's yes was offered, not moved. */
    offered: z.boolean().optional(),
    /** When a recorded cancellation ends it, and whether a serious reason waits for the owner. */
    endsAt: z.string().nullable().optional(),
    request: z.boolean().optional(),
  }),
});
const previewBody = z.object({ id, plan: z.string().min(1).max(255) }).strict();
/** What an upgrade at once makes due now, then each period's price after it. */
const previewReply = z.object({ data: z.object({ amount: z.string(), currency: z.string(), until: z.string().nullable(), then: z.string() }) });
const trialsBody = z.union([z.object({ settingsId: id, endsAt: z.string().datetime() }).strict(), z.object({ settingsId: id, undo: z.literal(true) }).strict()]);
const trialsReply = z.object({ data: z.object({ moved: z.number().int() }) });
const settingsBody = z
  .object({
    id,
    version: z.number().int(),
    change: z
      .object({
        enabled: z.boolean(),
        upgradesAtOnce: z.boolean(),
        trialsOn: z.boolean(),
        trialsNeedCard: z.boolean(),
        trialCredits: z.boolean(),
        failedRule: z.enum(['lock', 'grace', 'provider']),
        graceDays: z.number().int().min(1).max(30).nullable(),
        linkGraceDays: z.number().int().min(1).max(30).nullable(),
        renewDaysBefore: z.number().int().min(1).max(60).nullable(),
        ways: z.array(z.enum(MEMBERSHIP_WAYS)).min(1).max(3),
        ukRules: z.enum(['on', 'off']).nullable(),
        priceConsent: z.enum(['on', 'off']).nullable(),
        usNotices: z.enum(['on', 'off']).nullable(),
      })
      .partial()
      .strict(),
  })
  .strict();

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());

/** A desk payment's way, as a refusal names it. */
const WAY_WORDS: Record<(typeof DESK_HAND_WAYS)[number], string> = { card: 'card', cash: 'cash', 'bank-transfer': 'bank transfer', 'till-receipt': 'till receipt' };

/** Whether a column takes a value: the values its database or its admin fixed, when it has any. */
function columnTakes(found: { table: ResolvedTable; target: { view: SnapshotView } }, column: string, value: string): boolean {
  if (!found.table.columns.has(column)) return true;
  const check = tableRulesFor({ view: found.target.view, table: found.table })?.checks.find((one) => one.column === column);
  if (check?.enumValues !== undefined && !check.enumValues.includes(value)) return false;
  if (check?.options !== undefined && !check.options.includes(value)) return false;
  return true;
}

export function viewOfMembership(one: Membership, at: number): z.infer<typeof memberView> {
  return {
    id: one.id,
    memberKey: one.memberKey,
    customerKey: one.customerKey,
    way: one.way,
    provider: one.provider,
    mode: one.mode,
    status: one.status,
    planKey: one.planKey,
    nextPlanKey: one.nextPlanKey,
    priceAmount: one.priceAmount,
    currency: one.currency,
    quantity: one.quantity,
    paidThrough: iso(one.paidThrough),
    renewsOn: iso(one.renewsOn),
    cancelAtPeriodEnd: one.cancelAtPeriodEnd,
    endsAt: iso(endingOf(one)),
    trialEndsAt: iso(one.trialEndsAt),
    startsAt: iso(one.startsAt),
    pauseFrom: iso(one.pauseFrom),
    pauseUntil: iso(one.pauseUntil),
    priceMoveFrom: iso(one.priceMoveFrom),
    needsLook: one.needsLook,
    needsLookReason: one.needsLookReason,
    signupOpen: one.signupRef !== null && one.subscriptionRef === null && one.status !== 'ended' && (one.signupExpiresAt === null || one.signupExpiresAt > at),
    signupExpiresAt: one.signupRef !== null && one.subscriptionRef === null ? iso(one.signupExpiresAt) : null,
    graceEndsAt: one.status === 'past_due' ? iso(one.graceEndsAt) : null,
    createdAt: new Date(one.createdAt).toISOString(),
    endedAt: iso(one.endedAt),
    // Shown while the cancel stands: one taken back at the service leaves no mark to read.
    cancelledBy: endingOf(one) === null ? null : one.cancelledBy,
    cancelReceivedAt: endingOf(one) === null ? null : iso(one.cancelReceivedAt),
  };
}

function settingsViewOf(settings: MembershipSettings): z.infer<typeof settingsView> {
  const { id: settingsId, version, connectionId, appKey, membersTable, enabled, upgradesAtOnce, trialsOn, trialsNeedCard, trialCredits, failedRule, graceDays, linkGraceDays, renewDaysBefore, ways, ukRules, priceConsent, usNotices } = settings;
  return { id: settingsId, version, connectionId, appKey, membersTable, enabled, upgradesAtOnce, trialsOn, trialsNeedCard, trialCredits, failedRule, graceDays, linkGraceDays, renewDaysBefore, ways, ukRules, priceConsent, usNotices };
}

/** What each staff action asks for beyond the panel: a payment manager's right, or the front desk's. */
export function staffActionsOf(membership: Membership, rights: { manage: boolean; desk: boolean }, settings?: Pick<MembershipSettings, 'upgradesAtOnce'> | null): (typeof STAFF_ACTIONS)[number][] {
  const out: (typeof STAFF_ACTIONS)[number][] = [];
  const running = CANCELLABLE_STATUSES.includes(membership.status);
  if (membership.status === 'active' && !membership.cancelAtPeriodEnd && membership.pauseFrom === null && membership.way !== 'trial') out.push('pause');
  if (membership.status === 'paused' || membership.pauseFrom !== null) out.push('resume');
  if (running && !membership.cancelAtPeriodEnd) out.push('cancel');
  // A card membership ended at once at its service (a paused one) keeps only its paid days: nothing to take back there.
  if ((membership.cancelAtPeriodEnd || (membership.status === 'cancelling' && membership.way !== 'provider')) && membership.status !== 'ended') out.push('undo-cancel');
  if (['active', 'trialing'].includes(membership.status) && !membership.cancelAtPeriodEnd) out.push('change');
  // An upgrade at once by staff is a pay-link member's only: its difference is a due period the desk can take. A card member's
  // service may ask the member to confirm the charge on its own page, which staff cannot do for them.
  if (settings?.upgradesAtOnce === true && membership.way === 'link' && membership.status === 'active' && !membership.cancelAtPeriodEnd) out.push('upgrade');
  if (membership.way === 'link' && membership.status !== 'ended') out.push('desk-payment');
  if (membership.status !== 'ended') out.push('cancel-now');
  if (running && !membership.cancelAtPeriodEnd && membership.way !== 'trial') out.push('move-price');
  if (membership.way === 'trial' && membership.status === 'trialing') out.push('end-trial');
  // A cancellation by letter or e-mail: while it runs, even one ending already (a serious reason may still come by post).
  if (running || membership.status === 'cancelling') out.push('record-cancel');
  return out.filter((action) => rights.manage || (rights.desk && DESK_ACTIONS.includes(action)));
}

export function membershipStaffRoutes(deps: MembershipStaffDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const repo = membershipsRepo(meta);
  const now = () => (deps.actions.now ?? Date.now)();

  const signedIn = (request: FastifyRequest): { id: string; label: string } => {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('Memberships are changed by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
    const user = (request as unknown as { user?: { id?: string; name?: string | null; email?: string | null } }).user;
    if (user?.id === undefined) throw new UnauthorizedError();
    return { id: user.id, label: user.name?.trim() || user.email || 'someone' };
  };
  const canRead = async (request: FastifyRequest) => (await request.can(PERMISSIONS.paymentsManage)) || (await request.can(PERMISSIONS.paymentsView));

  /** This person's rights on one membership: the payment managers', or the front desk's on a member row they read. */
  const views = createPublicViews(meta);

  /** Whether this person reaches the member's row under their own row limits; a row they cannot be shown is one they do not reach. */
  async function reachesMember(request: FastifyRequest, membership: Membership): Promise<boolean> {
    if (membership.memberKey === null) return false;
    if (deps.reachesRow !== undefined) return deps.reachesRow(request, membership.connectionId, membership.membersTable, membership.memberKey);
    const found = await deps.sources.table(membership.connectionId, membership.membersTable);
    if (found === null) return false;
    const table = found.table;
    if (!(await request.can(`table:${membership.connectionId}:${table.id}:read`))) return false;
    const pk = table.primaryKey.length === 1 ? pkOfRowKey(table, membership.memberKey) : null;
    const set = (request as unknown as { rbacResolution?: PermissionSet }).rbacResolution;
    const view = set === undefined ? null : await views.viewFor(membership.connectionId);
    if (pk === null || set === undefined || view === null || !view.model.tables.some((one) => one.id === table.id)) return false;
    const context = await rowLimitContextOf(meta, set, membership.connectionId, view.model);
    // No row limits: the read right is the whole answer.
    if (context === null) return true;
    return (await fetchVisible(context, found.target.db, table, pk, 'read')) !== undefined;
  }

  async function rightsOn(request: FastifyRequest, membership: Membership): Promise<{ manage: boolean; desk: boolean; read: boolean }> {
    const manage = await request.can(PERMISSIONS.paymentsManage);
    // The front desk's right reaches a member whose row they read, under their own row limits.
    const desk = (await request.can(appMembershipsPermission(await grantKeyOn(meta, membership.appKey, membership.connectionId)))) && (await reachesMember(request, membership));
    return { manage, desk, read: manage || desk || (await request.can(PERMISSIONS.paymentsView)) };
  }

  async function found(membershipId: string): Promise<{ membership: Membership; settings: MembershipSettings; entry: MembershipEntry }> {
    const membership = await repo.get(membershipId);
    const settings = membership === null ? null : await repo.settingsFor(membership);
    const entry = settings === null ? null : await entryOf(settings);
    if (membership === null || settings === null || entry === null) throw new NotFoundError('No such membership.');
    return { membership, settings, entry };
  }

  /** Whether this person reads and decides a serious reason: an owner (Super Admin). */
  const isOwner = async (request: FastifyRequest): Promise<boolean> => (await deps.app.rbac.resolve(request)).superAdmin === true;

  /** What became of a refund, as an answer says it. Why the service refused is for who manages payments. */
  const refundSaid = (answer: Omit<EndRefund, 'refunded'> & { refunded?: boolean | null }, manage: boolean) => ({
    refunded: answer.refunded ?? null,
    ...(answer.amount === undefined ? {} : { amount: answer.amount }),
    ...(answer.owed === undefined ? {} : { owed: { amount: answer.owed.amount, reason: manage ? answer.owed.reason : null } }),
    ...(answer.bank === undefined ? {} : { disputed: answer.bank }),
    ...(answer.withdrew === undefined ? {} : { withdrew: answer.withdrew }),
  });

  /** A request as staff see it: the reason only for an owner, the refunds pre-filled. One that has ended meanwhile offers what was unused on that day, unless its money was seen to then. */
  async function requestViewOf(one: MembershipCancelRequest, owner: boolean, at: number): Promise<z.infer<typeof requestView>> {
    const membership = await repo.get(one.membershipId);
    let reason: string | null = null;
    if (owner && deps.crypto !== undefined) {
      try {
        reason = deps.crypto.decrypt(one.reason);
      } catch {
        reason = null;
      }
    }
    const from = membership?.endedAt ?? at;
    const during = membership === null || one.state !== 'open' || membership.withdrawal !== null ? null : await runningPeriod({ meta }, membership, from);
    const running = during?.endRefund == null || membership?.endedAt === null ? during : null;
    const then = membership === null || one.state !== 'open' || membership.endedAt !== null || one.wishedOn === null || one.wishedOn <= at ? null : await runningPeriod({ meta }, membership, one.wishedOn);
    return {
      id: one.id,
      membershipId: one.membershipId,
      memberKey: membership?.memberKey ?? null,
      planKey: membership?.planKey ?? null,
      source: one.source,
      state: one.state,
      receivedAt: new Date(one.receivedAt).toISOString(),
      wishedOn: iso(one.wishedOn),
      fallbackAt: iso(one.fallbackAt),
      endsAt: iso(one.endsAt),
      refund: one.refund,
      note: one.note,
      decidedAt: iso(one.decidedAt),
      reason,
      reasonHidden: !owner,
      unused: running === null || running.attemptId === null ? null : unusedPart(running, from),
      unusedAsked: then === null || then.attemptId === null ? null : unusedPart(then, one.wishedOn!),
      currency: membership?.currency ?? null,
    };
  }

  /** `manage`: who asks manages payments, and reads what the payment service said of it. */
  const refusal = (answer: ActionRefused, manage = false): never => {
    throw new ValidationFailedError(answer.message, { reason: answer.code.toLowerCase().replaceAll('_', '-'), ...(manage && answer.said !== undefined ? { said: answer.said } : {}) });
  };

  return async (app) => {
    tagRoutes(app, 'staff');

    app.get('/payments/memberships', { config: { audit: auditExempt('Reads the member tables, their switches and counts; writes nothing.') }, schema: { response: { 200: tablesReply } } }, async (request) => {
      if (!(await canRead(request))) throw new ForbiddenError('Seeing memberships needs payments.manage or payments.view.');
      const tables: z.infer<typeof tablesReply>['data']['tables'] = [];
      const portals = await portalWarningsOf(meta, deps.subscriptionServices?.() ?? []);
      for (const connectionId of await repo.connectionsWithSettings()) {
        for (const settings of await repo.settingsOfConnection(connectionId)) {
          const counts = await repo.countsOf(settings);
          const by = (status: Membership['status']) => counts.byStatus[status] ?? 0;
          const ending = await endEveryNow({ meta }, settings);
          const early = await trialsEarlyState({ meta }, settings);
          const entry = await entryOf(settings);
          const planRows = entry === null || deps.plansOf === undefined ? [] : await deps.plansOf(connectionId, entry.plans.table).catch(() => []);
          tables.push({
            longTerms: entry === null ? [] : longTermPlans(entry, planRows),
            // Whether the app gives credits in a no-card trial when the switch is on.
            trialCredits: entry?.periods.trials === true,
            // Only where members pay at a service: a pay-link or trial-only table has no card page there.
            portalWarnings: settings.ways.includes('provider') ? portals : [],
            trialsEarly: early === null ? null : { endsAt: new Date(early.endsAt).toISOString(), count: early.count },
            endEvery: ending === null ? null : { at: new Date(ending.at).toISOString(), count: ending.ended.length, undone: ending.undone, undoUntil: ending.undoUntil === null ? null : new Date(ending.undoUntil).toISOString(), atOnce: ending.atOnce.length, running: ending.running, undoing: ending.undoing, undoneAt: ending.undoneAt === null ? null : new Date(ending.undoneAt).toISOString(), back: ending.back, left: ending.left, stopped: ending.stopped === null ? null : { undo: ending.stopped.undo, left: ending.stopped.n, at: new Date(ending.stopped.at).toISOString() } },
            settings: settingsViewOf(settings),
            counts: {
              current: by('active'),
              trial: by('trialing'),
              pastDue: by('past_due'),
              ending: by('cancelling') + counts.ending,
              lapsed: by('lapsed'),
              paused: by('paused'),
              pausing: counts.pausing,
              signupsOpen: counts.signupsOpen,
              needsLook: counts.needsLook,
              ended: by('ended'),
              requests: await repo.countOpenRequests(settings),
            },
          });
        }
      }
      return { data: { canManage: await request.can(PERMISSIONS.paymentsManage), tables } };
    });

    app.patch('/payments/memberships/settings', { config: { audit: audited('rbac') }, schema: { body: settingsBody, response: { 200: z.object({ data: settingsView }) } } }, async (request) => {
      const person = signedIn(request);
      if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Changing memberships needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
      const settings = (await repo.connectionsWithSettings()).length === 0 ? null : await settingsById(request.body.id);
      if (settings === null) throw new NotFoundError('No such member table.');
      const { change } = request.body;
      const switchingOn = change.enabled === true && !settings.enabled;
      if (switchingOn) refuseUnlessAllowed(deps.policy, 'paymentProviders', 'The operator has switched payments off for this installation, so memberships cannot be switched on.');
      // On means a renewal may fail: what happens then is chosen first.
      if ((change.enabled ?? settings.enabled) && (change.failedRule ?? settings.failedRule) === null) {
        throw new ValidationFailedError('Choose what happens when a renewal fails first.', { field: 'failedRule', reason: 'rule-empty' });
      }
      if (change.enabled === false && settings.enabled) {
        const live = (await repo.ofTable(settings, { statuses: CANCELLABLE_STATUSES, limit: 200 })).filter((one) => one.way === 'provider' && !one.cancelAtPeriodEnd);
        const count = live.length;
        if (count > 0) throw new ValidationFailedError(`${count === 1 ? '1 member pays' : `${String(count)} members pay`} through a payment service. End every membership at the end of its period first.`, { reason: 'live-members', count });
      }
      // Credits in a no-card trial come as a trial period: an app whose periods take none gives nothing for them.
      if (change.trialCredits === true && (await entryOf(settings))?.periods.trials !== true) {
        throw new ValidationFailedError('This app gives no credits during a free trial.', { field: 'trialCredits', reason: 'trial-credits' });
      }
      if (change.failedRule === 'provider' && settings.ways.includes('link') && (change.linkGraceDays ?? settings.linkGraceDays) === null) {
        throw new ValidationFailedError('Pay-link members have no payment service to give up: set their days of grace.', { field: 'linkGraceDays', reason: 'link-grace' });
      }
      const changed = await repo.changeSettings(settings.id, request.body.version, change as MembershipSettingsChange, person.id, now());
      if (changed === null) throw new ValidationFailedError('These settings changed meanwhile. Look again.', { reason: 'stale' });
      await deps.app.rbac.audit(request, { category: 'payments', action: 'payments.memberships.settings', changes: { before: settingsViewOf(settings), after: settingsViewOf(changed) } });
      if (switchingOn) await periodsPayable(request, changed);
      // Each service's card page made or re-checked now, so its warnings show before any member opens it.
      if (changed.enabled && changed.ways.includes('provider') && (switchingOn || change.ways !== undefined)) await checkPortals(deps.actions, deps.subscriptionServices?.() ?? []);
      return { data: settingsViewOf(changed) };
    });

    /** Memberships switched on: the app's periods table switched on for payments too, as Payments → Apps does it, and audited the same. */
    async function periodsPayable(request: FastifyRequest, settings: MembershipSettings): Promise<void> {
      const entry = await entryOf(settings);
      if (entry === null) return;
      const profiles = payableProfilesRepo(meta);
      const profile = await profiles.byTable(settings.connectionId, entry.periods.table);
      // Only the app's own, and only one whose mapping still reads: the payables screen says why another is off.
      if (profile === null || profile.enabled || profile.ownerApp !== settings.appKey || (profile.mapping === null && profile.shape === null)) return;
      await profiles.update(profile.id, { enabled: true }, now());
      await deps.app.rbac.audit(request, { category: 'payments', action: 'payments.payable.resumed', changes: { after: { id: profile.id, connectionId: profile.connectionId, tableId: profile.tableName, enabled: true } } });
    }

    async function settingsById(settingsId: string): Promise<MembershipSettings | null> {
      for (const connectionId of await repo.connectionsWithSettings()) {
        const one = (await repo.settingsOfConnection(connectionId)).find((settings) => settings.id === settingsId);
        if (one !== undefined) return one;
      }
      return null;
    }

    app.get(
      '/payments/memberships/members',
      {
        config: { audit: auditExempt('Reads one member table’s memberships; writes nothing.') },
        schema: { querystring: z.object({ settingsId: id, status: z.enum(MEMBERSHIP_STATUSES).optional(), needsLook: z.enum(['1']).optional(), before: id.optional() }).strict(), response: { 200: membersReply } },
      },
      async (request) => {
        if (!(await canRead(request))) throw new ForbiddenError('Seeing memberships needs payments.manage or payments.view.');
        const settings = await settingsById(request.query.settingsId);
        if (settings === null) throw new NotFoundError('No such member table.');
        const page = await repo.ofTable(settings, { ...(request.query.status === undefined ? {} : { statuses: [request.query.status] }), needsLook: request.query.needsLook === '1', before: request.query.before ?? null, limit: 51 });
        const at = now();
        return { data: { memberships: page.slice(0, 50).map((one) => viewOfMembership(one, at)), more: page.length > 50 } };
      },
    );

    app.get(
      '/payments/memberships/member',
      { config: { audit: auditExempt('Reads one membership and its periods; writes nothing.') }, schema: {
          querystring: z.union([z.object({ id }).strict(), z.object({ settingsId: id, memberKey: z.string().min(1).max(255) }).strict(), z.object({ connectionId: id, table: z.string().min(1).max(128), memberKey: z.string().min(1).max(255) }).strict()]),
          response: { 200: recordReply },
        },
      },
      async (request) => {
        const query = request.query;
        let membership: Membership | null;
        if ('id' in query) membership = await repo.get(query.id);
        else if ('connectionId' in query) {
          // A record page of a member table: the record's membership, the newest.
          const settings = (await repo.settingsOfConnection(query.connectionId)).find((one) => one.membersTable === query.table) ?? null;
          membership = settings === null ? null : ((await repo.forMember(settings, query.memberKey))[0] ?? null);
        } else {
          const settings = await settingsById(query.settingsId);
          membership = settings === null ? null : ((await repo.forMember(settings, query.memberKey))[0] ?? null);
        }
        // A record page asks of every record: one with no membership is no error, as the Payment panel's.
        const quiet = 'connectionId' in query;
        if (membership === null) {
          if (quiet) return { data: null };
          throw new NotFoundError('No such membership.');
        }
        const rights = await rightsOn(request, membership);
        if (!rights.read) {
          if (quiet) return { data: null };
          throw new NotFoundError('No such membership.');
        }
        const entry = await entryOf(await repo.settingsFor(membership));
        const lineOf = (plan: MembershipPlan) => ({ key: plan.key, name: plan.name, amount: plan.amount, currency: plan.currency, interval: plan.interval, intervalCount: plan.intervalCount, active: plan.active });
        const plan = entry === null ? null : await readPlan({ ...deps.actions, sources: deps.sources }, entry, membership, membership.planKey);
        const sellsIn = entry === null ? null : await planCurrency(entry, membership.connectionId, deps.sources);
        const plans =
          entry === null || deps.plansOf === undefined
            ? []
            : (await deps.plansOf(membership.connectionId, entry.plans.table))
                .map(({ key, row }) => planNow(entry, key, row, sellsIn, membership.currency))
                .filter((one): one is MembershipPlan => one !== null && one.active && one.currency === membership.currency && one.key !== membership.planKey)
                .map(lineOf);
        const mayRecord = entry === null || (await mayRecordOn(meta, { connectionId: membership.connectionId, tableName: entry.periods.table }, { kind: 'user', id: (request as unknown as { user?: { id?: string } }).user?.id ?? null, can: (permission) => request.can(permission) }));
        const at = now();
        const periods = (await repo.periodsOf(membership.id)).sort((a, b) => b.startsAt - a.startsAt || b.createdAt - a.createdAt);
        const running = await runningPeriod({ meta }, membership, at);
        return {
          data: {
            membership: viewOfMembership(membership, at),
            periods: periods.map((period) => ({
              id: period.id,
              kind: period.kind,
              state: period.state,
              amount: period.amount,
              currency: period.currency,
              startsAt: new Date(period.startsAt).toISOString(),
              endsAt: new Date(period.endsAt).toISOString(),
              attemptId: period.attemptId,
              periodKey: period.periodKey,
              provider: period.providerRef === null ? null : membership.provider,
              failureMessage: period.failureMessage,
              disputedAt: iso(period.disputedAt),
            })),
            actions: staffActionsOf(membership, rights, await repo.settingsFor(membership)).filter((action) => action !== 'desk-payment' || mayRecord),
            deskWays: await handWaysNow(meta).then((open) => DESK_HAND_WAYS.filter((way) => open.includes(way))),
            unused: running === null || running.attemptId === null ? null : { periodId: running.id, amount: unusedPart(running, at) },
            rehearse: rights.manage ? rehearseStepsOf(membership) : [],
            plan: plan === null ? null : lineOf(plan),
            plans,
            mayRefund: (await request.can(PERMISSIONS.paymentsRefund)) || rights.manage,
            priceConsent: await priceConsentOn(meta, await repo.settingsFor(membership)),
            priceOffer: await (async () => {
              const offer = await repo.latestOffer(membership.id);
              return offer === null ? null : { amount: offer.amount, previous: offer.previous, currency: offer.currency, movesFrom: new Date(offer.movesFrom).toISOString(), offeredAt: new Date(offer.offeredAt).toISOString(), acceptedAt: iso(offer.acceptedAt) };
            })(),
            requests: await (async () => {
              const owner = await isOwner(request);
              const out: z.infer<typeof requestView>[] = [];
              for (const one of await repo.cancelRequestsFor(membership.id)) out.push(await requestViewOf(one, owner, at));
              return out;
            })(),
          },
        };
      },
    );

    /*
     * What an upgrade at once would make due now, read before a payment
     * manager confirms it: the engine's sum over the paid period running now.
     * Changes nothing.
     */
    app.post('/payments/memberships/preview', { config: { audit: auditExempt('Reads what an upgrade would make due; the membership is not changed.') }, schema: { body: previewBody, response: { 200: previewReply } } }, async (request) => {
      signedIn(request);
      const { membership, settings, entry } = await found(request.body.id);
      const rights = await rightsOn(request, membership);
      if (!rights.read) throw new NotFoundError('No such membership.');
      if (!staffActionsOf(membership, rights, settings).includes('upgrade')) throw new ForbiddenError('This needs payments.manage.', 'FORBIDDEN');
      const plan = async (key: string) => readPlan(deps.actions, entry, membership, key);
      const next = await plan(request.body.plan);
      if (next === null) throw new ValidationFailedError('No such plan.', { field: 'plan', reason: 'plan' });
      const told = await previewUpgrade(deps.actions, entry, membership, { plan: next, current: await plan(membership.planKey), settings });
      if (!told.ok) return refusal(told, rights.manage);
      return { data: { amount: told.amount, currency: told.currency, until: iso(told.until), then: told.then } };
    });

    app.post('/payments/memberships/action', { config: { audit: audited('rbac') }, schema: { body: actionBody, response: { 200: actionReply } } }, async (request) => {
      const person = signedIn(request);
      const body = request.body;
      const { membership, settings, entry } = await found(body.id);
      const rights = await rightsOn(request, membership);
      if (!rights.read) throw new NotFoundError('No such membership.');
      // A cancel asked for again may find its first one stopped halfway: it is judged as the first was, and refused below where nothing is left of it.
      const judged = body.action === 'cancel' && cancelStands(membership) ? { ...membership, status: 'active' as const, cancelAtPeriodEnd: false } : membership;
      if (!staffActionsOf(judged, { manage: true, desk: true }, settings).includes(body.action)) throw new ValidationFailedError('This cannot be done to this membership now.', { reason: 'not-now' });
      if (!staffActionsOf(judged, rights, settings).includes(body.action)) throw new ForbiddenError(DESK_ACTIONS.includes(body.action) ? "This needs the right to manage the app's members." : 'This needs payments.manage.', 'FORBIDDEN');
      const actions = deps.actions;
      const refund: RefundFn = (attemptId, amount, key, still) => deps.refund(request, attemptId, amount, key, still);
      const plan = async (key: string) => readPlan(actions, entry, membership, key);
      let answer: ActionAnswer & EndRefund & { offered?: boolean };
      let recorded: { endsAt: number | null; request: boolean } | null = null;
      switch (body.action) {
        case 'pause':
          answer = await pauseMembership(actions, entry, membership);
          break;
        case 'resume':
          answer = await resumeMembership(actions, entry, membership, await plan(membership.planKey));
          break;
        case 'cancel':
          answer = await cancelAtEnd(actions, entry, membership, null);
          break;
        case 'undo-cancel':
          answer = await undoCancel(actions, entry, membership);
          break;
        case 'change': {
          const next = await plan(body.plan);
          if (next === null) throw new ValidationFailedError('No such plan.', { field: 'plan', reason: 'plan' });
          answer = await changePlan(actions, entry, membership, { plan: next, current: await plan(membership.planKey), settings, when: 'renewal', returnUrl: await memberPageOf(actions, entry, membership), by: 'staff' });
          break;
        }
        case 'upgrade': {
          const next = await plan(body.plan);
          if (next === null) throw new ValidationFailedError('No such plan.', { field: 'plan', reason: 'plan' });
          answer = await changePlan(actions, entry, membership, { plan: next, current: await plan(membership.planKey), settings, when: 'now', returnUrl: await memberPageOf(actions, entry, membership), by: 'staff' });
          break;
        }
        case 'move-price': {
          const current = await plan(membership.planKey);
          if (current === null) throw new ValidationFailedError("The member's plan cannot be read now.", { reason: 'plan' });
          answer = await movePrice(actions, entry, membership, current, { settings, by: person.id });
          break;
        }
        case 'end-trial':
          answer = await endTrialEarly(actions, entry, membership, Date.parse(body.endsAt));
          break;
        case 'cancel-now':
          answer = await cancelNow({ ...actions, refund }, entry, membership, body.refund);
          break;
        case 'desk-payment':
          answer = await deskPayment(request, person, membership, entry, body);
          break;
        case 'record-cancel': {
          if (deps.crypto === undefined) throw new ValidationFailedError('Cancellations cannot be recorded here now.', { reason: 'not-now' });
          const receivedAt = Date.parse(body.receivedAt);
          // The member's mail in the language they wrote in, else the install's own.
          const locale = body.locale ?? (await recipientLocale(meta, null).catch(() => 'en_US'));
          const done = await recordLetter({ ...actions, refund, crypto: deps.crypto }, entry, membership, { receivedAt, kind: body.kind, reason: body.reason, endsOn: body.endsOn, locale });
          if (!done.ok) return refusal(done, rights.manage);
          recorded = { endsAt: done.endsAt, request: done.request };
          answer = { ok: true, ...refundOf(done) };
          break;
        }
      }
      if (!answer.ok) return refusal(answer, rights.manage);
      // Never a serious reason in the audit: the owners read it in the list alone.
      await deps.app.rbac.audit(request, {
        category: 'payments',
        action: `payments.membership.${body.action}`,
        changes: { after: { membership: membership.id, ...('periodId' in body ? { period: body.periodId } : {}), ...('refund' in body ? { refund: body.refund } : {}), ...('receivedAt' in body ? { receivedAt: body.receivedAt, kind: body.kind, endsOn: body.endsOn } : {}), ...(answer.offered === true ? { offered: true } : {}), ...(answer.amount === undefined ? {} : { refunded: answer.amount }), ...(answer.owed === undefined ? {} : { refundOwed: answer.owed.amount }), ...(answer.bank === undefined ? {} : { refundDisputed: answer.bank }) } },
      });
      return {
        data: {
          done: true as const,
          ...refundSaid(answer, rights.manage),
          ...(answer.offered === true ? { offered: true } : {}),
          ...(recorded === null ? {} : { endsAt: iso(recorded.endsAt), request: recorded.request }),
        },
      };
    });

    /** A due period paid at the desk: the payment row the app keeps, as the manual payment writes it, then the period paid. */
    async function deskPayment(request: FastifyRequest, person: { id: string; label: string }, membership: Membership, entry: MembershipEntry, body: Extract<z.infer<typeof actionBody>, { action: 'desk-payment' }>): Promise<ActionAnswer> {
      await requireHandWay(meta, body.way);
      const receipt = receiptOf(body.way, body.reference, 'reference');
      const period = (await repo.periodsOf(membership.id)).find((one) => one.id === body.periodId);
      if (period === undefined || period.state !== 'due' || period.periodKey === null) return { ok: false, code: 'NOT_NOW', message: 'This period is not due.' };
      const ref = { kind: 'profile' as const, connectionId: membership.connectionId, tableName: entry.periods.table, rowKey: period.periodKey };
      if (!(await mayRecordOn(meta, ref, { kind: 'user', id: person.id, can: (permission) => request.can(permission) }))) throw new ForbiddenError('Only some roles may record a payment here.', 'PAYMENT_RECORD_NOT_ALLOWED');
      const payable = await resolvePayable(deps.sources, ref);
      if (payable === null) return { ok: false, code: 'NOT_NOW', message: 'This period cannot take a payment.' };
      const actor = { kind: 'user' as const, id: person.id, label: person.label };
      const recordDeps = { meta, sources: deps.sources, app: deps.app, ...(deps.actions.writes === undefined ? {} : { writes: deps.actions.writes }) };
      const at = now();
      let fresh = true;
      if (payable.recordInto.kind === 'table') {
        const into = payable.recordInto;
        const found = ref.connectionId === null ? null : await deps.sources.table(ref.connectionId, into.tableName);
        if (found === null) return { ok: false, code: 'NOT_NOW', message: "The payment cannot be written into this period's payments." };
        // The way in the app's own words: as its payments mapping names it, else as it is where the column takes it, else as the mapping names any other way (`*`).
        // One the column still cannot hold is refused before anything is written.
        const words = into.method?.values ?? {};
        const method = into.method === null ? body.way : (words[body.way] ?? (columnTakes(found, into.method.column, body.way) ? body.way : (words['*'] ?? body.way)));
        if (into.method !== null && !columnTakes(found, into.method.column, method)) {
          return { ok: false, code: 'NOT_NOW', message: `This app's payments cannot be marked as paid by ${WAY_WORDS[body.way]}. Choose another way.` };
        }
        // The reference staff typed goes in the reference column; with none, the request's own key does.
        // A till receipt's number goes in the app's column for it, where it keeps one.
        const typed = body.reference === null || body.reference.trim() === '' || (receipt !== null && into.receipt != null) ? null : body.reference.trim();
        const reference = typed ?? `${HAND_REFERENCE_PREFIX}${body.key}`;
        // Written already (a retry after a lost answer): the period's payment with this reference.
        if (await referenceOn(found, into, reference)) fresh = false;
        else {
          try {
            const lists = membership.mode === 'test' ? await sampleListsOfPaid(recordDeps, payable) : [];
            const written = await writePaymentRow(recordDeps, payable, { ref, amount: period.amount, currency: period.currency, method, manual: true, note: body.reference, reference, paidAt: at, provider: null, approvalCode: null, cardLast4: null, receipt, actor, request }, lists);
            if (written === 'refused') return { ok: false, code: 'NOT_NOW', message: "The payment cannot be written into this period's payments." };
          } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            // Another request wrote this one meanwhile, or the reference is another payment's.
            if (!(await referenceOn(found, into, reference))) return { ok: false, code: 'NOT_NOW', message: 'This reference is on another payment already. Type another one.' };
            fresh = false;
          }
        }
      } else {
        const kept = await keptPaymentsRepo(meta).insert(
          { payable: ref, requestKey: `mbd:${period.id}:${body.key}`, number: null, amount: period.amount, currency: period.currency, method: body.way, methodNote: null, provider: null, mode: membership.mode, attemptId: null, approvalCode: null, cardLast4: null, note: body.reference, paidOn: at, recordedBy: person.label, recordedByUser: person.id },
          at,
        );
        fresh = kept !== null;
      }
      if (fresh) await setPaidStatus(recordDeps, ref, payable, actor, request);
      return deskPaid(deps.actions, entry, membership, period.id);
    }

    /** Whether the period's payments table holds a payment of this period with this reference. */
    async function referenceOn(found: NonNullable<Awaited<ReturnType<PayableSources['table']>>>, into: { reference: string; link: string; linkValue: unknown }, reference: string): Promise<boolean> {
      if (!found.table.columns.has(into.reference) || !found.table.columns.has(into.link)) return false;
      const db = found.target.db;
      const row = await db.selectFrom(found.table.id as never).select(db.dynamic.ref(into.reference) as never).where(db.dynamic.ref(into.reference), '=', reference).where(db.dynamic.ref(into.link), '=', into.linkValue as never).limit(1).executeTakeFirst();
      return row !== undefined;
    }

    app.post(
      '/payments/memberships/end-every',
      { config: { audit: audited('rbac') }, schema: { body: z.union([z.object({ settingsId: id, undoUntil: z.string().datetime() }).strict(), z.object({ settingsId: id, undo: z.literal(true) }).strict(), z.object({ settingsId: id, again: z.literal(true) }).strict()]), response: { 200: z.object({ data: z.object({ queued: z.literal(true) }) }) } } },
      async (request) => {
        const person = signedIn(request);
        if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Ending every membership needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
        const settings = await settingsById(request.body.settingsId);
        if (settings === null) throw new NotFoundError('No such member table.');
        const body = request.body;
        let undo = 'undo' in body;
        const at = now();
        let until: number | null = null;
        if ('again' in body) {
          // Its tries are used up: the same is asked once more, and goes on with the same list. An undo asked in time still is one.
          const ending = await endEveryNow({ meta }, settings);
          if (ending === null || ending.stopped === null) throw new ValidationFailedError('There is nothing to try again.', { reason: 'nothing-to-try' });
          undo = ending.stopped.undo;
          until = undo ? null : ending.undoUntil;
        } else if ('undo' in body) {
          // Taken back only until the day the admin chose.
          const ending = await endEveryNow({ meta }, settings);
          if (ending === null || ending.undone) throw new ValidationFailedError('There is nothing to take back.', { reason: 'nothing-to-undo' });
          if (ending.undoUntil !== null && ending.undoUntil < at) throw new ValidationFailedError('The day to take this back has passed.', { reason: 'too-late' });
        } else {
          until = Date.parse(body.undoUntil);
          if (until < at + END_EVERY_UNDO_MS - 60_000) throw new ValidationFailedError('Choose a day at least three days ahead: the members are told, and may answer.', { reason: 'too-soon', field: 'undoUntil' });
        }
        // Written down before it is queued: a run at work stops at the next membership, and one still waiting does not begin.
        await askEndEvery({ meta }, settings, { undo, at, undoUntil: until });
        await deps.actions.enqueue(endEveryJob(settings, undo, person.id, at, until));
        await deps.app.rbac.audit(request, { category: 'payments', action: undo ? 'payments.memberships.end-every-undone' : 'payments.memberships.end-every', changes: { after: { settings: settings.id, ...(until === null ? {} : { undoUntil: new Date(until).toISOString() }) } } });
        return { data: { queued: true as const } };
      },
    );

    app.get(
      '/payments/memberships/requests',
      {
        config: { audit: auditExempt('Reads one member table’s cancellations for a serious reason; writes nothing. The reason is read by the owners alone.') },
        schema: { querystring: z.object({ settingsId: id, decided: z.enum(['1']).optional() }).strict(), response: { 200: requestsReply } },
      },
      async (request) => {
        if (!(await canRead(request))) throw new ForbiddenError('Seeing memberships needs payments.manage or payments.view.');
        const settings = await settingsById(request.query.settingsId);
        if (settings === null) throw new NotFoundError('No such member table.');
        const owner = await isOwner(request);
        const at = now();
        const out: z.infer<typeof requestView>[] = [];
        for (const one of await repo.cancelRequestsOf(settings, { open: request.query.decided !== '1', limit: 50 })) out.push(await requestViewOf(one, owner, at));
        return { data: { requests: out, mayDecide: owner } };
      },
    );

    app.get(
      '/payments/memberships/requests/count',
      {
        config: { audit: auditExempt('Answers one number: how many cancellations for a serious reason wait for the owner.') },
        schema: { querystring: z.object({ app: z.string().min(1).max(64), connectionId: id.optional() }).strict(), response: { 200: z.object({ data: z.object({ waiting: z.number().int() }) }) } },
      },
      async (request) => {
        const person = signedIn(request);
        const { app: appKey, connectionId } = request.query;
        const tables: MembershipSettings[] = [];
        for (const on of connectionId === undefined ? await repo.connectionsWithSettings() : [connectionId]) tables.push(...(await repo.settingsOfApp(on, appKey)));
        const [first] = tables;
        // Two databases with the same app: which one is said, never guessed.
        if (first === undefined || tables.some((one) => one.connectionId !== first.connectionId)) throw new NotFoundError('No such member table.');
        const manages = await canRead(request);
        const held = manages ? [] : await heldRoles(meta, person.id);
        const install = manages ? null : await installOnConnection(manifestsRepo(meta, NO_SECRETS), appKey, first.connectionId);
        let waiting = 0;
        let told = manages;
        for (const settings of tables) {
          const named = (await entryOf(settings))?.requests?.counted ?? [];
          if (!manages) {
            if (install === null || !named.some((role) => held.some((one) => one.appKey === appKey && one.slug === roleSlugFor(appKey, role, install.row.instanceSlug)))) continue;
            told = true;
          }
          if (manages) {
            waiting += await repo.countOpenRequests(settings);
            continue;
          }
          // Of the members they reach, as every other figure of theirs is.
          for (const one of await repo.cancelRequestsOf(settings, { open: true, limit: COUNTED_MOST })) {
            const membership = await repo.get(one.membershipId);
            if (membership !== null && (await reachesMember(request, membership))) waiting += 1;
          }
        }
        if (!told) throw new ForbiddenError('This role is not told of cancellations for a serious reason.');
        return { data: { waiting } };
      },
    );

    app.get(
      '/payments/memberships/price-offers',
      {
        config: { audit: auditExempt('Reads the prices offered on one member table and their answers; writes nothing.') },
        schema: {
          querystring: z.object({ settingsId: id, plan: z.string().min(1).max(255).optional(), after: z.string().regex(/^\d{1,16}_[\w-]{1,64}$/).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }).strict(),
          response: { 200: offersReply },
        },
      },
      async (request) => {
        if (!(await canRead(request))) throw new ForbiddenError('Seeing memberships needs payments.manage or payments.view.');
        const settings = await settingsById(request.query.settingsId);
        if (settings === null) throw new NotFoundError('No such member table.');
        const { plan, after, limit } = request.query;
        const cut = after === undefined ? null : after.indexOf('_');
        // One more than is answered, so the last page says it is the last.
        const found = await repo.offersOf(settings, { planKey: plan, limit: limit + 1, after: after === undefined || cut === null ? undefined : { offeredAt: Number(after.slice(0, cut)), id: after.slice(cut + 1) } });
        const page = found.slice(0, limit);
        const last = page.at(-1);
        return {
          data: {
            offers: page.map(({ offer, membership }) => ({
              id: membership.id,
              memberKey: membership.memberKey,
              planKey: membership.planKey,
              status: membership.status,
              amount: offer.amount,
              previous: offer.previous,
              currency: offer.currency,
              movesFrom: new Date(offer.movesFrom).toISOString(),
              offeredAt: new Date(offer.offeredAt).toISOString(),
              acceptedAt: iso(offer.acceptedAt),
            })),
            next: found.length > limit && last !== undefined ? `${String(last.offer.offeredAt)}_${last.offer.id}` : null,
          },
        };
      },
    );

    app.post('/payments/memberships/request', { config: { audit: audited('rbac') }, schema: { body: decisionBody, response: { 200: decisionReply } } }, async (request) => {
      const person = signedIn(request);
      if (!(await isOwner(request))) throw new ForbiddenError('A serious reason is decided by an owner (Super Admin).', 'FORBIDDEN', { reason: 'NOT_SUPER_ADMIN' });
      if (deps.crypto === undefined) throw new ValidationFailedError('Requests cannot be decided here now.', { reason: 'not-now' });
      const body = request.body;
      const one = await repo.cancelRequest(body.id);
      if (one === null) throw new NotFoundError('No such request.');
      const refund: RefundFn = (attemptId, amount, key, still) => deps.refund(request, attemptId, amount, key, still);
      const decided = await decideRequest(
        { ...deps.actions, refund, crypto: deps.crypto },
        one,
        body.decision === 'accept' ? { accept: true, end: body.end, refund: body.refund } : { accept: false, note: body.note },
        person.id,
      );
      if (!decided.ok) return refusal(decided, true);
      await deps.app.rbac.audit(request, { category: 'payments', action: `payments.membership.request-${body.decision === 'accept' ? 'accepted' : 'refused'}`, changes: { after: { request: one.id, membership: one.membershipId, ...(body.decision === 'accept' ? { end: body.end, refund: body.refund } : {}) } } });
      return { data: { request: await requestViewOf(decided.request, true, now()), ...refundSaid(decided, true) } };
    });

    app.post('/payments/memberships/checked', { config: { audit: audited('rbac') }, schema: { body: z.object({ id }).strict(), response: { 200: actionReply } } }, async (request) => {
      signedIn(request);
      if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Marking as checked needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
      const membership = await repo.get(request.body.id);
      if (membership === null) throw new NotFoundError('No such membership.');
      if (!(await checkSecondOff(deps.meta, membership.id, now()))) throw new ConflictError('There is nothing to mark as checked on this membership any more.');
      await deps.app.rbac.audit(request, { category: 'payments', action: 'payments.membership.checked', changes: { before: { membership: membership.id, reason: membership.needsLookReason }, after: { membership: membership.id, reason: null } } });
      return { data: { done: true as const, refunded: null } };
    });

    app.post('/payments/memberships/rehearse', { config: { audit: audited('rbac') }, schema: { body: z.object({ id, step: z.enum(REHEARSE_STEPS) }).strict(), response: { 200: actionReply } } }, async (request) => {
      signedIn(request);
      if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('The test panel needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
      const { membership, settings, entry } = await found(request.body.id);
      const answer = await rehearse({ ...deps.actions, demo: deps.demo }, settings, entry, membership, request.body.step);
      if (!answer.ok) refusal(answer, true);
      await deps.app.rbac.audit(request, { category: 'payments', action: 'payments.membership.rehearse', changes: { after: { membership: membership.id, step: request.body.step } } });
      return { data: { done: true as const, refunded: null } };
    });

    app.post('/payments/memberships/trials-early', { config: { audit: audited('rbac') }, schema: { body: trialsBody, response: { 200: trialsReply } } }, async (request) => {
      const person = signedIn(request);
      if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Ending trials needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
      const settings = await settingsById(request.body.settingsId);
      const entry = settings === null ? null : await entryOf(settings);
      if (settings === null || entry === null) throw new NotFoundError('No such member table.');
      const body = request.body;
      const answer = 'undo' in body ? await undoEndTrialsEarly(deps.actions, entry, settings) : await endTrialsEarly(deps.actions, entry, settings, Date.parse(body.endsAt), person.id);
      if (!answer.ok) throw new ValidationFailedError(answer.code === 'TOO_SOON' ? 'Trials end three days from now at the earliest.' : answer.code === 'TOO_LATE' ? 'Those trials have ended: it cannot be taken back.' : 'Nothing to take back.', { reason: answer.code.toLowerCase().replaceAll('_', '-') });
      await deps.app.rbac.audit(request, { category: 'payments', action: 'undo' in body ? 'payments.memberships.trials-early-undone' : 'payments.memberships.trials-early', changes: { after: { settings: settings.id, moved: answer.moved, ...('endsAt' in body ? { endsAt: body.endsAt } : {}) } } });
      return { data: { moved: answer.moved } };
    });
  };
}
