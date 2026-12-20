// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AiRefusal, ai } from './ai.js';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('host.data.ai', () => {
  it('asks the server for words, as the person, and answers its data', async () => {
    const fetch = vi.fn(async () => answer(200, { data: { text: 'Hi', json: { title: 'Hi' }, repaired: false, tokens: 12, model: 'm' } }));
    vi.stubGlobal('fetch', fetch);
    const made = await ai.text({ prompt: 'Title', schema: { type: 'object' } });
    expect(made).toEqual({ text: 'Hi', json: { title: 'Hi' }, repaired: false, tokens: 12, model: 'm' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/ai/make/text');
    expect(JSON.parse(String(init.body))).toEqual({ prompt: 'Title', schema: { type: 'object' } });
  });

  it('throws a refusal with the server’s code and what it names beside it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(429, { error: { code: 'AI_ALLOWANCE_USED', message: 'You have used today’s AI allowance.', details: { resetsAt: 5 } } })));
    const refused = await ai.pictures({ prompt: 'A shop' }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(AiRefusal);
    expect(refused).toMatchObject({ status: 429, code: 'AI_ALLOWANCE_USED', details: { resetsAt: 5 } });
  });
});
