// SPDX-License-Identifier: MIT
/**
 * The dashboard's own errors, given to its own server: once a minute at most,
 * and never the ones nobody can fix (a refusal the server gave, a lost
 * connection, a file an update took away).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures.js';

let posted: { url: string; body: Record<string, unknown> }[];
let tell: typeof import('./browserErrors.js').tellError;
let ApiError: typeof import('./api.js').ApiError;

beforeEach(async () => {
  vi.resetModules();
  posted = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    posted.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return jsonResponse(200, {});
  }));
  ({ tellError: tell } = await import('./browserErrors.js'));
  ({ ApiError } = await import('./api.js'));
});
afterEach(() => vi.unstubAllGlobals());

describe('tellError', () => {
  it('gives an error to the server it came from, with the screen it was on', async () => {
    await tell(new TypeError('x is undefined'), '/p/$slug');
    expect(posted).toEqual([{ url: expect.stringMatching(/\/api\/v1\/error-reports\/browser$/) as string, body: { name: 'TypeError', message: 'x is undefined', stack: expect.any(String) as string, screen: '/p/$slug' } }]);
  });

  it('says the same one again only after a minute', async () => {
    const error = new TypeError('x');
    for (const at of [0, 1_000, 59_999]) await tell(error, undefined, at);
    expect(posted).toHaveLength(1);
    await tell(error, undefined, 60_000);
    expect(posted).toHaveLength(2);
  });

  it('keeps quiet about what is no fault of the page', async () => {
    await tell(new ApiError(500, 'INTERNAL', 'no', 'req_1'), '/');
    await tell(new TypeError('Failed to fetch'), '/');
    await tell(new TypeError('Failed to fetch dynamically imported module: https://x.example/assets/a.js'), '/');
    await tell(Object.assign(new Error('called off'), { name: 'AbortError' }), '/');
    await tell('a word', '/');
    await tell(undefined, '/');
    expect(posted).toEqual([]);
  });

  it('is never an error itself, and stops at thirty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    for (let i = 0; i < 40; i += 1) {
      const error = new Error('x');
      error.stack = `Error: ${String(i)}`;
      await expect(tell(error, '/')).resolves.toBeUndefined();
    }
    expect(fetch).toHaveBeenCalledTimes(30);
  });
});
