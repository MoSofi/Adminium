// SPDX-License-Identifier: MIT
/**
 * A STATUS PAGE'S LINK, FOR STAFF: which pages open a table's rows, and the
 * link of one row, to copy, to replace and to end.
 *
 *   GET  /api/v1/status-links/pages   the pages of a table this person may hand out
 *   POST /api/v1/status-links         the row's link, made when there is none
 *   POST /api/v1/status-links/renew   a new link: the old one stops now
 *   POST /api/v1/status-links/end     no link any more
 *   GET  /api/v1/status-links/copies  which staff were handed the row's live link, and when
 *   GET  /api/v1/status-links/copied-by/:user       how many live links one person was handed
 *   POST /api/v1/status-links/copied-by/:user/end   ends all of them: somebody left
 *
 * Whoever holds the link reads the page with no account, so handing it out is
 * giving away what it shows: only somebody signed in (never an API key, which
 * nobody could be named for) who may read all of that themselves may do it. They read the row under their own row limits, every
 * column the page shows, personal ones included, and every line under it.
 * Replacing and ending a link asks for the right to change the row.
 *
 * The link of a page that takes an answer (`statusPages[].answers`) is copied at
 * most twenty times a day by one person: whoever holds it can agree with it.
 *
 * Copying, replacing and ending are audit entries, and who was handed the live
 * link is kept beside it: a link staff hold can be told from one only a
 * message carried. When somebody leaves, whoever manages the accounts ends
 * every link they were handed; the next message or copy makes a new one.
 */
import { statusPageColumns } from '@adminium/manifest';
import { connectionTenantConfig, statusLinksRepo, usersRepo } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { canReadPii } from '../../crud/mask.js';
import { readViewFor } from '../../crud/read-view.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { fetchVisible, rowLimitFor, type RowLimitContext } from '../../crud/row-limit.js';
import { doorShutWhy, mailDoorReach, type MailDoorReachFacts } from '../../email/door-reach.js';
import { ConflictError, ForbiddenError, NotFoundError, RateLimitedError } from '../../errors.js';
import type { FormCaps } from '../../forms/caps.js';
import { labelEditsOfInstall, labelIn } from '../../i18n/label-for.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { rowKeyOf } from '../../payments/payables.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { giveStatusLink, statusLinkState, statusTokenHash, statusUrl } from '../../status/links.js';
import type { StatusReadDeps } from '../../status/live.js';
import { statusPagesOn, type LiveStatusPage } from '../../status/pages.js';

const tableQuery = z.object({ connection: z.string().min(1).max(64), table: z.string().min(1).max(200) }).strict();
export const statusRowBody = tableQuery
  .extend({
    row: z.string().min(1).max(200),
    /** Which page, for a table more than one opens: its id, and the app or add-on that declares it. */
    page: z.string().min(1).max(40).optional(),
    owner: z.string().min(1).max(80).optional(),
  })
  .strict();
const pagesReply = z.object({ data: z.array(z.object({ owner: z.string(), page: z.string(), title: z.string() })) });
const linkReply = z.object({ data: z.object({ link: z.string(), /** Null for somebody who may not read the column the page closes by. */ endsAt: z.string().nullable() }) });
const copiesReply = z.object({
  data: z.array(z.object({ user: z.string(), name: z.string().nullable(), at: z.string() })),
  /** The link handed out before stopped, since the row is somebody else's now; nobody has a new one yet. */
  moved: z.boolean(),
});
const countReply = z.object({ data: z.object({ links: z.number() }) });
const userParams = z.object({ user: z.string().min(1).max(64) });
const endedReply = z.object({ data: z.object({ ended: z.boolean() }) });

/** Links of pages that take an answer one person may copy a day. */
export const COPIES_PER_DAY = 20;

const missing = () => new NotFoundError('There is no status page here.');

