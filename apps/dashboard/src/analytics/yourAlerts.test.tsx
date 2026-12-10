// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Your alerts": the person's own alerts with the figure, the rule, how it tells them and when it last did; Delete
 * removes one. Opened from the place's header and at `?alerts=1`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import type { FigureAlert } from './api.js';
import { validateAnalyticsSearch } from './search.js';
import YourAlerts from './YourAlerts.js';

const base: FigureAlert = {
  id: 'auto_1',
  title: 'Orders today',
  connectionId: 'conn_1',
  crosses: 'below',
  line: 5,
  everyMinutes: 15,
  by: { notice: true, email: true },
  pageId: 'page_w',
  widgetId: 'k1',
  enabled: true,
  paused: null,
  lastFiredAt: null,
  createdAt: 1,
};
const ALERTS: FigureAlert[] = [
  base,
  { ...base, id: 'auto_2', title: 'Revenue this week', crosses: 'change', line: 20, everyMinutes: 1440, by: { notice: false, email: true }, lastFiredAt: Date.UTC(2026, 11, 9, 14, 0) },
  { ...base, id: 'auto_3', title: 'Refunds', crosses: 'above', line: 1500, everyMinutes: 60, by: { notice: true, email: false }, enabled: false, paused: 'lost-read' },
];

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Your alerts', () => {
  it('lists each alert with its rule, how it tells, when it last did, and why it stopped', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(200, { data: ALERTS }))));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <YourAlerts onClose={() => undefined} />
      </QueryClientProvider>,
    );
    const first = (await screen.findByText('Orders today')).closest('li') as HTMLElement;
    expect(within(first).getByText('Below 5 · checked every 15 minutes')).toBeTruthy();
    expect(within(first).getByText(/Notice in Adminium and email · Not told you yet/)).toBeTruthy();
    const second = screen.getByText('Revenue this week').closest('li') as HTMLElement;
    expect(within(second).getByText('Changes by 20 % · checked every day at 09:00')).toBeTruthy();
    expect(within(second).getByText(/^Email · Last told you /)).toBeTruthy();
    const third = screen.getByText('Refunds').closest('li') as HTMLElement;
    expect(within(third).getByText('Above 1,500 · checked every hour')).toBeTruthy();
    expect(within(third).getByText('Paused: you can no longer read this figure')).toBeTruthy();
  });

  it('deletes one of them and reads the list again', async () => {
    let listed = ALERTS;
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        listed = listed.filter((one) => !url.endsWith(one.id));
        return Promise.resolve(jsonResponse(200, { data: { id: 'auto_1' } }));
      }
      return Promise.resolve(jsonResponse(200, { data: listed }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <YourAlerts onClose={() => undefined} />
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Delete the alert “Orders today”' }));
    await waitFor(() => expect(screen.queryByText('Orders today')).toBeNull());
    const deleted = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === 'DELETE') as [string, RequestInit];
    expect(deleted[0]).toBe('/api/v1/analytics/alerts/auto_1');
    expect(screen.getByText('Revenue this week')).toBeTruthy();
  });

  it('says how to set one when there is none', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(200, { data: [] }))));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <YourAlerts onClose={() => undefined} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('No alerts yet. To set one, choose Alert me in a figure’s ⋯ menu.')).toBeTruthy();
  });

  it('opens from the address', () => {
    expect(validateAnalyticsSearch({ alerts: '1' })).toEqual({ alerts: '1' });
    // A link typed as `?alerts=1` (a paused alert's notice) reaches the router as the number.
    expect(validateAnalyticsSearch({ alerts: 1 })).toEqual({ alerts: '1' });
    expect(validateAnalyticsSearch({ board: 'weekly-sales', history: 1 })).toEqual({ board: 'weekly-sales', history: '1' });
    expect(validateAnalyticsSearch({ alerts: 'yes' })).toEqual({});
  });
});
