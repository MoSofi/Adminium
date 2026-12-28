// SPDX-License-Identifier: MIT
/**
 * PageRenderer integration: mounts the real router at /p/customers with a
 * mocked page-crud envelope and a registered test template, exercising the
 * full glue end-to-end — envelope fetch + validation → template registry →
 * CrudApi list → rows; mutate WidgetEvent → CRUD call → undo toast → undo
 * POST; record-open → hrefForRecord navigation. Plus the never-crash cards:
 * unknown template, config too new, and the page-scoped forbidden state.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { crudListQuery } from '../api/crud.js';
import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { jsonResponse, makeBootstrap, makeCrudEnvelope, makeDashboardEnvelope } from '../test/fixtures.js';
import { registerPageTemplate, type PageTemplateProps } from './templates.js';
import { withAppPageNotice } from './appPageNotice.js';
import { SAMPLE_BANNER_FRAME } from '../studio/apps/sampleBannerFrame.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

/**
 * Minimal stand-in for the page-crud template: lists rows through the CrudApi
 * adapter, emits a mutate WidgetEvent from its New button and a record-open
 * event on row click — exactly the host-facing surface defines.
 */
function TestCrudTemplate({ page, adapters, recordId }: PageTemplateProps) {
  const crud = adapters.crud;
  if (crud === null) throw new Error('page-crud requires a bound source');
  const list = useQuery(crudListQuery(crud));
  return (
    <div>
      <h2>{page.title.fallback} · page-crud</h2>
      {recordId !== undefined ? <p>Record detail {recordId}</p> : null}
      <button
        type="button"
        onClick={() =>
          adapters.onEvent({
            type: 'mutate',
            intent: 'insert',
            table: crud.table,
            values: { name: 'Acme' },
          })
        }
      >
        New row
      </button>
      <ul>
        {(list.data?.data ?? []).map((row) => (
          <li key={String(row['id'])}>
            <button
              type="button"
              onClick={() =>
                adapters.onEvent({ type: 'record-open', table: crud.table, recordId: row['id'] as number })
              }
            >
              {String(row['name'])}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Fixture {
  pageReply?: () => Response;
  /** The Overview page's envelope (default: two KPI cards, no day control). */
  dashboardReply?: () => Response;
  batchReply?: () => Response;
  /** Rows the stubbed CrudApi list returns (default: one Northwind row). */
  rows?: Record<string, unknown>[];
  /** The `customers` nav item's owning-connection currency. */
  currency?: string | null;
  /** The installed app the `customers` page belongs to. */
  appKey?: string;
  /** The installed add-on whose generated page `customers` is (an add-on's page names no app). */
  addOnKey?: string;
  /** The session's system actions (absent: the fixture's roles decide). */
  systemActions?: string[];
  /** Whether that app's sample data is loaded. */
  sampleLoaded?: boolean;
  /** Holds the app's sample-data answer until it settles. */
  sampleHeld?: Promise<void>;
  /** Trial mode, and what its size caps last measured. */
  trial?: { readings: { connectionId: string; usedBytes: number; limitBytes: number; measuredAt: string; held: boolean }[] };
}

function stubFetch(fixture: Fixture = {}) {
  let rows: Record<string, unknown>[] = fixture.rows ?? [{ id: 1, name: 'Northwind' }];
  const fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.startsWith('/api/v1/bootstrap')) {
      const bootstrap = makeBootstrap();
      if (fixture.currency !== undefined) {
        const item = bootstrap.nav.groups[0]?.items[0];
        if (item !== undefined) item.currency = fixture.currency;
      }
      if (fixture.appKey !== undefined) {
        const item = bootstrap.nav.groups[0]?.items[0];
        if (item !== undefined) item.appKey = fixture.appKey;
      }
      if (fixture.addOnKey !== undefined) {
        const item = bootstrap.nav.groups[0]?.items[0];
        if (item !== undefined) Object.assign(item, { addOnKey: fixture.addOnKey, appKey: null });
      }
      if (fixture.systemActions !== undefined) {
        bootstrap.systemActions = fixture.systemActions as NonNullable<typeof bootstrap.systemActions>;
      }
      bootstrap.nav.groups[0]?.items.push({
        pageId: 'page_overview',
        slug: 'overview',
        labelKey: 'nav.overview',
        fallback: 'Overview',
        icon: 'layout-dashboard',
        order: 3,
      });
      return Promise.resolve(jsonResponse(200, { data: bootstrap }));
    }
    if (url.startsWith('/api/v1/pages/page_customers')) {
      return Promise.resolve(
        fixture.pageReply?.() ?? jsonResponse(200, { data: makeCrudEnvelope() }),
      );
    }
    if (url === '/api/v1/add-ons/inventory/sample-data') {
      return Promise.resolve(jsonResponse(200, { offered: true, loaded: fixture.sampleLoaded ?? false, total: 12, addedAt: Date.UTC(2026, 8, 22), tables: [{ ref: 'items', count: 12 }], available: null }));
    }
    if (url === '/api/v1/add-ons/inventory/sample-data/remove-plan') {
      return Promise.resolve(jsonResponse(200, { tables: [{ ref: 'items', count: 12 }], kept: [], changed: [], total: 12 }));
    }
    if (url === '/api/v1/apps/pos/sample-data') {
      return (fixture.sampleHeld ?? Promise.resolve()).then(() =>
        jsonResponse(200, {
          offered: true,
          loaded: fixture.sampleLoaded ?? false,
          total: 31,
          addedAt: Date.UTC(2026, 8, 22),
          tables: [{ ref: 'customers', count: 31 }],
          available: null,
        }),
      );
    }
    if (url === '/api/v1/apps/pos/sample-data/remove-plan') {
      return Promise.resolve(jsonResponse(200, { tables: [{ ref: 'customers', count: 31 }], kept: [], changed: [], total: 31 }));
    }
    if (url === '/api/v1/apps/pos/overview') {
      return Promise.resolve(
        jsonResponse(200, {
          key: 'pos',
          connection: { id: 'conn_1', name: 'Practice', engine: 'postgres' },
          tables: [{ ref: 'customers', table: 'customers', state: 'created', role: 'app', rows: 31 }],
          activity: [],
        }),
      );
    }
    if (url === '/api/v1/system/info' && fixture.trial !== undefined) {
      return Promise.resolve(jsonResponse(200, { trial: { on: true, endsAt: '2099-12-01T00:00:00Z', daysLeft: 9, upgradeUrl: null } }));
    }
    if (url === '/api/v1/system/size-caps') {
      return Promise.resolve(jsonResponse(200, { data: fixture.trial?.readings ?? [], storage: null }));
    }
    if (url.startsWith('/api/v1/pages/page_overview')) {
      return Promise.resolve(fixture.dashboardReply?.() ?? jsonResponse(200, { data: makeDashboardEnvelope() }));
    }
    if (url === '/api/v1/widget-data/batch' && method === 'POST') {
      return Promise.resolve(
        fixture.batchReply?.() ??
          jsonResponse(200, {
            results: { w1: { ok: true, result: { value: 42 }, cached: false } },
          }),
      );
    }
    if (url.startsWith('/api/v1/data/conn_1/public.customers') && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: rows }));
    }
    if (url === '/api/v1/data/conn_1/public.customers' && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as { values: Record<string, unknown> };
      rows = [...rows, { id: 2, name: String(body.values['name']) }];
      return Promise.resolve(jsonResponse(201, { data: rows[1], undoToken: 'tok_undo_9' }));
    }
    if (url === '/api/v1/data/undo/tok_undo_9' && method === 'POST') {
      rows = rows.filter((row) => row.id !== 2);
      return Promise.resolve(jsonResponse(200, { restoredIds: [2] }));
    }
    return Promise.resolve(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_t' } }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function renderAt(path: string, fixture: Fixture = {}) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const fetchMock = stubFetch(fixture);
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, {
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, fetchMock, queryClient };
}

const unregisterFns: Array<() => void> = [];

afterEach(() => {
  for (const unregister of unregisterFns.splice(0)) unregister();
  vi.unstubAllGlobals();
});

describe('PageRenderer end-to-end (/p/customers, page-crud)', () => {
  it('envelope → template mount → CrudApi list → rows render', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const { fetchMock } = await renderAt('/p/customers');

    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Customers · page-crud' })).toBeDefined();

    // Loader primed ['page', page_customers]: exactly one pages fetch.
    const pageCalls = fetchMock.mock.calls.filter((call) => String(call[0]).startsWith('/api/v1/pages/'));
    expect(pageCalls).toHaveLength(1);
  });

  it('mutate WidgetEvent → create + undo toast → Undo calls the undo endpoint', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const user = userEvent.setup();
    const { fetchMock } = await renderAt('/p/customers');
    await screen.findByText('Northwind');

    await user.click(screen.getByRole('button', { name: 'New row' }));

    // Undo-first mutation: success toast with an Undo action.
    expect(await screen.findByText('Record created')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => {
      const undoCalls = fetchMock.mock.calls.filter((call) =>
        String(call[0]).includes('/api/v1/data/undo/tok_undo_9'),
      );
      expect(undoCalls).toHaveLength(1);
    });
    expect(await screen.findByText('Change undone')).toBeDefined();
  });

  it('record-open WidgetEvent navigates to hrefForRecord', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const user = userEvent.setup();
    const { router } = await renderAt('/p/customers');

    await user.click(await screen.findByRole('button', { name: 'Northwind' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/p/customers/r/1');
    });
    // The record child route re-mounts the template with recordId.
    expect(await screen.findByText('Record detail 1')).toBeDefined();
  });
});

