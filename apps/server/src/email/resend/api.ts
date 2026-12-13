// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The parts of Resend's API that receiving mail needs, and nothing else:
 * list what the account received, read one received mail, download its raw
 * message, and register or delete the webhook that says mail arrived.
 *
 * The API is called at its one fixed address, with the key in a header, never
 * following a redirect (it would carry the key elsewhere), with a reply read
 * up to a bound. A raw message is downloaded from the address Resend gives
 * (a signed link that lasts about an hour), which this server did not choose,
 * so it goes through {@link safeFetch}: https only, every address the name
 * gives checked, no key sent, the body read up to the size taken.
 *
 * A failure is a stable code. The provider's own words are never kept: they
 * can quote the key's name or an address.
 */
import { safeFetch, SafeFetchError } from '../../net/safe-fetch.js';

export const RESEND_API_ORIGIN = 'https://api.resend.com';
/** Resend refuses a call without one. */
const USER_AGENT = 'Adminium (https://adminium.dev)';
const CALL_TIMEOUT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;
/** More than any answer these calls give: a list page of 100 received mails' metadata, or one mail's headers. */
const MAX_REPLY_BYTES = 2 * 1024 * 1024;

export const RESEND_FAILURES = [
  /** The key is wrong, deleted, suspended or not active. */
  'auth',
  /** The key may only send: reading received mail needs a key with full access. */
  'sending-only',
  /** Too many calls this second: wait and ask again. */
  'rate-limited',
  /** The account's daily or monthly quota is spent. */
  'quota',
  /** Resend kept no content for it: it arrived while the account was over its quota. */
  'above-quota',
  /** Older than Resend keeps received mail. */
  'window',
  'not-found',
  /** Larger than this server takes. */
  'too-large',
  /** Resend is down or answered with an error of its own. */
  'unavailable',
  /** No answer: no connection, a timeout, or the link refused by this server's network policy. */
  'network',
  /** An answer this client cannot read. */
  'answer',
] as const;
export type ResendFailureCode = (typeof RESEND_FAILURES)[number];

export class ResendFailure extends Error {
  override readonly name = 'ResendFailure';

