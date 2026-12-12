// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE GATE MODULE (`@adminiumjs/public-client/gate`): the served surface, the
 * closed config, a refusal heard (through the client's event and through a
 * page's own fetch), the screen drawn, the safe leave, and who is signed in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createGate,
  drawnView,
  gateOfCode,
  gateOfSurface,
  isClosedAnswer,
  isSurfaceRefusal,
  leaveForHome,
  leaving,
  listenForSurface,
  OPEN_PAST_GATE,
  readSurfaceConfig,
  surfaceOf,
  type Gate,
} from '../src/gate.js';
import { createPublicClient, PublicApiError } from '../src/index.js';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const err = (status: number, code: string, params?: Record<string, unknown>) => json(status, { error: { code, message: 'nope', ...(params === undefined ? {} : { params }) } });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the served surface', () => {
  it('reads the config entry, text only, and nothing it cannot read', () => {
    expect(surfaceOf({ id: 'members', name: '  Club ', audience: 'group', open: true, primary: 'club.example' })).toEqual({ id: 'members', name: 'Club', audience: 'group', open: true, primary: 'club.example' });
    expect(surfaceOf({ id: 'main', name: null, audience: 'open', open: false, primary: '' })).toEqual({ id: 'main', name: null, audience: 'open', open: false, primary: null });
    for (const bad of [null, [], 'main', { id: 'Main', audience: 'open', open: true }, { id: 'main', audience: 'everyone', open: true }, { id: 'main', audience: 'open', open: 'yes' }, { id: 'main', audience: 3, open: true }]) {
      expect(surfaceOf(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('puts the page behind the closed gate while the surface is switched off', () => {
    expect(gateOfSurface(surfaceOf({ id: 'main', audience: 'open', open: false }))).toBe('closed');
    expect(gateOfSurface(surfaceOf({ id: 'main', audience: 'group', open: true }))).toBeNull();
    expect(gateOfSurface(null)).toBeNull();
  });

  it('names the gate each surface refusal draws, and no other code', () => {
    expect([gateOfCode('SURFACE_SIGN_IN_REQUIRED'), gateOfCode('SURFACE_NOT_MEMBER'), gateOfCode('SURFACE_CLOSED')]).toEqual(['sign-in', 'not-member', 'closed']);
    expect([gateOfCode('SURFACE_ELSEWHERE'), gateOfCode('toString'), gateOfCode(4)]).toEqual([null, null, null]);
    expect(isSurfaceRefusal(new PublicApiError('SURFACE_NOT_MEMBER', 403, 'x'))).toBe(true);
    expect(isSurfaceRefusal(new PublicApiError('PUBLIC_REF_NOT_FOUND', 404, 'x'))).toBe(false);
    expect(isSurfaceRefusal(null)).toBe(false);
  });
});

describe('the served config', () => {
  it('answers the config, "closed" for a surface closed with nothing to serve, and null for the rest', async () => {
    const at = (res: Response | Error) => vi.fn(async () => {
      if (res instanceof Error) throw res;
      return res;
    }) as unknown as typeof fetch;
    const ok = at(json(200, { publishableKey: 'k' }));
    expect(await readSurfaceConfig('/apps/x/customer/surface-config.json', ok)).toEqual({ publishableKey: 'k' });
    expect((ok as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[1]).toEqual({ cache: 'no-store' });
    expect(await readSurfaceConfig('/c', at(err(503, 'SURFACE_CLOSED')))).toBe('closed');
    expect(await readSurfaceConfig('/c', at(err(503, 'APP_DISABLED')))).toBeNull();
    expect(await readSurfaceConfig('/c', at(err(404, 'SURFACE_CLOSED')))).toBeNull();
    expect(await readSurfaceConfig('/c', at(new Response('<html>', { status: 503 })))).toBeNull();
    expect(await readSurfaceConfig('/c', at(new Response('<html>', { status: 200 })))).toBeNull();
    expect(await readSurfaceConfig('/c', at(json(200, [1])))).toBeNull();
    expect(await readSurfaceConfig('/c', at(new Error('offline')))).toBeNull();
    const res = err(503, 'SURFACE_CLOSED');
    expect(await isClosedAnswer(res)).toBe(true);
    // Read through a copy: the reply stays readable.
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('SURFACE_CLOSED');
  });

  it('fetches with the page’s own fetch by default', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, { a: 1 }));
    expect(await readSurfaceConfig('/c')).toEqual({ a: 1 });
    expect(spy).toHaveBeenCalledOnce();
  });
});

describe('a refusal heard', () => {
  it('moves the gate once from the client’s event, and closed is the last word', async () => {
    const gate = createGate();
    const moved: (Gate | null)[] = [];
    const stop = gate.subscribe(() => moved.push(gate.now()));
    const replies = [err(401, 'SURFACE_SIGN_IN_REQUIRED', { surface: 'members' }), err(404, 'PUBLIC_REF_NOT_FOUND'), err(403, 'SURFACE_CLOSED'), err(403, 'SURFACE_NOT_MEMBER')];
    const fetch = vi.fn(async () => replies.shift()!) as unknown as typeof globalThis.fetch;
    const c = createPublicClient({ baseUrl: 'https://shop.example', publishableKey: 'adm_pub_x', fetch, humanCheck: false, onSurfaceRefused: gate.refused })!;
    for (let i = 0; i < 4; i++) await expect(c.list('rooms')).rejects.toBeInstanceOf(PublicApiError);
    expect(moved).toEqual(['sign-in', 'closed']);
    expect(gate.now()).toBe('closed');
    gate.set(null);
    expect(gate.now()).toBeNull();
    stop();
    gate.set('sign-in');
    expect(moved).toEqual(['sign-in', 'closed', null]);
  });

  it('hears a page’s own fetch: the refusal, and a link for another surface, the answer going on untouched', async () => {
    const gate = createGate('sign-in');
    const homes: string[] = [];
    gate.whenElsewhere((home) => homes.push(home));
    const replies: Record<string, () => Response> = {
      '/api/v1/public/rooms': () => err(403, 'SURFACE_NOT_MEMBER'),
      '/api/v1/public/claim/link/verify': () => err(409, 'SURFACE_ELSEWHERE', { surface: 'members', home: 'https://club.example' }),
      '/api/v1/public/claim/code': () => err(409, 'SURFACE_ELSEWHERE', { surface: 'members', home: 'https://club.example' }),
      '/x': () => new Response('not json', { status: 403 }),
      '/ok': () => json(200, { data: [] }),
      '/other': () => err(401, 'PUBLIC_KEY_INVALID'),
    };
    const pathOf = (input: RequestInfo | URL) => (input instanceof Request ? new URL(input.url).pathname : input instanceof URL ? input.pathname : input);
    const heard = listenForSurface(vi.fn(async (input: RequestInfo | URL) => replies[pathOf(input)]!()) as unknown as typeof fetch, gate.ears);
    const res = await heard('/api/v1/public/rooms');
    expect(gate.now()).toBe('not-member');
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('SURFACE_NOT_MEMBER');
    await heard(new URL('https://shop.example/api/v1/public/claim/link/verify'));
    await heard(new Request('https://shop.example/api/v1/public/claim/link/verify'));
    // Only the sign-in link's own door sends the page elsewhere.
    await heard('/api/v1/public/claim/code');
    expect(homes).toEqual(['https://club.example', 'https://club.example']);
    for (const path of ['/x', '/ok', '/other']) expect((await heard(path)).status).toBe(replies[path]!().status);
    expect(gate.now()).toBe('not-member');
    gate.whenElsewhere(null);
    await heard('/api/v1/public/claim/link/verify');
    expect(homes).toHaveLength(2);
    // A reply that can't be copied goes on as it is.
    const bare = { status: 403 } as Response;
    expect(await listenForSurface(vi.fn(async () => bare) as unknown as typeof fetch, gate.ears)('/y')).toBe(bare);
    // Ears with no `elsewhere` hear only refusals.
    const only = listenForSurface(vi.fn(async () => err(409, 'SURFACE_ELSEWHERE', { home: 'https://club.example' })) as unknown as typeof fetch, { refused: () => undefined });
    expect((await only('/api/v1/public/claim/link/verify')).status).toBe(409);
  });
});

describe('the screen drawn', () => {
  it('is the one asked for where the gate keeps it open, else the gate’s', () => {
    expect(drawnView('legal', 'closed')).toBe('legal');
    expect(drawnView('rooms', 'closed')).toBe('gate');
    expect(drawnView('rooms', 'sign-in')).toBe('signin');
    expect(drawnView('signin', 'not-member')).toBe('signin');
    expect(drawnView('rooms', 'not-member')).toBe('gate');
    expect(drawnView('rooms', null)).toBe('rooms');
    type Screen = 'menu' | 'find' | 'legal' | 'cancel' | 'closed';
    const open = { ...OPEN_PAST_GATE, closed: ['legal', 'cancel'], 'sign-in': ['legal', 'cancel', 'find'] };
    const screens = { signIn: 'find', gate: 'closed' } as const;
    expect(drawnView<Screen>('cancel', 'closed', open, screens)).toBe('cancel');
    expect(drawnView<Screen>('menu', 'sign-in', open, screens)).toBe('find');
    expect(drawnView<Screen>('menu', 'closed', open, screens)).toBe('closed');
  });
});

describe('the safe leave', () => {
  const here = { origin: 'https://shop.example', pathname: '/apps/hotel/customer/c' };

  it('goes to another surface’s address, with the path after it', () => {
    const to = vi.spyOn(leaving, 'to').mockImplementation(() => undefined);
    expect(leaveForHome('https://club.example', 'c#tok', here)).toBe(true);
    expect(leaveForHome('https://shop.example/apps/hotel/members/', '/my-reservation', here)).toBe(true);
    expect(to.mock.calls).toEqual([['https://club.example/c#tok'], ['https://shop.example/apps/hotel/members/my-reservation']]);
  });

  it('stays on anything else', () => {
    const to = vi.spyOn(leaving, 'to').mockImplementation(() => undefined);
    for (const home of [null, undefined, '', 'not a url', 'javascript:alert(1)', 'ftp://club.example', 'https://me:pw@club.example', 'https://shop.example/apps/hotel/customer']) {
      expect(leaveForHome(home, 'c#tok', here), String(home)).toBe(false);
    }
    expect(to).not.toHaveBeenCalled();
  });

  it('reads the page’s own address and leaves through the browser by default', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { origin: 'https://shop.example', pathname: '/', assign } });
    try {
      expect(leaveForHome('https://club.example')).toBe(true);
      expect(assign).toHaveBeenCalledWith('https://club.example/');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('who is signed in', () => {
  it('asks the server for the session held, and nothing with none', async () => {
    const calls: string[] = [];
    const replies = [json(200, { data: { session: 's'.repeat(43), expiresAt: Date.now() + 60_000 } }), json(200, { data: { level: 'verified', surface: 'members', email: 'ana@example.com' } }), json(200, { data: { level: 'lookup', surface: '', email: '' } }), json(200, { data: null })];
    const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${String(url)}`);
      return replies.shift()!;
    }) as unknown as typeof globalThis.fetch;
    const c = createPublicClient({ baseUrl: 'https://shop.example', publishableKey: 'adm_pub_x', fetch, humanCheck: false })!;
    expect(await c.signedInAs()).toBeNull();
    expect(calls).toEqual([]);
    await c.openLink('t'.repeat(43));
    expect(await c.signedInAs(new AbortController().signal)).toEqual({ level: 'verified', surface: 'members', email: 'ana@example.com' });
    expect(await c.signedInAs()).toEqual({ level: 'lookup', surface: 'main', email: null });
    expect(await c.signedInAs()).toBeNull();
    expect(calls.slice(1)).toEqual(Array(3).fill('GET https://shop.example/api/v1/public/session'));
  });
});
