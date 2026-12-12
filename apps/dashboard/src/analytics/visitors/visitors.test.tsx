// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Suspense, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bootstrapQuery } from '../../app/bootstrap.js';
import { createQueryClient } from '../../app/query.js';
import { makeBootstrap } from '../../test/fixtures.js';
import { sampleCustom, stateOf } from '../../tracking/trackingSamples.js';
import { queryDescriptorSchema } from '@adminium/engine/config';

import { BREAKDOWN_CARDS, visitorsModel } from './model.js';
import { boardFigureOf, pagesKind, type VisitorsAsk } from './boardFigures.js';
import { periodRanges } from './period.js';
import { sampleVisitors } from './samples.js';
import type { VisitorsData } from './visitorsApi.js';
import VisitorsTab, { visitorsState, whereOptions } from './VisitorsTab.js';
import { VisitorsView, type VisitorsState, type VisitorsViewProps } from './VisitorsView.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RANGE = { from: '2026-12-04', to: '2026-12-10', days: 7 };

function drawIn(node: () => ReactNode, client = createQueryClient()) {
  const root = createRootRoute();
  const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <Suspense fallback={null}>{node()}</Suspense> });
  const privacy = createRoute({ getParentRoute: () => root, path: '/studio/privacy', component: () => <h1>Privacy</h1> });
  const addOn = createRoute({ getParentRoute: () => root, path: '/add-ons/$key/$', component: () => <h1>Add-on page</h1> });
  const router = createRouter({ routeTree: root.addChildren([home, privacy, addOn]), history: createMemoryHistory({ initialEntries: ['/'] }) });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return router;
}

function view(state: VisitorsState, more: Partial<VisitorsViewProps> = {}) {
  const props: VisitorsViewProps = { state, locale: 'en-US', rtl: false, managesPrivacy: true, where: { options: [{ id: null, label: 'Everywhere public' }], value: null, onChange: () => {} }, ...more };
  return drawIn(() => <VisitorsView {...props} />);
}

function ready(prior = true): VisitorsState {
  const { current, prior: before } = sampleVisitors();
  return { kind: 'ready', model: visitorsModel({ data: current, prior: prior ? before : null, range: RANGE }), range: RANGE, compare: prior ? 'prior' : 'none' };
}

