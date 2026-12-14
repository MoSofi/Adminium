// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio → Payments → Memberships, and the member panel an app's staff open.
 *
 *   GET   /payments/memberships                 every member table: its settings and counts
 *   PATCH /payments/memberships/settings        the admin's switches for one member table
 *   GET   /payments/memberships/members         one table's memberships (a status, or those needing a look)
 *   GET   /payments/memberships/member          one membership with its periods, and what this person may do
 *   POST  /payments/memberships/action          one action on one membership
 *   POST  /payments/memberships/trials-early    end every no-card trial on a date, or take that back
 *   POST  /payments/memberships/end-every       end every membership at its period's end, or take that back
 *   POST  /payments/memberships/rehearse        walk a test membership through a renewal, a failure, a cancel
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
 * Switching memberships on is refused while the operator has payments off;
 * switching off while live provider members pay is refused: the
 * screen offers ending every membership at its period's end first.
 */
import type { DemoSubscriptionBackend } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { keptPaymentsRepo, MEMBERSHIP_STATUSES, MEMBERSHIP_WAYS, membershipsRepo, type Membership, type MembershipSettings, type MembershipSettingsChange, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import { HAND_REFERENCE_PREFIX } from '../../crud/write-service.js';
import { ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { grantKeyOn } from '../../installs/resolve.js';
import { cancelAtEnd, changePlan, undoCancel, type ActionAnswer, type ActionDeps } from '../../memberships/actions.js';
import { readPlan } from '../../memberships/link.js';
import { planOf, type MembershipPlan } from '../../memberships/plans.js';
import { entryOf } from '../../memberships/settle.js';
import { cancelNow, deskPaid, endTrialEarly, movePrice, pauseMembership, resumeMembership, runningPeriod, unusedPart, type RefundFn } from '../../memberships/staff.js';
import { END_EVERY_UNDO_MS, endEveryJob, endEveryState } from '../../memberships/end-every.js';
import { rehearse, rehearseStepsOf, REHEARSE_STEPS } from '../../memberships/rehearse.js';
import { endTrialsEarly, trialsEarlyState, undoEndTrialsEarly } from '../../memberships/trials.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { pkOfRowKey, resolvePayable, type PayableSources } from '../../payments/payables.js';
import { createPublicViews } from '../../public-api/runtime.js';
import type { PermissionSet } from '../../rbac/resolver.js';
import { setPaidStatus, writePaymentRow } from '../../payments/record.js';
import { appMembershipsPermission, PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import type { TrialPolicy } from '../../trial/policy.js';
import { refuseUnlessAllowed } from '../../trial/refuse.js';

export interface MembershipStaffDeps {
  meta: MetaDb;
  sources: PayableSources;
  actions: ActionDeps;
  /** A period's charge given back through the refund flow, as this person. */
  refund(request: FastifyRequest, attemptId: string, amount: string, key: string): Promise<boolean>;
  policy: Pick<TrialPolicy, 'allows'>;
  app: FastifyInstance;
  /** The demo payment service the test panel walks test memberships through; null where it is off. */
  demo: DemoSubscriptionBackend | null;
  /** The rows of an app's plans table, by their key, at most a page: what a change of plan picks from. None when not given. */
  plansOf?: (connectionId: string, table: string) => Promise<{ key: string; row: Record<string, unknown> }[]>;
  /** Whether this person reaches a member's row under their own grants and row limits; the record page's own check when not given. */
  reachesRow?: (request: FastifyRequest, connectionId: string, table: string, key: string) => Promise<boolean>;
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
});
const endEveryView = z.object({ at: z.string(), count: z.number().int(), undone: z.boolean(), undoUntil: z.string().nullable() }).nullable();
const tablesReply = z.object({ data: z.object({ canManage: z.boolean(), tables: z.array(z.object({ settings: settingsView, counts: countsView, endEvery: endEveryView, trialsEarly: z.object({ endsAt: z.string(), count: z.number().int() }).nullable() })) }) });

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
  trialEndsAt: z.string().nullable(),
  pauseFrom: z.string().nullable(),
  priceMoveFrom: z.string().nullable(),
  needsLook: z.boolean(),
  needsLookReason: z.string().nullable(),
  signupOpen: z.boolean(),
  createdAt: z.string(),
  endedAt: z.string().nullable(),
});
const periodView = z.object({
  id: z.string(),
  kind: z.enum(['period', 'difference', 'fee']),
  state: z.enum(['open', 'due', 'paid', 'failed', 'refunded', 'disputed', 'void']),
  amount: z.string(),
  currency: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  /** The online payment it was paid by, for the refund flow; null for one paid at the desk or not paid. */
  attemptId: z.string().nullable(),
  periodKey: z.string().nullable(),
});
const STAFF_ACTIONS = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'desk-payment', 'cancel-now', 'move-price', 'end-trial'] as const;
const DESK_ACTIONS: readonly (typeof STAFF_ACTIONS)[number][] = ['pause', 'resume', 'cancel', 'undo-cancel', 'change', 'desk-payment'];
const memberReply = z.object({
  data: z.object({
    membership: memberView,
    periods: z.array(periodView),
    actions: z.array(z.enum(STAFF_ACTIONS)),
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
  }),
});
/** A record page's question: the membership of this record, or null when it has none this person may see. */
const recordReply = z.object({ data: memberReply.shape.data.nullable() });
const membersReply = z.object({ data: z.object({ memberships: z.array(memberView), more: z.boolean() }) });

