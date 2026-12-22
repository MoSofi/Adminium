// SPDX-License-Identifier: MIT
/** The booking door as a page calls it: who, which class and what pays, and nothing else; a refusal thrown with its reason. */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient, PublicApiError } from '../src/index.js';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function client(handler: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return handler();
  });
  return { c: createPublicClient({ baseUrl: 'https://studio.example.com', publishableKey: 'adm_pub_x', fetch: fetch as unknown as typeof globalThis.fetch, humanCheck: false })!, calls };
}
const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

describe('the booking door', () => {
  it('books with the key, the way and the spot, for the signed-in person', async () => {
    const answer = { booking: { id: 7 }, created: true, used: { way: 'pack', name: 'Ten Classes' } };
    const { c, calls } = client(() => json(201, { data: answer }));
    expect(await c.book.place('bookings_verified', 3, { way: 'pack', id: '12', spot: '8', key: 'k'.repeat(22) })).toEqual(answer);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/book/bookings_verified/3');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ key: 'k'.repeat(22), way: 'pack', id: '12', spot: '8' });
    expect(header(calls[0]!.init, 'x-adminium-public-for')).toBeNull();
    expect(header(calls[0]!.init, 'authorization')).toBe('Bearer adm_pub_x');
  });

  it('names the child it is for in a header, on every call', async () => {
    const { c, calls } = client(() => json(200, { data: [] }));
    await c.book.mine('bookings_verified', { for: 5 });
    await c.book.sheet('bookings_verified', 'a/b', { for: 5 });
    await c.book.cancel('bookings_verified', 3, { accept: 'late', reasonToShow: true }, { for: 5 });
    expect(calls.map((call) => header(call.init, 'x-adminium-public-for'))).toEqual(['5', '5', '5']);
    expect(calls[1]!.url).toBe('https://studio.example.com/api/v1/public/book/bookings_verified/a%2Fb');
    expect(calls[2]!.url).toBe('https://studio.example.com/api/v1/public/book/bookings_verified/3/cancel');
    expect(JSON.parse(String(calls[2]!.init.body))).toEqual({ accept: 'late', reasonToShow: true });
  });

  it('waits, gives the place in line up, and lists what is waited for', async () => {
    const { c, calls } = client(() => json(200, { data: [] }));
    await c.book.wait('bookings_verified', 3);
    await c.book.leave('bookings_verified', 3, { for: 5 });
    await c.book.waiting('bookings_verified');
    expect(calls.map((call) => [call.init.method ?? 'GET', call.url.replace('https://studio.example.com/api/v1/public/book', '')])).toEqual([
      ['POST', '/bookings_verified/3/wait'],
      ['DELETE', '/bookings_verified/3/wait'],
      ['GET', '/bookings_verified/waiting'],
    ]);
    expect(header(calls[1]!.init, 'x-adminium-public-for')).toBe('5');
  });

  it('asks how the person stands: new here, or stopped until a day', async () => {
    const answer = { newcomer: true };
    const { c, calls } = client(() => json(200, { data: answer }));
    expect(await c.book.me('bookings_verified', { for: 5 })).toEqual(answer);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/book/bookings_verified/me');
    expect(header(calls[0]!.init, 'x-adminium-public-for')).toBe('5');
  });

  it('throws a refusal with its reason', async () => {
    const { c } = client(() => json(409, { error: { code: 'PUBLIC_BOOK_REFUSED', message: 'late', params: { reason: 'late', loses: { kind: 'credit', mark: false, fee: null } } } }));
    const refused = await c.book.cancel('bookings_verified', 3, { accept: 'free' }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(PublicApiError);
    expect((refused as PublicApiError).code).toBe('PUBLIC_BOOK_REFUSED');
    expect((refused as PublicApiError).params['reason']).toBe('late');
  });
});
