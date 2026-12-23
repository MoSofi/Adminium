// SPDX-License-Identifier: MIT
/**
 * A SIGNED-IN VISITOR'S IDENTITY: a short-lived token a listed website signs
 * for a person signed in on its own pages, handed to the chat window by the
 * website loader (`postMessage`, never a URL) and checked here before a
 * conversation is marked as theirs.
 *
 * THE TOKEN is a compact JWS, `header.payload.signature`, at most 2 KiB:
 *  - the header is exactly {@link IDENTITY_HEADER} (`{"alg":"EdDSA","typ":
 *    "adminium-chat-id+jwt"}`), compared as the encoded segment, so no
 *    algorithm is ever chosen by the token;
 *  - the payload: `iss` the website's origin, `aud` this chat's address
 *    (`<system.publicOrigin>/x/chat/<addOn>`), `sub` the website's account
 *    id, `email` the address the person is signed in with, an optional
 *    `name`, `jti` its unique id, `iat` and `exp` in seconds, `exp` at most
 *    ten minutes after `iat`;
 *  - the signature: Ed25519 over `header.payload`, checked against the key
 *    the website holds under "Your websites" (`forms/websites.ts`). A website
 *    that is not listed, or holds no key, vouches for nobody.
 *
 * {@link readChatIdentity} is pure: it answers the identity, or the one
 * reason it was refused. The door spends the token's `iss` + `jti` once
 * (`adminium_public_proofs`, a primary-key insert), only after every other
 * check passed, so a replay is refused on any server process. A refusal is
 * silent to the visitor (the chat goes on as a stranger's); the chat's
 * settings page reads the day's refusals by reason ({@link IdentityTally}),
 * so a changed address, a skewed clock or a replaced key does not go
 * unnoticed.
 *
 * The token is never kept and never logged: the logger redacts `identity`.
 */
import { createHash, verify, type KeyObject } from 'node:crypto';

import { looksLikeAddress } from '../consent/service.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { linkFreeText, NAME_RULE } from '../public-api/plain-text.js';
import { VisitorMap } from '../demo/per-visitor.js';

/** The one header a token may carry, as its encoded segment. */
export const IDENTITY_HEADER = Buffer.from(JSON.stringify({ alg: 'EdDSA', typ: 'adminium-chat-id+jwt' })).toString('base64url');
/** The longest token read. */
export const IDENTITY_MAX = 2048;
/** The longest a token may live, from its making to its end (seconds). */
export const IDENTITY_LIFETIME_S = 600;
/** How far ahead of this server's clock a token's making may be (seconds). */
export const IDENTITY_SKEW_S = 60;
/**
 * How long after its end a spent token's row is kept. No leeway is given on
 * `exp` when a token is read; the five minutes are for the purge: a process
 * whose clock runs fast must never drop a row another process, a little
 * behind, would still need to refuse the token's replay.
 */
export const IDENTITY_LEEWAY_S = 300;
/** How fresh the last proof must be for a ticket made from the chat to be vouched for. */
export const VOUCH_WITHIN_MS = 15 * 60_000;

const PART = /^[A-Za-z0-9_-]+$/;
const ACCOUNT = /^[A-Za-z0-9_-]{1,64}$/;
const JTI = /^[A-Za-z0-9_-]{16,128}$/;
const EMAIL_MAX = 254;
const NAME_MAX = 200;

/** Why a token was refused, as the settings page counts them. */
export const IDENTITY_REFUSALS = ['shape', 'header', 'issuer', 'site', 'signature', 'audience', 'expired', 'early', 'lifetime', 'claims', 'replay', 'columns', 'origin'] as const;
export type IdentityRefusal = (typeof IDENTITY_REFUSALS)[number];

/** A signed-in visitor, as a website vouched for them. */
export interface ChatIdentity {
  /** The website that vouched: its origin. */
  site: string;
  /** The website's own id for the person's account. */
  account: string;
  /** The address they are signed in with, normalised as every door keeps one. */
  email: string;
  /** The name the website gave; null when it gave none, or one a name may not be. */
  name: string | null;
  jti: string;
  /** When the token ends (seconds). */
  exp: number;
}

export type IdentityRead = { ok: true; identity: ChatIdentity } | { ok: false; reason: IdentityRefusal };

const refused = (reason: IdentityRefusal): IdentityRead => ({ ok: false, reason });
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);

/**
 * Reads a token against the listed websites' keys, this chat's audience, the
 * clock (`now`, ms) and the website the frame is linked to (`site`). Answers
 * the identity, or why not. Spending it is the caller's (see the header).
 */