const actionBody = z.discriminatedUnion('action', [
  z.object({ id, action: z.enum(['pause', 'resume', 'cancel', 'undo-cancel', 'move-price']) }).strict(),
  z.object({ id, action: z.literal('change'), plan: z.string().min(1).max(255) }).strict(),
  z.object({ id, action: z.literal('desk-payment'), periodId: id, way: z.enum(['card', 'cash', 'bank-transfer']), reference: z.string().max(64).nullable(), key: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/) }).strict(),
  z.object({ id, action: z.literal('cancel-now'), refund: z.string().regex(/^\d{1,12}(\.\d{1,4})?$/).nullable() }).strict(),
  z.object({ id, action: z.literal('end-trial'), endsAt: z.string().datetime() }).strict(),
]);
const actionReply = z.object({ data: z.object({ done: z.literal(true), refunded: z.boolean().nullable() }) });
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
        graceDays: z.number().int().min(1).max(60).nullable(),
        linkGraceDays: z.number().int().min(1).max(60).nullable(),
        renewDaysBefore: z.number().int().min(1).max(60).nullable(),
        ways: z.array(z.enum(MEMBERSHIP_WAYS)).min(1).max(3),
      })
      .partial()
      .strict(),
  })
  .strict();

const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());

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
    trialEndsAt: iso(one.trialEndsAt),
    pauseFrom: iso(one.pauseFrom),
    priceMoveFrom: iso(one.priceMoveFrom),
    needsLook: one.needsLook,
    needsLookReason: one.needsLookReason,
    signupOpen: one.signupRef !== null && one.subscriptionRef === null && one.status !== 'ended' && (one.signupExpiresAt === null || one.signupExpiresAt > at),
    createdAt: new Date(one.createdAt).toISOString(),
    endedAt: iso(one.endedAt),
  };
}

function settingsViewOf(settings: MembershipSettings): z.infer<typeof settingsView> {
  const { id: settingsId, version, connectionId, appKey, membersTable, enabled, upgradesAtOnce, trialsOn, trialsNeedCard, trialCredits, failedRule, graceDays, linkGraceDays, renewDaysBefore, ways } = settings;
  return { id: settingsId, version, connectionId, appKey, membersTable, enabled, upgradesAtOnce, trialsOn, trialsNeedCard, trialCredits, failedRule, graceDays, linkGraceDays, renewDaysBefore, ways };
}

