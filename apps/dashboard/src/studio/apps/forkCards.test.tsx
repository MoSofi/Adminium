// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The owner's own copy on an app's page: the offer, the warning and its typed
 * name, the page of a detached copy (its pill, its version line, no update,
 * what the publisher released since), and the customer screens' own card with
 * its build. Only what the server offers is drawn; every write names the
 * install.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import { activityText } from './AppSettingsPage.js';
import type { ForkState, InstalledApp } from './appsApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

interface Call {
  method: string;
  url: string;
  install: string | null;
  body?: unknown;
}

const shop: InstalledApp = {
  key: 'maker-shop',
  version: '0.2.9',
  source: 'marketplace',
  installedAt: Date.now() - 60_000,
  connectionId: 'con_shop',
  sides: [],
  missing: false,
  status: 'installed',
  publisher: { id: 'adminium', name: 'Adminium' },
  installId: 'mf_shop',
  slug: '',
  address: 'maker-shop',
  connectionName: 'shop',
  name: 'Maker Shop',
};

const FORKED_AT = Date.UTC(2026, 10, 17, 10, 0, 0);

let calls: Call[];
let fork: ForkState;
let updateTo: string | null;
let forked: 'app' | 'customer' | null;
let editable: Record<string, unknown>;
let publisher: InstalledApp['publisher'];

function state(over: Partial<ForkState> = {}): ForkState {
  return {
    key: 'maker-shop',
    name: 'Maker Shop',
    version: '0.2.9',
    offer: { app: { allowed: true }, customer: { allowed: true } },
    app: null,
    customer: null,
    changes: [],
    repo: 'https://github.com/example/maker-shop',
    ...over,
  };
}

beforeEach(async () => {
  await installTestI18n();
  calls = [];
  fork = state();
  updateTo = '0.3.1';
  forked = null;
  editable = { state: 'none', folder: 'apps/maker-shop/' };
  publisher = { id: 'adminium', name: 'Adminium' };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ method, url, install: headers['x-adminium-install'] ?? null, ...(body === undefined ? {} : { body }) });
      if (url.startsWith('/api/v1/bootstrap')) return Promise.resolve(jsonResponse(200, { data: makeBootstrap({ roles: ['super-admin'] }) }));
      if (url === '/api/v1/apps' && method === 'GET') return Promise.resolve(jsonResponse(200, { apps: [{ ...shop, publisher }], staged: [] }));
      if (url === '/api/v1/apps/catalog') {
        return Promise.resolve(
          jsonResponse(200, {
            apps: [
              {
                key: shop.key, version: shop.version, name: 'Maker Shop', description: '', categories: [], publisher: 'Adminium', capabilities: [], sides: [], installed: true,
                installedVersion: null, readable: true, source: 'disk', state: 'installed', updateTo, updateStaged: false, needsNewerAdminium: null, forked,
              },
            ],
            catalogFetchedAt: null,
            onlineEnabled: true,
          }),
        );
      }
      const match = /^\/api\/v1\/apps\/([a-z-]+)\/(.*)$/.exec(url);
      if (match !== null) {
        const [, key, rest] = match as unknown as [string, string, string];
        if (rest === 'settings') return Promise.resolve(jsonResponse(200, { key, name: null, placement: 'internal', connectionId: null, off: [], values: {}, domains: {}, declared: [] }));
        if (rest === 'overview') {
          return Promise.resolve(
            jsonResponse(200, { key, connection: { id: 'con_shop', name: 'shop', engine: 'postgres' }, added: { pages: 4, emailTemplates: 0, scheduledReports: 0, roles: 0 }, tables: [], activity: [] }),
          );
        }
        if (rest === 'fork' && method === 'GET') return Promise.resolve(jsonResponse(200, fork));
        if (rest === 'fork' && method === 'POST') {
          const kind = (body as { kind: 'app' | 'customer' }).kind;
          const mark = { at: Date.now(), byLabel: 'owner@example.test', version: '0.2.9' };
          fork = kind === 'app' ? { ...fork, app: mark, offer: { ...fork.offer, app: { allowed: false, reason: 'ALREADY_FORKED' } } } : { ...fork, customer: { ...mark, build: null } };
          if (kind === 'app') {
            forked = 'app';
            updateTo = null;
          }
          return Promise.resolve(jsonResponse(200, { key, app: fork.app, customer: fork.customer }));
        }
        if (rest === 'fork/customer-build' && method === 'POST') {
          fork = { ...fork, customer: { ...(fork.customer ?? { at: 1, byLabel: 'x', version: '0.2.9' }), build: { at: Date.now(), byLabel: 'owner@example.test', bytes: 48_213, files: 12, integrity: 'sha512-x', served: true } } };
          return Promise.resolve(jsonResponse(200, { key, integrity: 'sha512-x', bytes: 48_213, files: 12 }));
        }
        if (rest === 'editable') return Promise.resolve(jsonResponse(200, editable));
        if (rest === 'look') return Promise.resolve(jsonResponse(200, { look: null }));
        if (rest === 'after-install') return Promise.resolve(jsonResponse(200, { items: [], hidden: false }));
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url, requestId: 'r' } }));
    }),
  );
}

