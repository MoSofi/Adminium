// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE TICK CONFIRM TOKEN: what the mail that asks a person to confirm a
 * public tick carries (`/m/s/<token>`).
 *
 * Signed and self-contained, in the shape of the sign-up confirm token
 * (`forms/confirm-token.ts`): `base64url(JSON payload) ~ HMAC`, under a key of
 * its own derived from `ADMINIUM_SECRET`. The payload names this install
 * (`i`), the held tick it answers (`c`, a row of
 * `adminium_consent_confirmations`) and when the mail was made (`t`). Nothing
 * about the person rides in it: not the address, not the row. The page reads
 * what it shows from the held tick, so one erased leaves the link saying
 * nothing about anyone.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { deriveKey } from '../config/secrets.js';

/** Where the mail door serves the page. */
export const TICK_CONFIRM_PATH = '/m/s/';
/** How long a link works: as long as a Forms sign-up's. */
export const TICK_CONFIRM_DAYS = 30;
export const TICK_CONFIRM_MS = TICK_CONFIRM_DAYS * 24 * 60 * 60_000;

const SIGN_SALT = 'adminium:tick-confirm:sign:v1';
const TOKEN_MAX = 512;
const TOKEN = /^([A-Za-z0-9_-]{16,400})~([A-Za-z0-9_-]{43})$/;

export interface TickConfirmClaim {
  confirmation: string;
  issuedAt: number;
}

interface Payload {
  v: 1;
  i: string;
  c: string;
  t: number;
}

export function tickConfirmKey(secret: string): Buffer {
  return deriveKey(secret, SIGN_SALT, 'sign');
}

const sign = (key: Buffer, text: string): string => createHmac('sha256', key).update(text).digest('base64url');

export function makeTickConfirmToken(key: Buffer, install: string, claim: TickConfirmClaim): string {
  const payload: Payload = { v: 1, i: install, c: claim.confirmation, t: claim.issuedAt };
  const text = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${text}~${sign(key, text)}`;
}

/** What a token says, or null when this install did not make it with `key` (or it was changed by one byte). */
export function readTickConfirmToken(key: Buffer, install: string, token: unknown): TickConfirmClaim | null {
  if (typeof token !== 'string' || token.length > TOKEN_MAX) return null;
  const match = TOKEN.exec(token);
  if (match === null) return null;
  const [, text = '', signature = ''] = match;
  // Compared as written, not as decoded: base64url's last character carries spare bits.
  const want = Buffer.from(sign(key, text), 'utf8');
  const got = Buffer.from(signature, 'utf8');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let payload: Partial<Payload>;
  try {
    payload = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as Partial<Payload>;
  } catch {
    return null;
  }
  if (payload.v !== 1 || payload.i !== install || typeof payload.c !== 'string' || payload.c === '' || typeof payload.t !== 'number' || !Number.isFinite(payload.t)) return null;
  return { confirmation: payload.c, issuedAt: payload.t };
}

export function tickConfirmLive(issuedAt: number, now: number): boolean {
  return now - issuedAt <= TICK_CONFIRM_MS;
}

export function tickConfirmUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}${TICK_CONFIRM_PATH}${token}`;
}
