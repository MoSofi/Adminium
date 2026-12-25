// SPDX-License-Identifier: MIT
/**
 * leftFilesRepo — adminium_left_looks and adminium_left_files (0285): the
 * files nothing names any more, as the last look found them, and how that
 * look and the deletion a person asked for went.
 */
import type { Selectable } from 'kysely';
import { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { RecordRef } from '../schema/json-payloads.js';
import type { AdminiumLeftLooksTable } from '../schema/tables.js';
import { packJson, readJson, readJsonOrNull, rowsInOrder } from './util.js';

/** `looking`, then `looked` or `failed`; `deleting` while a person's deletion runs, then `looked` again. */
export const LEFT_LOOK_STATES = ['looking', 'looked', 'failed', 'deleting'] as const;
export type LeftLookState = (typeof LEFT_LOOK_STATES)[number];

/**
 * What could not be read. The first four are in the way of the whole list: any
 * row may name any file, so nothing is listed until they can be read.
 *  - `database`: a database that did not answer;
 *  - `paused`: one somebody paused;
 *  - `table`: a table that could not be read;
 *  - `folder`: the project's own folder.
 * The others leave out only the files attached to rows nobody can ask for:
 *  - `removed`: those of a database that is no longer connected;
 *  - `set-aside`: those of a table that is there and not shown in Adminium;
 *  - `apart`: those of a table kept apart.
 */
export const LEFT_UNREAD_KINDS = ['database', 'paused', 'table', 'folder', 'removed', 'set-aside', 'apart'] as const;
export const LEFT_IN_THE_WAY: ReadonlySet<string> = new Set(['database', 'paused', 'table', 'folder']);
const unreadSchema = z.object({ kind: z.enum(LEFT_UNREAD_KINDS), database: z.string().nullable(), table: z.string().nullable() }).strict();
export type LeftUnread = z.infer<typeof unreadSchema>;

export interface LeftLook {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  state: LeftLookState;
  unread: LeftUnread[];
  /** Who asked for the last deletion of what it found. */
  askedBy: string | null;
  askedLabel: string | null;
  goneAt: number | null;
  goneFiles: number;
  goneBytes: number;
  /** Listed, asked for, and kept: something names them after all. */
  keptFiles: number;
}

export interface LeftFile {
  id: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  kind: string;
  createdAt: number;
  /** The record it was attached to, as the file's own row keeps it. */
  record: { connectionId: string; table: string; label: string } | null;
  /** The same record as a file is found by: its database, its table and its key, each as kept with the file. */
  entityConnectionId: string | null;
  entityTable: string | null;
  entityId: string | null;
}

const lookOf = (row: Selectable<AdminiumLeftLooksTable>): LeftLook => ({
  ...row,
  startedAt: Number(row.startedAt),
  finishedAt: row.finishedAt === null ? null : Number(row.finishedAt),
  state: row.state as LeftLookState,
  unread: z.array(unreadSchema).parse(readJson(row.unread)),
  goneAt: row.goneAt === null ? null : Number(row.goneAt),
  goneFiles: Number(row.goneFiles),
  goneBytes: Number(row.goneBytes),
  keptFiles: Number(row.keptFiles),
});

const AT_ONCE = 400;
const chunks = <T>(all: readonly T[]): T[][] => Array.from({ length: Math.ceil(all.length / AT_ONCE) }, (_, at) => all.slice(at * AT_ONCE, (at + 1) * AT_ONCE));

export function leftFilesRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async begin(at: number): Promise<string> {
      const id = newId('lflk');
      await db.insertInto('adminium_left_looks').values({ id, startedAt: at, finishedAt: null, state: 'looking', unread: packJson([]), askedBy: null, askedLabel: null, goneAt: null, goneFiles: 0, goneBytes: 0, keptFiles: 0 }).execute();
      return id;
    },

    /** The newest look, or null before the first. */
    async latest(): Promise<LeftLook | null> {
      const row = (await rowsInOrder(db, 'adminium_left_looks', db.selectFrom('adminium_left_looks').select('id').orderBy('startedAt', 'desc').orderBy('id', 'desc').limit(1)))[0];
      return row === undefined ? null : lookOf(row);
    },

    async find(lookId: string): Promise<LeftLook | null> {
      const row = await db.selectFrom('adminium_left_looks').selectAll().where('id', '=', lookId).executeTakeFirst();
      return row === undefined ? null : lookOf(row);
    },

    /** Deletions begun before this and never ended. */
    async stopped(before: number): Promise<string[]> {
      return (await db.selectFrom('adminium_left_looks').select('id').where('state', '=', 'deleting').where('goneAt', '<=', before).execute()).map((row) => row.id);
    },

    /** What a look found, in place of what the one before it did. The looks before it are dropped, but for one whose deletion still runs: its line is not written yet. */
    async found(lookId: string, fileIds: readonly string[], unread: readonly LeftUnread[], at: number): Promise<void> {
      await db.transaction().execute(async (trx) => {
        // One another look took the place of has nothing to say any more.
        const done = await trx.updateTable('adminium_left_looks').set({ state: 'looked', finishedAt: at, unread: packJson(unread) }).where('id', '=', lookId).executeTakeFirst();
        if (Number(done.numUpdatedRows) === 0) return;
        await trx.deleteFrom('adminium_left_files').execute();
        for (const some of chunks(fileIds)) await trx.insertInto('adminium_left_files').values(some.map((fileId) => ({ fileId, lookId, takenAt: null }))).execute();
        await trx.deleteFrom('adminium_left_looks').where('id', '!=', lookId).where('state', '!=', 'deleting').execute();
      });
    },

    /** A look that could not be finished: what the one before it found is no longer shown. */
    async failed(lookId: string, at: number): Promise<void> {
      await db.updateTable('adminium_left_looks').set({ state: 'failed', finishedAt: at }).where('id', '=', lookId).execute();
    },

    /** How many this look found that are still there, how large, and the oldest. */
    async totals(lookId: string): Promise<{ files: number; bytes: number; oldest: number | null }> {
      const row = await db
        .selectFrom('adminium_left_files')
        .innerJoin('adminium_files', 'adminium_files.id', 'adminium_left_files.fileId')
        .select((eb) => [eb.fn.countAll().as('files'), eb.fn.sum('adminium_files.sizeBytes').as('bytes'), eb.fn.min('adminium_files.createdAt').as('oldest')])
        .where('adminium_left_files.lookId', '=', lookId)
        .where('adminium_files.deletedAt', 'is', null)
        .executeTakeFirstOrThrow();
      return { files: Number(row.files), bytes: Number(row.bytes ?? 0), oldest: row.oldest === null ? null : Number(row.oldest) };
    },

    /** One page of them, the oldest first (an id begins with its time). */
    async page(lookId: string, afterId: string | null, limit: number): Promise<LeftFile[]> {
      let q = db
        .selectFrom('adminium_left_files')
        .innerJoin('adminium_files', 'adminium_files.id', 'adminium_left_files.fileId')
        .select(['adminium_files.id', 'adminium_files.filename', 'adminium_files.mime', 'adminium_files.sizeBytes', 'adminium_files.kind', 'adminium_files.createdAt', 'adminium_files.entity', 'adminium_files.entityConnectionId', 'adminium_files.entityTable', 'adminium_files.entityId'])
        .where('adminium_left_files.lookId', '=', lookId)
        .where('adminium_files.deletedAt', 'is', null);
      if (afterId !== null) q = q.where('adminium_files.id', '>', afterId);
      const rows = await q.orderBy('adminium_files.id').limit(limit).execute();
      return rows.map(({ entity, ...row }) => {
        const record = readJsonOrNull<RecordRef>(entity);
        return { ...row, sizeBytes: Number(row.sizeBytes), createdAt: Number(row.createdAt), record: record === null ? null : { connectionId: record.connectionId, table: record.table, label: record.label } };
      });
    },

    /** Whether this file is on the list of the last finished look. */
    async lists(fileId: string): Promise<boolean> {
      return (await db.selectFrom('adminium_left_files').select('fileId').where('fileId', '=', fileId).executeTakeFirst()) !== undefined;
    },

    /** A person asks for what this look found to be deleted. False when it is not the newest look, asked in the same statement, or one already runs. */
    async ask(lookId: string, by: { id: string; label: string }, at: number): Promise<boolean> {
      const done = await db
        .updateTable('adminium_left_looks')
        .set({ state: 'deleting', askedBy: by.id, askedLabel: by.label.slice(0, 200), goneAt: at, goneFiles: 0, goneBytes: 0, keptFiles: 0 })
        .where('id', '=', lookId)
        .where('state', '=', 'looked')
        // Through a table of its own: MySQL reads no table it is changing.
        .where('id', '=', (eb) => eb.selectFrom((inner) => inner.selectFrom('adminium_left_looks').select('id').orderBy('startedAt', 'desc').orderBy('id', 'desc').limit(1).as('newest')).select('newest.id'))
        .executeTakeFirst();
      return Number(done.numUpdatedRows) === 1;
    },

    /** The files a deletion that stopped half way had in the bin; else the next of the list, marked as taken. */
    async take(lookId: string, limit: number, at: number): Promise<{ ids: string[]; again: boolean }> {
      const before = await db.selectFrom('adminium_left_files').select('fileId').where('lookId', '=', lookId).where('takenAt', 'is not', null).orderBy('fileId').execute();
      if (before.length > 0) return { ids: before.map((row) => row.fileId), again: true };
      const next = (await db.selectFrom('adminium_left_files').select('fileId').where('lookId', '=', lookId).orderBy('fileId').limit(limit).execute()).map((row) => row.fileId);
      if (next.length > 0) await db.updateTable('adminium_left_files').set({ takenAt: at }).where('fileId', 'in', next).execute();
      return { ids: next, again: false };
    },

    /** The files any deletion had in the bin when it stopped for good. */
    async taken(): Promise<string[]> {
      return (await db.selectFrom('adminium_left_files').select('fileId').where('takenAt', 'is not', null).execute()).map((row) => row.fileId);
    },

    /** These are dealt with: off the list, and counted. */
    async settle(lookId: string, fileIds: readonly string[], add: { files: number; bytes: number; kept: number }): Promise<void> {
      await db.transaction().execute(async (trx) => {
        for (const some of chunks(fileIds)) await trx.deleteFrom('adminium_left_files').where('lookId', '=', lookId).where('fileId', 'in', some).execute();
        await trx
          .updateTable('adminium_left_looks')
          .set((eb) => ({ goneFiles: eb('goneFiles', '+', add.files), goneBytes: eb('goneBytes', '+', add.bytes), keptFiles: eb('keptFiles', '+', add.kept) }))
          .where('id', '=', lookId)
          .execute();
      });
    },

    /** The deletion found something it could not read: what is left of the list stays, counted as kept, and the page says what is in the way. */
    async inTheWay(lookId: string, unread: readonly LeftUnread[]): Promise<void> {
      await db.transaction().execute(async (trx) => {
        const kept = await trx.deleteFrom('adminium_left_files').where('lookId', '=', lookId).executeTakeFirst();
        await trx.updateTable('adminium_left_looks').set((eb) => ({ unread: packJson(unread), keptFiles: eb('keptFiles', '+', Number(kept.numDeletedRows)) })).where('id', '=', lookId).execute();
      });
    },

    /** The deletion is over, whether or not every file went. */
    async rest(lookId: string): Promise<void> {
      await db.updateTable('adminium_left_files').set({ takenAt: null }).where('lookId', '=', lookId).execute();
      await db.updateTable('adminium_left_looks').set({ state: 'looked' }).where('id', '=', lookId).where('state', '=', 'deleting').execute();
    },
  };
}

export type LeftFilesRepo = ReturnType<typeof leftFilesRepo>;
