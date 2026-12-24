// SPDX-License-Identifier: MIT
/**
 * THE LEAVE DOOR: `/api/v1/leave/:connectionId/…`. A person's way to their own
 * leave from the app's screens, and, as the verbs land, every move of a
 * request. Signed-in people only: a key is nobody's own leave.
 *
 *   GET  /leave/:connectionId/:table/state        my figures, from the one read
 *   POST /leave/:connectionId/:table/:id/cancel   take back my request, before approval
 *   POST /leave/:connectionId/:table/:id/withdraw take back approved leave, with a reason
 *   POST /leave/:connectionId/:table/:id/change/ask   ask to move approved leave; holds no days
 *   POST /leave/:connectionId/:table/:id/change/decide   approve or decline it
 *   POST /leave/:connectionId/:table/:id/back-early/ask, /confirm   the remaining days return
 *   POST /leave/:connectionId/:table/sick         report sick: always goes in, and displaces leave
 *   POST /leave/:connectionId/:table/:id/sick/extend, /end   a day at a time
 *   POST /leave/:connectionId/:table/:id/sick/confirm-return   HR hands displaced days back
 *   POST /leave/:connectionId/:table/record-past   a manager or HR records a past absence
 *   POST /leave/:connectionId/notices/:id/read    my notice, read
 *   POST /leave/:connectionId/expiry/:id/seen     my expiry notice, seen (only once it was sent)
 *   POST /leave/:connectionId/expiry/:id/send     HR sends its stored words again
 *   POST /leave/:connectionId/expiry/:id/fresh    HR sends a fresh notice for a held lot (`:id` is the lot)
 *   GET  /leave/:connectionId/:table/:id/card     one request, in the shape fixed by who asks
 *   GET  /leave/:connectionId/:table/queue        what waits for me, a page at a time
 *   GET  /leave/:connectionId/:table/team         a manager's direct reports, HR's anyone
 *   GET  /leave/:connectionId/:table/away         who is away: a name and the days, nothing else
 *   POST /leave/:connectionId/:table/contested/preview   who competes for a limit's places
 *   POST /leave/:connectionId/:table/contested/apply     approvals first, then declines
 *   POST /leave/:connectionId/:table/:id/decide   approve or decline, by whoever decides it now
 *   POST /leave/:connectionId/runs, GET …/runs/:id, POST …/runs/:id/apply, /undo   HR's leave runs
 *   GET, POST /leave/:connectionId/covers, DELETE …/covers/:id   who decides for somebody, and when, by name
 *   GET  /leave/:connectionId/setup               Get started's checks, HR's
 *   GET  /leave/:connectionId/absence-by-team     annual leave taken by team, HR's, while switched on
 *   GET  /leave/:connectionId/feed                my own calendar link: my days, "Away", as a colleague sees them
 *   POST /leave/:connectionId/feed/renew          a new link of my own: the old one stops now
 *
 * A move answers the row's fixed card: never a type, a balance or an event.
 */
import { leaveCore } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { afterRecordWrite } from '../../crud/after-record-write.js';
import { tellPostings } from '../../ledgers/announce.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { fetchByPk, parseRecordId, pkLabel } from '../../crud/records.js';
import { venueDayOf } from '../../crud/row-limit-context.js';
import { withSeenState } from '../../crud/seen-state.js';
import { dayOf, instantOf } from '../../crud/states.js';
import type { LeaveAct, WriteContext, WriteTarget } from '../../crud/write-context.js';
import { requestWriteContext, type RecordWriteService } from '../../crud/write-service.js';
import { bindWriteValue } from '../../crud/write-values.js';
import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { getPrincipal } from '../../rbac/principal.js';
import type { LeaveFeed } from '../../leave/feed.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { seenStatusOf } from '../../leave/card.js';
import { stampAfter } from '../../leave/stamp.js';
import { TEAM_REPORT_MAX_DAYS, TeamReportOffError } from '../../leave/figures.js';
import { LeaveRetried, moveOfVerb, notOffered } from '../../leave/verbs/index.js';
import { mapDbError } from '../data/index.js';
import { declaredColumns, staffRetryKey } from '../data/staff-quote.js';
import { clientKeySecret } from '../public/tree.js';

export interface LeaveRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  writes: Pick<RecordWriteService, 'leave' | 'update' | 'create'>;
  /** What a retry key is kept as is keyed by this server's secret. */
  secret?: string | undefined;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** A person's leave feed; left out, there is no feed link to give. */
  feed?: Pick<LeaveFeed, 'link' | 'renew'> | undefined;
}

const leaveParams = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });

const yearFigures = z.object({
  year: z.number(),
  opened: z.boolean(),
  granted: z.number(),
  carried: z.number(),
  restored: z.number(),
  taken: z.number(),
  booked: z.number(),
  pending: z.number(),
  lapsed: z.number(),
  overdraft: z.number(),
  left: z.number(),
});

const standingReply = z.object({
  data: z.object({
    asOf: z.string(),
    types: z.array(
      z.object({
        typeId: z.string(),
        code: z.string(),
        years: z.array(yearFigures),
        lots: z.array(z.object({ tier: z.string().nullable(), from: z.string(), until: z.string().nullable(), state: z.string(), amount: z.number(), used: z.number(), left: z.number(), virtual: z.boolean() })),
      }),
    ),
  }),
});

const rowParams = leaveParams.extend({ id: z.string().min(1).max(64) });

/** What the person saw the row as: a move from anything else is refused. */
const seenBody = z.object({ status: z.string().min(1).max(64), updated_at: z.string().max(64).nullable().optional() }).strict();

const dayText = z.string().refine(leaveCore.isCivilDay, 'a day, written YYYY-MM-DD');
const partChoice = z.enum(['full', 'am', 'pm']);

