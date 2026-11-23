// SPDX-License-Identifier: AGPL-3.0-only
/**
 * recordPeriodsRepo — adminium_record_periods (0153): the periods an owner set
 * in place of what an app's record class declares.
 */
import type { MetaDb } from '../connect.js';
import { affected, isDuplicateKeyError } from './util.js';

export type RecordPeriodUnit = 'days' | 'months' | 'years';

export interface RecordPeriod {
  connectionId: string;
  appKey: string;
  classKey: string;
  n: number;
  unit: RecordPeriodUnit;
  reason: string;
  changedBy: string;
  changedAt: number;
}

export function recordPeriodsRepo(meta: MetaDb) {
  const { db } = meta;
  const where = (key: Pick<RecordPeriod, 'connectionId' | 'appKey' | 'classKey'>) =>
    db.selectFrom('adminium_record_periods').selectAll().where('connectionId', '=', key.connectionId).where('appKey', '=', key.appKey).where('classKey', '=', key.classKey);
  const mapped = (row: RecordPeriod): RecordPeriod => ({ ...row, n: Number(row.n), changedAt: Number(row.changedAt), unit: row.unit });
  return {
    async find(key: Pick<RecordPeriod, 'connectionId' | 'appKey' | 'classKey'>): Promise<RecordPeriod | null> {
      const row = await where(key).executeTakeFirst();
      return row === undefined ? null : mapped(row as RecordPeriod);
    },

    async list(): Promise<RecordPeriod[]> {
      return (await db.selectFrom('adminium_record_periods').selectAll().execute()).map((row) => mapped(row as RecordPeriod));
    },

    /** Set the period. Two at once: the later write stands. */
    async set(input: RecordPeriod): Promise<void> {
      const update = () =>
        db
          .updateTable('adminium_record_periods')
          .set({ n: input.n, unit: input.unit, reason: input.reason, changedBy: input.changedBy, changedAt: input.changedAt })
          .where('connectionId', '=', input.connectionId)
          .where('appKey', '=', input.appKey)
          .where('classKey', '=', input.classKey)
          .executeTakeFirst();
      // MySQL reports no row for an update that changes nothing, so "is it there" is asked, not inferred.
      if ((await where(input).executeTakeFirst()) !== undefined) {
        await update();
        return;
      }
      try {
        await db.insertInto('adminium_record_periods').values(input).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        await update();
      }
    },

    /** Back to the period the app declares. */
    async clear(key: Pick<RecordPeriod, 'connectionId' | 'appKey' | 'classKey'>): Promise<boolean> {
      const res = await db.deleteFrom('adminium_record_periods').where('connectionId', '=', key.connectionId).where('appKey', '=', key.appKey).where('classKey', '=', key.classKey).executeTakeFirst();
      return affected(res.numDeletedRows) === 1;
    },
  };
}

export type RecordPeriodsRepo = ReturnType<typeof recordPeriodsRepo>;
