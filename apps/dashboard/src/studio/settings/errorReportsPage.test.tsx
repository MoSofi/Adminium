// SPDX-License-Identifier: MIT
/**
 * Settings → Error reports: whether this server sends any, what is in one,
 * and every one it sent, word for word. No switch: the account decides, and
 * the page leads there.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { ErrorReportsPage } from './ErrorReportsPage.js';
import type { ErrorReportsSettings } from './errorReportsApi.js';

const BATCH = { v: 1, version: '0.4.30', errors: [{ where: 'server', kind: 'TypeError', count: 2 }, { where: 'dashboard', kind: 'Error', count: 1 }], speed: [{ route: '/api/v1/bootstrap' }] };

function open(data: ErrorReportsSettings | number) {
  vi.stubGlobal('fetch', vi.fn(async () => (typeof data === 'number' ? jsonResponse(data, { error: { code: 'NO', message: 'no' } }) : jsonResponse(200, { data }))));
  show();
}
function show() {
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
    open({ on: true, visitors: false, changedAt: 1_798_675_200_000, accountUrl: 'https://operator.example/account', total: 7, sent: [{ at: 1_798_675_200_000, batch: BATCH }], next: null });
    expect(await screen.findByText('Error reports are on')).toBeTruthy();
    expect(screen.getByText('Errors in the browsers of people who visit your public pages are not included.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the account page' }).getAttribute('href')).toBe('https://operator.example/account');
    expect(screen.getByText('Errors: 3 · Speed lines: 1')).toBeTruthy();
    expect(JSON.parse(document.querySelector('[data-part="sent-batch"] pre')!.textContent!)).toEqual(BATCH);
    expect(screen.getByText(/The newest 1 of 7 are shown/)).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('says that the number of requests is sent, not only how long they took', async () => {
    open({ on: true, visitors: false, changedAt: null, accountUrl: null, total: 0, sent: [], next: null });
    expect(await screen.findByText('How many requests the server answered in an hour, and how long it took')).toBeTruthy();
  });

  it('shows all of them, a part at a time', async () => {
    const day = 1_798_675_200_000;
    const all = [3, 2, 1].map((one) => ({ at: day + one * 600_000, batch: { ...BATCH, errors: [{ count: one }] } }));
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      asked.push(url.replace(/^.*\?/, ''));
      const older = url.includes('before=');
      return jsonResponse(200, { data: { on: true, visitors: false, changedAt: null, accountUrl: null, total: 3, sent: older ? all.slice(2) : all.slice(0, 2), next: older ? null : all[1]!.at } });
    }));
    show();
    expect(await screen.findByText(/The newest 2 of 3 are shown/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText(/The newest 3 of 3 are shown/)).toBeTruthy();
    expect(asked.at(-1)).toBe(`before=${String(all[1]!.at)}`);
    expect(document.querySelectorAll('[data-part="sent-batch"]')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('off: no report is sent, and what is still written down is said', async () => {
    open({ on: false, visitors: false, changedAt: null, accountUrl: null, total: 0, sent: [], next: null });
    expect(await screen.findByText('Error reports are off')).toBeTruthy();
    expect(screen.getByText('No error reports are sent. Errors in the dashboard are only written to this server’s own log.')).toBeTruthy();
    expect(screen.getByText('Nothing was sent yet.')).toBeTruthy();
    expect(document.querySelector('[data-part="error-reports-visitors"]')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says so when it cannot be read', async () => {
    open(500);
    expect(await screen.findByText('The error reports could not be read. Reload the page.')).toBeTruthy();
  });

  it('says that a server nobody operates for its owner sends none', async () => {
    open(404);
    expect(await screen.findByText('This server sends no error reports')).toBeTruthy();
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });
});