/** What each staff action asks for beyond the panel: a payment manager's right, or the front desk's. */
export function staffActionsOf(membership: Membership, rights: { manage: boolean; desk: boolean }): (typeof STAFF_ACTIONS)[number][] {
  const out: (typeof STAFF_ACTIONS)[number][] = [];
  const running = ['trialing', 'active', 'past_due', 'paused'].includes(membership.status);
  if (membership.status === 'active' && !membership.cancelAtPeriodEnd && membership.pauseFrom === null && membership.way !== 'trial') out.push('pause');
  if (membership.status === 'paused' || membership.pauseFrom !== null) out.push('resume');
  if (running && !membership.cancelAtPeriodEnd) out.push('cancel');
  if ((membership.cancelAtPeriodEnd || membership.status === 'cancelling') && membership.status !== 'ended') out.push('undo-cancel');
  if (['active', 'trialing'].includes(membership.status) && !membership.cancelAtPeriodEnd) out.push('change');
  if (membership.way === 'link' && membership.status !== 'ended') out.push('desk-payment');
  if (membership.status !== 'ended') out.push('cancel-now');
  if (running && !membership.cancelAtPeriodEnd && membership.way !== 'trial') out.push('move-price');
  if (membership.way === 'trial' && membership.status === 'trialing') out.push('end-trial');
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

  const refusal = (answer: Extract<ActionAnswer, { ok: false }>): never => {
    throw new ValidationFailedError(answer.message, { reason: answer.code.toLowerCase().replaceAll('_', '-') });
  };

  return async (app) => {
    tagRoutes(app, 'staff');

    app.get('/payments/memberships', { config: { audit: auditExempt('Reads the member tables, their switches and counts; writes nothing.') }, schema: { response: { 200: tablesReply } } }, async (request) => {
      if (!(await canRead(request))) throw new ForbiddenError('Seeing memberships needs payments.manage or payments.view.');
      const tables: z.infer<typeof tablesReply>['data']['tables'] = [];
      for (const connectionId of await repo.connectionsWithSettings()) {
        for (const settings of await repo.settingsOfConnection(connectionId)) {
          const counts = await repo.countsOf(settings);
          const by = (status: Membership['status']) => counts.byStatus[status] ?? 0;
          const ending = await endEveryState({ meta }, settings);
          const early = await trialsEarlyState({ meta }, settings);
          tables.push({
            trialsEarly: early === null ? null : { endsAt: new Date(early.endsAt).toISOString(), count: early.count },
            endEvery: ending === null ? null : { at: new Date(ending.at).toISOString(), count: ending.ended.length, undone: ending.undone, undoUntil: ending.undoUntil === null ? null : new Date(ending.undoUntil).toISOString() },
            settings: settingsViewOf(settings),
            counts: { current: by('active'), trial: by('trialing'), pastDue: by('past_due'), ending: by('cancelling') + counts.ending, lapsed: by('lapsed'), paused: by('paused'), pausing: counts.pausing, signupsOpen: counts.signupsOpen, needsLook: counts.needsLook, ended: by('ended') },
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
      if (change.enabled === true && !settings.enabled) refuseUnlessAllowed(deps.policy, 'paymentProviders', 'The operator has switched payments off for this installation, so memberships cannot be switched on.');
      if (change.enabled === false && settings.enabled) {
        const live = (await repo.ofTable(settings, { statuses: ['active', 'trialing', 'past_due', 'paused'], limit: 200 })).filter((one) => one.way === 'provider' && !one.cancelAtPeriodEnd);
        if (live.length > 0) throw new ValidationFailedError(`${String(live.length)} members pay through a payment service. End every membership at the end of its period first.`, { reason: 'live-members', count: live.length });
      }
      if (change.failedRule === 'provider' && settings.ways.includes('link') && (change.linkGraceDays ?? settings.linkGraceDays) === null) {
        throw new ValidationFailedError('Pay-link members have no payment service to give up: set their days of grace.', { field: 'linkGraceDays', reason: 'link-grace' });
      }
      const changed = await repo.changeSettings(settings.id, request.body.version, change as MembershipSettingsChange, person.id, now());
      if (changed === null) throw new ValidationFailedError('These settings changed meanwhile. Look again.', { reason: 'stale' });
      await deps.app.rbac.audit(request, { category: 'payments', action: 'payments.memberships.settings', changes: { before: settingsViewOf(settings), after: settingsViewOf(changed) } });
      return { data: settingsViewOf(changed) };
    });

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
        const plans =
          entry === null || deps.plansOf === undefined
            ? []
            : (await deps.plansOf(membership.connectionId, entry.plans.table))
                .map(({ key, row }) => planOf(entry, key, row, membership.currency))
                .filter((one): one is MembershipPlan => one !== null && one.active && one.currency === membership.currency && one.key !== membership.planKey)
                .map(lineOf);
        const at = now();
        const periods = (await repo.periodsOf(membership.id)).sort((a, b) => b.startsAt - a.startsAt || b.createdAt - a.createdAt);
        const running = await runningPeriod({ meta }, membership, at);
        return {
          data: {
            membership: viewOfMembership(membership, at),
            periods: periods.map((period) => ({ id: period.id, kind: period.kind, state: period.state, amount: period.amount, currency: period.currency, startsAt: new Date(period.startsAt).toISOString(), endsAt: new Date(period.endsAt).toISOString(), attemptId: period.attemptId, periodKey: period.periodKey })),
            actions: staffActionsOf(membership, rights),
            unused: running === null || running.attemptId === null ? null : { periodId: running.id, amount: unusedPart(running, at) },
            rehearse: rights.manage ? rehearseStepsOf(membership) : [],
            plan: plan === null ? null : lineOf(plan),
            plans,
            mayRefund: (await request.can(PERMISSIONS.paymentsRefund)) || rights.manage,
          },
        };
      },
    );

    app.post('/payments/memberships/action', { config: { audit: audited('rbac') }, schema: { body: actionBody, response: { 200: actionReply } } }, async (request) => {
      const person = signedIn(request);
      const body = request.body;
      const { membership, settings, entry } = await found(body.id);
      const rights = await rightsOn(request, membership);
      if (!rights.read) throw new NotFoundError('No such membership.');
      if (!staffActionsOf(membership, { manage: true, desk: true }).includes(body.action)) throw new ValidationFailedError('This cannot be done to this membership now.', { reason: 'not-now' });
      if (!staffActionsOf(membership, rights).includes(body.action)) throw new ForbiddenError(DESK_ACTIONS.includes(body.action) ? "This needs the right to manage the app's members." : 'This needs payments.manage.', 'FORBIDDEN');
      const actions = deps.actions;
      const refund: RefundFn = (attemptId, amount, key) => deps.refund(request, attemptId, amount, key);
      const plan = async (key: string) => readPlan(actions, entry, membership, key);
      let answer: ActionAnswer & { refunded?: boolean };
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
          answer = await changePlan(actions, entry, membership, { plan: next, current: await plan(membership.planKey), settings, when: 'renewal', returnUrl: '', priceRefOf: async () => null });
          break;
        }
        case 'move-price': {
          const current = await plan(membership.planKey);
          if (current === null) throw new ValidationFailedError("The member's plan cannot be read now.", { reason: 'plan' });
          answer = await movePrice(actions, entry, membership, current);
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
      }
      if (!answer.ok) refusal(answer);
      await deps.app.rbac.audit(request, { category: 'payments', action: `payments.membership.${body.action}`, changes: { after: { membership: membership.id, ...('periodId' in body ? { period: body.periodId } : {}), ...('refund' in body ? { refund: body.refund } : {}) } } });
      return { data: { done: true as const, refunded: answer.ok && answer.refunded !== undefined ? answer.refunded : null } };
    });

    /** A due period paid at the desk: the payment row the app keeps, as the manual payment writes it, then the period paid. */
    async function deskPayment(request: FastifyRequest, person: { id: string; label: string }, membership: Membership, entry: MembershipEntry, body: Extract<z.infer<typeof actionBody>, { action: 'desk-payment' }>): Promise<ActionAnswer> {
      const period = (await repo.periodsOf(membership.id)).find((one) => one.id === body.periodId);
      if (period === undefined || period.state !== 'due' || period.periodKey === null) return { ok: false, code: 'NOT_NOW', message: 'This period is not due.' };
      const ref = { kind: 'profile' as const, connectionId: membership.connectionId, tableName: entry.periods.table, rowKey: period.periodKey };
      const payable = await resolvePayable(deps.sources, ref);
      if (payable === null) return { ok: false, code: 'NOT_NOW', message: 'This period cannot take a payment.' };
      const actor = { kind: 'user' as const, id: person.id, label: person.label };
      const recordDeps = { meta, sources: deps.sources, app: deps.app, ...(deps.actions.writes === undefined ? {} : { writes: deps.actions.writes }) };
      const at = now();
      let fresh = true;
      if (payable.recordInto.kind === 'table') {
        try {
          const written = await writePaymentRow(recordDeps, payable, { ref, amount: period.amount, currency: period.currency, method: body.way, manual: true, note: body.reference, reference: `${HAND_REFERENCE_PREFIX}${body.key}`, paidAt: at, provider: null, approvalCode: null, cardLast4: null, actor, request });
          if (written === 'refused') return { ok: false, code: 'NOT_NOW', message: "The payment cannot be written into this period's payments." };
        } catch (error) {
          // The same key wrote it already: a retry after a lost answer.
          if (!isUniqueViolation(error)) throw error;
          fresh = false;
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

    app.post(
      '/payments/memberships/end-every',
      { config: { audit: audited('rbac') }, schema: { body: z.union([z.object({ settingsId: id, undoUntil: z.string().datetime() }).strict(), z.object({ settingsId: id, undo: z.literal(true) }).strict()]), response: { 200: z.object({ data: z.object({ queued: z.literal(true) }) }) } } },
      async (request) => {
        const person = signedIn(request);
        if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('Ending every membership needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
        const settings = await settingsById(request.body.settingsId);
        if (settings === null) throw new NotFoundError('No such member table.');
        const body = request.body;
        const undo = 'undo' in body;
        const at = now();
        let until: number | null = null;
        if (undo) {
          // Taken back only until the day the admin chose.
          const ending = await endEveryState({ meta }, settings);
          if (ending === null || ending.undone) throw new ValidationFailedError('There is nothing to take back.', { reason: 'nothing-to-undo' });
          if (ending.undoUntil !== null && ending.undoUntil < at) throw new ValidationFailedError('The day to take this back has passed.', { reason: 'too-late' });
        } else {
          until = Date.parse(body.undoUntil);
          if (until < at + END_EVERY_UNDO_MS - 60_000) throw new ValidationFailedError('Choose a day at least three days ahead: the members are told, and may answer.', { reason: 'too-soon', field: 'undoUntil' });
        }
        await deps.actions.enqueue(endEveryJob(settings, undo, person.id, at, until));
        await deps.app.rbac.audit(request, { category: 'payments', action: undo ? 'payments.memberships.end-every-undone' : 'payments.memberships.end-every', changes: { after: { settings: settings.id, ...(until === null ? {} : { undoUntil: new Date(until).toISOString() }) } } });
        return { data: { queued: true as const } };
      },
    );

    app.post('/payments/memberships/rehearse', { config: { audit: audited('rbac') }, schema: { body: z.object({ id, step: z.enum(REHEARSE_STEPS) }).strict(), response: { 200: actionReply } } }, async (request) => {
      signedIn(request);
      if (!(await request.can(PERMISSIONS.paymentsManage))) throw new ForbiddenError('The test panel needs payments.manage.', 'FORBIDDEN', { permission: PERMISSIONS.paymentsManage });
      const { membership, settings, entry } = await found(request.body.id);
      const answer = await rehearse({ ...deps.actions, demo: deps.demo }, settings, entry, membership, request.body.step);
      if (!answer.ok) refusal(answer);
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
