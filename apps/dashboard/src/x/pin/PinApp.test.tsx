// SPDX-License-Identifier: MIT
/** The tablet at the door against a pretend server: what it keeps, in which order it sends, and what it never says. */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import { routeOf } from '../route.js';
import { initXWords } from '../words.js';
import type { KeptPress, PinNames } from './api.js';
import { letterSteps } from './Names.js';
import { addPinWords, PinApp } from './PinApp.js';
import { clock, dayWord, moment, span, valueText, type Say } from './say.js';
import { dropPresses, keepPress, pressesKept, pressKey } from './store.js';

const ACTS = ['In', 'Break', 'Back', 'Out'].map((label) => ({ id: label.toLowerCase(), label, hint: null, icon: null, done: `${label} at {time}.`, first: true, extra: false }));
const NAMES = (): PinNames => ({
  business: { name: 'Ostwind Bakery', legalName: null, email: null, privacyNotice: null, hasLogo: false },
  accent: 'orange',
  language: 'en-US',
  title: 'Clock in and out',
  place: 'Markt',
  zone: 'Europe/Berlin',
  now: new Date().toISOString(),
  digits: 4,
  alike: false,
  lock: 'BA',
  people: [
    { key: '1', name: 'Ali D.', here: false, near: null },
    { key: '2', name: 'Olga P.', here: true, near: { at: '2027-06-09T07:30:00.000Z', ends: false } },
  ],
  acts: ACTS,
});

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- what the page sent, read freely
let asked: { path: string; body: Body; init: RequestInit }[];
let answer: (path: string, body: Body) => { status: number; body: unknown } | null;

async function draw(): Promise<void> {
  const i18n = await initXWords('en_US');
  await addPinWords(i18n, 'en-US');
  render(
    <StrictMode>
      <I18nProvider i18n={i18n}>
        <PinApp lang={null} />
      </I18nProvider>
    </StrictMode>,
  );
}
const user = userEvent.setup();
const type = async (digits: string): Promise<void> => {
  for (const digit of digits) await user.click(screen.getByRole('button', { name: digit }));
};
const touch = (name: string | RegExp) => user.click(screen.getByRole('button', { name }));
const of = (path: string) => asked.filter((one) => one.path === path);
const press = (key: string, saidAt: string): KeptPress => ({ person: '1', by: 'row', act: 'in', key, saidAt, sealed: null });

