// SPDX-License-Identifier: MIT
/**
 * Settings → Error reports: whether this server sends any, what is in one,
 * and every one it sent, word for word. No switch: the account decides, and
 * the page leads there.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { ErrorReportsPage } from './ErrorReportsPage.js';
import type { ErrorReportsSettings } from './errorReportsApi.js';

const BATCH = { v: 1, version: '0.4.30', errors: [{ where: 'server', kind: 'TypeError', count: 2 }, { where: 'dashboard', kind: 'Error', count: 1 }], speed: [{ route: '/api/v1/bootstrap' }] };

function open(data: ErrorReportsSettings | null) {
  vi.stubGlobal('fetch', vi.fn(async () => (data === null ? jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no' } }) : jsonResponse(200, { data }))));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ErrorReportsPage />
    </QueryClientProvider>,
  );
}
beforeEach(async () => {
  await installTestI18n();
});

describe('Settings → Error reports', () => {
  it('on: says so, leads to the account, and shows each report as it was sent', async () => {
    open({ on: true, visitors: false, changedAt: 1_798_675_200_000, accountUrl: 'https://operator.example/account', total: 7, sent: [{ at: 1_798_675_200_000, batch: BATCH }] });
    expect(await screen.findByText('Error reports are on')).toBeTruthy();
    expect(screen.getByText('Errors in the browsers of people who visit your public pages are not included.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the account page' }).getAttribute('href')).toBe('https://operator.example/account');
    expect(screen.getByText('Errors: 3 · Speed lines: 1')).toBeTruthy();
    expect(JSON.parse(document.querySelector('[data-part="sent-batch"] pre')!.textContent!)).toEqual(BATCH);
    expect(screen.getByText(/The newest 1 of 7 are shown/)).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('off: nothing is collected, and nothing was sent', async () => {
    open({ on: false, visitors: false, changedAt: null, accountUrl: null, total: 0, sent: [] });
    expect(await screen.findByText('Error reports are off')).toBeTruthy();
    expect(screen.getByText('Nothing about errors is collected or sent.')).toBeTruthy();
    expect(screen.getByText('Nothing was sent yet.')).toBeTruthy();
    expect(document.querySelector('[data-part="error-reports-visitors"]')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says so when it cannot be read', async () => {
    open(null);
    expect(await screen.findByText('The error reports could not be read. Reload the page.')).toBeTruthy();
  });
});
