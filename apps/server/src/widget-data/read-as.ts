// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One figure, read the way its card reads it, by a job no request carries:
 * as a person (their grants as a report run resolves them: the tables and
 * columns their roles show, the rows they reach), or as the instance itself
 * (`userId: null`: every table and row, a personal column still masked).
 *
 * Used by a figure alert (`automations/figure-alerts.ts`, as the person who
 * saved the rule), the nightly Insights job (`jobs/insights.ts`, as the
 * person who saved the board), the board email, and Milo's board tools (a
 * figure is read once as the person asking before it goes on a board). A
 * `table-query`, a `cohort` (whose return table is read-checked as the person
 * too) or a `funnel`. Under the figure time limit and, on SQLite, the figure
 * cap.
 */
import { connectionTenantConfig, settingsRepo, type MetaDb } from '@adminium/meta';
import type { QueryDescriptor } from '@adminium/engine/config';

import type { ConnectionManager } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { readViewOf } from '../crud/read-view.js';
import { rowLimitContextOf, rowTestOf } from '../crud/row-limit-context.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { AppError } from '../errors.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { answerCohort } from './cohorts.js';
import { compileWidgetQuery, resolveSource } from './compiler.js';
import { answerFunnel } from './funnels.js';
import { refusePersonSplit } from '../desk/workload.js';
import { shapeRows, type ShapedPayload } from './shapers.js';
import { capSqliteFigure, figureLimitOf, readFigure } from './time-limit.js';

/** The person a figure is read as may no longer read its table. */
export class LostReadError extends AppError {
  override readonly name = 'LostReadError';
  constructor(message: string) {
    super(403, 'FIGURE_READ_LOST', message);
  }
}

export interface ReadAsInput {
  /** Whose grants; null for the instance's own read. */
  userId: string | null;
  connectionId: string;
  /** A `table-query`, `cohort` or `funnel` descriptor; any other kind is refused by the compiler. */
  descriptor: QueryDescriptor;
  at: Date;
  /** The page controls' values, as a board's own batch sends them (its period, its "compare with"). */
  params?: Record<string, unknown> | undefined;
}

/** The figure's shaped answer, as `userId` would see it on its card. */
export async function readDescriptorAs(meta: MetaDb, manager: ConnectionManager, input: ReadAsInput): Promise<ShapedPayload> {
  const { connectionId, descriptor, at } = input;
  const whole = await loadSnapshotView(meta, connectionId);
  const set = input.userId === null ? null : await resolvePermissionSet(meta, { kind: 'user', id: input.userId, label: input.userId });
  const view = set === null ? whole : readViewOf(whole, set);
  const table = resolveSource(view, descriptor);
  if (set !== null && !permissionSetAllows(set, `table:${connectionId}:${table.id}:read`)) throw new LostReadError(`The person this figure is read as can no longer read ${table.id}.`);
  const reach = set === null ? null : await rowLimitContextOf(meta, set, connectionId, view.model, at);
  const { db, dialect } = await manager.data(connectionId);
  const timezone = (await connectionTenantConfig(meta, connectionId))?.timezone ?? undefined;
  if (descriptor.kind === 'cohort' || descriptor.kind === 'funnel') {
    const common = { descriptor, view, table, db, dialect, timezone, now: at, reach, limitMs: await figureLimitOf(settingsRepo(meta)) };
    if (descriptor.kind === 'funnel') return (await answerFunnel({ ...common, params: input.params ?? {} })) as unknown as ShapedPayload;
    const canReadTable = async (tableId: string): Promise<boolean> => set === null || permissionSetAllows(set, `table:${connectionId}:${tableId}:read`);
    return (await answerCohort({ ...common, connectionId, canReadTable })).shaped as unknown as ShapedPayload;
  }
  // A figure that splits by a person is the desk's to allow, as on its card.
  await refusePersonSplit(db, view, table, descriptor);
  const compiled = compileWidgetQuery({
    db,
    view,
    descriptor,
    personSplit: 'checked',
    ...(reach === null ? {} : { rowTestFor: (tableId: string) => rowTestOf(reach, tableId, 'read') }),
    // Masked, as every read no request asked for: a figure over a personal column is refused.
    canReadPii: false,
    ...(input.params === undefined ? {} : { params: input.params }),
    dialect,
    timezone,
    now: () => at,
  });
  if (compiled.percentileScan !== null) await capSqliteFigure(db, [compiled.table.id]);
  const read = await readFigure(db, await figureLimitOf(settingsRepo(meta)), compiled);
  return shapeRows({ compiled, rows: read.rows as Row[], priorRows: read.priorRows as Row[] | undefined, canReadPii: false, connectionId });
}
