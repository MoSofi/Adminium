// SPDX-License-Identifier: MIT
/**
 * A DESK'S STAFF VERBS: `/api/v1/desk/:connectionId/:table/…`, for a person
 * who reaches the ticket: its table's read, and its row by their row limits.
 * A verb that writes asks their UPDATE reach of the row (which holds their
 * read under it): a role that reads every ticket and works one team's changes
 * only that team's. A read (a saved reply filled, held mail listed) asks the
 * read reach alone.
 * Every write is the door's (`desk/staff.ts`), announced once it has
 * committed as a row's own write is: live screens, the desk's rules, and the
 * audit, as the person who made it.
 *
 *   POST tickets/:ticket/reply              the customer's answer, mailed
 *   POST tickets/:ticket/notes              an internal note
 *   POST tickets/:ticket/state              Open, Waiting, On hold, Solved
 *   POST tickets/:ticket/priority
 *   POST tickets/:ticket/assign             anyone (the assign right), or oneself
 *   POST tickets/:ticket/take               to oneself
 *   POST tickets/:ticket/team
 *   POST tickets/:ticket/tags
 *   POST tickets/:ticket/cc                 Cc's added, kept, taken off
 *   POST tickets/:ticket/spam               marked as spam: out of the queue, under held mail
 *   POST tickets/:ticket/not-spam           let back in (the release right)
 *   POST tickets/:ticket/messages/:message/resend
 *   POST tickets/:ticket/merge              into another ticket (the merge right)
 *   POST tickets/:ticket/unmerge            the merge undone (the merge right)
 *   POST tickets/:ticket/split              messages to a new ticket (the merge right)
 *   POST tickets/:ticket/follow-up          a closed request followed up
 *   POST tickets/:ticket/confirm-ask        the customer asked to confirm their address
 *   GET  macros                             the saved replies this person may use
 *   GET  tickets/:ticket/macros/:macro      one filled from the ticket
 *   POST tickets/:ticket/macros/:macro      used on it
 *   POST bulk                               one action on many tickets
 *   GET  held                               held mail (the release right)
 *   POST held/:held/release | held/:held/block
 *   GET  allowed                            the senders always let through (the release right)
 *   DELETE allowed/:held                    one taken off that list
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { afterRecordWrite } from '../../crud/after-record-write.js';
import { pkLabel } from '../../crud/records.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { canReadPii } from '../../crud/mask.js';
import { readViewFor } from '../../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../../crud/row-limit-context.js';
import type { RowAction } from '../../crud/row-limit.js';
import { deskReaderKey } from '../../desk/mail/inbound.js';
import type { DeskCc } from '../../desk/cc.js';
import type { DeskConfirmAsk } from '../../desk/confirm-ask.js';
import type { DeskHeld } from '../../desk/held.js';
import type { DeskMacros } from '../../desk/macros.js';
import type { DeskMerge } from '../../desk/merge.js';
import { DESK_RETRY_KEY_MOST } from '../../desk/intake.js';
import { holdsDeskRight } from '../../desk/rights.js';
import type { DeskSpam } from '../../desk/spam.js';
import type { DeskDone, DeskPlace, DeskStaff, DeskStaffChange } from '../../desk/staff.js';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import { deskOf } from './index.js';

export interface DeskVerbRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  staff: DeskStaff;
  macros: DeskMacros;
  held: DeskHeld;
  merge: DeskMerge;
  spam: DeskSpam;
  cc: DeskCc;
  /** "Ask them to confirm": the desk's confirm mail to an address nothing has proved. */
  confirmAsk: DeskConfirmAsk;
  now?: () => number;
}

const deskParams = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });
const ticketParams = deskParams.extend({ ticket: z.string().min(1).max(64) });
const key = z.string().min(1).max(64);
const words = z.string().min(1).max(100_000);
const fileIds = z.array(key).max(10).default([]);
const handState = z.enum(['open', 'waiting', 'on_hold', 'solved']);