/**
 * A change waiting: new dates, back early, or the request given up (no days).
 * Read `kind`. `reason` and `askedAt` are the person's, from when they asked.
 */
const proposalShape = z.object({
  kind: z.enum(['change', 'back-early', 'cancel']),
  first_day: z.string().nullable(),
  last_day: z.string().nullable(),
  first_part: z.string().nullable(),
  last_part: z.string().nullable(),
  reason: z.string().nullable(),
  askedAt: z.string().nullable(),
  cancel: z.literal(true).optional(),
});
/** Why a request waits for the asker. */
const queueWhy = z.enum(['decider', 'cover', 'next-up', 'hr']);

/** The one shape a move answers, whoever asks. It holds no type. */
const cardReply = z.object({
  data: z.object({
    id: z.string(),
    status: z.string(),
    step: z.number().nullable(),
    first_day: z.string().nullable(),
    last_day: z.string().nullable(),
    first_part: z.string().nullable(),
    last_part: z.string().nullable(),
    units: z.number(),
    proposal_first_day: z.string().nullable(),
    proposal_last_day: z.string().nullable(),
    updated_at: z.string().nullable(),
  }),
});

/**
 * The door's card. Which fields are here depends on who asks, and anything
 * else a handler returned is dropped by this schema on the way out.
 */
const doorCardReply = z.object({
  data: z.object({
    id: z.string(),
    as: z.enum(['person', 'manager', 'cover', 'next-up', 'hr']),
    status: z.string(),
    step: z.number().nullable(),
    name: z.string(),
    first_day: z.string().nullable(),
    last_day: z.string().nullable(),
    first_part: z.string().nullable(),
    last_part: z.string().nullable(),
    units: z.number(),
    updated_at: z.string().nullable(),
    fits: z.boolean(),
    may: z.array(z.string()),
    askedAt: z.string().nullable(),
    why: queueWhy.optional(),
    secondStep: z.literal(true).optional(),
    proposal: proposalShape.optional(),
    note: z.string().optional(),
    noteNeeded: z.literal(true).optional(),
    type: z.object({ id: z.string(), code: z.string() }).optional(),
    label: z.literal('Time off').optional(),
    balance: z.array(z.object({ year: z.number(), before: z.number(), after: z.number() })).optional(),
    alsoAway: z.array(z.object({ name: z.string(), days: z.array(z.string()), mine: z.literal(true).optional() })).optional(),
    events: z.array(z.object({ kind: z.string(), at: z.string().nullable(), as_role: z.string().nullable(), from_state: z.string().nullable(), to_state: z.string().nullable(), data: z.record(z.string(), z.unknown()).nullable() })).optional(),
  }),
});

const queueReply = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      as: z.enum(['manager', 'cover', 'next-up', 'hr']),
      status: z.string(),
      step: z.number().nullable(),
      name: z.string(),
      first_day: z.string().nullable(),
      last_day: z.string().nullable(),
      first_part: z.string().nullable(),
      last_part: z.string().nullable(),
      units: z.number(),
      updated_at: z.string().nullable(),
      may: z.array(z.string()),
      askedAt: z.string().nullable(),
      why: queueWhy,
      secondStep: z.literal(true).optional(),
      proposal: proposalShape.optional(),
      type: z.object({ id: z.string(), code: z.string() }).optional(),
      label: z.literal('Time off').optional(),
    }),
  ),
  nextCursor: z.string().nullable(),
  badge: z.string().optional(),
});

const teamReply = z.object({
  data: z.array(
    z.object({
      person: z.string(),
      name: z.string(),
      sample: z.literal(true).optional(),
      days: z.array(z.object({ day: z.string(), parts: z.array(z.string()), state: z.string().optional(), type: z.object({ id: z.string(), code: z.string() }).optional(), label: z.literal('Away').optional() })),
    }),
  ),
});

const awayReply = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    rows: z.array(z.object({ person: z.string(), name: z.string(), label: z.literal('Away'), sample: z.literal(true).optional(), days: z.array(z.object({ day: z.string(), parts: z.array(z.string()) })) })),
  }),
});

const contestedReply = z.object({
  data: z.object({
    limitId: z.string(),
    days: z.array(z.object({ day: z.string(), places: z.number(), taken: z.number(), left: z.number() })),
    rows: z.array(
      z.object({
        id: z.string(),
        as: z.enum(['manager', 'cover', 'next-up', 'hr']),
        name: z.string(),
        status: z.string(),
        step: z.number().nullable(),
        first_day: z.string().nullable(),
        last_day: z.string().nullable(),
        units: z.number(),
        days: z.array(z.string()),
        updated_at: z.string().nullable(),
        fits: z.boolean(),
        may: z.array(z.string()),
        noteNeeded: z.literal(true).optional(),
        balanceAfter: z.number().optional(),
        hadLastYear: z.boolean().optional(),
      }),
    ),
    others: z.number(),
    hrSeesMore: z.literal(true).optional(),
  }),
});

const contestedApplied = z.object({
  data: z.object({
    approved: z.array(z.string()),
    /** Signed at the first of two steps: it holds no place yet. */
    advanced: z.array(z.string()),
    declined: z.array(z.string()),
    skipped: z.array(z.string()),
    notDone: z.array(z.string()),
    stopped: z.object({ id: z.string(), code: z.string(), message: z.string() }).optional(),
  }),
});

const runView = z.object({ id: z.string(), kind: z.string(), year: z.number().nullable(), state: z.string(), made_by: z.string().nullable(), at: z.string().nullable(), counts: z.record(z.string(), z.number()) });
const runLine = z.object({ id: z.string(), employee_id: z.string(), name: z.string(), leave_type_id: z.string().nullable(), outcome: z.string(), figures: z.record(z.string(), z.unknown()), applied_at: z.string().nullable(), undone_at: z.string().nullable(), error: z.string().nullable() });
const runPage = z.object({ data: z.object({ run: runView, lines: z.array(runLine), nextCursor: z.string().nullable() }) });
const runParams = z.object({ connectionId: z.string().min(1).max(64), id: z.string().min(1).max(64) });

