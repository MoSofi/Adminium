// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Alert me" on a figure: offered on a single number or a line over time (watched as its last day, week or month);
 * one sentence, how often, how the person is told; saved in their name with what they chose.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import AlertMe from './AlertMe.js';
import { alertableOf } from './alertable.js';

const count = { v: 2, kind: 'table-query', connectionId: 'conn_1', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }] };

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('which figures alert', () => {
  it('takes a single number as it is, and a line over time as its last period', () => {
    expect(alertableOf({ ...count, shape: 'single-metric' })).toEqual({ descriptor: { ...count, shape: 'single-metric' }, compares: false });
    expect(alertableOf({ ...count, shape: 'metric+delta' })?.compares).toBe(true);
    expect(alertableOf({ ...count, shape: 'timeseries', bucket: { column: 'placed_at', unit: 'day' }, window: { column: 'placed_at', last: 30, unit: 'day' } })).toEqual({
      descriptor: { ...count, shape: 'metric+delta', window: { column: 'placed_at', last: 1, unit: 'day', compareToPrior: true } },
      compares: true,
    });
    expect(alertableOf({ ...count, shape: 'categorical' })).toBeNull();
    expect(alertableOf({ ...count, kind: 'visitor-figures', shape: 'record' })).toBeNull();
  });
});

describe('Alert me', () => {
  it('saves the sentence in the person’s name, told the way they chose', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(201, { data: { id: 'auto_1' } })));
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(['bootstrap'], makeBootstrap());
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={client}>
        <Suspense fallback={null}>
          <AlertMe
            figure={{ title: 'Orders today', board: { pageId: 'page_w', title: 'Weekly sales' }, widgetId: 'k1', connectionId: 'conn_1', descriptor: { ...count, shape: 'metric+delta' }, compares: true }}
            onClose={onClose}
          />
        </Suspense>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Orders today · on Weekly sales')).toBeTruthy();
    // It says where the person finds it again.
    expect(screen.getByText('Saved in your name: Analytics › Your alerts')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Save alert/ }).hasAttribute('disabled')).toBe(true);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Direction' }), 'below');
    await userEvent.type(screen.getByRole('textbox', { name: 'Line' }), '5');
    expect(screen.getByText(/back above 5\. At most 10 alerts a day\./)).toBeTruthy();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'How often' }), '60');
    await userEvent.click(screen.getByRole('checkbox', { name: /Email to/ }));
    await userEvent.click(screen.getByRole('button', { name: /Save alert/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/analytics/alerts');
    expect(JSON.parse(String(init.body))).toMatchObject({ title: 'Orders today', crosses: 'below', line: 5, everyMinutes: 60, by: { notice: true, email: false }, pageId: 'page_w', widgetId: 'k1' });
  });
});
