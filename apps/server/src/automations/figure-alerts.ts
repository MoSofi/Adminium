// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A FIGURE CROSSES A LINE (plan 89 R1): a rule whose trigger is a card's
 * figure, read on a schedule, and run when it goes above (or below) a line.
 *
 * --- Its own scanner, its own jobs --------------------------------------------
 *
 * Not `scanDueSchedules`: that one runs every due rule in one loop, and two
 * hundred alerts "daily at 09:00" each spending up to the figure's time limit
 * would hold the record rules' ticks for half an hour (FP-8). Here a tick only
 * CLAIMS due checks — the rule's next check moved on with a compare-and-set
 * on the one seen due, so of several processes one wins — and each claimed
 * check is a job (`automation.figure-check`) on the ordinary worker. At most
 * {@link FIGURE_CHECKS_PER_SOURCE} checks of one database are under way at
 * once, and {@link FIGURE_CHECKS_AT_ONCE} in all; a rule over the bound stays
 * due and is taken at a later tick. Each rule's checks are put off by a
 * jitter of its own (from its id, so not "on the hour" with every other), and
 * never come sooner than ten times the last check took.
 *
 * --- Once per crossing --------------------------------------------------------
 *
 * The rule keeps the side of its line the figure was last on (`figure_side`,
 * `''` before its first read). A check that finds it on the other side sets
 * the new side only if the old one is still there (compare-and-set): of two
 * checks that saw the same crossing, one runs the rule. The rule runs when
 * the figure comes onto the side it watches (`crosses`); its first read on
 * that side counts as coming onto it. It runs again only after the figure has
 * been back on the other side, and at most {@link FIGURE_RUNS_A_DAY} times a
 * venue day (CD112): a crossing past that moves the side and runs nothing.
 *
 * --- As the person who saved it -----------------------------------------------
 *
 * The figure is read under the live grants of the rule's saver, as
 * `report-run` resolves them: their read of the table (lost, the rule is
 * paused at once), their roles' column limits, the rows a role holds them to,
 * personal columns masked (a figure that sums one is refused, and pauses the
 * rule). Under the figure's time limit (D3); on SQLite a figure read by the
 * percentile scan is refused above 200,000 rows (N5). Three failed reads in a
 * row pause the rule; the saver is told, as a failed report tells its maker.
 * Only a `table-query` figure of one number (`single-metric`, or the number
 * of a `metric+delta`) is watched.
 */
import { createHash } from 'node:crypto';

import {
  automationRunsRepo,
  automationsRepo,
  connectionTenantConfig,
  jobsRepo,
  settingsRepo,
  usersRepo,
  type Automation,
  type AutomationFigureState,
  type AutomationFigureTrigger,
  type AutomationSchedule,
  type EnqueueJobInput,
  type Job,
  type MetaDb,
} from '@adminium/meta';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { readViewOf } from '../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../crud/row-limit-context.js';
import { venueClock } from '../crud/venue-time.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { AppError, ForbiddenError } from '../errors.js';
import type { JobHandlerContext, JobRegistry } from '../jobs/registry.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { compileWidgetQuery, resolveSource } from '../widget-data/compiler.js';
import { shapeRows } from '../widget-data/shapers.js';
import { capSqliteFigure, figureLimitOf, readFigure } from '../widget-data/time-limit.js';
import { scheduleOccurrenceKey } from './events.js';
import { AUTOMATION_RUN_KIND } from './kinds.js';
import { nextTickFor } from './schedule.js';
import { figureDescriptorOf } from './trigger-table.js';

/** The job one figure check is. INTERNAL: never enqueued by `POST /jobs`. */
export const FIGURE_CHECK_KIND = 'automation.figure-check';
/** The croner schedule that claims due checks (jobs plugin; every minute). */
export const FIGURE_SCAN_NAME = 'automation-figures';
export const FIGURE_SCAN_JITTER_MS = 15_000;