describe('the Visitors tab, drawn', () => {
  it('draws the tiles, the sections in their order, and each change', async () => {
    view(ready());
    const tiles = await screen.findAllByTestId(/^visitors-tile-/);
    expect(tiles.map((tile) => tile.dataset['testid'])).toEqual(['visitors-tile-views', 'visitors-tile-visitors', 'visitors-tile-formsSent', 'visitors-tile-counted']);
    expect(within(tiles[0]!).getByText('1,100')).toBeTruthy();
    expect(within(tiles[0]!).getByText('+10%')).toBeTruthy();
    expect(within(tiles[0]!).getByText('vs 1,000 the period before')).toBeTruthy();
    expect(within(tiles[1]!).getByText('About')).toBeTruthy();
    expect(within(tiles[1]!).getByText('vs about 640 the period before')).toBeTruthy();
    expect(within(tiles[2]!).getByText('−20%')).toBeTruthy();
    expect(within(tiles[3]!).getByText('Products: views')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((one) => one.textContent)).toEqual(['What they look at', 'Where they come from', 'Breakdowns']);
    const pages = screen.getByTestId('visitors-pages');
    expect(within(pages).getByText('Spring offer')).toBeTruthy();
    expect(within(pages).getByText('Your site · Marrow Lane')).toBeTruthy();
    expect(within(pages).getByText('new')).toBeTruthy();
    // A count under 3 reads "few", never its number.
    expect(within(screen.getByTestId('visitors-campaigns')).getByText('few')).toBeTruthy();
    expect(screen.getByText('Sources are estimates per network: with several server processes a few visits count as direct.')).toBeTruthy();
    // Language was turned on inside the period: since when, in the one pattern.
    const language = screen.getByTestId('visitors-breakdown-language');
    expect(within(language).getByText('since Dec 6')).toBeTruthy();
    expect(within(language).getByText('Since Dec 6.')).toBeTruthy();
  });

  it('draws no change and no "vs" line with nothing to compare with', async () => {
    view(ready(false));
    await screen.findByTestId('visitors-tile-views');
    expect(screen.queryAllByTestId('visitors-delta')).toHaveLength(0);
    expect(screen.queryByText(/the period before/)).toBeNull();
  });

  it('shows the chart as a table on request, and keeps a table for a screen reader beside the small one', async () => {
    const user = userEvent.setup();
    view(ready());
    const card = await screen.findByTestId('visitors-over-time');
    expect(within(card).getAllByRole('img')[0]!.getAttribute('aria-label')).toBe('Views and visitors per day, Dec 4 to Dec 10: 1,100 views and about 700 visitors.');
    await user.click(within(card).getByRole('button', { name: 'Show as table' }));
    const table = within(card).getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    expect(within(table).getByRole('rowheader', { name: 'Dec 4' })).toBeTruthy();
    expect(within(screen.getByTestId('visitors-products')).getByRole('table')).toBeTruthy();
  });

  it('draws time from right to left in Arabic, with its own digits', async () => {
    view(ready(), { locale: 'ar-EG', rtl: true });
    const card = await screen.findByTestId('visitors-over-time');
    const chart = within(card).getAllByRole('img')[0]!;
    const paths = [...chart.querySelectorAll('path')].map((one) => one.getAttribute('d') ?? '');
    const line = paths.find((d) => !d.includes('Z'))!;
    const xs = [...line.matchAll(/[ML]([\d.]+),/g)].map((m) => Number(m[1]));
    // The first day stands on the right.
    expect(xs[0]).toBeGreaterThan(xs[xs.length - 1]!);
    expect(within(screen.getByTestId('visitors-tile-views')).getByText('١٬١٠٠')).toBeTruthy();
    expect(screen.getByText('Funnels in the Pages add-on ←')).toBeTruthy();
  });

  it('leads to the funnels and to Tracking', async () => {
    const user = userEvent.setup();
    const router = view(ready());
    await user.click(await screen.findByRole('link', { name: 'Funnels in the Pages add-on →' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/add-ons/pages/pages/funnels'));
  });

  it('says what is counted, and lets only who manages privacy go and change it', async () => {
    view(ready(), { managesPrivacy: false });
    const line = await screen.findByTestId('visitors-counted');
    expect(line.textContent).toContain('What is counted: views, visitors, sources, campaigns, country, device, language.');
    expect(within(line).queryByRole('link')).toBeNull();
  });

  it('opens Tracking\'s own list of what is counted, without its controls, for who may not change it', async () => {
    const user = userEvent.setup();
    const tracking = stateOf(sampleCustom().tracking, { editable: false });
    const asked: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
      asked.push(new URL(String(input), 'http://localhost').pathname);
      return Promise.resolve(new Response(JSON.stringify({ data: tracking }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    const client = createQueryClient();
    const props: VisitorsViewProps = { state: ready(), locale: 'en-US', rtl: false, managesPrivacy: false, where: { options: [{ id: null, label: 'Everywhere public' }], value: null, onChange: () => {} } };
    drawIn(() => <VisitorsView {...props} />, client);
    const toggle = await screen.findByRole('button', { name: 'See what is counted' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('visitors-what-is-counted')).toBeNull();
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Hide what is counted');
    const list = await screen.findByTestId('what-is-counted');
    expect(screen.getByTestId('visitors-what-is-counted').id).toBe(toggle.getAttribute('aria-controls'));
    expect(list.textContent).toContain('Ask the people who look after privacy to change this.');
    expect(within(list).queryAllByRole('switch')).toHaveLength(0);
    expect(asked).toEqual(['/api/v1/analytics/tracking']);
    await user.click(toggle);
    expect(screen.queryByTestId('visitors-what-is-counted')).toBeNull();
  });

  it('leads who manages privacy to Tracking instead', async () => {
    view(ready());
    const line = await screen.findByTestId('visitors-counted');
    expect(within(line).getByRole('link', { name: 'See in Tracking' }).getAttribute('href')).toBe('/studio/privacy?tab=tracking');
    expect(within(line).queryByRole('button')).toBeNull();
  });

  it('says why nothing is counted when strangers cannot reach the server', async () => {
    view({ kind: 'no-reach', reach: 'private-network' });
    expect(await screen.findByText('Visitors can’t reach this server yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Can visitors reach your public pages?' })).toBeTruthy();
    cleanup();
    view({ kind: 'no-reach', reach: 'private-network' }, { managesPrivacy: false });
    await screen.findByText('Visitors can’t reach this server yet');
    expect(screen.queryByRole('link', { name: 'Can visitors reach your public pages?' })).toBeNull();
    cleanup();
    view({ kind: 'no-reach', reach: 'desktop' });
    expect(await screen.findByText('This computer doesn’t serve public pages')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'How to move to a server' }).getAttribute('href')).toBe('https://docs.adminium.dev/self-hosting/');
  });

  it('folds the breakdowns after the first behind one button on a narrow screen', async () => {
    const user = userEvent.setup();
    view(ready());
    const more = await screen.findByTestId('visitors-more-breakdowns');
    expect(more.textContent).toContain('Device, Language, Browser, System');
    expect(screen.getByTestId('visitors-breakdown-device').parentElement!.className).toContain('@max-3xl:hidden');
    await user.click(more);
    expect(screen.getByTestId('visitors-breakdown-device').parentElement!.className).not.toContain('@max-3xl:hidden');
  });
});

describe('what the tab decides to show', () => {
  const ranges = periodRanges('7d', 'prior', new Date(2026, 11, 10, 12));
  const ok = (data: VisitorsData) => ({ data, isError: false });
  const empty = (data: VisitorsData): VisitorsData => ({ ...data, totals: [], series: [], tops: [], breakdowns: [], visitors: [], history: [] });

  it('says why nothing is counted only when nothing was', () => {
    const { current, prior } = sampleVisitors();
    const state = (data: VisitorsData) => visitorsState({ everywhere: ok(data), current: ok(data), prior: ok(prior), ranges, compare: 'prior', retry: () => {} }).kind;
    expect(state(current)).toBe('ready');
    expect(state({ ...empty(current), reach: 'dot-local' })).toBe('no-reach');
    // Counted before it lost its address: the counts still show.
    expect(state({ ...current, reach: 'dot-local' })).toBe('ready');
    // A desktop is never reached, whatever it holds.
    expect(state({ ...current, reach: 'desktop' })).toBe('no-reach');
    expect(state({ ...empty(current), reach: 'not-https' })).toBe('ready');
    expect(state({ ...empty(current), measures: current.measures.map((one) => ({ ...one, on: false })) })).toBe('off');
    expect(visitorsState({ everywhere: ok(current), current: { data: undefined, isError: true }, prior: null, ranges, compare: 'none', retry: () => {} }).kind).toBe('error');
    expect(visitorsState({ everywhere: ok(current), current: ok(current), prior: { data: undefined, isError: false }, ranges, compare: 'prior', retry: () => {} }).kind).toBe('loading');
  });

  it('offers everywhere public, then each counted place by its name', () => {
    const { current } = sampleVisitors();
    expect(whereOptions(current).map((one) => one.label)).toEqual(['Everywhere public', 'Landing pages', 'Marrow Lane', 'Bakery shop']);
  });
});

describe('a Visitors figure on a board', () => {
  it('reads as a board figure: the board\'s period, one kind per top list, the place it was narrowed to', () => {
    const words = { title: 'Sources', sub: 'Views by the site they came from' };
    const asks: VisitorsAsk[] = [{ figure: 'series' }, { figure: 'tops', kind: 'row-view' }, { figure: 'tops', kind: 'app-screen' }, ...BREAKDOWN_CARDS.flatMap((card): VisitorsAsk[] => (card.dim === null ? [] : [{ figure: 'breakdown', dim: card.dim }])), { figure: 'breakdown', dim: 'utm_campaign' }];
    for (const ask of asks) {
      const figure = boardFigureOf(ask, words, null);
      const binding = queryDescriptorSchema.parse(figure.config['binding']);
      expect(binding).toMatchObject({ kind: 'visitor-figures', connectionId: '', shape: ask.figure === 'series' ? 'timeseries' : 'categorical', visitors: { figure: ask.figure, param: 'period', compareParam: 'compare' } });
      expect(figure.widget).toBe(ask.figure === 'series' ? 'chart-line-area' : 'chart-bar');
    }
    expect(boardFigureOf({ figure: 'tops', kind: 'page' }, words, 'shop').config['binding']).toMatchObject({ visitors: { figure: 'tops', kinds: ['page'], top: 10, installId: 'shop' } });
    expect(boardFigureOf({ figure: 'breakdown', dim: 'country' }, words, null).config['binding']).toMatchObject({ visitors: { dim: 'country', top: 10 } });
    expect(boardFigureOf({ figure: 'series' }, words, null).config['binding']).not.toHaveProperty('visitors.kinds');
    const row = (views: number, site: boolean) => ({ key: String(views), name: 'p', where: site ? { kind: 'site' as const, site: null } : { kind: 'landing' as const }, views, share: 1, change: null });
    expect(pagesKind([row(5, true), row(3, false)])).toBe('site-page');
    expect(pagesKind([row(2, true), row(3, false)])).toBe('page');
  });

  it('puts "Add to a board" first in a card\'s ⋯, and adds the card\'s figure to the board chosen', async () => {
    const user = userEvent.setup();
    const posted: { url: string; body: unknown }[] = [];
    const boards = {
      boards: [{ pageId: 'page_w', slug: 'weekly', title: 'Weekly', connectionId: null, figures: 2, createdAt: 0, updatedAt: 0, editedBy: null, place: 'analytics', appKey: null, canEdit: true, canMove: true }],
      canCreate: false,
    };
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (init?.body !== undefined) posted.push({ url, body: JSON.parse(String(init.body)) });
      const data = url === '/api/v1/analytics/boards' ? boards : { pageId: 'page_w', slug: 'weekly', instanceId: 'f-1' };
      return Promise.resolve(new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    const client = createQueryClient();
    const where = { options: [{ id: null, label: 'Everywhere public' }, { id: 'shop', label: 'Bakery shop' }], value: 'shop', onChange: () => {} };
    drawIn(() => <VisitorsView state={ready()} locale="en-US" rtl={false} managesPrivacy where={where} />, client);
    await user.click(await screen.findByRole('button', { name: 'Sources: more' }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Add to a board', 'Download CSV']);
    await user.click(items[0]!);
    const dialog = await screen.findByTestId('add-to-board');
    await user.click(await within(dialog).findByRole('radio', { name: /Weekly/ }));
    await user.click(within(dialog).getByRole('button', { name: /Add to board/ }));
    await waitFor(() => expect(posted.map((one) => one.url)).toContain('/api/v1/analytics/boards/page_w/figures'));
    expect(posted.find((one) => one.url.endsWith('/figures'))!.body).toMatchObject({
      title: 'Sources',
      widget: 'chart-bar',
      config: { binding: { kind: 'visitor-figures', shape: 'categorical', visitors: { figure: 'breakdown', dim: 'source', installId: 'shop' } } },
    });
  });
});

describe('the tab, reading the server', () => {
  it('reads the period and the one before it, and narrows to one place', async () => {
    const { current, prior } = sampleVisitors();
    const asked: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      asked.push(url.search);
      const data = url.searchParams.get('to') === current.to ? current : prior;
      return Promise.resolve(new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 12));
    const client = createQueryClient();
    client.setQueryData(bootstrapQuery().queryKey, makeBootstrap({ systemActions: [] }));
    try {
      drawIn(() => <VisitorsTab period="7d" compare="prior" />, client);
      expect(await screen.findByTestId('visitors-tile-views')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
    expect(asked).toContain('?from=2026-12-04&to=2026-12-10&top=50');
    expect(asked).toContain('?from=2026-11-27&to=2026-12-03&top=50');
    // Without the privacy grant, nothing leads to Tracking.
    expect(within(screen.getByTestId('visitors-counted')).queryByRole('link')).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('visitors-where'));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Bakery shop' }));
    await waitFor(() => expect(asked).toContain('?from=2026-12-04&to=2026-12-10&top=50&installId=shop'));
  });
});
