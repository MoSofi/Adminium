// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Boards, router-mounted:
 *
 * - every board the person may open, filtered All / Made here / From apps, each card saying how many figures, when
 *   it was last changed and by whom, where it shows and where it came from;
 * - "New board" names it and opens the builder on it; the ⋯ menu moves a board between the place and Pages;
 * - none yet: one sentence and the one button; History lists the versions by who and when.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import type { BoardChangeView, BoardSummary } from './api.js';
import { changeText, whoText } from './BoardHistory.js';
import { boardLine } from './Boards.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const NOW = Date.UTC(2026, 11, 10, 12);
const weekly: BoardSummary = { pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales', connectionId: 'conn_1', figures: 8, createdAt: NOW - 9 * 86_400_000, updatedAt: NOW - 2 * 3_600_000, editedBy: 'Nadia Brook', place: 'analytics', appKey: null, canEdit: true, canMove: true };
const shop: BoardSummary = { ...weekly, pageId: 'page_s', slug: 'shop-dashboard', title: 'Shop dashboard', figures: 5, place: null, appKey: 'shop', canMove: false, editedBy: null };

let boards: BoardSummary[];
let canCreate: boolean;
let fetchMock: ReturnType<typeof vi.fn>;

function stub(): void {
  fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input);
    const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
    if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ systemActions: [] }) });
    if (url === '/api/v1/analytics/place') return ok({ data: { zone: 'UTC', reach: 'reachable', counting: { on: true, since: null } } });
    if (url === '/api/v1/analytics/boards' && (init?.method ?? 'GET') === 'GET') return ok({ data: { boards, canCreate } });
    if (url === '/api/v1/analytics/boards') return ok({ data: { pageId: 'page_n', slug: 'christmas' } });
    if (url.endsWith('/place')) return ok({ data: { pageId: 'page_w', place: null } });
    if (url.endsWith('/c1/version')) return ok({ data: { layout: { version: 1, items: [{ i: 'a', widget: 'kpi', x: 0, y: 0, w: 6, h: 3, config: { title: 'Revenue' } }, { i: 'b', widget: 'kpi', x: 6, y: 0, w: 6, h: 3, config: { title: 'Orders' } }] } } });
    if (url.endsWith('/c1/restore')) return ok({ data: { revision: 5, changeId: 'c3' } });
    if (url.endsWith('/board-changes')) {
      const changes: BoardChangeView[] = [
        { id: 'c2', tool: 'add_to_board', summary: { figures: [{ id: 'c', title: 'Orders today' }], fields: ['figure'] }, userId: 'u', userName: 'Owen Reyes', createdAt: NOW - 2 * 60_000, undoneAt: 0, undo: 'available' },
        { id: 'c1', tool: 'layout', summary: { figures: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], fields: ['moved'] }, userId: 'u', userName: 'Owen Reyes', createdAt: NOW - 12 * 60_000, undoneAt: 0, undo: 'available' },
      ];
      return ok({ data: { revision: 4, changes } });
    }
    return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${url}` } }));
  });
  vi.stubGlobal('fetch', fetchMock);
}

async function renderAt(path: string, testId: string) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByTestId(testId);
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
  boards = [weekly, shop];
  canCreate = true;
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  reset();
});

describe('the Boards', () => {
  it('lists every board, filtered by where it came from', async () => {
    await renderAt('/analytics?tab=boards', 'analytics-boards');
    expect(screen.getByText('2 boards you may open')).toBeTruthy();
    const card = screen.getByRole('heading', { name: 'Weekly sales' }).closest('article')!;
    expect(within(card as HTMLElement).getByText('Analytics')).toBeTruthy();
    expect(within(card as HTMLElement).getByText('Made here')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'From apps' }));
    expect(screen.queryByRole('heading', { name: 'Weekly sales' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Shop dashboard' })).toBeTruthy();
  });

  it('names a new board, then opens the builder on it', async () => {
    const router = await renderAt('/analytics?tab=boards', 'analytics-boards');
    await userEvent.click(screen.getByRole('button', { name: /New board/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'Christmas');
    await userEvent.click(screen.getByRole('button', { name: /Make board/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/christmas'));
    expect((router.state.location.search as Record<string, unknown>)['edit']).toBe('board');
    const made = fetchMock.mock.calls.find((call) => String(call[0]) === '/api/v1/analytics/boards' && (call[1] as RequestInit | undefined)?.method === 'POST')!;
    expect(JSON.parse(String((made[1] as RequestInit).body))).toEqual({ title: 'Christmas' });
  });

  it('moves a board to Pages from its menu, and shows its History', async () => {
    await renderAt('/analytics?tab=boards', 'analytics-boards');
    await userEvent.click(screen.getByRole('button', { name: 'Weekly sales: more' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Move to Pages/ }));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => String(call[0]) === '/api/v1/analytics/boards/page_w/place')).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Weekly sales: more' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /History/ }));
    const history = await screen.findByTestId('board-history');
    expect(await within(history).findByText('Moved 2 figures')).toBeTruthy();
    // The newest is the board as it is; any older one can be looked at, then put back as a new version.
    expect(within(history).getByText('Now')).toBeTruthy();
    await userEvent.click(within(history).getByRole('button', { name: /Moved 2 figures/ }));
    expect(await within(history).findByRole('img', { name: 'This version: Revenue, Orders' })).toBeTruthy();
    await userEvent.click(within(history).getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => String(call[0]) === '/api/v1/pages/page_w/board-changes/c1/restore')).toBe(true));
  });

  it('says what to do when there are none, with the one button for who may', async () => {
    boards = [];
    await renderAt('/analytics?tab=boards', 'analytics-boards-empty');
    expect(screen.getByText('No boards yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: /New board/ })).toBeTruthy();
  });
});

describe('the words of a board', () => {
  it('says what a card holds and where it came from', () => {
    expect(boardLine(weekly, null, NOW, 'en-US')).toBe('8 figures · Edited 2 hours ago by Nadia Brook');
    expect(boardLine(shop, 'Shop', NOW, 'en-US')).toBe('5 figures · From the Shop app');
    expect(boardLine({ ...weekly, place: 'overview' }, null, NOW, 'en-US')).toBe('8 figures · Saved from Overview on Dec 1');
  });

  it('says what a version did and who made it', () => {
    const base: BoardChangeView = { id: 'c', tool: 'add_figure', summary: { figures: [{ id: 'a', title: 'Sales' }], fields: ['figure'] }, userId: 'u', userName: 'Nadia Brook', createdAt: NOW, undoneAt: 0, undo: 'available' };
    expect(changeText(base)).toBe('Added “Sales”');
    expect(whoText(base)).toBe('Milo, asked by Nadia');
    expect(whoText({ ...base, tool: 'layout' })).toBe('Nadia Brook');
    expect(changeText({ ...base, tool: 'make_board' })).toBe('Made the board');
  });
});
