// SPDX-License-Identifier: MIT
/**
 * A DESK'S READS: `/api/v1/desk/:connectionId/:table/…`, where `:table` is a
 * table carrying the desk word.
 *
 *   GET /queue    the open tickets this person reaches, banded and ordered
 *                 by the server's now, with each view's count; a page may
 *                 be narrowed by inbox, team, assignee, priority, topic,
 *                 product or tag
 *   GET /me       who this person is on the desk: their agent row, their
 *                 teams and the desk's rights they hold (and whether the
 *                 privacy action reaches its customers), so a screen leaves
 *                 out what the door would refuse
 *   GET /reports  the desk's figures over a period, for a holder of its
 *                 reports right, over the tickets they reach; with each
 *                 person's open tickets while the per-person switch is on
 *   GET /customers  a page of the people who wrote in, the most recent
 *                 real contact first, for whoever reads the customers
 *                 table; each with how many open tickets of theirs the
 *                 reader reaches
 *
 * A table that is not a desk, or one this person may not read, is not there.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { TableDeskRule } from '../../connections/effective-schema.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { canReadPii } from '../../crud/mask.js';
import { logOpens, openOfStoredRow, type LoggedOpen } from '../../crud/read-log-door.js';
import { readViewFor } from '../../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../../crud/row-limit-context.js';
import { deskCore } from '@adminium/manifest';

import { readCustomerPage } from '../../desk/customer-list.js';
import { deskFacts, deskTeams, deskTopicNames, openByPerson } from '../../desk/figures.js';
import { readDeskQueue } from '../../desk/queue.js';
import type { DeskRight } from '@adminium/manifest';
import { deskSwitchOn } from '../../desk/workload.js';
import type { DeskExport } from '../../desk/export.js';
import { holdsDeskPrivacy, holdsDeskRight } from '../../desk/rights.js';
import { privacyScopeOf, refuseStaffAddress } from '../../privacy/scope.js';
import { deskDoorRows } from '../../desk/door-rows.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { getPrincipal } from '../../rbac/principal.js';

export interface DeskRouteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** A person's support requests, for the export screen's notes to review and its counts (`desk/export.ts`). */
  deskExport?: Pick<DeskExport, 'finder' | 'notesOn' | 'factsOn'>;
  now?: () => number;
}

const deskParams = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });
const customerParams = deskParams.extend({ id: z.string().min(1).max(64) });
/** A read asked by POST, so no customer's key sits in a log line's query: nothing in the body. */
const emptyBody = z.object({}).strict().optional();
const exportNotesReply = z.object({
  data: z.array(z.object({ id: z.string(), code: z.string().nullable(), createdAt: z.string().nullable(), author: z.string().nullable(), text: z.string() })),
});
const exportFactsReply = z.object({
  data: z.object({
    addresses: z.number(),
    requests: z.number(),
    messages: z.number(),
    files: z.number(),
    ratings: z.number(),
    asked: z.object({ code: z.string().nullable(), receivedAt: z.string(), dueAt: z.string() }).nullable(),
  }),
});

