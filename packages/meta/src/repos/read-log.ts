// SPDX-License-Identifier: AGPL-3.0-only
/**
 * readLogRepo — adminium_read_log (0150): who opened whose record. Keys only,
 * never a value. One insert per page at most, and a repeat in a bucket writes
 * nothing. The caller awaits it before sending a byte: a failure here must
 * stop the read, so nothing below swallows an error (MySQL's `INSERT IGNORE`
 * would turn other errors into warnings, so it is not used).
 */
import { sql } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { READ_LOG_DOOR_WIDTH, READ_LOG_LABEL_WIDTH } from '../migrations/0150_read_log.js';
import { auditEntityKeyPart } from '../schema/json-payloads.js';
import { holdsNothing, sweepKeeping } from './held-sweep.js';
import { heldSubjectKey, isRowHeld, type HeldKeys } from './holds.js';
import { affected } from './util.js';

/** `count`: Adminium counted a table's rows and told a number, never a row (an expiry notice). */
export const READ_LOG_DOORS = ['list', 'record', 'file', 'export', 'privacy', 'zip', 'read-log', 'count'] as const;
export type ReadLogDoor = (typeof READ_LOG_DOORS)[number];

/** The most rows one `record` writes. */
export const READ_LOG_BATCH_MAX = 500;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** A list repeats within the UTC day, anything else within the UTC hour. */
export function readLogBucket(at: number, door: ReadLogDoor): number {
  const size = door === 'list' ? DAY_MS : HOUR_MS;
  return Math.floor(at / size) * size;
}

export interface ReadLogOpen {
  actorId: string;
  actorLabel: string;
  connectionId: string;
  tableRef: string;
  rowKey: string;
  subjectKey: string | null;
  door: ReadLogDoor;
}

export interface ReadLogEntry extends ReadLogOpen {
  id: string;
  at: number;
  bucket: number;
}

export interface ReadLogFilter {
  actorId?: string | undefined;
  connectionId?: string | undefined;
  subjectKey?: string | undefined;
  tableRef?: string | undefined;
  rowKey?: string | undefined;
  door?: ReadLogDoor | undefined;
  from?: number | undefined;
  to?: number | undefined;
  /** The last row of the page before: `at` and `id`, newest first. */
  before?: { at: number; id: string } | undefined;
  limit?: number | undefined;
}

