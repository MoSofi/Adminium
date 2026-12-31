// SPDX-License-Identifier: MIT
/**
 * Apps from the online app catalog, in Studio (b G8-D7).
 *
 * Router-mounted through the real `/studio/apps` page, like
 * `hostedAppsPage.test.tsx`, because the claims live in the page's wiring
 * rather than in any one card:
 *
 *  1. the switch writes the APP switch and a veto is said out loud;
 *  2. "Check for newer" and a download are JOBS followed to the end, not
 *     requests that say "done" when they are merely queued;
 *  3. a catalog-only app downloads first, then the wizard opens on it — and a
 *     failed download opens nothing;
 *  4. a release this server is too old for is listed, and cannot be clicked;
 *  5. Update downloads when it has to, shows the tables a new version would
 *     create BEFORE creating them, and applies directly when there are none;
 *  6. a refused update names the tables short of columns.
 */
import { forgetStaleAsk } from './AppBrowser.js';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import { chooseGroup, resetCurrentGroups } from '../../shell/workspaces/current.js';
import type { AppCatalogReply, CatalogApp, InstalledApp } from './appsApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

function row(over: Partial<CatalogApp> = {}): CatalogApp {
  return {
    key: 'clinic',
    version: '0.1.2',
    name: 'Clinic Desk',
    description: 'Appointments for small practices.',
    categories: ['health'],
    publisher: 'Adminium',
    capabilities: [],
    sides: ['staff', 'customer'],
    installed: false,
    installedVersion: null,
    readable: true,
    source: 'catalog',
    state: 'available',
    updateTo: null,
    updateStaged: false,
    needsNewerAdminium: null,
    ...over,
  };
}

const INSTALLED: InstalledApp = {
  key: 'clinic',
  version: '0.1.1',
  source: 'file',
  installedAt: 0,
  connectionId: 'con_1',
  sides: [{ side: 'staff', prefix: '/apps/clinic/staff', navAvailable: true }],
  missing: false,
};

interface Call {
  method: string;
  url: string;
  body?: unknown;
  install?: string;
}

let calls: Call[];
/** The databases each update named its copy by. */
let copies: string[] = [];
let catalog: AppCatalogReply;
let installed: { apps: InstalledApp[]; staged: { key: string; version: string }[] };
let switchReply: { onlineEnabled: boolean; vetoed: boolean };
let job: { status: string; lastError: string | null };
let plan: Record<string, unknown>;
/** Plans handed out before `plan`, first one first. */
let planReplies: Record<string, unknown>[];
/** What a check waits for before it answers; null answers at once. */
let planHeld: Promise<void> | null = null;
/** Rename-to-prefix replies handed out before a success, first one first. */
let renameReplies: { status: number; body: unknown }[];
let updateReply: { status: number; body: unknown };
let schemaAuthoring: { authorable: boolean; reason: string | null } | undefined;
/** Bootstrap's `workspaces` block; undefined: the server has none. */
let bootstrapWorkspaces: unknown;
/** The bootstrap's `systemActions`; undefined: none sent (the role decides, and `privacy.manage` is never guessed). */
let bootstrapActions: string[] | undefined;
/** What `GET /legal/needs` answers. */
let legalNeeds: unknown[] = [];
let openPoints: unknown[] = [];

beforeEach(() => {
  forgetStaleAsk();
  calls = [];
  copies = [];
  catalog = { apps: [], catalogFetchedAt: null, onlineEnabled: false };
  installed = { apps: [], staged: [] };
  switchReply = { onlineEnabled: true, vetoed: false };
  job = { status: 'succeeded', lastError: null };
  plan = {
    key: 'clinic',
    version: '0.1.2',
    installable: true,
    touchesData: true,
    create: [],
    reuse: [{ ref: 'clinicians', missingColumns: [] }],
    references: [],
    problems: [],
    requiresSchemaChange: false,
  };
  schemaAuthoring = undefined;
  bootstrapWorkspaces = undefined;
  planReplies = [];
  planHeld = null;
  renameReplies = [];
  updateReply = {
    status: 200,
    body: { app: { ...INSTALLED, version: '0.1.2' }, from: '0.1.1', to: '0.1.2', pruned: ['0.1.1'] },
  };
});

function stubFetch() {
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => {
    // An update names its copy by database (`?connectionId=`); the routes below match the path.
    const copy = /[?&]connectionId=([^&]*)/.exec(String(input))?.[1];
    if (copy !== undefined) copies.push(decodeURIComponent(copy));
    const url = String(input).replace(/\?connectionId=[^&]*$/, '');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const install = ((init?.headers ?? {}) as Record<string, string>)['x-adminium-install'];
    calls.push({ method, url, ...(body === undefined ? {} : { body }), ...(install === undefined ? {} : { install }) });

    if (url.startsWith('/api/v1/bootstrap')) {
      return Promise.resolve(
        jsonResponse(200, { data: { ...makeBootstrap({ nav: { groups: [] }, roles: ['super-admin'], ...(bootstrapActions === undefined ? {} : { systemActions: bootstrapActions as never }) }), ...(bootstrapWorkspaces === undefined ? {} : { workspaces: bootstrapWorkspaces }) } }),
      );
    }
    if (url === '/api/v1/points/open' && method === 'GET') return Promise.resolve(jsonResponse(200, { data: { installs: openPoints } }));
    if (url === '/api/v1/legal/needs' && method === 'GET') return Promise.resolve(jsonResponse(200, { data: { installs: legalNeeds } }));
    if (url === '/api/v1/surfaces' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { instances: {}, surfaces: [], domains: {} }));
    }
    if (url === '/api/v1/connections' && method === 'GET') {
      return Promise.resolve(
        jsonResponse(200, {
          connections: [{ id: 'con_1', name: 'Practice', engine: 'postgres', readOnly: false, tableCount: 3 }],
        }),
      );
    }
    if (url === '/api/v1/apps/catalog' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, catalog));
    }
    if (url === '/api/v1/apps/catalog' && method === 'PUT') {
      return Promise.resolve(jsonResponse(200, switchReply));
    }
    if (url === '/api/v1/apps/catalog/refresh' && method === 'POST') {
      return Promise.resolve(jsonResponse(200, { jobId: 'job_refresh' }));
    }
    if (url === '/api/v1/apps/download' && method === 'POST') {
      return Promise.resolve(jsonResponse(200, { jobId: 'job_download' }));
    }
    if (url.startsWith('/api/v1/jobs/')) {
      return Promise.resolve(
        jsonResponse(200, {
          data: {
            id: url.split('/').pop(),
            status: job.status,
            progress: { pct: job.status === 'succeeded' ? 100 : 40, message: null },
            lastError: job.lastError,
          },
        }),
      );
    }
    // Plan 35's doors, for the columns an update offers to add.
    if (url === '/api/v1/connections/con_1/schema' && method === 'GET') {
      return Promise.resolve(
        jsonResponse(200, {
          connectionId: 'con_1',
          snapshotId: 'snap_1',
          checksum: 'x',
          createdAt: 1,
          source: 'introspection',
          model: {
            tables: [
              { id: 'public.clinicians', schema: 'public', name: 'clinicians', primaryKey: ['id'], columns: [] },
            ],
          },
          appliedOverrides: 0,
          ...(schemaAuthoring === undefined ? {} : { schemaAuthoring }),
        }),
      );
    }
    if (url === '/api/v1/connections/con_1/schema/plan' && method === 'POST') {
      return Promise.resolve(
        jsonResponse(200, {
          steps: [
            {
              id: 's1', kind: 'add-column', table: 'public.clinicians', column: 'email', hazard: 'safe',
              requiresSuperAdmin: false, summary: 'Add column email (text)', rationale: 'x',
              consequences: [], dependsOn: [], outsideTransaction: false, refusal: null,
              sql: ['alter table "public"."clinicians" add column "email" text'],
            },
          ],
          refusals: [], warnings: [], hazard: 'safe', requiresSuperAdmin: false,
          checksum: 'sum_1', ceilings: [], unfinished: null,
        }),
      );
    }
    if (url === '/api/v1/connections/con_1/schema/apply' && method === 'POST') {
      return Promise.resolve(
        jsonResponse(200, {
          changeId: 'chg_1', status: 'applied', steps: [], error: null, repaired: null,
          snapshotId: 'snap_2', createdTables: [],
        }),
      );
    }
    if (url === '/api/v1/connections/con_1/overrides') {
      return Promise.resolve(jsonResponse(200, { overrides: [] }));
    }
    if (url === '/api/v1/apps/plan' && method === 'POST') {
      return Promise.resolve(planHeld).then(() => jsonResponse(200, { plan: planReplies.shift() ?? plan }));
    }
    if (url === '/api/v1/apps/clinic/rename-tables/plan' && method === 'POST') {
      return Promise.resolve(
        jsonResponse(200, {
          prefix: 'clinic_',
          connectionId: 'con_1',
          tables: [
            { ref: 'clinicians', from: 'clinicians', to: 'clinic_clinicians' },
            { ref: 'visits', from: 'visits', to: 'clinic_visits' },
          ],
          plan: {
            steps: [], refusals: [], warnings: [], hazard: 'safe', requiresSuperAdmin: false,
            checksum: `sum_${String(posted('/api/v1/apps/clinic/rename-tables/plan').length)}`,
            ceilings: [], unfinished: null,
          },
        }),
      );
    }
    if (url === '/api/v1/apps/clinic/rename-tables' && method === 'POST') {
      const queued = renameReplies.shift();
      if (queued !== undefined) return Promise.resolve(jsonResponse(queued.status, queued.body));
      return Promise.resolve(
        jsonResponse(200, { prefix: 'clinic_', renamed: [], changeId: 'chg_rename' }),
      );
    }
    if (url === '/api/v1/apps/clinic/update' && method === 'POST') {
      return Promise.resolve(jsonResponse(updateReply.status, updateReply.body));
    }
    if (url === '/api/v1/apps' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, installed));
    }
    return Promise.resolve(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_t' } }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
}

