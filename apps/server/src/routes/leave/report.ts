// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ACCOUNTANT'S REPORT: `/api/v1/leave/:connectionId/accountant-report`.
 *
 *   POST /accountant-report               { from, to, locationIds? }  202
 *   GET  /accountant-report/:id           its state
 *   GET  /accountant-report/:id/download  the file, logged first
 *
 * The only door to this file. It needs `leave:<install>:report`, opens to the
 * person who asked and nobody else, Super Admin included, lasts 24 hours, and
 * every download is written to the read log before a byte leaves. The generic
 * export routes neither list nor open it (`routes/exports`).
 */
import { leaveCore } from '@adminium/manifest';
import { exportsRepo, filesRepo, manifestsRepo, type CredentialCrypto, type DataExport, type EnqueueJobInput, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { appKeyOfTable } from '../../leave/runtime.js';
import { auditExempt, audited } from '../../audit/coverage.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { logOpens } from '../../crud/read-log-door.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import { grantKeyOf } from '../../installs/resolve.js';
import { LEAVE_REPORT_RUN_KIND } from '../../jobs/leave-report-run.js';
import { LEAVE_REPORT_REF } from '../../leave/report.js';
import { appLeaveReportPermission } from '../../rbac/permissions.js';
import { getPrincipal } from '../../rbac/principal.js';
import { tagRoutes } from '../../security/route-audience.js';

/** The longest period one report covers: a whole year, leap day included. */
const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

const dayText = z.string().refine(leaveCore.isCivilDay, 'a day, written YYYY-MM-DD');
const params = z.object({ connectionId: z.string().min(1).max(64) });
const idParams = params.extend({ id: z.string().min(1).max(64) });
const body = z
  .object({
    from: dayText,
    to: dayText,
    locationIds: z.array(z.string().min(1).max(64)).min(1).max(200).optional(),
    /** Only when this database holds two leave apps the person may report on. */
    table: z.string().min(1).max(200).optional(),
  })
  .strict();
const madeReply = z.object({ data: z.object({ id: z.string(), status: z.string() }) });
const stateReply = z.object({ data: z.object({ status: z.string(), rowCount: z.number().nullable(), expiresAt: z.number().nullable() }) });

export interface LeaveReportRouteDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  storage: FileStore;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  enqueue: (input: EnqueueJobInput) => Promise<{ id: string }>;
}

