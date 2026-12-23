// SPDX-License-Identifier: MIT
/** The status page against a pretend door: what it draws, in which language, and the one page of every link that opens nothing. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import { routeOf } from '../route.js';
import { initXWords } from '../words.js';
import { tokenOf } from './api.js';
import { addStatusWords, said, StatusApp } from './StatusApp.js';

const TOKEN = 'Ab_-'.repeat(8);
const words = { yes: 'Yes', no: 'No' };
const OPEN = {
  business: { name: 'Spoke & Wrench', legalName: null, email: 'hello@bikes.example', privacyNotice: null, hasLogo: false },
  accent: 'teal',
  language: 'en-US',
  languages: ['en-US', 'de-DE'],
  zone: 'Europe/Berlin',
  status: {
    title: 'Your repair',
    steps: [
      { label: 'Booked in', state: 'done', at: null },
      { label: 'Ready to collect', state: 'now', at: { kind: 'moment', value: '2026-11-04T15:30:00.000Z' } },
      { label: 'Collected', state: 'next', at: null },
    ],
    show: [{ label: 'Price', value: { kind: 'money', value: '89.50', currency: 'EUR' } }],
    lines: { labels: ['Part', 'Quantity', 'Price'], rows: [[{ kind: 'text', value: '<b>Chain</b>' }, { kind: 'number', value: '1' }, { kind: 'money', value: '42', currency: 'EUR' }], [{ kind: 'text', value: 'Pads' }, null, null]], more: true },
  },
};

let replies: { status: number; body?: unknown }[];
let asked: { url: string; init: RequestInit }[];

async function draw(address: string): Promise<void> {
  window.history.replaceState(null, '', address);
  const i18n = await initXWords('en_US');
  await addStatusWords(i18n, 'en-US');
  render(
    <StrictMode>
      <I18nProvider i18n={i18n}>
        <StatusApp lang={null} />
      </I18nProvider>
    </StrictMode>,
  );
}

beforeEach(() => {
  replies = [];
  asked = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      asked.push({ url, init });
      const reply = replies.length > 1 ? replies.shift()! : replies[0]!;
      return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status, headers: { 'content-type': 'application/json' } });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the address', () => {
  it('is the status page at one path only, and the token is read from behind the #', () => {
    expect(routeOf('/x/status', '').kind).toBe('status');
    expect(routeOf('/x/status/other', '').kind).toBe('none');
    expect(tokenOf(`#${TOKEN}`)).toBe(TOKEN);
    for (const wrong of ['', '#', `#${TOKEN}x`, `#t=${TOKEN}`]) expect(tokenOf(wrong)).toBeNull();
  });
});

describe('the page', () => {
  it('shows the steps, the values and the lines, as text, and sends the token in the body alone', async () => {
    replies = [{ status: 200, body: OPEN }];
    await draw(`/x/status#${TOKEN}`);
    await screen.findByRole('heading', { level: 1, name: 'Your repair' });
    const [progress, parts] = screen.getAllByRole('list');
    const steps = within(progress!).getAllByRole('listitem');
    expect(steps.map((step) => step.getAttribute('data-state'))).toEqual(['done', 'now', 'next']);
    expect(steps[1]!.getAttribute('aria-current')).toBe('step');
    expect(steps[1]!.textContent).toContain('Nov 4, 2026');
    expect(steps[1]!.textContent).toContain('Now');
    screen.getByText('€89.50');
    screen.getByText('<b>Chain</b>');
    // A line's first value names it, its price says so to a screen reader, and what is not known is left out.
    expect(within(screen.getByRole('list', { name: 'Part' })).getAllByRole('listitem').map((line) => line.textContent)).toEqual(['<b>Chain</b>Price €42.00Quantity1', 'Pads']);
    expect(parts).toBe(screen.getByRole('list', { name: 'Part' }));
    screen.getByText('There are more than are shown here.');
    expect(document.title).toBe('Your repair · Spoke & Wrench');
    for (const call of asked) {
      expect(call.url).toBe('/x/status/api/open');
      expect(call.init.credentials).toBe('omit');
      expect(JSON.parse(String(call.init.body))).toEqual({ token: TOKEN });
    }
    // Kept in the address: the reader reloads and comes back.
    expect(window.location.hash).toBe(`#${TOKEN}`);
  });

  it('draws each line\'s own steps: the one it is at, every one when opened, and a single line\'s in full', async () => {
    const own = (label: string) => [{ label: 'Received', state: 'done', at: null }, { label, state: 'now', at: { kind: 'moment', value: '2026-11-04T15:30:00.000Z' } }, { label: 'Collected', state: 'next', at: null }];
    const visit = { labels: ['Bike', 'Price'], rows: [[{ kind: 'text', value: 'Red one' }, { kind: 'money', value: '80.5', currency: 'EUR' }], [{ kind: 'text', value: 'Blue one' }, null]], steps: [own('Ready'), own('On the stand')], more: false };
    replies = [{ status: 200, body: { ...OPEN, status: { ...OPEN.status, steps: [], lines: visit } } }];
    await draw(`/x/status#${TOKEN}`);
    const bikes = await screen.findByRole('list', { name: 'Bike' });
    const [red, blue] = [...bikes.children] as HTMLElement[];
    expect(red!.querySelector('summary')!.textContent).toMatch(/^ReadyNov 4, 2026.*All steps/);
    expect(blue!.querySelector('summary')!.textContent).toContain('On the stand');
    expect(screen.queryByRole('region', { name: 'Progress' })).toBeNull();
    expect([...red!.querySelectorAll('details .x-status-label')].map((one) => one.textContent)).toEqual(['Ready', 'Received', 'Ready', 'Collected']);
    cleanup();
    replies = [{ status: 200, body: { ...OPEN, status: { ...OPEN.status, steps: [], lines: { ...visit, rows: visit.rows.slice(0, 1), steps: visit.steps.slice(0, 1) } } } }];
    await draw(`/x/status#${TOKEN}`);
    const progress = await screen.findByRole('region', { name: 'Progress' });
    expect(within(progress).getAllByRole('listitem').map((step) => step.getAttribute('data-state'))).toEqual(['done', 'now', 'next']);
    expect(document.querySelector('details')).toBeNull();
  });

  it('is redrawn in the language the reader picks', async () => {
    replies = [{ status: 200, body: OPEN }];
    await draw(`/x/status#${TOKEN}`);
    const menu = await screen.findByRole('combobox', { name: 'Language' });
    replies = [{ status: 200, body: { ...OPEN, language: 'de-DE', status: { ...OPEN.status, title: 'Ihre Reparatur' } } }];
    await userEvent.setup().selectOptions(menu, 'de-DE');
    await screen.findByRole('heading', { level: 1, name: 'Ihre Reparatur' });
    expect(JSON.parse(String(asked.at(-1)!.init.body))).toEqual({ token: TOKEN, language: 'de-DE' });
    screen.getByText(/Wer diesen Link hat/);
    screen.getByText('89,50 €');
  });

  it('says one thing of every link that opens nothing, and asks the server of none that is no link', async () => {
    replies = [{ status: 404, body: { error: 'unavailable' } }];
    await draw(`/x/status#${TOKEN}`);
    await screen.findByRole('heading', { name: 'This link doesn’t work any more' });
    cleanup();
    asked = [];
    await draw('/x/status');
    await screen.findByRole('heading', { name: 'This link doesn’t work any more' });
    expect(asked).toEqual([]);
  });

  it('says that the link still works when there were too many tries or the server is at fault, not that there is no connection', async () => {
    for (const status of [429, 503]) {
      replies = [{ status }];
      await draw(`/x/status#${TOKEN}`);
      await screen.findByRole('heading', { name: 'This page can’t be shown right now' });
      expect(screen.getByText('Your link still works. Wait a minute, then try again.')).toBeTruthy();
      expect(screen.queryByText(/Check your connection/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      cleanup();
    }
  });

  it('can be tried again when the server is not reached, and keeps what it shows when a later read fails', async () => {
    replies = [{ status: 500 }];
    await draw(`/x/status#${TOKEN}`);
    const again = await screen.findByRole('button', { name: 'Try again' });
    replies = [{ status: 200, body: OPEN }];
    await userEvent.setup().click(again);
    await screen.findByRole('heading', { name: 'Your repair' });
    replies = [{ status: 500 }];
    const before = asked.length;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 120_000);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(asked.length).toBeGreaterThan(before));
    screen.getByRole('heading', { name: 'Your repair' });
    vi.restoreAllMocks();
  });
});

describe('a value', () => {
  it('is written in the reader\'s language, and a time on the business\'s clock', () => {
    expect(said({ kind: 'moment', value: '2026-11-04T15:30:00.000Z' }, 'en-GB', 'Europe/Berlin', words)).toContain('16:30');
    expect(said({ kind: 'day', value: '2026-11-04' }, 'en-US', 'Pacific/Auckland', words)).toBe('Wednesday, November 4, 2026');
    expect(said({ kind: 'time', value: '09:15:00' }, 'en-GB', 'Asia/Tokyo', words)).toBe('09:15');
    expect(said({ kind: 'time', value: '09:00', to: '17:00' }, 'en-GB', 'UTC', words)).toMatch(/09:00.17:00|09:00 . 17:00/u);
    // A window the wrong way round is its start.
    expect(said({ kind: 'time', value: '17:00', to: '09:00' }, 'en-GB', 'UTC', words)).toBe('17:00');
    expect(said({ kind: 'yesNo', value: false }, 'en-US', 'UTC', words)).toBe('No');
    expect(said({ kind: 'number', value: '1234.5' }, 'de-DE', 'UTC', words)).toBe('1.234,5');
    // The digits of the page's own sentences, in Arabic too.
    for (const value of [{ kind: 'money', value: '89.20', currency: 'EUR' }, { kind: 'moment', value: '2026-11-04T15:30:00.000Z' }] as const) expect(said(value, 'ar-EG', 'UTC', words)).not.toMatch(/[\u0660-\u0669]/u);
  });
});
