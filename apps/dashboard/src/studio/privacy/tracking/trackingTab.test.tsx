// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Privacy › Tracking, router-mounted, and What is counted read-only:
 *
 *  - the parts, each its own address, and the summary strip, which says what is saved;
 *  - Presets: an updated server's card (put away for good), Per visitor kept, a preset changes nothing until Save;
 *    the Custom card names what differs and goes back;
 *  - What is counted: the groups, "Lowered by", the country table, the locked customer row, a switch sent on Save;
 *  - the typed sentence: the server's sentence, Confirm off until it matches, the sentences sent by key, the EU line;
 *  - Keeping: the measures that are on, the two fixed lines, the rest behind "Show them";
 *  - Places: the server's values greyed "from the server", a place's own values, back to the server;
 *  - Asking and regions: the rules in order, Everyone else, the unknown country, the EU line, a rule edited and moved,
 *    and the server's answer for a visitor from one country;
 *  - Leave out: a range checked as typed, the reader's own address, staff, places, query parameters, the GPC switch;
 *  - the notice paragraph: held while its words wait for a legal read; out of date, copied and marked;
 *  - read-only: no controls, the line to ask.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../../app/query.js';
import { createAppRouter } from '../../../app/router.js';
import { installTestI18n } from '../../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../../test/fixtures.js';
import type { AnalyticsTracking, TrackingState } from '../../../tracking/trackingApi.js';
import { sampleCustom, sampleUpdated, stateOf } from '../../../tracking/trackingSamples.js';
import { WhatIsCountedReadOnly } from '../../../tracking/WhatIsCounted.js';
import { NEW_MEASURES_KEY } from './PresetsPart.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let state: TrackingState;
/** What the next PUT answers instead of saving. */
let refusal: { status: number; body: unknown } | null = null;
/** Whether the paragraph's words still wait for a legal read. */
let held = false;

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null;
      calls.push({ method, url, body });
      const ok = (data: unknown, status = 200) => Promise.resolve(jsonResponse(status, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['super-admin'], nav: { groups: [] }, systemActions: ['settings.manage', 'audit.read', 'privacy.manage'] }) });
      if (url === '/api/v1/privacy/notice') return ok({ data: { businessName: 'Marrow Lane', noticeUrl: 'https://marrowlane.example/privacy', ready: true, shownName: 'Marrow Lane', dpoContact: null, peopleFound: [] } });
      if (url === '/api/v1/privacy/reach') return ok({ data: { state: 'reachable', origin: 'https://marrowlane.example', checkedAt: Date.now(), proxyUnchecked: false } });
      if (url === '/api/v1/analytics/tracking?locale=en-US' && method === 'GET') return ok({ data: state });
      if (url === '/api/v1/analytics/tracking' && method === 'PUT') {
        if (refusal !== null) {
          const answer = refusal;
          refusal = null;
          return ok(answer.body, answer.status);
        }
        state = { ...state, tracking: (body as { tracking: AnalyticsTracking }).tracking };
        return ok({ data: state });
      }
      if (url.startsWith('/api/v1/analytics/notice?')) return ok({ data: notice() });
      if (url === '/api/v1/analytics/notice/copied' && method === 'POST') return ok({ data: { ...notice(), copied: { version: 'v2', at: Date.now(), by: 'u1', byName: 'Sam Whitlow' }, outOfDate: false } });
      if (url === '/api/v1/analytics/tracking/you') return ok({ data: { address: '192.0.2.41/32', country: 'DE' } });
      if (url === '/api/v1/analytics/tracking/check' && method === 'POST') {
        const { country, doors } = body as { country: string | null; doors: string[] };
        const strict = country === null || country === 'DE';
        return ok({
          data: {
            country,
            places: doors.map((door) => ({
              door,
              leftOut: false,
              asked: strict ? ['measure', 'perVisitor'] : ['perVisitor'],
              told: strict ? [] : ['measure'],
              counted: ['views'],
              groups: strict ? ['measure', 'remember'] : ['remember'],
            })),
          },
        });
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${method} ${url}` } }));
    }),
  );
  return calls;
}

async function renderAt(path: string) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByTestId('tracking-tab');
  return { calls, router };
}

function notice() {
  return { awaitingLegalRead: held, locale: 'en-US', ready: true, paragraph: 'We count **visits**.\n\n- Page views', version: 'v2', copied: { version: 'v1', at: Date.now(), by: 'u1', byName: 'Sam Whitlow' }, outOfDate: true };
}

function puts(calls: Call[]): { tracking: AnalyticsTracking; sentences?: Record<string, string> }[] {
  return calls.filter((call) => call.method === 'PUT' && call.url === '/api/v1/analytics/tracking').map((call) => call.body as { tracking: AnalyticsTracking; sentences?: Record<string, string> });
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  refusal = null;
  held = false;
});

describe('the parts and the strip', () => {
  it('says what is saved, and each part has its own address', async () => {
    state = sampleCustom();
    const { router } = await renderAt('/studio/privacy?tab=tracking');
    const strip = screen.getByTestId('tracking-strip');
    expect(strip.textContent).toContain('Counting: Custom · 7 measures · asks first on 2 · kept up to 13 months');
    expect(strip.textContent).toContain('Region rules: 2 · Places with their own values: 1');
    expect(await within(strip).findByText('Notice paragraph out of date')).toBeDefined();
    const nav = screen.getByRole('navigation', { name: 'Tracking' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Presets', 'What is counted', 'Places', 'Asking and regions', 'Leave out', 'Keeping', 'Notice paragraph']);
    expect(within(nav).getByRole('link', { name: 'Presets' }).getAttribute('aria-current')).toBe('true');
    await userEvent.click(within(nav).getByRole('link', { name: 'What is counted' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'tracking', part: 'what' }));
    expect(await screen.findByTestId('what-is-counted')).toBeDefined();
  });
});

describe('presets', () => {
  it('an updated server keeps Per visitor and lists the six new measures, until the card is put away for good', async () => {
    state = sampleUpdated();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=presets');
    const card = screen.getByTestId('tracking-new-measures');
    expect(card.textContent).toContain('New measures are available — they stay off until you turn them on');
    expect(within(card).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Different visitors (about)', 'Source sites', 'Campaign tags', 'Country', 'Device, browser and system', 'Language']);
    const perVisitor = screen.getByTestId('preset-perVisitor');
    expect(perVisitor.getAttribute('aria-checked')).toBe('true');
    expect(perVisitor.textContent).toContain('Kept from before the update');
    expect(screen.getByTestId('tracking-strip').textContent).toContain('Counting: Per visitor · 2 measures · asks first on 1 · kept up to 13 months');
    await userEvent.click(within(card).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId('tracking-new-measures')).toBeNull();
    expect(window.localStorage.getItem(NEW_MEASURES_KEY)).toBe('away');
    expect(puts(calls)).toEqual([]);
  });

  it('a preset changes nothing until Save, then sends every switch', async () => {
    state = sampleUpdated();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=presets');
    await userEvent.click(screen.getByTestId('preset-counts'));
    expect(screen.getByTestId('preset-counts').getAttribute('aria-checked')).toBe('true');
    expect(puts(calls)).toEqual([]);
    await userEvent.click(screen.getByTestId('presets-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    const sent = puts(calls)[0]!.tracking;
    expect(sent.preset).toBe('counts');
    expect(Object.entries(sent.signals).filter(([, one]) => one.on).map(([id]) => id)).toEqual(['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language']);
    // Turned on now: since now. Kept on: since as before.
    expect(sent.signals.views.since).toBe(state.tracking.signals.views.since);
    expect(sent.signals.visitors.since).not.toBeNull();
  });

  it('moves between presets with the arrow keys, never onto Custom', async () => {
    state = sampleUpdated();
    await renderAt('/studio/privacy?tab=tracking&part=presets');
    const perVisitor = screen.getByTestId('preset-perVisitor');
    perVisitor.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByTestId('preset-everything').getAttribute('aria-checked')).toBe('true');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByTestId('preset-off').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(screen.getByTestId('preset-off'));
  });

  it('Custom names what differs from the preset it grew from, and goes back to it', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=presets');
    const custom = screen.getByTestId('preset-custom');
    expect(custom.getAttribute('aria-checked')).toBe('true');
    expect(custom.textContent).toContain('Per visitor, plus 5 more measures.');
    // What differs, and the way back, sit on the card beside the radio: a button may not be inside a radio.
    const card = screen.getByTestId('preset-card-custom');
    expect(card.textContent).toContain('Different visitors (about), Source sites, Campaign tags, Country, Screen, time and scroll (asks less outside the EU).');
    expect(within(custom).queryByRole('button')).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: 'Back to Per visitor' }));
    expect(screen.getByTestId('preset-perVisitor').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('presets-save')).toBeDefined();
  });
});

describe('what is counted', () => {
  it('groups the measures in plain words, says who lowered one, credits the country table, and locks the customer row', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=what');
    const list = screen.getByTestId('what-is-counted');
    expect(within(list).getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual([
      'Visits',
      'Where visitors come from',
      'Devices and languages',
      'Needs a small script',
      'Remembers a visitor',
      'Linked to a customer',
    ]);
    expect(within(within(list).getByRole('group', { name: 'Visits' })).getByText('2 of 2 on')).toBeDefined();
    const measure = screen.getByTestId('measure-measure');
    expect(within(measure).getByRole('button', { name: /^Lowered by Sam Whitlow on / })).toBeDefined();
    expect(measure.textContent).toContain('Visitors in the EU, EEA, UK and Switzerland are still asked first');
    expect(measure.textContent).toContain('Loads a small script (about 3 KB) for this');
    expect(screen.getByTestId('measure-country').textContent).toContain('Country table from Nov 2026');
    expect(screen.getByTestId('measure-clicks').textContent).toContain('On at 1 place');
    const customer = screen.getByTestId('measure-customer');
    expect(within(customer).getByText('Always asks first')).toBeDefined();
    expect(within(customer).queryByRole('combobox', { name: /^Asking for/ })).toBeNull();
    expect(customer.textContent).toContain('A known customer is always asked first, everywhere');
  });

  it('sends a switch only with Save, and Cancel puts it back', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=what');
    const save = screen.getByTestId('what-is-counted-save');
    expect(save.hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    expect(screen.getByTestId('tracking-strip').textContent).toContain('7 measures');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('measure-language-switch').getAttribute('aria-checked')).toBe('false');
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    await userEvent.selectOptions(screen.getByTestId('measure-language-asking'), 'notice');
    await userEvent.click(save);
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.tracking.signals.language).toMatchObject({ on: true, consent: 'notice' });
    expect(await screen.findByText('Saved')).toBeDefined();
    expect(screen.getByTestId('tracking-strip').textContent).toContain('8 measures');
  });
});

describe('the typed sentence', () => {
  const SENTENCE = 'Outside the EU, the EEA, the UK and Switzerland, count language on landing pages without asking first. I am the controller and this is my decision.';

  it('asks for the server’s sentence, keeps Confirm off until it matches, and sends it by key', async () => {
    state = { ...sampleCustom(), business: { country: 'DE', inStrictRegion: true, warning: 'Your business is in the EU: the GDPR applies to your visitors anywhere.' } };
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=what');
    refusal = {
      status: 422,
      body: { error: { code: 'TRACKING_SENTENCE_NEEDED', message: 'Type the sentence.', details: { needed: [{ key: 'language|door:pages|none', sentence: SENTENCE, signal: 'language', door: 'pages', region: null, to: 'none' }] } } },
    };
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    await userEvent.click(screen.getByTestId('what-is-counted-save'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Count Language without asking first?')).toBeDefined();
    expect(within(dialog).getByTestId('tracking-sentence-text').textContent).toBe(SENTENCE);
    expect(within(dialog).getByTestId('tracking-sentence-eu').textContent).toBe('Your business is in the EU: the GDPR applies to your visitors anywhere.');
    // Each save names the screen's language, so the server writes its warning in it.
    expect(puts(calls).map((one) => (one as { locale?: string }).locale)).toEqual(['en-US']);
    expect(dialog.textContent).toContain('Landing pages');
    const confirm = within(dialog).getByTestId('tracking-sentence-confirm');
    expect(confirm.hasAttribute('disabled')).toBe(true);
    const input = within(dialog).getByLabelText('Type this sentence to confirm');
    await userEvent.type(input, 'I agree');
    expect(confirm.hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('Not matching yet. Confirm stays off until it does.')).toBeDefined();
    await userEvent.clear(input);
    // Case, spaces and the last full stop aside.
    await userEvent.type(input, SENTENCE.toLowerCase().replace(/\.$/, '').replace(/ /g, '  '));
    expect(within(dialog).getByText('Matches. Confirm is on.')).toBeDefined();
    await userEvent.click(confirm);
    await waitFor(() => expect(puts(calls)).toHaveLength(2));
    expect(puts(calls)[1]!.sentences).toEqual({ 'language|door:pages|none': SENTENCE.toLowerCase().replace(/\.$/, '').replace(/ /g, '  ') });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the warning the refusal carries, as sent', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=what');
    refusal = {
      status: 422,
      body: { error: { code: 'TRACKING_SENTENCE_NEEDED', message: 'Type the sentence.', details: { needed: [{ key: 'language|door:pages|none', sentence: SENTENCE, signal: 'language', door: 'pages', region: null, to: 'none' }], warning: 'Ihr Unternehmen ist in der EU.' } } },
    };
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    await userEvent.click(screen.getByTestId('what-is-counted-save'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('tracking-sentence-eu').textContent).toBe('Ihr Unternehmen ist in der EU.');
  });

  it('shows no EU line for a server that does not say the business is in the EU', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=what');
    refusal = {
      status: 422,
      body: { error: { code: 'TRACKING_SENTENCE_NEEDED', message: 'Type the sentence.', details: { needed: [{ key: 'gpc', sentence: 'Stop it.', signal: null, door: null, region: null, to: null }] } } },
    };
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    await userEvent.click(screen.getByTestId('what-is-counted-save'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Stop reading Global Privacy Control and Do Not Track as a no?')).toBeDefined();
    expect(within(dialog).queryByTestId('tracking-sentence-eu')).toBeNull();
    // The footer's Cancel (the corner's cross has the same name).
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says to set the privacy notice first when the server needs it', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=what');
    refusal = { status: 409, body: { error: { code: 'TRACKING_NEEDS_NOTICE', message: 'Set the notice.' } } };
    await userEvent.click(screen.getByTestId('measure-language-switch'));
    await userEvent.click(screen.getByTestId('what-is-counted-save'));
    expect(await screen.findByText('Set your privacy notice first: visitors must be able to read what is counted.')).toBeDefined();
  });
});

describe('keeping', () => {
  it('lists the measures that are on and the two fixed lines, the rest behind "Show them", and saves months', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=keeping');
    const table = screen.getByTestId('tracking-keeping');
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'Page views',
      'Different visitors (about)',
      'Source sites',
      'Campaign tags',
      'Country',
      'Screen, time and scroll',
      'Per visitor, across visits',
      'Monthly totals',
      'Breakdown detail',
    ]);
    expect(screen.getByText(/^6 measures are off\. Their keeping applies when you turn them on\./)).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Show them' }));
    expect(within(table).getAllByRole('rowheader')).toHaveLength(15);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Keeping for Page views' }), '24');
    await userEvent.click(screen.getByTestId('tracking-keeping-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.tracking.signals.views.months).toBe(24);
  });

  it('offers a measure that knows a person at most 13 months, as the server keeps it', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=keeping');
    const options = (name: string) => within(screen.getByRole('combobox', { name })).getAllByRole('option').map((option) => (option as HTMLOptionElement).value);
    expect(options('Keeping for Per visitor, across visits')).toEqual(['3', '6', '12', '13']);
    expect(options('Keeping for Page views')).toEqual(['3', '6', '12', '13', '24', '36']);
  });
});

describe('places', () => {
  it('greys the server’s values, shows a place’s own, and sends them back to the server', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=places');
    const site = await screen.findByTestId('place-site:marrow-lane');
    expect(site.textContent).toContain('Your site Marrow Lane');
    expect(site.textContent).toContain('Its own values · 1 difference');
    expect(screen.getByTestId('place-pages').textContent).toContain('Same as the server');
    await userEvent.click(within(site).getByRole('button', { name: 'Open' }));
    const views = within(site).getByTestId('place-line-views');
    expect(views.textContent).toContain('from the server');
    expect(views.textContent).toContain('On · just counts');
    const clicks = within(site).getByTestId('place-line-clicks');
    expect(within(clicks).getByRole('switch', { name: 'Clicks and outside links at Your site Marrow Lane' }).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(within(clicks).getByRole('button', { name: 'Same as the server' }));
    expect(site.textContent).toContain('Same as the server');
    await userEvent.click(screen.getByTestId('tracking-places-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.tracking.doors).toEqual({});
  });

  it('gives a place its own value for one measure', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=places');
    const forms = await screen.findByTestId('place-forms');
    await userEvent.click(within(forms).getByRole('button', { name: 'Give it its own values' }));
    await userEvent.selectOptions(within(forms).getByRole('combobox', { name: 'Measure to give its own value' }), 'country');
    await userEvent.click(within(forms).getByRole('button', { name: 'Give a measure its own value' }));
    expect(forms.textContent).toContain('Its own values · 1 difference');
    await userEvent.click(screen.getByTestId('tracking-places-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.tracking.doors.forms).toEqual({ country: { on: false, consent: 'none' } });
  });
});

describe('asking and regions', () => {
  it('lists the rules in order, then Everyone else and the unknown country, with the EU line when the server sends it', async () => {
    state = { ...sampleCustom(), business: { country: 'DE', inStrictRegion: true, warning: 'Your business is in the EU: the GDPR applies to your visitors anywhere.' } };
    await renderAt('/studio/privacy?tab=tracking&part=asking');
    expect((await screen.findByTestId('tracking-asking-eu')).textContent).toBe('Your business is in the EU: the GDPR applies to your visitors anywhere.');
    const first = screen.getByTestId('tracking-rule-0');
    expect(first.textContent).toContain('EU and EEA');
    expect(first.textContent).toContain('30 countries');
    expect(first.textContent).toContain('and 22 more');
    expect(screen.getByTestId('tracking-rule-1').textContent).toContain('Asking, its own: Screen, time and scroll asks first.');
    const rest = screen.getByTestId('tracking-rule-else');
    expect(rest.textContent).toContain('Asking: as set in What is counted, so Screen, time and scroll tells them and lets them say no.');
    // The chip leaves the region out: the server's line above says where the business is.
    expect(rest.textContent).toContain('Asks less than the EU');
    expect(rest.textContent).not.toContain('your business is in');
    expect(rest.textContent).toMatch(/Lowered by Sam Whitlow on /);
    expect(screen.getByText(/^EU and EEA\. That covers private addresses/)).toBeDefined();
  });

  it('shows no EU line for a server that does not send one', async () => {
    state = sampleCustom();
    await renderAt('/studio/privacy?tab=tracking&part=asking');
    await screen.findByTestId('tracking-rule-else');
    expect(screen.queryByTestId('tracking-asking-eu')).toBeNull();
    expect(screen.getByTestId('tracking-rule-else').textContent).toContain('Asks less than the EU');
    expect(screen.getByTestId('tracking-rule-else').textContent).not.toContain('your business is in the EU');
  });

  it('edits a rule, adds a group of countries, moves it, and saves the order', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=asking');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit UK and Switzerland' }));
    const editor = screen.getByTestId('tracking-rule-editor');
    await userEvent.click(within(editor).getByRole('button', { name: 'US' }));
    expect(within(editor).getByRole('button', { name: 'Remove United States' })).toBeDefined();
    await userEvent.clear(within(editor).getByLabelText('Name'));
    await userEvent.type(within(editor).getByLabelText('Name'), 'EU and EEA');
    expect(within(editor).getByText('Another rule has this name.')).toBeDefined();
    expect(within(editor).getByTestId('tracking-rule-done').hasAttribute('disabled')).toBe(true);
    await userEvent.clear(within(editor).getByLabelText('Name'));
    await userEvent.type(within(editor).getByLabelText('Name'), 'UK, Switzerland and US');
    await userEvent.click(within(editor).getByTestId('tracking-rule-done'));
    await userEvent.click(screen.getByRole('button', { name: 'Move UK, Switzerland and US up' }));
    await userEvent.click(screen.getByTestId('tracking-asking-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    const sent = puts(calls)[0]!.tracking.regions;
    expect(sent.map((rule) => rule.name)).toEqual(['UK, Switzerland and US', 'EU and EEA']);
    expect(sent[0]).toEqual({ name: 'UK, Switzerland and US', countries: ['GB', 'CH', 'US'], consent: { measure: 'yes' } });
  });

  it('starts a server with no rules from the usual ones', async () => {
    const custom = sampleCustom();
    state = { ...custom, tracking: { ...custom.tracking, regions: [] } };
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=asking');
    await userEvent.click(await screen.findByTestId('tracking-rules-usual'));
    expect(screen.queryByTestId('tracking-rules-empty')).toBeNull();
    expect(screen.getByTestId('tracking-rule-0').textContent).toContain('The small script and remembering always ask first here.');
    await userEvent.click(screen.getByTestId('tracking-asking-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.tracking.regions.map((rule) => [rule.name, rule.countries.length])).toEqual([['EU and EEA', 30], ['UK', 1], ['Switzerland', 1]]);
  });

  it('asks the server what a visitor from one country would be asked, under the draft', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=asking');
    const line = await screen.findByTestId('tracking-check-line');
    await waitFor(() => expect(line.textContent).toContain('A visitor from Germany would be asked: Measure the site, Remember me between visits.'));
    expect(line.textContent).toContain('At Landing pages. Rule 1, EU and EEA.');
    expect((await screen.findByTestId('tracking-check-you')).textContent).toBe('Your own visit right now: Germany.');
    await userEvent.selectOptions(screen.getByTestId('tracking-check-country'), 'US');
    await waitFor(() => expect(line.textContent).toContain('A visitor from United States would be asked: Remember me between visits.'));
    expect(line.textContent).toContain('Everyone else.');
    const table = within(screen.getByTestId('tracking-check')).getByRole('table');
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Landing pages', 'Forms', 'Your site Marrow Lane', 'Shop: customer side']);
    expect(within(table).getAllByRole('row')[1]!.textContent).toContain('Page views; after telling them: Screen, time and scroll');
    const checks = calls.filter((call) => call.url === '/api/v1/analytics/tracking/check');
    expect(checks.at(-1)!.body).toMatchObject({ country: 'US', doors: ['pages', 'forms', 'site:marrow-lane', 'app:shop'] });
    expect(puts(calls)).toEqual([]);
  });
});

describe('leave out', () => {
  it('checks a range as typed, adds the reader’s own address, and saves every rule', async () => {
    state = sampleCustom();
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=leave');
    const ranges = await screen.findByTestId('tracking-leave-ranges');
    const input = within(ranges).getByLabelText('Add an address range');
    await userEvent.type(input, '198.51.100.0/33');
    expect(within(ranges).getByText('Not an address range. Write it like 198.51.100.0/24: an IPv4 range ends in /0 to /32.')).toBeDefined();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(within(ranges).getByRole('button', { name: 'Add' }).hasAttribute('disabled')).toBe(true);
    await userEvent.clear(input);
    await userEvent.type(input, '2001:db8::/32{Enter}');
    expect(within(ranges).getByRole('list', { name: 'Address ranges' }).textContent).toContain('2001:db8::/32');
    await userEvent.click(await within(ranges).findByRole('button', { name: /^Add my current address/ }));
    expect(within(ranges).getByText('2 of 50')).toBeDefined();
    await userEvent.click(screen.getByTestId('tracking-leave-staff'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Forms' }));
    const params = screen.getByTestId('tracking-leave-params');
    await userEvent.type(within(params).getByLabelText('Add a query parameter'), 'preview{Enter}');
    await userEvent.click(screen.getByTestId('tracking-leave-save'));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    // Staff was left out already: the switch lets them be counted.
    expect(puts(calls)[0]!.tracking.leaveOut).toEqual({ ranges: ['2001:db8::/32', '192.0.2.41/32'], staff: false, doors: ['forms'], queryParams: ['gclid', 'fbclid', 'msclkid', 'mc_eid', 'preview'], honourGpc: true });
  });
});

describe('the notice paragraph', () => {
  it('shows none of its words while they wait for a legal read', async () => {
    state = sampleCustom();
    held = true;
    await renderAt('/studio/privacy?tab=tracking&part=notice');
    expect(await screen.findByTestId('tracking-notice-held')).toBeDefined();
    expect(screen.queryByTestId('tracking-notice-paragraph')).toBeNull();
    expect(screen.queryByTestId('tracking-notice-stale')).toBeNull();
    expect(screen.queryByTestId('tracking-notice-copy')).toBeNull();
    expect(screen.getByTestId('tracking-strip').textContent).not.toContain('Notice paragraph out of date');
  });

  it('says it is out of date, and Copy puts it on the clipboard and marks it copied', async () => {
    state = sampleCustom();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { calls } = await renderAt('/studio/privacy?tab=tracking&part=notice');
    const stale = await screen.findByTestId('tracking-notice-stale');
    expect(stale.textContent).toContain('Your notice paragraph is out of date.');
    expect(within(stale).getByRole('link', { name: 'https://marrowlane.example/privacy' })).toBeDefined();
    const paragraph = screen.getByTestId('tracking-notice-paragraph');
    expect(within(paragraph).getByText('Page views')).toBeDefined();
    expect(screen.getByText(/Last copied .+ by Sam Whitlow\./)).toBeDefined();
    await userEvent.click(screen.getByTestId('tracking-notice-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('We count **visits**.\n\n- Page views'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/analytics/notice/copied')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/analytics/notice/copied')!.body).toEqual({ version: 'v2', locale: 'en-US' });
    expect(await screen.findByText('Copied. The paragraph is marked up to date.')).toBeDefined();
  });
});

describe('read-only', () => {
  it('shows what is counted with no controls, and the line to ask', async () => {
    state = stateOf(sampleCustom().tracking, { editable: false });
    stub();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <WhatIsCountedReadOnly />
      </QueryClientProvider>,
    );
    const list = await screen.findByTestId('what-is-counted');
    expect(list.textContent).toContain('You can see what is counted. Ask the people who look after privacy to change this.');
    expect(within(list).queryAllByRole('switch')).toHaveLength(0);
    expect(within(list).queryAllByRole('combobox')).toHaveLength(0);
    expect(within(list).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(screen.getByTestId('measure-views')).getByText('On')).toBeDefined();
    expect(within(screen.getByTestId('measure-language')).getAllByText('Off').length).toBeGreaterThan(0);
    expect(within(screen.getByTestId('measure-views')).getByText('Just counts')).toBeDefined();
  });
});
