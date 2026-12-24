// SPDX-License-Identifier: MIT
/**
 * A phone that changes hands, and a server that is away for a moment: what is
 * kept belongs to a person, an install and a connection, which is held to at
 * each use; and only Adminium's own word throws anything away.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { endsKept, forgetKept, keepFrame, keepOnly, keepWhere, KEPT_MARK, memoryKept, openFrame, openKept, phoneKept, type KeptOwner, type KeptStore } from '../../src/offline/kept.js';
import { queueName } from '../../src/offline.js';
import { openOfflinePage } from '../../src/offline/page.js';
import { openStaff, type OpenStaffOptions, type StaffOpening } from '../../src/offline/side.js';
import { renewOffline, type OfflineAnswer } from '../../src/offline/worker.js';
import { createSessionTransport } from '../../src/staff/session.js';

const now = () => new Date(Date.UTC(2026, 11, 24, 9, 12));
const owner: KeptOwner = { scope: '/add-ons/', page: 'rounds/rounds-mine', install: 'i1', connection: 'c1', person: 'ava' };
const limits = { hours: 36, rows: 500 };
const kept: OfflineAnswer = { state: 'kept', person: 'ava', version: 'a', left: 1e9, changed: false };
const ready = () => ({ left: 1e9 });
type Kept = Extract<StaffOpening, { state: 'kept' }>;
type Live = Extract<StaffOpening, { state: 'live' }>;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A phone whose browser holds the server's last word about who is signed in. */
function named(person: string | null): { store: KeptStore; say: (next: string | null) => void } {
  let is = person;
  return { store: { ...memoryKept(), signedIn: () => is }, say: (next) => { is = next; } };
}

describe('whose rows they are', () => {
  it.each([['somebody else', 'ben'], ['nobody', null]])('is compared with the person the server named last: with %s nothing opens, and all of it goes', async (_who, next) => {
    const phone = named('ava');
    const page = openKept({ owner, limits, now, ready, store: phone.store });
    await page.ask('stops', async () => [{ id: 1 }]);
    await keepFrame(owner, { name: 'Ava' }, limits, 1e9, now(), phone.store);
    expect(await openFrame(owner.scope, owner.page, now(), phone.store)).not.toBeNull();
    phone.say(next);
    // The page that is still open shows no more of it, and neither does one that opens.
    expect(await page.read('stops')).toBeNull();
    expect(await openFrame(owner.scope, owner.page, now(), phone.store)).toBeNull();
    phone.say('ava');
    expect(await page.read('stops')).toBeNull();
    expect(await openFrame(owner.scope, owner.page, now(), phone.store)).toBeNull();
  });

  it('is asked before writing too: rows a page of the first person hears for the second are not kept under either name', async () => {
    const phone = named('ava');
    const page = openKept({ owner, limits, now, ready, store: phone.store });
    phone.say('ben');
    await page.ask('stops', async () => [{ id: 1, of: 'ben' }]);
    expect(await keepFrame(owner, {}, limits, 1e9, now(), phone.store)).toBe(false);
    expect(page.kind()).toBe('none');
    phone.say('ava');
    expect(await page.read('stops')).toBeNull();
  });

  it('is read from the cookie the server sets, and marked for the dashboard to look', async () => {
    const marks = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => marks.set(key, value), removeItem: (key: string) => marks.delete(key) });
    vi.stubGlobal('indexedDB', {});
    for (const [cookie, person] of [['a=1; adminium_kept_for=u%201; b=2', 'u 1'], ['adminium_kept_for=', null], ['adminium_kept_for=%', null], ['xadminium_kept_for=u1', null], ['', null]] as const) {
      vi.stubGlobal('document', { cookie });
      expect(phoneKept().signedIn?.(), cookie).toBe(person);
    }
    phoneKept().noted?.('u1');
    expect(marks.get(KEPT_MARK)).toBe('u1');
    await forgetKept(memoryKept());
    expect(marks.size).toBe(0);
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('full'); } });
    expect(() => phoneKept().noted?.('u1')).not.toThrow();
  });

  it('is an install\'s too: a new one at the same address starts empty', async () => {
    const store = memoryKept();
    await openKept({ owner, limits, now, ready, store }).ask('stops', async () => [{ id: 1 }]);
    await keepFrame({ ...owner, install: 'i2' }, {}, limits, 1e9, now(), store);
    expect(await openKept({ owner, limits, now, ready, store }).read('stops')).toBeNull();
    expect(await openKept({ owner: { ...owner, install: 'i2' }, limits, now, ready, store }).read('stops')).toBeNull();
    expect(queueName('tours', 'c1', 'ava', 'i2')).not.toBe(queueName('tours', 'c1', 'ava', 'i1'));
    expect(queueName('tours', 'c1', 'ava')).toBe('adminium-queue:tours:c1:ava');
  });

  it('says how much is left when it is thrown away for others', async () => {
    const store = memoryKept();
    await openKept({ owner, limits, now, ready, store }).ask('stops', async () => [{ id: 1 }]);
    expect(await keepWhere((one) => one.person === 'ava', store)).toBe(1);
    await keepOnly('ben', store);
    expect(await keepWhere(() => true, store)).toBe(0);
  });
});

