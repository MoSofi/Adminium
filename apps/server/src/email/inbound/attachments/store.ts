// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE FILES THAT COME WITH A MAIL: kept as they arrive, waiting for the app
 * that reads the mail to take them, removed with the mail when none does.
 *
 * A stranger chose every byte of a mail, so nothing in it is trusted:
 *
 *  1. TAKEN ({@link MailFiles.take}), from the reading's parts, in their order,
 *     by the handler that acts on a mail (`../reader/reader.ts` hands it the
 *     parts' bytes). A delivery or feedback report keeps no file. A picture
 *     inside the mail's own HTML smaller than {@link MAIL_INLINE_MIN_BYTES} is
 *     a logo or a spacer, not something sent, and is passed over. Every other
 *     part is a row of its own, kept or refused with its reason:
 *       - at most {@link MAIL_FILES_MAX} kept, each at most
 *         {@link MAIL_FILE_MAX_BYTES} and never past the install's own
 *         `files.maxBytes`;
 *       - handed to the scanner, when the owner set one up
 *         (`files/scanner.ts`): what it finds is not kept;
 *       - through the engine's one upload path (`files/store.ts`
 *         `putUpload`): the kind told by its bytes, never its name or the type
 *         the mail gave ({@link MAIL_FILE_TYPES}); a picture written again
 *         without what the camera wrote beside it. Kept under a random key,
 *         outside any web path, as a file of kind `mail`.
 *     The mail's whole text, when the stored text was cut, is kept the same
 *     way as part -1 (`message.txt`). Reading a mail again keeps nothing
 *     twice: each part has one row.
 *  2. HELD ({@link MailFiles.hold}) by the write that names the files in an
 *     app's row, before that write's own transaction: each must be waiting,
 *     of this mail, and not past its time, or none is held.
 *  3. ADOPTED once the write commits ({@link HeldMailFiles.adopt}): each file
 *     is attached to the row that names it, exactly as a staff upload is, and
 *     from then on goes with that row (its bin, its erasure). It stays of kind
 *     `mail`, so no other row can be made to take it.
 *  A write that does not stand releases its holds. A process that stops
 *  between the commit and the adoption leaves a hold, which
 *  {@link MailFiles.recover} finishes: adopted where the row names the file,
 *  let go where none does.
 *
 * WHAT MAY BE SHOWN: only a picture the server read and wrote again (PNG,
 * JPEG, WebP, GIF), and only when no scanner refused to answer for it. Every
 * other file, a PDF included, is a download ({@link MailFiles.servedAs}).
 *
 * REMOVED: a file no app took goes when the mail's own keep ends
 * ({@link MAIL_FILE_WAIT_MS}), and at once when its sender is erased
 * ({@link MailFiles.eraseEvents}). Bytes first, then the file row, then this
 * row says so: a crash in between leaves a row naming nothing, never bytes
 * that nothing names.
 */
import { Readable } from 'node:stream';

import { MAIL_FILE_KIND, filesRepo, settingsRepo, type MetaDb, type RecordRef } from '@adminium/meta';

import { NO_SCANNER, scanState, type FileScanner, type ScanState } from '../../../files/scanner.js';
import { type SniffTypeKey } from '../../../files/sniff.js';
import { SpoolTooLargeError } from '../../../files/spool.js';
import { UnsupportedFileTypeError, type FileStore } from '../../../files/store.js';
import { INBOUND_DEFAULT_RETAIN_MS } from '../../../inbound/index.js';
import { cleanUploadName } from '../../../public-uploads/store.js';
import { OffByOperatorError } from '../../../trial/refuse.js';
import type { MailEventRef, MailPartBytes } from '../reader/reader.js';
import type { MailReading } from '../reader/read.js';
import { mailFilesRepo, type MailFileOwner, type MailFileRefusal, type MailFileRow } from './repo.js';

const KIB = 1024;
const MIB = 1024 * KIB;

