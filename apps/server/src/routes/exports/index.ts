// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Data-exports routes, mounted under `/api/v1`:
 *
 * - `POST /exports` — request an export → 202 + `export-run` job. Guard:
 * per-table `table:<conn>:<table>:export` AFTER snapshot identifier
 * resolution. The caller's PII capability is captured here and rides the job
 * payload — the job never re-derives grants.
 * - `GET  /exports`              — own exports; everyone's with
 *   {@link EXPORTS_MANAGE_PERMISSION} (fail-closed until the key is granted).
 * - `GET  /exports/:id`          — status poll (owner or manage).
 * - `GET  /exports/:id/download` — authenticated artifact stream (owner or
 *   manage); 410 once expired, 409 while processing.
 *
 * `xlsx` is in the format vocabulary but NOT buildable without a new
 * dependency — it is rejected here with a clear 422 (documented
 * deviation).
 */
import { workspaceScope } from '../../workspaces/list-filter.js';
import { assertNotPrivate } from '../../crud/row-limit.js';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  exportsRepo,
  filesRepo,
  type DataExport,
  type EnqueueJobInput,
  type Job,
  type MetaDb,
  type StoredFile,
} from '@adminium/meta';

import type { ConnectionManager } from '../../connections/manager.js';
import { canReadPii, piiCheckFor, piiTablesOf, UNMASK_PERMISSION } from '../../crud/mask.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { readViewFor } from '../../crud/read-view.js';
import { requestReadsWhole } from '../../crud/row-reach-request.js';
import { resolveExportDefinition, sanitizeFileName } from '../../export/definition.js';
import { registerBuilderRoutes } from './builder.js';
import { requireUserId, resolveSource } from './source.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationFailedError,
} from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import { EXPORT_RUN_KIND } from '../../jobs/export-run.js';
import {
  exportIdParams,
  exportsCreateBody,
  exportsCreateReply,
  exportsGetReply,
  exportsListQuery,
  exportsListReply,
  type ExportView,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';

/**
 * `system:exports:manage` — see-everyone's-exports. Declared in the
 * handoff for meta's SYSTEM_ACTION_KEYS (`exports.manage`); until assembly
 * lands the key the check parses to "deny", so the list stays mine-only.
 */
export const EXPORTS_MANAGE_PERMISSION = 'system:exports:manage';

/** A grant segment no real database or table id takes, so only a `*` grant matches it. */
const NO_LONGER_NAMED = '(gone)';

export interface ExportsRoutesDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  storage: FileStore;
  /** `app.jobs.enqueue` in compose; a jobsRepo-backed stub in tests. */
  enqueue: (input: EnqueueJobInput) => Promise<Job>;
}


