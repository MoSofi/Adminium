// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE FILES A CUSTOMER SENDS WITH THE WEB FORM, OR A REPLY FROM THE PORTAL.
 *
 * A guest chose every byte, as a mail's sender did, so each file is judged
 * as a mail's file is (`email/inbound/attachments/store.ts`):
 *
 *  1. TAKEN by `POST /public/desk/files` through the engine's one door for a
 *     stranger's file (`public-uploads/store.ts`): the address's daily files
 *     and bytes, the app columns' share of the space, the kind told by the
 *     bytes ({@link DESK_WEB_FILE_TYPES}, the mail's own list, narrowed by
 *     the files column's `accept`), a picture written again without what the
 *     camera wrote, the owner's malware scanner (what it finds is not kept),
 *     and at most {@link DESK_WEB_FILE_MAX_BYTES} each. It waits a day for the
 *     write that names it.
 *  2. HELD ({@link DeskWebFiles.hold}) by the form's or the reply's write,
 *     before its transaction: each must be one taken for this desk's files,
 *     still waiting, and at most {@link DESK_WEB_FILES_MOST} in one message,
 *     or none is held and the write is refused.
 *  3. ADOPTED once the write commits: each file becomes the files row's own,
 *     as a guest's file for an app's column does, and goes with that row. A
 *     write that does not stand lets its holds go; a stop between the commit
 *     and the adoption is finished by the column uploads' recovery pass, which
 *     finds the row naming the file.
 *
 * What may be shown: as for a mail's, only a picture the server wrote again,
 * when no scanner refused to answer for it. Everything else is a download.
 */
import { filesRepo, publicUploadsRepo, type MetaDb, type PublicUpload, type RecordRef } from '@adminium/meta';

import type { MailFile } from '../email/inbound/attachments/store.js';
import { MAIL_FILE_MAX_BYTES, MAIL_FILE_TYPES, MAIL_FILES_MAX, MAIL_PREVIEW_TYPES } from '../email/inbound/attachments/store.js';
import type { SniffTypeKey } from '../files/sniff.js';
import { columnUploadKey, isUploadId } from '../public-uploads/columns.js';
import { COLUMN_UPLOAD_KIND, COLUMN_UPLOAD_TTL_MS } from '../public-uploads/store.js';

/** The files a customer may send: what a mail to the desk may bring. */
export const DESK_WEB_FILE_TYPES: readonly SniffTypeKey[] = MAIL_FILE_TYPES;
/** The largest one: a mail's file's cap. */
export const DESK_WEB_FILE_MAX_BYTES = MAIL_FILE_MAX_BYTES;
/** At most this many with one message, as with one mail. */
export const DESK_WEB_FILES_MOST = MAIL_FILES_MAX;
/** The column of the desk's files table a file is named in. */
export const DESK_FILE_COLUMN = 'file_id';

/** What a desk file is taken for: the binding of a stranger's file for the desk's files column. */
export function deskFileBinding(connectionId: string, filesTableId: string): { kind: string; key: string } {
  return { kind: COLUMN_UPLOAD_KIND, key: columnUploadKey(connectionId, filesTableId, DESK_FILE_COLUMN) };
}

/** The types a desk takes, narrowed by the files column's own `accept` when it has one. */
export function deskWebFileTypes(accept: readonly string[] | undefined): SniffTypeKey[] {
  return DESK_WEB_FILE_TYPES.filter((type) => accept === undefined || accept.includes(type));
}

/** Files held for one write: what the files rows name, and how it ends. */
export interface DeskHeldWebFiles {
  /** As a mail's files are handed to the intake: the rows to write. */
  files: MailFile[];
  /** The write committed: each file a row names becomes that row's; any other is let go. Never throws. */
  adopt(rows: readonly { fileId: string; record: RecordRef }[]): Promise<void>;
  /** The write did not stand: every hold let go. Never throws. */
  release(): Promise<void>;
}

export interface DeskWebFiles {
  /**
   * Hold the uploads one message names for the desk's files table: all of
   * them, or null (none held) when any is not one taken for it and waiting,
   * or there are too many.
   */
  hold(input: { connectionId: string; filesTableId: string; ids: readonly string[] }): Promise<DeskHeldWebFiles | null>;
}

/** Nothing named, nothing held. */
const NOTHING: DeskHeldWebFiles = { files: [], adopt: async () => undefined, release: async () => undefined };

export function createDeskWebFiles(deps: { meta: MetaDb; log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined; now?: (() => number) | undefined }): DeskWebFiles {
  const now = deps.now ?? Date.now;
  const uploads = publicUploadsRepo(deps.meta);
  const files = filesRepo(deps.meta);
  const warn = (fields: Record<string, unknown>, message: string): void => deps.log?.warn(fields, message);

  async function letGo(held: readonly PublicUpload[]): Promise<void> {
    if (held.length === 0) return;
    try {
      await uploads.release(
        held.map((upload) => ({ id: upload.id, expiresAt: upload.createdAt + COLUMN_UPLOAD_TTL_MS })),
        COLUMN_UPLOAD_KIND,
      );
    } catch (error) {
      warn({ err: error, uploads: held.map((upload) => upload.id) }, 'desk files: a hold could not be let go');
    }
  }

  return {
    async hold({ connectionId, filesTableId, ids }) {
      if (ids.length === 0) return NOTHING;
      if (ids.length > DESK_WEB_FILES_MOST || new Set(ids).size !== ids.length || !ids.every(isUploadId)) return null;
      const at = now();
      const binding = deskFileBinding(connectionId, filesTableId);
      const found = new Map((await uploads.findMany(ids)).map((upload) => [upload.id, upload]));
      const named: PublicUpload[] = [];
      for (const id of ids) {
        const upload = found.get(id);
        // Taken for this desk's files, still waiting, within its day, of a type a mail may bring: whose, and why not, are said alike.
        if (
          upload === undefined ||
          upload.binding.kind !== binding.kind ||
          upload.binding.key !== binding.key ||
          upload.attachedAt !== null ||
          upload.removedAt !== null ||
          upload.fileId === null ||
          (upload.expiresAt ?? 0) <= at ||
          !(DESK_WEB_FILE_TYPES as readonly string[]).includes(upload.kind) ||
          upload.size > DESK_WEB_FILE_MAX_BYTES
        ) {
          return null;
        }
        named.push(upload);
      }
      // The scanner's word, as the store kept it on each file: no word, no scanner.
      const marks = new Map<string, MailFile['scan']>();
      for (const upload of named) {
        const file = await files.findById(upload.fileId!);
        if (file === null || file.deletedAt !== null || file.kind !== 'stranger') return null;
        marks.set(upload.id, file.scan ?? 'none');
      }
      if (!(await uploads.hold(ids, binding, { connectionId, table: filesTableId, key: '' }, at))) return null;
      const byFile = new Map(named.map((upload) => [upload.fileId!, upload]));
      return {
        files: named.map((upload, part): MailFile => {
          const type = upload.kind as SniffTypeKey;
          const scan = marks.get(upload.id) ?? 'none';
          return {
            id: upload.id,
            part,
            fileId: upload.fileId,
            name: upload.name ?? 'file',
            size: upload.size,
            type,
            state: 'held',
            refused: null,
            scan,
            scanName: null,
            preview: MAIL_PREVIEW_TYPES.has(type) && (scan === 'clean' || scan === 'none'),
            related: false,
          };
        }),
        release: () => letGo(named),
        async adopt(written) {
          const unclaimed: PublicUpload[] = [];
          for (const [fileId, upload] of byFile) {
            const row = written.find((one) => one.fileId === fileId);
            if (row === undefined) {
              unclaimed.push(upload);
              continue;
            }
            try {
              const stamp = now();
              // Bytes stay where they are: the file row becomes an upload, attached to its files row as a staff upload is.
              await files.adoptStranger(fileId);
              const attached = await files.attach(fileId, row.record, stamp);
              if (attached === null || attached.kind !== 'upload') {
                warn({ upload: upload.id }, 'desk files: a held file could not be made its row’s');
                continue;
              }
              await uploads.adopt(upload.id, COLUMN_UPLOAD_KIND, { connectionId: row.record.connectionId, table: row.record.table, key: row.record.label }, stamp);
            } catch (error) {
              // Left held: the recovery pass finds the row that names it.
              warn({ err: error, upload: upload.id }, 'desk files: a held file could not be made its row’s yet');
            }
          }
          await letGo(unclaimed);
        },
      };
    },
  };
}
