// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The app's toasts (`toasts.tsx`): the queue is held from the first paint, the stack that draws it is its own chunk.
 *
 * - nothing is drawn, and no "Notifications" region exists, before the first toast;
 * - toasts queued before the stack's chunk is in are not dropped: each is drawn when it lands, as its own `status`
 *   (an error as an `alert`), which is what a screen reader announces;
 * - their time waits for the stack: a toast queued while the chunk is still on its way is not dismissed before it
 *   was ever drawn, and runs once it is.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Toasts = typeof import('./toasts.js');
type Pushed = { title: string; variant: 'success' | 'error' | 'info' }[];

/** The module afresh for each test: its lazy stack has not come in yet, as on a first paint. */
let toasts: Toasts;
beforeEach(async () => {
  vi.resetModules();
  toasts = await import('./toasts.js');
});

function Wrap({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <toasts.AppToastProvider>{children}</toasts.AppToastProvider>
    </QueryClientProvider>
  );
}

/** Queues its toasts as it mounts: before the stack's chunk can have come in. */
function PushesOnMount({ pushed }: { pushed: Pushed }) {
  const queue = toasts.useAppToasts();
  useEffect(() => {
    for (const toast of pushed) queue.push(toast);
    // Once, on mount.
  }, []);
  return <span data-testid="queued">{queue.toasts.length}</span>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the app’s toasts', () => {
  it('draws nothing, and has no region, before the first toast', () => {
    render(
      <Wrap>
        <p>page</p>
      </Wrap>,
    );
    expect(screen.queryByRole('region', { name: 'Notifications' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('draws the toasts queued before its chunk came in, each announced as its own status or alert', async () => {
    render(
      <Wrap>
        <PushesOnMount
          pushed={[
            { title: 'Saved the row', variant: 'success' },
            { title: 'Could not send the email', variant: 'error' },
          ]}
        />
      </Wrap>,
    );
    // Queued, not yet drawn: the stack's chunk is still on its way.
    expect(screen.queryByText('Saved the row')).toBeNull();
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const status = within(region).getByRole('status');
    expect(status.textContent).toContain('Saved the row');
    expect(within(region).getByRole('alert').textContent).toContain('Could not send the email');
  });

  it('holds a toast’s time until the stack has drawn it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(
      <Wrap>
        <PushesOnMount pushed={[{ title: 'Moved the card', variant: 'success' }]} />
      </Wrap>,
    );
    // Far past a success toast's 2.6 s while the stack is not drawn yet: it waits in the queue.
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('queued').textContent).toBe('1');
    vi.useRealTimers();
    expect((await screen.findByRole('status')).textContent).toContain('Moved the card');
    // Drawn, its 2.6 s run from now: it goes by itself.
    await waitFor(() => expect(screen.queryByText('Moved the card')).toBeNull(), { timeout: 5000 });
    expect(screen.getByTestId('queued').textContent).toBe('0');
  });
});
