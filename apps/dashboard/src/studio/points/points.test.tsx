// SPDX-License-Identifier: MIT
/**
 * Studio › Points to check (`/studio/points`), router-mounted:
 *
 *  - the order: the open points of the business's country, the open ones for
 *    every country, the checked ones, and those of other countries folded and
 *    not counted; the note about whose choices these are is said once;
 *  - a place is a link for whoever may open it, and its name alone otherwise;
 *  - marking sends the rev that was read, the name, the day and the note; an
 *    update in between is said in plain words and the page reads again;
 *  - "Suggest it for everybody" is a link to the publisher's repository that
 *    holds the app, version, point, language and typed wording, and nothing
 *    is sent from here;
 *  - the card lines say how many are open, and nothing at none.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import type { InstallPoints, PointView } from './pointsApi.js';
import { SUGGESTION_URL_MAX, suggestionUrl } from './suggestion.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const point = (key: string, over: Partial<PointView> = {}): PointView => ({
  key,
  rev: 1,
  ask: 'lawyer',
  countries: null,
  concerns: true,
  title: `Title of ${key}`,
  does: `What ${key} does.`,
  why: `Why ${key} may differ.`,
  choice: `What we chose for ${key}.`,
  where: [],
  checked: null,
  earlier: null,
  ...over,
});
const mark = { rev: 1, by: 'R. Vogel', on: '2026-12-01', note: 'By phone.', markedAt: 1, markedByName: 'Ola Nowak' };

let installs: InstallPoints[];
let calls: { method: string; url: string; body: unknown }[];
let putReply: { status: number; body: unknown };

const studio = (over: Partial<InstallPoints> = {}): InstallPoints => ({
  installId: 'mf_1',
  kind: 'app',
  key: 'studio',
  address: 'studio',
  name: 'Studio',
  version: '0.2.0',
  repository: 'https://github.com/adminiumjs/studio',
  country: { code: 'DE', source: 'app' },
  countrySetting: { kind: 'setting', name: 'Settings › Country', page: 'settings' },
  points: [
    point('fee', { ask: 'tax' }),
    point('early-start', {
      rev: 2,
      countries: ['DE', 'EU'],
      where: [
        { kind: 'legal', text: 'terms' },
        { kind: 'words', scope: 'app:studio', tag: 'en-US', part: 'customer', key: 'early.ask', mayOpen: true },
        { kind: 'email', name: 'Welcome', id: null },
        { kind: 'setting', name: 'Settings › Fee', page: 'settings' },
      ],
      earlier: mark,
    }),
    point('spain', { countries: ['ES'], concerns: false }),
    point('done', { checked: mark }),
  ],
  ...over,
});

beforeEach(() => {
  installs = [studio()];
  calls = [];
  putReply = { status: 200, body: { data: installs[0] } };
});
let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(path = '/studio/points') {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null });
    if (url.startsWith('/api/v1/bootstrap')) return Promise.resolve(jsonResponse(200, { data: makeBootstrap({ roles: ['super_admin'], systemActions: ['privacy.manage', 'payments.manage'] }) }));
    if (url === '/api/v1/points') return Promise.resolve(jsonResponse(200, { data: { installs } }));
    if (url === '/api/v1/points/open') return Promise.resolve(jsonResponse(200, { data: { installs: [{ installId: 'mf_1', kind: 'app', address: 'studio', open: 2 }] } }));
    if (url.startsWith('/api/v1/points/installs/')) return Promise.resolve(jsonResponse(putReply.status, putReply.body));
    if (url === '/api/v1/legal') return Promise.resolve(jsonResponse(200, { data: { installs: [] } }));
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'Not found' } }));
  });
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const card = async (key: string): Promise<HTMLElement> => {
  await screen.findAllByTestId('point');
  return screen.getAllByTestId('point').find((one) => one.dataset['point'] === key)!;
};
const keysIn = (testId: string): (string | undefined)[] => within(screen.getByTestId(testId)).getAllByTestId('point').map((one) => one.dataset['point']);
/** Opens the point's own part of the page: jsdom draws a closed `details` as open. */
const expand = async (one: HTMLElement): Promise<void> => {
  await userEvent.click(one.querySelector('summary')!);
};

