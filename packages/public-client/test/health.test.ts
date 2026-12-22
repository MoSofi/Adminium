// SPDX-License-Identifier: MIT
/** Health questions and proofs from an app's own screens: what is sent where, and that a file is the body itself. */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient, PUBLIC_ERROR_CODES } from '../src/index.js';

function over(answer: unknown, status = 200) {
  const asked: { url: string; method: string; body: unknown; headers: Record<string, string> }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    asked.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body, headers: (init?.headers ?? {}) as Record<string, string> });
    return new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } });
  });
  return { client: createPublicClient({ baseUrl: 'https://x', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch })!, asked };
}

describe('health questions', () => {
  it('are read, answered, agreed to, confirmed and withdrawn, for oneself or a child', async () => {
    const { client, asked } = over({ data: { state: 'kept', version: 2 } });
    await client.health.mine();
    await client.health.mine({ for: '3' });
    await client.health.answer({ language: 'de-DE', values: { qany: 'no' }, consent: true, version: 2 });
    await client.health.agree({ for: '4', consent: true, version: 2, seen: 'm1' });
    await client.health.confirm({ consent: true, version: 2, seen: 'm1' });
    await client.health.withdraw({ for: '3' });
    expect(asked.map((one) => `${one.method} ${one.url.slice('https://x/api/v1/public'.length)}`)).toEqual([
      'GET /health',
      'GET /health?for=3',
      'PUT /health',
      'POST /health/agree',
      'POST /health/confirm',
      'DELETE /health?for=3',
    ]);
    expect(JSON.parse(String(asked[3]!.body))).toEqual({ for: '4', consent: true, version: 2, seen: 'm1' });
    // What was said travels in the body alone.
    expect(JSON.parse(String(asked[2]!.body))).toEqual({ language: 'de-DE', values: { qany: 'no' }, consent: true, version: 2 });
  });

  it('say why they were refused', async () => {
    expect(PUBLIC_ERROR_CODES).toContain('PUBLIC_HEALTH_REFUSED');
    const { client } = over({ error: { code: 'PUBLIC_HEALTH_REFUSED', message: 'no', params: { reason: 'version' } } }, 409);
    await expect(client.health.confirm({ consent: true, version: 1, seen: 'm1' })).rejects.toMatchObject({ code: 'PUBLIC_HEALTH_REFUSED', params: { reason: 'version' } });
  });
});

describe('a proof', () => {
  it('is the body itself, and never sent with its name', async () => {
    const { client, asked } = over({ data: { open: true, until: null, given: true, kinds: ['pdf'], maxBytes: 5 } });
    const file = new Blob(['%PDF'], { type: 'application/pdf' });
    await client.proofs.state('requests', 7);
    expect((await client.proofs.give('requests', 7, file)).given).toBe(true);
    await client.proofs.takeBack('requests', 7);
    expect(asked.map((one) => `${one.method} ${one.url}`)).toEqual(['GET https://x/api/v1/public/proofs/requests/7', 'POST https://x/api/v1/public/proofs/requests/7', 'DELETE https://x/api/v1/public/proofs/requests/7']);
    expect(asked[1]!.body).toBe(file);
    expect(asked[1]!.headers['content-type']).toBe('application/pdf');
  });
});