const replyBody = z.object({ body: words, version: z.number().int().min(0), then: handState.nullable().default(null), retryKey: z.string().min(8).max(DESK_RETRY_KEY_MOST).nullable().default(null), files: fileIds }).strict();
const repliedReply = z.object({ data: z.object({ message: z.string(), delivery: z.string(), again: z.boolean() }) });
const okReply = z.object({ data: z.record(z.string(), z.unknown()) });
const macroLine = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(['shared', 'personal']),
  body: z.string(),
  actions: z.object({ state: z.string().nullable(), priority: z.string().nullable(), assignee: z.string().nullable(), team: z.string().nullable(), tag: z.string().nullable(), skipped: z.array(z.string()) }),
});
const bulkAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('state'), state: handState }).strict(),
  z.object({ kind: z.literal('priority'), priority: z.enum(['urgent', 'high', 'normal', 'low']) }).strict(),
  z.object({ kind: z.literal('assign'), assignee: key.nullable() }).strict(),
  z.object({ kind: z.literal('team'), team: key.nullable() }).strict(),
  z.object({ kind: z.literal('tags'), add: z.array(key).max(20).default([]), remove: z.array(key).max(20).default([]) }).strict(),
  z.object({ kind: z.literal('macro'), macro: key }).strict(),
  z.object({ kind: z.literal('spam') }).strict(),
  z.object({ kind: z.literal('not_spam'), always: z.boolean().default(false) }).strict(),
]);
const heldLine = z.object({ id: z.string(), reason: z.string(), ticket: z.string().nullable(), subject: z.string().nullable(), address: z.string().nullable(), body: z.string(), senderTrust: z.string().nullable(), receivedAt: z.string().nullable(), marked: z.boolean() });
const allowedLine = z.object({ id: z.string(), address: z.string().nullable(), ticket: z.string().nullable(), decidedBy: z.string().nullable(), decidedAt: z.string().nullable() });
const ccBody = z
  .object({
    add: z.array(z.object({ address: z.string().min(3).max(254), name: z.string().max(200).nullable().default(null) }).strict()).max(10).default([]),
    keep: z.array(key).max(10).default([]),
    remove: z.array(key).max(10).default([]),
  })
  .strict();
const ccReply = z.object({ data: z.object({ people: z.array(z.object({ id: z.string(), address: z.string().nullable(), name: z.string().nullable(), state: z.string() })) }) });