export function exportsRoutes(deps: ExportsRoutesDeps): FastifyPluginAsyncZod {
  const { meta, manager, storage } = deps;
  const exports = exportsRepo(meta);
  const files = filesRepo(meta);

  function toView(row: DataExport, file: StoredFile | null, jobId: string | null = null): ExportView {
    return {
      id: row.id,
      connectionId: row.connectionId,
      requestedBy: row.requestedBy,
      source: row.source,
      format: row.format,
      status: row.status,
      fileId: row.fileId,
      filename: file?.filename ?? null,
      sizeBytes: file?.sizeBytes ?? null,
      rowCount: row.rowCount,
      error: row.error,
      jobId,
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      expiresAt: row.expiresAt,
    };
  }

  async function fileFor(row: DataExport): Promise<StoredFile | null> {
    return row.fileId === null ? null : files.findById(row.fileId);
  }

  /**
   * Whether somebody who is NOT the one who asked for a file may open it: they
   * hold the manage grant, they may read the file's table, and nothing limits
   * which of its rows they read. A file of a table a person reads in part holds
   * rows that are not theirs, whoever wrote it; the manage grant is to look
   * after exports, not a way round a role.
   *
   * A file whose database or table is no longer named has no grant to ask
   * about, so {@link NO_LONGER_NAMED} stands in: only a grant on every database
   * or table covers it.
   */
  async function mayOpenAnothers(request: FastifyRequest, row: DataExport): Promise<boolean> {
    if (!(await request.can(EXPORTS_MANAGE_PERMISSION))) return false;
    const tableName = row.source.table;
    const readGrant = `table:${row.connectionId ?? NO_LONGER_NAMED}:${typeof tableName === 'string' ? tableName : NO_LONGER_NAMED}:read`;
    if (!(await request.can(readGrant))) return false;
    if (row.connectionId === null || typeof tableName !== 'string') return true;
    return requestReadsWhole(meta, request, row.connectionId, tableName);
  }

  /** Owner sees their own; anyone else needs the manage grant, and to read the file's table whole. */
  async function assertVisible(request: FastifyRequest, row: DataExport, userId: string): Promise<void> {
    // The accountant's report opens at its own door, which logs each download: not here, for anybody.
    if (row.source.kind === 'leave-report') throw new NotFoundError(`Export ${row.id} not found.`);
    if (row.requestedBy === userId) return;
    if (await mayOpenAnothers(request, row)) return;
    throw new NotFoundError(`Export ${row.id} not found.`);
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    // The builder's reads — sources, views and
    // the preview — live beside the resource they read, under one deps object.
    await registerBuilderRoutes(app, { meta, manager });

    app.post(
      '/exports',
      { schema: { body: exportsCreateBody, response: { 202: exportsCreateReply } } },
      async (request, reply) => {
        const userId = requireUserId(request);
        /*
         * An export is a person's: it is written later, as the person who asked
         * reads the tables then, and kept under their name. A key is no person
         * — told so, rather than failing on the store's own refusal.
         */
        if ((request as unknown as { user?: { id?: string } }).user?.id === undefined) {
          throw new ForbiddenError('An export is asked for by a signed-in person, not by a key.', 'FORBIDDEN', {});
        }
        const { connectionId, source, format } = request.body;

        if (format === 'xlsx') {
          throw new ValidationFailedError(
            'xlsx exports are not available in this build — use csv or json.',
            { format },
          );
        }
        const resolved = await resolveSource(meta, source, connectionId, userId);

        await manager.mustFind(connectionId);
        // As this person reads it: a column their role does not show is never exported.
        const view = await readViewFor(request, await loadSnapshotView(meta, connectionId));
        // Identifier resolution FIRST, then RBAC on the resolved name.
        const table = view.table(resolved.table);
        assertNotPrivate(table, 'it is not exported');
        const permission = `table:${connectionId}:${table.id}:export`;
        if (!(await request.can(permission))) {
          throw new ForbiddenError('You do not have export access to this table.', 'TABLE_FORBIDDEN', {
            permission,
          });
        }

        // The resolved table and the resolved query are what gets STORED, so
        // `export-run` reads one shape whatever kind was asked for and never
        // re-derives a binding the grant check was made against.
        const stored = {
          ...source,
          table: table.id,
          ...(resolved.filters === undefined ? {} : { filters: resolved.filters }),
        };
        // PII capability captured at request time, for the exported table (crud/mask.ts).
        const unmasked = await canReadPii(request, connectionId, table.id);
        // A builder DEFINITION is validated here, through the same resolver
        // the preview and the job use: an unknown
        // column, a bad hop, a colliding alias or a duplicate header is a 422
        // on the request, never a failed job discovered on the exports page.
        const definition = await resolveExportDefinition({
          view,
          table,
          source: stored,
          canReadPii: unmasked,
          canReadPiiOf: piiCheckFor(request, connectionId),
          canReadTable: (tableId) => request.can(`table:${connectionId}:${tableId}:read`),
        });
        if (
          source.options?.fileName !== undefined &&
          sanitizeFileName(source.options.fileName) === null
        ) {
          throw new ValidationFailedError('The file name has no usable characters.', {
            fileName: source.options.fileName,
          });
        }

        const row = await exports.create({
          connectionId,
          requestedBy: userId,
          source: stored,
          format,
        });
        const job = await deps.enqueue({
          kind: EXPORT_RUN_KIND,
          payload: {
            exportId: row.id,
            userId,
            unmasked,
            // The other tables a lookup or a measure may reach, for someone
            // who sees only some tables' personal columns. An admin sees
            // every table's, which `unmasked` alone already says.
            // …but not a named table's, which only its own grant shows: then each table is listed.
            ...((await request.can(UNMASK_PERMISSION)) && !view.model.tables.some((t) => t.access === 'named')
              ? {}
              : { piiTables: await piiTablesOf(request, connectionId, view.model.tables.map((t) => t.id)) }),
            // A definition carries its own derived block; threading the page's
            // as well would compute the same measures twice under two alias
            // sets. Only the pre-definition shape reads the page.
            ...(resolved.pageId === undefined || !definition.legacy ? {} : { pageId: resolved.pageId }),
          },
        });
        await app.rbac.audit(request, {
          category: 'export',
          action: 'export.request',
          connectionId,
          changes: { after: { exportId: row.id, table: table.id, format } },
        });
        return reply.status(202).send({ data: toView(row, null, job.id) });
      },
    );

    app.get(
      '/exports',
      { schema: { querystring: exportsListQuery, response: { 200: exportsListReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const manage = await request.can(EXPORTS_MANAGE_PERMISSION);
        // A workspace's databases, narrowed before the limit: the newest of their exports.
        const scope = await workspaceScope(app.rbac.meta, request);
        const rows = await exports.list({
          ...(manage ? {} : { requestedBy: userId }),
          ...(scope === undefined ? {} : { connectionIds: [...scope] }),
          limit: request.query.limit,
        });
        const views: ExportView[] = [];
        for (const row of rows) {
          if (row.source.kind === 'leave-report') continue;
          // Somebody else's file of a table this person reads in part is not listed for them either.
          if (row.requestedBy !== userId && !(await mayOpenAnothers(request, row))) continue;
          views.push(toView(row, await fileFor(row)));
        }
        return { data: views };
      },
    );

    app.get(
      '/exports/:id',
      { schema: { params: exportIdParams, response: { 200: exportsGetReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const row = await exports.findById(request.params.id);
        if (row === null) throw new NotFoundError(`Export ${request.params.id} not found.`);
        await assertVisible(request, row, userId);
        return { data: toView(row, await fileFor(row)) };
      },
    );

    app.get(
      '/exports/:id/download',
      { schema: { params: exportIdParams } },
      async (request, reply) => {
        const userId = requireUserId(request);
        const row = await exports.findById(request.params.id);
        if (row === null) throw new NotFoundError(`Export ${request.params.id} not found.`);
        await assertVisible(request, row, userId);
        if (row.status === 'expired' || (row.expiresAt !== null && row.expiresAt < Date.now())) {
          throw new AppError(410, 'EXPORT_EXPIRED', 'This export has expired — request a new one.');
        }
        if (row.status !== 'ready' || row.fileId === null) {
          throw new ConflictError(`Export is ${row.status}.`, 'CONFLICT', { status: row.status });
        }
        const file = await files.findById(row.fileId);
        if (file === null || file.deletedAt !== null) {
          throw new NotFoundError('The export artifact is no longer stored.');
        }
        const stream = await storage.read(file);
        const safeName = file.filename.replaceAll(/["\\\r\n]/g, '_');
        return reply
          .header('content-type', file.mime)
          .header('content-length', String(file.sizeBytes))
          .header('content-disposition', `attachment; filename="${safeName}"`)
          .send(stream);
      },
    );
  };
}