/** Checks of one database under way at once, and in all. */
export const FIGURE_CHECKS_PER_SOURCE = 2;
export const FIGURE_CHECKS_AT_ONCE = 4;
/** Runs a rule may start in one venue day (CD112). */
export const FIGURE_RUNS_A_DAY = 10;
/** Failed reads in a row that pause a rule. */
export const FIGURE_FAILURES_TO_PAUSE = 3;
/** The most a rule's checks are put off by its jitter. */
export const FIGURE_JITTER_MAX_MS = 10 * 60_000;

/** The notification a paused rule's saver is sent (a stable key, as `report.failed`). */
export const FIGURE_PAUSED_KIND = 'automation.paused';

export const figureCheckPayloadSchema = z.object({
  automationId: z.string().min(1),
  connectionId: z.string().min(1),
  /** The due check this job is for. */
  due: z.number().int(),
});
export type FigureCheckPayload = z.infer<typeof figureCheckPayloadSchema>;

/** The figure's read was refused under the saver's grants: the rule is paused at once. */
class LostReadError extends AppError {
  override readonly name = 'LostReadError';
  constructor(message: string) {
    super(403, 'FIGURE_READ_LOST', message);
  }
}

/** How far a rule's checks are put off: the same for a rule every time, a quarter of its interval at most. */
export function figureJitterMs(ruleId: string, schedule: AutomationSchedule): number {
  const span = schedule.kind === 'interval' ? Math.min(FIGURE_JITTER_MAX_MS, (Number(schedule.everyMinutes) * 60_000) / 4) : FIGURE_JITTER_MAX_MS;
  return createHash('sha256').update(ruleId).digest().readUInt32BE(0) % Math.max(1, Math.floor(span));
}

/** When a rule's figure is next checked: its schedule's next tick and its jitter, never sooner than ten times the last check took. */
export function nextFigureCheck(rule: Pick<Automation, 'id' | 'trigger' | 'figureState'>, from: number): number {
  if (rule.trigger.kind !== 'figure') throw new Error('nextFigureCheck: not a figure rule');
  const tick = nextTickFor(rule.trigger.schedule, from) ?? from + 24 * 3_600_000;
  return Math.max(tick + figureJitterMs(rule.id, rule.trigger.schedule), from + 10 * (rule.figureState?.durationMs ?? 0));
}

export interface FigureScanDeps {
  meta: MetaDb;
  enqueue(input: EnqueueJobInput): Promise<Job>;
  now?: (() => number) | undefined;
}

export interface FigureScanResult {
  due: number;
  started: number;
  /** Due, but their database (or the whole server) had as many checks under way as it may. */
  waiting: number;
}

/** One tick: claim the due checks the bounds allow, one job each. */
export async function scanDueFigures(deps: FigureScanDeps): Promise<FigureScanResult> {
  const now = (deps.now ?? Date.now)();
  const rules = automationsRepo(deps.meta);
  const due = await rules.listDueFigures(now);
  const result: FigureScanResult = { due: due.length, started: 0, waiting: 0 };
  if (due.length === 0) return result;
  const active = await jobsRepo(deps.meta).activeOfKind(FIGURE_CHECK_KIND);
  const perSource = new Map<string, number>();
  for (const job of active) {
    const connectionId = typeof job.payload['connectionId'] === 'string' ? job.payload['connectionId'] : '';
    perSource.set(connectionId, (perSource.get(connectionId) ?? 0) + 1);
  }
  let total = active.length;
  for (const rule of due) {
    if (rule.trigger.kind !== 'figure' || rule.nextRunAt === null) continue;
    const connectionId = rule.trigger.connectionId;
    if (total >= FIGURE_CHECKS_AT_ONCE || (perSource.get(connectionId) ?? 0) >= FIGURE_CHECKS_PER_SOURCE) {
      result.waiting += 1;
      continue;
    }
    if (!(await rules.claimFigureCheck(rule.id, rule.nextRunAt, nextFigureCheck(rule, now)))) continue;
    await deps.enqueue({
      kind: FIGURE_CHECK_KIND,
      payload: { automationId: rule.id, connectionId, due: rule.nextRunAt },
      dedupeKey: `figure-check:${rule.id}:${String(rule.nextRunAt)}`,
      maxAttempts: 1,
    });
    perSource.set(connectionId, (perSource.get(connectionId) ?? 0) + 1);
    total += 1;
    result.started += 1;
  }
  return result;
}