const filterValue = z.string().min(1).max(64).optional();
const queueQuery = z.object({
  view: z.string().min(1).max(64).regex(/^[a-z][a-z0-9_]*$/).default('all'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(300).optional(),
  inbox: filterValue,
  team: filterValue,
  /** An agent, or `none` for the tickets nobody has. */
  assignee: filterValue,
  state: z.enum(['new', 'open', 'waiting', 'on_hold', 'solved', 'closed']).optional(),
  priority: z.enum(['urgent', 'high', 'normal', 'low']).optional(),
  topic: filterValue,
  product: filterValue,
  tag: filterValue,
});

const countsReply = z.object({ all: z.number(), mine: z.number(), unassigned: z.number(), at_risk: z.number(), missed: z.number(), unconfirmed: z.number() });
const queueReply = z.object({
  data: z.object({
    now: z.string(),
    view: z.string(),
    lines: z.array(
      z.object({
        band: z.enum(['missed', 'at_risk', 'ok', 'paused']),
        dueAt: z.string().nullable(),
        clock: z
          .object({
            name: z.enum(['first', 'next', 'resolution']),
            basis: z.enum(['business', 'calendar']),
            band: z.enum(['missed', 'at_risk', 'ok', 'paused']),
            target: z.number(),
            left: z.number(),
            dueAt: z.string().nullable(),
            noHours: z.boolean(),
          })
          .nullable(),
        row: z.record(z.string(), z.unknown()),
      }),
    ),
    next: z.string().nullable(),
    counts: countsReply,
  }),
});

/** The desk's rights a person works with: `intake` is a key's alone (the trusted door), and no screen asks for it. */
const PERSON_RIGHTS = ['assign', 'merge', 'release', 'macros', 'reports', 'settings'] as const satisfies readonly Exclude<DeskRight, 'intake'>[];
type PersonRight = (typeof PERSON_RIGHTS)[number];

const meReply = z.object({
  data: z.object({
    /** This person's agent row on the desk; null for somebody who reads it without working it. */
    agent: z.object({ id: z.string(), name: z.string().nullable(), active: z.boolean() }).nullable(),
    teams: z.array(z.string()),
    /** The desk's rights, and `privacy`: whether the privacy action reaches this desk's customers. */
    rights: z.record(z.enum([...PERSON_RIGHTS, 'privacy']), z.boolean()),
  }),
});

const DAY = 86_400_000;
/** The longest period one report covers: a year, a leap day included. */
const MAX_DAYS = 366;

const reportQuery = z.object({ from: z.string().datetime({ offset: true }).optional(), to: z.string().datetime({ offset: true }).optional() });

const stat = z.object({ count: z.number(), met: z.number(), metPct: z.number().nullable(), medianMinutes: z.number().nullable() });
const part = z.object({
  created: z.number(),
  solved: z.number(),
  firstReply: stat,
  nextReply: stat,
  resolution: stat,
  dataProtection: z.object({ answered: z.number(), met: z.number() }),
  targetsMet: z.object({ met: z.number(), of: z.number(), pct: z.number().nullable() }),
  rating: z.object({ answers: z.number(), shown: z.boolean(), pct: z.number().nullable() }),
});
const reportReply = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    figures: part,
    weeks: z.array(z.object({ from: z.string(), to: z.string(), created: z.number(), solved: z.number() })),
    byTopic: z.array(z.object({ topic: z.string(), name: z.string(), count: z.number() })),
    byTeam: z.array(part.extend({ team: z.string(), name: z.string() })),
    /** Teams with too few active people to have their own figures: how many, never which. */
    teamsWithheld: z.number(),
    describesIndividuals: z.boolean(),
    workload: z.array(z.object({ agent: z.string(), name: z.string(), open: z.number() })).nullable(),
  }),
});

const customersQuery = z.object({
  q: z.string().max(200).optional(),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(50),
});
const customersReply = z.object({
  data: z.object({
    total: z.number(),
    lines: z.array(z.object({ id: z.string(), name: z.string().nullable(), address: z.string().nullable(), lastContactAt: z.string().nullable(), open: z.number() })),
  }),
});

/** The desk a route names, for somebody signed in who may read its tickets. Anything else is not there. */
export async function deskOf(
  deps: DeskRouteDeps,
  request: FastifyRequest,
  params: z.infer<typeof deskParams>,
): Promise<{ view: SnapshotView; table: ResolvedTable; rule: TableDeskRule; userId: string }> {
  const missing = () => new NotFoundError('There is no desk here.');
  const principal = getPrincipal(request);
  if (principal?.kind !== 'user') throw new ForbiddenError('A desk is read by a signed-in person.');
  const view = await deps.viewFor(params.connectionId);
  if (view === null) throw missing();
  let table: ResolvedTable;
  try {
    table = view.table(params.table);
  } catch {
    throw missing();
  }
  const rule = table.table?.desk;
  if (rule === undefined) throw missing();
  if (!(await request.can(`table:${params.connectionId}:${table.id}:read`))) throw missing();
  return { view, table, rule, userId: principal.id };
}