/** Files one mail may keep. Past this each is refused (`too-many`). */
export const MAIL_FILES_MAX = 20;
/** The largest file kept from a mail: a mail itself is read up to 25 MB. */
export const MAIL_FILE_MAX_BYTES = 20 * MIB;
/** A picture inside the mail's HTML smaller than this is a logo or a spacer, and is passed over. */
export const MAIL_INLINE_MIN_BYTES = 8 * KIB;
/** How long a file no app took waits: as long as the mail it came with is kept. */
export const MAIL_FILE_WAIT_MS = INBOUND_DEFAULT_RETAIN_MS;
/** How old a hold is before the recovery pass asks whether its write committed. */
export const MAIL_FILE_HOLD_RECOVER_MS = 15 * 60_000;
/** How long a refused or removed part's row says so, from when it was refused or removed. */
export const MAIL_FILE_SETTLED_KEEP_MS = INBOUND_DEFAULT_RETAIN_MS;
/** The part the mail's whole text is kept as. */
export const MAIL_FULL_TEXT_PART = -1;
/** The name the mail's whole text is kept under. */
export const MAIL_FULL_TEXT_NAME = 'message.txt';

/**
 * What a file from a mail may be, by its bytes: pictures, documents, text,
 * archives and short clips a customer sends. HEIC is kept (an iPhone's photo)
 * and handed back as a download, as are TIFF and every document. SVG is not
 * kept at all: it is a document that can carry script. Nor are models and
 * fonts, which customers do not send.
 */
export const MAIL_FILE_TYPES: readonly SniffTypeKey[] = ['jpeg', 'png', 'gif', 'webp', 'heic', 'tiff', 'pdf', 'text', 'csv', 'office', 'zip', 'mp4', 'webm', 'mp3', 'wav', 'ogg'];
/** What may be shown on a page: the pictures the server reads and writes again. */
export const MAIL_PREVIEW_TYPES: ReadonlySet<SniffTypeKey> = new Set(['jpeg', 'png', 'gif', 'webp']);

/** The parts a report carries, which are never a file anybody sent. */
const REPORT_PARTS: ReadonlySet<string> = new Set(['message/delivery-status', 'message/global-delivery-status', 'message/feedback-report', 'text/rfc822-headers', 'message/global-headers', 'message/disposition-notification']);
const PICTURE_TYPES = /^image\//i;

/** A file of a mail, as the app that reads the mail is told it. */
export interface MailFile {
  id: string;
  /** Its place among the mail's parts; -1 for the mail's whole text. */
  part: number;
  /** The file an app's row names; null when it was refused or is removed. */
  fileId: string | null;
  name: string;
  size: number;
  /** What its bytes are. */
  type: SniffTypeKey | null;
  state: MailFileRow['state'];
  refused: MailFileRefusal | null;
  scan: ScanState;
  /** What the scanner found, in its words. */
  scanName: string | null;
  /** Whether it may be shown on a page. Everything else is a download. */
  preview: boolean;
  /** It was a picture inside the mail's own HTML. */
  related: boolean;
}

export interface MailFilesTaken {
  /** Every part looked at, kept or refused, in part order. */
  files: MailFile[];
  /** Small pictures inside the mail's HTML, passed over. */
  passedOver: number;
}

/** How a mail's file is served: shown on a page, or only downloaded. */
export type MailFileServed = 'preview' | 'download';

/** Files held for one write: what it may name, and how it ends. */
export interface HeldMailFiles {
  files: MailFile[];
  /** What the desk write that names them passes as its `held` (`crud/write-context.ts`): each file, with the table (by id) and column it is held for. */
  named: ReadonlyMap<string, { table: string; column: string }>;
  /** The write committed: each file the rows named becomes that row's; any other is let go. Never throws. */
  adopt(rows: readonly { fileId: string; record: RecordRef }[]): Promise<void>;
  /** The write did not stand: every hold let go. Never throws. */
  release(): Promise<void>;
}

export interface MailFilesDeps {
  meta: MetaDb;
  storage: Pick<FileStore, 'putUpload' | 'remove'>;
  scanner?: FileScanner | undefined;
  /**
   * For the recovery pass: the record of the one row of `owner`'s table whose
   * `owner.column` names `fileId`, null when none does (`files/row-naming.ts`);
   * a throw when it cannot be read now, asked again on the next pass. Without
   * it, a hold left behind is let go.
   */
  rowNaming?: ((owner: Omit<MailFileOwner, 'key'>, fileId: string) => Promise<RecordRef | null>) | undefined;
  log?: { warn: (fields: Record<string, unknown>, message: string) => void } | undefined;
  now?: () => number;
}

function viewOf(row: MailFileRow): MailFile {
  return {
    id: row.id,
    part: row.part,
    fileId: row.fileId,
    name: row.name,
    size: row.size,
    type: row.type,
    state: row.state,
    refused: row.refused,
    scan: row.scan,
    scanName: row.scanName,
    preview: row.preview,
    related: row.related,
  };
}

