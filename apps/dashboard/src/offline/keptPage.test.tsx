// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S PAGE THAT OPENS AGAIN WITHOUT A SIGNAL, through the dashboard's
 * own router: what is kept while there is one, what opens when there is none,
 * and everything that ends it.
 */
import { emptyPhone, KEPT_FOR_COOKIE, KEPT_MARK, openOfflinePage, type OfflineAnswer } from '@adminium/app-kit/offline';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetAddOnModules, setAddOnModuleImporter } from '../add-ons/client.js';
import { useKept } from '../add-ons/data-kit/kept.js';
import { hasCsrfToken, setCsrfToken } from '../app/api.js';
import type { AddOnNavPage, BootstrapData } from '../app/bootstrap.js';
import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import { keptFor } from './mark.js';
import { comeBack, refused, resetSignal, signalNow } from './open.js';
import { testPhone } from './testPhone.js';

const HOUR = 3_600_000;
const PAGE: AddOnNavPage = { addOnKey: 'rounds', ref: 'mine', labelKey: 'x', fallback: 'My stops', icon: 'map', client: 'dist/pages/mine.js', group: 'library', order: 1, adminOnly: false, detail: false, offline: { reads: ['stops'], hours: 36, rows: 500 } };
const ADD_ON = { key: 'rounds', name: 'Rounds', version: '1.0.0', hostApi: 2, settingValues: { key: 'a-setting' }, bundles: [{ path: PAGE.client, url: '/api/v1/add-ons/rounds/pages/mine/bundle', integrity: 'sha256-x', ref: 'mine' }] };
const TABLE = { can: { read: true, create: false, update: true, delete: false }, unreadable: [] };
const KIT = { connectionId: 'cnx_1', tables: { stops: { id: 'public.rounds_stops', ...TABLE }, people: { id: 'public.rounds_people', ...TABLE } }, hosts: [], has: {} };
const KEPT: OfflineAnswer = { state: 'kept', person: 'usr_test', left: 100 * HOUR, version: 'a', changed: true };

type Server = { bootstrap: () => Response | Promise<Response>; stops: () => Response; people: () => Response };
let phone: ReturnType<typeof testPhone>;
let server: Server | null;
let calls: string[];
let carried: Record<string, string>[];
let session: BootstrapData;
let restoreI18n: () => void;
let restoreImporter: () => void;

function Stops() {
  const stops = useKept('mine', { table: 'stops' });
  const people = useKept('all', { table: 'people' });
  const [typed, setTyped] = useState('');
  return (
    <div>
      <input aria-label="note" value={typed} onChange={(event) => setTyped(event.target.value)} />
      <p data-testid="stops">{JSON.stringify([stops.rows.map((row) => row['name']), stops.live, stops.error?.code ?? null])}</p>
      <p data-testid="people">{JSON.stringify([people.rows.length, people.error?.code ?? null])}</p>
    </div>
  );
}

const refusal = (status: number) => jsonResponse(status, { error: { code: status === 401 ? 'SESSION_EXPIRED' : 'FORBIDDEN', message: 'no', requestId: 'r' } });