export function leaveReportRoutes(deps: LeaveReportRouteDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const exports = exportsRepo(meta);
  const files = filesRepo(meta);

  /** A signed-in person: a key is nobody who can be the file's one reader. */
  function userOf(request: FastifyRequest): string {
    const principal = getPrincipal(request);
    if (principal?.kind !== 'user') throw new ForbiddenError('The leave report is made by a signed-in person.', 'FORBIDDEN');
    return principal.id;
  }

  /** The leave tables on this database whose install this person holds the report grant for. Somebody with none learns nothing. */
  async function reachable(request: FastifyRequest, connectionId: string): Promise<{ table: string; grantKey: string }[]> {
    const view = await deps.viewFor(connectionId);
    if (view === null) return [];
    const installs = (await manifestsRepo(meta, deps.crypto).list('app')).filter((one) => one.row.connectionId === connectionId);
    const out: { table: string; grantKey: string }[] = [];
    for (const table of view.model.tables.filter((one) => one.leave !== undefined)) {
      const appKey = await appKeyOfTable(meta, connectionId, table.id);
      const install = installs.find((one) => one.row.manifestKey === appKey);
      if (install === undefined) continue;
      const grantKey = grantKeyOf(install.row);
      if (await request.can(appLeaveReportPermission(grantKey))) out.push({ table: table.id, grantKey });
    }
    return out;
  }

  const refused = () => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_LEAVE_REPORT_ACCESS' });

  /** This person's own report on this database, while they hold the grant it was made under. */
  async function ownReport(request: FastifyRequest, connectionId: string, id: string): Promise<DataExport> {
    const userId = userOf(request);
    const held = await reachable(request, connectionId);
    if (held.length === 0) throw refused();
    const row = await exports.findById(id);
    if (row === null || row.source.kind !== 'leave-report' || row.connectionId !== connectionId || row.requestedBy !== userId || !held.some((one) => one.table === row.source.table)) {
      throw new NotFoundError('No such report.');
    }
    return row;
  }

  return async (app) => {
    tagRoutes(app, 'staff');

    app.post(
      '/leave/:connectionId/accountant-report',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params, body, response: { 202: madeReply } } },
      async (request, reply) => {
        const userId = userOf(request);
        const { connectionId } = request.params;
        const held = await reachable(request, connectionId);
        if (held.length === 0) throw refused();
        const { from, to, locationIds, table } = request.body;
        if (from > to) throw new ValidationFailedError('The period ends before it starts.', { from, to });
        if ((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS >= MAX_DAYS) {
          throw new ValidationFailedError(`A report covers at most ${String(MAX_DAYS)} days.`, { from, to });
        }
        const chosen = table === undefined ? (held.length === 1 ? held[0] : undefined) : held.find((one) => one.table === table);
        if (chosen === undefined) {
          if (table !== undefined) throw refused();
          throw new ValidationFailedError('This database has more than one leave app: say which.', { table: 'required' });
        }
        const row = await exports.create({ connectionId, requestedBy: userId, source: { kind: 'leave-report', table: chosen.table }, format: 'csv' });
        await deps.enqueue({
          kind: LEAVE_REPORT_RUN_KIND,
          payload: { exportId: row.id, userId, grantKey: chosen.grantKey, table: chosen.table, from, to, ...(locationIds === undefined ? {} : { locationIds }) },
        });
        await app.rbac.audit(request, { category: 'export', action: 'leave.report.request', connectionId, changes: { after: { exportId: row.id, from, to } } });
        return reply.status(202).send({ data: { id: row.id, status: row.status } });
      },
    );

    app.get(
      '/leave/:connectionId/accountant-report/:id',
      { preHandler: app.requireAuth, config: { audit: auditExempt('the state of a person\'s own report: nothing changes and no row is read') }, schema: { params: idParams, response: { 200: stateReply } } },
      async (request) => {
        const row = await ownReport(request, request.params.connectionId, request.params.id);
        return { data: { status: row.status, rowCount: row.rowCount, expiresAt: row.expiresAt } };
      },
    );

    app.get(
      '/leave/:connectionId/accountant-report/:id/download',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params: idParams } },
      async (request, reply) => {
        const { connectionId, id } = request.params;
        const row = await ownReport(request, connectionId, id);
        const at = Date.now();
        if (row.status === 'expired' || (row.expiresAt !== null && row.expiresAt <= at)) throw new AppError(410, 'EXPORT_EXPIRED', 'This report has expired. Make a new one.');
        if (row.status !== 'ready' || row.fileId === null) throw new ConflictError(`The report is ${row.status}.`, 'CONFLICT', { status: row.status });
        const file = await files.findById(row.fileId);
        if (file === null || file.deletedAt !== null) throw new NotFoundError('The report is no longer stored.');
        // Each download its own line: the moment is in the key, so a repeat within the hour is not folded into the first.
        await logOpens(meta, request, [{ connectionId, tableRef: LEAVE_REPORT_REF, rowKey: `${row.id}:${String(at)}`, subjectKey: null, door: 'export' }]);
        await app.rbac.audit(request, { category: 'export', action: 'leave.report.download', connectionId, changes: { after: { exportId: row.id } } });
        const stream = await deps.storage.read(file);
        const safeName = file.filename.replaceAll(/["\\\r\n]/g, '_');
        return reply
          .header('cache-control', 'no-store')
          .header('content-type', file.mime)
          .header('content-length', String(file.sizeBytes))
          .header('content-disposition', `attachment; filename="${safeName}"`)
          .send(stream);
      },
    );
  };
}
