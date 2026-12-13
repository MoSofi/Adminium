// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A support desk's customer side, as a help centre uses it: the asker's
 * requests and threads, the web form with its human check and refusals, the
 * guest's confirm link, a new personal link, and the help search.
 *
 * What a caller depends on and cannot see: a request that isn't theirs is an
 * ordinary `null`; a form the desk refused is an ordinary `{ ok: false }`
 * naming why; an ended confirm link is `false`; a guest's form is retried
 * once with a solved proof when the server asks for one.
 */
import { describe, expect, it, vi } from 'vitest';

import { PublicApiError, createPublicClient, type PublicClient } from '../src/index.js';

type Handler = (url: string, init?: RequestInit) => unknown;

function client(handler: Handler, humanCheck = false): { c: PublicClient; calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    const out = handler(String(url), init);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return { c: createPublicClient({ baseUrl: 'https://help.example.com', publishableKey: 'adm_pub_x', fetch: fetch as unknown as typeof globalThis.fetch, humanCheck })!, calls };
}

const err = (status: number, code: string, params?: Record<string, unknown>) =>
  new Response(JSON.stringify({ error: { code, message: 'nope', ...(params === undefined ? {} : { params }) } }), { status, headers: { 'content-type': 'application/json' } });

const body = (init: RequestInit | undefined) => JSON.parse(String(init?.body)) as Record<string, unknown>;

const LINE = {
  code: 'HH-3506',
  subject: 'Thermostat loses its schedule',
  state: 'waiting',
  topicId: 't1',
  language: 'en-US',
  createdAt: '2026-11-16T09:00:00.000Z',
  updatedAt: '2026-11-17T08:00:00.000Z',
  solvedAt: null,
  closedAt: null,
  followsUp: null,
  reopenUntil: null,
  canSolve: true,
  replyFollowsUp: false,
};

describe('the requests and their threads', () => {
  it('lists the asker’s requests and reads one by its code', async () => {
    const { c, calls } = client((url) =>
      url.endsWith('/requests') ? { data: [LINE] } : { data: { request: LINE, messages: [{ id: 'm1', side: 'agent', author: 'Maya', body: 'Hello', at: null, files: [] }] } },
    );
    expect(await c.desk.requests()).toEqual([LINE]);
    const thread = await c.desk.request('HH-3506');
    expect(thread?.messages[0]?.author).toBe('Maya');
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/desk/requests', '/api/v1/public/desk/requests/HH-3506']);
  });

  it('reads a request that isn’t theirs as null, and lets a sign-in refusal through', async () => {
    const { c } = client((url) => (url.endsWith('/requests') ? err(403, 'PUBLIC_CLAIM_LEVEL') : err(404, 'PUBLIC_REF_NOT_FOUND')));
    expect(await c.desk.request('HH-9999')).toBeNull();
    await expect(c.desk.requests()).rejects.toMatchObject({ code: 'PUBLIC_CLAIM_LEVEL' });
  });

  it('replies with the page’s retry key, and solves and reopens by code', async () => {
    const { c, calls } = client((url) => (url.endsWith('/reply') ? { data: { code: 'HH-3530', followsUp: 'HH-3379', created: true } } : { data: { state: url.endsWith('/solve') ? 'solved' : 'open' } }));
    expect(await c.desk.reply('HH-3379', { body: 'It came back', retryKey: 'k'.repeat(20) })).toEqual({ code: 'HH-3530', followsUp: 'HH-3379', created: true });
    expect(body(calls[0]!.init)).toEqual({ body: 'It came back', retryKey: 'k'.repeat(20) });
    expect(await c.desk.solve('HH-3506')).toEqual({ state: 'solved' });
    expect(await c.desk.reopen('HH-3506')).toEqual({ state: 'open' });
    expect(calls.map((call) => [call.init?.method, new URL(call.url).pathname])).toEqual([
      ['POST', '/api/v1/public/desk/requests/HH-3379/reply'],
      ['POST', '/api/v1/public/desk/requests/HH-3506/solve'],
      ['POST', '/api/v1/public/desk/requests/HH-3506/reopen'],
    ]);
  });

  it('escapes a code in the address', async () => {
    const { c, calls } = client(() => err(404, 'PUBLIC_REF_NOT_FOUND'));
    await c.desk.request('a/../b');
    expect(new URL(calls[0]!.url).pathname).toBe('/api/v1/public/desk/requests/a%2F..%2Fb');
  });
});

