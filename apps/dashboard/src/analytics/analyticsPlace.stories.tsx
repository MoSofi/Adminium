// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's frame: the tab band with the one period control and "Compare with", the period menu and
 * the custom period open (a `play` presses them), and the Visitors tab where nobody can come (no public address,
 * and Adminium Desktop). The Overview with its board and visitor card, the day counting starts, counting off (for a
 * marketer and for who looks after privacy) and figures held back by rows. "Your alerts" over the place, with alerts
 * and with none. Also at a phone's width. Nothing asks a
 * server: each state is written into the page's cache, and the figures' one batch is answered here. Dark and
 * right-to-left come from the Storybook globals and the VRT matrix.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';

import { makeBootstrap } from '../test/fixtures.js';
import {
  alertsQuery,
  boardChangesQuery,
  boardsQuery,
  overviewQuery,
  placeQuery,
  type AnalyticsPlaceFacts,
  type BoardChangeView,
  type BoardSummary,
  type FigureAlert,
  type OverviewFacts,
} from './api.js';
import { analyticsRoutes } from './routes.js';

const FACTS: AnalyticsPlaceFacts = { zone: 'Europe/London', reach: 'reachable', counting: { on: true, since: Date.UTC(2026, 10, 1) } };

const binding = (name: string, more: Record<string, unknown>, fn = 'count', column?: string) => ({
  connectionId: 'conn_1',
  source: { name },
  aggregations: [{ fn, ...(column === undefined ? {} : { column }), alias: 'value' }],
  ...more,
});
const follows = { v: 2, shape: 'metric+delta', window: { column: 'placed_at', last: 30, unit: 'day', param: 'period', compareParam: 'compare' } };

/** The automatic board of a small bakery's shop: four counts, its monthly line and a breakdown. */
const BOARD = {
  v: 1,
  kind: 'dashboard',
  id: 'page_dashboard',
  template: 'page-dashboard',
  title: { key: 'nav.dashboard', fallback: 'Dashboard' },
  source: { connectionId: 'conn_1', table: null },
  nav: { group: 'workspace', icon: 'layout-dashboard', order: 10, slug: 'dashboard' },
  access: { minRole: 'viewer', permissions: [] },
  config: {
    layout: {
      version: 1,
      items: [
        { i: 'orders', widget: 'kpi-stat-card', x: 0, y: 0, w: 3, h: 3, config: { title: 'Orders', binding: binding('orders', follows) } },
        { i: 'revenue', widget: 'kpi-stat-card', x: 3, y: 0, w: 3, h: 3, config: { title: 'Revenue', metricFormat: 'currency', format: { currency: 'GBP' }, binding: binding('orders', follows, 'sum', 'total') } },
        { i: 'customers', widget: 'kpi-stat-card', x: 6, y: 0, w: 3, h: 3, config: { title: 'New customers', binding: binding('customers', { ...follows, window: { ...follows.window, column: 'joined_at' } }) } },
        { i: 'average', widget: 'kpi-stat-card', x: 9, y: 0, w: 3, h: 3, config: { title: 'Average order', metricFormat: 'currency', format: { currency: 'GBP' }, binding: binding('orders', follows, 'avg', 'total') } },
        { i: 'hero', widget: 'chart-line-area', x: 0, y: 3, w: 8, h: 6, config: { title: 'Revenue by month', binding: binding('orders', { shape: 'timeseries', bucket: { column: 'placed_at', unit: 'month' }, window: { column: 'placed_at', last: 12, unit: 'month' } }) } },
        { i: 'products', widget: 'chart-donut', x: 8, y: 3, w: 4, h: 6, config: { title: 'Orders by product', binding: binding('orders', { v: 2, shape: 'categorical', groupBy: ['product'], window: follows.window }) } },
      ],
    },
  },
};

const OVERVIEW: OverviewFacts = { connections: [{ id: 'conn_1', name: 'Bakery shop', engine: 'postgres' }], connectionId: 'conn_1', saved: null, board: BOARD as never, heldToRows: false, canSave: true };