beforeEach(() => {
  window.localStorage.clear();
  dropPresses(pressesKept().map((one) => one.key));
  window.localStorage.setItem('adminium-pin-tablet', 'a-token');
  asked = [];
  answer = () => null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('/x/pin/api/', '');
      const body = JSON.parse(String(init.body)) as Body;
      asked.push({ path, body, init });
      const given = answer(path, body) ?? (path === 'names' ? { status: 200, body: NAMES() } : path === 'queue' ? { status: 200, body: { taken: (body['items'] as KeptPress[]).map((one) => one.key) } } : null);
      if (given === null) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(given.body), { status: given.status });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the tablet at the door', () => {
  it('is a page of its own, never in a frame', () => {
    expect(routeOf('/x/pin', '?frame=1&lang=de-DE')).toEqual({ kind: 'pin', frame: false, lang: 'de-DE' });
    expect(routeOf('/x/pin/api', '').kind).toBe('none');
  });

  it('sends its token in the body and never a cookie', async () => {
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    for (const one of asked) {
      expect(one.init.credentials).toBe('omit');
      expect(one.body['device']).toBe('a-token');
    }
  });

  it('sends what it kept first, the oldest first and in parts, and only then says it was heard', async () => {
    const at = (minute: number) => new Date(Date.UTC(2027, 5, 9, 6, minute)).toISOString();
    for (let i = 29; i >= 0; i -= 1) keepPress(press(`key-${String(i).padStart(12, '0')}`, at(i)));
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    const order = asked.map((one) => (one.path === 'names' ? `names ${String(one.body['kept'])}` : `${one.path} ${String((one.body['items'] as KeptPress[]).length)} ${String(one.body['more'])}`));
    expect(order.slice(0, 4)).toEqual(['names 30', 'queue 25 true', 'queue 5 false', 'names 0']);
    const sent = of('queue').flatMap((one) => (one.body['items'] as KeptPress[]).map((item) => item.saidAt));
    expect(sent).toEqual([...sent].sort());
    expect(pressesKept()).toEqual([]);
  });

  it('is not held up by an entry that is none', async () => {
    window.localStorage.setItem('adminium-pin-kept', JSON.stringify([null, 'x', { key: 'key-000000000009' }, press('key-000000000001', '2027-06-09T06:00:00.000Z')]));
    await draw();
    await waitFor(() => expect(of('queue')[0]?.body['items']).toEqual([press('key-000000000001', '2027-06-09T06:00:00.000Z')]));
  });

  it('keeps what the server did not take', async () => {
    keepPress(press('key-000000000001', '2027-06-09T06:00:00.000Z'));
    answer = (path) => (path === 'queue' ? { status: 503, body: { error: 'busy' } } : null);
    await draw();
    await waitFor(() => expect(of('queue')).not.toHaveLength(0));
    expect(await screen.findByText('This page could not be reached.')).toBeTruthy();
    expect(pressesKept()).toHaveLength(1);
  });

  it('keeps a press the server did not answer, with the same key, and no PIN in it', async () => {
    let gone = false;
    answer = (path) => {
      if (gone && path === 'names') return { status: 502, body: {} };
      if (path === 'open') return { status: 200, body: { state: 'open', ticket: 't', name: 'Olga P.', acts: ACTS, shows: [], next: null, newCode: null } };
      if (path === 'act') gone = true;
      return null;
    };
    await draw();
    await user.click((await screen.findAllByRole('button', { name: /Olga/ }))[1]!);
    await type('2580');
    await screen.findByRole('heading', { name: /Olga\.$/ });
    await touch('In');
    expect(await screen.findByText('It is checked when the line is back.')).toBeTruthy();
    expect(pressesKept().map((one) => [one.key, one.saidAt, one.act])).toEqual([[of('act')[0]!.body['key'], of('act')[0]!.body['saidAt'], 'in']]);
    expect(JSON.stringify(window.localStorage)).not.toMatch(/(?<![\w-])2580(?![\w-])/);
  });

  it('presses once more with a new ticket when the first ran out, as the same press', async () => {
    let tickets = 0;
    answer = (path, body) => {
      if (path === 'open') return { status: 200, body: { state: 'open', ticket: `t${String((tickets += 1))}`, name: 'Olga P.', acts: ACTS, shows: [], next: null, newCode: null } };
      if (path === 'act') return { status: 200, body: body['ticket'] === 't1' ? { state: 'over' } : { state: 'done', act: 'in', at: '2027-06-09T07:21:00.000Z' } };
      return null;
    };
    await draw();
    await user.click((await screen.findAllByRole('button', { name: /Olga/ }))[1]!);
    await type('2580');
    await touch('In');
    expect(await screen.findByRole('heading', { name: 'In at 09:21.' })).toBeTruthy();
    expect(new Set(of('act').map((one) => one.body['key'])).size).toBe(1);
    // The door refuses a word it does not know.
    for (const one of of('act')) expect(Object.keys(one.body).sort()).toEqual(['act', 'device', 'key', 'saidAt', 'ticket']);
  });

  it('says a tablet is not connected, forgets nothing it kept, and lets it be connected again', async () => {
    keepPress(press('key-000000000001', '2027-06-09T06:00:00.000Z'));
    answer = () => ({ status: 404, body: { error: 'unconnected' } });
    await draw();
    expect(await screen.findByRole('heading', { name: 'This tablet is not connected.' })).toBeTruthy();
    expect(pressesKept()).toHaveLength(1);
    answer = (path) => (path === 'pair' ? { status: 200, body: { token: 'another' } } : null);
    await touch('Connect this tablet');
    await type('472905');
    expect(await screen.findByRole('heading', { name: 'Connected: Markt' })).toBeTruthy();
    expect(of('queue').at(-1)!.body).toMatchObject({ device: 'another', items: [{ key: 'key-000000000001' }] });
  });

  it('takes an answer that is not the door’s for no answer: a proxy’s page ends no tablet', async () => {
    answer = () => ({ status: 404, body: { message: 'no route' } });
    await draw();
    expect(await screen.findByText('This page could not be reached.')).toBeTruthy();
  });

  const OPEN = { state: 'open', ticket: 't', name: 'Olga P.', acts: ACTS, shows: [], next: null, newCode: null };
  const olga = async (): Promise<void> => user.click((await screen.findAllByRole('button', { name: /Olga/ }))[1]!);

  it.each([
    ['is ended', 404, 'unconnected', 'This tablet is not connected.'],
    ['is switched off', 503, 'off', 'This tablet is switched off just now.'],
  ])('keeps the press that was just made when the tablet %s, and says that it waits', async (_, status, error, title) => {
    let gone = false;
    answer = (path) => (gone ? { status, body: { error } } : path === 'open' ? { status: 200, body: OPEN } : null);
    await draw();
    await olga();
    await type('2580');
    await screen.findByRole('heading', { name: /Olga\.$/ });
    gone = true;
    await touch('Out');
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
    expect(pressesKept().map((one) => one.act)).toEqual(['out']);
    expect(screen.getByText('1 kept')).toBeTruthy();
  });

  it('says "one moment" while the server cannot go on, keeps every press, and sends them when it can', async () => {
    let updating = false;
    answer = (path) => (updating ? { status: 503, body: { error: 'wait' } } : path === 'open' ? { status: 200, body: OPEN } : null);
    await draw();
    await olga();
    await type('2580');
    await screen.findByRole('heading', { name: /Olga\.$/ });
    updating = true;
    await touch('Out');
    expect(await screen.findByText('It is checked in a moment.')).toBeTruthy();
    expect(screen.getByText('One moment.')).toBeTruthy();
    expect(screen.queryByText('No connection.')).toBeNull();
    updating = false;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(pressesKept()).toEqual([]));
    expect(of('queue').at(-1)!.body['items']).toMatchObject([{ act: 'out' }]);
  });

  it('sends a press again with its own key, before the next one, until a server that fails three times takes it', async () => {
    const bad: ({ status: number; body: unknown } | null)[] = [{ status: 503, body: { error: 'wait' } }, { status: 500, body: { error: { code: 'INTERNAL' } } }, null];
    answer = (path) => {
      if (path === 'open') return { status: 200, body: OPEN };
      if (path === 'act') return { status: 503, body: { error: 'wait' } };
      return path === 'queue' && bad.length > 0 ? bad.shift()! : null;
    };
    // The third time nothing answers at all.
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const last = url.endsWith('queue') && bad.length === 1;
      const given = await real(url, init);
      if (last) throw new DOMException('Aborted', 'AbortError');
      return given;
    }));
    await draw();
    await olga();
    await type('2580');
    await touch('In');
    expect(await screen.findByText('It is checked in a moment.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /^Noted / })).toBeTruthy();
    // What is pressed next joins it.
    keepPress(press('key-000000000002', new Date(Date.now() + 60_000).toISOString()));
    const keys = pressesKept().map((one) => one.key);
    expect(keys[0]).toBe(of('act')[0]!.body['key']);
    expect(keys[1]).toBe('key-000000000002');
    await waitFor(async () => {
      await act(async () => void window.dispatchEvent(new Event('online')));
      expect(pressesKept()).toEqual([]);
    });
    const sent = of('queue').map((one) => (one.body['items'] as KeptPress[]).map((item) => item.key));
    expect(sent).toEqual([keys, keys, keys, keys]);
    expect(of('act')).toHaveLength(1);
  });

  it('opens, and asks the next person for their PIN, while it keeps a press the server does not take today', async () => {
    keepPress(press('key-000000000001', '2027-06-09T06:00:00.000Z'));
    keepPress(press('key-000000000002', '2027-06-09T06:01:00.000Z'));
    let room = false;
    answer = (path, body) =>
      path === 'open'
        ? { status: 200, body: OPEN }
        : path === 'act'
          ? { status: 200, body: { state: 'done', act: 'out', at: new Date().toISOString() } }
          : path === 'queue' && !room
            ? { status: 200, body: { taken: (body['items'] as KeptPress[]).map((one) => one.key).filter((key) => key !== 'key-000000000001') } }
            : null;
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    // The other one arrived; this one stays, and is said.
    expect(pressesKept().map((one) => one.key)).toEqual(['key-000000000001']);
    expect(await screen.findByText('Some taps could not be handed in yet. They go later by themselves.')).toBeTruthy();
    expect(screen.getByText('1 kept')).toBeTruthy();
    await olga();
    await type('2580');
    await screen.findByRole('heading', { name: /Olga\.$/ });
    expect(of('open')).toHaveLength(1);
    await touch('Out');
    expect(await screen.findByText(/^Out at /)).toBeTruthy();
    // It is sent again, and goes once there is room.
    room = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(pressesKept()).toEqual([]));
    await waitFor(() => expect(screen.queryByText(/could not be handed in yet/)).toBeNull());
  });

  it('keeps a press there is no room for, says so, and stays open for everybody else', async () => {
    answer = (path) => (path === 'open' ? { status: 200, body: OPEN } : path === 'act' ? { status: 503, body: { error: 'full' } } : path === 'queue' ? { status: 200, body: { taken: [] } } : null);
    await draw();
    await olga();
    await type('2580');
    await touch('Out');
    expect(await screen.findByText('It stays on this tablet and goes later by itself. Tell your lead.')).toBeTruthy();
    expect(pressesKept().map((one) => one.act)).toEqual(['out']);
    expect(screen.queryByText('No connection.')).toBeNull();
    cleanup();
    // The page is loaded anew, and Ali comes next.
    await draw();
    await olga();
    await type('2580');
    await screen.findByRole('heading', { name: /Olga\.$/ });
    expect(of('open')).toHaveLength(2);
  });

  it('says after ten minutes of "one moment" that it does not work and whom to tell, and goes on keeping presses', async () => {
    let updating = false;
    answer = (path) => (updating ? { status: 503, body: { error: 'wait' } } : path === 'open' ? { status: 200, body: OPEN } : null);
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    updating = true;
    const again = async () => act(async () => void window.dispatchEvent(new Event('online')));
    const from = Date.now();
    const time = vi.spyOn(Date, 'now');
    try {
      await again();
      expect(await screen.findByText('One moment.')).toBeTruthy();
      time.mockReturnValue(from + 9 * 60_000);
      await again();
      expect(screen.getByText('One moment.')).toBeTruthy();
      time.mockReturnValue(from + 11 * 60_000);
      await again();
      expect(await screen.findByText('This tablet is not working just now. Tell your lead.')).toBeTruthy();
      expect(screen.queryByText('One moment.')).toBeNull();
      await olga();
      await type('2580');
      await touch('Out');
      expect(await screen.findByText('It stays on this tablet until it works again. Tell your lead.')).toBeTruthy();
      expect(pressesKept().map((one) => one.act)).toEqual(['out']);
      updating = false;
      await again();
      await waitFor(() => expect(pressesKept()).toEqual([]));
      expect(screen.queryByText('This tablet is not working just now. Tell your lead.')).toBeNull();
    } finally {
      time.mockRestore();
    }
  });

  it('goes on by itself where somebody touched "Connect" on a tablet that is connected', async () => {
    let gone = true;
    answer = () => (gone ? { status: 404, body: { error: 'unconnected' } } : null);
    await draw();
    await user.click(await screen.findByRole('button', { name: 'Connect this tablet' }));
    gone = false;
    await act(async () => void window.dispatchEvent(new Event('online')));
    expect(await screen.findByRole('heading', { name: 'Everybody' })).toBeTruthy();
  });

  it('keeps a press no ticket could be had for, and says that it is noted', async () => {
    let opened = 0;
    answer = (path) => {
      // The ticket ran out, and meanwhile somebody typed wrong PINs for her at another tablet.
      if (path === 'open') return { status: 200, body: (opened += 1) === 1 ? OPEN : { state: 'noted', at: '2027-06-09T07:21:00.000Z' } };
      if (path === 'act') return { status: 200, body: { state: 'over' } };
      return null;
    };
    await draw();
    await olga();
    await type('2580');
    await touch('In');
    expect(await screen.findByRole('heading', { name: /^Noted / })).toBeTruthy();
    expect(screen.getByText('Your lead will check it.')).toBeTruthy();
    await waitFor(() => expect(of('queue').flatMap((one) => one.body['items'] as KeptPress[]).map((one) => [one.key, one.act])).toEqual([[of('act')[0]!.body['key'], 'in']]));
  });

  it('opens again without a signal with the names it had, and keeps what is pressed', async () => {
    let line = true;
    answer = (path) => (!line ? { status: 502, body: {} } : path === 'names' ? { status: 200, body: { ...NAMES(), keeps: true } } : null);
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    cleanup();
    line = false;
    await draw();
    await olga();
    expect(screen.getByText('No connection.')).toBeTruthy();
    await type('2580');
    await touch('In');
    expect(await screen.findByText('It is checked when the line is back.')).toBeTruthy();
    expect(pressesKept().map((one) => [one.person, one.act])).toEqual([['2', 'in']]);
    // Standing by itself: a moment written in milliseconds may hold the same four digits.
    expect(JSON.stringify(window.localStorage)).not.toMatch(/(?<![\w-])2580(?![\w-])/);
    // Older than a day and a half: nobody is sure of these names any more.
    cleanup();
    const old = JSON.parse(window.localStorage.getItem('adminium-pin-read')!) as { at: number };
    window.localStorage.setItem('adminium-pin-read', JSON.stringify({ ...old, at: old.at - 37 * 3_600_000 }));
    await draw();
    expect(await screen.findByText('This page could not be reached.')).toBeTruthy();
  });

  it.each([
    ['ended', { status: 404, body: { error: 'unconnected' } }],
    ['switched off', { status: 503, body: { error: 'off' } }],
    ['told that no page is kept', { status: 200, body: { ...NAMES(), keeps: false } }],
  ])('keeps no names once it is %s', async (_why, said) => {
    let first = true;
    answer = (path) => (path !== 'names' ? null : first ? { status: 200, body: { ...NAMES(), keeps: true } } : said);
    await draw();
    await waitFor(() => expect(window.localStorage.getItem('adminium-pin-read')).toContain('Olga P.'));
    first = false;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(window.localStorage.getItem('adminium-pin-read')).toBeNull());
  });

  it('offers a start code to everybody beside the digits', async () => {
    let numbers = false;
    answer = (path) => (path === 'names' ? { status: 200, body: { ...NAMES(), ...(numbers ? { people: null } : {}) } } : path === 'setup' ? { status: 200, body: { state: 'choose' } } : null);
    await draw();
    await olga();
    expect(screen.getByRole('button', { name: 'I have a start code' })).toBeTruthy();
    cleanup();
    numbers = true;
    await draw();
    await screen.findByRole('heading', { name: 'Type your staff number' });
    await type('104');
    await touch(/Next/);
    await touch('I have a start code');
    await screen.findByRole('heading', { name: 'Type your start code' });
    await type('472905');
    expect(await screen.findByRole('heading', { name: 'Choose four digits' })).toBeTruthy();
    expect(of('setup')[0]!.body).toMatchObject({ person: '104', code: '472905' });
  });

  it('goes on to the buttons once a PIN is chosen, and presses with the ticket that came with it', async () => {
    answer = (path, body) =>
      path === 'open'
        ? { status: 200, body: { state: 'none' } }
        : path === 'setup'
          ? { status: 200, body: body['pin'] === undefined ? { state: 'choose' } : { state: 'set', ticket: 'fresh', name: 'Olga P.', acts: ACTS, shows: [], next: null } }
          : path === 'act'
            ? { status: 200, body: { state: 'done', act: 'in', at: '2027-06-09T07:21:00.000Z' } }
            : null;
    await draw();
    await olga();
    await type('2580');
    await touch('I have a code');
    await type('472905');
    await screen.findByRole('heading', { name: 'Choose four digits' });
    await type('2580');
    await screen.findByRole('heading', { name: 'Once more, the same' });
    await type('2580');
    expect(await screen.findByRole('heading', { name: /Olga\.$/ })).toBeTruthy();
    expect(screen.getByText('Your PIN is set.')).toBeTruthy();
    expect(screen.getByText(/Next time: your name, then these digits\./)).toBeTruthy();
    await touch('In');
    expect(await screen.findByRole('heading', { name: 'In at 09:21.' })).toBeTruthy();
    expect(of('act').map((one) => one.body['ticket'])).toEqual(['fresh']);
    // The PIN was typed at the start only.
    expect(of('open')).toHaveLength(1);
  });

  it('draws nothing of a visit that is over', async () => {
    let late: ((value: { status: number; body: unknown }) => void) | null = null;
    await draw();
    await screen.findByRole('heading', { name: 'Everybody' });
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => (late = (value) => done(new Response(JSON.stringify(value.body), { status: value.status }))))));
    await user.click(screen.getAllByRole('button', { name: /Olga/ })[1]!);
    await type('2580');
    await touch('Not you?');
    await act(async () => late!({ status: 200, body: { state: 'open', ticket: 't', name: 'Olga P.', acts: ACTS, shows: [], next: null, newCode: null } }));
    expect(screen.queryByRole('heading', { name: /Olga\.$/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Everybody' })).toBeTruthy();
  });
});