/** What one of the staff may see and change of a page's rows, as themselves: shared with the answers noted at the desk. */
export function staffStatusRows(app: FastifyInstance, deps: StatusReadDeps) {
  /** Whether this person may read every column the page shows; where one is not theirs, they may not hand it out. */
  async function readsAll(request: FastifyRequest, live: LiveStatusPage): Promise<boolean> {
    const view = await readViewFor(request, live.view);
    const { answers } = live;
    for (const [ref, table] of [[live.page.table, live.table], [live.page.lines?.table, live.lines], [answers?.word.table, answers?.table], [answers?.word.lines.table, answers?.lines]] as const) {
      if (table === null || table === undefined || ref === undefined) continue;
      if (!(await request.can(`table:${live.connectionId}:${table.id}:read`))) return false;
      const read = view.table(table.id);
      const shown = statusPageColumns(live.page).filter((entry) => entry.table === ref).map((entry) => read.columns.get(entry.column));
      if (shown.some((column) => column?.unreadable === true)) return false;
      if (shown.some((column) => column?.masked === true) && !(await canReadPii(request, live.connectionId, table.id))) return false;
    }
    // What was answered before, and what is due, are on the page as well.
    for (const table of [live.pay, answers?.record, answers?.recordLines]) if (table != null && !(await request.can(`table:${live.connectionId}:${table.id}:read`))) return false;
    const before = answers?.word.before;
    if (before !== undefined && view.table((answers!.from === 'row' ? live.table : live.lines!).id).columns.get(before)?.unreadable === true) return false;
    return true;
  }

  /** Whether this person may read the moment the page closes by: the day a link ends tells it. */
  async function readsEnd(request: FastifyRequest, live: LiveStatusPage): Promise<boolean> {
    const column = (await readViewFor(request, live.view)).table(live.table.id).columns.get(live.page.until.after);
    if (column === undefined || column.unreadable === true) return false;
    return column.masked !== true || (await canReadPii(request, live.connectionId, live.table.id));
  }

  /** Whether every line under a row, and everything asked on it with its own lines, is one this person reads. */
  async function readsLines(db: Kysely<SourceDatabase>, rows: RowLimitContext, live: LiveStatusPage, row: Row): Promise<boolean> {
    const { ref } = db.dynamic;
    /** The rows of a table under the given ones, or null when one of them is not this person's. */
    const under = async (table: ResolvedTable, via: string, keys: readonly unknown[]): Promise<unknown[] | null> => {
      if (keys.length === 0) return [];
      const pk = table.primaryKey[0]!;
      const read = async (visible: boolean) => {
        const test = visible ? rowLimitFor(rows, table.id, 'read') : null;
        const query = db.selectFrom(table.id).select(ref(pk)).where(ref(via), 'in', keys as never);
        return ((await (test === null ? query : query.where(test(db as never, table.name))).execute()) as Row[]).map((one) => one[pk]);
      };
      const all = await read(false);
      return rowLimitFor(rows, table.id, 'read') === null || (await read(true)).length === all.length ? all : null;
    };
    const { lines, page, table, answers } = live;
    const own = [row[table.primaryKey[0]!]];
    const below = lines === null || page.lines === undefined ? [] : await under(lines, page.lines.via, own);
    if (below === null) return false;
    if (live.pay !== null && page.pay !== undefined && (await under(live.pay, page.pay.via, own)) === null) return false;
    if (answers === null) return true;
    const from = answers.from === 'row' ? own : below;
    const asked = await under(answers.table, answers.word.via, from);
    if (asked === null || (await under(answers.lines, answers.word.lines.via, asked)) === null) return false;
    const kept = await under(answers.record, answers.word.record.row, from);
    return kept !== null && (await under(answers.recordLines, answers.word.record.lines.via, kept)) !== null;
  }

  /** The page and the row, as this person may hand them out (`read`) or change them (`update`). */
  async function rowFor(request: FastifyRequest, body: z.infer<typeof statusRowBody>, action: 'read' | 'update'): Promise<{ live: LiveStatusPage; row: Row }> {
    const pages = (await statusPagesOn(deps, body.connection, body.table)).filter((live) => (body.page === undefined || live.page.id === body.page) && (body.owner === undefined || live.owner === body.owner));
    const live = pages[0];
    if (live === undefined) throw missing();
    if (pages.length > 1) throw new ConflictError('More than one status page opens these rows: name the page and its owner.');
    if (!(await request.can(`table:${live.connectionId}:${live.table.id}:${action}`))) throw new ForbiddenError(action === 'read' ? 'You may not read these rows.' : 'You may not change these rows.');
    let pk: Row;
    try {
      pk = parseRecordId(live.table, body.row);
    } catch {
      throw missing();
    }
    const { db } = await deps.data(live.connectionId);
    const rows = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), live.connectionId, live.view.model);
    const row = rows === null ? await fetchByPk(db, live.table, pk) : await fetchVisible(rows, db as never, live.table as ResolvedTable, pk, action);
    if (row === undefined) throw missing();
    if (action === 'update') return { live, row };
    if (!(await readsAll(request, live)) || (rows !== null && !(await readsLines(db, rows, live, row)))) {
      throw new ForbiddenError('The status page shows more than you may read, so you cannot hand out its link.');
    }
    return { live, row };
  }

  return { rowFor, readsAll, readsEnd };
}

