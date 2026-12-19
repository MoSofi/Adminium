// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setStudioAvailable } from '../studioAvailable.js';
import { StudioRefusal, studio } from './studio.js';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  setStudioAvailable(false);
});

describe('host.data.studio', () => {
  it('is available only when the shell said so', () => {
    expect(studio.available).toBe(false);
    setStudioAvailable(true);
    expect(studio.available).toBe(true);
  });

  it('runs a preset through the server, as the person', async () => {
    const fetch = vi.fn(async () => answer(200, { id: 'run_1', state: 'done', results: [] }));
    vi.stubGlobal('fetch', fetch);
    const run = await studio.run({ preset: 'crm/follow-up', inputs: { photo: { fileId: 'f1' } }, record: { connectionId: 'c1', table: 'deals', id: 1 } });
    expect(run.id).toBe('run_1');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/ai/studio/runs');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ preset: 'crm/follow-up', inputs: { photo: { fileId: 'f1' } }, record: { connectionId: 'c1', table: 'deals', id: 1 } });
  });

  it('throws a refusal with Studio’s words and what it names beside them', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(429, { error: { code: 'STUDIO_NO_CREDITS', message: 'This needs 4 credits.', details: { billing_url: 'https://adminium.app/account/billing/' } } })));
    const refused = await studio.credits().catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(StudioRefusal);
    expect(refused).toMatchObject({ status: 429, code: 'STUDIO_NO_CREDITS', message: 'This needs 4 credits.', details: { billing_url: 'https://adminium.app/account/billing/' } });
  });
});