describe('built-in page-crud binding (real template, no registration)', () => {
  it('mounts @adminium/widgets PageCrud and lists rows through the CrudApi', async () => {
    await renderAt('/p/customers');
    // The real template's data-grid renders the fixture row via api.list.
    expect(await screen.findByText('Northwind')).toBeDefined();
    // Header CTA uses DB framing — proves the real PageCrud mounted.
    expect(screen.getByRole('button', { name: /New row/ })).toBeDefined();
  });

  it('renders the page\u2019s own button label over the DB framing', async () => {
    // The stored `config.labels` block the Studio page editor writes. "New row"
    // is right for a table nobody has named and wrong on a page called
    // Invoices, so the override has to reach the button — both places it is
    // drawn, since the empty state repeats the same action.
    await renderAt('/p/customers', {
      pageReply: () =>
        jsonResponse(200, {
          data: makeCrudEnvelope({
            config: { ...makeCrudEnvelope().config, labels: { newRow: 'Add invoice' } },
          }),
        }),
    });

    expect(await screen.findByRole('button', { name: 'Add invoice' })).toBeDefined();
    expect(screen.queryByRole('button', { name: /New row/ })).toBeNull();
  });

  /**
   * Every money cell in the product has rendered USD since the feature shipped
   * — `formatMoney` falls back to it, the column spec's own `currency` is
   * populated by nothing, and the `currency` prop `PageCrud` already accepted
   * had no caller. The connection's own currency now rides the bootstrap nav
   * item and `PageRenderer` hands it down.
   */
  const moneyEnvelope = () =>
    makeCrudEnvelope({
      config: {
        columns: [
          { name: 'id', label: 'ID', logicalType: 'integer', primaryKey: true, mono: true },
          { name: 'mrr', label: 'MRR', logicalType: 'decimal', semantic: 'money' },
        ],
      },
    });

  it("formats money in the connection's own currency", async () => {
    await renderAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: moneyEnvelope() }),
      rows: [{ id: 1, mrr: '1234.50' }],
      currency: 'EUR',
    });
    expect(await screen.findByText('€1,234.50')).toBeDefined();
  });

  it('is the plain number when the connection sets none, never a guessed dollar (walk fix E3)', async () => {
    await renderAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: moneyEnvelope() }),
      rows: [{ id: 1, mrr: '1234.50' }],
      currency: null,
    });
    expect(await screen.findByText('1,234.50')).toBeDefined();
    expect(screen.queryByText('$1,234.50')).toBeNull();
  });

  it("reads a row in its own currency column's currency over the connection's", async () => {
    await renderAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: moneyEnvelope() }),
      rows: [{ id: 1, mrr: '1234.50', currency: 'GBP' }],
      currency: 'EUR',
    });
    expect(await screen.findByText('£1,234.50')).toBeDefined();
  });

  it('keeps the translated default when the stored label is unusable', async () => {
    // Never-crash + no nameless button: a block this build cannot read degrades
    // to the template's own string rather than to an empty CTA.
    await renderAt('/p/customers', {
      pageReply: () =>
        jsonResponse(200, {
          data: makeCrudEnvelope({
            config: { ...makeCrudEnvelope().config, labels: { newRow: '   ' } },
          }),
        }),
    });

    expect(await screen.findByRole('button', { name: /New row/ })).toBeDefined();
  });
});