export function readLogRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Write these opens as one statement. Answers how many were asked for; a repeat in its bucket adds no row. */
    async record(opens: readonly ReadLogOpen[], at: number = Date.now()): Promise<number> {
      if (opens.length === 0) return 0;
      if (opens.length > READ_LOG_BATCH_MAX) throw new RangeError(`The read log takes at most ${READ_LOG_BATCH_MAX} rows at a time.`);
      const values = opens.map((open) => {
        if (open.door.length > READ_LOG_DOOR_WIDTH) throw new RangeError('A read log door is longer than its column.');
        return {
          id: newId('rlog'),
          at,
          bucket: readLogBucket(at, open.door),
          actorId: open.actorId,
          actorLabel: open.actorLabel.slice(0, READ_LOG_LABEL_WIDTH),
          connectionId: open.connectionId,
          tableRef: auditEntityKeyPart(open.tableRef),
          rowKey: auditEntityKeyPart(open.rowKey),
          subjectKey: open.subjectKey === null ? null : auditEntityKeyPart(open.subjectKey),
          door: open.door,
        };
      });
      const insert = db.insertInto('adminium_read_log').values(values);
      if (meta.dialect === 'mysql') await insert.onDuplicateKeyUpdate({ id: sql.ref('id') }).execute();
      else await insert.onConflict((conflict) => conflict.columns(['bucket', 'actorId', 'connectionId', 'tableRef', 'rowKey', 'door']).doNothing()).execute();
      return values.length;
    },

    /** Newest first. */
    async list(filter: ReadLogFilter = {}): Promise<ReadLogEntry[]> {
      let query = db.selectFrom('adminium_read_log').selectAll();
      if (filter.actorId !== undefined) query = query.where('actorId', '=', filter.actorId);
      if (filter.connectionId !== undefined) query = query.where('connectionId', '=', filter.connectionId);
      if (filter.subjectKey !== undefined) query = query.where('subjectKey', '=', auditEntityKeyPart(filter.subjectKey));
      if (filter.tableRef !== undefined) query = query.where('tableRef', '=', auditEntityKeyPart(filter.tableRef));
      if (filter.rowKey !== undefined) query = query.where('rowKey', '=', auditEntityKeyPart(filter.rowKey));
      if (filter.door !== undefined) query = query.where('door', '=', filter.door);
      if (filter.from !== undefined) query = query.where('at', '>=', filter.from);
      if (filter.to !== undefined) query = query.where('at', '<=', filter.to);
      const before = filter.before;
      if (before !== undefined) query = query.where((eb) => eb.or([eb('at', '<', before.at), eb.and([eb('at', '=', before.at), eb('id', '<', before.id)])]));
      const rows = await query.orderBy('at', 'desc').orderBy('id', 'desc').limit(filter.limit ?? 100).execute();
      return rows.map((row) => ({ ...row, at: Number(row.at), bucket: Number(row.bucket), door: row.door as ReadLogDoor }));
    },

    /** How many rows a filter finds. */
    async count(filter: ReadLogFilter = {}): Promise<number> {
      let query = db.selectFrom('adminium_read_log').select((eb) => eb.fn.countAll().as('n'));
      if (filter.actorId !== undefined) query = query.where('actorId', '=', filter.actorId);
      if (filter.connectionId !== undefined) query = query.where('connectionId', '=', filter.connectionId);
      if (filter.subjectKey !== undefined) query = query.where('subjectKey', '=', auditEntityKeyPart(filter.subjectKey));
      if (filter.tableRef !== undefined) query = query.where('tableRef', '=', auditEntityKeyPart(filter.tableRef));
      if (filter.door !== undefined) query = query.where('door', '=', filter.door);
      if (filter.from !== undefined) query = query.where('at', '>=', filter.from);
      if (filter.to !== undefined) query = query.where('at', '<=', filter.to);
      return Number((await query.executeTakeFirst())?.n ?? 0);
    },

    /** When the youngest row was written, or null for an empty log: what the retention floor stands on. */
    async newestAt(): Promise<number | null> {
      const row = await db.selectFrom('adminium_read_log').select((eb) => eb.fn.max('at').as('at')).executeTakeFirst();
      return row?.at === null || row?.at === undefined ? null : Number(row.at);
    },

    /** Retention: rows older than `days`, but those by, or about, somebody on hold. */
    async gc(at: number, days: number, held?: HeldKeys): Promise<number> {
      const cutoff = at - days * DAY_MS;
      if (held === undefined || holdsNothing(held)) {
        const res = await db.deleteFrom('adminium_read_log').where('at', '<', cutoff).executeTakeFirst();
        return affected(res.numDeletedRows);
      }
      return sweepKeeping({
        read: (after, limit) => {
          const page = db.selectFrom('adminium_read_log').select(['id', 'actorId', 'connectionId', 'tableRef', 'rowKey', 'subjectKey']).where('at', '<', cutoff);
          return (after === null ? page : page.where('id', '>', after)).orderBy('id').limit(limit).execute();
        },
        keep: (row) =>
          held.users.has(row.actorId) ||
          isRowHeld(held, row.connectionId, row.tableRef, row.rowKey) ||
          (row.subjectKey !== null && held.subjects.has(heldSubjectKey(row.connectionId, row.subjectKey))),
        remove: async (ids) => affected((await db.deleteFrom('adminium_read_log').where('id', 'in', [...ids]).executeTakeFirst()).numDeletedRows),
      });
    },

    /** An erased person's name, on every row they wrote. */
    async relabelActor(actorId: string, label: string): Promise<number> {
      const res = await db.updateTable('adminium_read_log').set({ actorLabel: label.slice(0, READ_LOG_LABEL_WIDTH) }).where('actorId', '=', actorId).executeTakeFirst();
      return affected(res.numUpdatedRows);
    },
  };
}

export type ReadLogRepo = ReturnType<typeof readLogRepo>;
