// SPDX-License-Identifier: MIT
/**
 * Workflow logs (`/api/v1/automation-runs`, 42-automations-and-workflow-
 * logs.md). Read-only, behind the same key the rules pages use — a
 * read-only `automations.read` is a residual.
 *
 * --- The window is seven days, and that is a decision ---------------------
 *
 * The comp draws no date picker and calls its list "today" (Workflow Logs
 * 142-153). Seven days is the smallest window that still answers "did it run
 * over the weekend?", it is what the three filter counts are computed over,
 * and it means the list query is always bounded — which is the property that
 * keeps this page fast on an instance with a busy rule. A date range is a
 * residual, not an omission.
 *
 * --- Three filters over seven statuses ------------------------------
 *
 * The comp knows success / failed / running. The product also has `pending`
 * (waiting out the undo window), `waiting` (suspended mid-flow), `skipped`
 * and `cancelled`. "Running" counts the first three of those as one, because
 * from an operator's point of view they are the same thing: work that has not
 * finished. `skipped` and `cancelled` appear under All with their own glyph.
 */

import { workspaceScope } from '../../workspaces/list-filter.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  automationRunsRepo,
  automationsRepo,
  type AutomationRun,
  type MetaDb,
} from '@adminium/meta';

import type { FastifyRequest } from 'fastify';

import { auditExempt } from '../../audit/coverage.js';
import { tablesReadBy } from '../../automations/validate.js';
import { requestReadsWhole } from '../../crud/row-reach-request.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { NotFoundError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { requestReadsHistory } from '../../rbac/row-history.js';
import {
  automationRunIdParams,
  automationRunReply,
  automationRunStatsReply,
  automationRunsListQuery,
  automationRunsListReply,
} from './schema.js';
import { dayBoundsFor, DAY_MS } from './time.js';

export interface AutomationRunsRoutesDeps {
  meta: MetaDb;
  now?: (() => number) | undefined;
}

/** The comp's list window. */
/** A step of a run as it is shown: without the row it made, which is kept for the steps after it and for nobody's eyes. */
function withoutMade<S extends { made?: unknown }>(step: S): Omit<S, 'made'> {
  const { made: _made, ...shown } = step;
  return shown;
}

export const RUNS_WINDOW_MS = 7 * DAY_MS;
export const RUNS_PAGE_SIZE = 50;

/** `record.created` → the one word the row's mono line shows. */
function triggerLabel(run: AutomationRun): string {
  const event = run.triggerEvent.event;
  if (event === 'schedule.tick') return 'schedule';
  if (event === 'test') return 'test';
  return event.replace('record.', 'record ');
}