describe('what it says', () => {
  const say: Say = { language: 'en-GB', zone: 'Europe/Berlin', now: Date.parse('2027-06-09T07:21:00Z') };
  const words = { yes: 'yes', no: 'no' };
  it('says times on the clock of the place', () => {
    expect(clock(say, say.now)).toBe('09:21');
    expect(clock({ ...say, language: 'ar-EG' }, Date.parse('2027-06-09T22:05:00Z'))).toBe('00:05');
    expect(moment(say, Date.parse('2027-06-08T22:30:00Z'))).toBe('00:30');
    expect(moment(say, Date.parse('2027-06-08T21:30:00Z'))).toBe('Tuesday 23:30');
    expect(dayWord(say, Date.parse('2027-05-20T10:00:00Z'))).toBe('20 May');
    expect(span(say, Date.parse('2027-06-09T07:30:00Z'), Date.parse('2027-06-09T13:30:00Z'))).toBe('09:30–15:30');
    expect(span(say, Date.parse('2027-06-10T07:30:00Z'), Date.parse('2027-06-10T13:30:00Z'))).toBe('Thursday 09:30–15:30');
    // Begun yesterday evening and still on: no day before it.
    expect(span(say, Date.parse('2027-06-08T20:00:00Z'), Date.parse('2027-06-09T08:00:00Z'))).toBe('22:00–10:00');
  });
  it('says every kind of value', () => {
    expect(valueText(say, { kind: 'minutes', value: 725 }, words)).toBe('12:05');
    expect(valueText(say, { kind: 'day', value: '2027-06-07' }, words)).toBe('Monday');
    expect(valueText(say, { kind: 'number', value: '1234.5' }, words)).toBe('1,234.5');
    expect(valueText(say, { kind: 'money', value: '12', currency: 'EUR' }, words)).toBe('€12.00');
    expect(valueText(say, { kind: 'yesNo', value: false }, words)).toBe('no');
    expect(valueText(say, { kind: 'time', value: '08:15:00' }, words)).toBe('08:15');
    expect(valueText(say, { kind: 'text', value: '<b>x</b>' }, words)).toBe('<b>x</b>');
    expect(valueText(say, { kind: 'moment', value: '2027-06-09T05:00:00Z' }, words)).toBe('07:00');
  });
  it('leads down a long list in at most seven steps', () => {
    const people = [...'AABCDEFGHIJKLMNOPQRSTUVWZ'].map((letter, i) => ({ key: String(i), name: `${letter}na`, here: false, near: null }));
    const steps = letterSteps(people, 'en-US');
    expect(steps.length).toBeLessThanOrEqual(7);
    expect(steps[0]).toEqual({ label: 'A–D', key: '0' });
    expect(letterSteps([], 'en-US')).toEqual([]);
  });
  it('makes keys the door takes', () => {
    expect(pressKey()).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(pressKey()).not.toBe(pressKey());
  });
});
