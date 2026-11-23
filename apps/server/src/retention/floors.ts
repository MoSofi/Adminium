// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LOG FLOORS (D35, R9): how long the activity log and the read log are
 * really kept. Enforced here, in the sweep, from the log's own state, and not
 * where the setting is edited: a bundle import can write the setting directly,
 * and "while an app has a read-logged table" would lift the moment someone
 * opened a letter and uninstalled the app.
 *
 * The floor applies while the read log holds a row under a year old, or any
 * table is read-logged. The read log itself never goes below a year. This is
 * the one function the sweep and the records statement both read.
 */
import { DAY_MS, readLogRepo, settingsRepo, type MetaDb } from '@adminium/meta';

export const LOG_FLOOR_DAYS = 365;

/** Whether the activity log is held to the floor now. */
export async function logFloorApplies(meta: MetaDb, at: number): Promise<boolean> {
  const youngest = await readLogRepo(meta).newestAt();
  if (youngest !== null && youngest > at - LOG_FLOOR_DAYS * DAY_MS) return true;
  const marked = await meta.db.selectFrom('adminium_schema_overrides').select('id').where('op', '=', 'table.readLog' as never).where('status', '=', 'active').limit(1).executeTakeFirst();
  return marked !== undefined;
}

export interface EffectiveDays {
  auditLogDays: number;
  readLogDays: number;
  floor: boolean;
}

/** The periods the sweep keeps, after the floors. */
export async function effectiveDays(meta: MetaDb, at: number): Promise<EffectiveDays> {
  const settings = settingsRepo(meta);
  const floor = await logFloorApplies(meta, at);
  return {
    auditLogDays: Math.max(await settings.get('retention.auditLogDays'), floor ? LOG_FLOOR_DAYS : 0),
    readLogDays: Math.max(await settings.get('retention.readLogDays'), LOG_FLOOR_DAYS),
    floor,
  };
}