export function readChatIdentity(
  raw: unknown,
  facts: { keys: ReadonlyMap<string, KeyObject>; audience: string | null; now: number; site: unknown },
): IdentityRead {
  // Without a public address there is no audience a token could name: every identity is refused, never read against the Host.
  if (facts.audience === null) return refused('origin');
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > IDENTITY_MAX) return refused('shape');
  const parts = raw.split('.');
  if (parts.length !== 3 || !parts.every((part) => PART.test(part))) return refused('shape');
  const [header, payload, signature] = parts as [string, string, string];
  if (header !== IDENTITY_HEADER) return refused('header');
  let claims: Record<string, unknown>;
  try {
    const read = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown;
    if (typeof read !== 'object' || read === null || Array.isArray(read)) return refused('shape');
    claims = read as Record<string, unknown>;
  } catch {
    return refused('shape');
  }
  const iss = claims['iss'];
  const key = typeof iss === 'string' ? facts.keys.get(iss) : undefined;
  if (typeof iss !== 'string' || key === undefined) return refused('issuer');
  // The website the frame is linked to must be the one that vouched: a token lifted from one website is not taken on
  // another. `site` is the caller's own word (a direct call names any website it likes): a check for honest frames, not a defence.
  if (facts.site !== iss) return refused('site');
  let good = false;
  try {
    good = verify(null, Buffer.from(`${header}.${payload}`), key, Buffer.from(signature, 'base64url'));
  } catch {
    good = false;
  }
  if (!good) return refused('signature');
  if (claims['aud'] !== facts.audience) return refused('audience');
  const { iat, exp } = claims;
  if (!isInt(iat) || !isInt(exp)) return refused('lifetime');
  const nowS = Math.floor(facts.now / 1000);
  if (exp <= iat || exp - iat > IDENTITY_LIFETIME_S) return refused('lifetime');
  if (iat > nowS + IDENTITY_SKEW_S) return refused('early');
  if (exp <= nowS) return refused('expired');
  const { sub, jti } = claims;
  if (typeof sub !== 'string' || !ACCOUNT.test(sub) || typeof jti !== 'string' || !JTI.test(jti)) return refused('claims');
  const email = typeof claims['email'] === 'string' ? normaliseAddress(claims['email']) : '';
  if (email.length === 0 || email.length > EMAIL_MAX || !looksLikeAddress(email)) return refused('claims');
  const rawName = typeof claims['name'] === 'string' ? claims['name'].normalize('NFC').trim() : '';
  // A name a visitor could not type is dropped, never the identity: the name is the one thing the visitor may still change.
  const name = rawName !== '' && rawName.length <= NAME_MAX && linkFreeText(rawName, NAME_RULE) ? rawName : null;
  return { ok: true, identity: { site: iss, account: sub, email, name, jti, exp } };
}

/** The spent-proof row a token is kept under: its website and its id, hashed to fit (`adminium_public_proofs.id` holds 64). */
export function identityProofId(identity: Pick<ChatIdentity, 'site' | 'jti'>): string {
  return `cid${createHash('sha256').update(`${identity.site}\n${identity.jti}`).digest('base64url')}`;
}

/** The key a chat's spent identities are kept under (`adminium_public_proofs.key_id` holds 36). */
export function identityProofKey(addOn: string): string {
  return `cid${createHash('sha256').update(`chat-identity:${addOn}`).digest('hex').slice(0, 33)}`;
}

/** When a spent token's row may go: once it could no longer be taken anyway. */
export const identityProofExpiry = (identity: Pick<ChatIdentity, 'exp'>): number => (identity.exp + IDENTITY_LEEWAY_S) * 1000;

/** The day's refusals of one chat's identities, by reason, kept in memory (one process per install). */
export interface IdentityTally {
  count(addOn: string, reason: IdentityRefusal, at: number): void;
  /** The refusals of the last day, by reason, most first. */
  day(addOn: string, at: number): { reason: IdentityRefusal; count: number }[];
}

const DAY_MS = 24 * 60 * 60_000;
/** The most refusals kept per chat: past it the oldest go (a flood counts as its newest). */
const TALLY_MAX = 5_000;

export function createIdentityTally(): IdentityTally {
  const kept = new VisitorMap<string, { at: number; reason: IdentityRefusal }[]>();
  return {
    count(addOn, reason, at) {
      const list = kept.get(addOn) ?? [];
      list.push({ at, reason });
      if (list.length > TALLY_MAX) list.splice(0, list.length - TALLY_MAX);
      kept.set(addOn, list);
    },
    day(addOn, at) {
      const list = (kept.get(addOn) ?? []).filter((one) => one.at > at - DAY_MS);
      kept.set(addOn, list);
      const counts = new Map<IdentityRefusal, number>();
      for (const one of list) counts.set(one.reason, (counts.get(one.reason) ?? 0) + 1);
      return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
    },
  };
}
