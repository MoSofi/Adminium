// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Overview, router-mounted:
 *
 * - the automatic board of the chosen database, its figures read in one batch with the place's period; a figure with
 *   a window of its own wears a chip, and the place's note counts how many follow;
 * - the visitor card, one figure of four, for who may see visitors while counting is on; the day counting starts
 *   says so; counting off says whom to ask, or links to Tracking for who looks after privacy;
 * - figures held back by rows said once; "Edit board" saves the Overview as a board, then opens it.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import type { AnalyticsPlaceFacts, OverviewFacts } from './api.js';
import { appliesOf, figureWindowOf, withVisitorTiles, withoutVisitorFigures, type LayoutItem } from './overviewBoard.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const orders = { connectionId: 'conn_1', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }] };
const items: LayoutItem[] = [
  { i: 'k1', widget: 'kpi-stat-card', x: 0, y: 0, w: 4, h: 3, config: { title: 'Orders', binding: { ...orders, v: 2, shape: 'metric+delta', window: { column: 'placed_at', last: 30, unit: 'day', param: 'period', compareParam: 'compare' } } } },
  { i: 'k2', widget: 'kpi-stat-card', x: 4, y: 0, w: 4, h: 3, config: { title: 'Customers', binding: { connectionId: 'conn_1', source: { name: 'customers' }, shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'value' }] } } },
  { i: 'hero', widget: 'chart-line-area', x: 0, y: 3, w: 8, h: 6, config: { title: 'Orders by month', binding: { ...orders, shape: 'timeseries', bucket: { column: 'placed_at', unit: 'month' }, window: { column: 'placed_at', last: 12, unit: 'month' } } } },
];
const board = {
  v: 1,
  kind: 'dashboard',
  id: 'page_dashboard',
  template: 'page-dashboard',
  title: { key: 'nav.dashboard', fallback: 'Dashboard' },
  source: { connectionId: 'conn_1', table: null },
  nav: { group: 'workspace', icon: 'layout-dashboard', order: 10, slug: 'dashboard' },
  access: { minRole: 'viewer', permissions: [] },
  config: { layout: { version: 1, items } },
};

let systemActions: string[];
let place: AnalyticsPlaceFacts;
let overview: OverviewFacts;
let fetchMock: ReturnType<typeof vi.fn>;

