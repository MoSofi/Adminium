// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REVIEWS ADD-ON'S STAFF VERBS beyond its table (`/reviews/*`):
 *
 *   GET  /reviews/:connectionId/:table/holds?ids=…   why each review waits (codes only), for the Reviews screen
 *   POST /reviews/:connectionId/:table/:id/delete    a review deleted for good, with a reason
 *
 * `:table` is the add-on's reviews table, named as `/data` takes it: its
 * model id (`public.forms_reviews`), its real name qualified, or its bare real
 * name in the database's default schema (`forms_reviews`, what an app's page
 * config gives). Publishing, hiding and replying stay writes of that table
 * (`reviews/tables.ts`, `reviews/publish.ts`).
 *
 * The holds answer a review the reader reaches through the table's read and
 * its row limits; any other id answers nothing. Delete takes
 * `reviews.delete` (Super Admin and Admin, unless granted) and the review in
 * reach: in one transaction its row goes and its totals move, after Adminium
 * has kept a record of it so the reviewed row can never take another. There
 * is no undo. The audit log keeps who, when, the reason and the stars; the
 * older entries about the review lose its words and its name.
 */
import { REVIEW_HIDE_REASONS } from '@adminium/manifest';
import { reviewModerationRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { emitRecordEvent } from '../../crud/after-record-write.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { NotFoundError, ValidationFailedError } from '../../errors.js';
import { tableOfReal } from '../../installs/table-id.js';
import { scrubAuditImages } from '../../privacy/erase-meta.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { getPrincipal } from '../../rbac/principal.js';
import { applyTotals, reviewTableKind } from '../../reviews/tables.js';
import { factsViewFor } from '../pages/column-facts.js';

export interface ReviewRoutesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  installs: () => Promise<AddOnInstalls>;
}

/** The columns of a review that are its words or its person: never in the log once it is deleted. */
const WORDED = ['title', 'body', 'shown_name', 'reply', 'person_table', 'person_key', 'about_name', 'about_detail'] as const;
/** The most reviews one holds read asks about. */
const HOLDS_MAX = 100;

const params = z.object({ connectionId: z.string().min(1).max(200), table: z.string().min(1).max(200) });
const reviewParams = params.extend({ id: z.string().min(1).max(500) });
const holdsQuery = z.object({ ids: z.string().min(1).max(20_000) });
const holdReply = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      /** The filter's codes, in their order: abuse, web-address, phone, copied, shouting, name-abuse. */
      reasons: z.array(z.string()),
      /** Why it can never be published: taken while the site showed no reviews, or its person did not say it may be shown. */
      private: z.enum(['site-off', 'not-allowed']).nullable(),
      /** How reviews went out when it was taken. */
      mode: z.enum(['check', 'hold', 'open']),
      /** Kept waiting for its reasons (only in "publish at once, hold flagged ones"). */
      held: z.boolean(),
    }),
  ),
});
const deleteBody = z.object({ reason: z.enum(REVIEW_HIDE_REASONS) }).strict();
const deleteReply = z.object({ data: z.object({ deleted: z.literal(true) }) });

/**
 * The model id a route's `:table` means: the id itself, else the table a real
 * name means (bare, the default schema's; or qualified). Null when the model
 * has no such table.
 */
function modelIdOf(view: SnapshotView, table: string): string | null {
  if (view.model.tables.some((one) => one.id === table)) return table;
  return tableOfReal(view.model, table)?.id ?? null;
}

/** The add-on's reviews table the route names, or a 404. */
async function reviewsTableOf(deps: ReviewRoutesDeps, connectionId: string, table: string): Promise<{ view: SnapshotView; reviews: ResolvedTable; totals: ResolvedTable | null }> {
  const view = await factsViewFor(deps.meta, connectionId);
  if (view === null) throw new NotFoundError('No such table.', { connectionId });
  const tableId = modelIdOf(view, table);
  const kind = tableId === null ? null : reviewTableKind(await deps.installs(), connectionId, tableId);
  const reviews = kind?.kind === 'reviews' ? view.linkTable(kind.tables.reviews) : null;
  if (kind === null || reviews === null || reviews.primaryKey.length !== 1) throw new NotFoundError('No such table.', { connectionId, table });
  return { view, reviews, totals: view.linkTable(kind.tables.totals) };
}

/** A review the reader reaches for `action`, or undefined (answered as not there). */
async function reviewInReach(app: FastifyInstance, deps: ReviewRoutesDeps, request: FastifyRequest, view: SnapshotView, reviews: ResolvedTable, id: string, action: 'read' | 'update'): Promise<Row | undefined> {
  // A whole-number key the id is not (`nothing`) answers as not there, never as a failed read.
  const type = reviews.columns.get(reviews.primaryKey[0]!)?.logicalType;
  if ((type === 'integer' || type === 'bigint') && !/^-?\d{1,19}$/.test(id)) return undefined;
  let pk: Row;
  try {
    pk = parseRecordId(reviews, id);
  } catch {
    return undefined;
  }
  const { db } = await deps.manager.data(view.connectionId);
  const limits = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), view.connectionId, view.model);
  return limits === null ? await fetchByPk(db, reviews, pk) : await fetchVisible(limits, db, reviews, pk, action);
}

