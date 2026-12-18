// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The enrol door (plan 92 LA36), as a page calls it: the course and the way
 * in the address and the body, nothing else of the enrolment; the answer as
 * the door gives it; a refusal thrown with its reason.
 */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient, PublicApiError } from '../src/index.js';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function client(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    return handler(String(url), init);
  });
  const c = createPublicClient({ baseUrl: 'https://studio.example.com', publishableKey: 'adm_pub_x', fetch: fetch as unknown as typeof globalThis.fetch, humanCheck: false })!;
  return { c, calls };
}

describe('the enrol door', () => {
  it('sends the course and the way, and answers the enrolment as the door gives it', async () => {
    const answer = { enrolment: { id: 7, course_id: 3, state: 'active' }, way: 'free', created: true };
    const { c, calls } = client(() => json(201, { data: answer }));
    expect(await c.enrol('enrolments_verified', 3, { way: 'free' })).toEqual(answer);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/enrol/enrolments_verified/3');
    expect(calls[0]!.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ way: 'free' });
  });

  it('names the membership a credit is spent of, and throws a refusal with its reason', async () => {
    const { c, calls } = client(() => json(409, { error: { code: 'PUBLIC_ENROL_REFUSED', message: 'none left', params: { reason: 'credits' } } }));
    const refused = await c.enrol('enrolments_verified', 'a/b', { way: 'credit', membership: '12' }).catch((error: unknown) => error);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/enrol/enrolments_verified/a%2Fb');
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ way: 'credit', membership: '12' });
    expect(refused).toBeInstanceOf(PublicApiError);
    expect((refused as PublicApiError).code).toBe('PUBLIC_ENROL_REFUSED');
  });
});