describe('the web form', () => {
  const FORM = { subject: 'Doorbell goes offline', body: 'Every night', name: 'Ruth', email: 'ruth@example.org', retryKey: 'r'.repeat(20) };

  it('sends a guest’s form and says it waits for the confirm press', async () => {
    const { c, calls } = client(() => ({ data: { code: null, created: true, waitsForConfirm: true } }));
    expect(await c.desk.send(FORM)).toEqual({ ok: true, code: null, created: true, waitsForConfirm: true });
    expect(body(calls[0]!.init)).toEqual(FORM);
  });

  it('answers a refusal the desk named as an ordinary outcome, and anything else as an error', async () => {
    for (const reason of ['off', 'mail', 'topic', 'column', 'language', 'address'] as const) {
      const { c } = client(() => err(reason === 'mail' ? 503 : 400, 'PUBLIC_WRITE_REFUSED', { reason }));
      expect(await c.desk.send(FORM)).toEqual({ ok: false, reason });
    }
    const { c } = client(() => err(429, 'RATE_LIMITED'));
    await expect(c.desk.send(FORM)).rejects.toBeInstanceOf(PublicApiError);
  });

  it('solves the human check once, when the server asks for it', async () => {
    let posts = 0;
    const { c, calls } = client((url) => {
      if (url.includes('/challenge')) return { data: { id: 'ch1', algorithm: 'sha256-prefix', salt: 's', difficulty: 1, expiresAt: Date.now() + 60_000 } };
      posts += 1;
      return posts === 1 ? err(403, 'PUBLIC_PROOF_REQUIRED') : { data: { code: null, created: true, waitsForConfirm: true } };
    }, true);
    expect(await c.desk.send(FORM)).toMatchObject({ ok: true });
    const sent = calls.filter((call) => call.url.endsWith('/desk/requests'));
    expect(sent).toHaveLength(2);
    expect((sent[1]!.init?.headers as Record<string, string>)['x-adminium-proof']).toMatch(/^ch1\./);
  });

  it('asks for the confirm mail again and takes a request back by its retry key', async () => {
    const { c, calls } = client((url) => (url.endsWith('/withdraw') ? { data: { withdrawn: true } } : { data: {} }));
    await c.desk.confirmAgain('r'.repeat(20));
    expect(await c.desk.withdraw('r'.repeat(20))).toBe(true);
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/desk/requests/confirm-again', '/api/v1/public/desk/requests/withdraw']);
    expect(body(calls[1]!.init)).toEqual({ retryKey: 'r'.repeat(20) });
  });
});

describe('the links in a desk’s mail', () => {
  it('peeks and takes a confirm link, an ended one as false', async () => {
    const { c, calls } = client((url) => (url.endsWith('/take') ? err(410, 'LINK_EXPIRED') : { data: {} }));
    expect(await c.desk.peekConfirm('t'.repeat(43))).toBe(true);
    expect(await c.desk.confirm('t'.repeat(43))).toBe(false);
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/claim/row-confirm/peek', '/api/v1/public/claim/row-confirm/take']);
  });

  it('asks for a new personal link with the ended one’s code', async () => {
    const { c, calls } = client(() => new Response(JSON.stringify({ data: {} }), { status: 202, headers: { 'content-type': 'application/json' } }));
    await c.desk.renewLink('ABCDEFGHJKLMNPQRSTUV');
    expect(new URL(calls[0]!.url).pathname).toBe('/api/v1/public/claim/row-link/renew');
    expect(body(calls[0]!.init)).toEqual({ code: 'ABCDEFGHJKLMNPQRSTUV' });
  });
});

describe('the help search', () => {
  it('searches and lists the popular articles, in a language when asked', async () => {
    const { c, calls } = client(() => ({ data: [{ id: 'a1', title: 'Pairing', summary: null, slug: 'pairing', language: 'en-US' }] }));
    expect(await c.desk.search('door bell', { language: 'de-DE' })).toHaveLength(1);
    await c.desk.popular();
    expect(calls.map((call) => { const u = new URL(call.url); return u.pathname + u.search; })).toEqual(['/api/v1/public/desk/help/search?q=door+bell&language=de-DE', '/api/v1/public/desk/help/popular']);
  });
});