/** A name with the kind its bytes are on the end, when it has none. */
function namedAs(name: string, ext: string): string {
  return /\.[A-Za-z0-9]{1,8}$/.test(name) ? name : `${name}.${ext}`;
}

export function createMailFiles(deps: MailFilesDeps) {
  const { meta, storage } = deps;
  const now = deps.now ?? Date.now;
  const scanner = deps.scanner ?? NO_SCANNER;
  const repo = mailFilesRepo(meta);
  const files = filesRepo(meta);
  const settings = settingsRepo(meta);
  const warn = (fields: Record<string, unknown>, message: string): void => deps.log?.warn(fields, message);

  /** A file's bytes, then its file row. False when the bytes would not go (tried again on the next pass). */
  async function dropFile(fileId: string | null): Promise<boolean> {
    if (fileId === null) return true;
    try {
      const file = await files.findById(fileId);
      if (file !== null) {
        await storage.remove(file);
        await files.purge(file.id);
      }
      return true;
    } catch (error) {
      warn({ err: error, fileId }, 'mail files: a file’s bytes could not be removed');
      return false;
    }
  }

  /** Bytes, file row, then the row says removed. */
  async function removeOne(row: MailFileRow): Promise<boolean> {
    if (!(await dropFile(row.fileId))) return false;
    return repo.markRemoved(row.id, now() + MAIL_FILE_SETTLED_KEEP_MS);
  }

  /** One part kept or refused: its row. A part already there is answered as it is. */
  async function keepOne(event: MailEventRef, input: { part: number; name: string; bytes: Uint8Array | null; related: boolean; allowed: readonly SniffTypeKey[]; maxBytes: number; at: number }): Promise<MailFileRow> {
    const there = await repo.byPart(event.id, input.part);
    if (there !== null) return there;
    const refuse = async (refused: MailFileRefusal, extra: { scan?: ScanState; scanName?: string | null; type?: SniffTypeKey | null } = {}): Promise<MailFileRow> =>
      (
        await repo.insert(
          {
            eventId: event.id,
            part: input.part,
            fileId: null,
            name: input.name,
            size: input.bytes?.byteLength ?? 0,
            type: extra.type ?? null,
            state: 'refused',
            refused,
            scan: extra.scan ?? 'none',
            scanName: extra.scanName ?? null,
            preview: false,
            related: input.related,
            expiresAt: input.at + MAIL_FILE_SETTLED_KEEP_MS,
          },
          input.at,
        )
      ).row;
    if (input.bytes === null) return refuse('unreadable');
    if (input.bytes.byteLength > input.maxBytes) return refuse('too-big');

    const scanned = await scanState(scanner, { bytes: input.bytes, name: input.name });
    if (scanned.state === 'found') return refuse('found', { scan: 'found', scanName: scanned.name });

    let put;
    try {
      put = await storage.putUpload({
        kind: MAIL_FILE_KIND,
        filename: input.name,
        source: Readable.from([Buffer.from(input.bytes.buffer, input.bytes.byteOffset, input.bytes.byteLength)]),
        maxBytes: input.maxBytes,
        allowedTypes: input.allowed,
        uploadedBy: null,
        clean: true,
        at: input.at,
      });
    } catch (error) {
      if (error instanceof SpoolTooLargeError) return refuse('too-big', { scan: scanned.state });
      // A picture that cannot be read as one is `unreadable`; every other refusal of the gate is its kind.
      if (error instanceof UnsupportedFileTypeError) return refuse(/cannot be read/.test(error.message) ? 'unreadable' : 'kind', { scan: scanned.state });
      if (error instanceof OffByOperatorError) return refuse('no-room', { scan: scanned.state });
      // The store could not be written now: the mail is tried again.
      throw error;
    }
    const type = put.sniffed.key;
    const name = namedAs(input.name, put.sniffed.ext);
    if (name !== put.file.filename) await files.rename(put.file.id, name);
    // The scanner's word on the file itself too, so every door that serves it keeps an unscanned one a download.
    if (scanned.state === 'clean' || scanned.state === 'not-scanned') await files.setScan(put.file.id, scanned.state);
    const preview = MAIL_PREVIEW_TYPES.has(type) && (scanned.state === 'clean' || scanned.state === 'none');
    let made: { row: MailFileRow; made: boolean };
    try {
      made = await repo.insert(
        { eventId: event.id, part: input.part, fileId: put.file.id, name, size: put.file.sizeBytes, type, state: 'waiting', refused: null, scan: scanned.state, scanName: null, preview, related: input.related, expiresAt: input.at + MAIL_FILE_WAIT_MS },
        input.at,
      );
    } catch (error) {
      await dropFile(put.file.id);
      throw error;
    }
    // Another read of the same mail kept it first: this copy goes.
    if (!made.made) await dropFile(put.file.id);
    return made.row;
  }

  /** Let these holds go. Never throws. */
  async function letGo(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      await repo.release(ids);
    } catch (error) {
      warn({ err: error, files: ids }, 'mail files: a hold could not be let go');
    }
  }

  /** One held file becomes the row's: the file row attached as a staff upload is, then this row. */
  async function adoptOne(row: MailFileRow, record: RecordRef, column: string): Promise<boolean> {
    if (row.fileId === null) return false;
    const at = now();
    const attached = await files.attach(row.fileId, record, at);
    if (attached === null || attached.kind !== MAIL_FILE_KIND) return false;
    return repo.attach(row.id, { connectionId: record.connectionId, table: record.table, column, key: record.label }, at);
  }

  return {
    /** What one mail's parts became, read again: what was taken, and nothing new. */
    async of(eventId: string): Promise<MailFile[]> {
      return (await repo.ofEvent(eventId)).map(viewOf);
    },

    /**
     * Keeps the files of one mail (see the header). Safe to run twice: a part
     * already looked at is answered as it was. Throws only when the store
     * cannot be written now, so the mail is tried again.
     */
    async take(input: { event: MailEventRef; reading: MailReading; parts: MailPartBytes }): Promise<MailFilesTaken> {
      const { event, reading, parts } = input;
      if (reading.kind !== 'message') return { files: [], passedOver: 0 };
      const at = now();
      const maxBytes = Math.min(MAIL_FILE_MAX_BYTES, await settings.get('files.maxBytes'));
      const out: MailFileRow[] = [];
      let kept = 0;
      let passedOver = 0;
      for (const part of [...reading.parts].sort((a, b) => a.index - b.index)) {
        if (REPORT_PARTS.has(part.mimeType.toLowerCase())) continue;
        if (part.related && PICTURE_TYPES.test(part.mimeType) && part.size < MAIL_INLINE_MIN_BYTES) {
          passedOver += 1;
          continue;
        }
        const name = cleanUploadName(part.filename ?? `attachment-${String(part.index + 1)}`);
        let row: MailFileRow;
        if (kept >= MAIL_FILES_MAX) {
          const there = await repo.byPart(event.id, part.index);
          row =
            there ??
            (
              await repo.insert(
                { eventId: event.id, part: part.index, fileId: null, name, size: part.size, type: null, state: 'refused', refused: 'too-many', scan: 'none', scanName: null, preview: false, related: part.related, expiresAt: at + MAIL_FILE_SETTLED_KEEP_MS },
                at,
              )
            ).row;
        } else {
          row = await keepOne(event, { part: part.index, name, bytes: parts.bytesOf(part.index), related: part.related, allowed: MAIL_FILE_TYPES, maxBytes, at });
        }
        if (row.fileId !== null || row.state === 'attached' || row.state === 'held' || row.state === 'waiting') kept += 1;
        out.push(row);
      }
      // The whole text, when the stored text had to stop: one click away, never in a row.
      if (reading.text.storedCut && reading.text.full !== '') {
        const bytes = new TextEncoder().encode(reading.text.full);
        out.push(await keepOne(event, { part: MAIL_FULL_TEXT_PART, name: MAIL_FULL_TEXT_NAME, bytes, related: false, allowed: ['text'], maxBytes: Math.max(maxBytes, bytes.byteLength), at }));
      }
      return { files: out.map(viewOf), passedOver };
    },

    /**
     * Holds the waiting files of one mail for a write into `owner`'s column
     * (`fileIds`, or every waiting one of the mail). Null when any is not
     * there to hold: none is held then, and the write must not name them.
     * `owner.table` is the table by id, as the write knows it.
     */
    async hold(input: { eventId: string; owner: Omit<MailFileOwner, 'key'>; fileIds?: readonly string[] | undefined }): Promise<HeldMailFiles | null> {
      const mine = (await repo.ofEvent(input.eventId)).filter((row) => row.fileId !== null);
      const wanted = input.fileIds === undefined ? mine.filter((row) => row.state === 'waiting') : input.fileIds.map((fileId) => mine.find((row) => row.fileId === fileId));
      if (wanted.some((row) => row === undefined || row.state !== 'waiting')) return null;
      const rows = wanted as MailFileRow[];
      if (!(await repo.hold(rows.map((row) => row.id), { ...input.owner, key: '' }, now()))) return null;
      const ids = rows.map((row) => row.id);
      return {
        files: rows.map((row) => ({ ...viewOf(row), state: 'held' })),
        named: new Map(rows.map((row) => [row.fileId!, { table: input.owner.table, column: input.owner.column }])),
        release: () => letGo(ids),
        async adopt(written) {
          const unclaimed: string[] = [];
          for (const row of rows) {
            const named = written.find((one) => one.fileId === row.fileId);
            if (named === undefined) {
              unclaimed.push(row.id);
              continue;
            }
            try {
              if (!(await adoptOne(row, named.record, input.owner.column))) warn({ file: row.id }, 'mail files: a held file could not be made its row’s');
            } catch (error) {
              // Left held: the recovery pass finds the row that names it.
              warn({ err: error, file: row.id }, 'mail files: a held file could not be made its row’s yet');
            }
          }
          await letGo(unclaimed);
        },
      };
    },

    /**
     * A held mail's waiting files kept as long as it is held, rather than gone
     * with the mail's keep (35 days): whoever releases it later still finds
     * them. Its release adopts them, a block lets them go. Never throws.
     */
    async keepWhileHeld(eventId: string): Promise<void> {
      try {
        await repo.keepWaiting(eventId);
      } catch (error) {
        warn({ err: error, event: eventId }, 'mail files: a held mail’s files could not be kept with it');
      }
    },

    /**
     * How a stored file of kind `mail` is served: `preview` (shown on a page)
     * only for a checked picture, `download` for every other file, and null
     * while no app row has made it its own, or for a file this store does not
     * know: then it is not served at all.
     */
    async servedAs(fileId: string): Promise<MailFileServed | null> {
      const row = await repo.byFile(fileId);
      if (row === null || row.state !== 'attached') return null;
      return row.preview ? 'preview' : 'download';
    },

    /** Holds a stopped write left: adopted where the row names the file, let go where none does. */
    async recover(): Promise<{ adopted: number; released: number }> {
      const out = { adopted: 0, released: 0 };
      for (const row of await repo.heldBefore(now() - MAIL_FILE_HOLD_RECOVER_MS, 100)) {
        try {
          if (row.owner === null || row.fileId === null || deps.rowNaming === undefined) {
            await letGo([row.id]);
            out.released += 1;
            continue;
          }
          const record = await deps.rowNaming({ connectionId: row.owner.connectionId, table: row.owner.table, column: row.owner.column }, row.fileId);
          if (record !== null && (await adoptOne(row, record, row.owner.column))) {
            out.adopted += 1;
            continue;
          }
          await letGo([row.id]);
          out.released += 1;
        } catch (error) {
          warn({ err: error, file: row.id }, 'mail files: a hold could not be recovered');
        }
      }
      return out;
    },

    /** Files no app took, past their time, and the rows nothing is left to say about. */
    async sweep(): Promise<{ removed: number; dropped: number; gone: number }> {
      const at = now();
      let removed = 0;
      for (;;) {
        const due = await repo.waitingBefore(at, 100);
        let moved = 0;
        for (const row of due) {
          if (await removeOne(row)) {
            removed += 1;
            moved += 1;
          }
        }
        if (due.length < 100 || moved === 0) break;
      }
      const gone = await repo.markGoneFiles(500, at + MAIL_FILE_SETTLED_KEEP_MS);
      const dropped = await repo.dropSettledBefore(at);
      return { removed, dropped, gone };
    },

    /**
     * The files of these mails that no app holds, removed now: what erasing
     * their sender does. A file an app's row took goes with that row.
     */
    async eraseEvents(eventIds: readonly string[]): Promise<number> {
      let count = 0;
      for (const row of await repo.ofEvents(eventIds, ['waiting', 'held'])) if (await removeOne(row)) count += 1;
      return count;
    },
  };
}

export type MailFiles = ReturnType<typeof createMailFiles>;
