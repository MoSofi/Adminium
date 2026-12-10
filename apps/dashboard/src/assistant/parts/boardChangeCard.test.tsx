// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Milo's change to a board, under its answer: the sentence, Undo for a day, "Undone" once it is; a refused Undo
 * says the board changed since and links to its History; the newest answer's board is read again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { AssistantBoardChange } from '../api.js';
import { readAnswer } from '../api.js';
import { BoardChangeCard } from './BoardChangeCard.js';

const change: AssistantBoardChange = {
  pageId: 'page_w',
  slug: 'weekly-sales',
  title: 'Weekly sales',
  changeId: 'chg_1',
  tool: 'add_figure',
  summary: { figures: [{ id: 'f1', title: 'Sales by product' }], fields: ['added'] },
};

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(status: number, fresh = true) {
  const fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(status === 200 ? jsonResponse(200, { data: { removed: false, revision: 3, changeId: 'chg_1' } }) : jsonResponse(409, { error: { code: 'BOARD_UNDO_REFUSED', message: 'changed' } })),
  );
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const router = createRouter({ history: createMemoryHistory({ initialEntries: ['/'] }), routeTree: createRootRoute({ component: () => <BoardChangeCard change={change} fresh={fresh} /> }) });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { fetchMock, invalidate };
}

describe('a board change by Milo', () => {
  it('reads from the stored answer', () => {
    expect(readAnswer({ boards: [change, { pageId: 'x' }] })?.boards).toEqual([change]);
    expect(readAnswer({})?.boards).toEqual([]);
  });

  it('says what it did, reads the board again, and undoes it', async () => {
    const { fetchMock, invalidate } = mount(200);
    expect(await screen.findByRole('region', { name: 'Change made by Milo' })).toBeTruthy();
    expect(screen.getByText('I added “Sales by product” to Weekly sales.')).toBeTruthy();
    expect(screen.getByText('Undo lasts 24 hours')).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['page', 'page_w'] });
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Undone')).toBeTruthy();
    expect(String(fetchMock.mock.calls[0]![0])).toBe('/api/v1/pages/page_w/board-changes/chg_1/undo');
  });

  it('says why when the board changed since, with the way to its History', async () => {
    mount(409, false);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText(/Undo isn’t possible: the board changed since\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open history' }).getAttribute('href')).toMatch(/^\/analytics\?tab=boards&board=weekly-sales&history=/);
  });
});