export interface FigureCheckDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  enqueue(input: EnqueueJobInput): Promise<Job>;
  hub?: NotificationPublisher | undefined;
  now?: (() => number) | undefined;
}

export function registerFigureCheckHandler(registry: JobRegistry, deps: FigureCheckDeps): void {
  registry.registerJobHandler(FIGURE_CHECK_KIND, figureCheckPayloadSchema, async (payload, ctx) => checkFigure(payload, ctx, deps), { internal: true });
}

/** The figure a rule watches, as its saver reads it now; null when it has none (the average of no rows). */
export async function readFigureAs(meta: MetaDb, manager: ConnectionManager, rule: Automation, at: Date): Promise<number | null> {
  if (rule.trigger.kind !== 'figure') throw new Error('readFigureAs: not a figure rule');
  const connectionId = rule.trigger.connectionId;
  const descriptor = figureDescriptorOf(rule.trigger);
  const userId = rule.createdBy as string;
  const set = await resolvePermissionSet(meta, { kind: 'user', id: userId, label: userId });
  const view = readViewOf(await loadSnapshotView(meta, connectionId), set);
  const table = resolveSource(view, descriptor);
  if (!permissionSetAllows(set, `table:${connectionId}:${table.id}:read`)) throw new LostReadError(`The person who saved this rule can no longer read ${table.id}.`);
  const reach = await rowLimitContextOf(meta, set, connectionId, view.model, at);
  const { db, dialect } = await manager.data(connectionId);
  const compiled = compileWidgetQuery({
    db,
    view,
    descriptor,
    ...(reach === null ? {} : { rowTestFor: (tableId: string) => rowTestOf(reach, tableId, 'read') }),
    // Masked, as every read no request asked for: a figure over a personal column is refused.
    canReadPii: false,
    dialect,
    timezone: (await connectionTenantConfig(meta, connectionId))?.timezone ?? undefined,
    now: () => at,
  });
  if (compiled.percentileScan !== null) await capSqliteFigure(db, [compiled.table.id]);
  const read = await readFigure(db, await figureLimitOf(settingsRepo(meta)), compiled);
  const shaped = shapeRows({ compiled, rows: read.rows as Row[], priorRows: read.priorRows as Row[] | undefined, canReadPii: false, connectionId }) as { value?: unknown };
  return typeof shaped.value === 'number' && Number.isFinite(shaped.value) ? shaped.value : null;
}

/** Which side of its line a figure is on; on the line, or with no figure, it stays where it was (off the watched side at first). */
export function sideOf(value: number | null, line: number, crosses: 'above' | 'below', was: string): string {
  if (value !== null && value > line) return 'above';
  if (value !== null && value < line) return 'below';
  if (was !== '') return was;
  return crosses === 'above' ? 'below' : 'above';
}

