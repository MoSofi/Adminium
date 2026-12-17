// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A signed media link: what lets a `<video>`, an `<audio>` or a `<track>`
 * play a gated file. None of them can send a header, so the person's session
 * (a header, `x-adminium-public-session`) cannot travel with the request; the
 * link itself must say who may play what, and nothing more.
 *
 * ── WHAT IT IS BOUND TO ────────────────────────────────────────────────────
 * The key, the session (none for an open course's anonymous link), the
 * entry, the row, the column, the file, the table and row the file belongs
 * to, and an end. Each is signed with an HMAC under a key of its own derived
 * from `ADMINIUM_SECRET`; change any one and the link is no link. It names
 * no person: the session row does, and it is looked up at every request.
 *
 * ── HOW LONG IT LASTS ──────────────────────────────────────────────────────
 * The film's length and half an hour ({@link MEDIA_TOKEN_SLACK_MS}) from the
 * moment it is handed out, or {@link MEDIA_TOKEN_UNKNOWN_MS} when the length
 * cannot be read, and never more than {@link MEDIA_TOKEN_MAX_MS}. A signed-in
 * person's link also dies with the session, checked on every request
 * (`routes/public/media.ts`): signing out, "end every session" and the
 * session's own end stop the film at its next range.
 */
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** Time past the film's length a link is good for: a pause, a rewind, a slow connection. */
export const MEDIA_TOKEN_SLACK_MS = 30 * 60_000;
/** How long a link lasts when the length of its file cannot be read (an MP3, a WebM, a film whose index is at its end). */
export const MEDIA_TOKEN_UNKNOWN_MS = 3 * 3_600_000;
/** The longest any link lasts, whatever the film says of itself. */
export const MEDIA_TOKEN_MAX_MS = 12 * 3_600_000;

/** What a link is bound to. */
export interface MediaClaim {
  /** The key it was handed out through. */
  keyId: string;
  /** The session that asked for it; null for an anonymous link of an entry anyone may read. */
  sessionId: string | null;
  ref: string;
  rowId: string;
  column: string;
  fileId: string;
  /** The file's own record of its row, as it was compared when the link was made. */
  entityTable: string;
  entityId: string;
  /** Epoch ms after which it is no link. */
  expiresAt: number;
}

const VERSION = 1;

/** The key links are signed under: its own, never the proof's or the code's. */
export function mediaKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'adminium-public-media-v1', 'media', 32));
}

function sign(key: Buffer, payload: string): Buffer {
  return createHmac('sha256', key).update(payload).digest();
}

/** A link's token: the claim as JSON, then its signature, each base64url. */
export function signMediaToken(key: Buffer, claim: MediaClaim): string {
  const payload = Buffer.from(
    JSON.stringify([VERSION, claim.keyId, claim.sessionId, claim.ref, claim.rowId, claim.column, claim.fileId, claim.entityTable, claim.entityId, claim.expiresAt]),
  ).toString('base64url');
  return `${payload}.${sign(key, payload).toString('base64url')}`;
}

export type MediaTokenRead = { ok: true; claim: MediaClaim } | { ok: false; reason: 'malformed' | 'expired' };

/** The longest token read: a row id of 200 characters and the rest fit well inside. */
export const MEDIA_TOKEN_MAX_LENGTH = 2048;

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;

/**
 * Whether a token is one this server signed and still good. A token whose
 * signature does not hold is `malformed`, whatever it says of itself.
 */
export function readMediaToken(key: Buffer, token: string, now: number = Date.now()): MediaTokenRead {
  if (token.length > MEDIA_TOKEN_MAX_LENGTH) return { ok: false, reason: 'malformed' };
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return { ok: false, reason: 'malformed' };
  const payload = token.slice(0, dot);
  let given: Buffer;
  try {
    given = Buffer.from(token.slice(dot + 1), 'base64url');
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  const expected = sign(key, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'malformed' };
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (!Array.isArray(parts) || parts.length !== 10 || parts[0] !== VERSION) return { ok: false, reason: 'malformed' };
  const [, keyId, sessionId, ref, rowId, column, fileId, entityTable, entityId, expiresAt] = parts as unknown[];
  if (
    !isText(keyId, 64) ||
    !(sessionId === null || isText(sessionId, 64)) ||
    !isText(ref, 64) ||
    !isText(rowId, 200) ||
    !isText(column, 128) ||
    !isText(fileId, 64) ||
    !isText(entityTable, 256) ||
    !isText(entityId, 512) ||
    typeof expiresAt !== 'number' ||
    !Number.isSafeInteger(expiresAt)
  ) {
    return { ok: false, reason: 'malformed' };
  }
  if (expiresAt <= now) return { ok: false, reason: 'expired' };
  return { ok: true, claim: { keyId, sessionId, ref, rowId, column, fileId, entityTable, entityId, expiresAt } };
}

/** When a link handed out now ends: the film's length and the slack, or the unknown length's; never past the most. */
export function mediaTokenEnd(now: number, durationMs: number | null): number {
  const length = durationMs === null || !Number.isFinite(durationMs) || durationMs <= 0 ? MEDIA_TOKEN_UNKNOWN_MS : durationMs + MEDIA_TOKEN_SLACK_MS;
  return now + Math.min(length, MEDIA_TOKEN_MAX_MS);
}
