// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "This change shows more to anyone": a site change that opens a table, or more of it, said in the server's words,
 * the safe answer first; both answers, and how the card stands after each.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import type { DesignerCard } from '../api.js';
import { SiteReachCard } from './chat.js';

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => cleanup());

type Reach = Extract<DesignerCard, { type: 'site-reach' }>;
const more: Reach = { id: 'reach-1', type: 'site-reach', table: { ref: 'menu_items', label: 'Menu items' }, columns: [{ ref: 'allergens', label: 'allergens' }], opens: false, rows: false };

function draw(over: Partial<Parameters<typeof SiteReachCard>[0]> = {}) {
  const onShow = vi.fn();
  const onDont = vi.fn();
  render(<SiteReachCard card={more} answered={false} busy={false} onShow={onShow} onDont={onDont} {...over} />);
  return { onShow, onDont };
}

describe('a site change that shows more to anyone', () => {
  it('names the table and what it adds, and offers the safe answer first', async () => {
    const { onShow, onDont } = draw();
    expect(screen.getByRole('alert', { name: 'This change shows more to anyone' })).toBeTruthy();
    expect(screen.getByText('Menu items: + allergens')).toBeTruthy();
    expect(screen.getByText('Visitors will see this column on every page that lists Menu items.')).toBeTruthy();
    const buttons = screen.getAllByRole('button').map((button) => button.textContent);
    expect(buttons).toEqual(['Don’t', 'Show it']);
    await userEvent.click(screen.getByRole('button', { name: 'Don’t' }));
    expect(onDont).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
    expect(onShow).toHaveBeenCalledOnce();
  });

  it('says a table opened with all it shows, and rows its filters kept back', () => {
    draw({ card: { ...more, columns: [{ ref: 'name', label: 'name' }, { ref: 'price', label: 'price' }], opens: true, rows: true } });
    expect(screen.getByText('Menu items: name, price')).toBeTruthy();
    expect(screen.getByText('Visitors will see these columns on every page that lists Menu items.')).toBeTruthy();
    expect(screen.getByText('Rows its filters kept back may show too.')).toBeTruthy();
  });

  it('stands as answered, or unanswered, with no buttons', () => {
    draw({ answered: true, accepted: true });
    expect(screen.getByText('Shown.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
    cleanup();
    draw({ answered: true, accepted: false });
    expect(screen.getByText('Not shown.')).toBeTruthy();
    cleanup();
    draw({ closed: true });
    expect(screen.getByText('No answer was given.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
});
