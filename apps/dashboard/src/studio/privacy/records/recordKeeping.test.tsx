// SPDX-License-Identifier: AGPL-3.0-only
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
import type { RecordClasses, RecordClassRow, SweepReport } from './recordsApi.js';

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
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['record-keeper'], nav: { groups: [] }, systemActions: actions as never }) });
      if (url === '/api/v1/privacy/records/classes') return ok({ data: classes });
      if (url === '/api/v1/privacy/records/sweep') return ok({ data: sweep });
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

async function renderPage(): Promise<Call[]> {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/studio/privacy/records'] }) });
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