const whole = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const word = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

function cardOf(row: Row): z.infer<typeof cardReply> {
  const at = instantOf(row['updated_at']);
  return {
    data: {
      id: String(row['id']),
      status: String(row['status']),
      step: whole(row['step']),
      first_day: dayOf(row['first_day']),
      last_day: dayOf(row['last_day']),
      first_part: word(row['first_part']),
      last_part: word(row['last_part']),
      units: whole(row['units']) ?? 0,
      proposal_first_day: dayOf(row['proposal_first_day']),
      proposal_last_day: dayOf(row['proposal_last_day']),
      updated_at: at === null ? null : new Date(at).toISOString(),
    },
  };
}

export function leaveRoutes(deps: LeaveRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    /** The leave table a route names, for somebody signed in who may read it. Anything else is a table that is not there. */
    async function leaveTable(request: FastifyRequest, params: z.infer<typeof leaveParams>) {
      const missing = () => new NotFoundError('There is no leave here.');
      const principal = getPrincipal(request);
      if (principal?.kind !== 'user') throw new ForbiddenError('Leave is a signed-in person\'s own.');
      const view = await deps.viewFor(params.connectionId);
      if (view === null) throw missing();
      let table: ResolvedTable;
      try {
        table = view.table(params.table);
      } catch {
        throw missing();
      }
      const rule = table.table?.leave;
      if (rule === undefined) throw missing();
      if (!(await request.can(`table:${params.connectionId}:${table.id}:read`))) throw missing();
      const runtime = deps.writes.leave;
      if (runtime === undefined) throw missing();
      const handle = await deps.manager.data(params.connectionId);
      const target = { connectionId: params.connectionId, view, table, db: handle.db, dialect: handle.dialect } as unknown as WriteTarget;
      return { rule, runtime, target, userId: principal.id };
    }

    /**
     * One move of one request, through the write service: under the person's
     * lock, held to the state seen, with the verb's work in the same
     * transaction. A sample person's row is refused before anything else.
     */
    async function move(request: FastifyRequest, params: z.infer<typeof rowParams>, input: { verb: string; to?: string; seen?: z.infer<typeof seenBody>; values?: Row; note?: string | undefined; data?: Record<string, unknown> | undefined }) {
      const { rule, runtime, target, userId } = await leaveTable(request, params);
      const { table } = target;
      let pk: Row;
      try {
        pk = parseRecordId(table, params.id);
      } catch {
        throw new NotFoundError('Record not found.');
      }
      const stored = await fetchByPk(target.db, table, pk);
      if (stored === undefined) throw new NotFoundError('Record not found.');
      if (await runtime.isSample(target, rule, String(stored['employee_id']))) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
      // Before the state guard answers: a refused move would say the row is there, and what state it is in.
      if (runtime.door !== undefined && !(await runtime.door.mayKnow(target, rule, userId, stored))) throw new NotFoundError('Record not found.');
      // A verb with no `seen` is held to the state it read just now; one seen `away` to the state that stands for.
      const seen = input.seen === undefined ? { status: String(stored['status']) } : { ...input.seen, status: seenStatusOf(input.seen.status, stored['status']) };
      // Seen as it is, the move has to be one this person's card offers: a refusal is never that the row moved. The verb judges it again under the lock.
      const current = seen.status === String(stored['status']) && (seen.updated_at === undefined || seen.updated_at === null || instantOf(seen.updated_at) === instantOf(stored['updated_at']));
      if (current && runtime.door !== undefined) {
        const offer = await runtime.door.offer(target, rule, userId, stored);
        const wanted = moveOfVerb(input.verb, input.data);
        if (offer === null || wanted === null || !offer.may.includes(wanted)) throw notOffered(offer !== null);
      }
      const leave: LeaveAct = { verb: input.verb, by: userId, seen: { status: seen.status, ...(seen.updated_at === undefined || seen.updated_at === null ? {} : { updated_at: seen.updated_at }) }, ...(input.note === undefined ? {} : { note: input.note }), ...(input.data === undefined ? {} : { data: input.data }) };
      const context: WriteContext = { ...requestWriteContext(request, 'leave'), ...(input.to === undefined ? {} : { declared: { from: seen.status, to: input.to } }), leave };
      // Past the stamp read, so a look from before this move is out of date even within one second.
      const stamp = bindWriteValue(table.columns.get('updated_at')!, stampAfter(stored['updated_at'], runtime.clock()), target.dialect);
      const values = withSeenState(table, { ...(input.values ?? {}), ...(input.to === undefined ? {} : { status: input.to }), updated_at: stamp }, input.to === undefined ? undefined : seen.status);
      const outcome = await deps.writes.update({
        target,
        pk,
        values,
        context,
        mapError: (error) => mapDbError(error, table),
        announce: async (done) => {
          await afterRecordWrite(app, { request, connectionId: target.connectionId, table, action: 'update', entity: { connectionId: target.connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: done.before ?? stored, after: done.after, origin: 'action' });
          await tellPostings(app, { connectionId: target.connectionId, view: target.view, postings: done.postings, origin: 'action', request });
        },
      });
      if (outcome.after === null) throw new NotFoundError('Record not found.');
      return cardOf(outcome.after);
    }

    app.post(
      '/leave/:connectionId/:table/:id/cancel',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'cancel', to: 'cancelled', seen: request.body.seen }),
    );

    app.post(
      '/leave/:connectionId/:table/:id/withdraw',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ reason: z.string().min(1).max(500), seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'withdraw', to: 'withdrawn', seen: request.body.seen, note: request.body.reason }),
    );

    app.post(
      '/leave/:connectionId/:table/:id/change/ask',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: rowParams,
          // New dates, or the whole request given up before it starts; either with the person's reason for the deciders.
          body: z.union([
            z.object({ first_day: dayText, last_day: dayText, first_part: partChoice.optional(), last_part: partChoice.optional(), reason: z.string().max(500).optional(), seen: seenBody }).strict(),
            z.object({ cancel: z.literal(true), reason: z.string().max(500).optional(), seen: seenBody }).strict(),
          ]),
          response: { 200: cardReply },
        },
      },
      (request) => {
        const body = request.body;
        if ('cancel' in body) return move(request, request.params, { verb: 'change/ask', seen: body.seen, note: body.reason, data: { cancel: true } });
        const { first_day, last_day, first_part, last_part, reason, seen } = body;
        return move(request, request.params, { verb: 'change/ask', seen, note: reason, values: { proposal_first_day: first_day, proposal_last_day: last_day, proposal_first_part: first_part ?? 'full', proposal_last_part: last_part ?? 'full' } });
      },
    );

    app.post(
      '/leave/:connectionId/:table/:id/change/decide',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ to: z.enum(['approved', 'declined']), note: z.string().max(500).optional(), seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'change/decide', seen: request.body.seen, note: request.body.note, data: { to: request.body.to } }),
    );

    app.post(
      '/leave/:connectionId/:table/:id/decide',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ to: z.enum(['approved', 'declined']), note: z.string().max(500).optional(), seen: z.object({ status: z.string().min(1).max(64), updated_at: z.string().min(1).max(64) }).strict() }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'decide', seen: request.body.seen, note: request.body.note, data: { to: request.body.to } }),
    );

    app.post(
      '/leave/:connectionId/:table/:id/back-early/ask',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ last_day: dayText, seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'back-early/ask', seen: request.body.seen, data: { last_day: request.body.last_day } }),
    );

    app.post(
      '/leave/:connectionId/:table/:id/back-early/confirm',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ last_day: dayText, note: z.string().max(500).optional(), seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'back-early/confirm', seen: request.body.seen, note: request.body.note, data: { last_day: request.body.last_day } }),
    );

    for (const [name, to] of [['extend', undefined], ['end', 'closed']] as const) {
      app.post(
        `/leave/:connectionId/:table/:id/sick/${name}`,
        {
          preHandler: app.requireAuth,
          config: { audit: audited('rbac') },
          schema: { params: rowParams, body: z.object({ day: dayText, seen: seenBody }).strict(), response: { 200: cardReply } },
        },
        (request) => move(request, request.params, { verb: `sick/${name}`, ...(to === undefined ? {} : { to }), seen: request.body.seen, data: { day: request.body.day } }),
      );
    }

    app.post(
      '/leave/:connectionId/:table/:id/sick/confirm-return',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: rowParams, body: z.object({ day_ids: z.array(z.union([z.string().min(1).max(64), z.number().int()])).min(1).max(200), certificate: z.boolean().optional(), follow_up_on: dayText.optional(), note: z.string().max(500).optional() }).strict(), response: { 200: cardReply } },
      },
      (request) => move(request, request.params, { verb: 'sick/confirm-return', data: { day_ids: request.body.day_ids, certificate: request.body.certificate === true, ...(request.body.follow_up_on === undefined ? {} : { follow_up_on: request.body.follow_up_on }), ...(request.body.note === undefined ? {} : { note: request.body.note }) } }),
    );

    const retrySecret = deps.secret === undefined ? null : clientKeySecret(deps.secret);

    app.post(
      '/leave/:connectionId/:table/sick',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: leaveParams, body: z.object({ employee_id: z.union([z.string().min(1).max(64), z.number().int()]).optional(), first_day: dayText, first_part: partChoice.optional(), client_key: z.string().min(1).max(64) }).strict(), response: { 200: cardReply, 201: cardReply } },
      },
      async (request, reply) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        const { table, connectionId, view } = target;
        const named = request.body.employee_id === undefined ? undefined : String(request.body.employee_id);
        const whose = await runtime.sickFor(target, rule, userId, named);
        if (await runtime.isSample(target, rule, whose.employeeId)) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
        const retry = staffRetryKey(retrySecret, await declaredColumns(deps.meta, connectionId, view, table), connectionId, table, userId, request.body.client_key);
        const sent = (await target.db.selectFrom(table.id as never).selectAll().where(target.db.dynamic.ref(retry.column), '=', retry.hash as never).limit(1).executeTakeFirst()) as Row | undefined;
        if (sent !== undefined) return reply.status(200).send(cardOf(sent));
        // An open report runs to today, and is extended a day at a time.
        const lastDay = request.body.first_day > whose.today ? request.body.first_day : whose.today;
        const context: WriteContext = { ...requestWriteContext(request, 'leave'), leave: { verb: 'sick', by: userId } };
        try {
          const row = await deps.writes.create({
            target,
            values: { employee_id: whose.employeeId, leave_type_id: whose.typeId, first_day: request.body.first_day, last_day: lastDay, first_part: request.body.first_part ?? 'full', last_part: 'full', [retry.column]: retry.hash },
            context,
            mapError: (error) => {
              if (error instanceof LeaveRetried) throw error;
              return mapDbError(error, table);
            },
            announce: async (made, _written, postings) => {
              const pk = Object.fromEntries(table.primaryKey.map((column) => [column, made[column]]));
              await afterRecordWrite(app, { request, connectionId, table, action: 'create', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: made, origin: 'action' });
              await tellPostings(app, { connectionId, view: target.view, postings, origin: 'action', request });
            },
          });
          return await reply.status(201).send(cardOf(row));
        } catch (error) {
          if (error instanceof LeaveRetried) return reply.status(200).send(cardOf(error.row));
          throw error;
        }
      },
    );

    app.post(
      '/leave/:connectionId/:table/record-past',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: leaveParams,
          body: z.object({ employee_id: z.union([z.string().min(1).max(64), z.number().int()]), type: z.union([z.string().min(1).max(64), z.number().int()]), first_day: dayText, last_day: dayText, first_part: partChoice.optional(), last_part: partChoice.optional(), reason: z.string().min(1).max(500) }).strict(),
          response: { 201: cardReply },
        },
      },
      async (request, reply) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        const { table, connectionId } = target;
        const { employee_id, type, first_day, last_day, first_part, last_part, reason } = request.body;
        if (await runtime.isSample(target, rule, String(employee_id))) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
        const context: WriteContext = { ...requestWriteContext(request, 'leave'), leave: { verb: 'record-past', by: userId, note: reason } };
        const row = await deps.writes.create({
          target,
          values: { employee_id, leave_type_id: type, first_day, last_day, first_part: first_part ?? 'full', last_part: last_part ?? 'full' },
          context,
          mapError: (error) => mapDbError(error, table),
          announce: async (made, _written, postings) => {
            const pk = Object.fromEntries(table.primaryKey.map((column) => [column, made[column]]));
            await afterRecordWrite(app, { request, connectionId, table, action: 'create', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: made, origin: 'action' });
            await tellPostings(app, { connectionId, view: target.view, postings, origin: 'action', request });
          },
        });
        return reply.status(201).send(cardOf(row));
      },
    );

    /** The leave tables of a connection this person may read: where a notice of theirs can be. */
    async function leaveTablesOf(request: FastifyRequest, connectionId: string) {
      const view = await deps.viewFor(connectionId);
      if (view === null) throw new NotFoundError('Record not found.');
      const out: Awaited<ReturnType<typeof leaveTable>>[] = [];
      for (const table of view.model.tables.filter((one) => one.leave !== undefined)) {
        try {
          out.push(await leaveTable(request, { connectionId, table: table.id }));
        } catch (error) {
          if (!(error instanceof NotFoundError)) throw error;
        }
      }
      if (out.length === 0) throw new NotFoundError('Record not found.');
      return out;
    }

    /** The first leave table whose kept rows answer for this id: an app's rows are never another's. */
    async function onKeptRow<T>(request: FastifyRequest, connectionId: string, run: (one: Awaited<ReturnType<typeof leaveTable>>) => Promise<T>): Promise<T> {
      let missing: unknown = new NotFoundError('Record not found.');
      for (const one of await leaveTablesOf(request, connectionId)) {
        try {
          return await run(one);
        } catch (error) {
          if (!(error instanceof NotFoundError)) throw error;
          missing = error;
        }
      }
      throw missing;
    }

    const keptParams = z.object({ connectionId: z.string().min(1).max(64), id: z.string().min(1).max(64) });

    app.post(
      '/leave/:connectionId/notices/:id/read',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: keptParams, response: { 200: z.object({ data: z.object({ id: z.string(), read_at: z.string() }) }) } },
      },
      async (request) => {
        const data = await onKeptRow(request, request.params.connectionId, ({ runtime, target, rule, userId }) => runtime.noticeRead(target, rule, request.params.id, userId));
        await app.rbac.audit(request, { category: 'data', action: 'leave.notice.read', changes: { after: { id: data.id, read_at: data.read_at } } });
        return { data };
      },
    );

    app.post(
      '/leave/:connectionId/expiry/:id/seen',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: keptParams, response: { 200: z.object({ data: z.object({ id: z.string(), seen_at: z.string() }) }) } },
      },
      async (request) => {
        const data = await onKeptRow(request, request.params.connectionId, ({ runtime, target, rule, userId }) => runtime.expirySeen(target, rule, request.params.id, userId));
        // What proves a lapse lawful: on the record, with who and when.
        await app.rbac.audit(request, { category: 'data', action: 'leave.expiry.seen', changes: { after: { id: data.id, seen_at: data.seen_at } } });
        return { data };
      },
    );

    /** One stored request of a leave table, or "not there". */
    async function storedRow(table: ResolvedTable, db: WriteTarget['db'], id: string): Promise<Row> {
      let pk: Row;
      try {
        pk = parseRecordId(table, id);
      } catch {
        throw new NotFoundError('Record not found.');
      }
      const stored = await fetchByPk(db, table, pk);
      if (stored === undefined) throw new NotFoundError('Record not found.');
      return stored;
    }

    app.get(
      '/leave/:connectionId/:table/queue',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading what waits for this person: nothing changes') },
        schema: { params: leaveParams, querystring: z.object({ cursor: z.string().max(300).optional(), limit: z.coerce.number().int().min(1).max(100).default(25) }), response: { 200: queueReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        if (runtime.door === undefined) throw new NotFoundError('There is no leave here.');
        return runtime.door.queue(target, rule, userId, request.query);
      },
    );

    app.get(
      '/leave/:connectionId/:table/team',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading a team\'s days: nothing changes') },
        schema: { params: leaveParams, querystring: z.object({ person: z.string().min(1).max(64).optional(), from: dayText, to: dayText }), response: { 200: teamReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        if (runtime.door === undefined) throw new NotFoundError('There is no leave here.');
        return { data: await runtime.door.team(target, rule, userId, request.query) };
      },
    );

    app.get(
      '/leave/:connectionId/:table/away',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading who is away: nothing changes') },
        schema: { params: leaveParams, querystring: z.object({ from: dayText, to: dayText }), response: { 200: awayReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        if (runtime.door === undefined) throw new NotFoundError('There is no leave here.');
        return { data: await runtime.door.away(target, rule, userId, request.query) };
      },
    );

    app.post(
      '/leave/:connectionId/:table/contested/preview',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('working out who competes for a limit: nothing changes') },
        schema: { params: leaveParams, body: z.object({ limitId: z.string().min(1).max(64), days: z.array(dayText).min(1).max(62) }).strict(), response: { 200: contestedReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        if (runtime.door === undefined) throw new NotFoundError('There is no leave here.');
        return { data: await runtime.door.contested(target, rule, userId, request.body) };
      },
    );

    app.post(
      '/leave/:connectionId/:table/contested/apply',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: leaveParams,
          body: z.object({ approve: z.array(z.string().min(1).max(64)).max(200), decline: z.array(z.string().min(1).max(64)).max(200), note: z.string().max(500).optional(), seen: z.record(z.string(), z.object({ status: z.string().min(1).max(64), updated_at: z.string().min(1).max(64) }).strict()) }).strict(),
          response: { 200: contestedApplied },
        },
      },
      async (request) => {
        const { approve, decline, note, seen } = request.body;
        const ids = [...approve, ...decline];
        if (ids.length === 0) throw new ValidationFailedError('Choose at least one request.', { fields: { approve: { code: 'required' } } });
        if (new Set(ids).size !== ids.length) throw new ValidationFailedError('A request can be decided once.', { fields: { approve: { code: 'duplicate' } } });
        if (ids.some((id) => seen[id] === undefined)) throw new ValidationFailedError('Say what you saw of each request.', { fields: { seen: { code: 'required' } } });
        const { target } = await leaveTable(request, request.params);
        const out: z.infer<typeof contestedApplied>['data'] = { approved: [], advanced: [], declined: [], skipped: [], notDone: [] };
        /** One decision in its own transaction. True to go on. A row somebody already decided is skipped, so a repeat is safe. */
        const one = async (id: string, to: 'approved' | 'declined'): Promise<boolean> => {
          try {
            const { data } = await move(request, { ...request.params, id }, { verb: 'decide', seen: seen[id]!, note, data: { to } });
            (to === 'declined' ? out.declined : data.status === 'approved' ? out.approved : out.advanced).push(id);
            return true;
          } catch (error) {
            if (!(error instanceof AppError)) throw error;
            if (error.code === 'LEAVE_MOVED' && String((await storedRow(target.table, target.db, id))['status']) !== 'pending') {
              out.skipped.push(id);
              return true;
            }
            out.stopped = { id, code: error.code, message: error.message };
            return false;
          }
        };
        const left = (from: readonly string[], at: number) => from.slice(at + 1);
        for (const [at, id] of approve.entries()) {
          if (await one(id, 'approved')) continue;
          out.notDone = [...left(approve, at), ...decline];
          return { data: out };
        }
        // Nobody is refused for a place until every approval has taken theirs. One still waiting on its second step has not.
        if (out.advanced.length > 0) {
          out.notDone = [...decline];
          return { data: out };
        }
        for (const [at, id] of decline.entries()) {
          if (await one(id, 'declined')) continue;
          out.notDone = left(decline, at);
          break;
        }
        return { data: out };
      },
    );

    app.get(
      '/leave/:connectionId/:table/:id/card',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading one fixed card: nothing changes') },
        schema: { params: rowParams, response: { 200: doorCardReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        if (runtime.door === undefined) throw new NotFoundError('Record not found.');
        const data = await runtime.door.card(target, rule, userId, await storedRow(target.table, target.db, request.params.id));
        if (data === null) throw new NotFoundError('Record not found.');
        return { data };
      },
    );

    /** The connection's leave table this person reads, for a route that names no table. */
    async function theLeaveTable(request: FastifyRequest, connectionId: string) {
      const [one] = await leaveTablesOf(request, connectionId);
      if (one?.runtime.door === undefined) throw new NotFoundError('Record not found.');
      return { ...one, door: one.runtime.door };
    }

    const coverReply = z.object({ data: z.object({ id: z.string(), for_user_id: z.string(), cover_user_id: z.string(), cover_employee_id: z.string(), cover_name: z.string(), from_day: z.string(), to_day: z.string() }) });
    const coverLine = z.object({ id: z.string(), for_employee_id: z.string(), for_name: z.string(), cover_employee_id: z.string(), cover_name: z.string(), from_day: z.string(), to_day: z.string(), for_user_id: z.string().optional(), cover_user_id: z.string().optional() });

    app.get(
      '/leave/:connectionId/covers',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading who covers for whom: nothing changes') },
        schema: { params: z.object({ connectionId: z.string().min(1).max(64) }), response: { 200: z.object({ data: z.array(coverLine) }) } },
      },
      async (request) => {
        const { door, target, rule, userId } = await theLeaveTable(request, request.params.connectionId);
        return { data: await door.coversList(target, rule, userId) };
      },
    );
    /** The cover by account (HR's tools), or by their row of the company (a person's picker): one of the two. */
    const coverBody = z
      .object({ for_user_id: z.string().min(1).max(64), cover_user_id: z.string().min(1).max(64).optional(), cover: z.object({ employee: z.union([z.string().min(1).max(64), z.number().int()]) }).strict().optional(), from_day: dayText, to_day: dayText })
      .strict()
      .superRefine((body, ctx) => {
        if ((body.cover_user_id === undefined) === (body.cover === undefined)) ctx.addIssue({ code: 'custom', path: ['cover'], message: 'Name the cover once: by cover_user_id or by cover.employee.' });
      });

    app.post(
      '/leave/:connectionId/covers',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: z.object({ connectionId: z.string().min(1).max(64) }), body: coverBody, response: { 201: coverReply } },
      },
      async (request, reply) => {
        const { door, target, rule, userId } = await theLeaveTable(request, request.params.connectionId);
        const { cover, ...rest } = request.body;
        const data = await door.coverSet(target, rule, userId, { ...rest, ...(cover === undefined ? {} : { cover: { employee: String(cover.employee) } }) });
        await app.rbac.audit(request, { category: 'data', action: 'leave.cover.set', changes: { after: { ...data } } });
        // The cover stands whether or not a notice could be written.
        await door.retellReports(target, rule, data.for_user_id).catch((err: unknown) => request.log.warn({ err }, 'leave: could not tell the new decider of open requests'));
        return reply.status(201).send({ data });
      },
    );

    app.delete(
      '/leave/:connectionId/covers/:id',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: keptParams, response: { 200: z.object({ data: z.object({ id: z.string() }) }) } },
      },
      async (request) => {
        const { door, target, rule, userId } = await theLeaveTable(request, request.params.connectionId);
        const ended = await door.coverDelete(target, rule, userId, request.params.id);
        await app.rbac.audit(request, { category: 'data', action: 'leave.cover.end', changes: { before: { id: request.params.id } } });
        await door.retellReports(target, rule, ended.for_user_id).catch((err: unknown) => request.log.warn({ err }, 'leave: could not tell the new decider of open requests'));
        return { data: { id: request.params.id } };
      },
    );

    const setupGap = z.object({ count: z.number(), people: z.array(z.object({ id: z.string(), name: z.string() })) });
    const setupReply = z.object({
      data: z.object({
        asOf: z.string(),
        people: z.number(),
        sample: z.number(),
        gaps: z.object({ noManager: setupGap, noPattern: setupGap, noLocation: setupGap, noSignIn: setupGap }),
        places: z.array(z.object({ id: z.string(), name: z.string(), zone: z.string(), policyGroup: z.string().nullable(), years: z.array(z.object({ year: z.number(), confirmed: z.boolean() })) })),
        policyGroups: z.array(z.object({ id: z.string(), preset: z.string().nullable(), policies: z.number(), defaultUnconfirmed: z.boolean(), limits: z.array(z.string()) })),
        patterns: z.number(),
        types: z.number(),
        linked: z.number(),
      }),
    });

    /*
     * Get started's checks: who has no manager, no work pattern, no place or
     * no way to sign in, each place's confirmed years, each policy group's
     * rules and what its country's preset does not model (in the reader's
     * language). HR's alone; to anyone else there is no leave here.
     */
    app.get(
      '/leave/:connectionId/setup',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading Get started\'s checks: nothing changes') },
        schema: { params: z.object({ connectionId: z.string().min(1).max(64) }), response: { 200: setupReply } },
      },
      async (request) => {
        const { runtime, target, rule, userId } = await theLeaveTable(request, request.params.connectionId);
        const figures = runtime.figures;
        if (figures === undefined || !(await figures.isHr(target, userId))) throw new NotFoundError('There is no leave here.');
        const today = await venueDayOf(deps.meta, request.params.connectionId, new Date(runtime.clock()));
        return { data: await figures.setup(target, rule, { today, reader: userId }) };
      },
    );

    const team = z.object({ key: z.string(), label: z.string(), people: z.number() });
    const teamReportReply = z.object({
      data: z.object({ asOf: z.string(), from: z.string(), to: z.string(), teams: z.array(team.extend({ days: z.number() })), withheld: z.array(team) }),
    });

    /*
     * The absence-by-team report: annual leave taken in a period (this year to
     * today when none is named), by team, in a fixed order; a group under five
     * is named with its people and no figure. HR's alone, and only while the
     * install has it switched on: to anyone else there is no leave here.
     */
    app.get(
      '/leave/:connectionId/absence-by-team',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading the absence-by-team report: nothing changes') },
        schema: {
          params: z.object({ connectionId: z.string().min(1).max(64) }),
          querystring: z.object({ from: dayText.optional(), to: dayText.optional() }),
          response: { 200: teamReportReply },
        },
      },
      async (request) => {
        const { runtime, target, rule, userId } = await theLeaveTable(request, request.params.connectionId);
        const figures = runtime.figures;
        if (figures === undefined || !(await figures.isHr(target, userId))) throw new NotFoundError('There is no leave here.');
        if (!(await figures.absenceByTeamOn(target, rule))) throw new TeamReportOffError();
        const today = await venueDayOf(deps.meta, request.params.connectionId, new Date(runtime.clock()));
        const from = request.query.from ?? leaveCore.yearStart(leaveCore.yearOf(today));
        const to = request.query.to ?? today;
        if (to < from) throw new ValidationFailedError('The last day is before the first.', { fields: { to: { code: 'before-first' } } });
        if (leaveCore.daysBetween(from, to) >= TEAM_REPORT_MAX_DAYS) throw new ValidationFailedError(`A report covers at most ${String(TEAM_REPORT_MAX_DAYS)} days.`, { fields: { to: { code: 'too-long' } } });
        return { data: await figures.absenceByTeam(target, rule, { today, from, to, reader: userId }) };
      },
    );

    const feedReply = z.object({ data: z.object({ link: z.string().nullable() }) });
    /**
     * The asker's own feed, and nobody else's: there is no way to name another
     * account, and it holds only their own days. Somebody who is no person of this company has no feed, and a
     * link is given only on a server with a public address.
     */
    async function ownFeed(request: FastifyRequest, connectionId: string) {
      const none = () => new NotFoundError('You have no leave here.');
      const { door, target, rule, userId } = await theLeaveTable(request, connectionId);
      if (deps.feed === undefined || (await door.feed(target, rule, userId)) === null) throw none();
      const appKey = await appKeyOfTable(deps.meta, connectionId, target.table.id);
      if (appKey === null) throw none();
      return { feed: deps.feed, key: { connectionId, appKey, userId } };
    }

    app.get(
      '/leave/:connectionId/feed',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('a person reading their own calendar link: it changes no leave') },
        schema: { params: z.object({ connectionId: z.string().min(1).max(64) }), response: { 200: feedReply } },
      },
      async (request) => {
        const { feed, key } = await ownFeed(request, request.params.connectionId);
        return { data: { link: await feed.link(key) } };
      },
    );

    app.post(
      '/leave/:connectionId/feed/renew',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: z.object({ connectionId: z.string().min(1).max(64) }), response: { 200: feedReply } },
      },
      async (request) => {
        const { feed, key } = await ownFeed(request, request.params.connectionId);
        const link = await feed.renew(key);
        await app.rbac.audit(request, { category: 'settings', action: 'leave.feed.renew', connectionId: key.connectionId, changes: { after: { app: key.appKey } } });
        return { data: { link } };
      },
    );

    /** The leave runs of this connection, for somebody signed in who reads its leave. */
    async function runsOf(request: FastifyRequest, connectionId: string) {
      const { runtime, target, rule, userId } = await theLeaveTable(request, connectionId);
      if (runtime.periods === undefined) throw new NotFoundError('There is no leave here.');
      return { periods: runtime.periods, target, rule, userId };
    }

    app.post(
      '/leave/:connectionId/runs',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: z.object({ connectionId: z.string().min(1).max(64) }),
          body: z.object({ kind: z.string().min(1).max(32), year: z.number().int().min(1970).max(9999).optional(), scope: z.object({ employee_id: z.string().min(1).max(64).optional() }).strict().optional(), input: z.record(z.string(), z.unknown()).optional() }).strict(),
          response: { 201: z.object({ data: runPage.shape.data.extend({ sampleSkipped: z.number() }) }) },
        },
      },
      async (request, reply) => {
        const { periods, target, rule, userId } = await runsOf(request, request.params.connectionId);
        const data = await periods.preview(target, rule, userId, request.body);
        await app.rbac.audit(request, { category: 'data', action: 'leave.run.preview', changes: { after: { run: data.run.id, kind: data.run.kind, year: data.run.year, counts: data.run.counts } } });
        return reply.status(201).send({ data });
      },
    );

    app.get(
      '/leave/:connectionId/runs/:id',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('HR reading a run\'s lines: nothing changes') },
        schema: { params: runParams, querystring: z.object({ cursor: z.string().max(64).optional(), limit: z.coerce.number().int().min(1).max(200).optional() }), response: { 200: runPage } },
      },
      async (request) => {
        const { periods, target, rule, userId } = await runsOf(request, request.params.connectionId);
        return { data: await periods.read(target, rule, userId, request.params.id, request.query) };
      },
    );

    app.post(
      '/leave/:connectionId/runs/:id/apply',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: runParams,
          body: z.object({ lines: z.array(z.string().min(1).max(64)).max(5000).optional() }).strict(),
          response: { 200: z.object({ data: z.object({ run: runView, applied: z.array(z.string()), changed: z.array(z.string()), failed: z.array(z.object({ id: z.string(), code: z.string(), message: z.string() })), skipped: z.array(z.string()) }) }) },
        },
      },
      async (request) => {
        const { periods, target, rule, userId } = await runsOf(request, request.params.connectionId);
        const data = await periods.apply(target, rule, userId, request.params.id, request.body.lines);
        await app.rbac.audit(request, { category: 'data', action: 'leave.run.apply', changes: { after: { run: data.run.id, kind: data.run.kind, applied: data.applied.length, changed: data.changed.length, failed: data.failed.length } } });
        return { data };
      },
    );

    app.post(
      '/leave/:connectionId/runs/:id/undo',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: runParams,
          body: z.object({ lines: z.array(z.string().min(1).max(64)).min(1).max(5000) }).strict(),
          response: { 200: z.object({ data: z.object({ run: runView, undone: z.array(z.string()), refused: z.array(z.object({ id: z.string(), code: z.string(), message: z.string(), details: z.unknown().optional() })) }) }) },
        },
      },
      async (request) => {
        const { periods, target, rule, userId } = await runsOf(request, request.params.connectionId);
        const data = await periods.undo(target, rule, userId, request.params.id, request.body.lines);
        await app.rbac.audit(request, { category: 'data', action: 'leave.run.undo', changes: { after: { run: data.run.id, kind: data.run.kind, undone: data.undone.length, refused: data.refused.length } } });
        return { data };
      },
    );

    app.post(
      '/leave/:connectionId/expiry/:id/send',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: keptParams, response: { 200: z.object({ data: z.object({ id: z.string(), sent_at: z.string() }) }) } },
      },
      async (request) => {
        const data = await onKeptRow(request, request.params.connectionId, ({ runtime, target, rule, userId }) => runtime.expirySend(target, rule, request.params.id, userId));
        await app.rbac.audit(request, { category: 'data', action: 'leave.expiry.send', changes: { after: { id: data.id, sent_at: data.sent_at } } });
        return { data };
      },
    );

    app.post(
      '/leave/:connectionId/expiry/:id/fresh',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: {
          params: keptParams,
          response: { 201: z.object({ data: z.object({ id: z.string(), employee_id: z.string(), leave_type_id: z.string(), year: z.number(), kind: z.string(), generation: z.number(), at_risk: z.number(), carry_units: z.number(), carry_until: z.string().nullable(), sent_at: z.string().nullable(), take_by: z.string() }) }) },
        },
      },
      async (request, reply) => {
        const { periods, target, rule, userId } = await runsOf(request, request.params.connectionId);
        const data = await periods.freshNotice(target, rule, userId, request.params.id);
        await app.rbac.audit(request, { category: 'data', action: 'leave.expiry.fresh', changes: { after: { id: data.id, lot: request.params.id, at_risk: data.at_risk, sent_at: data.sent_at } } });
        return reply.status(201).send({ data });
      },
    );

    app.get(
      '/leave/:connectionId/:table/state',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('a person reading their own leave figures: nothing changes') },
        schema: { params: leaveParams, response: { 200: standingReply } },
      },
      async (request) => {
        const { rule, runtime, target, userId } = await leaveTable(request, request.params);
        const data = await runtime.standing(target, rule, userId);
        if (data === null) throw new NotFoundError('You have no leave here.');
        return { data };
      },
    );
  };
}
