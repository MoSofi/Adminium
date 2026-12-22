// SPDX-License-Identifier: MIT
/** Signing out while an add-on's page still holds saves nobody received: asked first, and gone with the sign-out. */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';

const device = vi.hoisted(() => ({ unsent: 0, cleared: [] as string[], left: 0 }));
vi.mock('../add-ons/deviceSaves.js', () => ({
  unsentSaves: () => Promise.resolve(device.unsent),
  clearSaves: (person: string) => {
    device.cleared.push(person);
    return Promise.resolve(device.left);
  },
}));

let restore: () => void;
let posts: string[] = [];
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
beforeEach(() => {
  posts = [];
  device.cleared = [];
  vi.stubGlobal('WebSocket', class { send(): void {} close(): void {} });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      if ((init?.method ?? 'GET') === 'POST') posts.push(url);
      return Promise.resolve(jsonResponse(200, { data: url.includes('/api/v1/bootstrap') ? makeBootstrap() : null }));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function choose() {
  await userEvent.click(await screen.findByRole('button', { name: 'Account menu' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
}

async function pressSignOut() {
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await choose();
}

describe('signing out', () => {
  it('asks first while saves were never sent: staying keeps them, agreeing deletes them', async () => {
    device.unsent = 2;
    await pressSignOut();
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/2 saves were made without a signal/)).toBeTruthy();
    await userEvent.click(dialog.getByRole('button', { name: 'Stay signed in' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect([posts.filter((url) => url.includes('logout')), device.cleared]).toEqual([[], []]);
    await choose();
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sign out and delete them' }));
    await waitFor(() => expect(device.cleared).toEqual([makeBootstrap().user.id]));
    expect(posts.filter((url) => url.includes('logout'))).toHaveLength(1);
  });

  it('says on the sign-in page when something is left on the device', async () => {
    device.unsent = 0;
    device.left = 1;
    await pressSignOut();
    await waitFor(() => expect(device.cleared).toHaveLength(1));
    expect(await screen.findByText(/still on this device. Close every other tab/)).toBeTruthy();
    device.left = 0;
  });

  it('asks nothing when there is nothing left to send', async () => {
    device.unsent = 0;
    await pressSignOut();
    await waitFor(() => expect(device.cleared).toEqual([makeBootstrap().user.id]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
