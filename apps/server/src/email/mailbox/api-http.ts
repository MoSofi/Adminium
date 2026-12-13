// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The few HTTPS calls a Microsoft or Google mailbox needs: bounded in time and
 * in size, redirects refused, and every failure a stable code.
 *
 * The addresses called are fixed ({@link MAILBOX_ENDPOINTS}); a test points them
 * at a local fake. No address a person typed is ever called, so this needs no
 * host guard: the one value that reaches a path, a Microsoft directory, is
 * checked against {@link MAILBOX_TENANT} first.
 *
 * Nothing logged here carries a token: a failure keeps the provider's error
 * word and at most 200 characters of its own description, never a header.
 */
import type { ImapStep } from './imap-client.js';

/** Where the providers are. */
export interface MailboxEndpoints {
  /** Microsoft's sign-in: `/{directory}/oauth2/v2.0/authorize` and `/token`. */
  microsoftLogin: string;
  /** Microsoft Graph. */
  graph: string;
  /** Google's sign-in page. */
  googleAuth: string;
  /** Google's token endpoint. */
  googleToken: string;
  /** The Gmail API. */
  gmail: string;
}

export const MAILBOX_ENDPOINTS: MailboxEndpoints = {
  microsoftLogin: 'https://login.microsoftonline.com',
  graph: 'https://graph.microsoft.com',
  googleAuth: 'https://accounts.google.com',
  googleToken: 'https://oauth2.googleapis.com',
  gmail: 'https://gmail.googleapis.com',
};

/** A Microsoft directory: a GUID, a domain, or `organizations`. Never a path. */
export const MAILBOX_TENANT = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,126}[A-Za-z0-9])?$/;

/** Why a Microsoft or Google call stopped. Stable: the screen words each one. */
export const API_FAILURES = [
  /** The sign-in ended at the provider: revoked, expired, a password changed, or an admin's policy. A person signs in again. */
  'signed-out',
  /** The provider refused this server's app: its secret expired or was replaced, or the app was removed. */
  'app-refused',
  /** Signed in, but this mailbox may not be read: a permission was taken back, or access to a shared mailbox removed. */
  'no-access',
  /** The provider asked to slow down. */
  'rate-limited',
  /** The provider answered with an error, or with what this reader does not take. */
  'provider-error',
  /** The provider could not be reached. */
  'unreachable',
  'timeout',
] as const;
export type ApiFailureCode = (typeof API_FAILURES)[number];

export class ApiFailure extends Error {
  override readonly name = 'ApiFailure';

  constructor(
    readonly step: ImapStep,
    readonly code: ApiFailureCode,
    /** The provider's own words, safe to show; null when there are none. */
    readonly detail: string | null = null,
  ) {
    super(`${step}: ${code}${detail === null ? '' : ` (${detail})`}`);
  }
}

export interface ApiResponse {
  status: number;
  headers: Headers;
  body: Buffer;
  /** The body was longer than the limit: what is here is its start. */
  truncated: boolean;
}

export interface ApiRequest {
  method: 'GET' | 'POST';
  headers?: Record<string, string> | undefined;
  /** A form, for a token call. */
  form?: Record<string, string> | undefined;
  /** A body of its own, sent as `contentType` (a message to send). */
  body?: { contentType: string; data: string | Uint8Array<ArrayBuffer> } | undefined;
  /** The most bytes read of the answer. */
  limit: number;
  /** Epoch ms after which the call is given up. */
  deadline: number;
  step: ImapStep;
}

/** One call. Tests give their own; the real one is {@link fetchApi}. */
export type ApiFetch = (url: string, request: ApiRequest) => Promise<ApiResponse>;

/** One call at most this long, inside the poll's own deadline. */
const CALL_MS = 20_000;

async function readUpTo(response: Response, limit: number): Promise<{ body: Buffer; truncated: boolean }> {
  const reader = response.body?.getReader();
  if (reader === undefined) return { body: Buffer.alloc(0), truncated: false };
  const parts: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return { body: Buffer.concat(parts), truncated: false };
    parts.push(Buffer.from(value));
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      return { body: Buffer.concat(parts).subarray(0, limit), truncated: true };
    }
  }
}

export const fetchApi: ApiFetch = async (url, request) => {
  const left = Math.min(CALL_MS, request.deadline - Date.now());
  if (left <= 0) throw new ApiFailure(request.step, 'timeout');
  const headers: Record<string, string> = { accept: 'application/json', ...request.headers };
  let body: string | Uint8Array<ArrayBuffer> | undefined;
  if (request.form !== undefined) {
    headers['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(request.form).toString();
  } else if (request.body !== undefined) {
    headers['content-type'] = request.body.contentType;
    body = request.body.data;
  }
  let response: Response;
  try {
    response = await fetch(url, { method: request.method, headers, ...(body === undefined ? {} : { body }), redirect: 'error', signal: AbortSignal.timeout(left) });
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    throw new ApiFailure(request.step, name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'unreachable');
  }
  try {
    const read = await readUpTo(response, request.limit);
    return { status: response.status, headers: response.headers, ...read };
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    throw new ApiFailure(request.step, name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'unreachable');
  }
};

/** The answer's JSON object, or null when it is not one. */
export function jsonOf(response: ApiResponse): Record<string, unknown> | null {
  if (response.truncated) return null;
  try {
    const value: unknown = JSON.parse(response.body.toString('utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Plain words to show: printable, at most 200 characters. */
export function plainDetail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/[^\x20-\x7e\u00a0-\uffff]+/g, ' ').trim();
  return text.length === 0 ? null : text.slice(0, 200);
}

/** The error word and description of a provider's error answer: OAuth's (`error`) or Graph's and Gmail's (`error.code`). */
export function errorOf(response: ApiResponse): { word: string | null; detail: string | null } {
  const json = jsonOf(response);
  if (json === null) return { word: null, detail: null };
  const error = json['error'];
  if (typeof error === 'string') return { word: error, detail: plainDetail(json['error_description']) };
  if (typeof error === 'object' && error !== null) {
    const nested = error as Record<string, unknown>;
    const word = typeof nested['code'] === 'string' ? nested['code'] : typeof nested['status'] === 'string' ? nested['status'] : null;
    return { word, detail: plainDetail(nested['message']) };
  }
  return { word: null, detail: null };
}

/** A failure for an answer that is not a success, by its status. */
export function failureOf(response: ApiResponse, step: ImapStep): ApiFailure {
  const { detail } = errorOf(response);
  if (response.status === 401) return new ApiFailure(step, 'signed-out', detail);
  if (response.status === 403 || response.status === 404) return new ApiFailure(step, 'no-access', detail);
  if (response.status === 429) return new ApiFailure(step, 'rate-limited', detail);
  return new ApiFailure(step, 'provider-error', detail ?? `HTTP ${response.status}`);
}
