// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The install's legal texts through the client: the read of the newest
 * version and of one by number, the config's `legal` part, and the two
 * refusals an order's version can meet, surfaced as themselves with the
 * newest number (never as an upstream failure, which a page would retry).
 */
import { describe, expect, it, vi } from 'vitest';

import { PUBLIC_ERROR_CODES, PublicApiError, createPublicClient, type PublicConfig, type PublicLegalTexts } from '../src/index.js';

const TEXTS: PublicLegalTexts = {
  version: 3,
  publishedAt: '2026-12-01T09:00:00.000Z',
  texts: { terms: { body: 'Terms three', source: 'own' }, privacy: { body: 'Privacy', source: 'server' } },
  identity: { name: 'Kestrel Cycles', email: 'hi@kestrel-cycles.dev' },
};

function clientOver(handler: (url: string) => Response | unknown) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    const out = handler(String(url));
    return out instanceof Response ? out : new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const client = createPublicClient({ baseUrl: 'https://shop.example', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch })!;
  return { client, calls };
}

const refusal = (status: number, code: string, params?: Record<string, unknown>) =>
  new Response(JSON.stringify({ error: { code, message: 'nope', ...(params === undefined ? {} : { params }) } }), { status, headers: { 'content-type': 'application/json' } });

describe('the legal texts', () => {
  it('reads the newest version, never from a cache', async () => {
    const { client, calls } = clientOver(() => ({ data: TEXTS }));
    expect(await client.legal()).toEqual(TEXTS);
    await client.legal();
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/legal', '/api/v1/public/legal']);
  });

  it('reads one version by its number, and refuses a number that is none before asking', async () => {
    const { client, calls } = clientOver((url) => (url.endsWith('/versions/2') ? { data: { ...TEXTS, version: 2 } } : refusal(404, 'PUBLIC_REF_NOT_FOUND')));
    expect((await client.legal({ version: 2 })).version).toBe(2);
    await expect(client.legal({ version: 7 })).rejects.toMatchObject({ code: 'PUBLIC_REF_NOT_FOUND', status: 404 });
    for (const bad of [0, -1, 1.5, Number.NaN]) await expect(client.legal({ version: bad })).rejects.toBeInstanceOf(RangeError);
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/legal/versions/2', '/api/v1/public/legal/versions/7']);
  });

  it('passes a signal on', async () => {
    const { client, calls } = clientOver(() => ({ data: TEXTS }));
    const controller = new AbortController();
    await client.legal({ signal: controller.signal });
    expect(calls[0]!.init?.signal).toBe(controller.signal);
  });

  it('answers no version while nothing is published', async () => {
    const none: PublicLegalTexts = { version: null, publishedAt: null, texts: {}, identity: null };
    const { client } = clientOver(() => ({ data: none }));
    expect(await client.legal()).toEqual(none);
  });

  it('keeps the config’s legal part, typed', async () => {
    const config = { version: 1, side: 'customer', timezone: 'Europe/Berlin', currency: 'EUR', claim: null, refs: {}, legal: { scope: 'mfs_1', version: 3, legalVersion: { shop_orders: 'legal_version' } } };
    const { client } = clientOver(() => ({ data: config }));
    const read: PublicConfig = await client.config();
    expect(read.legal).toEqual({ scope: 'mfs_1', version: 3, legalVersion: { shop_orders: 'legal_version' } });
  });
});

describe('an order’s legal texts version refused', () => {
  it('surfaces LEGAL_VERSION_MOVED as itself, with the newest number', async () => {
    expect(PUBLIC_ERROR_CODES).toEqual(expect.arrayContaining(['LEGAL_VERSION_MOVED', 'LEGAL_VERSION_FIXED', 'PUBLIC_REVIEW_DONE', 'PUBLIC_REVIEW_NOT_YET']));
    const { client } = clientOver(() => refusal(409, 'LEGAL_VERSION_MOVED', { latest: 4 }));
    const error = await client.create('orders', { email: 'a@b.dev', legal_version: 3 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PublicApiError);
    const refused = error as PublicApiError;
    expect(refused.code).toBe('LEGAL_VERSION_MOVED');
    expect(refused.status).toBe(409);
    expect(refused.params).toEqual({ latest: 4 });
    expect(refused.legalVersionMoved).toEqual({ latest: 4 });
    expect(refused.isTransient).toBe(false);
  });

  it('reads no number where the server named none, and nothing on any other code', () => {
    expect(new PublicApiError('LEGAL_VERSION_MOVED', 409, 'x', undefined, { latest: 'four' }).legalVersionMoved).toEqual({ latest: null });
    expect(new PublicApiError('LEGAL_VERSION_MOVED', 409, 'x').legalVersionMoved).toEqual({ latest: null });
    expect(new PublicApiError('LEGAL_VERSION_FIXED', 409, 'x', undefined, { column: 'legal_version' }).legalVersionMoved).toBeNull();
  });

  it('surfaces LEGAL_VERSION_FIXED as itself, with its column', async () => {
    const { client } = clientOver(() => refusal(409, 'LEGAL_VERSION_FIXED', { column: 'legal_version' }));
    await expect(client.update('orders', '7', { legal_version: 2 })).rejects.toMatchObject({ code: 'LEGAL_VERSION_FIXED', status: 409, params: { column: 'legal_version' } });
  });
});
