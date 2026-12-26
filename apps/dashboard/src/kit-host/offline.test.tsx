// SPDX-License-Identifier: MIT
/**
 * The bar of a screen that works without a signal: what it says, the list of
 * saves that wait, and that none is taken off the phone in one press.
 */
import { act, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { KitMounted, OfflineLine, OfflineProps, OfflineQueue } from './contract.js';
import { mount } from './index.js';
import { clearOutsideWords, outsideWords } from './words.js';

const line = (over: Partial<OfflineLine> = {}): OfflineLine => ({ id: 'l1', madeAt: new Date().toISOString(), kind: 'tick', state: 'waiting', quiet: false, meta: { stop: 4 }, refusal: null, ...over });

function queueOf(first: OfflineLine[], over: Partial<OfflineQueue> = {}) {
  let lines = first;
  const listeners = new Set<() => void>();
  const queue: OfflineQueue = {
    lines: () => lines,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    kept: () => 'phone',
    isOld: () => false,
    sendOld: vi.fn(() => Promise.resolve(true)),
    remove: vi.fn(() => Promise.resolve(true)),
    ...over,
  };
  return {
    queue,
    listeners,
    now: (next: OfflineLine[]) =>
      act(() => {
        lines = next;
        for (const listener of listeners) listener();
      }),
  };
}

let mounted: KitMounted<OfflineProps> | null = null;
const put = async (props: Partial<OfflineProps>): Promise<HTMLElement> => {
  const element = document.body.appendChild(document.createElement('div'));
  await act(async () => {
    mounted = await mount('offline', element, { locale: 'en-US', dir: 'ltr', ...props });
  });
  return element;
};
afterEach(() => {
  act(() => mounted?.unmount());
  mounted = null;
  document.body.replaceChildren();
  expect(outsideWords()).toEqual([]);
  clearOutsideWords();
});

describe('the bar of a screen without a signal', () => {
  it('draws nothing while there is nothing to say', async () => {
    await put({ queue: queueOf([line({ state: 'sent' }), line({ id: 'l2', quiet: true })]).queue, keeps: true, asOf: null });
    expect(screen.queryByTestId('kit-offline')).toBeNull();
  });

  it('says since when the rows are, with the day when it was another one', async () => {
    const today = new Date();
    today.setHours(9, 12, 0, 0);
    await put({ asOf: today, keeps: true });
    expect(screen.getByTestId('kit-offline-as-of').textContent).toMatch(/as of 09:12/);
    const before = new Date(today.getTime() - 24 * 3_600_000);
    act(() => mounted!.update({ asOf: before }));
    expect(screen.getByTestId('kit-offline-as-of').textContent).toContain(before.toLocaleDateString('en-US', { month: 'short' }));
    act(() => mounted!.update({ asOf: null }));
    expect(screen.queryByTestId('kit-offline')).toBeNull();
  });

  it('says in red that nothing is kept: the page, or the saves', async () => {
    await put({ keeps: false });
    expect(screen.getByRole('alert').textContent).toMatch(/Nothing is kept on this phone now.*will not open/);
    act(() => mounted!.update({ keeps: true, queue: queueOf([], { kept: () => 'memory' }).queue }));
    expect(screen.getByRole('alert').textContent).toMatch(/lost when this page is closed/);
  });

  it('lists what waits, in the app\'s words and with its time, and follows the queue', async () => {
    const held = queueOf([line(), line({ id: 'l2', state: 'sending', meta: { stop: 5 } })]);
    await put({ queue: held.queue, keeps: true, describe: (one) => `Stop ${String(one.meta['stop'])} delivered` });
    const toggle = screen.getByTestId('kit-offline-toggle');
    expect(toggle.textContent).toBe('2 saves are waiting to be sent');
    expect(screen.queryByRole('list')).toBeNull();
    await userEvent.click(toggle);
    expect(screen.getAllByTestId('kit-offline-line').map((one) => one.querySelector('p')!.textContent)).toEqual(['Stop 4 delivered', 'Stop 5 delivered']);
    expect(screen.getAllByText(/^Made \d\d:\d\d/)).toHaveLength(2);
    // One on its way stays where it is.
    expect(screen.getAllByRole('button', { name: 'Take it off' })).toHaveLength(1);
    held.now([line({ id: 'l2', state: 'sent' })]);
    expect(screen.queryByTestId('kit-offline')).toBeNull();
  });

  it('a save is taken off the phone in two presses', async () => {
    const held = queueOf([line()]);
    await put({ queue: held.queue, keeps: true });
    await userEvent.click(screen.getByTestId('kit-offline-toggle'));
    await userEvent.click(screen.getByRole('button', { name: 'Take it off' }));
    expect(held.queue.remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await userEvent.click(screen.getByRole('button', { name: 'Take it off' }));
    await userEvent.click(screen.getByRole('button', { name: 'Take it off' }));
    expect(held.queue.remove).toHaveBeenCalledExactlyOnceWith('l1');
  });

  it('a refused save says why, and the office can be told; an old one goes only when the person says so', async () => {
    const refused = line({ state: 'refused', refusal: { code: 'STALE', message: 'Somebody changed it.' } });
    const held = queueOf([refused, line({ id: 'l2' })], { isOld: (one) => one.id === 'l2' });
    const onTell = vi.fn();
    await put({ queue: held.queue, keeps: true, onTell });
    expect(screen.getByTestId('kit-offline-toggle').textContent).toContain('1 was not accepted');
    await userEvent.click(screen.getByTestId('kit-offline-toggle'));
    expect(screen.getByText('Not accepted: Somebody changed it.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Tell the office' }));
    expect(onTell).toHaveBeenCalledExactlyOnceWith(refused);
    await userEvent.click(screen.getByRole('button', { name: 'Send it anyway' }));
    expect(held.queue.sendOld).toHaveBeenCalledExactlyOnceWith('l2');
    act(() => mounted!.update({ onTell: undefined, refusal: () => 'The stop was closed at the office.' }));
    expect(screen.queryByRole('button', { name: 'Tell the office' })).toBeNull();
    expect(screen.getByText('Not accepted: The stop was closed at the office.')).toBeTruthy();
  });

  it('offers a newer version once nothing waits', async () => {
    const held = queueOf([line()]);
    const onNewer = vi.fn();
    await put({ queue: held.queue, keeps: true, newer: true, onNewer });
    expect(screen.getByTestId('kit-offline-newer').textContent).toBe('A newer version of this page opens once everything is sent.');
    held.now([]);
    await userEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(onNewer).toHaveBeenCalledOnce();
  });

  it('lets go of the queue when it is taken away', async () => {
    const held = queueOf([line()]);
    await put({ queue: held.queue });
    expect(held.listeners.size).toBe(1);
    act(() => mounted!.unmount());
    expect(held.listeners.size).toBe(0);
  });
});
