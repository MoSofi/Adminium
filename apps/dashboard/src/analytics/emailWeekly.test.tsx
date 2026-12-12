// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board's Share › "Email this weekly": each person's row says what they will get under their own access, a row
 * previews their email over the chosen period, and "Start sending" saves a weekly board email at the chosen day, time and
 * period.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import EmailWeekly from './EmailWeekly.js';

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const figures = [
  { id: 'w1', title: 'Orders' },
  { id: 'w2', title: 'Revenue' },
  { id: 'w3', title: 'New customers' },
];

describe('Email this weekly', () => {
  it('says per person what they get, previews it, and starts the weekly email', async () => {
    const bootstrap = makeBootstrap();
    const me = bootstrap.user.id;
    const fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/v1/people?limit=8&q=sa') return Promise.resolve(jsonResponse(200, { people: [{ id: 'usr_sam', name: 'Sam Okafor', sample: false }, { id: 'usr_lee', name: 'Lee Marsh', sample: false }] }));
      if (url === '/api/v1/scheduled-reports/board-preview') {
        const body = JSON.parse(String(init?.body)) as { recipients: string[]; boardOptions: { period: string } };
        const asked = body.recipients;
        const days = body.boardOptions.period === '30-days-before' ? { from: '2026-11-07', to: '2026-12-06' } : { from: '2026-11-30', to: '2026-12-06' };
        const rows = asked.map((id) =>
          id === me
            ? { userId: id, name: 'Owen Reyes', state: 'all', shown: ['w1', 'w2', 'w3'], leftOut: [], values: { w1: { value: 298, deltaPct: 0.06 }, w2: { value: 4690, deltaPct: null }, w3: { value: 44, deltaPct: 0.02 } } }
            : id === 'usr_sam'
              ? { userId: id, name: 'Sam Okafor', state: 'some', shown: ['w1', 'w3'], leftOut: ['w2'] }
              : { userId: id, name: 'Lee Marsh', state: 'no-board', shown: [], leftOut: [] },
        );
        return Promise.resolve(jsonResponse(200, { data: { pageId: 'page_w', figures, days, recipients: rows } }));
      }
      if (url === '/api/v1/scheduled-reports') return Promise.resolve(jsonResponse(201, { data: { id: 'rep_1' } }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['bootstrap'], bootstrap);
    const onClose = vi.fn();
    const router = createRouter({
      history: createMemoryHistory({ initialEntries: ['/'] }),
      routeTree: createRootRoute({
        component: () => (
          <Suspense fallback={null}>
            <EmailWeekly board={{ pageId: 'page_w', title: 'Weekly sales' }} onClose={onClose} />
          </Suspense>
        ),
      }),
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Sees all 3 figures')).toBeTruthy();
    await userEvent.type(screen.getByRole('textbox', { name: 'Add a person' }), 'sa');
    await userEvent.click(await screen.findByRole('button', { name: 'Sam Okafor' }));
    expect(await screen.findByText('Sam will see 2 of 3 figures — 1 need tables Sam can’t read')).toBeTruthy();
    await userEvent.type(screen.getByRole('textbox', { name: 'Add a person' }), 'sa');
    await userEvent.click(await screen.findByRole('button', { name: 'Lee Marsh' }));
    expect(await screen.findByText('Lee can’t open this board')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Share the board with Lee' })).toBeTruthy();
    // Sam's email: his cards, the one left out named, his figures read at the send.
    const preview = screen.getByRole('region', { name: 'Preview as Sam Okafor' });
    expect(within(preview).getByText('Left out for you: Revenue. They need tables you can’t read.')).toBeTruthy();
    expect(within(preview).getByText('New customers')).toBeTruthy();
    expect(within(preview).queryByText('Revenue')).toBeNull();
    expect(within(preview).getByText(/Nov 30\s*–\s*Dec 6/)).toBeTruthy();
    // Another period: the preview reads the figures over it.
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Period in the email' }), '30-days-before');
    expect(await within(preview).findByText(/Nov 7\s*–\s*Dec 6/)).toBeTruthy();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Every' }), '5');
    await userEvent.click(screen.getByRole('button', { name: /Start sending/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const saved = fetchMock.mock.calls.find((call) => String(call[0]) === '/api/v1/scheduled-reports')!;
    expect(JSON.parse(String((saved[1] as RequestInit).body))).toEqual({
      pageId: 'page_w',
      name: 'Board · Weekly sales',
      kind: 'board',
      recipients: [me, 'usr_sam', 'usr_lee'],
      boardOptions: { period: '30-days-before' },
      schedule: { frequency: 'weekly', dayOfWeek: 5, time: '08:00', timezone: '' },
    });
  });
});
