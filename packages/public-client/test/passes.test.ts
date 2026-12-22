// SPDX-License-Identifier: MIT
/** Passes from an app's screens: what is sent where, and never a code in an address. */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient } from '../src/index.js';

describe('passes', () => {
  it('reads one of mine or a child\'s, and lets in by what was scanned', async () => {
    const asked: string[] = [];
    const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      asked.push(`${init?.method ?? 'GET'} ${String(url).slice('https://x/api/v1/public'.length)}${init?.body === undefined ? '' : ` ${String(init.body)}`} ${new Headers(init?.headers).get('x-adminium-csrf') ?? '-'}`);
      return new Response(JSON.stringify({ data: { ok: false, why: 'rules', at: null, place: null, sign: { text: '2' } } }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const client = createPublicClient({ baseUrl: 'https://x', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch, csrfToken: 'tok' })!;
    await client.passes.of(7);
    await client.passes.of('7', { for: '3' });
    expect(await client.passes.enter('ABCD')).toMatchObject({ why: 'rules', sign: { text: '2' } });
    await client.passes.enter('ABCD', { name: 'Marlene Otto', text: '2' });
    expect(asked).toEqual(['GET /passes/7 -', 'GET /passes/7?for=3 -', 'POST /passes/enter {"value":"ABCD"} tok', 'POST /passes/enter {"value":"ABCD","sign":{"name":"Marlene Otto","text":"2"}} tok']);
  });
});