describe('the customer’s files, the confirm that opens, and the product', () => {
  const file = (bytes: string, disposition: string) => new Response(bytes, { status: 200, headers: { 'content-disposition': disposition } });

  it('sends a file as the body with its name, and names the ids in the form and the reply', async () => {
    const { c, calls } = client((url) =>
      url.includes('/desk/files') ? { data: { id: 'up1', name: 'receipt.pdf', size: 4, kind: 'pdf' } } : url.endsWith('/reply') ? { data: { code: 'HH-3506', followsUp: null, created: false } } : { data: { code: 'HH-3507', created: true, waitsForConfirm: false } },
    );
    const sent = await c.desk.uploadFile(new Blob(['%PDF'], { type: 'application/pdf' }), { name: 'receipt.pdf' });
    expect(sent).toEqual({ id: 'up1', name: 'receipt.pdf', size: 4, kind: 'pdf' });
    expect(new URL(calls[0]!.url).pathname + new URL(calls[0]!.url).search).toBe('/api/v1/public/desk/files?name=receipt.pdf');
    expect(calls[0]!.init?.method).toBe('POST');
    expect(calls[0]!.init?.body).toBeInstanceOf(Blob);
    expect((calls[0]!.init?.headers as Record<string, string>)['content-type']).toBe('application/pdf');
    await c.desk.send({ subject: 'Broken', body: 'It broke', name: 'Ada', email: 'ada@example.com', files: ['up1'], retryKey: 'r'.repeat(20) });
    expect(body(calls[1]!.init)['files']).toEqual(['up1']);
    await c.desk.reply('HH-3506', { body: 'Here it is', retryKey: 'k'.repeat(20), files: ['up1'] });
    expect(body(calls[2]!.init)).toEqual({ body: 'Here it is', retryKey: 'k'.repeat(20), files: ['up1'] });
  });

  it('answers a form refused for its files as an ordinary outcome', async () => {
    const { c } = client(() => err(400, 'PUBLIC_WRITE_REFUSED', { reason: 'files' }));
    expect(await c.desk.send({ subject: 'S', body: 'B', name: 'A', email: 'a@example.com', files: ['gone'], retryKey: 'r'.repeat(20) })).toEqual({ ok: false, reason: 'files' });
  });

  it('opens the request a confirm press proved, and says when nothing opens or the link ended', async () => {
    const opened = { code: 'HH-3506', key: 'ticket', session: 's'.repeat(43), expiresAt: 1_800_000 };
    let answer: () => unknown = () => ({ data: { confirmed: true, request: opened } });
    const { c } = client(() => answer());
    expect(await c.desk.confirmAndOpen('t'.repeat(43))).toEqual({ request: opened });
    answer = () => ({ data: { confirmed: true } });
    expect(await c.desk.confirmAndOpen('t'.repeat(43))).toEqual({ request: null });
    expect(await c.desk.confirm('t'.repeat(43))).toBe(true);
    answer = () => err(410, 'LINK_EXPIRED');
    expect(await c.desk.confirmAndOpen('t'.repeat(43))).toBeNull();
    expect(await c.desk.confirm('t'.repeat(43))).toBe(false);
  });

  it('downloads a thread’s file and a help article’s file with the key, as blobs with their names', async () => {
    const { c, calls } = client((url) => (url.includes('/help/files/') ? file('manual', "inline; filename*=UTF-8''Manual%20v2.pdf") : file('img', "attachment; filename*=UTF-8''photo.png")));
    const thread = await c.desk.file('HH 35/06', 'f1');
    expect(thread.filename).toBe('photo.png');
    expect(thread.inline).toBe(false);
    expect(await thread.blob.text()).toBe('img');
    const help = await c.desk.helpFile('a9');
    expect(help).toMatchObject({ filename: 'Manual v2.pdf', inline: true });
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/api/v1/public/desk/requests/HH%2035%2F06/files/f1', '/api/v1/public/desk/help/files/a9']);
    expect((calls[0]!.init?.headers as Record<string, string>)['authorization']).toBe('Bearer adm_pub_x');
  });

  it('refuses a file the request doesn’t show as the server says', async () => {
    const { c } = client(() => err(404, 'PUBLIC_REF_NOT_FOUND'));
    await expect(c.desk.file('HH-3506', 'nope')).rejects.toMatchObject({ code: 'PUBLIC_REF_NOT_FOUND', status: 404 });
  });

  it('reads the product a request is about', async () => {
    const { c } = client(() => ({ data: [{ ...LINE, productId: 'p7' }] }));
    expect((await c.desk.requests())[0]?.productId).toBe('p7');
  });
});
