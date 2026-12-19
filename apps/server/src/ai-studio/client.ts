// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Adminium Studio's API (`studio-api@1` on adminium.app), as this server calls
 * it: four calls, each with the install's key, each answered as a JSON object
 * or as an `AppError` the routes pass on.
 *
 *   GET  {url}/presets?apps=key@version,…&addons=key@version,…&lang=de-DE
 *   GET  {url}/credits
 *   POST {url}/runs
 *   GET  {url}/runs/:id
 *
 * What Studio refuses (no credits, the pay-as-you-go cap, a run it cannot
 * make, a bad input) is passed on with its own words and status, and the
 * fields it names beside them (`reason`, `credits_needed`, `billing_url`…).
 * What fails on the way (Studio unreachable, its own error, an answer that is
 * no JSON, too slow) is a 502 or a 504 in this server's words. Neither ever
 * carries the key or Studio's address: a person sees only what Studio said.
 */
import { AppError } from '../errors.js';
import type { StudioConfig } from './config.js';

/** A read (presets, credits, a run's state): Studio answers these at once. */
export const STUDIO_READ_TIMEOUT_MS = 20_000;
/** A run: a model and a picture maker, one after the other. Studio's own steps time out before this. */
export const STUDIO_RUN_TIMEOUT_MS = 240_000;
/** The largest answer read: a run's pictures inline as base64. */
export const STUDIO_ANSWER_MAX_BYTES = 96 * 1024 * 1024;

export type StudioFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface StudioClientOptions {
  config: StudioConfig;
  /** Swapped in tests. */
  fetch?: StudioFetch;
  readTimeoutMs?: number;
  runTimeoutMs?: number;
}

/** Studio's error codes, in this server's spelling: what a page can tell apart. */
const CODES: Record<string, string> = {
  insufficient_quota: 'STUDIO_NO_CREDITS',
  rate_limit_exceeded: 'STUDIO_BUSY',
  unknown_preset: 'STUDIO_UNKNOWN_PRESET',
  invalid_request_error: 'STUDIO_INVALID',
  unprocessable: 'STUDIO_CANNOT_RUN',
  refused: 'STUDIO_DECLINED',
  not_implemented: 'STUDIO_NOT_AVAILABLE',
  unavailable: 'STUDIO_UNAVAILABLE',
  upstream_error: 'STUDIO_FAILED',
  not_found: 'STUDIO_NOT_FOUND',
};

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** What Studio said beside its words, kept when it is plain (a number, a word, a link). */
function sideFields(error: Record<string, unknown>): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [name, value] of Object.entries(error)) {
    if (name === 'message' || !/^[a-z_]{1,40}$/.test(name)) continue;
    if (value === null || typeof value === 'number' || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 2000)) out[name] = value;
  }
  return out;
}

/** The answer's body, refused once it passes the cap. */
async function readBody(response: Response): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > STUDIO_ANSWER_MAX_BYTES) throw new AppError(502, 'STUDIO_FAILED', 'Adminium Studio answered with more than this server reads.');
  if (response.body === null) return '';
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > STUDIO_ANSWER_MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new AppError(502, 'STUDIO_FAILED', 'Adminium Studio answered with more than this server reads.');
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** A refusal or a failure Studio answered, as this server passes it on. */
function refusalOf(status: number, body: unknown, retryAfter: string | null): AppError {
  const error = isObject(body) && isObject(body.error) ? body.error : null;
  const words = error !== null && typeof error.message === 'string' && error.message.trim() !== '' ? error.message.slice(0, 2000) : null;
  const type = error !== null && typeof error.type === 'string' ? error.type : null;
  const details = { ...(error === null ? {} : sideFields(error)), ...(retryAfter === null ? {} : { retry_after: retryAfter }) };
  // The install's key was not taken: nothing the person can change.
  if (status === 401) return new AppError(502, 'STUDIO_KEY_REFUSED', 'Adminium Studio did not accept this server’s key. Ask whoever runs this server.', details);
  // Studio will not serve this install now (stopped, not paid): its words, as a service that is not there.
  if (status === 403) return new AppError(503, 'STUDIO_UNAVAILABLE', words ?? 'Adminium Studio can’t be used from this server right now.', details);
  if (status >= 500) {
    // Its own words for what it knows (nothing charged, try again); a crash on its side in ours.
    const passed = status === 502 || status === 503 || status === 504;
    return new AppError(passed ? status : 502, (type !== null ? CODES[type] : undefined) ?? 'STUDIO_FAILED', passed && words !== null ? words : 'Adminium Studio failed on its side. Try again in a moment.', details);
  }
  return new AppError(status, (type !== null ? CODES[type] : undefined) ?? 'STUDIO_REFUSED', words ?? `Adminium Studio refused this (${String(status)}).`, details);
}

export interface StudioClient {
  /** The apps and the add-ons installed here, each `key@version`, as Studio fits its presets to them. */
  presets(input: { apps: readonly string[]; addons: readonly string[]; lang: string }): Promise<Record<string, unknown>>;
  credits(): Promise<Record<string, unknown>>;
  run(body: Record<string, unknown>): Promise<Record<string, unknown>>;
  runState(id: string): Promise<Record<string, unknown>>;
}

export function createStudioClient(opts: StudioClientOptions): StudioClient {
  const { config } = opts;
  const doFetch: StudioFetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const readTimeout = opts.readTimeoutMs ?? STUDIO_READ_TIMEOUT_MS;
  const runTimeout = opts.runTimeoutMs ?? STUDIO_RUN_TIMEOUT_MS;

  async function call(method: 'GET' | 'POST', path: string, body: Record<string, unknown> | undefined, timeoutMs: number): Promise<Record<string, unknown>> {
    const signal = AbortSignal.timeout(timeoutMs);
    let response: Response;
    let text: string;
    try {
      response = await doFetch(`${config.url}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${config.key}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error',
        signal,
      });
      text = await readBody(response);
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (signal.aborted) throw new AppError(504, 'STUDIO_TIMEOUT', 'Adminium Studio took too long to answer. Try again in a moment.');
      throw new AppError(502, 'STUDIO_UNREACHABLE', 'Adminium Studio could not be reached. Try again in a moment.');
    }
    let parsed: unknown = null;
    try {
      parsed = text === '' ? null : JSON.parse(text);
    } catch {
      parsed = null;
    }
    if (!response.ok) throw refusalOf(response.status, parsed, response.headers.get('retry-after'));
    if (!isObject(parsed)) throw new AppError(502, 'STUDIO_FAILED', 'Adminium Studio answered with something this server does not read.');
    return parsed;
  }

  return {
    presets: ({ apps, addons, lang }) => call('GET', `/presets?${new URLSearchParams({ apps: apps.join(','), addons: addons.join(','), lang }).toString()}`, undefined, readTimeout),
    credits: () => call('GET', '/credits', undefined, readTimeout),
    run: (body) => call('POST', '/runs', body, runTimeout),
    runState: (id) => call('GET', `/runs/${encodeURIComponent(id)}`, undefined, readTimeout),
  };
}