export function automationRunsRoutes(deps: AutomationRunsRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const runs = automationRunsRepo(meta);
  const rules = automationsRepo(meta);

  async function names(): Promise<Map<string, string>> {
    return new Map((await rules.list()).map((rule) => [rule.id, rule.name]));
  }

  function row(run: AutomationRun, ruleNames: Map<string, string>) {
    return {
      id: run.id,
      automationId: run.automationId,
      ruleName: ruleNames.get(run.automationId) ?? 'Deleted rule',
      status: run.status,
      origin: run.origin,
      trigger: triggerLabel(run),
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      durationMs: run.durationMs,
      wakeAt: run.wakeAt,
    };
  }

  /**
   * Whether this caller reads every row of the tables a run read: the row
   * that set it off, and each table its rule reads beside it. A run's trace
   * and the row kept with it are those rows' values: somebody who may not
   * read one of the tables, or is held to some of its rows
   * (`crud/row-limit.ts`), is told that it ran and how it went, and no value.
   */
  async function readsWhole(request: FastifyRequest, run: AutomationRun): Promise<boolean> {
    const rule = await rules.findById(run.automationId);
    const connectionId = run.triggerEvent.record?.connectionId ?? rule?.connectionId ?? null;
    if (connectionId === null) return true;
    // Which row set it off, and when, is what happened to that row: told only to who reads the table's history.
    const record = run.triggerEvent.record;
    if (record !== null && !(await requestReadsHistory(meta, request, connectionId, record.table))) return false;
    // By what the run read, as it wrote it down: its rule may read something else by now. One from before that was kept, or not begun yet, by its rule.
    const tables = new Set(run.triggerEvent.reads ?? (rule === null ? [] : tablesReadBy(rule, connectionId, await loadSnapshotView(meta, connectionId).catch(() => null))));
    if (run.triggerEvent.record !== null) tables.add(run.triggerEvent.record.table);
    // The right to look after the rules is no right to read their tables.
    for (const table of tables) if (!(await request.can(`table:${connectionId}:${table}:read`)) || !(await requestReadsWhole(meta, request, connectionId, table))) return false;
    return true;
  }

  return async (app) => {
    const guard = app.rbac.require(PERMISSIONS.automationsManage);

    app.get(
      '/automation-runs/stats',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only KPI strip') },
        schema: { querystring: automationRunsListQuery, response: { 200: automationRunStatsReply } },
      },
      async (request) => {
        const at = now();
        const { todayStart } = dayBoundsFor(at, request.query.tz);
        const stats = await runs.stats(todayStart, at);
        const finished = stats.succeeded + stats.failed;
        return {
          runsToday: stats.runs,
          successRateToday: finished === 0 ? null : stats.succeeded / finished,
          failedToday: stats.failed,
          avgDurationMsToday: stats.avgDurationMs,
        };
      },
    );

    app.get(
      '/automation-runs',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only run list') },
        schema: { querystring: automationRunsListQuery, response: { 200: automationRunsListReply } },
      },
      async (request) => {
        const since = now() - RUNS_WINDOW_MS;
        const cursor = parseCursor(request.query.cursor);
        // A run's database is its rule's: a workspace's runs are narrowed in the query, before the page is cut.
        const scope = await workspaceScope(app.rbac.meta, request);
        const inScope = scope === undefined ? {} : { connectionIds: [...scope] };
        const rows = await runs.list({
          since,
          ...inScope,
          ...(request.query.status === undefined ? {} : { filter: request.query.status }),
          ...(request.query.automationId === undefined
            ? {}
            : { automationId: request.query.automationId }),
          ...(cursor === null ? {} : { before: cursor }),
          // One more than the page, so "is there another page" is a fact
          // rather than a guess (the feeds family's Load-older row).
          limit: RUNS_PAGE_SIZE + 1,
        });
        const page = rows.slice(0, RUNS_PAGE_SIZE);
        const last = page.at(-1);
        const ruleNames = await names();
        return {
          runs: page.map((run) => row(run, ruleNames)),
          cursor: {
            next:
              rows.length > RUNS_PAGE_SIZE && last !== undefined
                ? `${String(last.startedAt)}:${last.id}`
                : null,
          },
          counts: await runs.counts({
            since,
            ...inScope,
            ...(request.query.automationId === undefined
              ? {}
              : { automationId: request.query.automationId }),
          }),
        };
      },
    );

    app.get(
      '/automation-runs/:id',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only run detail') },
        schema: { params: automationRunIdParams, response: { 200: automationRunReply } },
      },
      async (request) => {
        const run = await runs.findById(request.params.id);
        if (run === null) throw new NotFoundError('No such run.', { id: request.params.id });
        const ruleNames = await names();
        // What the run read is told to somebody who reads every row of the tables it read; anybody else is told how it went and when.
        if (!(await readsWhole(request, run))) {
          return {
            run: {
              ...row(run, ruleNames),
              trace: run.trace === null ? null : { ...run.trace, steps: run.trace.steps.map((step) => ({ ...withoutMade(step), log: null })) },
              triggerEvent: { ...withoutValues(run.triggerEvent), record: null, snapshot: null },
              error: run.error === null ? null : 'This run failed. What it read is not shown: your role does not read all of its table.',
            },
          };
        }
        return {
          run: {
            ...row(run, ruleNames),
            // The rows its steps made are kept for the run's own later steps, and are nobody's to read here: a reader
            // of this run need not read the table a step wrote to, nor every column of it.
            trace: run.trace === null ? null : { ...run.trace, steps: run.trace.steps.map(withoutMade) },
            triggerEvent: withoutValues(run.triggerEvent),
            error: run.error,
          },
        };
      },
    );
  };
}

/** A run's trigger as Workflow Logs may read it: never a deleted row's values, nor a changed row as it was, nor the tables it read (`values`, `before`, `reads`). */
function withoutValues(event: AutomationRun['triggerEvent']): Omit<AutomationRun['triggerEvent'], 'values' | 'before' | 'reads'> {
  const { values: _values, before: _before, reads: _reads, ...served } = event;
  return served;
}

function parseCursor(raw: string | undefined): { startedAt: number; id: string } | null {
  if (raw === undefined || raw === '') return null;
  const split = raw.indexOf(':');
  if (split <= 0) return null;
  const startedAt = Number(raw.slice(0, split));
  const id = raw.slice(split + 1);
  if (!Number.isFinite(startedAt) || id === '') return null;
  return { startedAt, id };
}
