// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place (`/analytics`), router-mounted:
 *
 * - its title, and the tabs Overview / Boards / Visitors, each an address; Visitors only for who may see visitors;
 * - one period control and one "Compare with" for the place, with the days beside each choice and the zone "This
 *   month" is counted in; a choice goes into the address; no period control on Boards;
 * - the custom period: From / To, refused when it runs backwards, Apply puts the range in the address;
 * - Visitors where nobody can reach the server: the no-reach state, its check only for who looks after privacy, and
 *   Adminium Desktop's own state.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import type { AnalyticsPlaceFacts } from './api.js';
import { periodRanges } from './visitors/period.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

let systemActions: string[];
let facts: AnalyticsPlaceFacts;
/** The visitors read stays unanswered, so the Visitors tab holds its own loading state. */
let visitorsPending: boolean;

function stub(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown) => {
      const url = String(input);
      const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['marketer'], systemActions }) });
      if (url === '/api/v1/analytics/place') return ok({ data: facts });
      if (visitorsPending && url.startsWith('/api/v1/analytics/visitors?')) return new Promise<Response>(() => undefined);
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${url}` } }));
    }),
  );
}

async function renderAt(path: string) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByTestId('analytics-place');
  return router;
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
function reset(): void {
  systemActions = ['analytics.view'];
  visitorsPending = false;
  facts = { zone: 'Europe/London', reach: 'reachable', counting: { on: true, since: Date.UTC(2026, 10, 1) } };
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  reset();
});

/** A choice's own name, without the days printed beside it. */
const names = (items: HTMLElement[]) => items.map((item) => item.querySelector('[data-part="choice"]')?.textContent);

const tabs = () => within(screen.getByRole('navigation', { name: 'Analytics' })).getAllByRole('link');

describe('the Analytics place', () => {
  it('opens on Overview, with a tab per part as an address', async () => {
    await renderAt('/analytics');
    expect(tabs().map((link) => link.textContent)).toEqual(['Overview', 'Boards', 'Visitors']);
    expect(tabs()[0]?.getAttribute('aria-current')).toBe('page');
    expect(tabs()[1]?.getAttribute('href')).toBe('/analytics?tab=boards');
  });

  it('leaves Visitors out for who may not see visitors, and opens Overview in its place', async () => {
    systemActions = [];
    await renderAt('/analytics?tab=visitors');
    expect(tabs().map((link) => link.textContent)).toEqual(['Overview', 'Boards']);
    expect(tabs()[0]?.getAttribute('aria-current')).toBe('page');
  });

  it('offers the period with its days, in the business’s zone, and puts the choice in the address', async () => {
    const router = await renderAt('/analytics');
    const button = screen.getByRole('button', { name: /7 days/ });
    await userEvent.click(button);
    const menu = await screen.findByRole('menu');
    expect(names(within(menu).getAllByRole('menuitemradio'))).toEqual(['Today', '7 days', '30 days', 'This month', 'Last month', 'Custom…']);
    expect(within(menu).getByRole('menuitemradio', { name: /7 days/ }).getAttribute('aria-checked')).toBe('true');
    expect(menu.textContent).toContain('“This month” is counted in the business’s time zone (Europe/London).');
    await userEvent.click(within(menu).getByRole('menuitemradio', { name: /30 days/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ period: '30d' }));
  });

  it('compares with the period before, or the same period last year', async () => {
    const router = await renderAt('/analytics?period=30d');
    await userEvent.click(screen.getByRole('button', { name: /Compare with/ }));
    const menu = await screen.findByRole('menu');
    expect(names(within(menu).getAllByRole('menuitemradio'))).toEqual(['Period before', 'Same period last year']);
    expect(menu.textContent).toContain('shows no change rather than +100%');
    await userEvent.click(within(menu).getByRole('menuitemradio', { name: /last year/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ period: '30d', compare: 'year' }));
  });

  it('takes a custom period, and refuses one that runs backwards', async () => {
    const router = await renderAt('/analytics');
    await userEvent.click(screen.getByRole('button', { name: /7 days/ }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitemradio', { name: /Custom/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Custom period' });
    const from = within(dialog).getByLabelText('From');
    const to = within(dialog).getByLabelText('To');
    fireEvent.change(from, { target: { value: '2026-11-20' } });
    fireEvent.change(to, { target: { value: '2026-11-02' } });
    expect(within(dialog).getByRole('alert').textContent).toContain('The first day comes before the last.');
    expect((within(dialog).getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(to, { target: { value: '2026-11-30' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ period: '2026-11-20..2026-11-30' }));
  });

  it('draws no period control over the list of boards', async () => {
    await renderAt('/analytics?tab=boards');
    expect(screen.queryByRole('button', { name: /Compare with/ })).toBeNull();
  });
});

describe('Visitors where nobody can come', () => {
  it('says the server has no public address, and offers the check to who looks after privacy', async () => {
    facts = { ...facts, reach: 'not-set' };
    systemActions = ['analytics.view', 'privacy.manage'];
    await renderAt('/analytics?tab=visitors');
    const state = await screen.findByTestId('analytics-no-reach');
    expect(within(state).getByRole('heading', { name: 'Visitors can’t reach this server yet' })).toBeTruthy();
    expect(within(state).getByRole('link', { name: 'Can visitors reach your public pages?' }).getAttribute('href')).toBe('/studio/privacy?tab=websites');
    expect(screen.queryByRole('button', { name: /Compare with/ })).toBeNull();
  });

  it('gives the same two lines, without the check, to anyone else', async () => {
    facts = { ...facts, reach: 'this-computer' };
    await renderAt('/analytics?tab=visitors');
    const state = await screen.findByTestId('analytics-no-reach');
    expect(within(state).queryByRole('link')).toBeNull();
  });

  it('says Adminium Desktop serves no public pages', async () => {
    facts = { ...facts, reach: 'desktop' };
    await renderAt('/analytics?tab=visitors');
    const state = await screen.findByTestId('analytics-no-reach-desktop');
    expect(within(state).getByRole('heading', { name: 'This computer doesn’t serve public pages' })).toBeTruthy();
    expect(within(state).getByRole('link', { name: 'How to move to a server' }).getAttribute('href')).toBe('https://adminium.dev/deploy');
  });

  it('mounts the Visitors tab with the place’s period where visitors can come', async () => {
    visitorsPending = true;
    await renderAt('/analytics?tab=visitors&period=month&compare=year');
    // The real tab, reading: its own status line, not the place's spinner.
    expect((await screen.findByRole('status')).textContent).toBe('Reading the visits…');
    expect(screen.queryByTestId('analytics-no-reach')).toBeNull();
    // It reads the place's period, and the same month a year before for "Compare with".
    const { range, against } = periodRanges('month', 'year');
    const asked = vi
      .mocked(fetch)
      .mock.calls.map(([input]) => String(input))
      .filter((url) => url.startsWith('/api/v1/analytics/visitors?'))
      .map((url) => new URLSearchParams(url.slice(url.indexOf('?') + 1)))
      .map((params) => `${params.get('from')}..${params.get('to')}`);
    expect(new Set(asked)).toEqual(new Set([`${range.from}..${range.to}`, `${against?.from}..${against?.to}`]));
  });
});