  constructor(
    readonly code: ResendFailureCode,
    readonly status: number | null = null,
    /** For `rate-limited`: how long Resend asked to wait. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(`Resend: ${code}${status === null ? '' : ` (${String(status)})`}`);
  }
}

/** One mail in the list: enough to decide whether to read it. */
export interface ReceivedListItem {
  id: string;
  /** When Resend received it, epoch ms. */
  receivedAt: number;
  from: string;
  subject: string;
}

/** What the receiving server found about the sender, as Resend reports it. */
export type ResendCheck = 'pass' | 'fail' | 'gray' | 'processing_failed' | 'unknown';
export interface ResendAuthentication {
  spf: ResendCheck;
  dkim: ResendCheck;
  dmarc: ResendCheck;
}

export interface ReceivedEmail {
  id: string;
  receivedAt: number;
  from: string;
  subject: string;
  /** Where the raw message can be downloaded, for a short while; null when Resend has none. */
  raw: { url: string; expiresAt: number | null } | null;
  /** Null for mail received before Resend reported it. */
  authentication: ResendAuthentication | null;
  /** Its headers, names in lower case: the header block of a mail too large to download. */
  headers: Readonly<Record<string, string>>;
}

export interface ResendApi {
  /** One page of what the account received from `since` (epoch ms), and before `until` when given. */
  listReceived(input: { since: number; until?: number | undefined; after?: string | undefined; limit: number }): Promise<{ items: ReceivedListItem[]; hasMore: boolean }>;
  getReceived(id: string): Promise<ReceivedEmail>;
  /** The raw message at `url`, at most `maxBytes`. */
  download(url: string, maxBytes: number): Promise<Buffer>;
  /** A webhook for received mail, sent to `endpoint`. */
  createWebhook(endpoint: string): Promise<{ id: string; secret: string }>;
  /** Deletes a webhook; one already gone is not a failure. */
  deleteWebhook(id: string): Promise<void>;
}

export interface ResendApiDeps {
  key: string;
  /** For tests: how a call is made. The real one is the global fetch. */
  fetch?: typeof globalThis.fetch | undefined;
  /** For tests: how a raw message is downloaded. The real one is {@link safeFetch}. */
  download?: ((url: string, maxBytes: number) => Promise<Buffer>) | undefined;
}

const CHECKS: readonly ResendCheck[] = ['pass', 'fail', 'gray', 'processing_failed', 'unknown'];

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown, max = 2048): string | null {
  return typeof value === 'string' && value.length <= max ? value : null;
}

/** Resend writes received times as ISO 8601; a time that does not read is not a time. */
function timeOf(value: unknown): number | null {
  if (typeof value !== 'string' || value.length > 40) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? at : null;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function idOf(value: unknown): string | null {
  return typeof value === 'string' && ID.test(value) ? value : null;
}

function listItem(value: unknown): ReceivedListItem | null {
  const item = record(value);
  if (item === null) return null;
  const id = idOf(item.id);
  const receivedAt = timeOf(item.created_at);
  if (id === null || receivedAt === null) return null;
  return { id, receivedAt, from: text(item.from, 998) ?? '', subject: text(item.subject, 998) ?? '' };
}

function checkOf(value: unknown): ResendCheck {
  return CHECKS.includes(value as ResendCheck) ? (value as ResendCheck) : 'unknown';
}

function receivedEmail(value: unknown): ReceivedEmail | null {
  const item = record(value);
  if (item === null) return null;
  const head = listItem(value);
  if (head === null) return null;
  const raw = record(item.raw);
  const url = raw === null ? null : text(raw.download_url, 8192);
  const auth = record(item.authentication);
  const headers: Record<string, string> = {};
  const given = record(item.headers);
  if (given !== null) {
    for (const [name, one] of Object.entries(given).slice(0, 500)) {
      const value = text(one, 16 * 1024);
      if (value !== null && /^[!-9;-~]{1,200}$/.test(name)) headers[name.toLowerCase()] = value;
    }
  }
  return {
    ...head,
    raw: url === null ? null : { url, expiresAt: raw === null ? null : timeOf(raw.expires_at) },
    authentication: auth === null ? null : { spf: checkOf(auth.spf), dkim: checkOf(auth.dkim), dmarc: checkOf(auth.dmarc) },
    headers,
  };
}

async function readBounded(response: Response): Promise<unknown> {
  if (response.body === null) return null;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REPLY_BYTES) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

function retryAfter(headers: Headers): number | null {
  const seconds = Number(headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds, 3600) * 1000 : null;
}

/** What a refused call means, from its status and the error's stable name. */
function failureOf(status: number, json: unknown, headers: Headers): ResendFailure {
  const body = record(json);
  const name = typeof body?.name === 'string' ? body.name : '';
  const message = typeof body?.message === 'string' ? body.message : '';
  if (name === 'restricted_api_key' && status === 401) return new ResendFailure('sending-only', status);
  if (status === 401 || status === 403) {
    if (name === 'email_above_quota') return new ResendFailure('above-quota', status);
    return new ResendFailure('auth', status);
  }
  // A key that does not exist is a 400 on the calls that do not send.
  if (status === 400 && /api key/i.test(message)) return new ResendFailure('auth', status);
  if (status === 404) return new ResendFailure('not-found', status);
  if (status === 422 && /retention/i.test(message)) return new ResendFailure('window', status);
  if (status === 429) return /quota/.test(name) ? new ResendFailure('quota', status) : new ResendFailure('rate-limited', status, retryAfter(headers));
  if (status >= 500) return new ResendFailure('unavailable', status);
  return new ResendFailure('answer', status);
}

export function createResendApi(deps: ResendApiDeps): ResendApi {
  const fetcher = deps.fetch ?? globalThis.fetch;

  async function call(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await fetcher(`${RESEND_API_ORIGIN}${path}`, {
        method,
        redirect: 'manual',
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
        headers: {
          authorization: `Bearer ${deps.key}`,
          'user-agent': USER_AGENT,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ResendFailure('network');
    }
    const json = await readBounded(response);
    if (response.status >= 300 && response.status < 400) throw new ResendFailure('answer', response.status);
    if (!response.ok) throw failureOf(response.status, json, response.headers);
    return json;
  }

  return {
    async listReceived(input) {
      const query = new URLSearchParams({ limit: String(Math.max(1, Math.min(100, Math.floor(input.limit)))), start_date: new Date(input.since).toISOString() });
      if (input.until !== undefined) query.set('end_date', new Date(input.until).toISOString());
      if (input.after !== undefined) query.set('after', input.after);
      const json = record(await call('GET', `/emails/receiving?${query.toString()}`));
      if (json === null || !Array.isArray(json.data)) throw new ResendFailure('answer');
      const items: ReceivedListItem[] = [];
      for (const one of json.data) {
        const item = listItem(one);
        // A mail whose id or time cannot be read would stop reading at it for good: an answer this client cannot read.
        if (item === null) throw new ResendFailure('answer');
        items.push(item);
      }
      return { items, hasMore: json.has_more === true };
    },

    async getReceived(id) {
      if (!ID.test(id)) throw new ResendFailure('not-found');
      const email = receivedEmail(await call('GET', `/emails/receiving/${encodeURIComponent(id)}`));
      if (email === null || email.id !== id) throw new ResendFailure('answer');
      return email;
    },

    async download(url, maxBytes) {
      if (deps.download !== undefined) return deps.download(url, maxBytes);
      try {
        return (await safeFetch(url, { maxBytes, timeoutMs: DOWNLOAD_TIMEOUT_MS, userAgent: USER_AGENT })).body;
      } catch (error) {
        if (error instanceof SafeFetchError) {
          if (error.reason === 'too-large') throw new ResendFailure('too-large');
          // The link lasts about an hour: an expired one is read again from the mail.
          if (error.reason === 'status') throw new ResendFailure(error.status !== undefined && error.status >= 500 ? 'unavailable' : 'not-found', error.status ?? null);
          throw new ResendFailure('network');
        }
        throw error;
      }
    },

    async createWebhook(endpoint) {
      const json = record(await call('POST', '/webhooks', { endpoint, events: ['email.received'] }));
      const id = idOf(json?.id);
      const secret = text(json?.signing_secret, 512);
      if (id === null || secret === null || !secret.startsWith('whsec_')) throw new ResendFailure('answer');
      return { id, secret };
    },

    async deleteWebhook(id) {
      if (!ID.test(id)) return;
      try {
        await call('DELETE', `/webhooks/${encodeURIComponent(id)}`);
      } catch (error) {
        if (error instanceof ResendFailure && error.code === 'not-found') return;
        throw error;
      }
    },
  };
}