async function renderPage() {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  stubFetch();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, {
    history: createMemoryHistory({ initialEntries: ['/studio/apps'] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByText('Apps you can install');
}

const posted = (url: string) => calls.filter((c) => c.method === 'POST' && c.url === url);

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  vi.unstubAllGlobals();
  bootstrapActions = undefined;
  legalNeeds = [];
  openPoints = [];
});

describe('the online app catalogue switch', () => {
  it('is off by default and offers no check', async () => {
    await renderPage();
    const toggle = screen.getByRole('switch', { name: 'Browse the online app catalogue' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Check for newer' })).toBeNull();
    expect(screen.getByText(/Ready-made apps that came with this build/)).toBeTruthy();
  });

  it('writes the APP switch, and says so when the environment vetoes it', async () => {
    switchReply = { onlineEnabled: false, vetoed: true };
    await renderPage();
    await userEvent.click(screen.getByRole('switch', { name: 'Browse the online app catalogue' }));

    expect(await screen.findByText('This deployment cannot browse online')).toBeTruthy();
    const put = calls.find((c) => c.method === 'PUT');
    expect(put).toEqual({ method: 'PUT', url: '/api/v1/apps/catalog', body: { enabled: true } });
    // Never the add-on switch.
    expect(calls.some((c) => c.url.startsWith('/api/v1/add-ons'))).toBe(false);
  });

  it('once on and never checked, asks for the list itself, once, and follows the job to the end', async () => {
    catalog = { apps: [], catalogFetchedAt: null, onlineEnabled: true };
    await renderPage();
    // Nobody pressed anything: a list that was never fetched is asked for when the page opens.
    await waitFor(() => {
      expect(calls.some((c) => c.url === '/api/v1/jobs/job_refresh')).toBe(true);
    });
    expect(posted('/api/v1/apps/catalog/refresh')).toHaveLength(1);
    // The shelf is re-read after the job, not after the request.
    await waitFor(() => {
      const order = calls.map((c) => c.url);
      expect(order.lastIndexOf('/api/v1/apps/catalog')).toBeGreaterThan(order.lastIndexOf('/api/v1/jobs/job_refresh'));
    });
  });

  it('a list fetched within the day is not asked for again by opening the page', async () => {
    catalog = { apps: [], catalogFetchedAt: Date.now() - 60_000, onlineEnabled: true };
    await renderPage();
    await new Promise((r) => setTimeout(r, 50));
    expect(posted('/api/v1/apps/catalog/refresh')).toHaveLength(0);
  });

  it('off: says what showing the list sends, and asks for nothing until the button is pressed', async () => {
    await renderPage();
    expect(screen.getByText(/tells it this server’s address, the time and its Adminium version/)).toBeTruthy();
    expect(posted('/api/v1/apps/catalog/refresh')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Show what is available' }));
    await waitFor(() => {
      expect(calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', url: '/api/v1/apps/catalog', body: { enabled: true } });
    });
  });
});

describe('installing an app only the catalogue offers', () => {
  beforeEach(() => {
    catalog = { apps: [row()], catalogFetchedAt: 1, onlineEnabled: true };
  });

  it('downloads it, follows the job, then opens the wizard on what landed', async () => {
    await renderPage();
    expect(screen.getByText('Online')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Install' }));

    // One dialog: the only database is taken, and what the app would add is read without a step.
    expect(await screen.findByRole('dialog', { name: 'Install Clinic Desk' })).toBeTruthy();
    expect(await screen.findByText(/installed into your database “Practice”/)).toBeTruthy();
    expect(posted('/api/v1/apps/download')[0]?.body).toEqual({ key: 'clinic', version: '0.1.2' });
    expect(calls.some((c) => c.url === '/api/v1/jobs/job_download')).toBe(true);
    await waitFor(() => {
      expect(posted('/api/v1/apps/plan')[0]?.body).toMatchObject({ key: 'clinic', connectionId: 'con_1' });
    });
    // Nothing is installed by a download, nor by the dialog opening.
    expect(posted('/api/v1/apps/install')).toHaveLength(0);
  });

  it('"More choices" opens the wizard on the same app, at its first step', async () => {
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Install' }));
    await userEvent.click(await screen.findByRole('button', { name: 'More choices' }));

    expect(await screen.findByText(/Downloaded from the online app catalogue/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posted('/api/v1/apps/install')).toHaveLength(0);
  });

  it('opens nothing when the download fails, and shows why', async () => {
    job = { status: 'failed', lastError: 'the downloaded file does not match its fingerprint' };
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Install' }));

    expect(await screen.findByText('the downloaded file does not match its fingerprint')).toBeTruthy();
    expect(screen.queryByText('Install Clinic Desk')).toBeNull();
  });

  it('lists a release this server is too old for, with the version it needs, and cannot start it', async () => {
    catalog = {
      apps: [row({ needsNewerAdminium: { version: '0.1.2', minAdminiumVersion: '0.2.9' } })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    await renderPage();
    expect(screen.getByText('Needs Adminium 0.2.9 or later')).toBeTruthy();
    const install = screen.getByRole('button', { name: 'Install' });
    expect(install.hasAttribute('disabled')).toBe(true);
    await userEvent.click(install);
    expect(posted('/api/v1/apps/download')).toHaveLength(0);
  });
});

describe('an app someone made', () => {
  it('reads as your own app, with where it was made, and offers no catalogue update', async () => {
    installed = {
      apps: [{ ...INSTALLED, publisher: { id: 'local', name: 'Local' }, madeAt: { label: 'Fernhill main', savedAt: '2026-11-01T10:00:00.000Z', adminiumVersion: '0.3.49' } }],
      staged: [],
    };
    await renderPage();
    expect(screen.getByText('Your own app')).toBeTruthy();
    expect(screen.getByText(/Made at Fernhill main · Nov 1, 2026/)).toBeTruthy();
    expect(screen.queryByText('Made on this install')).toBeNull();
  });

  it('is not marked on an app from adminium', async () => {
    installed = { apps: [{ ...INSTALLED, publisher: { id: 'adminium', name: 'Adminium' } }], staged: [] };
    await renderPage();
    expect(screen.queryByText('Your own app')).toBeNull();
  });
});

describe('an app that runs from the project folder', () => {
  it('says where it comes from', async () => {
    installed = { apps: [{ ...INSTALLED, source: 'folder', folder: { state: 'here' }, publisher: { id: 'local', name: 'Local' } }], staged: [] };
    await renderPage();
    expect(screen.getByText(`apps/${INSTALLED.key}`).parentElement?.textContent).toBe(`From the folder apps/${INSTALLED.key}`);
    expect(screen.queryByText('Folder gone')).toBeNull();
    // It is removed from the folder, so Studio does not offer what the server would refuse.
    expect(screen.queryByRole('button', { name: 'Uninstall' })).toBeNull();
  });

  it('says its folder is gone and that it stays installed, not that its files are missing', async () => {
    installed = { apps: [{ ...INSTALLED, source: 'folder', folder: { state: 'gone' }, sides: [], missing: true }], staged: [] };
    await renderPage();
    expect(screen.getByText('Folder gone')).toBeTruthy();
    expect(
      screen.getByText(
        `apps/${INSTALLED.key}/ is no longer in this project. The app stays installed, with its tables and pages, until you uninstall it.`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Missing')).toBeNull();
    // It can still be removed: that is the only thing left to do with it.
    expect(screen.getByRole('button', { name: 'Uninstall' })).toBeTruthy();
  });

  it('says when the folder’s latest change was not applied, and why', async () => {
    installed = {
      apps: [
        {
          ...INSTALLED,
          source: 'folder',
          folder: { state: 'here', notApplied: { stage: 'tables', message: '"repairs_items.status" may hold no value twice, and rows already there do.' } },
        },
      ],
      staged: [],
    };
    await renderPage();
    expect(screen.getByText('Not applied')).toBeTruthy();
    expect(
      screen.getByText(
        `The latest change in apps/${INSTALLED.key}/ was not applied, and the app runs as it was. "repairs_items.status" may hold no value twice, and rows already there do.`,
      ),
    ).toBeTruthy();
  });

  it('shows what the folder dropped that holds data, keeps it on one click and removes it only on two', async () => {
    installed = {
      apps: [
        {
          ...INSTALLED,
          source: 'folder',
          folder: {
            state: 'here',
            removals: [
              { kind: 'table', table: 'notes', tableName: 'repairs_notes', rows: 12 },
              { kind: 'column', table: 'items', tableName: 'repairs_items', column: 'colour', rows: 1 },
              { kind: 'narrow', table: 'items', tableName: 'repairs_items', column: 'title', rows: 3, detail: 'it now holds at most 30 characters' },
            ],
          },
        },
      ],
      staged: [],
    };
    await renderPage();
    expect(screen.getByText(`apps/${INSTALLED.key}/ no longer declares these, and they hold data. Nothing was removed.`)).toBeTruthy();
    expect(screen.getByText('The table repairs_notes, with 12 rows')).toBeTruthy();
    expect(screen.getByText('The column repairs_items.colour: 1 row holds a value')).toBeTruthy();
    expect(screen.getByText('repairs_items.title holds less than it did: 3 rows do not fit, and stay as they are')).toBeTruthy();

    // The first click on "Remove them" sends nothing.
    await userEvent.click(screen.getByRole('button', { name: 'Remove them' }));
    expect(posted(`/api/v1/project/apps/${INSTALLED.key}/removals`)).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove them and their data' }));
    expect(posted(`/api/v1/project/apps/${INSTALLED.key}/removals`).map((call) => call.body)).toEqual([{ accept: true }]);
  });

  it('keeps the data on one click', async () => {
    installed = {
      apps: [
        {
          ...INSTALLED,
          source: 'folder',
          folder: { state: 'here', removals: [{ kind: 'table', table: 'notes', tableName: 'repairs_notes', rows: 1 }] },
        },
      ],
      staged: [],
    };
    await renderPage();
    expect(screen.getByText('The table repairs_notes, with 1 row')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Keep the data' }));
    expect(posted(`/api/v1/project/apps/${INSTALLED.key}/removals`).map((call) => call.body)).toEqual([{ accept: false }]);
  });

  it('is not marked on a package', async () => {
    installed = { apps: [INSTALLED], staged: [] };
    await renderPage();
    expect(screen.queryByText(`apps/${INSTALLED.key}`)).toBeNull();
  });
});

describe('an installed app whose files are gone', () => {
  it('is marked missing and says what to do, instead of reading as healthy', async () => {
    installed = { apps: [{ ...INSTALLED, sides: [], missing: true }], staged: [] };
    await renderPage();
    /*
     * The row's only other tell is an empty `sides`, which also means "this
     * build ships no frontends" — so without the badge a wiped data volume and
     * a healthy headless install render identically.
     */
    expect(screen.getByText('Missing')).toBeTruthy();
    expect(
      screen.getByText(/Its files are not on this server, so it is not served/),
    ).toBeTruthy();
  });

  it('shows Missing on the browse shelf instead of a green Installed', async () => {
    installed = { apps: [{ ...INSTALLED, sides: [], missing: true }], staged: [] };
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'missing', installed: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    await renderPage();
    // A green "Installed" on an app whose files are gone is the most
    // misleading thing the shelf could say.
    expect(screen.queryByText('Installed')).toBeNull();
    expect(screen.getAllByText('Missing').length).toBeGreaterThan(0);
  });

  it('leaves a healthy install unmarked', async () => {
    installed = { apps: [INSTALLED], staged: [] };
    await renderPage();
    expect(screen.queryByText('Missing')).toBeNull();
  });
});

describe('updating an installed app', () => {
  beforeEach(() => {
    installed = { apps: [INSTALLED], staged: [] };
  });

  function withUpdate(over: Partial<CatalogApp> = {}) {
    catalog = {
      apps: [
        row({
          version: '0.1.1',
          source: 'disk',
          state: 'installed',
          installed: true,
          updateTo: '0.1.2',
          ...over,
        }),
      ],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
  }

  it('draws the comp’s update pills and button', async () => {
    withUpdate();
    await renderPage();
    expect(await screen.findByText('1 update available')).toBeTruthy();
    expect(screen.getByText('Update to v0.1.2')).toBeTruthy();
    // The one Update button on the page, beside the row it updates.
    const update = screen.getByRole('button', { name: 'Update' });
    expect(update.closest('li')?.textContent).toContain('clinic');
    // And the comp's sub-line: category first, then when it was installed. The
    // category is the installed package's own, out of the same reply.
    expect(update.closest('li')?.textContent).toContain('health');
  });

  it('downloads first, shows the tables the new version creates, and updates only when confirmed', async () => {
    withUpdate({ updateStaged: false });
    plan = {
      ...plan,
      create: [{ ref: 'visits', columns: [{ ref: 'id', type: 'int' }, { ref: 'note', type: 'text' }] }],
      requiresSchemaChange: true,
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Update clinic to v0.1.2')).toBeTruthy();
    expect(within(dialog).getAllByText(/visits/).length).toBeGreaterThan(0);
    expect(posted('/api/v1/apps/download')[0]?.body).toEqual({ key: 'clinic', version: '0.1.2' });
    // Planned against the connection the app already uses, for the version downloaded.
    expect(posted('/api/v1/apps/plan')[0]?.body).toEqual({
      key: 'clinic',
      version: '0.1.2',
      connectionId: 'con_1',
    });
    // Nothing is updated while the operator reads the dialog.
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(1);
  });

  it('cancelling the dialog updates nothing', async () => {
    withUpdate({ updateStaged: true });
    plan = { ...plan, create: [{ ref: 'visits', columns: [{ ref: 'id', type: 'int' }] }] };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
  });

  it('applies at once, with no download, when the version is on disk and needs no new table', async () => {
    withUpdate({ updateStaged: true });
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/download')).toHaveLength(0);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The update names its copy by the database it is on: a key may be installed once per database.
    expect(copies).toEqual([INSTALLED.connectionId]);
  });

  it('says that it is checking for as long as the check of the database takes', async () => {
    withUpdate({ updateStaged: true });
    let answer = (): void => undefined;
    planHeld = new Promise((resolve) => {
      answer = resolve;
    });
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const said = await screen.findByText(/v0\.1\.2 against your database$/);
    expect(said.closest('[role="status"]')?.textContent).toContain('This can take a few seconds. Nothing is changed until you say so.');
    // Nobody can say how far it is.
    expect(said.closest('[role="status"]')?.textContent).not.toContain('%');
    answer();
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(screen.queryByText(/against your database$/)).toBeNull();
  });

  it('offers to finish a copy’s stopped update after a reload, in its review, and sends what is ticked there', async () => {
    installed = { apps: [{ ...INSTALLED, version: '0.1.2', unfinishedUpdate: { from: '0.1.1', to: '0.1.2', stage: 'instance' } }], staged: [] };
    planReplies = [
      {
        ...plan,
        version: '0.1.2',
        checksum: 'f'.repeat(64),
        tables: [],
        instance: { needs: 'system:settings:manage', settings: [], files: [], languages: { on: ['de-DE'], off: [] }, wording: { changed: 0, same: 0 }, systemEmails: [], left: [] },
      },
    ];
    await renderPage();
    const row = await screen.findByText('The update to 0.1.2 stopped while applying the look and languages. Nothing was lost, and finishing it applies them.');
    expect(row.closest('[data-part="unfinished-update"]')).toBeTruthy();
    await userEvent.click(within(row.closest('[data-part="unfinished-update"]') as HTMLElement).getByRole('button', { name: 'Finish the update' }));

    // Its review, on the version it moved to and its own database, saying where it stopped.
    const dialog = await screen.findByRole('dialog');
    expect(posted('/api/v1/apps/plan').at(-1)?.body).toMatchObject({ key: 'clinic', version: '0.1.2', connectionId: 'con_1' });
    expect(within(dialog).getByRole('alert').textContent).toContain('stopped while applying the look and languages');
    expect(within(dialog).queryByRole('button', { name: 'Update' })).toBeNull();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Also apply the look and languages' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Finish the update' }));

    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'f'.repeat(64), instance: true });
    expect(copies).toEqual(['con_1']);
  });

  it('says where an update stopped, and finishes it with the same update', async () => {
    withUpdate({ updateStaged: true });
    updateReply = {
      status: 409,
      body: {
        error: {
          code: 'APP_UPDATE_INCOMPLETE',
          message: 'Updating "clinic" to 0.1.2 stopped at the pages step.',
          requestId: 'r',
          details: { stage: 'pages', from: '0.1.1', to: '0.1.2', cause: 'a page failed' },
        },
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const stopped = await screen.findByText('The update to 0.1.2 stopped while writing pages. Nothing was lost; 0.1.1’s pages are still here.');
    expect(stopped.closest('[role="alert"]')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(1);

    updateReply = { status: 200, body: { app: { ...INSTALLED, version: '0.1.2' }, from: '0.1.1', to: '0.1.2', pruned: [] } };
    await userEvent.click(screen.getByRole('button', { name: 'Finish the update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(2);
    expect(screen.queryByText(/stopped while writing pages/)).toBeNull();
  });

  /*
   * Missing columns are OFFERED, through the schema doors, instead of
   * the update stopping at COLUMNS_REQUIRED. Order is the claim: the statement
   * is shown, the columns are added, and only THEN is the app updated.
   */
  const COLUMNS_EDIT = {
    addColumns: [
      {
        table: 'clinicians',
        column: {
          name: 'email', logicalType: 'text', nullable: true, default: null,
          maxLength: null, numericPrecision: null, numericScale: null, comment: null,
        },
      },
      {
        table: 'clinicians',
        column: {
          name: 'tier', logicalType: 'varchar', nullable: true, default: null,
          maxLength: 64, numericPrecision: null, numericScale: null, comment: null,
        },
      },
    ],
    values: [{ table: 'clinicians', column: 'tier', values: ['junior', 'senior'] }],
    blocked: [],
  };

  it('offers the missing columns, shows the statement, adds them, then updates', async () => {
    withUpdate({ updateStaged: true });
    // What the server answers now: the missing columns are a
    // COLUMNS_REQUIRED problem, so the plan is not installable as it stands.
    plan = {
      ...plan,
      installable: false,
      problems: [{ code: 'COLUMNS_REQUIRED', table: 'clinicians', column: 'email', message: 'missing' }],
      reuse: [{ ref: 'clinicians', missingColumns: ['email', 'tier'] }],
      requiresSchemaChange: true,
      missingColumnsEdit: COLUMNS_EDIT,
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const dialog = await screen.findByTestId('app-update-columns');
    expect(dialog.textContent).toContain('clinicians.email');
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);

    await userEvent.click(await screen.findByTestId('app-update-columns-review'));
    await waitFor(() => expect(screen.getByText(/add column "email"/)).toBeTruthy());
    const plannedEdit = posted('/api/v1/connections/con_1/schema/plan')[0]?.body as {
      addColumns: unknown[];
      baseSnapshotId: string;
    };
    expect(plannedEdit.addColumns).toEqual(COLUMNS_EDIT.addColumns);
    expect(plannedEdit.baseSnapshotId).toBe('snap_1');
    expect(posted('/api/v1/connections/con_1/schema/apply')).toHaveLength(0);

    await userEvent.click(screen.getByTestId('app-update-columns-confirm'));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();

    // Schema first, app second — and the enum's values rode the override
    // channel, keyed by the table's real id.
    const order = calls
      .filter((call) => call.method !== 'GET')
      .map((call) => call.url)
      .filter((url) => url.includes('/schema/apply') || url.endsWith('/overrides') || url.endsWith('/clinic/update'));
    expect(order).toEqual([
      '/api/v1/connections/con_1/schema/apply',
      '/api/v1/connections/con_1/overrides',
      '/api/v1/apps/clinic/update',
    ]);
    const put = calls.find((call) => call.method === 'PUT' && call.url.endsWith('/overrides'));
    expect(JSON.stringify(put?.body)).toContain('"tableName":"public.clinicians"');
    expect(JSON.stringify(put?.body)).toContain('junior');
    // No meaning was claimed for the column — only its answer list.
    expect(JSON.stringify(put?.body)).not.toContain('column.semanticType');
  });

  it('shows the reason and offers no button when the connection cannot take DDL', async () => {
    withUpdate({ updateStaged: true });
    schemaAuthoring = { authorable: false, reason: 'READ_ONLY_ROLE' };
    plan = {
      ...plan,
      reuse: [{ ref: 'clinicians', missingColumns: ['email', 'tier'] }],
      missingColumnsEdit: COLUMNS_EDIT,
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const reason = await screen.findByTestId('app-update-columns-no-ddl');
    expect(reason.textContent).toMatch(/read-only role/i);
    expect((screen.getByTestId('app-update-columns-review') as HTMLButtonElement).disabled).toBe(true);
  });

  it('falls through to the server\'s refusal when a column cannot be offered', async () => {
    withUpdate({ updateStaged: true });
    plan = {
      ...plan,
      reuse: [{ ref: 'clinicians', missingColumns: ['clinic_id'] }],
      missingColumnsEdit: {
        addColumns: [],
        values: [],
        blocked: [{ table: 'clinicians', column: 'clinic_id', reason: 'foreign-key' }],
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    await waitFor(() => expect(posted('/api/v1/apps/clinic/update')).toHaveLength(1));
    expect(screen.queryByTestId('app-update-columns')).toBeNull();
  });

  it('names the tables when the server refuses an update for missing columns', async () => {
    withUpdate({ updateStaged: true });
    plan = { ...plan, reuse: [{ ref: 'clinicians', missingColumns: ['email'] }] };
    updateReply = {
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: '"clinic" needs columns that are missing from tables this database already has.',
          requestId: 'req_u',
          details: { reason: 'COLUMNS_REQUIRED', tables: [{ ref: 'clinicians', missingColumns: ['email'] }] },
        },
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    expect(await screen.findByText(/needs columns that are missing.*Missing: clinicians \(email\)\./)).toBeTruthy();
    // A refused plan never opens the consent dialog; the refusal is the server's.
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says why the server refused the update’s plan, not only that it did', async () => {
    withUpdate({ updateStaged: true });
    updateReply = {
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: '"clinic" cannot be updated on this database.',
          requestId: 'req_p',
          details: {
            reason: 'PLAN_REFUSED',
            problems: [
              { code: 'COLUMN_TYPE_CONFLICT', table: 'visits', message: '"visits.id" already exists as integer, which cannot hold the uuid values this app stores in it.' },
              { code: 'COLUMNS_REQUIRED', table: 'clinicians', message: '"clinicians" is missing "clinic_id", which cannot be added to a table that already exists.' },
            ],
          },
        },
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    expect(await screen.findByText(/cannot be updated on this database\. "visits\.id" already exists as integer.*"clinicians" is missing "clinic_id"/)).toBeTruthy();
  });

  it('answers an update beside the installed list, not above the shelf', async () => {
    withUpdate({ updateStaged: true });
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const notice = await screen.findByText('clinic updated to v0.1.2');

    // After the shelf's heading and before the installed list's: the operator is
    // looking at the Update button, and a long shelf would hide an answer at the top.
    const shelf = screen.getByText('Apps you can install');
    const list = screen.getByText('Installed apps');
    expect(shelf.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notice.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('names a newer release this server cannot take, and offers no Update for it', async () => {
    withUpdate({ updateTo: null, needsNewerAdminium: { version: '0.2.0', minAdminiumVersion: '0.3.0' } });
    await renderPage();
    expect(await screen.findByText('v0.2.0 needs Adminium 0.3.0 or later')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull();
    expect(screen.queryByText(/update available/)).toBeNull();
  });

  it('names a newer release that cannot update this install in place, and offers no Update for it', async () => {
    withUpdate({ updateTo: null, cannotUpdate: { version: '0.2.0', updatesFrom: '>=0.2.0' } });
    await renderPage();
    expect(
      await screen.findByText('v0.2.0 cannot update this version in place. Uninstall it first, then install v0.2.0.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull();
    expect(screen.queryByText(/update available/)).toBeNull();
  });
});

describe('checking a new version and renaming to the prefix', () => {
  beforeEach(() => {
    installed = { apps: [INSTALLED], staged: [] };
  });

  /** A context plan for 0.1.2: clinicians taken back, visits new but its name taken. */
  function contextPlan(visits: Record<string, unknown>): Record<string, unknown> {
    const table = (ref: string, over: Record<string, unknown>) => ({
      ref, table: ref, class: 'own-leftover', action: 'reuse', offers: ['reuse', 'rename-existing', 'alt-prefix'],
      edits: [], blocked: [], columns: [{ ref: 'id', type: 'int' }], ...over,
    });
    const undecided = visits.action === 'undecided';
    return {
      ...plan,
      checksum: undecided ? 'c'.repeat(64) : 'u'.repeat(64),
      installable: !undecided,
      problems: undecided
        ? [{ code: 'TABLE_TAKEN', table: 'visits', message: '"visits" already exists and was made by hand.' }]
        : [],
      tables: [
        table('clinicians', {}),
        table('visits', { class: 'taken', offers: ['rename-existing', 'alt-prefix'], ...visits }),
      ],
    };
  }

  it('asks about a new version\u2019s taken table, and updates with the answer and its checksum', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = contextPlan({ action: 'undecided' });
    planReplies = [contextPlan({ action: 'undecided' }), contextPlan({ action: 'rename-existing', renameExistingTo: 'visits_old' })];
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Pick what to do with visits before you update.')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    await userEvent.click(within(dialog).getByRole('button', { name: /visits/ }));
    // An update keeps the app's tables where they are: no different prefix.
    expect(within(dialog).queryByRole('radio', { name: /different prefix/ })).toBeNull();

    await userEvent.click(within(dialog).getByRole('radio', { name: /Rename the existing table/ }));
    expect(await within(dialog).findByText('Nothing changes until you press Update.')).toBeTruthy();
    expect(posted('/api/v1/apps/plan').at(-1)?.body).toMatchObject({
      version: '0.1.2',
      choices: { visits: { action: 'rename-existing', to: 'visits_old' } },
    });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({
      planChecksum: 'u'.repeat(64),
      choices: { visits: { action: 'rename-existing', to: 'visits_old' } },
    });
  });

  it('applies at once when the only tables here are the copy’s own, even one it took as it was', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    // `visits` was a table here that the installed version took as it was: it is the copy's, not a stranger's.
    plan = { ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'], adopted: true }), checksum: 'a'.repeat(64), installable: true, problems: [] };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'a'.repeat(64) });
  });

  it('shows only what a new version adds to the public access, and sends the operator’s say with the update', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    const endpoint = (ref: string, table: string, methods: string[], onUpdate: string) => ({
      ref, table, methods, select: ['id'], writable: [], claim: null, kind: 'records', confirms: false, pending: false, issues: [], onUpdate,
    });
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'p'.repeat(64),
      installable: true,
      problems: [],
      publicAccess: {
        endpoints: [endpoint('clinic_faqs', 'faqs', ['GET'], 'held'), endpoint('clinic_enquiries', 'enquiries', ['POST'], 'granted')],
        warnings: [],
        canGrant: true,
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Check what this version lets the app’s customers do.')).toBeTruthy();
    // What is new, not what the app's key already holds.
    expect(within(dialog).getByText('Add to enquiries')).toBeTruthy();
    expect(within(dialog).queryByText('Read faqs')).toBeNull();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);

    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Allow this public access' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'p'.repeat(64), publicAccess: false });
  });

  it('says what stops for visitors without the yes, and is ticked though the version replaces every entry the key holds', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    const entry = (ref: string, methods: string[]) => ({ ref, table: 'appointments', methods, select: ['id'], writable: [], claim: null, kind: 'records', confirms: false, pending: false, issues: [] });
    const asks = (canGrant: boolean) => ({
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'c'.repeat(64),
      installable: true,
      problems: [],
      publicAccess: { endpoints: [{ ...entry('clinic_appointments', ['POST']), onUpdate: 'granted' }], closes: [entry('clinic_appointments_2', ['POST'])], warnings: [], canGrant },
    });
    plan = asks(true);
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    let dialog = await screen.findByRole('dialog');
    const closes = dialog.querySelector('[data-role="public-access-closes"]')!;
    expect(closes.querySelector('p')!.textContent).toBe('Visitors can do this now. If it is not allowed, it stops with this update, until a later update where it is allowed:');
    expect([...closes.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Add to appointments']);
    expect(within(dialog).getByRole('checkbox', { name: 'Allow this public access' }).getAttribute('aria-checked')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // Somebody who cannot give the yes does not run it: the server would refuse it.
    plan = asks(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'Allow this public access' }).hasAttribute('disabled')).toBe(true);
    expect(dialog.textContent).toContain('Ask them to run this update, so that nothing stops for visitors.');
    expect(within(dialog).getByText('Someone who may manage API keys has to run this update.')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
  });

  it('shows what a new version’s roles hold more of an add-on’s tables, and Update sends the yes', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 's'.repeat(64),
      installable: true,
      problems: [],
      roleTables: [
        // Held already: not asked about.
        { role: 'desk', roleName: 'Front desk', addOn: 'inventory', table: 'items', actions: ['read'], readable: ['id', 'name'] },
        { role: 'desk', roleName: 'Front desk', addOn: 'inventory', table: 'suppliers', actions: ['read'], readable: ['id', 'name', 'lead_days'], wider: { actions: [], columns: ['lead_days'] } },
      ],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Check what this version’s roles may do with add-ons’ tables.')).toBeTruthy();
    const card = within(dialog).getByTestId('update-role-tables');
    expect(card.querySelectorAll('[data-role-table]')).toHaveLength(1);
    expect(within(card).getByText('New in this version: lead_days')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 's'.repeat(64), roleTables: true });
  });

  /** An add-on the new version needs at 1.0.26, while 1.0.25 is installed. */
  const outdatedAddOn = (over: Record<string, unknown> = {}) => ({
    key: 'invoicing',
    name: 'Invoices',
    need: 'requires',
    range: '^1.0.26',
    reason: { 'en-US': 'Bills each visit.' },
    checked: true,
    features: [],
    state: 'outdated',
    source: 'catalog',
    installedVersion: '1.0.25',
    offeredVersion: '1.0.26',
    satisfiesRange: false,
    staged: true,
    enabled: true,
    action: 'update',
    usedBy: [],
    plan: null,
    problems: [],
    ...over,
  });

  it('shows the add-on a new version needs updated, with “Update it too” ticked, and sends it', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = { ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }), checksum: 'd'.repeat(64), installable: true, problems: [], addOns: [outdatedAddOn()] };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Check the add-ons this version needs.')).toBeTruthy();
    const card = within(dialog).getByTestId('install-add-ons');
    expect(within(card).getByText('Installed v1.0.25 — clinic needs 1.0.26 or later')).toBeTruthy();
    const tick = within(card).getByRole('checkbox', { name: 'Update it too' });
    expect(tick.getAttribute('aria-checked') ?? String((tick as HTMLInputElement).checked)).toMatch(/true/);
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);

    // Unticked, the update waits and says why.
    await userEvent.click(tick);
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('clinic needs Invoices 1.0.26 or later.')).toBeTruthy();
    await userEvent.click(tick);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'd'.repeat(64), addOns: [{ key: 'invoicing', version: '1.0.26', update: true }] });
  });

  it('says to update every copy of an add-on first when it runs on another database too, and sends nothing', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    const elsewhere = 'Invoices runs version 1.0.25 on "kiln". Every copy of an add-on on a server runs one version: update every copy to 1.0.26, or install 1.0.25 here.';
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'e'.repeat(64),
      installable: false,
      problems: [{ code: 'ADD_ON_REQUIRED', table: 'invoicing', message: `Invoices can’t be updated with clinic: ${elsewhere}` }],
      addOns: [outdatedAddOn({ problems: [{ code: 'ONE_VERSION_PER_APP', message: elsewhere }] })],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Update the add-on on every database first')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'Open Add-ons' }).getAttribute('href')).toBe('/studio/add-ons');
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
  });

  it('says why Update stays off when the plan refuses and no card says it', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'f'.repeat(64),
      installable: false,
      problems: [
        { code: 'PEOPLE_NOT_REACHED', table: 'clinic', message: 'server words', addOn: 'Deliveries' },
        { code: 'ROLE_INVALID', table: 'desk', message: 'The role "desk" names a page this version does not have.' },
      ],
      addOns: [outdatedAddOn()],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This version can’t be installed yet')).toBeTruthy();
    expect(within(dialog).getByText(/^clinic gives Deliveries people’s names and addresses, and this version of Deliveries can’t delete them again\./)).toBeTruthy();
    expect(within(dialog).getByText('The role "desk" names a page this version does not have.')).toBeTruthy();
    const update = within(dialog).getByRole('button', { name: 'Update' });
    expect(update.hasAttribute('disabled')).toBe(true);
    expect(document.getElementById(update.getAttribute('aria-describedby') ?? '')?.textContent).toBe('This version can’t be installed yet. The reason is above.');
  });

  it('holds Update while a connected add-on would stay behind with people it can’t delete', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'a'.repeat(64),
      installable: true,
      problems: [],
      addOns: [outdatedAddOn({ need: 'suggests', checked: false, leftBehind: { code: 'PEOPLE_NOT_REACHED', message: 'server words' } })],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Tick Invoices, so it is updated too: its version here can’t delete the personal data clinic now gives it.')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Invoices' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toMatchObject({ addOns: [{ key: 'invoicing', version: '1.0.26', update: true }] });
  });

  it('lets a switched-off add-on stay behind, and says it must be updated before it is switched on again', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'a'.repeat(64),
      installable: true,
      problems: [],
      addOns: [outdatedAddOn({ need: 'suggests', checked: false, enabled: false, updateBeforeOn: { code: 'PEOPLE_NOT_REACHED', message: 'server words' } })],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    const words = 'Invoices is switched off. Update it before you switch it on again: its version here can’t delete the personal data clinic now gives it.';
    expect(within(dialog).getByText(words)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(false);
    // Ticked, it is updated with the app: nothing to say.
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Invoices' }));
    expect(within(dialog).queryByText(words)).toBeNull();
  });

  it('lists the endpoints a new version would show visitors more through, and updates only once allowed', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'w'.repeat(64),
      installable: true,
      problems: [],
      publicWider: [
        // Two entries on one table that ask the same: one sentence.
        { ref: 'clinic_faqs_2', owner: 'clinic', table: 'faqs', columns: [], methods: ['POST'], writes: ['question'], rows: false, changes: [{ kind: 'set', word: 'writableValues', columns: ['status'], values: ['asked', 'paid'] }, { kind: 'see', word: 'withhold', columns: ['last_seen'] }], reasons: [] },
        { ref: 'clinic_faqs', owner: 'clinic', table: 'faqs', columns: ['audience', 'last_seen'], methods: [], writes: ['question'], rows: false, reasons: ['an app’s own key would see more of "clinic_faqs": audience'] },
      ],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Check what this version shows visitors.')).toBeTruthy();
    const card = within(dialog).getByTestId('update-public-wider');
    expect(within(card).getAllByRole('listitem').map((one) => one.textContent)).toEqual(['In “faqs”, visitors could also see audience, last seen, fill in question, add entries and set status to asked, paid.']);
    expect(within(dialog).getByRole('button', { name: 'Update' }).hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('Tick “Allow it” to let visitors see or do more, or keep the running version.')).toBeTruthy();
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Allow it' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'w'.repeat(64), publicWider: true });
  });

  it('shows what a new version newly gives its roles, and Update sends the yes', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'g'.repeat(64),
      installable: true,
      problems: [],
      privacyGrants: [{ role: 'clinic-owner', roleName: 'Owner', added: true }],
      addOnGrants: [
        // Held already: not asked about.
        { role: 'clinic-desk', roleName: 'Front desk', addOn: 'invoices', grant: 'settings' },
        { role: 'clinic-owner', roleName: 'Owner', addOn: 'holiday-calendars', grant: 'settings', added: true },
      ],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Check what this version’s roles are newly given.')).toBeTruthy();
    const card = within(dialog).getByTestId('role-grants-added');
    expect(within(card).getByText('Owner can find, download and erase everything this server keeps about a person, on the privacy page.')).toBeTruthy();
    expect(within(card).getByText('Owner can change the settings of holiday-calendars, which every app it serves shares.')).toBeTruthy();
    expect(within(card).queryByText(/invoices/)).toBeNull();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'g'.repeat(64), roleGrants: true });
  });

  it('an update that newly lets a role manage staff says so, and Update is the say', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'g'.repeat(64),
      installable: true,
      problems: [],
      peopleGrants: [{ role: 'clinic-owner', roleName: 'Owner', added: true }],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    const card = within(dialog).getByTestId('role-grants-added');
    expect(within(card).getByText('Owner can invite this app’s staff, suspend them and issue them new sign-in links. They can’t give anyone a role.')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'g'.repeat(64), roleGrants: true });
  });

  it('an update that newly lets a role make the accountant’s leave report says so, and Update is the say', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'g'.repeat(64),
      installable: true,
      problems: [],
      leaveReportGrants: [{ role: 'clinic-owner', roleName: 'Owner', added: true }],
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    const card = within(dialog).getByTestId('role-grants-added');
    expect(within(card).getByText('Owner can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'g'.repeat(64), roleGrants: true });
  });

  it('asks an app installed without public access afresh, unticked', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'q'.repeat(64),
      installable: true,
      problems: [],
      publicAccess: {
        endpoints: [{ ref: 'clinic_faqs', table: 'faqs', methods: ['GET'], select: ['id'], writable: [], claim: null, kind: 'records', confirms: false, pending: false, issues: [], onUpdate: 'granted' }],
        warnings: [],
        canGrant: true,
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Read faqs')).toBeTruthy();
    expect(within(dialog).getByRole('checkbox', { name: 'Allow this public access' }).getAttribute('aria-checked')).toBe('false');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'q'.repeat(64), publicAccess: false });
  });

  it('asks before a version opens a staff screen’s key to anyone with a link, unticked, and sends the yes', async () => {
    catalog = {
      apps: [row({ version: '0.1.1', source: 'disk', state: 'installed', installed: true, updateTo: '0.1.2', updateStaged: true })],
      catalogFetchedAt: 1,
      onlineEnabled: true,
    };
    plan = {
      ...contextPlan({ action: 'reuse', class: 'own-leftover', offers: ['reuse'] }),
      checksum: 'r'.repeat(64),
      installable: true,
      problems: [],
      publicAccess: {
        // Nothing new to hold: the key's entries are all held already.
        endpoints: [{ ref: 'clinic_projects', table: 'projects', methods: ['GET'], select: ['id'], writable: [], claim: null, kind: 'records', confirms: false, pending: false, issues: [], onUpdate: 'held' }],
        opensWithoutStaff: ['handover'],
        warnings: [],
        canGrant: true,
      },
    };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Let anyone with a link open what the handover key reads, with no staff member signed in')).toBeTruthy();
    const allow = within(dialog).getByRole('checkbox', { name: 'Allow this public access' });
    expect(allow.getAttribute('aria-checked')).toBe('false');
    await userEvent.click(allow);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('clinic updated to v0.1.2')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/update')[0]?.body).toEqual({ planChecksum: 'r'.repeat(64), publicAccess: true });
  });

  it('offers an old install the rename to its prefix, lists every table, and re-reads a stale plan', async () => {
    installed = { apps: [{ ...INSTALLED, oldTableNames: { prefix: 'clinic_', count: 2 } }], staged: [] };
    renameReplies = [
      {
        status: 409,
        body: { error: { code: 'SCHEMA_DRIFT', message: 'The database changed since this change was reviewed.', requestId: 'r' } },
      },
    ];
    await renderPage();
    const banner = await screen.findByText('This install uses the old table names.');
    expect(banner.closest('[data-part="old-table-names"]')?.textContent).toContain('They were made before prefixes.');
    await userEvent.click(screen.getByRole('button', { name: 'Rename to clinic_…' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Rename tables to clinic_…')).toBeTruthy();
    const rows = await within(dialog).findByTestId('rename-tables');
    expect(rows.querySelectorAll('li')).toHaveLength(2);
    expect(rows.textContent).toContain('clinic_visits');
    expect(within(dialog).getByText('2 tables in Practice')).toBeTruthy();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename tables' }));
    expect(await within(dialog).findByText(/The database changed since this change was reviewed/)).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/rename-tables')[0]?.body).toEqual({ checksum: 'sum_1' });
    // The stale plan was read again, and the next press sends ITS checksum.
    await waitFor(() => expect(posted('/api/v1/apps/clinic/rename-tables/plan')).toHaveLength(2));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Rename tables' }).hasAttribute('disabled')).toBe(false));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename tables' }));
    expect(await screen.findByText('Tables renamed to clinic_…')).toBeTruthy();
    expect(posted('/api/v1/apps/clinic/rename-tables')[1]?.body).toEqual({ checksum: 'sum_2' });
  });
});

describe('an app on two databases', () => {
  it('lists one row per copy with its database, and updates every copy, each named', async () => {
    installed = {
      apps: [
        { ...INSTALLED, installId: 'mf_a', slug: '', address: 'clinic', connectionName: 'fernhill', name: 'Clinic Desk' },
        { ...INSTALLED, connectionId: 'con_2', installId: 'mf_b', slug: 'kiln', address: 'clinic~kiln', connectionName: 'kiln', name: 'Clinic Desk' },
      ],
      staged: [],
    };
    catalog = { apps: [row({ installed: true, source: 'disk', state: 'installed', updateTo: '0.1.2', updateStaged: true })], catalogFetchedAt: 1, onlineEnabled: false };
    plan = { ...plan, tables: [], create: [], reuse: [], problems: [], installable: true };
    await renderPage();
    const rows = await screen.findAllByTestId('installed-app-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('on fernhill')).toBeTruthy();
    expect(within(rows[1]!).getByText('on kiln')).toBeTruthy();
    expect(within(rows[1]!).getByRole('link', { name: 'clinic' }).getAttribute('href')).toBe('/studio/apps/clinic~kiln');
    // One version per app: one button for the key.
    expect(screen.getAllByRole('button', { name: 'Update every copy' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Update every copy' }));
    await waitFor(() => expect(posted('/api/v1/apps/clinic/update')).toHaveLength(2));
    // Each copy by its own database, in order (the plan's reads name the database in their body).
    expect(copies).toEqual(['con_1', 'con_2']);
  });

  it('says on each copy’s row which legal texts it still needs, and never pauses it', async () => {
    bootstrapActions = ['manifests.manage', 'connections.manage', 'settings.manage', 'privacy.manage'];
    installed = {
      apps: [
        { ...INSTALLED, installId: 'mf_a', slug: '', address: 'clinic', connectionName: 'fernhill', name: 'Clinic Desk' },
        { ...INSTALLED, connectionId: 'con_2', installId: 'mf_b', slug: 'kiln', address: 'clinic~kiln', connectionName: 'kiln', name: 'Clinic Desk' },
      ],
      staged: [],
    };
    legalNeeds = [{ scope: 'mf_b', key: 'clinic', address: 'clinic~kiln', name: 'Clinic Desk', number: null, eu: true, missing: ['legal_notice', 'privacy'], identityMissing: true }];
    await renderPage();
    const rows = await screen.findAllByTestId('installed-app-row');
    expect(rows).toHaveLength(2);
    const card = await within(rows[1]!).findByRole('region', { name: 'Legal texts this app still needs' });
    expect(within(card).getAllByRole('listitem').map((item) => item.querySelector('span > span')?.textContent)).toEqual([
      'This app sells to consumers in the EU but has no legal notice',
      'This app has no privacy notice',
      'This app names no business',
    ]);
    expect(within(card).getByText('Orders keep coming in. Nothing is paused.')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Legal texts' }).getAttribute('href')).toBe('/studio/legal?scope=clinic%7Ekiln&kind=legal_notice');
    // The first copy needs nothing: no card.
    expect(within(rows[0]!).queryByTestId('legal-needs-card')).toBeNull();
  });

  it('says how many points a copy still has to check, and nothing once they are checked', async () => {
    installed = {
      apps: [
        { ...INSTALLED, installId: 'mf_a', slug: '', address: 'clinic', connectionName: 'fernhill', name: 'Clinic Desk' },
        { ...INSTALLED, connectionId: 'con_2', installId: 'mf_b', slug: 'kiln', address: 'clinic~kiln', connectionName: 'kiln', name: 'Clinic Desk' },
      ],
      staged: [],
    };
    openPoints = [
      { installId: 'mf_a', kind: 'app', address: 'clinic', open: 0 },
      { installId: 'mf_b', kind: 'app', address: 'clinic~kiln', open: 3 },
    ];
    await renderPage();
    const rows = await screen.findAllByTestId('installed-app-row');
    expect((await within(rows[1]!).findByRole('link', { name: '3 points to check' })).getAttribute('href')).toBe('/studio/points?app=clinic%7Ekiln');
    expect(within(rows[0]!).queryByTestId('points-line')).toBeNull();
  });

  it('names the copy in an update’s title', async () => {
    installed = { apps: [{ ...INSTALLED, connectionId: 'con_2', installId: 'mf_b', connectionName: 'kiln', name: 'Clinic Desk' }], staged: [] };
    catalog = { apps: [row({ installed: true, source: 'disk', state: 'installed', updateTo: '0.1.2', updateStaged: true })], catalogFetchedAt: 1, onlineEnabled: false };
    plan = { ...plan, create: [{ ref: 'visits', columns: [{ ref: 'id', type: 'int' }] }], requiresSchemaChange: true };
    await renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Update' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Update Clinic Desk on kiln to v0.1.2')).toBeTruthy();
  });

  it('in One at a time, lists the copies on the tab’s workspace, and still updates every copy', async () => {
    bootstrapWorkspaces = {
      workspaces: [
        { id: 'wsp_fc', name: 'Fernhill Coffee', initials: 'FC', position: 0, connectionIds: ['con_1'] },
        { id: 'wsp_ks', name: 'Kiln Street Pottery', initials: 'KS', position: 1, connectionIds: ['con_2'] },
      ],
      otherDatabases: null,
      workspaceView: 'one',
      lastWorkspaceId: null,
      manage: true,
    };
    chooseGroup('usr_test', 'wsp_ks');
    try {
      installed = {
        apps: [
          { ...INSTALLED, installId: 'mf_a', slug: '', address: 'clinic', connectionName: 'fernhill', name: 'Clinic Desk' },
          { ...INSTALLED, connectionId: 'con_2', installId: 'mf_b', slug: 'kiln', address: 'clinic~kiln', connectionName: 'kiln', name: 'Clinic Desk' },
        ],
        staged: [],
      };
      catalog = { apps: [row({ installed: true, source: 'disk', state: 'installed', updateTo: '0.1.2', updateStaged: true })], catalogFetchedAt: 1, onlineEnabled: false };
      plan = { ...plan, tables: [], create: [], reuse: [], problems: [], installable: true };
      await renderPage();
      await waitFor(() => expect(screen.getAllByTestId('installed-app-row')).toHaveLength(1));
      expect(within(screen.getByTestId('installed-app-row')).getByText('on kiln')).toBeTruthy();
      // One version per app: the copy on the other workspace moves too.
      await userEvent.click(screen.getByRole('button', { name: 'Update every copy' }));
      await waitFor(() => expect(posted('/api/v1/apps/clinic/update')).toHaveLength(2));
    } finally {
      resetCurrentGroups();
    }
  });
});