describe('built-in page-dashboard binding (real template, no registration)', () => {
  it('mounts PageDashboard: ONE deduped batch POST, fan-out feeds both hosts', async () => {
    const { fetchMock } = await renderAt('/p/overview');

    // Both kpi-stat-card instances share one descriptor → one wire item,
    // fan-out hands w2 the same payload (value 42 rendered twice).
    const values = await screen.findAllByText('42');
    expect(values).toHaveLength(2);

    const batchCalls = fetchMock.mock.calls.filter((call) => String(call[0]) === '/api/v1/widget-data/batch');
    expect(batchCalls).toHaveLength(1);
    const body = JSON.parse(String((batchCalls[0]?.[1] as RequestInit).body)) as { requests: unknown[] };
    expect(body.requests).toHaveLength(1); // deduped
  });

  it('reads a page with the day control for its day: today first, then the one picked', async () => {
    const envelope = makeDashboardEnvelope();
    const layout = envelope.config['layout'] as Record<string, unknown>;
    const withDay = { ...envelope, config: { ...envelope.config, layout: { ...layout, toolbar: { day: true } } } };
    const { fetchMock } = await renderAt('/p/overview', { dashboardReply: () => jsonResponse(200, { data: withDay }) });
    await screen.findAllByText('42');
    const days = () =>
      fetchMock.mock.calls
        .filter((call) => String(call[0]) === '/api/v1/widget-data/batch')
        .map((call) => (JSON.parse(String((call[1] as RequestInit).body)) as { params?: { day?: string } }).params?.day);
    // The host fetches the cards, so the day has to reach the host: "Today" is the venue's day, not the last 24 hours.
    expect(days()).toEqual(['today']);
    await userEvent.click(screen.getByRole('radio', { name: 'Yesterday' }));
    await waitFor(() => expect(days().at(-1)).toBe('yesterday'));
  });

  it('maps a whole-batch failure to per-widget error cards — page and shell stay up', async () => {
    await renderAt('/p/overview', {
      batchReply: () =>
        // 4xx: not retried by the query client → immediate error states.
        jsonResponse(400, { error: { code: 'INVALID_DESCRIPTOR', message: 'boom', requestId: 'req_b' } }),
    });

    // Per-widget error states with Retry, never a page crash.
    const retries = await screen.findAllByRole('button', { name: /Retry/ });
    expect(retries.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeDefined();
  });
});

/**
 * The page gutter. PageRenderer wraps every template in ONE `PageSurface` built
 * from `surfaceDefaults`, so the padding of `/p/<slug>` is decided in one table
 * rather than by whichever binding was edited last. Before this, `page-crud`
 * carried the gutter and ten other templates carried none.
 */
describe('page gutter', () => {
  async function surfaceAt(path: string, fixture: Fixture = {}) {
    await renderAt(path, fixture);
    // Wait for the template itself — the skeleton renders a surface too, and
    // asserting on that one would prove nothing about the loaded page.
    await screen.findByRole('heading', { name: 'Customers · page-crud' });
    const surface = document.querySelector('[data-part="page-surface"]');
    if (surface === null) throw new Error('no page surface rendered');
    return surface as HTMLElement;
  }

  it('gives a template with no stored override its own default', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const surface = await surfaceAt('/p/customers');
    expect(surface.getAttribute('data-padding')).toBe('standard');
    expect(surface.className).toContain('max-w-wide');
  });

  it('lets a stored `padding` override the template default', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const surface = await surfaceAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: makeCrudEnvelope({ padding: 'none' }) }),
    });
    expect(surface.getAttribute('data-padding')).toBe('none');
    expect(surface.className).not.toContain('p-[var(--main-pad)]');
  });

  it('renders a stored custom pair as inline padding', async () => {
    unregisterFns.push(registerPageTemplate('page-crud', TestCrudTemplate));
    const surface = await surfaceAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: makeCrudEnvelope({ padding: { x: 40, y: 12 } }) }),
    });
    expect(surface.style.getPropertyValue('--adm-page-pad')).toBe('12px 40px');
    expect(surface.className).toContain('p-[var(--adm-page-pad)]');
  });
});

