// SPDX-License-Identifier: MIT
/**
 * A ROW'S FILES GO WITH IT, ALSO WHEN THE SERVER STOPS IN BETWEEN. The row is
 * in the source database and its files are in the meta store, so nothing takes
 * both at once. So the files are written down as leaving first (`leaving` on
 * the file), then the row goes, then they go to the bin. What is still written
 * down the next night was cut short, and is settled before anything else: the
 * row is gone, and the file goes; or it is still there, and the file stays.
 *
 * FILES NOBODY WROTE DOWN are another matter: versions before this one deleted
 * rows and left their files. They are counted and shown on Record keeping, and
 * never deleted: that a row is not there now is no proof of why.
 */
import { filesRepo, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { fetchByPk, parseRecordId, pkLabel } from '../crud/records.js';
import type { Row } from '../crud/mask.js';
import type { Pace } from './pace.js';

type Db = Kysely<SourceDatabase>;

const PAGE = 500;
/** The mark of a file that goes once its row is gone, and of one that goes once a column no longer names it. */
export const WITH_ROW = 'row';
export const withColumn = (column: string): string => `column:${column}`;

export interface SettleDeps {
  meta: MetaDb;
  open: (connectionId: string) => Promise<{ db: Db; view: SnapshotView }>;
  log?: { warn: (object: unknown, message: string) => void } | undefined;
}

/** Ends what an earlier night began: every file written down as leaving goes, or stays. A file whose database cannot be read now waits for the next night. */
export async function settleLeaving(deps: SettleDeps, at: number): Promise<number> {
  const files = filesRepo(deps.meta);
  const opened = new Map<string, Promise<{ db: Db; view: SnapshotView }>>();
  let binned = 0;
  let after: string | null = null;
  for (;;) {
    const page = await files.listLeaving(after, PAGE);
    for (const file of page) {
      after = file.id;
      const { entityConnectionId: connectionId, entityTable, entity } = file;
      // One no record holds yet is an upload like any other: the daily sweep of uploads has it.
      if (file.deletedAt !== null || connectionId === null || entityTable === null || entity === null) {
        await files.setLeaving([file.id], null);
        continue;
      }
      try {
        if (!opened.has(connectionId)) opened.set(connectionId, deps.open(connectionId));
        const { db, view } = await opened.get(connectionId)!;
        const table = view.linkTable(entity.table);
        if (table === null) continue;
        const row = await fetchByPk(db, table, parseRecordId(table, entity.label));
        const stays = row !== undefined && (file.leaving === WITH_ROW || names(row[file.leaving.slice(withColumn('').length)], file.id, file.storageKey));
        if (stays) await files.setLeaving([file.id], null);
        else binned += await files.binLeaving([file.id], at);
      } catch (error) {
        deps.log?.warn({ err: error, file: file.id }, 'retention sweep: a file that was to go with its row could not be settled; the next night tries again');
      }
    }
    if (page.length < PAGE) return binned;
  }
}

/** Whether a column's value still names the file, in any of the ways a file is named. */
const names = (value: unknown, id: string, key: string): boolean => value !== null && value !== undefined && (String(value).includes(id) || String(value).includes(key));

/** How many live uploads are attached to rows of a table that are not there. Null when that cannot be asked, or not in time. */
export async function filesWithoutRow(meta: MetaDb, db: Db, connectionId: string, table: ResolvedTable, pace: Pace): Promise<number | null> {
  if (table.primaryKey.length !== 1) return null;
  const single = table.primaryKey[0]!;
  const files = filesRepo(meta);
  let count = 0;
  let after: string | null = null;
  for (;;) {
    if (pace.late()) return null;
    const started = Date.now();
    const page = await files.recordKeysWithFiles(connectionId, table.id, after, PAGE);
    if (page.length === 0) return count;
    after = page.at(-1)!.key;
    const rows = (await db.selectFrom(table.id as never).select(db.dynamic.ref(single) as never).where(db.dynamic.ref(single) as never, 'in', page.map((one) => one.key) as never).execute()) as Row[];
    const there = new Set(rows.map((row) => pkLabel(table, row)));
    for (const one of page) if (!there.has(one.key)) count += one.files;
    if (page.length < PAGE) return count;
    await pace.rest(Date.now() - started);
  }
}