const nameOf = (connectionId: string, row: Row) => ({ connectionId, app: String(row['app'] ?? ''), subjectTable: String(row['subject_table'] ?? ''), subjectKey: String(row['subject_key'] ?? '') });

export function reviewRoutes(deps: ReviewRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/reviews/:connectionId/:table/holds',
      { preHandler: app.requireAuth, config: { audit: auditExempt('reads why reviews wait; changes nothing') }, schema: { params, querystring: holdsQuery, response: { 200: holdReply } } },
      async (request, reply) => {
        const { connectionId, table } = request.params;
        const { view, reviews } = await reviewsTableOf(deps, connectionId, table);
        if (!(await request.can(`table:${connectionId}:${reviews.id}:read`))) throw new NotFoundError('No such table.', { connectionId, table });
        const ids = [...new Set(request.query.ids.split(',').map((one) => one.trim()).filter((one) => one !== ''))];
        if (ids.length > HOLDS_MAX) throw new ValidationFailedError(`At most ${HOLDS_MAX} reviews at a time.`, { ids: ids.length });
        const moderation = reviewModerationRepo(deps.meta);
        const out: z.infer<typeof holdReply>['data'] = [];
        for (const id of ids) {
          const row = await reviewInReach(app, deps, request, view, reviews, id, 'read');
          if (row === undefined) continue;
          const hold = await moderation.holdOf(nameOf(connectionId, row));
          if (hold !== null) out.push({ id, reasons: hold.reasons, private: hold.private, mode: hold.mode, held: hold.held });
        }
        return reply.send({ data: out });
      },
    );

    const mayDelete = app.rbac.require(PERMISSIONS.reviewsDelete);
    app.post(
      '/reviews/:connectionId/:table/:id/delete',
      { preHandler: mayDelete, config: { audit: audited('rbac') }, schema: { params: reviewParams, body: deleteBody, response: { 200: deleteReply } } },
      async (request, reply) => {
        const { connectionId, table, id } = request.params;
        const { view, reviews, totals } = await reviewsTableOf(deps, connectionId, table);
        if (!(await request.can(`table:${connectionId}:${reviews.id}:read`))) throw new NotFoundError('No such review.', { connectionId, table });
        const found = await reviewInReach(app, deps, request, view, reviews, id, 'update');
        if (found === undefined) throw new NotFoundError('No such review.', { connectionId, table, id });
        const pk = parseRecordId(reviews, id);
        const stars = Number(found['stars']);
        const name = nameOf(connectionId, found);
        const moderation = reviewModerationRepo(deps.meta);
        // Kept first, so the reviewed row never takes another review, even if the delete below lands and this did not.
        await moderation.keepDeletion({ ...name, reason: request.body.reason, stars: Number.isInteger(stars) ? stars : 0, deletedBy: getPrincipal(request)?.kind === 'user' ? getPrincipal(request)!.id : null });
        const { db, dialect } = await deps.manager.data(connectionId);
        // The row and its totals, in one transaction, the review read and locked first.
        const before = await withNamedLocks({ db, dialect }, [], async (trx) => {
          let read = trx.selectFrom(reviews.id).selectAll();
          for (const [column, value] of Object.entries(pk)) read = read.where(trx.dynamic.ref(column), '=', value as never);
          const row = ((await (dialect === 'sqlite' ? read : read.forUpdate()).executeTakeFirst()) as Row | undefined) ?? null;
          if (row === null) return null;
          let gone = trx.deleteFrom(reviews.id);
          for (const [column, value] of Object.entries(pk)) gone = gone.where(trx.dynamic.ref(column), '=', value as never);
          await gone.execute();
          if (totals !== null) await applyTotals(trx, dialect, totals, row, null);
          return row;
        });
        if (before === null) throw new NotFoundError('No such review.', { connectionId, table, id });
        await moderation.dropHold(name);
        const key = String(found[reviews.primaryKey[0]!]);
        const entity = { connectionId, table: reviews.id, pk, label: key };
        // Who, when, the reason and the stars: never the words or the name.
        await app.rbac.audit(request, { category: 'data', action: 'review.deleted', connectionId, entity, changes: { before: { stars: before['stars'] ?? null }, after: { reason: request.body.reason } } });
        await scrubAuditImages(deps.meta, [{ connectionId, table: reviews.id, keys: [key], columns: new Map([[key, [...WORDED]]]), own: false }]);
        // Told as a removed row, by its key and stars alone.
        await emitRecordEvent(app, { connectionId, table: reviews, action: 'delete', entity, before: { ...pk, stars: before['stars'] ?? null }, after: null, origin: 'dashboard' });
        return reply.send({ data: { deleted: true as const } });
      },
    );
  };
}
