// SPDX-License-Identifier: MIT
/**
 * A signed link to a picture only signed-in people see, for an `<img>`: it
 * sends no header, so the session cannot travel with it (as a film's,
 * `media-token.ts`, whose rules these are).
 *
 * It is bound to the key, the session, the entry, the row, the column and the
 * file, under a signing key of its own: a film's link is no picture's. It says
 * who asked, never that they may still see it: the session and the row are
 * asked again each time it is used (`routes/public/member-pictures.ts`).
 *
 * Its end is on the clock, not counted from the asking: every link handed out
 * in the same five minutes for the same picture is the same address, so a
 * browser that comes back to the page has the picture already.
 */
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** The least a link lasts, and the step its end is rounded up to: ten to fifteen minutes. */
export const PICTURE_LINK_MS = 10 * 60_000;
export const PICTURE_LINK_STEP_MS = 5 * 60_000;
/** The longest link read. */
export const PICTURE_TOKEN_MAX_LENGTH = 1024;

export interface PictureClaim {
  keyId: string;
  sessionId: string;
  ref: string;
  rowId: string;
  column: string;
  fileId: string;
  /** Epoch ms after which it is no link. */
  expiresAt: number;
}

const VERSION = 1;

export function pictureLinkKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'adminium-public-member-picture-v1', 'picture', 32));
}

export function pictureLinkEnd(now: number): number {
  return Math.ceil((now + PICTURE_LINK_MS) / PICTURE_LINK_STEP_MS) * PICTURE_LINK_STEP_MS;
}

const sign = (key: Buffer, payload: string): Buffer => createHmac('sha256', key).update(payload).digest();

export function signPictureToken(key: Buffer, claim: PictureClaim): string {
  const payload = Buffer.from(JSON.stringify([VERSION, claim.keyId, claim.sessionId, claim.ref, claim.rowId, claim.column, claim.fileId, claim.expiresAt])).toString('base64url');
  return `${payload}.${sign(key, payload).toString('base64url')}`;
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;

/** The claim of a link this server signed and that has not ended; null for anything else. */
export function readPictureToken(key: Buffer, token: string, now: number = Date.now()): PictureClaim | null {
  if (token.length > PICTURE_TOKEN_MAX_LENGTH) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const payload = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'base64url');
  const expected = sign(key, payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(parts) || parts.length !== 8 || parts[0] !== VERSION) return null;
  const [, keyId, sessionId, ref, rowId, column, fileId, expiresAt] = parts as unknown[];
  if (!isText(keyId, 64) || !isText(sessionId, 64) || !isText(ref, 64) || !isText(rowId, 200) || !isText(column, 128) || !isText(fileId, 64)) return null;
  if (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  return { keyId, sessionId, ref, rowId, column, fileId, expiresAt };
}
