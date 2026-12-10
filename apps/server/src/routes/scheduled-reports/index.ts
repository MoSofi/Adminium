// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Scheduled-reports routes (M7 reports track), mounted under
 * `/api/v1`:
 *
 * - `GET    /scheduled-reports`     — own schedules; everyone's with
 *   {@link REPORTS_MANAGE_PERMISSION} (fail-closed until the key lands).
 * - `POST /scheduled-reports` — create; `next_run_at` from croner over the
 * schedule fields (schedule/next-run.ts).
 * - `PATCH  /scheduled-reports/:id` — update; schedule/enable changes
 *   recompute `next_run_at` (disable parks it at null).
 * - `DELETE /scheduled-reports/:id`
 *
 * All admin verbs require the manage grant. v1 runs deliver a CSV data
 * snapshot through the export pipeline (jobs/report-run.ts LOCKED SEMANTICS);
 * `format` stores the `pdf | png` intent and the SPA labels delivery "Data
 * snapshot (PDF/PNG rendering arrives in a later release)".
 */
import { assertPagePartOn } from '../../rbac/app-parts.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import { assertNotPrivate } from '../../crud/row-limit.js';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  BOARD_EMAIL_PERIOD_DEFAULT,
  pagesRepo,
  scheduledReportsRepo,
  usersRepo,
  type ReportBoardOptions,
  type MetaDb,
  type Page,
  type ScheduledReport,
} from '@adminium/meta';
import { z } from 'zod';

import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { ScheduleError, nextRunAtOf } from '../../schedule/next-run.js';
import {
  scheduledReportIdParams,
  scheduledReportsCreateBody,
  scheduledReportsDeleteReply,
  scheduledReportsItemReply,
  scheduledReportsListQuery,
  scheduledReportsListReply,
  scheduledReportsPatchBody,
  boardEmailPreviewBody,
  boardEmailPreviewReply,
  type ScheduledReportView,
} from './schema.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { assertBoardEmailSize, boardEmailFigures, boardForRecipient, defaultBoardSchedule, emailPeriodDays } from '../../jobs/board-email.js';
import { businessZone } from '../../notifications/notify.js';
import { tagRoutes } from '../../security/route-audience.js';

/**
 * `system:reports:manage` — the scheduled-reports admin grant. Declared in
 * this track's handoff for meta's SYSTEM_ACTION_KEYS (`reports.manage`);
 * until assembly lands the key the check denies for everyone except
 * super-admin (whose permission set short-circuits to allow-all).
 */
export const REPORTS_MANAGE_PERMISSION = 'system:reports:manage';

export interface ScheduledReportsRoutesDeps {
  meta: MetaDb;
  now?: (() => number) | undefined;
  /** For a board email's preview: reads each recipient's figures. Absent, the preview route answers 503. */
  manager?: ConnectionManager | undefined;
}

/** The page-envelope slice a report snapshots (mirrors jobs/report-run.ts). */
const envelopeSourceSchema = z.object({
  source: z.object({ connectionId: z.string().nullable(), table: z.string().nullable() }),
});

function requireUserId(request: FastifyRequest): string {
  const user = (request as unknown as { user?: { id?: string } }).user;
  const id = user?.id ?? request.apiKeyPrincipal?.id ?? null;
  if (id === null) throw new UnauthorizedError();
  return id;
}