beforeAll(() => {
  // The page's file is not on any server here: its preload link has nothing to fetch.
  Object.assign((window as unknown as { happyDOM: { settings: Record<string, unknown> } }).happyDOM.settings, { disableJavaScriptFileLoading: true, handleDisabledFileLoadingAsSuccess: true });
  restoreI18n = installTestI18n();
  restoreImporter = setAddOnModuleImporter(() => Promise.resolve({ default: Stops }));
});
afterAll(() => {
  restoreI18n();
  restoreImporter();
});
beforeEach(() => {
  calls = [];
  carried = [];
  session = makeBootstrap({ csrfToken: 'the-token', addOnNav: { groups: [], pages: [PAGE] } } as Partial<BootstrapData>);
  server = {
    bootstrap: () => jsonResponse(200, { data: session }),
    stops: () => jsonResponse(200, { data: [{ id: 1, name: 'Harbour Cafe' }], page: {} }),
    people: () => jsonResponse(200, { data: [{ id: 9, name: 'Somebody' }], page: {} }),
  };
  phone = testPhone();
  phone.enter();
  phone.answers(KEPT);
  vi.stubGlobal('WebSocket', class { send(): void {} close(): void {} });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('rounds_stops')) carried.push((init?.headers ?? {}) as Record<string, string>);
      if (server === null) throw new TypeError('Failed to fetch');
      if (url.startsWith('/api/v1/bootstrap')) return server.bootstrap();
      if (url.includes('/kit')) return jsonResponse(200, KIT);
      if (url.includes('rounds_stops')) return server.stops();
      if (url.includes('rounds_people')) return server.people();
      if (url === '/api/v1/add-ons') return jsonResponse(200, { addOns: [ADD_ON] });
      return jsonResponse(200, { data: null });
    }),
  );
});
afterEach(() => {
  cleanup();
  phone.leave();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  resetSignal();
  setCsrfToken(null);
});

/** The page loaded as a browser loads it: nothing in memory from before. */
function load(path = '/add-ons/rounds/mine') {
  cleanup();
  resetSignal();
  forgetAddOnModules();
  setCsrfToken(null);
  calls = [];
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
  const router = createAppRouter(client, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { client, router };
}
/** What the page shows of a list, once it has an answer. */
const said = (id: string): Promise<unknown[]> =>
  waitFor(
    () => {
      const [rows, ...rest] = JSON.parse(screen.getByTestId(id).textContent ?? 'null') as unknown[];
      if (rest.at(-1) === null && (rows === 0 || (Array.isArray(rows) && rows.length === 0))) throw new Error('still loading');
      return [rows, ...rest];
    },
    { timeout: 5000 },
  );
/** Opened with a signal, until its rows and its frame lie on the phone. */
async function opened() {
  const page = load();
  await waitFor(() => expect([phone.held('rows').length, phone.held('frames').length]).toEqual([1, 1]), { timeout: 5000 });
  return page;
}

describe('with a signal', () => {
  it('is the dashboard as ever, and keeps this page, its named table, and nothing that could be used elsewhere', async () => {
    await opened();
    expect(await screen.findByRole('button', { name: 'Account menu' })).toBeTruthy();
    expect(await said('stops')).toEqual([['Harbour Cafe'], true, null]);
    expect(await said('people')).toEqual([1, null]);
    // Rows that are kept are asked for as the person they are kept for.
    expect(carried[0]).toMatchObject({ 'x-adminium-as': 'usr_test' });
    expect(keptFor()).toBe('usr_test');
    expect(phone.held('rows').map((row) => [row['scope'], row['page'], row['connection'], row['person']])).toEqual([['/add-ons/', 'rounds/mine', 'cnx_1', 'usr_test']]);
    const text = phone.text();
    for (const secret of ['the-token', 'ava@adminium.io', 'super-admin', 'a-setting', 'Somebody', 'Customers']) expect(text, secret).not.toContain(secret);
  });

  it('a page without the word registers nothing and keeps nothing', async () => {
    const { offline: _offline, ...plain } = PAGE;
    session = makeBootstrap({ addOnNav: { groups: [], pages: [plain] } });
    load();
    expect(await said('stops')).toEqual([['Harbour Cafe'], true, null]);
    expect(phone.serviceWorker.register).not.toHaveBeenCalled();
    expect([phone.text(), keptFor()]).toEqual(['[]', null]);
  });

  it('a browser that keeps nothing starts with one question, and an ordinary page is never held to four seconds', async () => {
    load('/');
    await screen.findByRole('button', { name: 'Account menu' });
    expect(calls.filter((url) => url.startsWith('/api/v1/bootstrap'))).toHaveLength(1);
    expect(phone.serviceWorker.register).not.toHaveBeenCalled();
    await opened();
    // The same for one that does, on every address but an add-on's.
    server!.bootstrap = () => new Promise((resolve) => setTimeout(() => resolve(jsonResponse(200, { data: session })), 4500));
    load('/');
    await screen.findByRole('button', { name: 'Account menu' }, { timeout: 7000 });
    expect(signalNow()).toBe('live');
  }, 15_000);
});

describe('without one', () => {
  it('opens the page from the phone, says since when it is, and asks for nothing it cannot keep', async () => {
    await opened();
    server = null;
    load();
    expect(await said('stops')).toEqual([['Harbour Cafe'], false, null]);
    expect(await said('people')).toEqual([0, 'NO_ANSWER']);
    expect((await screen.findByTestId('kept-away')).textContent).toMatch(/as of \d\d:\d\d/);
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'My stops' })).toBeTruthy();
  });

  it('another page needs a connection', async () => {
    await opened();
    server = null;
    load('/add-ons/rounds/other');
    await waitFor(() => expect(document.body.textContent).toMatch(/offline/i));
    expect(signalNow()).toBe('live');
    // And from the kept page, by a link of its own.
    const { router } = load();
    await said('stops');
    await act(() => router.navigate({ to: '/account' }));
    expect(await screen.findByText('This page needs a connection')).toBeTruthy();
  });

  it('nothing opens once its time is over', async () => {
    phone.answers({ ...KEPT, left: 2 * HOUR });
    await opened();
    server = null;
    const now = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: now + 2 * HOUR + 1000 });
    load();
    await waitFor(() => expect(document.body.textContent).toMatch(/offline/i));
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('a page left open past its time shows its rows no longer', async () => {
    phone.answers({ ...KEPT, left: 2 * HOUR });
    await opened();
    server = null;
    const { client } = load();
    expect(await said('stops')).toEqual([['Harbour Cafe'], false, null]);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * HOUR + 1000 });
    await act(() => client.refetchQueries({ queryKey: ['data'] }));
    await waitFor(async () => expect(await said('stops')).toEqual([[], false, 'NO_ANSWER']));
  });
});