function stub(): void {
  fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input);
    const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
    if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ systemActions }) });
    if (url === '/api/v1/analytics/place') return ok({ data: place });
    if (url.startsWith('/api/v1/analytics/overview') && (init?.method ?? 'GET') === 'GET') return ok({ data: overview });
    if (url === '/api/v1/analytics/overview') return ok({ data: { pageId: 'page_overview', slug: 'overview' } });
    if (url === '/api/v1/widget-data/batch') {
      const body = JSON.parse(String(init?.body)) as { requests: { instanceId: string }[] };
      const results = Object.fromEntries(
        body.requests.map((request) => [
          request.instanceId,
          {
            ok: true,
            cached: false,
            result:
              request.instanceId === 'visitors'
                ? { shape: 'record', row: { views: 3870, visitors: 1240, formsSent: 23, productViews: 1512, viewsBefore: 3455, visitorsBefore: 1138, formsSentBefore: 18, productViewsBefore: 1326, leftOut: 0 }, columns: [] }
                : request.instanceId === 'hero'
                  ? { shape: 'timeseries', points: [{ t: '2026-11-01T00:00:00.000Z', v: 4 }] }
                  : { shape: 'metric+delta', value: 312, prior: 289 },
          },
        ]),
      );
      return ok({ results });
    }
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${url}` } }));
  });
  vi.stubGlobal('fetch', fetchMock);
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
  await screen.findByTestId('analytics-overview');
  return router;
}

/** The batch's request body, once it was sent. */
async function batch(): Promise<{ requests: { instanceId: string; descriptor: Record<string, unknown> }[]; params: Record<string, unknown> }> {
  await waitFor(() => expect(fetchMock.mock.calls.some((call) => String(call[0]) === '/api/v1/widget-data/batch')).toBe(true));
  const call = fetchMock.mock.calls.find((one) => String(one[0]) === '/api/v1/widget-data/batch')!;
  return JSON.parse(String((call[1] as RequestInit).body)) as never;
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
  place = { zone: 'Europe/London', reach: 'reachable', counting: { on: true, since: Date.UTC(2026, 10, 1) } };
  overview = { connections: [{ id: 'conn_1', name: 'Bakery shop', engine: 'postgres' }], connectionId: 'conn_1', saved: null, board: board as never, heldToRows: false, canSave: false };
  try {
    localStorage.clear();
  } catch {
    // no storage in this environment
  }
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  reset();
});

describe('the Overview', () => {
  it('draws the automatic board with the visitor card, read in one batch with the place’s period', async () => {
    await renderAt('/analytics?period=30d');
    expect(screen.getByRole('button', { name: /Connection/ }).textContent).toContain('Bakery shop · PostgreSQL');
    expect(screen.getByText('An automatic board from your tables')).toBeTruthy();
    // Nobody here may make pages: no "Edit board".
    expect(screen.queryByRole('button', { name: /Edit board/ })).toBeNull();

    const sent = await batch();
    expect(sent.params).toEqual({ period: '30d', compare: 'prior' });
    const tiles = sent.requests.find((request) => request.instanceId === 'visitors')!;
    expect(tiles.descriptor).toMatchObject({ kind: 'visitor-figures', shape: 'record', visitors: { figure: 'tiles', param: 'period', compareParam: 'compare' } });

    // The chips: the monthly line keeps its year, the customers count is all time.
    await waitFor(() => expect(document.querySelectorAll('[data-part="fixed-chip"]')).toHaveLength(2));
    const chips = [...document.querySelectorAll('[data-part="fixed-chip"]')].map((chip) => chip.textContent);
    expect(chips.sort()).toEqual(['All time (fixed)', 'Last 12 months (fixed)']);
    // Two of four figures follow the period: the orders count and the visitor card.
    await waitFor(() => expect(document.querySelector('[data-part="period-applies"]')?.textContent).toBe('Applies to 2 of 4 figures'));
    await waitFor(() => expect(document.querySelector('[data-widget="visitor-tiles"]')).not.toBeNull());
    expect(document.querySelector('[data-part="all-visitors"]')?.getAttribute('href')).toBe('/analytics?period=30d&tab=visitors');
  });

  it('says the day counting started, never four zeros', async () => {
    place = { ...place, counting: { on: true, since: Date.now() } };
    await renderAt('/analytics');
    expect((await screen.findByTestId('analytics-day-one')).textContent).toContain('Counting started today.');
    expect(screen.getByTestId('analytics-day-one').textContent).toContain('Visitors can reach this server');
  });

  it('says counting is off: whom to ask, or the way to turn it on for who looks after privacy', async () => {
    place = { ...place, counting: { on: false, since: null } };
    await renderAt('/analytics');
    const off = await screen.findByTestId('analytics-counting-off');
    expect(off.textContent).toContain('Ask the people who look after privacy to turn it on.');
    expect(off.querySelector('a')).toBeNull();
    const sent = await batch();
    expect(sent.requests.some((request) => request.instanceId === 'visitors')).toBe(false);
    cleanup();
    vi.unstubAllGlobals();

    systemActions = ['analytics.view', 'privacy.manage'];
    await renderAt('/analytics');
    const link = (await screen.findByTestId('analytics-counting-off')).querySelector('a')!;
    expect(link.textContent).toBe('Turn on in Tracking');
    expect(link.getAttribute('href')).toBe('/studio/privacy?tab=counting');
  });

  it('draws no visitor card for who may not see visitors, and says once that rows hold figures back', async () => {
    systemActions = [];
    overview = { ...overview, heldToRows: true };
    await renderAt('/analytics');
    expect(screen.getAllByText('Some figures are hidden because you can read only some rows.')).toHaveLength(1);
    const sent = await batch();
    expect(sent.requests.map((request) => request.instanceId).sort()).toEqual(['hero', 'k1', 'k2']);
  });

  it('saves the Overview as a board on the first edit, with its visitor card, then opens it', async () => {
    overview = { ...overview, canSave: true };
    const router = await renderAt('/analytics');
    expect(screen.getByText('Your first edit saves it as a board')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Edit board/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/overview'));
    const post = fetchMock.mock.calls.find((call) => String(call[0]) === '/api/v1/analytics/overview' && (call[1] as RequestInit | undefined)?.method === 'POST')!;
    const body = JSON.parse(String((post[1] as RequestInit).body)) as { connectionId: string; title: string; layout: { items: LayoutItem[] } };
    expect(body.connectionId).toBe('conn_1');
    expect(body.title).toBe('Overview');
    expect(body.layout.items.map((item) => item.i)).toEqual(['k1', 'k2', 'hero', 'visitors']);
  });

  it('says so when there is no database to draw from', async () => {
    overview = { connections: [], connectionId: null, saved: null, board: null, heldToRows: false, canSave: false };
    vi.stubGlobal('WebSocket', FakeWebSocket);
    stub();
    const queryClient = createQueryClient();
    const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/analytics'] }) });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect((await screen.findByTestId('analytics-overview-empty')).textContent).toContain('No figures to show yet');
  });
});

describe('reading a board’s figures', () => {
  it('tells a figure that follows the period from one with its own window, and counts them', () => {
    expect(items.map((item) => figureWindowOf(item).kind)).toEqual(['follows', 'all-time', 'fixed']);
    expect(figureWindowOf({ config: {} }).kind).toBe('none');
    const withTiles = withVisitorTiles(items, { connectionId: 'conn_1', title: 'Visitors', subtitle: '' });
    expect(withTiles.at(-1)).toMatchObject({ i: 'visitors', widget: 'visitor-tiles', x: 0, y: 9, w: 12 });
    expect(withVisitorTiles(withTiles, { connectionId: 'conn_1', title: 'Visitors', subtitle: '' })).toBe(withTiles);
    expect(appliesOf(withTiles)).toEqual({ n: 2, m: 4 });
    expect(withoutVisitorFigures(withTiles)).toHaveLength(3);
  });
});
