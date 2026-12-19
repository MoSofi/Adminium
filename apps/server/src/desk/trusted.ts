// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DESK'S TRUSTED DOOR, in words a request is written by: another service
 * (adminium.app) opens a request for a person it has signed in, or for a
 * guest, with a key whose role holds the desk's `intake` right and nothing
 * else (`routes/desk/intake.ts`).
 *
 *  - Its retry key is the caller's own event id under the key that sent it,
 *    as a digest that fits a message's `retry_key` (64): `k:` and 43
 *    characters. No public caller can write a `:`, so none can hit it.
 *  - Its digest is of the request as it was sent, under the server's key: a
 *    repeat of the same event with other words is refused (`event`), never
 *    taken as the first. An erase of the person empties it.
 *  - Its facts are a few closed fields (the account, its plan, its number of
 *    deployments), written by the engine as a note of the requester's own: an
 *    erase of the person takes them with their words.
 *  - It is held to a day's number: at most {@link DESK_TRUSTED_PER_ADDRESS_DAY}
 *    signed-in requests for one mailbox from the whole install, and at most
 *    {@link DESK_TRUSTED_PER_KEY_DAY} from one key, counted where every
 *    instance reads them (`mail/links.ts`).
 */
import { createHash, createHmac, hkdfSync } from 'node:crypto';

import { AppError } from '../errors.js';

/** What proved the address: a person the caller signed in to it, or nothing (a guest, who confirms by mail). */
export type DeskTrustedProof = 'signed-in' | 'none';

/** The facts the caller knows of a signed-in person: closed fields, never free text. */
export interface DeskTrustedFacts {
  account: string;
  plan: string | null;
  deployments: number | null;
}

/** Signed-in requests one mailbox may open in a day, through every desk of the install. */
export const DESK_TRUSTED_PER_ADDRESS_DAY = 3;
/** Requests one key may open in a day, beside its hourly bucket. */
export const DESK_TRUSTED_PER_KEY_DAY = 300;

/** The prefix of a trusted request's retry key: a public retry key holds no `:`. */
const RETRY_PREFIX = 'k:';

/** A trusted request's retry key: the key that sent it and the caller's event id, as a digest that fits the column. */
export function trustedRetryKey(apiKeyId: string, eventId: string): string {
  return `${RETRY_PREFIX}${createHash('sha256').update(`${apiKeyId}:${eventId}`).digest('base64url')}`;
}

/** The key a request's digest is made under: the server's own, so the digest names nobody's words to anyone without it. */
export function trustedDigestKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'adminium-desk-intake-v1', 'digest', 32));
}

/**
 * The request as it was sent, as a digest under the server's key: what a repeat
 * of the same event must match. Kept on the request's first history line, and
 * emptied by an erase of the person.
 */
export function trustedDigest(key: Buffer, input: {
  proof: DeskTrustedProof;
  email: string;
  name: string | null;
  subject: string;
  body: string;
  topicId: string | null;
  language: string | null;
  facts: DeskTrustedFacts | null;
}): string {
  const canonical = JSON.stringify([input.proof, input.email, input.name, input.subject, input.body, input.topicId, input.language, input.facts === null ? null : [input.facts.account, input.facts.plan, input.facts.deployments]]);
  return createHmac('sha256', key).update(canonical).digest('base64url');
}

/** The note the facts are written as: who sent them, then each fact on a line of its own. */
export function trustedFactsNote(label: string, facts: DeskTrustedFacts): string {
  return [
    `From ${label}`,
    `Account: ${facts.account}`,
    ...(facts.plan === null ? [] : [`Plan: ${facts.plan}`]),
    ...(facts.deployments === null ? [] : [`Deployments: ${String(facts.deployments)}`]),
  ].join('\n');
}

/** A trusted request past a day's number: nothing is written. */
export class DeskTrustedLimitError extends AppError {
  constructor(per: 'address' | 'key') {
    super(429, 'DESK_INTAKE_REFUSED', per === 'address' ? 'Enough requests came for this address today.' : 'Enough requests came with this key today.', { reason: per });
  }
}

/** A history line's data, whether the engine handed it back parsed or as text. */
export function eventData(data: unknown): Record<string, unknown> {
  if (typeof data === 'string') {
    try {
      return eventData(JSON.parse(data));
    } catch {
      return {};
    }
  }
  return data !== null && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}
