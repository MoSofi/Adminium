// SPDX-License-Identifier: MIT
/** "Work it out again" from an add-on's page: what is sent, what comes back, and that the page's lists are read again. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Suspense, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures.js';
import { AddOnKeyContext } from './data-kit/context.js';
import { useWorkOutAgain } from './data-kit/again.js';

const KIT = {
  connectionId: 'cnx_1',
  tables: { taps: { id: 'public.rota_taps', can: { read: true, create: false, update: false, delete: false }, unreadable: [] } },
  hosts: [{ tableRef: 'shop:orders', id: 'public.shop_orders', label: 'Orders', via: 'posting' }],
  has: {},
};

async function page(answer: () => Response) {
  const sent: { path: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const path = decodeURIComponent(new URL(String(input), 'http://adminium.test').pathname);
      if (path === '/api/v1/add-ons/rota/kit') return jsonResponse(200, KIT);
      sent.push({ path, body: JSON.parse(String(init?.body)) });
      return answer();
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const again = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AddOnKeyContext.Provider value="rota">
        <Suspense fallback={null}>{children}</Suspense>
      </AddOnKeyContext.Provider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => useWorkOutAgain('hours'), { wrapper });
  await waitFor(() => expect(result.current).not.toBeNull());
  return { sent, again, result };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a row worked out again from a page', () => {
  it('is asked for by its real table, and the lists are read again', async () => {
    const { sent, again, result } = await page(() => jsonResponse(200, { state: 'made', rows: 2 }));
    await act(async () => expect(await result.current.ask({ table: 'taps', key: 7, posting: 'worked-out' })).toEqual({ state: 'made', rows: 2 }));
    await act(async () => void (await result.current.ask({ table: 'shop:orders', key: '9', posting: 'paid' })));
    expect(sent).toEqual([
      { path: '/api/v1/ledgers/rota/hours/again', body: { connectionId: 'cnx_1', table: 'public.rota_taps', row: '7', posting: 'worked-out' } },
      { path: '/api/v1/ledgers/rota/hours/again', body: { connectionId: 'cnx_1', table: 'public.shop_orders', row: '9', posting: 'paid' } },
    ]);
    expect(again).toHaveBeenCalledWith({ queryKey: ['data', 'cnx_1'] });
    expect(result.current).toMatchObject({ asking: false, error: null });
  });

  it('a refusal of the code is an answer; a missing right is an error the page can show', async () => {
    const refused = await page(() => jsonResponse(200, { state: 'refused', rows: 0, reason: 'planner-failed' }));
    await act(async () => expect(await refused.result.current.ask({ table: 'taps', key: 7, posting: 'worked-out' })).toMatchObject({ state: 'refused', reason: 'planner-failed' }));
    expect(refused.again).not.toHaveBeenCalled();
    const denied = await page(() => jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'Working a row out again takes the right to correct it.', requestId: 'req_t' } }));
    await act(async () => expect(denied.result.current.ask({ table: 'taps', key: 7, posting: 'worked-out' })).rejects.toThrow());
    expect(denied.result.current.error).toMatchObject({ code: 'FORBIDDEN' });
    await expect(denied.result.current.ask({ table: 'nowhere', key: 1, posting: 'worked-out' })).rejects.toThrow('"nowhere" is not a table of rota');
  });
});