export function statusLinkRoutes(deps: StatusReadDeps & { secret: string; reach: MailDoorReachFacts; caps: Pick<FormCaps, 'once'> }): FastifyPluginAsyncZod {
  return async (app) => {
    const nowOf = () => (deps.now ?? Date.now)();

    const { rowFor, readsAll, readsEnd } = staffStatusRows(app, deps);

    const userIdOf = (request: FastifyRequest): string | null => {
      const id = (request.user as { id?: unknown } | null)?.id;
      return typeof id === 'string' ? id : null;
    };

    async function give(request: FastifyRequest, body: z.infer<typeof statusRowBody>, renew: boolean) {
      if (renew) await rowFor(request, body, 'update');
      const { live, row } = await rowFor(request, body, 'read');
      if (live.answers !== null && ((await connectionTenantConfig(deps.meta, live.connectionId))?.currency ?? null) === null && !live.answers.table.columns.has('currency') && !live.answers.lines.columns.has('currency')) {
        throw new ConflictError('This business has no currency yet, so its prices could not be agreed to. Set it in Settings.');
      }
      const door = await mailDoorReach(deps.meta, deps.reach);
      const shut = doorShutWhy(door);
      if (shut !== null || door.origin === null) throw new ConflictError(`Nobody could open the link: ${shut ?? 'this server has no public address'}.`, undefined, { reason: door.state });
      const by = userIdOf(request);
      // Whoever holds the link can agree to pay with it, so it is not handed out by the hundred.
      if (live.answers !== null && by !== null && !(await deps.caps.once(`status-copy:${by}`, 'status-copy', COPIES_PER_DAY, 86_400_000, nowOf()))) throw new RateLimitedError(`You have copied ${String(COPIES_PER_DAY)} links of this kind today. The others can be sent from the row itself.`);
      const given = await giveStatusLink({ meta: deps.meta, secret: deps.secret, now: nowOf() }, live, row, { by, renew });
      if (given === null) throw new ConflictError('The status page of this row has closed.');
      if (by !== null) await statusLinksRepo(deps.meta).noteCopy(statusTokenHash(given.token), by, nowOf());
      // Never the link: whoever reads the log would hold it.
      await app.rbac.audit(request, { category: 'settings', action: renew ? 'status-link.renew' : 'status-link.copy', changes: { after: { page: live.page.id, table: live.table.id, row: rowKeyOf(live.table, row), made: given.made } } });
      return { data: { link: statusUrl(door.origin, given.token), endsAt: (await readsEnd(request, live)) ? new Date(given.endsAt).toISOString() : null } };
    }

    app.get('/status-links/pages', { preHandler: app.requireAuth, schema: { querystring: tableQuery, response: { 200: pagesReply } } }, async (request) => {
      const locale = await recipientLocale(deps.meta, userIdOf(request));
      const out: z.infer<typeof pagesReply>['data'] = [];
      for (const live of await statusPagesOn(deps, request.query.connection, request.query.table)) {
        if (await readsAll(request, live)) out.push({ owner: live.owner, page: live.page.id, title: labelIn(await labelEditsOfInstall(deps.meta, live.installId, locale), live.page.title, locale) ?? live.page.id });
      }
      return { data: out };
    });

    app.post('/status-links', { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { body: statusRowBody, response: { 200: linkReply } } }, async (request) => give(request, request.body, false));
    app.post('/status-links/renew', { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { body: statusRowBody, response: { 200: linkReply } } }, async (request) => give(request, request.body, true));

    app.post('/status-links/end', { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { body: statusRowBody, response: { 200: endedReply } } }, async (request) => {
      const { live, row } = await rowFor(request, request.body, 'update');
      const rowKey = rowKeyOf(live.table, row);
      const ended = await statusLinksRepo(deps.meta).end({ installId: live.installId, page: live.page.id, rowKey });
      await app.rbac.audit(request, { category: 'settings', action: 'status-link.end', changes: { after: { page: live.page.id, table: live.table.id, row: rowKey, ended } } });
      return { data: { ended } };
    });

    app.get('/status-links/copies', { preHandler: app.requireAuth, schema: { querystring: statusRowBody, response: { 200: copiesReply } } }, async (request) => {
      const { live, row } = await rowFor(request, request.query, 'read');
      const link = await statusLinksRepo(deps.meta).byRow({ installId: live.installId, page: live.page.id, rowKey: rowKeyOf(live.table, row) });
      const state = link === null ? null : statusLinkState(live, row, link, nowOf());
      const copies = link === null || state !== 'open' ? [] : await statusLinksRepo(deps.meta).copies(link.tokenHash);
      const users = usersRepo(deps.meta);
      return { data: await Promise.all(copies.map(async (copy) => ({ user: copy.userId, name: (await users.findById(copy.userId))?.name ?? null, at: new Date(copy.copiedAt).toISOString() }))), moved: state === 'moved' };
    });

    app.get('/status-links/copied-by/:user', { preHandler: app.rbac.require(PERMISSIONS.usersManage), schema: { params: userParams, response: { 200: countReply } } }, async (request) => ({ data: { links: await statusLinksRepo(deps.meta).copiedBy(request.params.user) } }));

    app.post(
      '/status-links/copied-by/:user/end',
      { preHandler: app.rbac.require(PERMISSIONS.usersManage), config: { audit: audited('rbac') }, schema: { params: userParams, response: { 200: countReply } } },
      async (request) => {
        const links = await statusLinksRepo(deps.meta).endCopiedBy(request.params.user);
        await app.rbac.audit(request, { category: 'settings', action: 'status-link.end-copied', changes: { after: { user: request.params.user, links } } });
        return { data: { links } };
      },
    );
  };
}