async function renderShop() {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  stubFetch();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/studio/apps/maker-shop'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Maker Shop', level: 2 });
}

const sent = (method: string, url: string) => calls.filter((c) => c.method === method && c.url === url);

describe('an own copy of an app', () => {
  it('warns first, offers a skin, and makes the copy only once the app’s name is typed', async () => {
    await renderShop();
    await userEvent.click(await screen.findByRole('button', { name: 'Make your own copy' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Make your own copy of Maker Shop?')).toBeTruthy();
    expect(within(dialog).getByText('A skin changes the look and keeps every update: Settings › Look')).toBeTruthy();
    const stops = within(within(dialog).getByTestId('fork-stops')).getAllByRole('listitem').map((item) => item.textContent);
    expect(stops).toEqual(['Every update of Maker Shop, new features included', 'Security fixes: you apply them yourself, or not at all']);
    expect(within(dialog).getByText('Returning is a migration.')).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Make my own copy' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    const field = within(dialog).getByLabelText('Type Maker Shop to accept');
    await userEvent.type(field, 'maker shop');
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    await userEvent.clear(field);
    await userEvent.type(field, 'Maker Shop');
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(confirm);
    await waitFor(() => expect(sent('POST', '/api/v1/apps/maker-shop/fork')).toHaveLength(1));
    const [made] = sent('POST', '/api/v1/apps/maker-shop/fork');
    expect(made?.body).toEqual({ kind: 'app', confirm: 'Maker Shop' });
    expect(made?.install).toBe('mf_shop');
    await screen.findByText('Maker Shop is your own copy now');
    await screen.findByTestId('app-forked-pill');
  });

  it('says why it cannot be made while the app is on two databases, and keeps the button locked', async () => {
    fork = state({ offer: { app: { allowed: false, reason: 'FORK_SEVERAL_INSTALLS' }, customer: { allowed: false, reason: 'FORK_SEVERAL_INSTALLS' } } });
    await renderShop();
    await userEvent.click(await screen.findByRole('button', { name: 'Make your own copy' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert').textContent).toContain('is installed on more than one database');
    await userEvent.type(within(dialog).getByLabelText('Type Maker Shop to accept'), 'Maker Shop');
    expect((within(dialog).getByRole('button', { name: 'Make my own copy' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('is not offered to someone the server refuses (not a Super Admin, trial or hosted)', async () => {
    fork = state({ offer: { app: { allowed: false, reason: 'FORK_SUPER_ADMIN' }, customer: { allowed: false, reason: 'OFF_BY_OPERATOR' } } });
    await renderShop();
    await screen.findByRole('button', { name: 'Update' });
    expect(screen.queryByRole('button', { name: 'Make your own copy' })).toBeNull();
    expect(screen.queryByTestId('app-fork-customer')).toBeNull();
  });

  it('reads as the owner’s copy once made: the pill, the version line, no update, and what the publisher released since', async () => {
    forked = 'app';
    updateTo = null;
    fork = state({
      offer: { app: { allowed: false, reason: 'ALREADY_FORKED' }, customer: { allowed: true } },
      app: { at: FORKED_AT, byLabel: 'owner@example.test', version: '0.2.9' },
      changes: [
        { version: '0.3.1', line: 'Fixes a way to read another customer’s basket', security: true },
        { version: '0.3.0', line: null, security: false },
      ],
    });
    await renderShop();
    expect((await screen.findByTestId('app-forked-pill')).textContent).toBe('Your own copy of Maker Shop 0.2.9 · takes no updates');
    expect(screen.getByTestId('app-version-line').textContent).toBe('Forked Nov 17, 2026 from 0.2.9');
    expect(screen.queryByRole('button', { name: /^(Update|Up to date)$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Upload a newer version' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Make your own copy' })).toBeNull();
    const changes = await screen.findByTestId('app-fork-changes');
    expect(within(changes).getByText('What changed since you forked')).toBeTruthy();
    expect(within(changes).getByText('You forked on November 17, 2026 from Maker Shop 0.2.9.')).toBeTruthy();
    const rows = within(changes).getAllByRole('listitem');
    expect(rows[0]?.textContent).toBe('0.3.1Security fixFixes a way to read another customer’s basket');
    expect(rows[1]?.textContent).toBe('0.3.0No notes for this release.');
  });

  it('says nothing new when the publisher released nothing since', async () => {
    fork = state({ app: { at: FORKED_AT, byLabel: 'owner@example.test', version: '0.2.9' } });
    await renderShop();
    const changes = await screen.findByTestId('app-fork-changes');
    expect(within(changes).getByText('Nothing new from Maker Shop since then.')).toBeTruthy();
  });

  it('makes the customer screens the owner’s, with their own warning, then takes a build for them', async () => {
    await renderShop();
    const card = await screen.findByTestId('app-fork-customer');
    await userEvent.click(within(card).getByRole('button', { name: 'Make them my own' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Make the customer screens of Maker Shop your own?')).toBeTruthy();
    expect(within(within(dialog).getByTestId('fork-stops')).getAllByRole('listitem')).toHaveLength(3);
    expect(within(dialog).getByText('A change to the app’s public API can break your screens')).toBeTruthy();
    await userEvent.type(within(dialog).getByLabelText('Type Maker Shop to accept'), 'Maker Shop');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make them my own' }));
    await waitFor(() => expect(sent('POST', '/api/v1/apps/maker-shop/fork')[0]?.body).toEqual({ kind: 'customer', confirm: 'Maker Shop' }));
    await screen.findByText('Customers see the screens of Maker Shop until you upload your build.');
    const after = screen.getByTestId('app-fork-customer');
    expect(within(after).getByText('Your own since 0.2.9 · these screens take no updates')).toBeTruthy();
    expect(within(after).getByRole('link', { name: 'github.com/example/maker-shop' })).toBeTruthy();

    const picker = after.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(picker, new File([new Uint8Array([0x1f, 0x8b])], 'my-shop-0.2.9.tgz', { type: 'application/gzip' }));
    await waitFor(() => expect(sent('POST', '/api/v1/apps/maker-shop/fork/customer-build')).toHaveLength(1));
    expect(sent('POST', '/api/v1/apps/maker-shop/fork/customer-build')[0]?.install).toBe('mf_shop');
    expect((await screen.findByTestId('fork-build-line')).textContent).toContain('Serving your build: 12 files');
    // The app's own updates are still offered.
    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
  });

  it('says when the build is not on this server', async () => {
    fork = state({ customer: { at: FORKED_AT, byLabel: 'owner@example.test', version: '0.2.9', build: { at: FORKED_AT, byLabel: 'owner@example.test', bytes: 10, files: 1, integrity: 'sha512-x', served: false } } });
    await renderShop();
    const card = await screen.findByTestId('app-fork-customer');
    expect(within(card).getByRole('alert').textContent).toBe('Your build is not on this server: customers see the screens of Maker Shop. Upload it again.');
    expect(within(card).getByRole('button', { name: 'Upload a new build' })).toBeTruthy();
  });
});

describe('making the app editable here', () => {
  async function openConfirm() {
    await renderShop();
    const card = await screen.findByTestId('app-edit-screens');
    await userEvent.click(within(card).getByRole('button', { name: 'Make it editable here' }));
    return screen.findByRole('dialog');
  }

  it('says, for the publisher’s app, what stops in the own-copy warning’s words, and offers a skin first where it takes one', async () => {
    editable = { state: 'offered', folder: 'apps/maker-shop/', catalog: true, skins: true };
    const dialog = await openConfirm();
    const stops = within(within(dialog).getByTestId('fork-stops')).getAllByRole('listitem').map((item) => item.textContent);
    expect(stops).toEqual(['Every update of Maker Shop, new features included', 'Security fixes: you apply them yourself, or not at all']);
    expect(within(dialog).getByText('Returning is a migration.')).toBeTruthy();
    expect(within(dialog).getByText('A skin changes the look and keeps every update: Settings › Look')).toBeTruthy();
  });

  it('offers no skin for the publisher’s app that takes none', async () => {
    editable = { state: 'offered', folder: 'apps/maker-shop/', catalog: true };
    const dialog = await openConfirm();
    expect(within(dialog).getByTestId('fork-stops')).toBeTruthy();
    expect(within(dialog).queryByText('A skin changes the look and keeps every update: Settings › Look')).toBeNull();
  });

  it('keeps the softer words for the owner’s own app', async () => {
    publisher = { id: 'local', name: 'Fernhill main' };
    editable = { state: 'offered', folder: 'apps/maker-shop/' };
    const dialog = await openConfirm();
    expect(within(dialog).getByText(/Its source is copied to/)).toBeTruthy();
    expect(within(dialog).queryByTestId('fork-stops')).toBeNull();
    expect(within(dialog).queryByText('Returning is a migration.')).toBeNull();
  });
});

describe('words', () => {
  it('names a copy, a customer fork and a build in the activity', () => {
    expect(activityText('app.forked', 'Ada')).toBe('Made into your own copy by Ada');
    expect(activityText('app.customer-forked', 'Ada')).toBe('Customer screens made your own by Ada');
    expect(activityText('app.customer-build', 'Ada')).toBe('A build of the customer screens uploaded by Ada');
    expect(activityText('app.customer-build-refused', 'Ada')).toBe('A build of the customer screens by Ada was refused');
  });
});