describe('when the server is heard again', () => {
  async function away() {
    await opened();
    const back = server;
    server = null;
    const page = load();
    await said('stops');
    await waitFor(() => expect(signalNow()).toBe('away'));
    server = back;
    return page;
  }

  it('the same person goes on where they are, with live rows and what they typed', async () => {
    await away();
    const note = screen.getByLabelText<HTMLInputElement>('note');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(note, 'left at the door');
      note.dispatchEvent(new Event('input', { bubbles: true }));
    });
    server!.stops = () => jsonResponse(200, { data: [{ id: 1, name: 'Harbour Cafe' }, { id: 2, name: 'Second Wind' }], page: {} });
    await act(async () => expect(await comeBack()).toBe(true));
    await waitFor(async () => expect(await said('stops')).toEqual([['Harbour Cafe', 'Second Wind'], true, null]));
    expect(screen.getByLabelText<HTMLInputElement>('note').value).toBe('left at the door');
    expect(screen.getByTestId('kept-back')).toBeTruthy();
  });

  it.each([401, 403])('a session answered %i: the rows go, and the page says "Sign in again"', async (status) => {
    await away();
    server!.bootstrap = () => refusal(status);
    await act(async () => expect(await comeBack()).toBe(false));
    expect(await screen.findByText('Sign in again')).toBeTruthy();
    expect(screen.queryByTestId('stops')).toBeNull();
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('somebody else is signed in: the page is loaded anew, with nothing of the one before', async () => {
    await away();
    session = makeBootstrap({ user: { ...session.user, id: 'usr_other' }, addOnNav: { groups: [], pages: [PAGE] } });
    const reload = vi.fn();
    await act(async () => expect(await comeBack(reload)).toBe(false));
    expect(reload).toHaveBeenCalledOnce();
    // Their token is not taken by a page drawn for the one before: nothing that waited goes with it.
    expect(hasCsrfToken()).toBe(false);
    expect(signalNow()).toBe('refused');
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('a server that is not there yet changes nothing', async () => {
    await away();
    server!.bootstrap = () => refusal(502);
    await act(async () => expect(await comeBack()).toBe(false));
    expect(signalNow()).toBe('away');
    expect(phone.held('rows')).toHaveLength(1);
  });
});

describe('a save no page can send any more', () => {
  const GONE = 'adminium-queue:add-on.checks.mft_gone:cnx_1:usr_test';
  const looked = () => act(() => void document.dispatchEvent(new Event('visibilitychange')));
  const told = () => screen.queryAllByText('Some saves can’t be sent any more');

  it('holds no new version back, and is said once', async () => {
    await opened();
    phone.lines([{ key: 'a', state: 'waiting' }, { key: 'b', state: 'sent' }]);
    localStorage.setItem('adminium-queues', JSON.stringify([GONE]));
    for (let look = 0; look < 2; look += 1) {
      const before = phone.asked.length;
      looked();
      await waitFor(() => expect(phone.asked.length).toBeGreaterThan(before));
      expect(phone.asked.at(-1)).toMatchObject({ held: false });
      await waitFor(() => expect(told()).toHaveLength(1));
    }
    expect(screen.getByText(/^1 save on this device was made on a page that is no longer in your menu/)).toBeTruthy();
    // Loaded again: it was said.
    load();
    await said('stops');
    await waitFor(() => expect(phone.asked.at(-1)).toMatchObject({ held: false }));
    expect(told()).toHaveLength(0);
  });

  it('is waited for after all when the server\'s menu lists its page by now, or the server is not heard', async () => {
    await opened();
    phone.lines([{ key: 'a', state: 'waiting' }]);
    localStorage.setItem('adminium-queues', JSON.stringify([GONE]));
    const { bootstrap } = server!;
    const lookedHeld = async () => {
      const before = phone.asked.length;
      looked();
      await waitFor(() => expect(phone.asked.length).toBeGreaterThan(before));
      expect(phone.asked.at(-1)).toMatchObject({ held: true });
    };
    server!.bootstrap = () => jsonResponse(503, { error: { code: 'UNAVAILABLE', message: 'x', requestId: 'r' } });
    await lookedHeld();
    server!.bootstrap = bootstrap;
    session = { ...session, addOnNav: { groups: [], pages: [PAGE, { ...PAGE, addOnKey: 'checks', installId: 'mft_gone' }] } } as BootstrapData;
    await lookedHeld();
    expect(told()).toHaveLength(0);
  });
});

describe('what ends it, at the next start with a signal', () => {
  it('signed out: what was kept is gone', async () => {
    await opened();
    server!.bootstrap = () => refusal(401);
    const { router } = load();
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('somebody else on the same phone, wherever they start', async () => {
    await opened();
    session = makeBootstrap({ user: { ...session.user, id: 'usr_other' } });
    phone.answers({ state: 'left', why: 'nothing' });
    load('/');
    await waitFor(() => expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]));
    // None of their pages opens without a signal: the worker was asked, so that it leaves.
    await waitFor(() => expect(keptFor()).toBeNull());
  });

  it('a sign-out by any screen: nothing opens without a signal, and nothing is left', async () => {
    await opened();
    // An app's own sign-out: the server took the name back, and no code of the dashboard ran.
    document.cookie = `${KEPT_FOR_COOKIE}=; path=/; max-age=0`;
    server = null;
    load();
    await waitFor(() => expect(document.body.textContent).toMatch(/offline/i));
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('the sign-in page empties the phone, also of an app that was the only one to keep anything', async () => {
    const guide = { scope: '/apps/tours/staff/', page: 'side', install: 'i1', connection: 'c1', person: 'usr_guide' };
    const lies = async () => {
      document.cookie = `${KEPT_FOR_COOKIE}=usr_guide; path=/`;
      const side = openOfflinePage({ owner: guide, limits: { hours: 36, rows: 10 }, frame: () => ({ name: 'Ava' }), now: () => new Date(), renew: () => Promise.resolve({ ...KEPT, person: 'usr_guide' }) });
      await side.renew();
      await side.kept.ask('guests', () => Promise.resolve([{ id: 1 }]));
      expect([phone.held('rows').length, phone.held('frames').length, localStorage.getItem(KEPT_MARK)]).toEqual([1, 1, 'usr_guide']);
    };
    await lies();
    // Their session is over: the server says so, and takes the name back with it.
    const { bootstrap } = server!;
    server!.bootstrap = () => {
      document.cookie = `${KEPT_FOR_COOKIE}=; path=/; max-age=0`;
      return refusal(401);
    };
    load('/login');
    await waitFor(() => expect([phone.held('rows'), phone.held('frames'), keptFor()]).toEqual([[], [], null]));
    server!.bootstrap = bootstrap;
    // Somebody else who is signed in already and opens the dashboard.
    session = makeBootstrap({ user: { ...session.user, id: 'usr_other' } });
    await lies();
    load('/');
    await screen.findByRole('button', { name: 'Account menu' });
    await waitFor(() => expect([phone.held('rows'), phone.held('frames'), keptFor()]).toEqual([[], [], null]));
  });

  it('the sign-in page opened by somebody who is signed in takes nothing from them, and neither does one that hears no server', async () => {
    await opened();
    load('/login');
    await waitFor(() => expect(calls).toContain('/api/v1/bootstrap'));
    server = null;
    load('/login');
    await waitFor(() => expect(calls).toContain('/api/v1/bootstrap'));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect([phone.held('rows').length, phone.held('frames').length, keptFor()]).toEqual([1, 1, 'usr_test']);
  });

  it('emptied from another tab while the page is open: the next look keeps it again', async () => {
    await opened();
    await emptyPhone();
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect([phone.held('rows').length, phone.held('frames').length]).toEqual([1, 1]));
  });

  it('a session that is over takes this person\'s rows, and not those of who is signed in by then', async () => {
    await opened();
    const no = { status: 401, code: 'UNAUTHENTICATED' };
    document.cookie = `${KEPT_FOR_COOKIE}=usr_test; path=/`;
    await refused(no, 'usr_ava');
    expect(phone.held('rows')).toHaveLength(1);
    await refused(no, 'usr_test');
    expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]);
  });

  it('a page taken away with its role, while another stays', async () => {
    await opened();
    session = makeBootstrap({ addOnNav: { groups: [], pages: [{ ...PAGE, ref: 'office' }] } });
    load('/');
    await waitFor(() => expect([phone.held('rows'), phone.held('frames')]).toEqual([[], []]));
    expect(keptFor()).toBe('usr_test');
  });

  it('the table taken away: the rows of the page go, and it says why', async () => {
    await opened();
    server!.stops = () => refusal(403);
    load();
    await waitFor(async () => expect(await said('stops')).toEqual([[], false, 'FORBIDDEN']));
    await waitFor(() => expect(phone.held('rows')).toEqual([]));
  });

  it('the switch is off: the worker leaves, and the page is an ordinary one', async () => {
    await opened();
    phone.answers({ state: 'left', why: 'off' });
    const { offline: _offline, ...plain } = PAGE;
    session = makeBootstrap({ addOnNav: { groups: [], pages: [plain] } });
    load();
    expect(await said('stops')).toEqual([['Harbour Cafe'], true, null]);
    await waitFor(() => expect([phone.held('rows'), phone.held('frames'), keptFor()]).toEqual([[], [], null]));
  });
});