describe('never-crash cards', () => {
  it('renders the unknown-template card for unrecognized template ids', async () => {
    await renderAt('/p/customers', {
      pageReply: () =>
        jsonResponse(200, { data: makeCrudEnvelope({ template: 'page-from-the-future' }) }),
    });
    expect(await screen.findByText('Unknown page template')).toBeDefined();
    expect(screen.getByText('page-from-the-future')).toBeDefined();
  });

  it('renders the config-too-new card for documents newer than this build', async () => {
    await renderAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: { ...makeCrudEnvelope(), v: 99 } }),
    });
    expect(await screen.findByText('This page needs a newer Adminium')).toBeDefined();
  });

  it('renders the invalid-config card when the envelope fails validation', async () => {
    await renderAt('/p/customers', {
      pageReply: () => jsonResponse(200, { data: { ...makeCrudEnvelope(), template: 'NOT KEBAB' } }),
    });
    expect(await screen.findByText('This page’s configuration is invalid')).toBeDefined();
  });

  it('renders the forbidden system state inside the outlet on a pages 403', async () => {
    await renderAt('/p/customers', {
      pageReply: () =>
        jsonResponse(403, {
          error: { code: 'PAGE_FORBIDDEN', message: 'no grant', requestId: 'req_403' },
        }),
    });
    expect(await screen.findByText('You don’t have access')).toBeDefined();
    // Shell + nav stay usable (page-scoped state).
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeDefined();
  });
});

