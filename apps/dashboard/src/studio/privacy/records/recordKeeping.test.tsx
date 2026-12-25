// SPDX-License-Identifier: MIT
/**
 * Record keeping (`/studio/privacy/records`), router-mounted: who gets in, what
 * we keep with the sweep's states, and the change drawer.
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
import type { LeftFiles, RecordClasses, RecordClassRow, SweepReport } from './recordsApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const NEXT = new Date('2026-11-24T03:00:00').getTime();
const letters: RecordClassRow = {
  key: 'letters',
  label: { 'en-US': 'Confidential documents' },
  what: { 'en-US': 'Right-to-work checks and medical letters' },
  tables: ['letters'],
  then: 'delete',
  law: null,
  declared: { n: 6, unit: 'years' },
  keep: { n: 6, unit: 'years' },
  changed: null,
  counts: [{ ref: 'letters', label: 'Letters', rows: 4 }],
  firstDue: '2032-01-01',
  logged: true,
};
const base = (): RecordClasses => ({
  nextSweepAt: NEXT,
  server: [
    { key: 'read-log', days: 730, setting: 730, floorDays: 365, changeable: true },
    { key: 'sign-in-events', days: 30, setting: 30, floorDays: null, changeable: false },
    { key: 'activity-log', days: 365, setting: 365, floorDays: 365, changeable: true },
  ],
  apps: [{ app: 'people', name: 'People Ops', connectionId: 'conn_1', classes: [letters] }],
});

let classes = base();
let sweep: SweepReport = { state: 'ran', at: NEXT - 86_400_000, reason: null, classes: {} };
let actions: string[] = [];
let roles = ['record-keeper'];
const noneLeft: LeftFiles = { look: null, state: 'never', at: null, files: 0, bytes: 0, oldest: null, stopped: false, unread: [], gone: null, list: [], next: null };
let left: LeftFiles = noneLeft;
let holds: Record<string, unknown>[] = [];
let asked: Record<string, unknown>[] | undefined;
let log: { data: Record<string, unknown>[]; next: null; total: number; all: number; options: { who: { id: string; label: string }[]; whose: { key: string; label: string }[] } } = { data: [], next: null, total: 0, all: 0, options: { who: [], whose: [] } };
const holdRow = { id: 'hold_1', connectionId: 'conn_1', app: 'people', table: 'public.hr_employees', person: '7', userId: null, reason: 'Waiting for advice', placedBy: 'usr_1', placedAt: new Date('2026-11-17T10:00:00').getTime(), liftedBy: null, liftedAt: null, active: true, personName: 'Callum Priestley', placedByName: 'Priya Nair', appName: 'People Ops' };
const logRow = (over: Record<string, unknown> = {}) => ({ id: 'rlog_1', at: new Date('2026-11-16T14:05:00').getTime(), actorId: 'usr_1', actorLabel: 'Priya Nair', connectionId: 'conn_1', table: 'public.hr_documents', row: '59', subject: '12', door: 'record', title: 'Right-to-work check', whose: 'Hamid Sadeghi', app: 'People Ops', top: false, ...over });
interface Call {
  method: string;
  url: string;
  body: unknown;
}

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null });
      const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles, nav: { groups: [] }, systemActions: actions as never }) });
      if (url === '/api/v1/privacy/records/classes') return ok({ data: classes });
      if (url === '/api/v1/privacy/records/sweep') return ok({ data: sweep });
      if (url === '/api/v1/privacy/records/holds' && method === 'GET') return ok({ data: holds, asked });
      if (url === '/api/v1/privacy/records/holds' && method === 'POST') {
        holds = [{ ...holdRow, id: 'hold_2', personName: 'Noa Lindqvist', person: '9', reason: 'A claim' }];
        return ok({ data: holds[0] });
      }
      if (url.endsWith('/lift')) {
        holds = [];
        return ok({ data: holdRow });
      }
      if (url.startsWith('/api/v1/privacy/records/people')) {
        return ok({ data: [{ connectionId: 'conn_1', app: 'people', appName: 'People Ops', table: 'public.hr_employees', key: '7', name: 'Callum Priestley', onHold: true }, { connectionId: 'conn_1', app: 'people', appName: 'People Ops', table: 'public.hr_employees', key: '9', name: 'Noa Lindqvist', onHold: false }] });
      }
      if (url === '/api/v1/privacy/records/files-left/look') {
        left = { ...left, state: 'looking' };
        return ok({ data: { begun: true } });
      }
      if (url === '/api/v1/privacy/records/files-left/delete') {
        left = { ...left, state: 'looked', files: 0, bytes: 0, list: [], gone: { at: NEXT, files: 2, bytes: 3_000, kept: 1 } };
        return ok({ data: { begun: true } });
      }
      if (url.startsWith('/api/v1/privacy/records/files-left')) return ok({ data: left });
      if (url === '/api/v1/privacy/records/log/export') return Promise.resolve(new Response('at,who\n', { status: 200, headers: { 'content-type': 'text/csv' } }));
      if (url.startsWith('/api/v1/privacy/records/log')) return ok(log);
      if (url === '/api/v1/privacy/records/sweep/retry') {
        sweep = { ...sweep, state: 'ran', classes: {} };
        return ok({ data: { retried: 1, state: 'ran' } });
      }
      if (url.startsWith('/api/v1/privacy/records/classes/') || url.startsWith('/api/v1/privacy/records/server/')) return ok({ data: { keep: { n: 1, unit: 'years' } } });
      return ok({ data: [] });
    }),
  );
  return calls;
}

async function renderPage(path = '/studio/privacy/records'): Promise<Call[]> {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return calls;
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
  classes = base();
  sweep = { state: 'ran', at: NEXT - 86_400_000, reason: null, classes: {} };
  actions = [];
  roles = ['record-keeper'];
  left = noneLeft;
  holds = [];
  log = { data: [], next: null, total: 0, all: 0, options: { who: [], whose: [] } };
});

describe('who gets in', () => {
  it('opens to privacy.records, and asks for nothing without it', async () => {
    actions = ['audit.read'];
    const calls = await renderPage();
    await waitFor(() => expect(calls.some((call) => call.url.startsWith('/api/v1/bootstrap'))).toBe(true));
    await screen.findByText(/don.t have access|no access|can.t open/i);
    expect(calls.some((call) => call.url.startsWith('/api/v1/privacy/records'))).toBe(false);
  });

  it('shows the banner and the page to a record keeper', async () => {
    actions = ['privacy.records'];
    await renderPage();
    expect(await screen.findByText('These periods are starting points, not legal advice. Check them with your adviser.')).toBeTruthy();
    expect(await screen.findByText('Confidential documents')).toBeTruthy();
  });
});

describe('what we keep', () => {
  it('shows this server first, with no Change on sign-in events', async () => {
    actions = ['privacy.manage'];
    await renderPage();
    const server = await screen.findByRole('table', { name: 'This server' });
    expect(within(server).getByText('Sign-in events')).toBeTruthy();
    expect(within(server).queryByRole('button', { name: /Sign-in events/ })).toBeNull();
    expect(within(server).getByRole('button', { name: /The activity log/ })).toBeTruthy();
  });

  it('shows a class with its rows, period, what happens then and first due date', async () => {
    actions = ['privacy.records'];
    await renderPage();
    const table = await screen.findByRole('table', { name: 'People Ops' });
    expect(within(table).getByText('Private')).toBeTruthy();
    expect(within(table).getByText('6 years')).toBeTruthy();
    expect(within(table).getByText('App default')).toBeTruthy();
    expect(within(table).getByText('Delete')).toBeTruthy();
    expect(within(table).getByText(/First due/)).toBeTruthy();
  });

  it('explains Change to someone who may not use it', async () => {
    actions = ['privacy.records'];
    await renderPage();
    const button = await screen.findByRole('button', { name: 'Change how long we keep Confidential documents' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('title')).toContain('permission to manage privacy');
  });

  it('says when no app keeps records', async () => {
    actions = ['privacy.records'];
    classes = { ...base(), apps: [] };
    await renderPage();
    expect(await screen.findByText('No app keeps records here yet')).toBeTruthy();
  });
});

describe('the sweep', () => {
  it('says it has not run yet', async () => {
    actions = ['privacy.records'];
    sweep = { state: 'never-ran', at: null, reason: null, classes: {} };
    await renderPage();
    expect(await screen.findByText('Hasn’t run yet')).toBeTruthy();
  });

  it('says of a class that only counts for now from when it deletes, and how many', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [{ ...letters, firstDue: '2032-01-08', waits: { from: '2032-01-08', rows: 12, why: 'new' } }, { ...letters, key: 'other' }];
    await renderPage();
    const lines = await screen.findAllByTestId('record-class-waits');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.textContent).toMatch(/12 rows are due on .*2032 and stay as they are until then/);
  });

  it('says how many rows of what are due on the day a class goes on, and how many files lost their row', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [
      { ...letters, firstDue: '2032-01-08', waits: { from: '2032-01-08', rows: 1234, why: 'new', of: [{ label: 'Letters', rows: 1200 }, { label: 'Pages', rows: 34 }] }, filesLeft: 7 },
      { ...letters, key: 'other', filesLeft: 0 },
    ];
    await renderPage();
    expect((await screen.findByTestId('record-class-waits')).textContent).toMatch(/1,234 rows are due on .*2032 \(Letters: 1,200, Pages: 34\) and stay as they are until then\./);
    expect(screen.getByTestId('record-class-files-left').textContent).toBe('Files of rows that are no longer there: 7. Nothing deletes them by itself.');
  });

  it('says how many rows had to stay, and which records need them', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [{ ...letters, stays: { rows: 3, by: ['Order lines', 'Refunds'] } }, { ...letters, key: 'other', stays: null }];
    await renderPage();
    const lines = await screen.findAllByTestId('record-class-stays');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.textContent).toBe('3 rows are past their time but can’t be deleted: other records still need them (Order lines, Refunds).');
  });

  it('says how many rows at add-ons stay because they may be of somebody on hold', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [{ ...letters, copiesHeld: { rows: 2, by: ['Stops'] } }, { ...letters, key: 'other', copiesHeld: null }];
    await renderPage();
    const lines = await screen.findAllByTestId('record-class-copies-held');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.textContent).toBe('2 rows at add-ons stay past the time because somebody is on hold and it may be about them: Stops. They go once the hold is lifted.');
  });

  it('says which rows only wait for other records to be due, apart from those that stay', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [{ ...letters, together: { rows: 1, by: ['Objections'] } }, { ...letters, key: 'other', stays: null, together: null }];
    await renderPage();
    const lines = await screen.findAllByTestId('record-class-together');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.textContent).toBe('1 row is past its time and goes together with other records, once those are due: Objections.');
    expect(screen.queryByTestId('record-class-stays')).toBeNull();
  });

  it('names a failed class of closed years too, and says what a class deleted before it failed', async () => {
    actions = ['privacy.records'];
    classes = base();
    classes.apps[0]!.classes = [letters, { ...letters, key: 'time-off', label: { 'en-US': 'Time off records' }, then: 'bundle' }];
    sweep = { state: 'partial', at: NEXT - 86_400_000, reason: null, classes: { 'conn_1/people/letters': { action: 'delete', count: 4, failed: true }, 'conn_1/people/time-off': { action: 'bundle', count: 0, failed: true } } };
    await renderPage();
    expect(await screen.findByText('2 failed')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'See what was deleted' }));
    expect(screen.getByRole('alert').textContent).toContain('Confidential documents, Time off records');
    const [first, second] = within(screen.getByRole('list', { name: 'What the sweep did, by record class' })).getAllByRole('listitem');
    expect(first!.textContent).toMatch(/Deleted4$/);
    expect(second!.textContent).toMatch(/Not deleted0$/);
  });

  it('never reads a night it did not run as nothing failed', async () => {
    actions = ['privacy.records'];
    sweep = { state: 'did-not-run', at: NEXT - 86_400_000, reason: 'hold-keys', classes: {} };
    await renderPage();
    expect(await screen.findByText('Didn’t run last night')).toBeTruthy();
    expect(screen.queryByText('Nothing failed')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('nothing was deleted');
  });

  it('shows what failed and retries it', async () => {
    actions = ['privacy.manage'];
    sweep = { state: 'partial', at: NEXT - 86_400_000, reason: null, classes: { 'conn_1/people/letters': { action: 'delete', count: 0, failed: true } } };
    const calls = await renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'See what was deleted' }));
    expect(screen.getByRole('alert').textContent).toContain('Confidential documents');
    await user.click(screen.getByRole('button', { name: 'Retry now' }));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/records/sweep/retry' && call.method === 'POST')).toBe(true));
    expect(await screen.findByText('Nothing failed')).toBeTruthy();
  });
});

describe('the change drawer', () => {
  it('warns when shorter, asks a reason, and saves the period', async () => {
    actions = ['privacy.manage'];
    const calls = await renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Change how long we keep Confidential documents' }));
    const number = await screen.findByLabelText('Keep for');
    await user.clear(number);
    await user.type(number, '2');
    expect(screen.getByRole('alert').textContent).toContain('Shorter than People Ops’s default of 6 years.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Give a reason for the change.')).toBeTruthy();
    expect(calls.some((call) => call.method === 'PUT')).toBe(false);
    await user.type(screen.getByLabelText(/^Reason/), 'Our adviser said so');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const put = calls.find((call) => call.method === 'PUT');
      expect(put?.url).toBe('/api/v1/privacy/records/classes/people/letters?connectionId=conn_1');
      expect(put?.body).toEqual({ keep: { n: 2, unit: 'years' }, reason: 'Our adviser said so' });
    });
  });

  it('takes no shorter period than the law’s, and warns where the app names none', async () => {
    actions = ['privacy.manage'];
    classes = base();
    classes.apps[0]!.classes = [{ ...letters, law: 'tax' }];
    await renderPage();
    const user = userEvent.setup();
    const shorten = async () => {
      await user.click(await screen.findByRole('button', { name: 'Change how long we keep Confidential documents' }));
      const number = await screen.findByLabelText('Keep for');
      await user.clear(number);
      await user.type(number, '2');
    };
    await shorten();
    expect(screen.getByRole('alert').textContent).toBe('The law asks that these are kept for 6 years. They can be kept longer, not shorter.');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    classes.apps[0]!.classes = [{ ...letters, law: null, lawKept: true }];
    await renderPage();
    await shorten();
    expect(screen.getByRole('alert').textContent).toContain('and they go a week later');
    expect(screen.getByRole('alert').textContent).toContain('People Ops doesn’t say for how long');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('goes back to the app’s default by sending no period', async () => {
    actions = ['privacy.manage'];
    classes = { ...base(), apps: [{ app: 'people', name: 'People Ops', connectionId: 'conn_1', classes: [{ ...letters, keep: { n: 2, unit: 'years' }, changed: { by: 'usr_1', at: 1, reason: 'x' } }] }] };
    const calls = await renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Change how long we keep Confidential documents' }));
    await user.click(await screen.findByRole('button', { name: 'Use the app’s default' }));
    await user.type(screen.getByLabelText(/^Reason/), 'Back');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ keep: null, reason: 'Back' }));
  });

  it('will not take a log under its floor', async () => {
    actions = ['privacy.manage'];
    const calls = await renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Change how long we keep Who opened what/ }));
    const number = await screen.findByLabelText('Keep for');
    await user.clear(number);
    await user.type(number, '100');
    expect(screen.getByRole('alert').textContent).toContain('can’t be kept for less than 365 days');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((call) => call.method === 'PUT')).toBe(false);
  });
});

describe('holds', () => {
  it('lists who is on hold, with who placed it and why', async () => {
    actions = ['privacy.records'];
    holds = [holdRow];
    await renderPage('/studio/privacy/records?tab=holds');
    const table = await screen.findByRole('table', { name: 'Active holds' });
    expect(within(table).getByText('Callum Priestley')).toBeTruthy();
    expect(within(table).getByText('Priya Nair')).toBeTruthy();
    expect(within(table).getByText('“Waiting for advice”')).toBeTruthy();
  });

  it('says when nobody is on hold', async () => {
    actions = ['privacy.records'];
    await renderPage('/studio/privacy/records?tab=holds');
    expect(await screen.findByText('No holds')).toBeTruthy();
  });

  it('places a hold: needs a person and a reason, and someone on hold cannot be picked', async () => {
    actions = ['privacy.records'];
    const calls = await renderPage('/studio/privacy/records?tab=holds');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Place a hold' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Place a hold' }));
    expect(await within(dialog).findByText('Choose a person.')).toBeTruthy();
    expect(within(dialog).getByText('Give a reason.')).toBeTruthy();
    expect((await within(dialog).findByRole('button', { name: /Callum Priestley/ }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: /Noa Lindqvist/ }));
    await user.type(within(dialog).getByLabelText(/^Reason/), 'A claim');
    expect(within(dialog).getByText('Shown to people who can open Record keeping.')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Place a hold' }));
    await waitFor(() => expect(calls.find((call) => call.method === 'POST' && call.url.endsWith('/holds'))?.body).toEqual({ person: { connectionId: 'conn_1', table: 'public.hr_employees', key: '9' }, reason: 'A claim' }));
    expect(await screen.findByText('“A claim”')).toBeTruthy();
  });

  it('lists who asked to be deleted while a hold stood, waiting or due', async () => {
    actions = ['privacy.records'];
    const ask = { connectionId: 'conn_1', table: 'public.hr_employees', person: '7', personName: 'Callum Priestley', appName: 'People Ops', askedAt: new Date('2026-11-18T10:00:00').getTime(), choice: null, due: false };
    asked = [ask, { ...ask, person: '9', personName: null, choice: 'Keep my posts', due: true }];
    try {
      await renderPage('/studio/privacy/records?tab=holds');
      const card = within(await screen.findByTestId('forget-asked'));
      const [waits, due] = card.getAllByRole('listitem');
      expect(within(waits!).getByText('Callum Priestley')).toBeTruthy();
      expect(within(waits!).getByText('Waits for the hold')).toBeTruthy();
      expect(within(due!).getByText('Person 9')).toBeTruthy();
      expect(within(due!).getByText('Due now')).toBeTruthy();
      expect(within(due!).getByText(/Keep my posts/)).toBeTruthy();
    } finally {
      asked = undefined;
    }
  });

  it('asks before lifting a hold', async () => {
    actions = ['privacy.records'];
    holds = [holdRow];
    const calls = await renderPage('/studio/privacy/records?tab=holds');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Lift the hold on Callum Priestley' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Lift the hold on Callum Priestley?')).toBeTruthy();
    expect(calls.some((call) => call.url.endsWith('/lift'))).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Lift hold' }));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/records/holds/hold_1/lift')).toBe(true));
    expect(await screen.findByText('No holds')).toBeTruthy();
  });
});

describe('who opened what', () => {
  it('shows who, whose and what, with a confidential title as the server words it', async () => {
    actions = ['privacy.records'];
    log = { data: [logRow(), logRow({ id: 'rlog_2', title: null, whose: 'Rosa Delgado', actorLabel: 'Arthur Boone', top: true, door: 'file' })], next: null, total: 2, all: 2, options: { who: [{ id: 'usr_1', label: 'Priya Nair' }], whose: [{ key: '12', label: 'Hamid Sadeghi' }] } };
    await renderPage('/studio/privacy/records?tab=log');
    const table = await screen.findByRole('table', { name: 'Who opened what' });
    expect(within(table).getByText('Right-to-work check')).toBeTruthy();
    expect(within(table).getByText('A confidential document')).toBeTruthy();
    expect(within(table).getByText('Top administrator')).toBeTruthy();
    expect(within(table).getByText('Rosa Delgado')).toBeTruthy();
    expect(screen.getByText(/never the value/)).toBeTruthy();
  });

  it('shows an expiry notice\'s count as Adminium\'s, naming no row and nobody', async () => {
    actions = ['privacy.records'];
    log = { data: [logRow({ id: 'rlog_3', actorId: 'system', actorLabel: 'Adminium', row: 'expiry-notice:3', subject: null, door: 'count', title: null, whose: null })], next: null, total: 1, all: 1, options: { who: [], whose: [] } };
    await renderPage('/studio/privacy/records?tab=log');
    const table = await screen.findByRole('table', { name: 'Who opened what' });
    expect(within(table).getByText('Counted 3 rows for an expiry notice')).toBeTruthy();
    expect(within(table).getByText('No one named')).toBeTruthy();
    expect(within(table).getByText('Adminium')).toBeTruthy();
    expect(within(table).queryByText('A confidential document')).toBeNull();
  });

  it('filters on the server, and clears', async () => {
    actions = ['privacy.records'];
    log = { data: [logRow()], next: null, total: 1, all: 1, options: { who: [{ id: 'usr_1', label: 'Priya Nair' }], whose: [{ key: '12', label: 'Hamid Sadeghi' }] } };
    const calls = await renderPage('/studio/privacy/records?tab=log');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Whose record'), '12');
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/records/log?whose=12')).toBe(true));
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }));
    expect(((await screen.findByLabelText('Whose record')) as HTMLSelectElement).value).toBe('');
  });

  it('asks before exporting, and sends the filters', async () => {
    actions = ['privacy.records'];
    log = { data: [logRow()], next: null, total: 1, all: 1, options: { who: [{ id: 'usr_1', label: 'Priya Nair' }], whose: [{ key: '12', label: 'Hamid Sadeghi' }] } };
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const calls = await renderPage('/studio/privacy/records?tab=log');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Who opened'), 'usr_1');
    await user.click(await screen.findByRole('button', { name: 'Export the log' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('The export is itself logged');
    await user.click(within(dialog).getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/privacy/records/log/export')?.body).toEqual({ who: 'usr_1' }));
    vi.restoreAllMocks();
  });
});

describe('files left behind', () => {
  const PATH = '/studio/privacy/records?tab=files';
  const listed: LeftFiles = {
    look: 'lflk_1',
    state: 'looked',
    at: NEXT,
    files: 3,
    bytes: 4_000,
    oldest: new Date('2026-08-02T10:00:00').getTime(),
    stopped: false,
    unread: [
      { kind: 'removed', database: null, table: null },
      { kind: 'set-aside', database: 'Office', table: 'letters' },
    ],
    gone: null,
    list: [
      { id: 'file_1', name: 'passport.png', mime: 'image/png', bytes: 1_000, at: NEXT, picture: '/api/v1/files/file_1/content?inline=true', record: { database: 'Office', table: 'people', label: 'Noa' } },
      { id: 'file_2', name: 'offer.pdf', mime: 'application/pdf', bytes: 2_000, at: NEXT, picture: null, record: null },
    ],
    next: null,
  };

  it('are a Super Admin\u2019s alone: nobody else has the tab, or asks for the list', async () => {
    actions = ['privacy.records', 'privacy.manage'];
    const calls = await renderPage(PATH);
    expect(await screen.findByText('Confidential documents')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Files left behind' })).toBeNull();
    expect(calls.some((call) => call.url.includes('files-left'))).toBe(false);
  });

  it('opens without looking, and looks when asked', async () => {
    actions = ['privacy.records'];
    roles = ['super-admin'];
    const calls = await renderPage(PATH);
    expect(await screen.findByText('Adminium hasn\u2019t looked yet.')).toBeTruthy();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Look now' }));
    expect(await screen.findByText(/Looking through your databases/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Look now' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows how many, what they are, and why the list may be short', async () => {
    actions = ['privacy.records'];
    roles = ['super-admin'];
    left = listed;
    await renderPage(PATH);
    const card = await screen.findByTestId('files-left-card');
    expect(within(card).getByText('3')).toBeTruthy();
    expect(screen.getByText('passport.png')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open passport.png' }).getAttribute('href')).toBe('/api/v1/files/file_1/content?inline=true');
    expect(screen.queryByRole('link', { name: 'Open offer.pdf' })).toBeNull();
    expect(screen.getAllByText(/^Belonged to record/).map((one) => one.textContent)).toEqual(['Belonged to record Noa in people, Office']);
    expect(screen.getByText(/The list may be short/)).toBeTruthy();
    expect(screen.getByText('Files of a database that is no longer connected aren\u2019t listed.')).toBeTruthy();
    expect(screen.getByText(/^Office: the table letters isn\u2019t shown/)).toBeTruthy();
  });

  it('lists nothing while a database is paused, and says which', async () => {
    actions = ['privacy.records'];
    roles = ['super-admin'];
    left = { ...listed, files: 0, bytes: 0, oldest: null, list: [], stopped: true, unread: [{ kind: 'paused', database: 'Shop', table: null }, { kind: 'table', database: 'Office', table: 'letters' }, { kind: 'removed', database: null, table: null }] };
    await renderPage(PATH);
    expect(await screen.findByText(/Nothing is listed, because Adminium couldn\u2019t read everything/)).toBeTruthy();
    expect(screen.getByText('Shop: the database is paused. Resume it to get a list.')).toBeTruthy();
    expect(screen.getByText('Office: the table letters couldn\u2019t be read.')).toBeTruthy();
    // Only what is in the way.
    expect(screen.queryByText(/no longer connected/)).toBeNull();
    expect(screen.queryByText('No files are left behind.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete these files' })).toBeNull();
  });

  it('says so when a look found none', async () => {
    actions = ['privacy.records'];
    roles = ['super-admin'];
    left = { ...noneLeft, look: 'lflk_1', state: 'looked', at: NEXT };
    await renderPage(PATH);
    expect(await screen.findByText('No files are left behind.')).toBeTruthy();
  });

  it('deletes only once the person has read that it can\u2019t be undone', async () => {
    actions = ['privacy.records'];
    roles = ['super-admin'];
    left = listed;
    const calls = await renderPage(PATH);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete these files' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete 3 files?')).toBeTruthy();
    expect(within(dialog).getByText(/This can\u2019t be undone/)).toBeTruthy();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete these files' }));
    expect((await screen.findByText(/2 files deleted/)).textContent).toContain('1 file was kept');
    // One is still there: the page may not say that none is.
    expect(screen.queryByText('No files are left behind.')).toBeNull();
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({ url: '/api/v1/privacy/records/files-left/delete', body: { look: 'lflk_1' } });
  });
});
