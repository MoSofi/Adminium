// SPDX-License-Identifier: MIT
/**
 * A page that opens without a signal, put together: the worker's answer
 * decides what is written, and a staff side starts from the server or from
 * what was kept, never from both.
 */
import { describe, expect, it, vi } from 'vitest';

import { keepFrame, memoryKept, noKept, openFrame, type KeptOwner } from '../../src/offline/kept.js';
import { openOfflinePage, type OfflinePageOptions } from '../../src/offline/page.js';
import { openStaff, type OpenStaffOptions } from '../../src/offline/side.js';
import type { OfflineAnswer } from '../../src/offline/worker.js';

const HOUR = 3_600_000;
const START = Date.UTC(2026, 7, 5, 9, 12);
const owner: KeptOwner = { scope: '/add-ons/', page: 'rounds/rounds-mine', install: 'i1', connection: 'c1', person: 'u1' };
const here = (over: Partial<OfflineAnswer> = {}): OfflineAnswer => ({ state: 'kept', person: 'u1', version: 'a', left: 100 * HOUR, changed: true, ...over });

function page(answers: OfflineAnswer[], over: Partial<OfflinePageOptions> = {}) {
  const store = over.store ?? memoryKept();
  const renew = vi.fn<(folder: string, more?: { held?: boolean }) => Promise<OfflineAnswer>>(async () => answers.shift() ?? { state: 'unheard' });
  const made = openOfflinePage({ owner, limits: { hours: 36, rows: 500 }, frame: () => ({ name: 'Ava' }), now: () => new Date(START), store, renew, ...over });
  return { made, store, renew, frame: () => openFrame(owner.scope, owner.page, new Date(START), store) };
}

describe('one page that opens without a signal', () => {
  it('writes its frame and its rows once the worker holds the files, and not before', async () => {
    const p = page([here()]);
    await p.made.kept.ask('stops', () => Promise.resolve([{ id: 1 }]));
    expect(p.made.state()).toBe('starting');
    expect(await p.frame()).toBeNull();
    await p.made.renew();
    expect(p.made.state()).toBe('kept');
    expect(p.made.keeps()).toBe(true);
    expect((await p.frame())?.data).toEqual({ name: 'Ava' });
    expect((await p.made.kept.read('stops'))?.rows).toEqual([{ id: 1 }]);
  });

  it.each<[string, OfflineAnswer]>([
    ['signed out', { state: 'refused', status: 401, code: 'UNAUTHENTICATED' }],
    ['the switch is off', { state: 'left', why: 'off' }],
    ['the add-on is gone', { state: 'left', why: 'nothing' }],
    ['the files could not be kept', { state: 'failed' }],
    ['the browser has no workers', { state: 'none' }],
    ['the list is somebody else\'s', here({ person: 'u2' })],
  ])('throws rows and frame away when %s', async (_why, answer) => {
    const p = page([here(), answer]);
    await p.made.renew();
    await p.made.kept.ask('stops', () => Promise.resolve([{ id: 1 }]));
    expect(await p.made.kept.read('stops')).not.toBeNull();
    await p.made.renew();
    expect(p.made.keeps()).toBe(false);
    expect(await p.frame()).toBeNull();
    expect(await p.made.kept.read('stops')).toBeNull();
    // And nothing is written from here on.
    await p.made.kept.ask('stops', () => Promise.resolve([{ id: 1 }]));
    expect(await p.made.kept.read('stops')).toBeNull();
  });

  it('stays as it was when nothing is heard', async () => {
    const p = page([here(), { state: 'unheard' }]);
    await p.made.renew();
    await p.made.kept.ask('stops', () => Promise.resolve([{ id: 1 }]));
    await p.made.renew();
    expect(p.made.state()).toBe('kept');
    expect(await p.made.kept.read('stops')).not.toBeNull();
  });

  it('draws a page whose newer version waits with what belongs to the older one', async () => {
    let name = 'the first build';
    const p = page([{ state: 'held', person: 'u1', left: HOUR }, here(), { state: 'held', person: 'u1', left: 2 * HOUR }, here({ version: 'b' })], { frame: () => ({ name }) });
    // Nothing of the page is kept yet: there is no frame to leave as it is.
    await p.made.renew();
    expect(await p.frame()).toBeNull();
    await p.made.renew();
    name = 'the second build';
    await p.made.renew();
    expect(await p.frame()).toMatchObject({ data: { name: 'the first build' }, goes: START + 2 * HOUR });
    await p.made.renew();
    expect((await p.frame())?.data).toEqual({ name: 'the second build' });
  });

  it('says that saves wait, and that a newer version is here or waiting', async () => {
    let held = true;
    const p = page([here(), { state: 'held', person: 'u1', left: HOUR }, here({ version: 'b' })], { held: () => held });
    await p.made.renew();
    expect(p.made.newer()).toBe(false);
    await p.made.renew();
    expect(p.renew).toHaveBeenLastCalledWith('/add-ons/', { held: true });
    expect(p.made.newer()).toBe(true);
    held = false;
    await p.made.renew();
    expect(p.renew).toHaveBeenLastCalledWith('/add-ons/', { held: false });
  });

  it('a page drawn from the phone offers what its first look brings; one the server drew is the newest already', async () => {
    const drawn = page([here({ version: 'b' })], { fromPhone: true });
    await drawn.made.renew();
    expect(drawn.made.newer()).toBe(true);
    const same = page([here({ changed: false })], { fromPhone: true });
    await same.made.renew();
    expect(same.made.newer()).toBe(false);
    const served = page([here({ version: 'b' })]);
    await served.made.renew();
    expect(served.made.newer()).toBe(false);
  });

  it('asks the worker once at a time, and tells who listens', async () => {
    const p = page([here()]);
    const heard = vi.fn();
    const stop = p.made.subscribe(heard);
    await Promise.all([p.made.renew(), p.made.renew()]);
    expect(p.renew).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalled();
    stop();
    const none = page([here()], { store: noKept });
    await none.made.renew();
    expect(none.made.keeps()).toBe(false);
  });
});