export function deskVerbRoutes(deps: DeskVerbRouteDeps): FastifyPluginAsyncZod {
  const now = deps.now ?? Date.now;
  return async (app) => {
    /**
     * The desk, this person, and whether they reach a ticket of it: `reaches`
     * to change it (their update reach), `reads` to read it.
     */
    async function deskFor(request: FastifyRequest, params: z.infer<typeof deskParams>) {
      const { view, table, rule, userId } = await deskOf(deps, request, params);
      const { db, dialect } = await deps.manager.data(params.connectionId);
      const target: DeskPlace = { connectionId: params.connectionId, view, tickets: table, rule, db: db as DeskPlace['db'], dialect, key: deskReaderKey(params.connectionId, table.id) };
      const rows = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), params.connectionId, view.model);
      const reachOf = (action: RowAction) => {
        const rowTest = rowTestOf(rows, table.id, action);
        return async (ticketId: string): Promise<boolean> => {
          const column = table.columns.get('id');
          const id = column !== undefined && ['integer', 'bigint'].includes(column.logicalType) ? (/^\d{1,18}$/.test(ticketId) ? Number(ticketId) : null) : ticketId;
          if (id === null) return false;
          let query = target.db.selectFrom(`${table.id} as t` as never).select('t.id' as never).where('t.id' as never, '=', id as never);
          if (rowTest !== null) {
            await rowTest.prepare?.(target.db as never);
            query = query.where(rowTest(target.db as never, 't') as never);
          }
          return (await query.limit(1).executeTakeFirst()) !== undefined;
        };
      };
      const canAssign = await holdsDeskRight(deps.meta, request, params.connectionId, table.id, 'assign');
      // Asked only by a verb that needs it (a spam mark is the sender's too for the release right).
      const mayRelease = () => holdsDeskRight(deps.meta, request, params.connectionId, table.id, 'release');
      return { target, userId, reaches: reachOf('update'), reads: reachOf('read'), actor: { userId, canAssign, mayRelease } };
    }

    /**
     * The ticket, when this person reaches it to change it (`read`: to read
     * it); anything else is not there. One they read but may not change is
     * refused by name, so the screen can say why.
     */
    async function ticketFor(request: FastifyRequest, params: z.infer<typeof ticketParams>, action: 'read' | 'update' = 'update') {
      const desk = await deskFor(request, params);
      if (!(await desk.reads(params.ticket))) throw new NotFoundError('Ticket not found.');
      if (action === 'update' && !(await desk.reaches(params.ticket))) throw new ForbiddenError('You read this ticket but may not change it.', 'FORBIDDEN', { reason: 'DESK_NO_UPDATE_REACH' });
      return desk;
    }

    /** Each change announced as the person's own write, then the work that waited on the commit. */
    async function announce(request: FastifyRequest, changes: readonly DeskStaffChange[]): Promise<void> {
      for (const change of changes) {
        const pk = { id: change.after['id'] as string | number };
        try {
          await afterRecordWrite(app as unknown as FastifyInstance, {
            request,
            meta: deps.meta,
            connectionId: change.target.connectionId,
            table: change.target.tickets,
            action: 'update',
            entity: { connectionId: change.target.connectionId, table: change.target.tickets.id, pk, label: pkLabel(change.target.tickets, pk) },
            before: change.before,
            after: change.after,
            origin: 'dashboard',
          });
        } catch (error) {
          request.log.warn({ err: error, ticket: pk.id }, 'desk: a ticket change could not be announced');
        }
      }
    }

    async function finish<T>(request: FastifyRequest, done: DeskDone<T>): Promise<T> {
      await announce(request, done.changes);
      if (done.after === null) return done.result;
      try {
        return await done.after();
      } catch (error) {
        request.log.warn({ err: error }, 'desk: the work after a verb did not finish');
        return done.result;
      }
    }

    /** The audit row of a verb that changes no ticket column (a note, a resend, held mail). */
    const auditVerb = (request: FastifyRequest, target: DeskPlace, action: string, ticket: string | null, changes: Record<string, unknown>) =>
      app.rbac.audit(request, {
        category: 'data',
        action,
        connectionId: target.connectionId,
        ...(ticket === null ? {} : { entity: { connectionId: target.connectionId, table: target.tickets.id, pk: { id: ticket }, label: ticket } }),
        changes: { after: changes },
      } as never);

    const verb = { preHandler: app.requireAuth, config: { audit: audited('rbac') } };

    app.post('/desk/:connectionId/:table/tickets/:ticket/reply', { ...verb, schema: { params: ticketParams, body: replyBody, response: { 200: repliedReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      const done = await deps.staff.reply(target, actor, request.params.ticket, request.body, now());
      return { data: await finish(request, done) };
    });

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/notes',
      { ...verb, schema: { params: ticketParams, body: z.object({ body: words, files: fileIds }).strict(), response: { 200: okReply } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        const done = await deps.staff.note(target, actor, request.params.ticket, request.body, now());
        await auditVerb(request, target, 'desk.note', request.params.ticket, { note: done.result.note, files: request.body.files.length });
        return { data: await finish(request, done) };
      },
    );

    app.post('/desk/:connectionId/:table/tickets/:ticket/state', { ...verb, schema: { params: ticketParams, body: z.object({ state: handState }).strict(), response: { 200: okReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      return { data: await finish(request, await deps.staff.state(target, actor, request.params.ticket, request.body.state, now())) };
    });

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/priority',
      { ...verb, schema: { params: ticketParams, body: z.object({ priority: z.enum(['urgent', 'high', 'normal', 'low']) }).strict(), response: { 200: okReply } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        return { data: await finish(request, await deps.staff.priority(target, actor, request.params.ticket, request.body.priority, now())) };
      },
    );

    app.post('/desk/:connectionId/:table/tickets/:ticket/assign', { ...verb, schema: { params: ticketParams, body: z.object({ assignee: key.nullable() }).strict(), response: { 200: okReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      return { data: await finish(request, await deps.staff.assign(target, actor, request.params.ticket, request.body.assignee, now())) };
    });

    app.post('/desk/:connectionId/:table/tickets/:ticket/take', { ...verb, schema: { params: ticketParams, response: { 200: okReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      const own = await deps.staff.agentOf(target, actor.userId);
      if (own === null) throw new ForbiddenError('Only a person who works the desk takes a ticket.', 'FORBIDDEN', { reason: 'DESK_NOT_AN_AGENT' });
      return { data: await finish(request, await deps.staff.assign(target, actor, request.params.ticket, String(own['id']), now())) };
    });

    app.post('/desk/:connectionId/:table/tickets/:ticket/team', { ...verb, schema: { params: ticketParams, body: z.object({ team: key.nullable() }).strict(), response: { 200: okReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      return { data: await finish(request, await deps.staff.team(target, actor, request.params.ticket, request.body.team, now())) };
    });

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/tags',
      { ...verb, schema: { params: ticketParams, body: z.object({ add: z.array(key).max(20).default([]), remove: z.array(key).max(20).default([]) }).strict(), response: { 200: okReply } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        return { data: await finish(request, await deps.staff.tags(target, actor, request.params.ticket, request.body, now())) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/messages/:message/resend',
      { ...verb, schema: { params: ticketParams.extend({ message: key }), response: { 200: repliedReply } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        const done = await deps.staff.resend(target, actor, request.params.ticket, request.params.message, now());
        await auditVerb(request, target, 'desk.resend', request.params.ticket, { message: request.params.message });
        return { data: await finish(request, done) };
      },
    );

    /** The merge right, for a move of rows between tickets. */
    async function merger(request: FastifyRequest, params: z.infer<typeof ticketParams>) {
      const desk = await ticketFor(request, params);
      if (!(await holdsDeskRight(deps.meta, request, params.connectionId, desk.target.tickets.id, 'merge'))) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_DESK_MERGE_ACCESS' });
      return desk;
    }

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/merge',
      {
        ...verb,
        schema: {
          params: ticketParams,
          body: z.object({ into: key }).strict(),
          response: { 200: z.object({ data: z.object({ ticket: z.string(), into: z.string(), moved: z.record(z.string(), z.number()) }) }) },
        },
      },
      async (request) => {
        const { target, actor, reaches, reads } = await merger(request, request.params);
        if (!(await reads(request.body.into))) throw new NotFoundError('Ticket not found.');
        if (!(await reaches(request.body.into))) throw new ForbiddenError('You read that ticket but may not change it.', 'FORBIDDEN', { reason: 'DESK_NO_UPDATE_REACH' });
        return { data: await finish(request, await deps.merge.merge(target, actor, request.params.ticket, request.body.into, now())) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/unmerge',
      { ...verb, schema: { params: ticketParams, response: { 200: z.object({ data: z.object({ ticket: z.string(), from: z.string(), moved: z.record(z.string(), z.number()), stayed: z.number() }) }) } } },
      async (request) => {
        const { target, actor, reaches } = await merger(request, request.params);
        return { data: await finish(request, await deps.merge.unmerge(target, actor, request.params.ticket, now(), reaches)) };
      },
    );

    const opened = z.object({ data: z.object({ ticket: z.string(), code: z.string().nullable(), created: z.boolean() }) });

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/split',
      { ...verb, schema: { params: ticketParams, body: z.object({ messages: z.array(key).min(1).max(200), subject: z.string().max(191).nullable().default(null) }).strict(), response: { 200: opened } } },
      async (request) => {
        const { target, actor } = await merger(request, request.params);
        return { data: await finish(request, await deps.merge.split(target, actor, request.params.ticket, request.body, now())) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/follow-up',
      { ...verb, schema: { params: ticketParams, body: z.object({ subject: z.string().max(191).nullable().default(null) }).strict(), response: { 200: opened } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        const done = await deps.merge.followUp(target, actor, request.params.ticket, request.body, now());
        if (done.result.created) await auditVerb(request, target, 'desk.follow-up', done.result.ticket, { follow_up_of: request.params.ticket });
        return { data: await finish(request, done) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/confirm-ask',
      { ...verb, schema: { params: ticketParams, response: { 200: z.object({ data: z.object({ ticket: z.string(), againAt: z.number() }) }) } } },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        const asked = await deps.confirmAsk.ask(target, actor, request.params.ticket, now());
        await auditVerb(request, target, 'desk.confirm-ask', asked.ticket, {});
        return { data: asked };
      },
    );

    app.get(
      '/desk/:connectionId/:table/macros',
      { preHandler: app.requireAuth, config: { audit: auditExempt("reading a desk's saved replies: nothing changes") }, schema: { params: deskParams, response: { 200: z.object({ data: z.array(macroLine) }) } } },
      async (request) => {
        const { target, userId } = await deskFor(request, request.params);
        return { data: await deps.macros.list(target, userId) };
      },
    );

    app.get(
      '/desk/:connectionId/:table/tickets/:ticket/macros/:macro',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('filling a saved reply from a ticket: nothing changes') },
        schema: { params: ticketParams.extend({ macro: key }), response: { 200: z.object({ data: z.object({ text: z.string(), missing: z.array(z.string()), unknown: z.array(z.string()), actions: macroLine.shape.actions }) }) } },
      },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params, 'read');
        // Filled as the queue shows the ticket: a column their role hides, or a personal one they see masked, fills nothing.
        const shown = (await readViewFor(request, target.view)).table(target.tickets.id);
        const unmasked = await canReadPii(request, target.connectionId, target.tickets.id);
        return { data: await deps.macros.preview(target, actor, request.params.ticket, request.params.macro, { table: shown, unmasked }) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/macros/:macro',
      {
        ...verb,
        schema: {
          params: ticketParams.extend({ macro: key }),
          body: z
            .object({
              reply: z
                .object({
                  version: z.number().int().min(0),
                  retryKey: z.string().min(8).max(DESK_RETRY_KEY_MOST).nullable().default(null),
                  body: words.optional(),
                  files: fileIds,
                  // The person's own "send and set": null sets none; left out, the saved reply's state is taken.
                  then: handState.nullable().optional(),
                })
                .strict()
                .nullable()
                .default(null),
            })
            .strict(),
          response: { 200: z.object({ data: z.object({ steps: z.array(z.object({ step: z.string(), outcome: z.string(), code: z.string().optional() })), reply: repliedReply.shape.data.nullable() }) }) },
        },
      },
      async (request) => {
        const { target, actor } = await ticketFor(request, request.params);
        const done = await deps.macros.apply(target, actor, request.params.ticket, request.params.macro, request.body.reply, now());
        await auditVerb(request, target, 'desk.macro', request.params.ticket, { macro: request.params.macro, steps: done.result.steps });
        return { data: await finish(request, done) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/bulk',
      {
        ...verb,
        schema: {
          params: deskParams,
          body: z.object({ tickets: z.array(key).min(1).max(100), action: bulkAction }).strict(),
          response: { 200: z.object({ data: z.array(z.object({ ticket: z.string(), outcome: z.enum(['done', 'refused', 'not_run']), code: z.string().optional() })) }) },
        },
      },
      async (request) => {
        const { target, actor, reaches, reads } = request.body.action.kind === 'not_spam' ? await releaser(request, request.params) : await deskFor(request, request.params);
        // A ticket they read but may not change is refused by name; one they do not read is not there.
        const reach = async (ticketId: string): Promise<true | string> => ((await reads(ticketId)) ? ((await reaches(ticketId)) ? true : 'DESK_NO_UPDATE_REACH') : 'NOT_FOUND');
        const lines = await deps.macros.bulk(target, actor, request.body.tickets, request.body.action, reach, async (done) => void (await finish(request, done)));
        return { data: lines };
      },
    );

    /** The release right, for held mail. */
    async function releaser(request: FastifyRequest, params: z.infer<typeof deskParams>) {
      const desk = await deskFor(request, params);
      if (!(await holdsDeskRight(deps.meta, request, params.connectionId, desk.target.tickets.id, 'release'))) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_DESK_RELEASE_ACCESS' });
      return { ...desk, held: { ticket: desk.reads, inbox: await inboxReach(request, desk.target) } };
    }

    /**
     * Whether this person reaches an inbox, for mail held on no ticket yet: every
     * inbox when they read every ticket, otherwise one they read a ticket of.
     */
    async function inboxReach(request: FastifyRequest, target: DeskPlace): Promise<(inboxId: string | null) => Promise<boolean>> {
      const table = target.tickets;
      const rowTest = rowTestOf(await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), target.connectionId, target.view.model), table.id, 'read');
      return async (inboxId) => {
        if (rowTest === null) return true;
        const column = table.columns.get('inbox_id');
        if (inboxId === null || column === undefined) return false;
        const id = ['integer', 'bigint'].includes(column.logicalType) ? (/^\d{1,18}$/.test(inboxId) ? Number(inboxId) : null) : inboxId;
        if (id === null) return false;
        await rowTest.prepare?.(target.db as never);
        const query = target.db.selectFrom(`${table.id} as t` as never).select('t.id' as never).where('t.inbox_id' as never, '=', id as never).where(rowTest(target.db as never, 't') as never);
        return (await query.limit(1).executeTakeFirst()) !== undefined;
      };
    }

    app.get(
      '/desk/:connectionId/:table/held',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt("reading a desk's held mail: nothing changes") },
        schema: { params: deskParams, querystring: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }), response: { 200: z.object({ data: z.object({ lines: z.array(heldLine), count: z.number() }) }) } },
      },
      async (request) => {
        const { target, held } = await releaser(request, request.params);
        return { data: await deps.held.list(target, held, request.query.limit) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/held/:held/release',
      {
        ...verb,
        schema: {
          params: deskParams.extend({ held: key }),
          body: z.object({ as: z.enum(['message', 'note', 'new']).nullable().default(null), ticket: key.nullable().default(null), confirm: z.boolean().default(false), always: z.boolean().default(false) }).strict(),
          response: { 200: z.object({ data: z.object({ ticketId: z.string(), messageId: z.string().nullable(), noteId: z.string().nullable(), created: z.boolean(), as: z.string(), allowed: z.boolean() }) }) },
        },
      },
      async (request) => {
        const { target, actor, reaches, held } = await releaser(request, request.params);
        if (request.body.ticket !== null && !(await reaches(request.body.ticket))) throw new NotFoundError('Ticket not found.');
        const own = await deps.staff.agentOf(target, actor.userId);
        const { done, ...released } = await deps.held.release(target, { ...actor, authorId: own === null ? null : String(own['id']) }, request.params.held, { as: request.body.as, ticketId: request.body.ticket, confirm: request.body.confirm, always: request.body.always }, held, now());
        if (done !== null) await finish(request, done);
        await auditVerb(request, target, released.allowed ? 'desk.held.allow' : 'desk.held.release', released.ticketId, { held: request.params.held, as: released.as, allowed: released.allowed });
        return { data: released };
      },
    );

    app.post('/desk/:connectionId/:table/held/:held/block', { ...verb, schema: { params: deskParams.extend({ held: key }), response: { 200: okReply } } }, async (request) => {
      const { target, actor, held } = await releaser(request, request.params);
      await deps.held.block(target, actor, request.params.held, held, now());
      await auditVerb(request, target, 'desk.held.block', null, { held: request.params.held });
      return { data: { blocked: true } };
    });

    app.post('/desk/:connectionId/:table/tickets/:ticket/cc', { ...verb, schema: { params: ticketParams, body: ccBody, response: { 200: ccReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      const done = await deps.cc.cc(target, actor, request.params.ticket, request.body, now());
      // How many, never who: the people are on the ticket, and the audit keeps no address.
      await auditVerb(request, target, 'desk.cc', request.params.ticket, { added: request.body.add.length, kept: request.body.keep.length, removed: request.body.remove.length });
      return { data: await finish(request, done) };
    });

    app.post('/desk/:connectionId/:table/tickets/:ticket/spam', { ...verb, schema: { params: ticketParams, response: { 200: okReply } } }, async (request) => {
      const { target, actor } = await ticketFor(request, request.params);
      const done = await deps.spam.mark(target, actor, request.params.ticket, now());
      await auditVerb(request, target, 'desk.spam', request.params.ticket, { held: done.result.held, sender: done.result.sender });
      return { data: await finish(request, done) };
    });

    app.post(
      '/desk/:connectionId/:table/tickets/:ticket/not-spam',
      { ...verb, schema: { params: ticketParams, body: z.object({ always: z.boolean().default(false) }).strict(), response: { 200: okReply } } },
      async (request) => {
        const { target, actor, reaches } = await releaser(request, request.params);
        if (!(await reaches(request.params.ticket))) throw new NotFoundError('Ticket not found.');
        const done = await deps.spam.unmark(target, actor, request.params.ticket, { always: request.body.always }, now());
        await auditVerb(request, target, request.body.always ? 'desk.held.allow' : 'desk.not-spam', request.params.ticket, { held: done.result.held, allowed: done.result.allowed });
        return { data: await finish(request, done) };
      },
    );

    app.get(
      '/desk/:connectionId/:table/allowed',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt("reading a desk's always-allowed senders: nothing changes") },
        schema: { params: deskParams, querystring: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }), response: { 200: z.object({ data: z.object({ lines: z.array(allowedLine), count: z.number() }) }) } },
      },
      async (request) => {
        const { target, reads } = await releaser(request, request.params);
        return { data: await deps.spam.allowed(target, reads, request.query.limit) };
      },
    );

    app.delete('/desk/:connectionId/:table/allowed/:held', { ...verb, schema: { params: deskParams.extend({ held: key }), response: { 200: okReply } } }, async (request) => {
      const { target, actor, reaches } = await releaser(request, request.params);
      await deps.spam.disallow(target, actor, request.params.held, reaches, now());
      await auditVerb(request, target, 'desk.held.allow.remove', null, { held: request.params.held });
      return { data: { removed: true } };
    });
  };
}