describe('after a sign-out', () => {
  it('a page still open in another tab writes no row and no frame, and says that nothing is kept', async () => {
    const store = memoryKept();
    const page = openOfflinePage({ owner, limits, frame: () => ({ name: 'Ava Reyes' }), now, store, renew: async () => ({ ...kept }) });
    await page.renew();
    await forgetKept(store);
    await page.renew();
    await page.kept.ask('stops', async () => [{ id: 1 }]);
    expect(await openFrame(owner.scope, owner.page, now(), store)).toBeNull();
    expect(await keepWhere(() => true, store)).toBe(0);
    expect(page.keeps()).toBe(false);
  });
});

describe('emptied from another tab, while the same person is signed in', () => {
  const opened = (answer: () => OfflineAnswer | Promise<OfflineAnswer>) => {
    const phone = named('ava');
    const page = openOfflinePage({ owner, limits, frame: () => ({ name: 'Ava' }), now, store: phone.store, renew: async () => answer() });
    const frame = async () => (await openFrame(owner.scope, owner.page, now(), phone.store)) !== null;
    return { ...phone, page, frame };
  };

  it('the page keeps its frame and its rows anew at its next look', async () => {
    const p = opened(() => ({ ...kept }));
    await p.page.renew();
    let rows = [{ id: 1 }];
    await p.page.kept.ask('stops', async () => rows);
    await forgetKept(p.store);
    // Asked before the next look: nothing is written, and the page says so.
    await p.page.kept.ask('stops', async () => rows);
    expect([p.page.keeps(), await p.page.kept.read('stops')]).toEqual([false, null]);
    rows = [{ id: 2 }];
    await p.page.renew();
    expect([p.page.keeps(), await p.frame()]).toEqual([true, true]);
    await vi.waitFor(async () => expect((await p.page.kept.read('stops'))?.rows).toEqual([{ id: 2 }]));
  });

  it('says that nothing is kept while no server is heard, and while the server names somebody else or nobody', async () => {
    let answer: OfflineAnswer = { ...kept };
    const p = opened(() => answer);
    await p.page.renew();
    await forgetKept(p.store);
    answer = { state: 'unheard' };
    await p.page.renew();
    expect([p.page.state(), p.page.keeps()]).toEqual(['kept', false]);
    answer = { ...kept };
    for (const other of ['ben', null]) {
      p.say(other);
      await p.page.renew();
      p.say('ava');
      expect([p.page.keeps(), await p.frame()], String(other)).toEqual([false, false]);
    }
    await p.page.renew();
    expect([p.page.keeps(), await p.frame()]).toEqual([true, true]);
  });

  it('a sign-out while the server answers still counts, and so does one while the rows are on their way', async () => {
    let wipe = false;
    const p = opened(async () => {
      if (wipe) await forgetKept(p.store);
      return { ...kept };
    });
    await p.page.renew();
    wipe = true;
    await p.page.renew();
    expect([p.page.keeps(), await p.frame()]).toEqual([false, false]);
    wipe = false;
    let come: (rows: { id: number }[]) => void = () => undefined;
    const loads = [new Promise<{ id: number }[]>((resolve) => { come = resolve; }), Promise.resolve([{ id: 2 }])];
    const asked = p.page.kept.ask('stops', () => loads.shift()!);
    await p.page.renew();
    await vi.waitFor(async () => expect((await p.page.kept.read('stops'))?.rows).toEqual([{ id: 2 }]));
    come([{ id: 1 }]);
    await asked;
    // The answer of before is not written, and says nothing against what is kept since.
    expect([(await p.page.kept.read('stops'))?.rows, p.page.keeps()]).toEqual([[{ id: 2 }], true]);
  });
});