describe('the page', () => {
  it('puts the points of the business’s country first, and folds the other countries’ away, uncounted', async () => {
    await open();
    await screen.findByTestId('points-install');
    expect(keysIn('points-here')).toEqual(['early-start']);
    expect(keysIn('points-everywhere')).toEqual(['fee']);
    expect(keysIn('points-checked')).toEqual(['done']);
    expect(keysIn('points-elsewhere')).toEqual(['spain']);
    expect((screen.getByTestId('points-elsewhere') as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByTestId('points-count').textContent).toBe('2 to check');
    expect(screen.getByRole('heading', { name: 'For a business in Germany' })).toBeTruthy();
    expect(screen.getByTestId('points-country').textContent).toContain('Germany');
    expect(screen.getAllByText('These are our choices, not legal advice.')).toHaveLength(1);
  });

  it('says whom to ask, who checked it, and that a changed text is open again', async () => {
    await open();
    expect((await card('fee')).textContent).toContain('Ask a tax adviser · Every country');
    expect((await card('early-start')).textContent).toContain('Ask a lawyer · Germany, European Union');
    expect(within(await card('early-start')).getByTestId('point-earlier').textContent).toBe('Open again: the text changed after R. Vogel checked it on Dec 1, 2026.');
    expect(within(await card('done')).getByTestId('point-checked').textContent).toBe('Checked by R. Vogel on Dec 1, 2026, entered by Ola Nowak');
  });

  it('links a place for whoever may open it, and names it for anyone else', async () => {
    await open();
    const one = await card('early-start');
    await expand(one);
    const link = (name: string) => within(one).getByRole('link', { name }).getAttribute('href');
    expect(link('Legal texts › Terms')).toBe('/studio/legal?scope=studio&kind=terms');
    const words = new URL(link('Translations › Customer screens › early.ask')!, 'http://x');
    expect(decodeURIComponent(words.pathname)).toBe('/studio/translations/app:studio/en-US');
    expect(Object.fromEntries(words.searchParams)).toEqual({ part: 'customer', q: 'early.ask', install: 'studio' });
    expect(link('Settings › Fee')).toBe('/p/settings');
    expect(within(one).queryByRole('link', { name: 'E-mail › Welcome' })).toBeNull();
    expect(one.textContent).toContain('E-mail › Welcome');
  });

  it('says how to set the country while none is known', async () => {
    installs = [studio({ country: { code: null, source: null } })];
    await open();
    expect((await screen.findByTestId('points-country')).textContent).toContain('No country is set for this business, so every point counts.');
    expect(within(screen.getByTestId('points-country')).getByRole('link').getAttribute('href')).toBe('/p/settings');
    cleanup();
    installs = [studio({ country: { code: null, source: null }, countrySetting: null })];
    await open();
    expect(await within(await screen.findByTestId('points-country')).findByRole('link', { name: 'Studio › Payments' })).toBeTruthy();
    cleanup();
    // A later copy is another business: the server's own country is not its.
    installs = [studio({ country: { code: null, source: null }, countrySetting: null, address: 'studio~b' })];
    await open();
    expect((await screen.findByTestId('points-country')).textContent).toBe('No country is set for this business, so every point counts.');
  });

  it('shows one app’s points by its address, and says when there are none', async () => {
    installs = [studio(), studio({ installId: 'mf_2', address: 'studio~b', name: 'Studio B' })];
    await open('/studio/points?app=studio~b');
    await screen.findByRole('heading', { name: 'Studio B' });
    expect(screen.getAllByTestId('points-install')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Show every app’s points' }).getAttribute('href')).toBe('/studio/points');
    cleanup();
    await open('/studio/points?app=gone');
    expect((await screen.findByRole('alert')).textContent).toContain('That app has no points to check');
    cleanup();
    installs = [];
    await open();
    expect(await screen.findByText('Nothing to check here')).toBeTruthy();
  });
});

describe('marking', () => {
  it('sends the rev that was read, the name, the day and the note', async () => {
    await open();
    const one = await card('early-start');
    await expand(one);
    await userEvent.click(within(one).getByTestId('point-mark'));
    const dialog = await screen.findByTestId('point-mark-dialog');
    await userEvent.click(within(dialog).getByTestId('point-mark-submit'));
    expect(within(dialog).getByText('Say who checked it.')).toBeTruthy();
    expect(calls.filter((call) => call.method === 'PUT')).toEqual([]);
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Checked by/ }), ' R. Vogel ');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Note/ }), 'Fine.');
    const day = (within(dialog).getByLabelText(/^On/) as HTMLInputElement).value;
    await userEvent.click(within(dialog).getByTestId('point-mark-submit'));
    await waitFor(() => expect(screen.queryByTestId('point-mark-dialog')).toBeNull());
    const sent = calls.find((call) => call.method === 'PUT')!;
    expect(sent.url).toBe('/api/v1/points/installs/mf_1/early-start');
    expect(sent.body).toEqual({ rev: 2, checkedBy: 'R. Vogel', checkedOn: day, note: 'Fine.' });
    expect(day).toMatch(/^\d{4}-\d\d-\d\d$/);
    // The card moved to another group: the reader is back at the app's name.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Studio'));
  });

  it('says that an update changed the point, and reads the page again', async () => {
    putReply = { status: 409, body: { error: { code: 'POINT_CHANGED', message: 'changed' } } };
    await open();
    const one = await card('fee');
    await expand(one);
    await userEvent.click(within(one).getByTestId('point-mark'));
    const dialog = await screen.findByTestId('point-mark-dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Checked by/ }), 'R. Vogel');
    const reads = calls.filter((call) => call.url === '/api/v1/points').length;
    await userEvent.click(within(dialog).getByTestId('point-mark-submit'));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('An update changed this point while the page was open.');
    expect(calls.filter((call) => call.url === '/api/v1/points').length).toBe(reads + 1);
  });

  it('opens a checked point again, at its rev', async () => {
    await open();
    const one = await card('done');
    await expand(one);
    expect(one.textContent).toContain('By phone.');
    await userEvent.click(within(one).getByTestId('point-reopen'));
    await waitFor(() => expect(calls.some((call) => call.method === 'DELETE' && call.url === '/api/v1/points/installs/mf_1/done?rev=1')).toBe(true));
  });
});

