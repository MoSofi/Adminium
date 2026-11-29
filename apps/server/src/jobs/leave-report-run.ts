// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `leave-report-run`: writes the accountant's report for the person who asked,
 * while they still hold the grant. Whose records it holds goes in the read log
 * FIRST: a log that cannot be written leaves no file.
 *
 * The payload holds keys and days, never a name. A failure is stored as a fixed
 * sentence, because a database's own message can quote a value.
 *
 * Sample people are left out: the file ends with one line saying how
 * many of their lines it skipped, in the language of the person who asked,
 * the file's one reader. A file of sample people alone holds that line only.
 * The columns stay as they are, fixed.
 */
import { auditRepo, exportsRepo, filesRepo, newId, readLogRepo, READ_LOG_BATCH_MAX, usersRepo, type DataExport, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { formulaSafe, serializeCsvRow } from '../data-io/csv.js';
import { createRowWriter } from '../export/writer.js';
import type { FileStore } from '../files/store.js';
import { LEAVE_REPORT_COLUMNS, LEAVE_REPORT_MS, leaveReportRows } from '../leave/report.js';
import { appLeaveReportPermission } from '../rbac/permissions.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { JobCancelledError, type JobHandlerContext, type JobRegistry } from './registry.js';

export const LEAVE_REPORT_RUN_KIND = 'leave-report-run';

export const leaveReportRunPayloadSchema = z.object({
  exportId: z.string().min(1),
  userId: z.string().min(1),
  grantKey: z.string().min(1),
  table: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  locationIds: z.array(z.string()).optional(),
});
export type LeaveReportRunPayload = z.infer<typeof leaveReportRunPayloadSchema>;

export interface LeaveReportRunDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  storage: FileStore;
  writes: () => RecordWriteService | undefined;
  now?: () => number;
}

export function registerLeaveReportHandler(registry: JobRegistry, deps: LeaveReportRunDeps): void {
  const now = deps.now ?? Date.now;
  registry.registerJobHandler(
    LEAVE_REPORT_RUN_KIND,
    leaveReportRunPayloadSchema,
    async (payload, ctx) => {
      const exports = exportsRepo(deps.meta);
      const row = await exports.findById(payload.exportId);
      if (row === null) throw new Error(`leave-report-run: not found: ${payload.exportId}`);
      if (row.status !== 'processing') return { exportId: payload.exportId };
      try {
        await writeReport(row, payload, ctx, deps, now);
      } catch (error) {
        if (error instanceof JobCancelledError || ctx.signal.aborted) {
          await exports.markCancelled(row.id, now());
          return { exportId: payload.exportId };
        }
        await exports.markFailed(row.id, 'The report could not be made.', now());
        ctx.log('leave-report-run: failed', { exportId: row.id, error: error instanceof Error ? error.name : 'unknown' });
      }
      return { exportId: payload.exportId };
    },
    { internal: true },
  );
}

async function writeReport(row: DataExport, payload: LeaveReportRunPayload, ctx: JobHandlerContext, deps: LeaveReportRunDeps, now: () => number): Promise<void> {
  if (row.connectionId === null) throw new Error('no database');
  const connectionId = row.connectionId;
  // A grant taken away since they asked is not outlived by the queue.
  const held = await resolvePermissionSet(deps.meta, { kind: 'user', id: payload.userId, label: payload.userId });
  if (!permissionSetAllows(held, appLeaveReportPermission(payload.grantKey))) throw new Error('the grant is gone');
  const runtime = deps.writes()?.leave;
  if (runtime === undefined) throw new Error('no leave rules');
  const view = await loadSnapshotView(deps.meta, connectionId);
  const table = view.table(payload.table);
  const rule = table.table.leave;
  if (rule === undefined) throw new Error('not a leave table');
  const handle = await deps.manager.data(connectionId);
  const target = { connectionId, view, table, db: handle.db, dialect: handle.dialect } as unknown as WriteTarget;
  const { rows, sampleRowsSkipped } = await leaveReportRows(target, rule, { from: payload.from, to: payload.to, locationIds: payload.locationIds }, runtime, runtime.clock());
  if (ctx.signal.aborted) throw new JobCancelledError(ctx.jobId);

  // Whose records are in the file, before the file exists.
  const asker = await usersRepo(deps.meta).findById(payload.userId);
  const people = view.table(rule.tables.people);
  const opens = [...new Set(rows.map((one) => one.personId))].map((key) => ({
    actorId: payload.userId,
    actorLabel: asker?.email ?? payload.userId,
    connectionId,
    tableRef: people.id,
    rowKey: key,
    subjectKey: key,
    door: 'export' as const,
  }));
  const log = readLogRepo(deps.meta);
  for (let at = 0; at < opens.length; at += READ_LOG_BATCH_MAX) await log.record(opens.slice(at, at + READ_LOG_BATCH_MAX), now());

  const rowWriter = createRowWriter('csv', LEAVE_REPORT_COLUMNS, { legacy: false });
  const fileId = newId('file');
  const filename = `leave-report-${payload.from}-${payload.to}.${rowWriter.extension}`;
  const writer = await deps.storage.openWriter({ id: fileId, kind: 'export', filename, mime: rowWriter.mime });
  try {
    await writer.write(rowWriter.preamble());
    const header = rowWriter.headerLine();
    if (header !== null && (rows.length > 0 || sampleRowsSkipped === 0)) await writer.write(header);
    for (const line of rows) await writer.write(rowWriter.line({ ...line }));
    if (sampleRowsSkipped > 0) await writer.write(await skippedLine(deps.meta, payload.userId, sampleRowsSkipped));
  } catch (error) {
    await writer.abort();
    throw error;
  }
  const written = await writer.close();
  const at = now();
  await filesRepo(deps.meta).create(
    {
      id: fileId,
      filename,
      mime: rowWriter.mime,
      sizeBytes: written.sizeBytes,
      sha256: written.sha256,
      kind: 'export',
      uploadedBy: payload.userId,
      storageKey: written.storageKey,
      destinationId: written.destinationId,
      storage: written.storage,
    },
    at,
  );
  await exportsRepo(deps.meta).markReady(row.id, { fileId, rowCount: rows.length, expiresAt: at + LEAVE_REPORT_MS }, at);
  await auditRepo(deps.meta).append(
    {
      actorKind: 'user',
      actorId: payload.userId,
      actorLabel: asker?.email ?? payload.userId,
      category: 'export',
      action: 'leave.report.ready',
      connectionId,
      changes: { after: { exportId: row.id, from: payload.from, to: payload.to, rowCount: rows.length, sampleRowsSkipped } },
    },
    at,
  );
  ctx.progress(100, { step: 'done', message: `${String(rows.length)} rows` });
}

/** The one line that says how many lines of sample people were left out, as a single CSV cell. */
async function skippedLine(meta: MetaDb, userId: string, count: number): Promise<string> {
  const { t } = await translatorFor(meta, userId);
  const text = t('dataio:exports.leaveReport.sampleSkipped', { count, defaultValue: '{count} lines about sample people were left out. Only real staff are in this file.' });
  return serializeCsvRow([formulaSafe(text)]);
}