async function checkFigure(payload: FigureCheckPayload, ctx: JobHandlerContext, deps: FigureCheckDeps): Promise<Record<string, unknown>> {
  const now = (deps.now ?? Date.now)();
  const rules = automationsRepo(deps.meta);
  const rule = await rules.findById(payload.automationId);
  if (rule === null || !rule.enabled || rule.trigger.kind !== 'figure') return { automationId: payload.automationId, checked: false };
  const trigger = rule.trigger;
  const before = rule.figureState;
  const zone = (await connectionTenantConfig(deps.meta, trigger.connectionId))?.timezone ?? 'UTC';
  const day = venueClock(new Date(now), zone).day;
  const firedToday = before?.day === day ? before.fired : 0;

  const pause = async (reason: NonNullable<AutomationFigureState['paused']>, error: string, failures: number): Promise<Record<string, unknown>> => {
    const state: AutomationFigureState = { value: before?.value ?? null, at: now, durationMs: before?.durationMs ?? 0, failures, error: error.slice(0, 500), day, fired: firedToday, paused: reason };
    await rules.recordFigure(rule.id, { state, lastRunAt: now, pause: true });
    ctx.log('figure-check: paused', { automationId: rule.id, reason, error });
    if (rule.createdBy !== null) {
      try {
        await notify(
          deps.meta,
          {
            userId: rule.createdBy,
            kind: FIGURE_PAUSED_KIND,
            title: `Rule paused: ${rule.name}`,
            body: error,
            entity: { automationId: rule.id, reason },
            actionUrl: '/automations',
          },
          { hub: deps.hub, at: now },
        );
      } catch (caught) {
        ctx.log('figure-check: paused-notification delivery failed', { automationId: rule.id, error: caught instanceof Error ? caught.message : String(caught) });
      }
    }
    return { automationId: rule.id, checked: false, paused: reason };
  };

  if (rule.createdBy === null || (await usersRepo(deps.meta).findById(rule.createdBy)) === null) {
    return pause('no-saver', 'Nobody saved this rule any more, so there is nobody to read its figure as.', before?.failures ?? 0);
  }

  const started = Date.now();
  let value: number | null;
  try {
    value = await readFigureAs(deps.meta, deps.manager, rule, new Date(now));
  } catch (error) {
    const message = error instanceof AppError ? error.message : 'The figure could not be read.';
    if (error instanceof LostReadError || error instanceof ForbiddenError) return pause('lost-read', message, (before?.failures ?? 0) + 1);
    const failures = (before?.failures ?? 0) + 1;
    if (failures >= FIGURE_FAILURES_TO_PAUSE) return pause('failures', message, failures);
    const state: AutomationFigureState = { value: before?.value ?? null, at: now, durationMs: Date.now() - started, failures, error: message.slice(0, 500), day, fired: firedToday, paused: null };
    await rules.recordFigure(rule.id, { state, lastRunAt: now });
    ctx.log('figure-check: read failed', { automationId: rule.id, failures, error: error instanceof Error ? error.message : String(error) });
    return { automationId: rule.id, checked: false, failures };
  }

  const durationMs = Date.now() - started;
  const side = sideOf(value, trigger.line, trigger.crosses, rule.figureSide);
  const crossed = side === trigger.crosses && rule.figureSide !== trigger.crosses;
  const runs = crossed && firedToday < FIGURE_RUNS_A_DAY;
  const state: AutomationFigureState = { value, at: now, durationMs, failures: 0, error: null, day, fired: firedToday + (runs ? 1 : 0), paused: null };
  if (side === rule.figureSide) {
    await rules.recordFigure(rule.id, { state, lastRunAt: now });
    return { automationId: rule.id, checked: true, value, side, ran: false };
  }
  // Another check that saw the same crossing got there first: it runs the rule, this one does not.
  if (!(await rules.recordFigure(rule.id, { state, side: { from: rule.figureSide, to: side }, lastRunAt: now }))) {
    return { automationId: rule.id, checked: true, value, side, ran: false, raced: true };
  }
  if (crossed && !runs) ctx.log('figure-check: crossed past the day’s runs', { automationId: rule.id, fired: firedToday });
  if (runs) await startRun(deps, rule, trigger, value, now);
  return { automationId: rule.id, checked: true, value, side, ran: runs };
}

/** One run of the rule's steps, for the crossing: no record, the figure in its trace. */
async function startRun(deps: FigureCheckDeps, rule: Automation, trigger: AutomationFigureTrigger, value: number | null, now: number): Promise<void> {
  const runs = automationRunsRepo(deps.meta);
  const run = await runs.begin(
    {
      automationId: rule.id,
      dedupeKey: scheduleOccurrenceKey({ ruleId: rule.id, table: null, pk: null, tick: now }),
      // A figure's check is a tick of its schedule: older builds and screens read every run's origin and event strictly.
      origin: 'schedule',
      triggerEvent: {
        event: 'schedule.tick',
        origin: 'schedule',
        ruleId: null,
        hops: 0,
        record: null,
        snapshot: { figure: value, line: trigger.line, crosses: trigger.crosses },
        occurredAt: now,
      },
      wakeAt: null,
    },
    now,
  );
  if (run === null) return;
  const job = await deps.enqueue({ kind: AUTOMATION_RUN_KIND, payload: { runId: run.id }, runAt: now, dedupeKey: `run:${run.id}`, maxAttempts: 1 });
  await runs.attachJob(run.id, job.id);
}