// The built-in templates carry the notice, so these mount the real page-crud.
describe('an app’s page with its sample data loaded', () => {
  const sampleCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
    fetchMock.mock.calls.filter((call) => String(call[0]).includes('/sample-data'));

  it('is known before the page draws, so the cards under it never move', async () => {
    let release = (): void => undefined;
    const sampleHeld = new Promise<void>((resolve) => {
      release = resolve;
    });
    // What held the banner's place each time the page changed, and where it stood when the rows first showed.
    const boxes = new Set<Element>();
    let atFirstRows: Element | null | undefined;
    const observer = new MutationObserver(() => {
      const box = document.querySelector('[data-testid="app-sample-banner"], [data-testid="app-sample-banner-slot"]');
      if (box !== null) boxes.add(box);
      const rows = screen.queryByText('Northwind');
      if (rows !== null && atFirstRows === undefined) {
        atFirstRows = box !== null && (box.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? box : null;
      }
    });
    // happy-dom holds an observer's callback by a weak reference alone: a garbage collection in the middle of the
    // test would silence it for good, and no wait brings it back. What it makes here is held as long as the page is.
    const Weak = globalThis.WeakRef;
    vi.stubGlobal('WeakRef', class<T> { constructor(private readonly held: T) {} deref = (): T => this.held; });
    observer.observe(document.body, { childList: true, subtree: true });
    vi.stubGlobal('WeakRef', Weak);
    try {
      const { fetchMock } = await renderAt('/p/customers', { appKey: 'pos', sampleLoaded: true, systemActions: ['manifests.manage'], sampleHeld });
      // Asked beside the page document, not after the page has drawn.
      await waitFor(() => expect(sampleCalls(fetchMock)).toHaveLength(1));
      await waitFor(() => expect(fetchMock.mock.calls.some((call) => String(call[0]).startsWith('/api/v1/pages/page_customers'))).toBe(true));
      // While the answer is out, the template has not drawn: nothing it would then have to move for.
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(screen.queryByText('Northwind')).toBeNull();
      expect(fetchMock.mock.calls.some((call) => String(call[0]).startsWith('/api/v1/data/'))).toBe(false);
      release();
      // Recorded here too: the observer's last call may not have run yet on a loaded machine.
      boxes.add(await screen.findByTestId('app-sample-banner'));
      expect(await screen.findByText('Northwind')).toBeDefined();
      // The banner, or the slot keeping its place, already stood above the rows when they first showed.
      // The observer may still be on its way on a loaded machine: waited for, then judged.
      await waitFor(() => expect(atFirstRows).toBeDefined());
      expect(atFirstRows).not.toBeNull();
      // The banner's code and words were still on their way when the rows showed (this is the file's first
      // test to draw the banner), so its slot held the place; every box that did is the banner's own frame.
      expect([...boxes].map((box) => box.getAttribute('data-testid'))).toEqual(['app-sample-banner-slot', 'app-sample-banner']);
      for (const box of boxes) expect(box.className).toBe(SAMPLE_BANNER_FRAME);
      // One read: the banner mounts with the loader's answer instead of asking again.
      expect(sampleCalls(fetchMock)).toHaveLength(1);
    } finally {
      observer.disconnect();
    }
  });

  it('says so to whoever manages apps, and Remove it opens the removal', async () => {
    await renderAt('/p/customers', { appKey: 'pos', sampleLoaded: true, systemActions: ['manifests.manage'] });
    const banner = await screen.findByTestId('app-sample-banner');
    expect(banner.textContent).toContain('Sample data is loaded');
    await userEvent.click(screen.getByRole('button', { name: 'Remove it' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByTestId('sample-remove-tables')).toBeDefined();
  });

  it('wraps each template once, so a page never remounts for it', () => {
    expect(withAppPageNotice(TestCrudTemplate)).toBe(withAppPageNotice(TestCrudTemplate));
  });

  it('asks nothing for someone who cannot manage apps', async () => {
    const { fetchMock } = await renderAt('/p/customers', { appKey: 'pos', sampleLoaded: true, systemActions: [] });
    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(screen.queryByTestId('app-sample-banner')).toBeNull();
    expect(sampleCalls(fetchMock)).toHaveLength(0);
  });

  it('asks nothing on a page no app owns, and shows nothing once it is gone', async () => {
    const { fetchMock } = await renderAt('/p/customers', { systemActions: ['manifests.manage'] });
    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(sampleCalls(fetchMock)).toHaveLength(0);
    cleanup();
    const second = await renderAt('/p/customers', { appKey: 'pos', sampleLoaded: false, systemActions: ['manifests.manage'] });
    expect(await screen.findByText('Northwind')).toBeDefined();
    await waitFor(() => expect(sampleCalls(second.fetchMock)).toHaveLength(1));
    expect(screen.queryByTestId('app-sample-banner')).toBeNull();
  });
});

describe('an add-on’s generated page with its sample data loaded', () => {
  const asked = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map((call) => String(call[0])).filter((url) => url.includes('/sample-data') || url.endsWith('/overview'));

  it('shows the notice to whoever manages add-ons, and asks the add-on’s route — never the app’s', async () => {
    const { fetchMock } = await renderAt('/p/customers', { addOnKey: 'inventory', sampleLoaded: true, systemActions: ['manifests.manage'] });
    const banner = await screen.findByTestId('app-sample-banner');
    expect(banner.textContent).toContain('Sample data is loaded');
    await userEvent.click(screen.getByRole('button', { name: 'Remove it' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByTestId('sample-remove-tables')).toBeDefined();
    // The status and the removal plan are the add-on's own; nothing is asked of an app of that name, nor of an app's overview.
    expect([...new Set(asked(fetchMock))].sort()).toEqual(['/api/v1/add-ons/inventory/sample-data', '/api/v1/add-ons/inventory/sample-data/remove-plan']);
  });

  it('shows nobody else the notice, and asks nothing for them', async () => {
    const { fetchMock } = await renderAt('/p/customers', { addOnKey: 'inventory', sampleLoaded: true, systemActions: [] });
    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(screen.queryByTestId('app-sample-banner')).toBeNull();
    expect(asked(fetchMock)).toEqual([]);
  });

  it('a page of neither an app nor an add-on shows none', async () => {
    const { fetchMock } = await renderAt('/p/customers', { systemActions: ['manifests.manage'] });
    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(screen.queryByTestId('app-sample-banner')).toBeNull();
    expect(asked(fetchMock)).toEqual([]);
  });
});

// The trial's size cap: the notice on every page of a held database.
describe('a page of a trial database over its size cap', () => {
  const MB = 1024 * 1024;
  const reading = (connectionId: string, held: boolean) => ({ connectionId, usedBytes: 512 * MB, limitBytes: 500 * MB, measuredAt: '2026-11-12T10:00:00Z', held });
  const sizeCalls = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter((call) => String(call[0]).includes('/size-caps'));

  it('says the database is over the limit and read-only, with how full it is', async () => {
    await renderAt('/p/customers', { trial: { readings: [reading('conn_1', true)] } });
    const notice = await screen.findByTestId('size-cap-notice');
    expect(notice.getAttribute('role')).toBe('status');
    expect(notice.textContent).toContain('This database is over the trial’s 500 MB limit, so it is read-only. Delete some rows to continue.');
    expect(notice.textContent).toContain('512 / 500 MB');
    expect(within(notice).getByTitle('500 MB limit')).toBeDefined();
    // The page itself still renders below it.
    expect(await screen.findByText('Northwind')).toBeDefined();
  });

  it('keeps New row on the page, locked with the reason, and says Read-only by the title', async () => {
    await renderAt('/p/customers', { trial: { readings: [reading('conn_1', true)] } });
    await screen.findByTestId('size-cap-notice');
    const add = await screen.findByRole('button', { name: /New row/ });
    await waitFor(() => expect(add.getAttribute('aria-disabled')).toBe('true'));
    act(() => add.focus());
    expect((await screen.findAllByText('Read-only: the database is over the trial’s limit')).length).toBeGreaterThan(0);
    const chip = await screen.findByTestId('size-cap-read-only');
    expect(chip.textContent).toBe('Read-only');
    expect(chip.closest('[data-part="topbar-title-adornment"]')).not.toBeNull();
  });

  it('shows nothing for a database that is not held, or another database', async () => {
    const { fetchMock } = await renderAt('/p/customers', { trial: { readings: [reading('conn_1', false), reading('conn_2', true)] } });
    expect(await screen.findByText('Northwind')).toBeDefined();
    await waitFor(() => expect(sizeCalls(fetchMock).length).toBeGreaterThan(0));
    expect(screen.queryByTestId('size-cap-notice')).toBeNull();
    expect(screen.queryByTestId('size-cap-read-only')).toBeNull();
    expect(screen.getByRole('button', { name: /New row/ }).getAttribute('aria-disabled')).toBeNull();
  });

  it('asks nothing outside trial mode', async () => {
    const { fetchMock } = await renderAt('/p/customers');
    expect(await screen.findByText('Northwind')).toBeDefined();
    expect(sizeCalls(fetchMock)).toHaveLength(0);
    expect(screen.queryByTestId('size-cap-notice')).toBeNull();
  });
});