/** The figures of the board above, as its one batch would answer them. */
function answer(instanceId: string): unknown {
  switch (instanceId) {
    case 'visitors':
      return { shape: 'record', row: { views: 3870, visitors: 1240, formsSent: 23, productViews: 1512, viewsBefore: 3455, visitorsBefore: 1138, formsSentBefore: 18, productViewsBefore: 1326, leftOut: 0 }, columns: [] };
    case 'hero':
      return { shape: 'timeseries', points: Array.from({ length: 12 }, (_, n) => ({ t: new Date(Date.UTC(2026, n, 1)).toISOString(), v: 3200 + Math.round(900 * Math.sin(n / 2)) + n * 140 })) };
    case 'products':
      return { shape: 'categorical', items: [{ key: 'sourdough', label: 'Sourdough loaf', value: 38 }, { key: 'bun', label: 'Cardamom bun', value: 27 }, { key: 'rye', label: 'Rye loaf', value: 19 }, { key: 'other', label: 'Other', value: 16 }] };
    case 'revenue':
      return { shape: 'metric+delta', value: 4986, prior: 4492 };
    case 'customers':
      return { shape: 'metric+delta', value: 47, prior: 45 };
    case 'average':
      return { shape: 'metric+delta', value: 15.98, prior: 15.52 };
    default:
      return { shape: 'metric+delta', value: 312, prior: 289 };
  }
}

/** Answers the figures' batch in the story's own window; every other request goes on as it would. */
function answerTheBatch(): void {
  const own = globalThis.fetch as typeof fetch & { answersBatch?: true };
  if (own.answersBatch === true) return;
  const answering = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (!String(input).endsWith('/api/v1/widget-data/batch')) return own(input, init);
      const { requests } = JSON.parse(String(init?.body)) as { requests: { instanceId: string }[] };
      const results = Object.fromEntries(requests.map((request) => [request.instanceId, { ok: true, cached: false, result: answer(request.instanceId) }]));
      return new Response(JSON.stringify({ results }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
    { answersBatch: true as const },
  );
  globalThis.fetch = answering;
}

const NOW = Date.now();
const BOARDS: BoardSummary[] = [
  { pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales', connectionId: 'conn_1', figures: 8, createdAt: NOW - 9 * 86_400_000, updatedAt: NOW - 2 * 3_600_000, editedBy: 'Nadia Brook', place: 'analytics', appKey: null, canEdit: true, canMove: true },
  { pageId: 'page_c', slug: 'christmas-orders', title: 'Christmas orders', connectionId: 'conn_1', figures: 5, createdAt: NOW - 20 * 86_400_000, updatedAt: NOW - 86_400_000, editedBy: 'Owen Reyes', place: null, appKey: null, canEdit: true, canMove: true },
  { pageId: 'page_o', slug: 'overview', title: 'Overview', connectionId: 'conn_1', figures: 6, createdAt: NOW - 8 * 86_400_000, updatedAt: NOW - 8 * 86_400_000, editedBy: 'Nadia Brook', place: 'overview', appKey: null, canEdit: true, canMove: false },
  { pageId: 'page_s', slug: 'shop-dashboard', title: 'Shop dashboard', connectionId: 'conn_1', figures: 4, createdAt: NOW - 40 * 86_400_000, updatedAt: NOW - 40 * 86_400_000, editedBy: null, place: null, appKey: 'shop', canEdit: false, canMove: false },
];
const CHANGES: BoardChangeView[] = [
  { id: 'c3', tool: 'layout', summary: { figures: [{ id: 'a', title: 'Orders' }, { id: 'b', title: 'Revenue' }], fields: ['moved'] }, userId: 'u_o', userName: 'Owen Reyes', createdAt: NOW - 12 * 60_000, undoneAt: 0, undo: 'available' },
  { id: 'c2', tool: 'add_figure', summary: { figures: [{ id: 'm', title: 'Sales by product, this month vs last month' }], fields: ['figure'] }, userId: 'u_n', userName: 'Nadia Brook', createdAt: NOW - 40 * 60_000, undoneAt: 0, undo: 'later' },
  { id: 'c1', tool: 'set_board_period', summary: { figures: [], fields: ['period'], period: '7d' }, userId: 'u_n', userName: 'Nadia Brook', createdAt: NOW - 26 * 3_600_000, undoneAt: 0, undo: 'expired' },
];

const ALERT: FigureAlert = { id: 'a1', title: 'Orders today', connectionId: 'conn_1', crosses: 'below', line: 5, everyMinutes: 15, by: { notice: true, email: true }, pageId: 'page_w', widgetId: 'orders', enabled: true, paused: null, lastFiredAt: null, createdAt: NOW };
const ALERTS: FigureAlert[] = [
  ALERT,
  { ...ALERT, id: 'a2', title: 'Revenue this week', crosses: 'change', line: 20, everyMinutes: 1440, by: { notice: false, email: true }, lastFiredAt: Date.UTC(2026, 11, 10, 3, 30) },
  { ...ALERT, id: 'a3', title: 'Refunds', crosses: 'above', line: 1500, everyMinutes: 60, by: { notice: true, email: false }, enabled: false, paused: 'lost-read', lastFiredAt: Date.UTC(2026, 11, 6, 5, 30) },
];

function Place({
  path,
  facts = FACTS,
  overview = OVERVIEW,
  actions = ['analytics.view', 'privacy.manage'],
  narrow = false,
  boards = BOARDS,
  alerts = ALERTS,
}: {
  path: string;
  facts?: AnalyticsPlaceFacts;
  overview?: OverviewFacts;
  actions?: string[];
  narrow?: boolean;
  boards?: BoardSummary[];
  alerts?: FigureAlert[];
}): ReactNode {
  const [client] = useState(() => {
    answerTheBatch();
    const seeded = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    seeded.setQueryData(['bootstrap'], makeBootstrap({ systemActions: actions as never }));
    seeded.setQueryData(placeQuery().queryKey, facts);
    seeded.setQueryData(overviewQuery(undefined).queryKey, overview);
    seeded.setQueryData(boardsQuery().queryKey, { boards, canCreate: true });
    seeded.setQueryData(alertsQuery().queryKey, alerts);
    for (const board of boards) seeded.setQueryData(boardChangesQuery(board.pageId).queryKey, { revision: 4, changes: CHANGES });
    return seeded;
  });
  const [router] = useState(() => {
    const root = createRootRoute();
    return createRouter({ routeTree: root.addChildren(analyticsRoutes(root)), history: createMemoryHistory({ initialEntries: [path] }) });
  });
  return (
    <QueryClientProvider client={client}>
      <div className={narrow ? 'min-h-[520px] w-[390px] bg-bg leading-[normal]' : 'min-h-[520px] bg-bg leading-[normal]'}>
        <RouterProvider router={router as never} />
      </div>
    </QueryClientProvider>
  );
}

/** Presses the first button whose words start so, once the lazy place has drawn it. */
function press(...labels: string[]) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    for (const label of labels) {
      let found: HTMLElement | undefined;
      for (let tries = 0; tries < 50 && found === undefined; tries += 1) {
        found = [...canvasElement.ownerDocument.querySelectorAll<HTMLElement>('button, [role="menuitemradio"], [role="menuitem"]')].find(
          (one) => one.textContent?.trim().startsWith(label) === true || one.getAttribute('aria-label') === label,
        );
        if (found === undefined) await new Promise((done) => setTimeout(done, 40));
      }
      found?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' }));
      found?.click();
      await new Promise((done) => setTimeout(done, 120));
    }
  };
}

