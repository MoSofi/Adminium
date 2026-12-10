// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Add to a board": the boards the person may change (never a database's Overview), or a new one; the figure goes on
 * the chosen board and the board is a link away.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import AddToBoard from './AddToBoard.js';
import type { BoardSummary } from './api.js';

const base: BoardSummary = { pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales', connectionId: 'conn_1', figures: 8, createdAt: 0, updatedAt: 0, editedBy: null, place: 'analytics', appKey: null, canEdit: true, canMove: true };
const boards = [base, { ...base, pageId: 'page_o', slug: 'overview', title: 'Overview', place: 'overview' as const }, { ...base, pageId: 'page_r', slug: 'read-only', title: 'Read only', canEdit: false }];
const figure = { title: 'Views and visitors over time', widget: 'line-chart', w: 12, h: 4, config: { binding: { kind: 'visitor-figures' } } };

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount() {
  const fetchMock = vi.fn().mockImplementation((input: unknown) => {
    const url = String(input);
    if (url === '/api/v1/analytics/boards') return Promise.resolve(jsonResponse(200, { data: { pageId: 'page_n', slug: 'traffic' } }));
    if (url.endsWith('/figures')) return Promise.resolve(jsonResponse(200, { data: { pageId: url.split('/')[5], slug: url.includes('page_n') ? 'traffic' : 'weekly-sales', instanceId: 'f-1' } }));
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(['analytics', 'boards'], { boards, canCreate: true });
  const router = createRouter({ history: createMemoryHistory({ initialEntries: ['/'] }), routeTree: createRootRoute({ component: () => <AddToBoard figure={figure} onClose={() => undefined} /> }) });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe('Add to a board', () => {
  it('offers the boards the person may change, and puts the figure on the one chosen', async () => {
    const fetchMock = mount();
    expect(await screen.findByRole('radio', { name: /Weekly sales/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Overview/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: /Read only/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Add to board/ }));
    expect(await screen.findByText('Added at the bottom of the board.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the board' })).toBeTruthy();
    const call = fetchMock.mock.calls.find((one) => String(one[0]) === '/api/v1/analytics/boards/page_w/figures')!;
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual(figure);
  });

  it('makes a new board for it when asked', async () => {
    const fetchMock = mount();
    await userEvent.click(await screen.findByRole('radio', { name: /A new board/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Traffic');
    await userEvent.click(screen.getByRole('button', { name: /Add to board/ }));
    await waitFor(() => expect(fetchMock.mock.calls.some((one) => String(one[0]) === '/api/v1/analytics/boards/page_n/figures')).toBe(true));
    const made = fetchMock.mock.calls.find((one) => String(one[0]) === '/api/v1/analytics/boards')!;
    expect(JSON.parse(String((made[1] as RequestInit).body))).toEqual({ title: 'Traffic' });
  });
});