const DOC = {
  connectionId: 'c1', installId: 'i1', slug: '', appName: 'Tours', tables: { departures: 'tours_departures' }, settings: { hold_hours: 12, secret_note: 'x' }, now: new Date(START + 60_000).toISOString(),
  user: { id: 'u1', name: 'Ava', email: 'ava@example.com' }, csrfToken: 'token', publicKeys: { kiosk: 'pk_1' }, payments: { on: true }, addOns: { crm: { settings: { a: 1 } } },
  offline: { routes: ['/my-tours'], reads: ['departures'], hours: 36, rows: 500 },
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('a staff side\'s start', () => {
  function side() {
    const store = memoryKept();
    let at = START;
    const start = (answer: () => Promise<Response>, over: Partial<OpenStaffOptions> = {}) =>
      openStaff({ base: '/apps/tours/staff/', pathname: '/apps/tours/staff/my-tours', now: () => new Date(at), settings: ['hold_hours'], store, renew: async () => here(), fetch: answer as unknown as typeof fetch, wait: 50, ...over });
    return { store, start, pass: (ms: number) => (at += ms) };
  }
  const lost = () => Promise.reject(new TypeError('Failed to fetch'));

  it('is the server\'s document with a signal, and the kept one without: with no address, token, key or unnamed setting', async () => {
    const s = side();
    const live = await s.start(async () => json(DOC));
    expect(live).toMatchObject({ state: 'live', folder: '/apps/tours/staff/', document: DOC });
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    s.pass(HOUR);
    const kept = await s.start(lost);
    expect(kept).toMatchObject({ state: 'kept', asOf: new Date(START) });
    const doc = (kept as { document: Record<string, unknown> }).document;
    expect(doc).toMatchObject({ connectionId: 'c1', installId: 'i1', tables: DOC.tables, user: { id: 'u1', name: 'Ava' }, settings: { hold_hours: 12 }, offline: DOC.offline });
    // The server's clock goes on from where it was.
    expect(doc['now']).toBe(new Date(START + HOUR + 60_000).toISOString());
    expect(doc['csrfToken']).toBe('');
    expect(JSON.stringify(Object.values(doc))).not.toMatch(/ava@example|token|pk_1|secret_note|payments|crm/);
  });

  it('opens what was kept when the server does not answer in time, or is not well', async () => {
    const s = side();
    const live = await s.start(async () => json(DOC));
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    const hangs = ((_input: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect((await s.start(lost, { fetch: hangs })).state).toBe('kept');
    expect((await s.start(async () => new Response('<h1>Bad gateway</h1>', { status: 502 }))).state).toBe('kept');
  });

  it.each([[401, { error: { code: 'SESSION_EXPIRED' } }], [403, { error: { code: 'FORBIDDEN' } }], [404, { error: { code: 'NOT_FOUND' } }], [410, { error: { code: 'GONE' } }], [503, { error: { code: 'APP_DISABLED' } }], [503, { error: { code: 'SURFACE_OFF' } }]])('throws what was kept away at a %i of the server\'s own', async (status, body) => {
    const s = side();
    const live = await s.start(async () => json(DOC));
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    expect(await s.start(async () => json(body, status))).toMatchObject({ state: 'refused', status });
    expect((await s.start(lost)).state).toBe('none');
  });

  it('keeps nothing of a side that says no `offline` (any more), and nothing for an address off this origin', async () => {
    const s = side();
    const live = await s.start(async () => json(DOC));
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    expect(await s.start(async () => json({ ...DOC, offline: undefined }))).toMatchObject({ state: 'live', page: null });
    expect((await s.start(lost)).state).toBe('none');
    expect((await openStaff({ base: '//elsewhere.example/', pathname: '/apps/x/staff/', now: () => new Date(START), store: s.store })).state).toBe('none');
  });

  it('is gone after its hours', async () => {
    const s = side();
    const live = await s.start(async () => json(DOC));
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    s.pass(36 * HOUR);
    expect((await s.start(lost)).state).toBe('none');
  });

  it('never opens one person\'s frame for another who signed in after', async () => {
    const s = side();
    await keepFrame({ scope: '/apps/tours/staff/', page: 'side', install: 'i1', connection: 'c1', person: 'u1' }, { document: DOC, ahead: 0 }, { hours: 36 }, 100 * HOUR, new Date(START), s.store);
    const live = await s.start(async () => json({ ...DOC, user: { id: 'u2', name: 'Ben', email: 'b@example.com' } }), { renew: async () => here({ person: 'u2' }) });
    await (live as { page: { renew: () => Promise<unknown> } }).page.renew();
    expect((await s.start(lost) as { document: { user: unknown } }).document.user).toEqual({ id: 'u2', name: 'Ben' });
  });
});
