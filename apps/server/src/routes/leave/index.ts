// SPDX-License-Identifier: AGPL-3.0-only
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
 *
 * A move answers the row's fixed card: never a type, a balance or an event.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { afterRecordWrite } from '../../crud/after-record-write.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { fetchByPk, parseRecordId, pkLabel } from '../../crud/records.js';
import { withSeenState } from '../../crud/seen-state.js';
import { dayOf, instantOf } from '../../crud/states.js';
import type { LeaveAct, WriteContext, WriteTarget } from '../../crud/write-context.js';
import { requestWriteContext, type RecordWriteService } from '../../crud/write-service.js';
import { bindWriteValue } from '../../crud/write-values.js';
import { AppError, ForbiddenError, NotFoundError } from '../../errors.js';
import { getPrincipal } from '../../rbac/principal.js';
import { mapDbError } from '../data/index.js';

export interface LeaveRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  writes: Pick<RecordWriteService, 'leave' | 'update'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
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

const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const partChoice = z.enum(['full', 'am', 'pm']);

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
    async function move(request: FastifyRequest, params: z.infer<typeof rowParams>, input: { verb: string; to?: string; seen: z.infer<typeof seenBody>; values?: Row; note?: string | undefined; data?: Record<string, unknown> | undefined }) {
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
      const leave: LeaveAct = { verb: input.verb, by: userId, seen: { status: input.seen.status, ...(input.seen.updated_at === undefined || input.seen.updated_at === null ? {} : { updated_at: input.seen.updated_at }) }, ...(input.note === undefined ? {} : { note: input.note }), ...(input.data === undefined ? {} : { data: input.data }) };
      const context: WriteContext = { ...requestWriteContext(request, 'leave'), ...(input.to === undefined ? {} : { declared: { from: input.seen.status, to: input.to } }), leave };
      const stamp = bindWriteValue(table.columns.get('updated_at')!, new Date(runtime.clock()).toISOString(), target.dialect);
      const values = withSeenState(table, { ...(input.values ?? {}), ...(input.to === undefined ? {} : { status: input.to }), updated_at: stamp }, input.to === undefined ? undefined : input.seen.status);
      const outcome = await deps.writes.update({
        target,
        pk,
        values,
        context,
        mapError: (error) => mapDbError(error, table),
        announce: async (done) => {
          await afterRecordWrite(app, { request, connectionId: target.connectionId, table, action: 'update', entity: { connectionId: target.connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: done.before ?? stored, after: done.after, origin: 'action' });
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
        schema: { params: rowParams, body: z.object({ first_day: dayText, last_day: dayText, first_part: partChoice.optional(), last_part: partChoice.optional(), seen: seenBody }).strict(), response: { 200: cardReply } },
      },
      (request) => {
        const { first_day, last_day, first_part, last_part, seen } = request.body;
        return move(request, request.params, { verb: 'change/ask', seen, values: { proposal_first_day: first_day, proposal_last_day: last_day, proposal_first_part: first_part ?? 'full', proposal_last_part: last_part ?? 'full' } });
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
