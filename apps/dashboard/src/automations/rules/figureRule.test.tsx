// SPDX-License-Identifier: AGPL-3.0-only
/**
 * New rule › "A figure crosses a line": a board, one of its single numbers, the side and the line make a figure
 * rule checked every 15 minutes; a list or a table on the board is not offered.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { NewRuleModal } from './NewRuleModal.js';

const count = { v: 2, kind: 'table-query', connectionId: 'conn_1', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }] };

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
  vi.unstubAllGlobals();
});

describe('a figure rule', () => {
  it('watches one of a board’s single numbers against a line', async () => {
    // Everything is seeded: a read that still goes out is left pending.
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(() => undefined)));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(['analytics', 'boards'], { boards: [{ pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales' }], canCreate: true });
    client.setQueryData(['page', 'page_w'], {
      status: 'ok',
      page: {
        config: {
          layout: {
            version: 1,
            items: [
              { i: 'k1', widget: 'kpi', x: 0, y: 0, w: 3, h: 2, config: { title: 'Orders today', binding: { ...count, shape: 'metric+delta' } } },
              { i: 't1', widget: 'table', x: 3, y: 0, w: 9, h: 4, config: { title: 'Latest orders', binding: { ...count, shape: 'rows' } } },
            ],
          },
        },
      },
    });
    const onCreate = vi.fn().mockResolvedValue({ enabled: true });
    render(
      <QueryClientProvider client={client}>
        <NewRuleModal open sources={{ connections: [], templates: [], roles: [] } as never} onClose={vi.fn()} onCreate={onCreate} onDone={vi.fn()} />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByTestId('new-rule-name'), 'Slow day');
    await user.selectOptions(screen.getByTestId('new-rule-trigger'), 'figure');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Board' }), 'page_w');
    const figure = screen.getByRole('combobox', { name: 'Figure' });
    expect([...figure.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['Pick a figure', 'Orders today']);
    await user.selectOptions(figure, 'k1');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Direction' }), 'below');
    expect((screen.getByTestId('new-rule-create') as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'Line' }), '20');
    await user.click(screen.getByTestId('new-rule-create'));
    await waitFor(() => expect(onCreate).toHaveBeenCalled());
    const made = onCreate.mock.calls[0]![0] as { trigger: Record<string, unknown>; graph: { nodes: { title: string }[] } };
    expect(made.trigger).toEqual({ kind: 'figure', connectionId: 'conn_1', descriptor: { ...count, shape: 'metric+delta' }, crosses: 'below', line: 20, schedule: { kind: 'interval', everyMinutes: '15' }, pageId: 'page_w', widgetId: 'k1' });
    expect(made.graph.nodes[0]!.title).toBe('When Orders today crosses a line');
  });
});
