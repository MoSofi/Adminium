// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Resend signs every webhook it sends the way Svix does, and this checks it.
 *
 * The signed content is `<svix-id>.<svix-timestamp>.<the exact body>`, under
 * HMAC-SHA256 with the secret's bytes (the base64 after `whsec_`). The
 * `svix-signature` header lists one or more `v1,<base64>` signatures,
 * separated by spaces (more than one while a secret is being rotated); one
 * match is enough. A timestamp more than five minutes from this server's
 * clock is refused, so a captured webhook cannot be replayed later.
 *
 * Every comparison runs in constant time, and nothing here says which part
 * failed beyond a stable reason.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

/** How far a webhook's timestamp may be from this server's clock. */
export const SVIX_TOLERANCE_MS = 5 * 60 * 1000;

const SECRET_PREFIX = 'whsec_';
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export type SvixRefusal =
  /** A header is missing, or not of its form. */
  | 'malformed'
  /** The timestamp is too far from now. */
  | 'stale'
  /** No signature matches. */
  | 'forged';

/** The secret's bytes, or null when it is not a `whsec_` secret. */
export function svixSecretBytes(secret: string): Buffer | null {
  const body = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : null;
  if (body === null || body.length === 0 || !BASE64.test(body)) return null;
  const bytes = Buffer.from(body, 'base64');
  return bytes.length < 16 ? null : bytes;
}

/** The signature of a body, as Svix writes it: `v1,<base64>`. */
export function svixSign(secret: string, id: string, timestamp: string, body: Buffer): string {
  const key = svixSecretBytes(secret);
  if (key === null) throw new Error('Not a webhook signing secret.');
  return `v1,${createHmac('sha256', key).update(`${id}.${timestamp}.`).update(body).digest('base64')}`;
}

function header(headers: Readonly<Record<string, string | string[] | undefined>>, name: string): string | null {
  const value = headers[name];
  if (Array.isArray(value)) return value.length === 1 ? (value[0] ?? null) : null;
  return value ?? null;
}

/**
 * Whether a webhook is Resend's, signed with `secret`, sent within the
 * tolerance of `now`. Null when it is; otherwise why not.
 */
export function svixRefusal(input: { secret: string; headers: Readonly<Record<string, string | string[] | undefined>>; body: Buffer; now: number }): SvixRefusal | null {
  const id = header(input.headers, 'svix-id');
  const timestamp = header(input.headers, 'svix-timestamp');
  const signatures = header(input.headers, 'svix-signature');
  if (id === null || timestamp === null || signatures === null) return 'malformed';
  if (id.length === 0 || id.length > 200 || signatures.length > 4096 || !/^\d{1,12}$/.test(timestamp)) return 'malformed';
  const key = svixSecretBytes(input.secret);
  if (key === null) return 'malformed';
  if (Math.abs(input.now - Number(timestamp) * 1000) > SVIX_TOLERANCE_MS) return 'stale';
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(input.body).digest();
  let matched = false;
  for (const part of signatures.split(' ')) {
    const [version, value] = part.split(',', 2);
    if (version !== 'v1' || value === undefined || !BASE64.test(value)) continue;
    const given = Buffer.from(value, 'base64');
    // Every listed signature is compared, so the time taken says nothing about which one matched.
    if (given.length === expected.length && timingSafeEqual(given, expected)) matched = true;
  }
  return matched ? null : 'forged';
}
