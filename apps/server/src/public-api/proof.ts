// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The human check: a small proof of work a page solves before a write that
 * anyone could otherwise script (a first visit's booking, a registration) or
 * before a claim (a guess at a person's details).
 *
 * ── HOW ────────────────────────────────────────────────────────────────────
 * `GET /public/challenge?purpose=write|claim` hands out a salt, signed with a
 * key derived from the server's secret together with the key it was asked
 * through, the purpose, the difficulty and a two-minute expiry — nothing is
 * stored. The page finds a nonce such that `sha256(salt + nonce)` starts with
 * `difficulty` zero bits and sends `x-adminium-proof: <id>.<nonce>`. The
 * server checks the shape, the signature, the key, the purpose, the expiry
 * and the work — all without a database read, so a flood of bad proofs costs
 * an HMAC each — and then spends the proof: a row in `adminium_public_proofs`
 * keyed by the signed SALT, so a proof works once on every instance, whatever
 * spelling of it is sent.
 *
 * ── EVERY SURFACE ONLY ─────────────────────────────────────────────────────
 * A customer surface switched off (or one whose audience keeps this visitor
 * out) still answers the entries the app keeps open everywhere: its legal
 * pages, "Cancel a contract". A challenge handed out there is marked, inside
 * the signed payload, as spendable ONLY on such an entry: `checkProof`
 * refuses it to every caller that does not say the entry is one
 * (`expect.everySurface`), so a proof solved on a closed shop opens nothing
 * the closed shop keeps shut.
 *
 * ── WHAT IT IS NOT ─────────────────────────────────────────────────────────
 * At sixteen bits a proof costs a laptop core a few milliseconds and a cheap
 * phone about a second: it prices out the careless script, not a determined
 * one. The limits, `maxOpen` and the per-person caps are what bound abuse; the
 * proof makes each request cost something to make.
 */
import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * `pay`: pressing Pay on a pay link; the key a pay proof is bound to is the
 * link's id. `form`: sending a form; the key a form proof is bound to is the
 * form's id, so a proof made for one form sends no other. `upload`: one file
 * a guest uploads for an app's column (`POST /public/uploads`), bound to the
 * key it is sent through: one proof per file. `chat`: starting a live chat
 * conversation, or leaving a question outside hours; bound to the chat
 * (`chat:<add-on>`), and spent once: the conversation's token carries every
 * message after it (`chat/token.ts`).
 */
export const PROOF_PURPOSES = ['write', 'claim', 'pay', 'form', 'upload', 'pay-start', 'chat'] as const;
export type ProofPurpose = (typeof PROOF_PURPOSES)[number];

/** Leading zero bits a proof needs: about a second on a low-end phone. */
export const PROOF_DIFFICULTY = 16;
/** How long a challenge may be solved and used; a page asks for one when the form is sent. */
export const PROOF_TTL_MS = 2 * 60_000;

/** The one spelling a proof header may take: `<payload>~<signature>.<nonce>`. */
const HEADER = /^([A-Za-z0-9_-]{16,400})~([A-Za-z0-9_-]{43})\.([0-9a-z]{1,32})$/;

interface Payload {
  v: 1;
  /** The key it was asked through. */
  k: string;
  p: ProofPurpose;
  /** Sixteen random bytes, base64url. */
  s: string;
  /** Expiry, epoch ms. */
  e: number;
  d: number;
  /** Spendable only on an entry kept open on every customer surface. */
  o?: 1;
}

export interface ProofChallenge {
  id: string;
  salt: string;
  difficulty: number;
  expiresAt: number;
}

/** The key proofs are signed under: its own derivation from the secret. */
export function proofKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'adminium-public-proof-v1', 'proof', 32));
}

function sign(key: Buffer, payload: string): string {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

/** The most leading zero bits a challenge may ask for: past this, a cheap phone works for minutes. */
export const PROOF_DIFFICULTY_MAX = 24;

/**
 * A new challenge for a key and a purpose. `difficulty` raises the work above
 * {@link PROOF_DIFFICULTY} (a form's harder check); it is never lowered below
 * it, and never raised past {@link PROOF_DIFFICULTY_MAX}.
 */
export function issueChallenge(
  key: Buffer,
  keyId: string,
  purpose: ProofPurpose,
  now: number,
  difficulty: number = PROOF_DIFFICULTY,
  options: { everySurfaceOnly?: boolean } = {},
): ProofChallenge {
  const d = Math.min(PROOF_DIFFICULTY_MAX, Math.max(PROOF_DIFFICULTY, Math.floor(difficulty)));
  const payload: Payload = {
    v: 1,
    k: keyId,
    p: purpose,
    s: randomBytes(16).toString('base64url'),
    e: now + PROOF_TTL_MS,
    d,
    ...(options.everySurfaceOnly === true ? { o: 1 as const } : {}),
  };
  const text = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { id: `${text}~${sign(key, text)}`, salt: payload.s, difficulty: payload.d, expiresAt: payload.e };
}

/** How many zero bits a hash starts with. */
export function leadingZeroBits(bytes: Uint8Array): number {
  let bits = 0;
  for (const byte of bytes) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

/** The work a nonce does for a salt. */
export function proofWork(salt: string, nonce: string): number {
  return leadingZeroBits(createHash('sha256').update(`${salt}${nonce}`).digest());
}

/**
 * Whether a proof header holds, for this key and purpose, now — without a
 * database read. On success, the id to spend it under (the signed salt, so
 * every spelling of one proof spends the same row) and when it expires.
 */
export function checkProof(
  key: Buffer,
  header: unknown,
  expect: {
    keyId: string;
    purpose: ProofPurpose;
    now: number;
    /** The least work this proof must have been asked for: a form's harder check refuses one made easier. */
    difficulty?: number;
    /** The entry it is spent on is kept open on every customer surface: only then does a proof marked so hold. */
    everySurface?: boolean;
  },
): { ok: true; spendId: string; expiresAt: number } | { ok: false } {
  if (typeof header !== 'string') return { ok: false };
  const match = HEADER.exec(header.trim());
  if (match === null) return { ok: false };
  const [, text = '', signature = '', nonce = ''] = match;
  const want = Buffer.from(sign(key, text), 'base64url');
  const got = Buffer.from(signature, 'base64url');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false };
  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as Payload;
  } catch {
    return { ok: false };
  }
  if (payload.v !== 1 || payload.k !== expect.keyId || payload.p !== expect.purpose) return { ok: false };
  // Handed out on a closed surface: spent on an entry kept open everywhere, or on nothing.
  if (payload.o !== undefined && (payload.o !== 1 || expect.everySurface !== true)) return { ok: false };
  if (typeof payload.e !== 'number' || payload.e <= expect.now) return { ok: false };
  // A challenge made easier than today's difficulty, or than the caller asks for, is not accepted.
  if (typeof payload.d !== 'number' || payload.d < Math.max(PROOF_DIFFICULTY, expect.difficulty ?? PROOF_DIFFICULTY) || typeof payload.s !== 'string') return { ok: false };
  if (proofWork(payload.s, nonce) < payload.d) return { ok: false };
  const spendId = createHash('sha256').update(`${payload.k}|${payload.p}|${payload.s}`).digest('hex');
  return { ok: true, spendId, expiresAt: payload.e };
}

/** The nonce for a salt, found by trying — what the page's worker does, for tests and tools. */
export function solveProof(salt: string, difficulty: number): string {
  for (let n = 0; ; n += 1) {
    const nonce = n.toString(36);
    if (proofWork(salt, nonce) >= difficulty) return nonce;
  }
}