describe('an old tab of somebody who has left', () => {
  it('takes away what is its own, and never the same page kept for who came after', async () => {
    const phone = named('ava');
    let answer: OfflineAnswer = { ...kept };
    const open = (person: string) => openOfflinePage({ owner: { ...owner, person }, limits, frame: () => ({ name: person }), now, store: phone.store, renew: async () => answer });
    const avas = open('ava');
    await avas.renew();
    await forgetKept(phone.store);
    phone.say('ben');
    answer = { ...kept, person: 'ben' };
    const bens = open('ben');
    await bens.renew();
    await bens.kept.ask('stops', async () => [{ id: 1 }]);
    expect(await avas.renew()).toMatchObject({ state: 'refused', why: 'another person' });
    expect(avas.keeps()).toBe(false);
    expect((await openFrame(owner.scope, owner.page, now(), phone.store))?.person).toBe('ben');
    expect((await bens.kept.read('stops'))?.rows).toEqual([{ id: 1 }]);
  });
});

describe('whose word ends it', () => {
  it('is Adminium\'s alone: a proxy\'s 404, or an answer without a code, is none', async () => {
    expect(endsKept({ status: 404, code: 'NOT_FOUND' })).toBe(true);
    for (const said of [{ status: 404 }, { status: 404, code: 'INTERNAL' }, { status: 401, code: 7 }, { status: 404, code: 'not found' }, { status: 409, code: 'CONFLICT' }, null, 'no']) expect(endsKept(said)).toBe(false);
    const store = memoryKept();
    const page = openKept({ owner, limits, now, ready, store });
    await page.ask('stops', async () => [{ id: 1 }]);
    const answer = await page.ask('stops', () => Promise.reject(Object.assign(new Error('404'), { status: 404, code: 'INTERNAL' })));
    expect(answer).toMatchObject({ live: false, rows: [{ id: 1 }] });
  });

  it('a worker that needs more than three minutes for a new release costs nobody their rows', async () => {
    vi.useFakeTimers();
    let after = 0;
    const active = { state: 'activated', postMessage: (_message: unknown, [port]: { postMessage: (answer: unknown) => void }[]) => setTimeout(() => port!.postMessage(kept), after) };
    vi.stubGlobal('navigator', { serviceWorker: { register: async () => ({ active, installing: null, waiting: null, update: async () => undefined }) } });
    vi.stubGlobal('MessageChannel', class {
      port1: { onmessage: ((event: { data: unknown }) => void) | null; close: () => void } = { onmessage: null, close: () => undefined };
      port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
    });
    const page = openOfflinePage({ owner, limits, frame: () => ({}), now, store: memoryKept(), renew: renewOffline });
    const run = async <T>(work: () => Promise<T>, ms: number): Promise<T> => {
      const done = work();
      await vi.advanceTimersByTimeAsync(ms);
      return done;
    };
    await run(() => page.renew(), 1_000);
    await run(() => page.kept.ask('stops', async () => [{ id: 1 }]), 10);
    after = 200_000;
    expect(await run(() => page.renew(), 181_000)).toMatchObject({ state: 'unheard' });
    expect((await page.kept.read('stops'))?.rows).toEqual([{ id: 1 }]);
    expect(page.keeps()).toBe(true);
  });

  it('a worker whose script does not come while the server restarts goes on with what it has', async () => {
    const worker = (active: unknown) => vi.stubGlobal('navigator', { serviceWorker: { register: () => Promise.reject(new TypeError('404')), getRegistration: async () => ({ active }) } });
    worker({ state: 'activated' });
    expect(await renewOffline('/add-ons/')).toEqual({ state: 'unheard' });
    worker(null);
    expect(await renewOffline('/add-ons/')).toEqual({ state: 'none' });
  });
});

