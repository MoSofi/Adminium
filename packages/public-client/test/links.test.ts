// SPDX-License-Identifier: MIT
/**
 * Signing in by an emailed link, a row shared by link, a person's own files,
 * an add-on's settings and the documents door — as a page uses them.
 *
 * What a caller depends on and cannot see: a used link is an ordinary `false`
 * or `null`, never an exception; the session a link opens is verified; the
 * fragment's `to` is only ever a path; a file comes back with the session it
 * was asked with; a documents page carries its next cursor, and a reused
 * render says so.
 */
import { describe, expect, it, vi } from 'vitest';

import { PublicApiError, createPublicClient, linkFromFragment, type PublicClient } from '../src/index.js';

type Handler = (url: string, init?: RequestInit) => unknown;

function stub(handler: Handler) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    const out = handler(String(url), init);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const err = (status: number, code: string, params?: Record<string, unknown>) =>
  new Response(JSON.stringify({ error: { code, message: 'nope', ...(params === undefined ? {} : { params }) } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const TOKEN = 'a'.repeat(43);

function client(handler: Handler): { c: PublicClient; calls: { url: string; init?: RequestInit }[] } {
  const s = stub(handler);
  return { c: createPublicClient({ baseUrl: 'https://studio.example.com', publishableKey: 'adm_pub_x', fetch: s.fetch, humanCheck: false })!, calls: s.calls };
}

const header = (init: RequestInit | undefined, name: string) => (init?.headers as Record<string, string> | undefined)?.[name];

describe('the link fragment', () => {
  it('reads the token, and keeps `to` only as a path under the app', () => {
    expect(linkFromFragment(`#${TOKEN}`)).toEqual({ token: TOKEN, to: null });
    expect(linkFromFragment(`#${TOKEN}&to=invoices/INV-2042`)).toEqual({ token: TOKEN, to: 'invoices/INV-2042' });
    expect(linkFromFragment(`${TOKEN}&to=/proposals/7`)).toEqual({ token: TOKEN, to: 'proposals/7' });
    for (const to of ['//evil.example', 'https://evil.example', 'a/../b', 'a b', '%2e%2e']) {
      expect(linkFromFragment(`#${TOKEN}&to=${to}`), to).toEqual({ token: TOKEN, to: null });
    }
    expect(linkFromFragment('#')).toBeNull();
    expect(linkFromFragment('#not a token')).toBeNull();
  });
});

describe('a customer surface that keeps the page out', () => {
  it('throws each of its refusals with its own code, its status and the surface it names', async () => {
    for (const [status, code] of [
      [403, 'SURFACE_CLOSED'],
      [401, 'SURFACE_SIGN_IN_REQUIRED'],
      [403, 'SURFACE_NOT_MEMBER'],
    ] as const) {
      const { c } = client(() => err(status, code, { surface: 'trade' }));
      await expect(c.list('products'), code).rejects.toMatchObject({ code, status, params: { surface: 'trade' } });
    }
  });
});

describe('signing in by link', () => {
  it('asks for a link by address, and answers what the server answered', async () => {
    const { c, calls } = client(() => json(202, { data: { sentTo: 'a•••@e•••.com' } }));
    expect(await c.requestLink({ email: 'ada@example.com', lang: 'fr' })).toEqual({ sentTo: 'a•••@e•••.com' });
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/claim/link');
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ email: 'ada@example.com', lang: 'fr' });
    await c.requestLink({ email: 'ada@example.com' });
    expect(JSON.parse(String(calls[1]!.init?.body))).toEqual({ email: 'ada@example.com' });
  });

  it('solves the human check when the server asks for it', async () => {
    let asked = 0;
    const s = stub((url, init) => {
      if (url.includes('/challenge')) return { data: { id: 'x~y', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 } };
      asked += 1;
      return header(init, 'x-adminium-proof') === undefined ? err(403, 'PUBLIC_PROOF_REQUIRED') : json(202, { data: { sentTo: 'a' } });
    });
    const c = createPublicClient({ baseUrl: 'https://x', publishableKey: 'adm_pub_x', fetch: s.fetch })!;
    await c.resendLink(TOKEN);
    expect(asked).toBe(2);
  });

  it('greets by first name, and reads a used link as null', async () => {
    let used = false;
    const { c } = client(() => (used ? err(410, 'LINK_EXPIRED') : { data: { firstName: 'Ada' } }));
    expect(await c.peekLink(TOKEN)).toBe('Ada');
    used = true;
    expect(await c.peekLink(TOKEN)).toBeNull();
    // Anything else still throws.
    const broken = client(() => err(503, 'PUBLIC_UPSTREAM_UNAVAILABLE')).c;
    await expect(broken.peekLink(TOKEN)).rejects.toBeInstanceOf(PublicApiError);
  });

  it('opens a verified session once, and carries it on every request after', async () => {
    const { c, calls } = client((url) =>
      url.endsWith('/claim/link/verify') ? { data: { session: 'adm_pubs_1', expiresAt: 42, level: 'verified' } } : { data: [], page: { limit: 50, offset: 0, total: null } },
    );
    // An engine before customer surfaces names none: the session is surface one's.
    expect(await c.openLink(TOKEN)).toEqual({ surface: 'main', home: null });
    expect(c.session()).toEqual({ token: 'adm_pubs_1', level: 'verified', expiresAt: 42 });
    await c.list('invoices');
    expect(header(calls[1]!.init, 'x-adminium-public-session')).toBe('adm_pubs_1');
    const used = client(() => err(410, 'LINK_EXPIRED')).c;
    expect(await used.openLink(TOKEN)).toBe(false);
    expect(used.isClaimed()).toBe(false);
    await expect(client(() => err(429, 'PUBLIC_RATE_LIMITED')).c.openLink(TOKEN)).rejects.toBeInstanceOf(PublicApiError);
  });

  it('answers the customer surface a link opened a session on, and its address when the server names one', async () => {
    const { c } = client(() => ({ data: { session: 'adm_pubs_3', expiresAt: 9, level: 'verified', surface: 'trade', home: 'https://trade.example' } }));
    expect(await c.openLink(TOKEN)).toEqual({ surface: 'trade', home: 'https://trade.example' });
    const here = client(() => ({ data: { session: 'adm_pubs_4', expiresAt: 9, level: 'verified', surface: 'trade' } })).c;
    expect(await here.openLink(TOKEN)).toEqual({ surface: 'trade', home: null });
  });

  it('throws a link for another surface as SURFACE_ELSEWHERE, holding no session, with where it opens', async () => {
    const { c } = client(() => err(409, 'SURFACE_ELSEWHERE', { surface: 'trade', home: 'https://trade.example' }));
    const thrown = await c.openLink(TOKEN).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(PublicApiError);
    expect(thrown).toMatchObject({ code: 'SURFACE_ELSEWHERE', status: 409 });
    expect((thrown as PublicApiError).elsewhere).toEqual({ surface: 'trade', home: 'https://trade.example' });
    expect(c.session()).toBeNull();
    // Any other refusal says nothing of where.
    expect(new PublicApiError('LINK_EXPIRED', 410, 'x', undefined, { home: 'https://trade.example', surface: 'trade' }).elsewhere).toBeNull();
    expect(new PublicApiError('SURFACE_ELSEWHERE', 409, 'x', undefined, { surface: 'trade' }).elsewhere).toBeNull();
  });

  it('throws a code for another surface as SURFACE_ELSEWHERE too, holding no session', async () => {
    const { c } = client(() => err(409, 'SURFACE_ELSEWHERE', { surface: 'trade', home: 'https://trade.example' }));
    const thrown = await c.verifyLinkCode({ email: 'ada@example.com', code: '123456' }).catch((error: unknown) => error);
    expect(thrown).toMatchObject({ code: 'SURFACE_ELSEWHERE', status: 409, elsewhere: { surface: 'trade', home: 'https://trade.example' } });
    expect(c.session()).toBeNull();
  });

  it('takes the code on another device: wrong is a result, locked throws', async () => {
    let answer: Response | unknown = err(403, 'PUBLIC_CODE_WRONG', { triesLeft: 3 });
    const { c } = client(() => answer);
    expect(await c.verifyLinkCode({ email: 'ada@example.com', code: '000000' })).toEqual({ ok: false, triesLeft: 3 });
    answer = err(403, 'PUBLIC_CODE_WRONG');
    expect(await c.verifyLinkCode({ email: 'ada@example.com', code: '000000' })).toEqual({ ok: false, triesLeft: 0 });
    answer = { data: { session: 'adm_pubs_2', expiresAt: 7, level: 'verified' } };
    expect(await c.verifyLinkCode({ email: 'ada@example.com', code: '123456' })).toEqual({ ok: true, level: 'verified', expiresAt: 7, ended: false });
    expect(c.session()).toEqual({ token: 'adm_pubs_2', level: 'verified', expiresAt: 7 });
    answer = err(403, 'PUBLIC_CLAIM_LOCKED');
    await expect(c.verifyLinkCode({ email: 'ada@example.com', code: '1' })).rejects.toMatchObject({ code: 'PUBLIC_CLAIM_LOCKED' });
  });
});

describe('a row shared by link', () => {
  it('opens, or says the code is unknown or the link closed', async () => {
    let answer: unknown = { data: { session: 'adm_pubs_3', expiresAt: 9 } };
    const { c } = client(() => answer);
    expect(await c.openShared('ABCD EFGH JKMN PQRS')).toBe('opened');
    expect(c.session()).toEqual({ token: 'adm_pubs_3', level: 'lookup', expiresAt: 9 });
    answer = err(404, 'PUBLIC_REF_NOT_FOUND');
    expect(await c.openShared('x')).toBe('unknown');
    answer = err(410, 'LINK_EXPIRED');
    expect(await c.openShared('x')).toBe('closed');
    answer = err(503, 'PUBLIC_UPSTREAM_UNAVAILABLE');
    await expect(c.openShared('x')).rejects.toBeInstanceOf(PublicApiError);
  });
});

describe('a person’s own file', () => {
  it('comes back as a Blob, with its name and whether it opens inline', async () => {
    const { c, calls } = client(
      () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'image/png', 'content-disposition': `inline; filename="logo.png"; filename*=UTF-8''l%C3%B6go.png` },
        }),
    );
    const signal = new AbortController().signal;
    const got = await c.file('deliverable_versions', 7, 'file', signal);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/files/deliverable_versions/7/file');
    expect(calls[0]!.init?.signal).toBe(signal);
    expect(got.inline).toBe(true);
    expect(got.filename).toBe('lögo.png');
    expect(new Uint8Array(await got.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    const plain = await client(() => new Response('x', { status: 200 })).c.file('r', '1', 'f');
    expect(plain).toMatchObject({ filename: null, inline: false });
  });

  it('refuses as the surface refuses, and says when the network did not answer', async () => {
    await expect(client(() => err(404, 'PUBLIC_REF_NOT_FOUND')).c.file('r', 1, 'f')).rejects.toMatchObject({ code: 'PUBLIC_REF_NOT_FOUND', status: 404 });
    const down = createPublicClient({
      baseUrl: 'https://x',
      publishableKey: 'adm_pub_x',
      fetch: (async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
    })!;
    await expect(down.file('r', 1, 'f')).rejects.toMatchObject({ code: 'PUBLIC_NETWORK_UNAVAILABLE' });
    await expect(down.file('r', 1, 'f')).rejects.toThrow(/offline/);
    const odd = createPublicClient({
      baseUrl: 'https://x',
      publishableKey: 'adm_pub_x',
      fetch: (async () => {
        throw 'string failure';
      }) as unknown as typeof fetch,
    })!;
    await expect(odd.file('r', 1, 'f')).rejects.toThrow(/string failure/);
  });
});

describe('an add-on’s settings', () => {
  it('reads the settings a verified session may see', async () => {
    const { c, calls } = client(() => ({ data: { settings: { payment_instructions: 'IBAN' } } }));
    const signal = new AbortController().signal;
    expect(await c.addOnSettings('invoices', signal)).toEqual({ payment_instructions: 'IBAN' });
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/add-ons/invoices/settings');
    expect(await c.addOnSettings('invoices')).toEqual({ payment_instructions: 'IBAN' });
  });

  it('says a found session must be verified first', async () => {
    const error = await client(() => err(403, 'PUBLIC_CLAIM_LEVEL')).c.addOnSettings('invoices').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PublicApiError);
    expect((error as PublicApiError).needsVerifiedSession).toBe(true);
    expect(new PublicApiError('PUBLIC_REF_NOT_FOUND', 404, 'x').needsVerifiedSession).toBe(false);
  });
});

