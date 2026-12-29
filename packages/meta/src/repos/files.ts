// SPDX-License-Identifier: MIT
/**
 * filesRepo — adminium_files: one row per stored artifact (export
 * bundles, import uploads, error reports, branding assets…).
 *
 * The repo owns ROWS only — bytes live wherever `destination_id`/`storage_key`
 * say: `destination_id IS NULL` is this server's disk under
 * `<dataDir>/files/<id>` (apps/server/src/files/drivers/local.ts), any other
 * value is a configured destination. Deletion is soft (`deleted_at`) so a GC
 * pass can remove bytes first and rows second without ever leaving a row that
 * points at nothing.
 *
 * Wave 0024 adds the record linkage the `entity` column was declared for in
 * 0003 and nothing ever wrote. The lookup keys are denormalized into real
 * columns — `entity_connection_id`, `entity_table`, `entity_id` — for the same
 * reason 0016 did it to the audit log: filtering on packed JSON is either a
 * per-dialect JSON-extract expression or a full scan. The json column keeps
 * the full ref (the PK map, the label at write time); the three columns are
 * how it is FOUND.
 */

import { sql, type Selectable } from 'kysely';
import type { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import {
  auditEntityKeyPart,
  fileKindSchema,
  recordRefSchema,
  type RecordRef,
} from '../schema/json-payloads.js';
import type { AdminiumFilesTable } from '../schema/tables.js';
import { documentsRepo } from './documents.js';
import { affected, escapeLikeBang, packJson, readJsonOrNull } from './util.js';

/**
 * DERIVED from `fileKindSchema`, not spelt out again.
 *
 * This was a hand-typed union of the same six words, and the two drifted the
 * first time a seventh was added: `document` went into the schema on
 * 2026-09-10 and this line still said six, so the repo's own `insert`
 * stopped accepting a kind the validator considered valid. A union that has
 * to be edited in two places is a union that will be edited in one.
 */
export type FileKind = z.infer<typeof fileKindSchema>;

/** What a file that came with a received mail is filed as, for its whole life. */
export const MAIL_FILE_KIND = 'mail' satisfies FileKind;

export interface StoredFile {
  id: string;
  /** The driver that wrote the bytes; informational, `destinationId` is the authority. */
  storage: string;
  storageKey: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  sha256: string;
  kind: FileKind;
  entity: RecordRef | null;
  uploadedBy: string | null;
  createdAt: number;
  deletedAt: number | null;
  /** NULL = this server's disk, the implicit destination. */
  destinationId: string | null;
  /** NULL = no record claims this upload yet; the sweep collects it. */
  attachedAt: number | null;
  entityConnectionId: string | null;
  entityTable: string | null;
  entityId: string | null;
  /** What the owner's scanner said of a stranger's file; null when none was set up, or it is not a stranger's (0182). */
  scan: FileScanMark | null;
  /** That AI made the file, and with what; null for every other file (0237). */
  made: FileMade | null;
}

/** A scanner's word kept on a file: it looked and found nothing, or it could not answer (served as a download only). */
export const FILE_SCAN_MARKS = ['clean', 'not-scanned'] as const;
export type FileScanMark = (typeof FILE_SCAN_MARKS)[number];

function scanOf(value: string | null | undefined): FileScanMark | null {
  return (FILE_SCAN_MARKS as readonly string[]).includes(value ?? '') ? (value as FileScanMark) : null;
}

/**
 * That AI made a file (a picture Adminium Studio made for a person), kept on
 * its row for good: the service and model that made it, when, and the
 * preset it was asked with. A picture is served with a mark a machine reads
 * (`files/made-mark.ts` in the server), and the dashboard says "Made with
 * AI" beside it. The EU AI Act (Art. 50) asks for both.
 */
export interface FileMade {
  by: 'ai';
  /** The service the picture was made with, as Adminium names it (`openai`, `google`…). */
  service: string;
  /** The model, as the service names it. */
  model: string;
  /** When it was made, ISO 8601. */
  at: string;
  /** The Studio preset it was asked with, when one was. */
  preset?: string;
}

/** The longest service, model or preset name a mark keeps. */
const MADE_NAME_MAX = 200;

const madeName = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= MADE_NAME_MAX;

/** A kept mark read back, or null for anything that is not one: a shape this build does not know is no mark. */
export function fileMadeOf(value: unknown): FileMade | null {
  const read = readJsonOrNull<unknown>(value);
  if (read === null || typeof read !== 'object' || Array.isArray(read)) return null;
  const { by, service, model, at, preset } = read as Record<string, unknown>;
  if (by !== 'ai' || !madeName(service) || !madeName(model) || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null;
  if (preset !== undefined && !madeName(preset)) return null;
  return { by, service, model, at, ...(preset === undefined ? {} : { preset }) };
}

export interface CreateFileInput {
  /** Storage backend key; defaults to the row id (local layout). */
  storageKey?: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  sha256: string;
  kind: FileKind;
  entity?: RecordRef | null;
  /**
   * The connection a file belongs to when it belongs to NO record
   * — the Files page's own upload.
   *
   * Ignored when `entity` is given, which carries a connection of its own.
   * Everything else about such a row is a normal upload; what makes it a
   * library file rather than an abandoned one is `attachedAt`, which the
   * caller stamps (see below).
   */
  entityConnectionId?: string | null;
  uploadedBy?: string | null;
  /** Pre-minted id (lets the storage layer write bytes under the final id first). */
  id?: string;
  /** The driver name that wrote the bytes; informational (defaults to `local`). */
  storage?: string;
  /** NULL/omitted = this server's disk. */
  destinationId?: string | null;
  /**
   * Attach at creation — the upload that already names its record. Omitted
   * leaves the row unattached, which is the create-form flow: the record does
   * not exist yet and `attach()` runs when the CRUD write lands.
   *
   * READ THIS AS "CLAIMED", NOT "HAS A RECORD". A library upload has no record
   * and still stamps it, because the alternative is being collected by
   * `listUnattachedBefore` a day later — the sweep's question is "did anything
   * ever claim this?", and for a library file the answer is the workspace.
   */
  attachedAt?: number | null;
  /** That AI made the file (0237). Refused when it is not a mark {@link fileMadeOf} reads back. */
  made?: FileMade | null;
}

/** The three denormalized lookup keys a sidecar attachment is found by. */
export interface FileEntityKeys {
  connectionId: string;
  /** Qualified source name, e.g. `public.invoices`. */
  table: string;
  /** Canonical record-id string — `pkLabel` form, the same one the record route uses. */
  recordId: string;
}

function decode(row: Selectable<AdminiumFilesTable>): StoredFile {
  return {
    id: row.id,
    storage: row.storage,
    storageKey: row.storageKey,
    filename: row.filename,
    mime: row.mime,
    sizeBytes: Number(row.sizeBytes),
    sha256: row.sha256,
    kind: fileKindSchema.parse(row.kind),
    entity: readJsonOrNull<RecordRef>(row.entity),
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
    destinationId: row.destinationId,
    attachedAt: row.attachedAt,
    entityConnectionId: row.entityConnectionId,
    entityTable: row.entityTable,
    entityId: row.entityId,
    scan: scanOf(row.scan),
    made: fileMadeOf(row.made),
  };
}

/**
 * Clamp the two wide keys exactly as the audit log does, on the WRITE side and
 * again on the QUERY side, so an over-long qualified name still matches the row
 * it wrote. One-sided truncation is the bug this shape exists to prevent.
 */
function entityColumns(entity: FileEntityKeys | null | undefined): {
  entityConnectionId: string | null;
  entityTable: string | null;
  entityId: string | null;
} {
  if (entity === null || entity === undefined) {
    return { entityConnectionId: null, entityTable: null, entityId: null };
  }
  return {
    entityConnectionId: entity.connectionId,
    entityTable: auditEntityKeyPart(entity.table),
    entityId: auditEntityKeyPart(entity.recordId),
  };
}

/** So many keys one statement names. */
const KEYS_AT_ONCE = 500;

export function filesRepo(meta: MetaDb) {
  const { db } = meta;

  async function findById(id: string): Promise<StoredFile | null> {
    const row = await db.selectFrom('adminium_files').selectAll().where('id', '=', id).executeTakeFirst();
    return row ? decode(row) : null;
  }

  return {
    findById,

    async create(input: CreateFileInput, at: number = Date.now()): Promise<StoredFile> {
      const id = input.id ?? newId('file');
      const entity = input.entity == null ? null : recordRefSchema.parse(input.entity);
      const made = input.made == null ? null : fileMadeOf(input.made);
      if (input.made != null && made === null) throw new Error('A file\'s "made with AI" mark must name the service, the model and when.');
      const row = {
        id,
        storage: input.storage ?? 'local',
        storageKey: input.storageKey ?? id,
        filename: input.filename,
        mime: input.mime,
        sizeBytes: input.sizeBytes,
        sha256: input.sha256,
        kind: fileKindSchema.parse(input.kind),
        entity: entity === null ? null : packJson(entity),
        uploadedBy: input.uploadedBy ?? null,
        createdAt: at,
        deletedAt: null,
        destinationId: input.destinationId ?? null,
        attachedAt: input.attachedAt ?? null,
        scan: null,
        made: made === null ? null : packJson(made),
        leaving: null,
        ...entityColumns(
          entity === null
            ? null
            : { connectionId: entity.connectionId, table: entity.table, recordId: entity.label },
        ),
        // A file with a connection and no record. Written AFTER the
        // spread so it cannot overwrite a real entity's connection — the two
        // are mutually exclusive, and `entity` is the stronger claim.
        ...(entity === null && input.entityConnectionId != null
          ? { entityConnectionId: input.entityConnectionId }
          : {}),
      };
      await db.insertInto('adminium_files').values(row).execute();
      return decode(row as Selectable<AdminiumFilesTable>);
    },

    /** Keeps what the owner's scanner said of a file. */
    async setScan(id: string, scan: FileScanMark | null): Promise<void> {
      await db.updateTable('adminium_files').set({ scan }).where('id', '=', id).execute();
    },

    /**
     * Files kept "not scanned", after `afterId` in id order (the order they
     * were made), made before `before`: the rescan's worklist. Binned ones
     * too, since a file in the bin can be put back.
     */
    async listNotScanned(opts: { afterId: string | null; before: number; limit: number }): Promise<StoredFile[]> {
      let query = db.selectFrom('adminium_files').selectAll().where('scan', '=', 'not-scanned').where('createdAt', '<', opts.before);
      if (opts.afterId !== null) query = query.where('id', '>', opts.afterId);
      return (await query.orderBy('id', 'asc').limit(opts.limit).execute()).map(decode);
    },

    /** Of these files, those still kept "not scanned", in id order: what the rescan passed over and is still there. */
    async listStillNotScanned(ids: readonly string[]): Promise<StoredFile[]> {
      if (ids.length === 0) return [];
      return (await db.selectFrom('adminium_files').selectAll().where('id', 'in', [...ids]).where('scan', '=', 'not-scanned').orderBy('id', 'asc').execute()).map(decode);
    },

    /** Soft delete — bytes are removed by the storage GC, rows stay addressable. */
    async markDeleted(id: string, at: number = Date.now()): Promise<boolean> {
      // The file of an original the law still keeps goes with nothing: not with its row, nor by hand.
      const kind = await db.selectFrom('adminium_files').select('kind').where('id', '=', id).executeTakeFirst();
      if (kind?.kind === 'document' && (await documentsRepo(meta).keptFiles([id], at)).size > 0) return false;
      const res = await db
        .updateTable('adminium_files')
        .set({ deletedAt: at })
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /**
     * The sweep's bin: only while nothing has claimed the upload, judged in
     * the same statement that bins it. A save that attached it after the
     * sweep listed it wins, and the file stays.
     */
    async markDeletedIfUnattached(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_files')
        .set({ deletedAt: at })
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .where('attachedAt', 'is', null)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /** Rows already soft-deleted before `cutoff` — the storage GC's worklist. */
    async listDeletedBefore(cutoff: number, limit = 100): Promise<StoredFile[]> {
      const rows = await db
        .selectFrom('adminium_files')
        .selectAll()
        .where('deletedAt', 'is not', null)
        .where('deletedAt', '<', cutoff)
        .orderBy('deletedAt', 'asc')
        .limit(limit)
        .execute();
      return rows.map(decode);
    },

    /**
     * Trashed UPLOADS before `cutoff`, one id-keyset page after `afterId` — the
     * purge's worklist. `kinds` widens it to the other files a row holds as an
     * upload is held (a mail's file). The kind is asked in the query, so trashed exports at
     * the head never stand in front of the uploads; the keyset moves past a
     * file whose bytes could not be removed instead of listing it again.
     */
    async listTrashedUploadsBefore(cutoff: number, opts: { afterId?: string | undefined; limit?: number; kinds?: readonly FileKind[] | undefined } = {}): Promise<StoredFile[]> {
      let query = db
        .selectFrom('adminium_files')
        .selectAll()
        .where('kind', 'in', [...(opts.kinds ?? ['upload'])])
        .where('deletedAt', 'is not', null)
        .where('deletedAt', '<', cutoff);
      if (opts.afterId !== undefined) query = query.where('id', '>', opts.afterId);
      const rows = await query
        .orderBy('id', 'asc')
        .limit(opts.limit ?? 100)
        .execute();
      return rows.map(decode);
    },

    /**
     * A stranger's file becomes an ordinary upload (a guest's file a public
     * write named in an app's file column): kind `upload`, uploaded by
     * nobody. Only while it is a live `stranger` file. True when it changed.
     */
    async adoptStranger(id: string): Promise<boolean> {
      const res = await db
        .updateTable('adminium_files')
        .set({ kind: 'upload', uploadedBy: null })
        .where('id', '=', id)
        .where('kind', '=', 'stranger')
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /** Hard-delete a row (call only after the bytes are gone). */
    async purge(id: string): Promise<boolean> {
      const res = await db.deleteFrom('adminium_files').where('id', '=', id).executeTakeFirst();
      return affected(res.numDeletedRows) === 1;
    },

    // ── wave 0024 ───────────────────────────────────────────────────────────

    /**
     * Bind a file to a record. Writes BOTH forms — the full `RecordRef` json
     * (which carries the PK map and the label as of write time) and the three
     * denormalized lookup columns — because they answer different questions:
     * the json is what a UI renders, the columns are what a query finds.
     *
     * Idempotent on `attached_at`: re-attaching an already-attached file to the
     * same record keeps the original timestamp, so "when did this become the
     * invoice's PDF" survives a re-save of the record.
     *
     * A file in the bin is not attached (`null`), judged in the statement
     * itself: stamped, it would read as a record's while it waits to be
     * purged.
     */
    async attach(id: string, entity: RecordRef, at: number = Date.now()): Promise<StoredFile | null> {
      const ref = recordRefSchema.parse(entity);
      const current = await findById(id);
      if (current === null || current.deletedAt !== null) return null;
      const sameRecord =
        current.entityConnectionId === ref.connectionId &&
        current.entityTable === auditEntityKeyPart(ref.table) &&
        current.entityId === auditEntityKeyPart(ref.label);
      await db
        .updateTable('adminium_files')
        .set({
          entity: packJson(ref),
          attachedAt: sameRecord && current.attachedAt !== null ? current.attachedAt : at,
          ...entityColumns({ connectionId: ref.connectionId, table: ref.table, recordId: ref.label }),
        })
        .where('id', '=', id)
        .where('deletedAt', 'is', null)
        .execute();
      // Binned in between: the statement matched nothing, and the file stays the bin's.
      const after = await findById(id);
      return after === null || after.deletedAt !== null ? null : after;
    },

    /**
     * Unbind without deleting. The file becomes an unattached upload again —
     * which means the sweep's first half will collect it once it is older than
     * `files.unattachedHours`, exactly as if it had just been uploaded and
     * never used. That is deliberate: a detached file nobody re-attaches is
     * litter, and the alternative is a third state to reason about.
     */
    async detach(id: string): Promise<StoredFile | null> {
      await db
        .updateTable('adminium_files')
        .set({ entity: null, attachedAt: null, ...entityColumns(null) })
        .where('id', '=', id)
        .execute();
      return findById(id);
    },

    /** Every live file attached to one record — the Attachments panel's query. `null`: all of them (a delete's worklist). */
    async listByEntity(entity: FileEntityKeys, limit: number | null = 200): Promise<StoredFile[]> {
      const keys = entityColumns(entity);
      let query = db
        .selectFrom('adminium_files')
        .selectAll()
        .where('entityConnectionId', '=', keys.entityConnectionId)
        .where('entityTable', '=', keys.entityTable)
        .where('entityId', '=', keys.entityId)
        .where('deletedAt', 'is', null)
        .orderBy('createdAt', 'asc');
      if (limit !== null) query = query.limit(limit);
      // Compared exactly, as `search` does: another record whose key differs only in case is not this one.
      return (await query.execute()).map(decode).filter((file) => file.entityTable === keys.entityTable && file.entityId === keys.entityId);
    },

    /** Every live file attached to one of these records of a table, by the record's key. */
    async listByRecords(connectionId: string, table: string, recordIds: readonly string[]): Promise<Map<string, StoredFile[]>> {
      const out = new Map<string, StoredFile[]>();
      const wanted = new Map(recordIds.map((id) => [auditEntityKeyPart(id), id]));
      const keys = [...wanted.keys()];
      for (let at = 0; at < keys.length; at += KEYS_AT_ONCE) {
        const rows = await db
          .selectFrom('adminium_files')
          .selectAll()
          .where('entityConnectionId', '=', connectionId)
          .where('entityTable', '=', auditEntityKeyPart(table))
          .where('entityId', 'in', keys.slice(at, at + KEYS_AT_ONCE))
          .where('deletedAt', 'is', null)
          .execute();
        for (const file of rows.map(decode)) {
          const id = file.entityTable === auditEntityKeyPart(table) ? wanted.get(file.entityId ?? '') : undefined;
          if (id !== undefined) out.set(id, [...(out.get(id) ?? []), file]);
        }
      }
      return out;
    },

    /** The keys of the records of a table that live uploads are attached to, a page after `after`, in key order. */
    async recordKeysWithFiles(connectionId: string, table: string, after: string | null, limit: number): Promise<{ key: string; files: number }[]> {
      let query = db
        .selectFrom('adminium_files')
        .select((eb) => ['entityId', eb.fn.countAll<number>().as('files')])
        .where('entityConnectionId', '=', connectionId)
        .where('entityTable', '=', auditEntityKeyPart(table))
        .where('entityId', 'is not', null)
        .where('kind', '=', 'upload')
        .where('deletedAt', 'is', null)
        .where('leaving', 'is', null);
      if (after !== null) query = query.where('entityId', '>', after);
      return (await query.groupBy('entityId').orderBy('entityId').limit(limit).execute()).map((row) => ({ key: row.entityId!, files: Number(row.files) }));
    },

    /** Marks files that go with their row, or (`leaving` null) that stay after all: `column:<name>`, or `row`. */
    async setLeaving(ids: readonly string[], leaving: string | null): Promise<void> {
      for (let at = 0; at < ids.length; at += KEYS_AT_ONCE) await db.updateTable('adminium_files').set({ leaving }).where('id', 'in', ids.slice(at, at + KEYS_AT_ONCE)).execute();
    },

    /** Files marked as going that never went, a page after `afterId`: the server stopped in between. */
    async listLeaving(afterId: string | null, limit = 200): Promise<(StoredFile & { leaving: string })[]> {
      let query = db.selectFrom('adminium_files').selectAll().where('leaving', 'is not', null);
      if (afterId !== null) query = query.where('id', '>', afterId);
      return (await query.orderBy('id', 'asc').limit(limit).execute()).map((row) => ({ ...decode(row), leaving: row.leaving! }));
    },

    /** The bin for files that went with their row. Answers how many. */
    async binLeaving(ids: readonly string[], at: number = Date.now()): Promise<number> {
      let count = 0;
      for (let from = 0; from < ids.length; from += KEYS_AT_ONCE) {
        const some = ids.slice(from, from + KEYS_AT_ONCE);
        const res = await db.updateTable('adminium_files').set({ deletedAt: at, leaving: null }).where('id', 'in', some).where('deletedAt', 'is', null).executeTakeFirst();
        count += affected(res.numUpdatedRows);
        // One that was in the bin already: put back from there one day, it is no longer going.
        await db.updateTable('adminium_files').set({ leaving: null }).where('id', 'in', some).where('leaving', 'is not', null).execute();
      }
      return count;
    },

    /**
     * Uploads no record ever claimed, older than `cutoff` — the sweep's first
     * half. Scoped to `kind = 'upload'` because every other kind is a
     * system artifact with its own lifecycle: an export is attached to nothing
     * by design and its retention is the exports sweep's business.
     */
    async listUnattachedBefore(cutoff: number, limit = 100, afterId?: string): Promise<StoredFile[]> {
      let query = db
        .selectFrom('adminium_files')
        .selectAll()
        .where('kind', '=', 'upload')
        .where('attachedAt', 'is', null)
        .where('deletedAt', 'is', null)
        .where('createdAt', '<', cutoff);
      // An id keyset, so a file the sweep chose to leave is passed, never listed again.
      if (afterId !== undefined) query = query.where('id', '>', afterId);
      const rows = await query.orderBy('id', 'asc').limit(limit).execute();
      return rows.map(decode);
    },

    /**
     * One page of a destination's files, id-keyset ordered so the migrate job
     * resumes from where it was killed. `destinationId === null` reads
     * the implicit local destination, which is how "move everything off this
     * server's disk" is expressed.
     */
    async listByDestination(
      destinationId: string | null,
      // `| undefined` on each: under `exactOptionalPropertyTypes` a paging
      // caller naturally holds `lastRow?.id`, and forcing it to branch on the
      // first page buys nothing.
      opts: { after?: string | undefined; limit?: number | undefined; kinds?: readonly FileKind[] | undefined } = {},
    ): Promise<StoredFile[]> {
      let q = db.selectFrom('adminium_files').selectAll();
      q = destinationId === null ? q.where('destinationId', 'is', null) : q.where('destinationId', '=', destinationId);
      if (opts.after !== undefined) q = q.where('id', '>', opts.after);
      if (opts.kinds !== undefined && opts.kinds.length > 0) q = q.where('kind', 'in', [...opts.kinds]);
      const rows = await q
        .where('deletedAt', 'is', null)
        .orderBy('id', 'asc')
        .limit(opts.limit ?? 100)
        .execute();
      return rows.map(decode);
    },

    /**
     * Point a row at its new home — ONE update carrying both the destination
     * and the key, because a row that has been given the new destination but
     * still carries the old key names bytes that are not there. The migrate job
     * runs this only after the copy has landed and its sha256 has been verified.
     */
    async flipDestination(
      id: string,
      to: { destinationId: string | null; storageKey: string; storage: string },
    ): Promise<boolean> {
      const res = await db
        .updateTable('adminium_files')
        .set({ destinationId: to.destinationId, storageKey: to.storageKey, storage: to.storage })
        .where('id', '=', id)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /** Restore a trashed row — the Undo affordance; no token machinery. */
    async restore(id: string): Promise<StoredFile | null> {
      await db
        .updateTable('adminium_files')
        .set({ deletedAt: null })
        .where('id', '=', id)
        .where('deletedAt', 'is not', null)
        .execute();
      return findById(id);
    },

    /**
     * Files something took, of these kinds and made before `before`, by id: not
     * an upload still waiting, not one going with its row, nor one of the Files
     * page's library (of a database, and of no record). `among`: only these, of
     * any age and in the bin or not.
     */
    async listTaken(input: { kinds: readonly FileKind[]; before: number; afterId: string | null; limit: number; among?: readonly string[] | undefined }): Promise<StoredFile[]> {
      let q = db
        .selectFrom('adminium_files')
        .selectAll()
        .where('kind', 'in', [...input.kinds])
        // Only an upload waits to be taken; a logo or a page's picture is kept by the setting that names it.
        .where((eb) => eb.or([eb('attachedAt', 'is not', null), eb('kind', 'not in', ['upload', MAIL_FILE_KIND])]))
        .where('leaving', 'is', null)
        .where((eb) => eb.or([eb('entityTable', 'is not', null), eb('entityConnectionId', 'is', null)]));
      if (input.among === undefined) q = q.where('deletedAt', 'is', null).where('createdAt', '<', input.before);
      else if (input.among.length === 0) return [];
      else q = q.where('id', 'in', [...input.among]);
      if (input.afterId !== null) q = q.where('id', '>', input.afterId);
      return (await q.orderBy('id').limit(input.limit).execute()).map(decode);
    },

    /** Rename the DISPLAY name only — the storage key is never touched. */
    async rename(id: string, filename: string): Promise<StoredFile | null> {
      await db.updateTable('adminium_files').set({ filename }).where('id', '=', id).execute();
      return findById(id);
    },

    /**
     * Resolve a `key`-shaped reference. Scoped to LIVE rows because a trashed
     * file's key may legitimately be reused by a later upload to the same
     * destination, and answering with the dead one would hand back bytes that
     * are scheduled for deletion.
     */
    /**
     * A LIVE row holding these exact bytes, if any — the import path's
     * dedupe: a bundle re-imported twice must not leave two copies of every
     * attachment in the library.
     */
    async findBySha256(sha256: string): Promise<StoredFile | null> {
      const row = await db
        .selectFrom('adminium_files')
        .selectAll()
        .where('sha256', '=', sha256)
        .where('deletedAt', 'is', null)
        .orderBy('id', 'desc')
        .executeTakeFirst();
      return row ? decode(row) : null;
    },

    async findByStorageKey(storageKey: string): Promise<StoredFile | null> {
      const row = await db
        .selectFrom('adminium_files')
        .selectAll()
        .where('storageKey', '=', storageKey)
        .where('deletedAt', 'is', null)
        .orderBy('createdAt', 'desc')
        .executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /**
     * The Files page and the record panel's one query (37 Appendix C).
     *
     * `state` is the closed vocabulary the UI's preset rail offers rather than
     * independent booleans: `live`, `trash` and `unattached` are mutually
     * exclusive views of the same rows, and expressing them as flags would let
     * a caller ask for "trashed AND unattached", which is a question with two
     * defensible answers and therefore no answer. `library` is a part of
     * `live`: the uploads the workspace claimed (the Files page's own), which
     * no record holds.
     *
     * Keyset paging on `id`, which is a ULID and therefore already creation
     * ordered — the same convention every other list in this store uses.
     */
    async search(input: {
      state?: 'live' | 'trash' | 'unattached' | 'library';
      kinds?: readonly FileKind[];
      q?: string;
      kind?: FileKind;
      entityConnectionId?: string;
      /** Files of a record in any of these databases (a workspace's). Empty matches nothing. */
      entityConnectionIds?: readonly string[];
      entityTable?: string;
      entityId?: string;
      destinationId?: string | null;
      mime?: string;
      /** Any of these types (`image/png`, …): a column's or a picker's kinds. Empty matches nothing. */
      mimes?: readonly string[];
      uploadedBy?: string | undefined;
      /** Created at or after this epoch-ms instant — the Recent preset. */
      since?: number;
      limit?: number;
      cursor?: string;
    }): Promise<{ rows: StoredFile[]; nextCursor: string | null }> {
      const limit = input.limit ?? 50;
      let q = db.selectFrom('adminium_files').selectAll();

      switch (input.state ?? 'live') {
        case 'trash':
          q = q.where('deletedAt', 'is not', null);
          break;
        case 'unattached':
          q = q.where('deletedAt', 'is', null).where('attachedAt', 'is', null);
          break;
        case 'library':
          q = q.where('deletedAt', 'is', null).where('attachedAt', 'is not', null).where('entityTable', 'is', null);
          break;
        default:
          q = q.where('deletedAt', 'is', null);
      }
      if (input.kinds !== undefined && input.kinds.length > 0) q = q.where('kind', 'in', [...input.kinds]);
      if (input.kind !== undefined) q = q.where('kind', '=', input.kind);
      if (input.q !== undefined && input.q !== '') {
        // A LIKE on the display name. Deliberately not a full-text index: the
        // corpus is filenames, and every dialect spells FTS differently.
        //
        // The mark is named in the query (see `escapeLikeBang`), which is why
        // this is raw SQL: `50%.pdf` finds that file, not every one.
        q = q.where(sql<boolean>`${sql.ref('filename')} like ${`%${escapeLikeBang(input.q)}%`} escape '!'`);
      }
      if (input.entityConnectionId !== undefined) q = q.where('entityConnectionId', '=', input.entityConnectionId);
      if (input.entityConnectionIds !== undefined) {
        // Narrowed in the query, before the page is cut: a page is never short for rows of other databases.
        if (input.entityConnectionIds.length === 0) return { rows: [], nextCursor: null };
        q = q.where('entityConnectionId', 'in', [...input.entityConnectionIds]);
      }
      if (input.entityTable !== undefined) q = q.where('entityTable', '=', auditEntityKeyPart(input.entityTable));
      if (input.entityId !== undefined) q = q.where('entityId', '=', auditEntityKeyPart(input.entityId));
      if (input.destinationId !== undefined) {
        q =
          input.destinationId === null
            ? q.where('destinationId', 'is', null)
            : q.where('destinationId', '=', input.destinationId);
      }
      if (input.mime !== undefined) q = q.where('mime', '=', input.mime);
      if (input.mimes !== undefined) {
        if (input.mimes.length === 0) return { rows: [], nextCursor: null };
        q = q.where('mime', 'in', [...input.mimes]);
      }
      if (input.uploadedBy !== undefined) q = q.where('uploadedBy', '=', input.uploadedBy);
      if (input.since !== undefined) q = q.where('createdAt', '>=', input.since);
      if (input.cursor !== undefined && input.cursor !== '') q = q.where('id', '<', input.cursor);

      // One more than asked, so "is there another page" needs no count.
      const rows = await q.orderBy('id', 'desc').limit(limit + 1).execute();
      const page = rows.slice(0, limit).map(decode);
      // A record's keys compared exactly: a MySQL meta store's collation folds case (`SKU-a` is `SKU-A`).
      const exact = page.filter(
        (file) =>
          (input.entityTable === undefined || file.entityTable === auditEntityKeyPart(input.entityTable)) &&
          (input.entityId === undefined || file.entityId === auditEntityKeyPart(input.entityId)),
      );
      return { rows: exact, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
    },

    /**
     * Bytes and row count per destination, for the usage strip.
     * `destinationId` is nullable in the result and NULL means this server's
     * disk. Counts LIVE rows only: trashed bytes are still on the disk but they
     * are not what the operator is being asked to reason about.
     */
    async usageByDestination(): Promise<{ destinationId: string | null; files: number; bytes: number }[]> {
      const rows = await db
        .selectFrom('adminium_files')
        .select((eb) => [
          'destinationId',
          eb.fn.countAll<number | string | bigint>().as('files'),
          eb.fn.sum<number | string | bigint | null>('sizeBytes').as('bytes'),
        ])
        .where('deletedAt', 'is', null)
        .groupBy('destinationId')
        .execute();
      return rows.map((row) => ({
        destinationId: row.destinationId,
        files: Number(row.files),
        bytes: Number(row.bytes ?? 0),
      }));
    },
  };
}

export type FilesRepo = ReturnType<typeof filesRepo>;