export function scheduledReportsRoutes(deps: ScheduledReportsRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const reports = scheduledReportsRepo(meta);
  const pages = pagesRepo(meta);

  async function requireManage(request: FastifyRequest): Promise<void> {
    requireUserId(request);
    if (await request.can(REPORTS_MANAGE_PERMISSION)) return;
    throw new ForbiddenError('You do not have permission to manage scheduled reports.', 'FORBIDDEN', {
      permission: REPORTS_MANAGE_PERMISSION,
    });
  }

  async function toView(row: ScheduledReport, page?: Page | null): Promise<ScheduledReportView> {
    const resolved = page === undefined ? await pages.findById(row.pageId) : page;
    return {
      id: row.id,
      pageId: row.pageId,
      pageTitle: resolved?.title ?? null,
      pageSlug: resolved?.slug ?? null,
      name: row.name,
      schedule: row.schedule,
      recipients: row.recipients,
      format: row.format,
      kind: row.kind,
      boardOptions: row.boardOptions,
      enabled: row.enabled,
      lastRunAt: row.lastRunAt,
      nextRunAt: row.nextRunAt,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * Fail-fast UX guard (wave-2 audit): when the page's table source resolves,
   * the CALLER must hold its `table:<conn>:<table>:export` grant — otherwise
   * `system:reports:manage` alone would let them schedule recurring snapshots
   * of tables they cannot read. The authoritative re-check runs at run time
   * in jobs/report-run.ts (revocation must also stop EXISTING schedules);
   * unresolvable sources are left to that check rather than 500ing here.
   */
  async function requireExportGrantForPage(request: FastifyRequest, page: Page): Promise<void> {
    const parsed = envelopeSourceSchema.safeParse(page.config);
    const source = parsed.success ? parsed.data.source : null;
    if (source === null || source.connectionId === null || source.table === null) return;
    let permission: string | null = null;
    let table: ResolvedTable;
    try {
      const view = await loadSnapshotView(meta, source.connectionId);
      table = view.table(source.table);
      permission = `table:${source.connectionId}:${table.id}:export`;
    } catch {
      return; // no snapshot / table gone — the run-time check owns this case
    }
    // A report is a file of its table sent on a schedule: of a private table, never.
    assertNotPrivate(table, 'no report of it is scheduled');
    if (!(await request.can(permission))) {
      throw new ForbiddenError(
        'You do not have export access to this report’s table.',
        'TABLE_FORBIDDEN',
        { permission },
      );
    }
  }

  /**
   * A board email: the caller may open the board, it has number cards (the
   * ones `boardOptions` names exist), the recipients are people of this
   * server, and a run stays under its reads. Returns the cards.
   */
  async function assertBoardEmail(request: FastifyRequest, page: Page, recipients: readonly string[], options: ReportBoardOptions | null): Promise<ReturnType<typeof boardEmailFigures>> {
    const envelope = page.config as { kind?: unknown } | null;
    if (envelope === null || typeof envelope !== 'object' || envelope.kind !== 'dashboard') {
      throw new ValidationFailedError('A board email is of a board: this page is not one.', { pageId: page.id });
    }
    if (!(await request.can(`page:${page.id}:view`)) && !(await request.can('system:pages:manage'))) {
      throw new ForbiddenError('You do not have access to this page.', 'PAGE_FORBIDDEN');
    }
    const figures = boardEmailFigures(page.config, options);
    const unknown = (options?.figures ?? []).filter((id) => !figures.some((figure) => figure.id === id));
    if (unknown.length > 0) throw new ValidationFailedError('These are not number cards of the board.', { figures: unknown });
    if (figures.length === 0) throw new ValidationFailedError('This board has no number cards to email.', { pageId: page.id });
    const people = [...new Set(recipients)];
    if (people.length === 0) throw new ValidationFailedError('A board email goes to at least one person.', { recipients });
    const missing: string[] = [];
    for (const id of people) {
      const user = await usersRepo(meta).findById(id);
      if (user === null || user.status === 'sample') missing.push(id);
    }
    if (missing.length > 0) throw new ValidationFailedError('A board email goes to people of this server: these are not.', { recipients: missing });
    assertBoardEmailSize(people.length, figures.length);
    return figures;
  }

  /** croner evaluation with the 422 on unusable time/timezone fields. */
  function nextRunOrThrow(schedule: ScheduledReport['schedule'], from: number): number | null {
    try {
      return nextRunAtOf(schedule, from);
    } catch (error) {
      if (error instanceof ScheduleError) {
        throw new ValidationFailedError(error.message, { schedule });
      }
      throw error;
    }
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    app.get(
      '/scheduled-reports',
      { schema: { querystring: scheduledReportsListQuery, response: { 200: scheduledReportsListReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const manage = await request.can(REPORTS_MANAGE_PERMISSION);
        const rows = await reports.list({
          ...(manage ? {} : { createdBy: userId }),
          limit: request.query.limit,
        });
        const views: ScheduledReportView[] = [];
        for (const row of rows) views.push(await toView(row));
        return { data: views };
      },
    );

    app.post(
      '/scheduled-reports',
      { schema: { body: scheduledReportsCreateBody, response: { 201: scheduledReportsItemReply } } },
      async (request, reply) => {
        await requireManage(request);
        const userId = requireUserId(request);
        const { pageId, name, recipients, format, enabled, kind } = request.body;
        const boardOptions = request.body.boardOptions ?? null;
        const page = await pages.findById(pageId);
        if (page === null) {
          throw new ValidationFailedError(`Page ${pageId} does not exist.`, { pageId });
        }
        // A report over a page of a part of its app that is switched off would never be sent: refused, as the page is.
        await assertPagePartOn(meta, page);
        if (kind === 'table' && request.body.schedule === undefined) throw new ValidationFailedError('A report needs a schedule.', { schedule: null });
        if (kind === 'board') await assertBoardEmail(request, page, recipients, boardOptions);
        else await requireExportGrantForPage(request, page);
        // A board email goes out in the business's zone: a day and time picked without one take it.
        const schedule =
          request.body.schedule === undefined
            ? await defaultBoardSchedule(meta)
            : kind === 'board' && request.body.schedule.timezone === ''
              ? { ...request.body.schedule, timezone: (await defaultBoardSchedule(meta)).timezone }
              : request.body.schedule;
        const at = now();
        const row = await reports.create(
          {
            pageId,
            name,
            schedule,
            recipients: kind === 'board' ? [...new Set(recipients)] : recipients,
            format,
            kind,
            boardOptions: kind === 'board' ? boardOptions : null,
            enabled,
            nextRunAt: enabled ? nextRunOrThrow(schedule, at) : null,
            createdBy: userId,
          },
          at,
        );
        await app.rbac.audit(request, {
          category: 'export',
          action: 'report.schedule',
          changes: { after: { reportId: row.id, pageId, name, enabled, kind } },
        });
        return reply.status(201).send({ data: await toView(row, page) });
      },
    );

    app.patch(
      '/scheduled-reports/:id',
      {
        schema: {
          params: scheduledReportIdParams,
          body: scheduledReportsPatchBody,
          response: { 200: scheduledReportsItemReply },
        },
      },
      async (request) => {
        await requireManage(request);
        const existing = await reports.findById(request.params.id);
        if (existing === null) {
          throw new NotFoundError(`Scheduled report ${request.params.id} not found.`);
        }
        const patch = request.body;
        if (patch.pageId !== undefined && existing.kind === 'table') {
          const nextPage = await pages.findById(patch.pageId);
          if (nextPage === null) {
            throw new ValidationFailedError(`Page ${patch.pageId} does not exist.`, {
              pageId: patch.pageId,
            });
          }
          await assertPagePartOn(meta, nextPage);
          // Retargeting a schedule is scheduling: same export-grant guard.
          await requireExportGrantForPage(request, nextPage);
        }
        if (existing.kind === 'board' && (patch.pageId !== undefined || patch.recipients !== undefined || patch.boardOptions !== undefined)) {
          const boardPage = await pages.findById(patch.pageId ?? existing.pageId);
          if (boardPage === null) throw new ValidationFailedError(`Page ${patch.pageId ?? existing.pageId} does not exist.`, { pageId: patch.pageId ?? existing.pageId });
          await assertBoardEmail(request, boardPage, patch.recipients ?? existing.recipients, patch.boardOptions === undefined ? existing.boardOptions : patch.boardOptions);
        }
        if (existing.kind !== 'board' && patch.boardOptions !== undefined && patch.boardOptions !== null) {
          throw new ValidationFailedError('Only a board email has board options.', { kind: existing.kind });
        }
        const at = now();
        // Schedule/enable changes recompute next_run_at; disable parks it.
        const enabled = patch.enabled ?? existing.enabled;
        const schedule = patch.schedule ?? existing.schedule;
        const nextRunAt = !enabled
          ? null
          : patch.schedule !== undefined || patch.enabled === true
            ? nextRunOrThrow(schedule, at)
            : existing.nextRunAt;
        const row = await reports.update(existing.id, { ...patch, ...(patch.recipients !== undefined && existing.kind === 'board' ? { recipients: [...new Set(patch.recipients)] } : {}), nextRunAt }, at);
        if (row === null) throw new NotFoundError(`Scheduled report ${existing.id} not found.`);
        await app.rbac.audit(request, {
          category: 'export',
          action: 'report.schedule.update',
          changes: {
            before: { enabled: existing.enabled, nextRunAt: existing.nextRunAt },
            after: { reportId: row.id, enabled: row.enabled, nextRunAt: row.nextRunAt },
          },
        });
        return { data: await toView(row) };
      },
    );

    /*
     * What a board email would carry to each person: which cards
     * each will see and which are left out, read under THEIR grants, before
     * anything is saved. The figures themselves only in the asker's own row:
     * another person's figures are theirs to read, not the asker's.
     */
    app.post(
      '/scheduled-reports/board-preview',
      { schema: { body: boardEmailPreviewBody, response: { 200: boardEmailPreviewReply } } },
      async (request) => {
        await requireManage(request);
        const asker = requireUserId(request);
        if (deps.manager === undefined) throw new AppError(503, 'PREVIEW_UNAVAILABLE', 'The board email preview is not available on this server.');
        const page = await pages.findById(request.body.pageId);
        if (page === null) throw new ValidationFailedError(`Page ${request.body.pageId} does not exist.`, { pageId: request.body.pageId });
        await assertPagePartOn(meta, page);
        const figures = await assertBoardEmail(request, page, request.body.recipients, request.body.boardOptions ?? null);
        const at = new Date(now());
        const recipients = [];
        for (const userId of [...new Set(request.body.recipients)]) {
          const board = await boardForRecipient(meta, deps.manager, page, figures, userId, at, request.body.boardOptions?.period ?? undefined);
          const state = board.skipped === 'gone' ? 'gone' : board.skipped === 'board' ? 'no-board' : board.leftOut.length === 0 ? 'all' : board.figures.length === 0 ? 'none' : 'some';
          recipients.push({
            userId,
            name: board.name,
            state: state as 'all' | 'some' | 'none' | 'no-board' | 'gone',
            shown: board.figures.map((figure) => figure.id),
            leftOut: board.leftOut.map((figure) => figure.id),
            ...(userId === asker ? { values: Object.fromEntries(board.figures.map((figure) => [figure.id, { value: figure.value, deltaPct: figure.deltaPct }])) } : {}),
          });
        }
        const days = emailPeriodDays(request.body.boardOptions?.period ?? BOARD_EMAIL_PERIOD_DEFAULT, at, await businessZone(meta));
        return { data: { pageId: page.id, figures: figures.map((figure) => ({ id: figure.id, title: figure.title })), days, recipients } };
      },
    );

    app.delete(
      '/scheduled-reports/:id',
      { schema: { params: scheduledReportIdParams, response: { 200: scheduledReportsDeleteReply } } },
      async (request) => {
        await requireManage(request);
        const existing = await reports.findById(request.params.id);
        if (existing === null) {
          throw new NotFoundError(`Scheduled report ${request.params.id} not found.`);
        }
        const deleted = await reports.remove(existing.id);
        await app.rbac.audit(request, {
          category: 'export',
          action: 'report.schedule.delete',
          changes: { before: { reportId: existing.id, name: existing.name } },
        });
        return { data: { deleted } };
      },
    );
  };
}