describe('the documents door', () => {
  it('pages a row’s documents by kind, with the next cursor', async () => {
    const { c, calls } = client(() => json(200, { data: [{ id: 'doc_1' }] }, { 'x-next-cursor': 'abc' }));
    const signal = new AbortController().signal;
    const page = await c.documents.list({ ref: 'invoices', id: 42, kind: 'invoice', limit: 10, cursor: 'xyz', signal });
    expect(page).toEqual({ data: [{ id: 'doc_1' }], next: 'abc' });
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/documents?ref=invoices&id=42&kind=invoice&limit=10&cursor=xyz');
    expect(calls[0]!.init?.signal).toBe(signal);
    expect(await c.documents.list({})).toEqual({ data: [{ id: 'doc_1' }], next: 'abc' });
    expect(calls[1]!.url).toBe('https://studio.example.com/api/v1/public/documents');
    // The older form still answers the first page as an array.
    expect(await c.documents.list()).toEqual([{ id: 'doc_1' }]);
    expect(await c.documents.list(new AbortController().signal)).toEqual([{ id: 'doc_1' }]);
    const last = await client(() => ({ data: [] })).c.documents.list({ kind: 'receipt' });
    expect(last).toEqual({ data: [], next: null });
  });

  it('draws for a row by kind and period, and says when the one drawn before is reused', async () => {
    let status = 201;
    const { c, calls } = client(() => json(status, { data: { id: 'doc_2' } }));
    expect(await c.documents.render({ kind: 'statement', ref: 'clients', id: 7, period: '12m' })).toEqual({ id: 'doc_2', reused: false });
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ kind: 'statement', ref: 'clients', id: 7, period: '12m' });
    status = 200;
    expect(await c.documents.render({ kind: 'statement', ref: 'clients', id: 7, period: '12m' })).toEqual({ id: 'doc_2', reused: true });
    await expect(client(() => err(403, 'PUBLIC_CLAIM_LEVEL')).c.documents.render({ kind: 'invoice', ref: 'invoices', id: 1 })).rejects.toMatchObject({
      needsVerifiedSession: true,
    });
  });
});

