// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A file a signed-in person downloads through the row that names it:
 * `GET /public/files/:ref/:rowId/:column`.
 *
 * ── BY THE ROW, NEVER BY THE FILE ──────────────────────────────────────────
 * A file's own record says which row it belongs to, and that moves: the last
 * row that named it takes it over. So authority never comes from the file.
 * The row is read through the resource's whole scope — its claim, its
 * conditions, its parent chain — and the file served is the one THAT column of
 * THAT row names, by Adminium's own file id. A column holding a URL, a bucket
 * key or anything else serves nothing: what it points at is not Adminium's to
 * hand out as the person's own.
 *
 * ── HOW IT IS SENT ─────────────────────────────────────────────────────────
 * Streamed from this server, never redirected, with the headers a file
 * opened on the portal's own origin needs: a sandboxing CSP (a hostile PDF or
 * image runs no script there), `nosniff`, `private` caching, and no referrer.
 * Only the kinds a page draws or plays as they are open inline: PNG, JPEG,
 * WebP, GIF, PDF, a film, a recording and captions. Everything else is a download: SVG (a document that can carry
 * script), TIFF (stored for print, drawn by some browsers and not others), and
 * any kind added later until it is put on the list on purpose. A file that
 * came with a received mail is a stranger's: unless it is a checked picture
 * it goes out as bare bytes to save (`download`), a PDF included, so no
 * browser renders it whatever the page asks of it. A guest's upload is held
 * to the staff route's rule: a picture or a recording may be shown, anything
 * else is bytes to save (`STRANGER_SHOWN_TYPES`).
 */
import type { StoredFile } from '@adminium/meta';
import { z } from 'zod';

import { fileIdsIn } from '../files/column-values.js';
import { parseRef } from '../files/refs.js';

/** `GET /public/files/:ref/:rowId/:column`. */
export const privateFileParams = z.object({
  ref: z.string().min(1).max(64),
  rowId: z.string().min(1).max(200),
  column: z.string().min(1).max(128),
});

/** `?file=<id>`: which file of a list column (a hand-in's files) is asked for. */
export const privateFileQuery = z.object({ file: z.string().min(1).max(80).optional() });

/** The Adminium file id a column's value names, or null for anything else (a URL, a key, a list). */
export function fileIdOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parsed = parseRef(value);
  return parsed?.kind === 'id' ? parsed.id : null;
}

/**
 * The file a request is served of a column's value: a text column's one file
 * (asked by nothing, or by that file's id), or, of a list column (a learner's
 * files on a hand-in), the one asked for by its id among those the row holds.
 * Null for anything else: a list asked for by nothing, or for an id it does
 * not hold, is no file at all.
 */
export function fileIdAsked(value: unknown, asked: string | undefined): string | null {
  const one = typeof value === 'string' && !value.trim().startsWith('[') ? fileIdOf(value) : null;
  if (one !== null) return asked === undefined || asked === one ? one : null;
  if (asked === undefined) return null;
  return fileIdsIn(value).includes(asked) ? asked : null;
}

/**
 * The only types a file opens inline as: what a page draws or plays as it is.
 * Pictures and PDF; a lesson's film (MP4, WebM), a recording (MP3, M4A, Ogg,
 * WAV) and its captions (WebVTT), which a browser only plays or reads as
 * text. Each is put here on purpose; a kind added to the sniffer later is a
 * download until it is.
 */
export const INLINE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'text/vtt',
]);

/** Whether a file may open inline on the page: one of the types on the list, nothing else. */
export function opensInline(mime: string): boolean {
  return INLINE_TYPES.has(mime.toLowerCase().split(';')[0]!.trim());
}

/**
 * Of a stranger's file (one a guest uploaded: a file "uploaded by nobody"),
 * the kinds that may be shown, on this route and the staff one alike: a
 * picture, written again as it was taken, and a recording, which a browser
 * only plays. A guest's PDF, Office document, zip or text is bytes to save.
 */
export const STRANGER_SHOWN_TYPES: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg']);

/** Whether a file is a stranger's: an upload no person made (a guest's, adopted by its row). */
export function isStrangers(file: Pick<StoredFile, 'kind' | 'uploadedBy'>): boolean {
  return file.kind === 'upload' && file.uploadedBy === null;
}

/** How a file goes out: `download` keeps it from opening, whatever its type. */
export interface PrivateFileSend {
  download?: boolean | undefined;
}

/** A `Content-Disposition` value, the filename quoted and its UTF-8 form alongside. */
export function dispositionOf(file: Pick<StoredFile, 'filename' | 'mime'>, send: PrivateFileSend = {}): string {
  const plain = file.filename.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const inline = send.download !== true && opensInline(file.mime);
  return `${inline ? 'inline' : 'attachment'}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`;
}

/** The headers every private download carries, whatever its type. */
export function privateFileHeaders(
  file: Pick<StoredFile, 'filename' | 'mime' | 'sha256' | 'sizeBytes'> & { scan?: StoredFile['scan'] | undefined; kind?: StoredFile['kind'] | undefined; uploadedBy?: StoredFile['uploadedBy'] | undefined },
  given: PrivateFileSend = {},
): Record<string, string> {
  // A stranger's file the owner's malware scanner could not answer for: bytes to save, whatever else is asked.
  // A guest's file that is no picture and no recording (a PDF, a Word file, a zip): bytes to save too, as staff get it.
  const stranger = file.kind !== undefined && file.uploadedBy !== undefined && isStrangers({ kind: file.kind, uploadedBy: file.uploadedBy }) && !STRANGER_SHOWN_TYPES.has(file.mime);
  const send = file.scan === 'not-scanned' ? { ...given, download: true } : given;
  return {
    'content-type': send.download === true ? 'application/octet-stream' : file.mime,
    'content-length': String(file.sizeBytes),
    // A stranger's file keeps its type (a TIFF is still a TIFF to save) and is only ever an attachment.
    'content-disposition': dispositionOf(file, stranger ? { ...send, download: true } : send),
    'content-security-policy': 'sandbox',
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, max-age=0, must-revalidate',
    'referrer-policy': 'no-referrer',
    etag: `"${file.sha256}"`,
  };
}