describe('thrown away under an open page', () => {
  const opened = (answers: OfflineAnswer[]) => {
    const store = memoryKept();
    return openOfflinePage({ owner, limits, frame: () => ({}), now, store, renew: async () => answers.shift() ?? { ...kept } });
  };

  it('its questions are asked again once the phone keeps it again', async () => {
    const page = opened([kept, { state: 'failed' }]);
    await page.renew();
    let rows = [{ id: 1 }];
    const late = vi.fn();
    await page.kept.ask('stops', async () => rows, { late });
    await page.renew();
    expect(await page.kept.read('stops')).toBeNull();
    rows = [{ id: 2 }];
    await page.renew();
    await vi.waitFor(async () => expect((await page.kept.read('stops'))?.rows).toEqual([{ id: 2 }]));
    expect(late).toHaveBeenCalledWith(expect.objectContaining({ rows: [{ id: 2 }], live: true }));
  });

  it('a question the server refused is not asked again by itself', async () => {
    const page = opened([kept]);
    await page.renew();
    const load = vi.fn(() => Promise.reject(Object.assign(new Error('no'), { status: 403, code: 'FORBIDDEN' })));
    await expect(page.kept.ask('stops', load)).rejects.toThrow('no');
    await page.kept.again();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('other rights are other rows: today\'s are asked again, yesterday\'s go', async () => {
    const page = opened([{ ...kept, rights: 'r1' }, { ...kept, rights: 'r1' }, { ...kept, rights: 'r2' }]);
    await page.renew();
    await page.kept.ask('stops', async () => [{ id: 1, phone: '555' }]);
    await page.renew();
    expect(await page.kept.read('stops')).not.toBeNull();
    const again = vi.spyOn(page.kept, 'again').mockResolvedValue(undefined);
    await page.renew();
    expect(await page.kept.read('stops')).toBeNull();
    expect(again).toHaveBeenCalledTimes(1);
  });
});

describe('what a page offers', () => {
  it('is never itself: one the server drew is the newest, whatever version a waiting save holds on the phone', async () => {
    const answers: OfflineAnswer[] = [{ ...kept, state: 'held', newest: 'b' }, { ...kept, state: 'held', newest: 'b' }, { ...kept, state: 'held', newest: 'c' }];
    const page = openOfflinePage({ owner, limits, frame: () => ({}), now, store: memoryKept(), renew: async () => answers.shift()! });
    await page.renew();
    expect(page.newer()).toBe(false);
    await page.renew();
    expect(page.newer()).toBe(false);
    await page.renew();
    expect(page.newer()).toBe(true);
  });
});

const config = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', installId: 'i1', appName: 'Tours', tables: { guests: 'tours_guests' }, user: { id: 'ava', name: 'Ava' }, csrfToken: 'token-of-ava',
  offline: { routes: ['/today'], reads: ['guests'], hours: 36, rows: 500 }, ...over,
});
/** A staff side at its address; `answer` is what the server says there, null for a lost line. */
function side(store: KeptStore = memoryKept()) {
  let answer: (() => Response) | null = () => Response.json(config());
  const open = (over: Partial<OpenStaffOptions> = {}) =>
    openStaff({
      base: '/apps/tours/staff/', pathname: '/apps/tours/staff/today', now, store, renew: async () => ({ ...kept }),
      fetch: (async () => {
        if (answer === null) throw new TypeError('Failed to fetch');
        return answer();
      }) as unknown as typeof fetch,
      ...over,
    });
  return { store, open, says: (next: (() => Response) | null) => { answer = next; } };
}
async function keptSide() {
  const s = side();
  const live = (await s.open()) as Live;
  await live.page!.renew();
  await live.page!.kept.ask('guests', async () => [{ id: 1, name: 'Priya' }]);
  s.says(null);
  return { ...s, opened: (await s.open()) as Kept };
}

describe('a staff side', () => {
  it('that a proxy answers 404 for opens what is kept, and loses nothing', async () => {
    const s = await keptSide();
    s.says(() => new Response('404 page not found\n', { status: 404 }));
    const opened = (await s.open()) as Kept;
    expect(opened.state).toBe('kept');
    expect((await opened.page.kept.read('guests'))?.rows).toEqual([{ id: 1, name: 'Priya' }]);
  });

  it('of another install shows none of the rows of the one before', async () => {
    const s = await keptSide();
    s.says(() => Response.json(config({ installId: 'i2', tables: { guests: 'tours2_guests' } })));
    await ((await s.open()) as Live).page!.renew();
    s.says(null);
    const opened = (await s.open()) as Kept;
    expect(opened.document['installId']).toBe('i2');
    expect(await opened.page.kept.read('guests')).toBeNull();
  });

  it('keeps rows of the tables in `reads` alone, and says so when asked for another', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { opened } = await keptSide();
    await opened.page.renew();
    expect(await opened.page.kept.ask('health_notes', async () => [{ id: 1 }])).toMatchObject({ live: true, rows: [{ id: 1 }] });
    expect(await opened.page.kept.read('health_notes')).toBeNull();
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('health_notes'));
    await opened.page.kept.ask('guests:42', async () => [{ id: 42 }]);
    expect((await opened.page.kept.read('guests:42'))?.rows).toEqual([{ id: 42 }]);
    warned.mockRestore();
  });
});