const meta = { title: 'Analytics/Place' };
export default meta;

export const Overview = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics" /> };
export const PeriodMenu = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics" />, play: press('7 days') };
export const CompareMenu = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?period=30d" />, play: press('Compare with') };
export const CustomPeriod = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?period=2026-11-02..2026-11-29" />, play: press('Custom', 'Custom…') };
export const Boards = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=boards" /> };
export const BoardsMenu = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=boards" />, play: press('Weekly sales: more') };
export const BoardsEmpty = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=boards" boards={[]} /> };
export const BoardsHistory = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=boards" />, play: press('Weekly sales: more', 'History') };
export const BoardsNarrow = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=boards" narrow /> };
export const NoReach = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=visitors" facts={{ ...FACTS, reach: 'not-set' }} /> };
export const NoReachMarketer = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=visitors" facts={{ ...FACTS, reach: 'not-set' }} actions={['analytics.view']} /> };
export const Desktop = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?tab=visitors" facts={{ ...FACTS, reach: 'desktop' }} /> };
export const Narrow = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics" narrow /> };
export const OverviewDayOne = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics" facts={{ ...FACTS, counting: { on: true, since: Date.now() } }} /> };
export const OverviewCountingOffMarketer = {
  tags: ['vrt'],
  render: (): ReactNode => <Place path="/analytics" facts={{ ...FACTS, counting: { on: false, since: null } }} actions={['analytics.view']} overview={{ ...OVERVIEW, canSave: false }} />,
};
export const OverviewCountingOff = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics" facts={{ ...FACTS, counting: { on: false, since: null } }} /> };
export const OverviewHeldToRows = {
  tags: ['vrt'],
  render: (): ReactNode => (
    <Place
      path="/analytics"
      facts={{ zone: 'Europe/London', reach: null, counting: null }}
      actions={[]}
      overview={{ ...OVERVIEW, canSave: false, heldToRows: true, board: { ...BOARD, config: { layout: { version: 1, items: BOARD.config.layout.items.filter((item) => item.i === 'customers') } } } as never }}
    />
  ),
};
export const YourAlerts = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?alerts=1" /> };
export const YourAlertsNone = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?alerts=1" alerts={[]} /> };
export const YourAlertsNarrow = { tags: ['vrt'], render: (): ReactNode => <Place path="/analytics?alerts=1" narrow /> };