describe("a guest's own account and their order's own link", () => {
  const openLink = { data: { session: 'adm_pubs_person', expiresAt: 9_999_999_999_999, level: 'verified' } };

  it('answers a new row\'s own link once, with a session a client of its key can take', async () => {
    const { c } = client((url) =>
      url.endsWith('/records/orders')
        ? json(201, { data: { id: 7 }, children: {}, link: { key: 'link', token: 'ABCDEFGH23456789', session: 'adm_pubs_row', expiresAt: 42 } })
        : json(201, { data: { id: 8 } }),
    );
    const made = await c.createTree('orders', { values: { email: 'mia@example.com' } });
    expect(made.link).toEqual({ key: 'link', token: 'ABCDEFGH23456789', session: 'adm_pubs_row', expiresAt: 42 });
    const bare = await c.createWithRank('other', { email: 'mia@example.com' });
    expect(bare.link).toBeNull();
    const { c: linked, calls } = client(() => json(200, { data: [] }));
    linked.adoptSession({ token: made.link!.session!, expiresAt: made.link!.expiresAt! });
    expect(linked.session()).toEqual({ token: 'adm_pubs_row', level: 'verified', expiresAt: 42 });
    await linked.list('orders_claimed');
    expect(header(calls[0]!.init, 'x-adminium-public-session')).toBe('adm_pubs_row');
  });

  it('sends the hold it replaces with the next one', async () => {
    const { c, calls } = client(() => json(201, { data: { id: 9 }, children: {} }));
    await c.createTree('orders', { values: { email: 'mia@example.com' }, replaces: 'adm_pubs_row' });
    expect(JSON.parse(String(calls[0]!.init?.body))).toMatchObject({ replaces: 'adm_pubs_row' });
  });

  it('opens a row\'s own link at the level the server says', async () => {
    const { c } = client(() => json(200, openLink));
    expect(await c.openShared('ABCDEFGH23456789')).toBe('opened');
    expect(c.session()?.level).toBe('verified');
  });

  it('signs out everywhere and deletes the details, dropping the session', async () => {
    const left = { keptBalances: 2, giftsNotLinked: true };
    const { c, calls } = client((url) =>
      url.endsWith('/claim/link/verify') ? json(200, openLink) : url.endsWith('/public/account') ? json(200, { data: left }) : json(200, { data: {} }),
    );
    await c.openLink(TOKEN);
    await c.signOutEverywhere();
    expect(calls.at(-1)!.url).toBe('https://studio.example.com/api/v1/public/session/revoke-all');
    expect(calls.at(-1)!.init?.method).toBe('POST');
    expect(c.isClaimed()).toBe(false);
    await c.openLink(TOKEN);
    await expect(c.forgetMe()).resolves.toEqual(left);
    expect(calls.at(-1)!.url).toBe('https://studio.example.com/api/v1/public/account');
    expect(calls.at(-1)!.init?.method).toBe('DELETE');
    expect(c.isClaimed()).toBe(false);
  });

  it('downloads the person\'s own data as a .zip, with the session, and asks for a fresh sign-in first when it must (LA25)', async () => {
    const zip = new Uint8Array([0x50, 0x4b, 3, 4]);
    let fresh = true;
    const { c, calls } = client((url) =>
      url.endsWith('/claim/link/verify')
        ? json(200, openLink)
        : fresh
          ? new Response(zip, { status: 200, headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="my-data-2026-12-17.zip"` } })
          : err(403, 'PUBLIC_CODE_STEP_UP'),
    );
    await c.openLink(TOKEN);
    const got = await c.downloadMyData();
    expect(calls.at(-1)!.url).toBe('https://studio.example.com/api/v1/public/account/data');
    expect(new Uint8Array(await got.blob.arrayBuffer())).toEqual(zip);
    expect(got.inline).toBe(false);
    fresh = false;
    await expect(c.downloadMyData()).rejects.toMatchObject({ code: 'PUBLIC_CODE_STEP_UP', status: 403 });
    expect(c.isClaimed()).toBe(true);
  });

  it('asks for a fresh sign-in before deleting, and keeps the session meanwhile', async () => {
    const { c } = client((url) => (url.endsWith('/claim/link/verify') ? json(200, openLink) : err(403, 'PUBLIC_CODE_STEP_UP')));
    await c.openLink(TOKEN);
    await expect(c.forgetMe()).rejects.toMatchObject({ code: 'PUBLIC_CODE_STEP_UP', status: 403 });
    expect(c.isClaimed()).toBe(true);
  });

  it('drops a session the server says was ended elsewhere, on any reply, and says why', async () => {
    const heard: string[] = [];
    const s = stub((url) =>
      url.endsWith('/claim/link/verify') ? json(200, openLink) : new Response(JSON.stringify({ error: { code: 'PUBLIC_REF_NOT_FOUND', message: 'x' } }), { status: 404, headers: { 'x-adminium-session-ended': 'elsewhere' } }),
    );
    const c = createPublicClient({ baseUrl: 'https://x', publishableKey: 'adm_pub_x', fetch: s.fetch, humanCheck: false, onSessionEnded: (why) => heard.push(why) })!;
    await c.openLink(TOKEN);
    await expect(c.list('orders_verified')).rejects.toBeInstanceOf(PublicApiError);
    expect(c.isClaimed()).toBe(false);
    expect(c.sessionEnded()).toBe('elsewhere');
    expect(heard).toEqual(['elsewhere']);
  });
});

describe('a film by its signed link', () => {
  it('asks for a link and gives the full address a player plays', async () => {
    const { c, calls } = client(() => json(200, { data: { path: '/public/media/abc.def', expiresAt: 9, mime: 'video/mp4', sizeBytes: 3, durationMs: 1000 } }));
    const got = await c.mediaLink('lessons', 7, 'film');
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/media/lessons/7/film');
    expect(calls[0]!.init?.method).toBe('POST');
    // A server before 0.4.8 says no kind: a file.
    expect(got).toEqual({ kind: 'file', url: 'https://studio.example.com/api/v1/public/media/abc.def', expiresAt: 9, mime: 'video/mp4', sizeBytes: 3, durationMs: 1000 });
  });

  it('asks for the addresses of pictures only signed-in people see, whole and small, and asks nothing for no rows', async () => {
    const { c, calls } = client(() => json(200, { data: [{ id: '7', n: 0, url: '/api/v1/public/member-pictures/abc', small: '/api/v1/public/member-pictures/abc?size=small', expiresAt: 9 }] }));
    expect(await c.pictureLinks('posts', 'photos', [])).toEqual([]);
    expect(calls).toHaveLength(0);
    const got = await c.pictureLinks('posts', 'photos', [7, '8'], new AbortController().signal);
    expect(calls[0]!.url).toBe('https://studio.example.com/api/v1/public/picture-links/posts');
    expect(calls[0]!.init?.method).toBe('POST');
    expect(JSON.parse(calls[0]!.init!.body as string)).toEqual({ column: 'photos', ids: [7, '8'] });
    expect(got).toEqual([{ id: '7', n: 0, url: 'https://studio.example.com/api/v1/public/member-pictures/abc', small: 'https://studio.example.com/api/v1/public/member-pictures/abc?size=small', expiresAt: 9 }]);
  });

  it('gives a film on a video service its HLS address, or its state', async () => {
    const ready = { kind: 'provider', state: 'ready', provider: 'adminium-video', hlsUrl: 'https://media.example/hls/pb/t/master.m3u8', thumbnailUrl: 'https://media.example/thumb/pb/t/thumbnail.jpg', storyboardUrl: 'https://media.example/thumb/pb/t/storyboard.vtt', expiresAt: 9, durationMs: 1000 };
    const { c } = client(() => json(200, { data: ready }));
    expect(await c.mediaLink('lessons', 7, 'film')).toEqual({ kind: 'provider', state: 'ready', provider: 'adminium-video', url: ready.hlsUrl, thumbnailUrl: ready.thumbnailUrl, storyboardUrl: ready.storyboardUrl, expiresAt: 9, durationMs: 1000 });
    const waiting = client(() => json(200, { data: { ...ready, state: 'processing', hlsUrl: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs: null } }));
    expect(await waiting.c.mediaLink('lessons', 7, 'film')).toMatchObject({ kind: 'provider', state: 'processing', url: null });
  });

  it('keeps and reads back where a person stopped', async () => {
    const { c, calls } = client((url) => (url.includes('?') ? json(200, { data: { positions: [{ ref: 'lessons', rowId: '7', column: 'film', seconds: 42, durationSeconds: 90, updatedAt: 1 }] } }) : json(200, { data: { saved: 1 } })));
    await c.saveMediaPositions([{ ref: 'lessons', rowId: '7', column: 'film', seconds: 42, durationSeconds: 90 }]);
    expect(calls[0]!.init?.method).toBe('PUT');
    expect(JSON.parse(calls[0]!.init!.body as string)).toEqual({ positions: [{ ref: 'lessons', rowId: '7', column: 'film', seconds: 42, durationSeconds: 90 }] });
    const read = await c.mediaPositions('lessons', [7, 8]);
    expect(calls[1]!.url).toBe('https://studio.example.com/api/v1/public/media/positions?ref=lessons&rowIds=7%2C8');
    expect(read[0]!.seconds).toBe(42);
    expect(await c.mediaPositions('lessons', [])).toEqual([]);
  });
});