describe('what an app sends from a page that opened from the phone', () => {
  /** A server where `person` is signed in, and what was written to it. */
  function server(person: string) {
    const sent: { path: string; as: string | undefined; token: string | undefined }[] = [];
    const fetchImpl = (async (path: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      if (path === '/api/v1/bootstrap') return Response.json({ data: { user: { id: person }, csrfToken: `token-of-${person}` } });
      if (path === '/api/v1/connections') return Response.json({ connections: [{ id: 'c1' }] });
      sent.push({ path, as: headers['x-adminium-as'], token: headers['x-adminium-csrf'] });
      return Response.json({ data: { id: 9 } });
    }) as unknown as typeof fetch;
    return { sent, fetchImpl };
  }
  const write = '/api/v1/data/c1/tours_guests';
  const transportOf = (opened: Kept, fetchImpl: typeof fetch, more: { person?: string; refreshToken?: () => Promise<string | null> }) =>
    createSessionTransport({ tableOfRef: { guests: 'tours_guests' }, connectionId: 'c1', installId: 'i1', staff: opened.document as unknown as { csrfToken: string }, fetchImpl, ...more });

  it('goes with the token the server gives the same person now, and says whose it is', async () => {
    const s = await keptSide();
    s.says(() => Response.json(config({ csrfToken: 'a-new-token' })));
    const to = server('ava');
    await transportOf(s.opened, to.fetchImpl, { person: 'ava', refreshToken: s.opened.token }).mutate(write, 'POST', { values: {} });
    expect(to.sent).toEqual([{ path: write, as: 'ava;i1;c1', token: 'a-new-token' }]);
  });

  it.each([['another person', { user: { id: 'ben', name: 'Ben' }, csrfToken: 'token-of-ben' }], ['another install', { installId: 'i2' }], ['another connection', { connectionId: 'c2' }]])('is not sent to %s, however the app asks', async (_what, over) => {
    const s = await keptSide();
    s.says(() => Response.json(config(over)));
    const to = server('ben');
    const ended = vi.fn();
    const own = transportOf(s.opened, to.fetchImpl, { person: 'ava', refreshToken: s.opened.token });
    await expect(own.mutate(write, 'POST', {})).rejects.toMatchObject({ status: 401 });
    // Without the way back the bootstrap is asked, and held to the same person.
    const plain = transportOf(s.opened, to.fetchImpl, { person: 'ava' });
    plain.onSessionEnded(ended);
    await expect(plain.mutate(write, 'POST', {})).rejects.toMatchObject({ status: 401 });
    await expect(plain.refresh()).rejects.toMatchObject({ status: 401 });
    expect(ended).toHaveBeenCalled();
    // An app that names nobody sends nothing at all.
    const unnamed = transportOf(s.opened, to.fetchImpl, {});
    await expect(unnamed.connection()).rejects.toMatchObject({ status: 401 });
    await expect(unnamed.mutate(write, 'POST', {})).rejects.toThrow();
    expect(to.sent).toEqual([]);
  });

  it('waits while nothing is heard, and ends when the server knows the person no more', async () => {
    const s = await keptSide();
    await expect(s.opened.token()).rejects.toMatchObject({ name: 'LostReply' });
    s.says(() => new Response('Bad gateway', { status: 502 }));
    await expect(s.opened.token()).rejects.toMatchObject({ name: 'LostReply' });
    s.says(() => Response.json({ error: { code: 'SESSION_EXPIRED' } }, { status: 401 }));
    await expect(s.opened.token()).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    s.says(null);
    expect((await s.open()).state).toBe('none');
  });

  it('a page the server drew says whose calls are too, and takes a new token the same way', async () => {
    const s = side();
    const live = (await s.open()) as Live;
    expect(await live.token()).toBe('token-of-ava');
    const to = server('ava');
    await createSessionTransport({ tableOfRef: {}, connectionId: 'c1', person: 'ava', staff: { csrfToken: 'token-of-ava' }, fetchImpl: to.fetchImpl }).get(write);
    expect(to.sent[0]?.as).toBe('ava');
  });
});