describe('suggesting a wording', () => {
  it('is a link that holds five things, opened by the person’s own browser', async () => {
    await open();
    const one = await card('early-start');
    await expand(one);
    await userEvent.click(within(one).getByTestId('point-suggest'));
    const dialog = await screen.findByTestId('point-suggest-dialog');
    expect((within(dialog).getByTestId('point-suggest-open') as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.textContent).toContain('github.com/adminiumjs/studio');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Your wording' }), 'May we start & go?');
    const before = calls.length;
    const link = within(dialog).getByRole('link', { name: 'Open on GitHub' });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    const url = new URL(link.getAttribute('href')!);
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/adminiumjs/studio/issues/new');
    expect([...url.searchParams.keys()]).toEqual(['title', 'body']);
    expect(url.searchParams.get('title')).toBe('Point to check: early-start (en-US)');
    expect(url.searchParams.get('body')).toBe('App: studio\nVersion: 0.2.0\nPoint: early-start\nLanguage: en-US\n\nSuggested wording:\n\nMay we start & go?');
    expect(within(dialog).getByTestId('point-suggest-preview').textContent).toBe(url.searchParams.get('body'));
    expect(calls.length).toBe(before);
  });

  it('waits while the address would be too long, counted as it is sent', () => {
    const said = { app: 'studio', version: '1.0.0', point: 'fee', language: 'zh-CN', wording: '开'.repeat(900) };
    expect(suggestionUrl('https://github.com/adminiumjs/studio', said)!.length).toBeGreaterThan(SUGGESTION_URL_MAX);
    expect(suggestionUrl('https://github.com/adminiumjs/studio', { ...said, wording: 'a'.repeat(900) })!.length).toBeLessThan(SUGGESTION_URL_MAX);
    for (const other of ['https://github.com.evil.example/a/b', 'https://github.com/a/b/../../c', 'javascript:alert(1)', 'http://github.com/a/b']) expect(suggestionUrl(other, said), other).toBeNull();
  });

  it('is not offered by an app that names no repository', async () => {
    installs = [studio({ repository: null })];
    await open();
    await screen.findAllByTestId('point');
    expect(screen.queryAllByTestId('point-suggest')).toEqual([]);
  });
});

describe('the way there', () => {
  it('is a button on Legal texts once an app names points', async () => {
    await open('/studio/legal');
    expect((await screen.findByRole('link', { name: 'Points to check' })).getAttribute('href')).toBe('/studio/points');
  });
});