export function deskRoutes(deps: DeskRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/desk/:connectionId/:table/queue',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading a desk\'s queue: nothing changes') },
        schema: { params: deskParams, querystring: queueQuery, response: { 200: queueReply } },
      },
      async (request) => {
        const { connectionId } = request.params;
        const { view, table, rule, userId } = await deskOf(deps, request, request.params);
        // As this person reads it: a column their role does not show is not on a line.
        const shown = (await readViewFor(request, view)).table(table.id);
        const resolution = await app.rbac.resolve(request);
        const rows = await rowLimitContextOf(deps.meta, resolution, connectionId, view.model);
        const { db, dialect } = await deps.manager.data(connectionId);
        const queue = await readDeskQueue({
          db,
          dialect,
          table: shown,
          rule,
          rowTest: rowTestOf(rows, table.id, 'read'),
          unmasked: await canReadPii(request, connectionId, table.id),
          userId,
          view: request.query.view,
          limit: request.query.limit,
          cursor: request.query.cursor,
          now: deps.now?.() ?? Date.now(),
          filters: {
            inbox: request.query.inbox,
            team: request.query.team,
            assignee: request.query.assignee,
            state: request.query.state,
            priority: request.query.priority,
            topic: request.query.topic,
            product: request.query.product,
            tag: request.query.tag,
          },
          clocks: { view, rule, db, dialect },
        });
        return { data: queue };
      },
    );

    app.get(
      '/desk/:connectionId/:table/me',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading who one is on a desk: nothing changes') },
        schema: { params: deskParams, response: { 200: meReply } },
      },
      async (request) => {
        const { connectionId } = request.params;
        const { view, table, rule, userId } = await deskOf(deps, request, request.params);
        const { db, dialect } = await deps.manager.data(connectionId);
        // Each table keys by its own type: a value is bound as its column takes it.
        const rows = deskDoorRows({ connectionId, view, tickets: table, rule, db, dialect });
        const [agentRow] = await rows.where('agents', { user_id: userId }, 1);
        const agent = agentRow === undefined ? null : { id: String(agentRow['id']), name: typeof agentRow['name'] === 'string' ? agentRow['name'] : null, active: agentRow['active'] === true || agentRow['active'] === 1 || agentRow['active'] === '1' };
        const teams =
          agent === null
            ? []
            : (await rows.where('teamMembers', { agent_id: String(agentRow!['id']) }, 500)).map((row) => String(row['team_id']));
        const rights = Object.fromEntries(await Promise.all(PERSON_RIGHTS.map(async (right) => [right, await holdsDeskRight(deps.meta, request, connectionId, table.id, right)] as const))) as Record<PersonRight | 'privacy', boolean>;
        rights.privacy = await holdsDeskPrivacy(deps.meta, userId, connectionId, table.id);
        return { data: { agent, teams, rights } };
      },
    );

    app.get(
      '/desk/:connectionId/:table/customers',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading a desk\'s customers: nothing changes') },
        schema: { params: deskParams, querystring: customersQuery, response: { 200: customersReply } },
      },
      async (request) => {
        const { connectionId } = request.params;
        const { view, table, rule } = await deskOf(deps, request, request.params);
        let customers: ResolvedTable;
        try {
          customers = view.table(rule.tables.customers);
        } catch {
          throw new NotFoundError('There is no desk here.');
        }
        if (!(await request.can(`table:${connectionId}:${customers.id}:read`))) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_TABLE_ACCESS' });
        const resolution = await app.rbac.resolve(request);
        const rows = await rowLimitContextOf(deps.meta, resolution, connectionId, view.model);
        const { db, dialect } = await deps.manager.data(connectionId);
        // Searched and shown as this person reads each table: a column their role hides, or one they see masked, finds nobody.
        const readable = await readViewFor(request, view);
        let emails: { shown: ResolvedTable; test: ReturnType<typeof rowTestOf>; unmasked: boolean } | null = null;
        try {
          const table = view.table(rule.tables.emails);
          if (await request.can(`table:${connectionId}:${table.id}:read`)) emails = { shown: readable.table(table.id), test: rowTestOf(rows, table.id, 'read'), unmasked: await canReadPii(request, connectionId, table.id) };
        } catch {
          emails = null;
        }
        const page = await readCustomerPage(
          {
            db,
            dialect,
            view,
            tickets: table,
            rule,
            ticketTest: rowTestOf(rows, table.id, 'read'),
            customerTest: rowTestOf(rows, customers.id, 'read'),
            unmasked: await canReadPii(request, connectionId, customers.id),
            shown: readable.table(customers.id),
            emails,
          },
          request.query,
        );
        return { data: page };
      },
    );

    /**
     * The customer as their download will hold them: found by their row and
     * their addresses, for one whom the privacy action reaches here, and never
     * a staff account's address for one who does not manage privacy for the
     * whole workspace.
     */
    async function exportPerson(request: FastifyRequest, params: { connectionId: string; table: string; id: string }) {
      const { connectionId } = params;
      const { view, table, rule, userId } = await deskOf(deps, request, params);
      if (deps.deskExport === undefined || !(await holdsDeskPrivacy(deps.meta, userId, connectionId, table.id))) {
        throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_DESK_PRIVACY' });
      }
      let customers: ResolvedTable;
      try {
        customers = view.table(rule.tables.customers);
      } catch {
        throw new NotFoundError('There is no desk here.');
      }
      const { db, dialect } = await deps.manager.data(connectionId);
      const place = deps.deskExport.finder.placeOf({ connectionId, view, tickets: table, rule, db, dialect });
      const customer = await place.rows.byId('customers', params.id);
      if (customer === null) throw new NotFoundError('There is no such customer.');
      const address = typeof customer['email'] === 'string' && customer['email'].includes('@') ? customer['email'].trim().toLowerCase() : '';
      const scope = await privacyScopeOf(deps.meta, userId);
      if (scope === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_DESK_PRIVACY' });
      if (address !== '') await refuseStaffAddress(deps.meta, scope, address);
      const person = await deps.deskExport.finder.findOn(place, { address, byAddress: address !== '', apps: null, rows: [{ connectionId, table: customers.id, key: params.id, before: customer }] });
      return { person, view, rule, connectionId, tickets: table };
    }

    /**
     * The notes a person is shown to review, written to the read log first
     * where the desk's notes or tickets table declares one: a row for each
     * note (and for the ticket it is on), as the person who asked. A log that
     * cannot be written answers 503, and no note is shown.
     */
    async function logNotes(request: FastifyRequest, found: Awaited<ReturnType<typeof exportPerson>>, notes: readonly { id: string }[]): Promise<void> {
      const { person, view, rule, connectionId, tickets } = found;
      const tableOf = (ref: string | undefined): ResolvedTable | null => {
        if (ref === undefined) return null;
        try {
          const table = view.table(ref);
          return table.table.readLog === undefined ? null : table;
        } catch {
          return null;
        }
      };
      const notesTable = tableOf(rule.tables.notes);
      const ticketsTable = tickets.table.readLog === undefined ? null : tickets;
      if (notes.length === 0 || (notesTable === null && ticketsTable === null)) return;
      const opens: LoggedOpen[] = [];
      const ticketsSeen = new Set<string>();
      for (const note of notes) {
        const row = await person.place.rows.byId('notes', note.id);
        if (row === null) continue;
        if (notesTable !== null) opens.push(openOfStoredRow(connectionId, notesTable, row, 'privacy'));
        const ticketId = row['ticket_id'] === null || row['ticket_id'] === undefined ? null : String(row['ticket_id']);
        if (ticketsTable === null || ticketId === null || ticketsSeen.has(ticketId)) continue;
        ticketsSeen.add(ticketId);
        const ticket = await person.place.rows.byId('tickets', ticketId);
        if (ticket !== null) opens.push(openOfStoredRow(connectionId, ticketsTable, ticket, 'privacy'));
      }
      await logOpens(deps.meta, request, opens);
    }

    app.post(
      '/desk/:connectionId/:table/customers/:id/export-notes',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt("reading the notes a customer's download may hold back: nothing changes") },
        schema: { params: customerParams, body: emptyBody, response: { 200: exportNotesReply } },
      },
      async (request) => {
        const found = await exportPerson(request, request.params);
        const notes = await deps.deskExport!.notesOn(found.person);
        await logNotes(request, found, notes);
        return { data: notes };
      },
    );

    app.post(
      '/desk/:connectionId/:table/customers/:id/export-facts',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt("counting what a customer's download will hold: nothing changes") },
        schema: { params: customerParams, body: emptyBody, response: { 200: exportFactsReply } },
      },
      async (request) => ({ data: await deps.deskExport!.factsOn((await exportPerson(request, request.params)).person) }),
    );

    app.get(
      '/desk/:connectionId/:table/reports',
      {
        preHandler: app.requireAuth,
        config: { audit: auditExempt('reading a desk\'s reports: nothing changes') },
        schema: { params: deskParams, querystring: reportQuery, response: { 200: reportReply } },
      },
      async (request) => {
        const { connectionId } = request.params;
        const { view, table, rule } = await deskOf(deps, request, request.params);
        if (!(await holdsDeskRight(deps.meta, request, connectionId, table.id, 'reports'))) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_DESK_REPORTS_ACCESS' });
        const now = deps.now?.() ?? Date.now();
        const to = request.query.to === undefined ? now : Date.parse(request.query.to);
        const from = request.query.from === undefined ? to - 30 * DAY : Date.parse(request.query.from);
        if (!(from < to) || to - from > MAX_DAYS * DAY) throw new ValidationFailedError(`A report covers up to ${String(MAX_DAYS)} days, from before to.`, { fields: { from: { code: 'invalid' } } });

        const resolution = await app.rbac.resolve(request);
        const rows = await rowLimitContextOf(deps.meta, resolution, connectionId, view.model);
        const { db, dialect } = await deps.manager.data(connectionId);
        const place = { db, dialect, table, rule, rowTest: rowTestOf(rows, table.id, 'read') };
        const window = { from, to };
        const weeks = deskCore.windowsBack(to, 8, 7);
        // One read for the period and the eight weeks before its end.
        const facts = await deskFacts(place, { from: Math.min(from, weeks[0]!.from), to });
        const teams = await deskTeams(place);
        const topics = await deskTopicNames(place);
        const iso = (at: number) => new Date(at).toISOString();
        const byTeam = deskCore.byTeam(facts, teams.teams, window);
        return {
          data: {
            from: iso(from),
            to: iso(to),
            figures: deskCore.reportPart(facts, window),
            weeks: deskCore.createdAndSolved(facts, weeks).map((week) => ({ ...week, from: iso(week.from), to: iso(week.to) })),
            byTopic: deskCore.byTopic(facts.tickets, window, (topic) => topics.get(topic) ?? topic).map((one) => ({ topic: one.topic, name: topics.get(one.topic) ?? one.topic, count: one.count })),
            byTeam,
            teamsWithheld: teams.teams.length - byTeam.length,
            describesIndividuals: deskCore.describesIndividuals(teams.activePeople),
            // Who works how many open tickets, in name order and never ranked: only while the desk's switch is on.
            workload: (await deskSwitchOn(db, rule)) ? await openByPerson(place, teams.agentNames) : null,
          },
        };
      },
    );
  };
}
