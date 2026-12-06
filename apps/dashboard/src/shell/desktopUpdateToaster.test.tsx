// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The update toaster is loaded only where the desktop bridge is (a browser
 * never downloads it), and there it still hears a new version app-wide.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { desktopUpdateFlowReducer } from '../desktop/updates.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

function renderApp(): void {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) =>
      Promise.resolve(String(input).includes('/api/v1/bootstrap') ? jsonResponse(200, { data: makeBootstrap() }) : jsonResponse(200, { data: null })),
    ),
  );
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as { adminiumDesktop?: unknown }).adminiumDesktop;
});

describe('the desktop update toaster', () => {
  it('is loaded on desktop and says a new version is available', async () => {
    let emit: ((event: { type: string; version?: string }) => void) | null = null;
    (window as { adminiumDesktop?: unknown }).adminiumDesktop = {
      onUpdateEvent: (cb: (event: { type: string; version?: string }) => void) => {
        emit = cb;
        return () => undefined;
      },
      setMenuLabels: vi.fn(async () => Promise.resolve()),
    };
    renderApp();
    await waitFor(() => expect(emit).not.toBeNull());
    act(() => emit?.({ type: 'available', version: '9.9.9' }));
    expect(await screen.findByText('A new version of Adminium is available')).toBeTruthy();
  });

  /** A bridge whose update channel the test drives, as the main process's `emitUpdateEvent` does. */
  async function desktopWithUpdates(): Promise<{
    emit: (event: { type: string; version?: string; percent?: number; message?: string }) => void;
    quitAndInstall: ReturnType<typeof vi.fn>;
  }> {
    let push: ((event: { type: string }) => void) | null = null;
    const quitAndInstall = vi.fn(async () => Promise.resolve());
    (window as { adminiumDesktop?: unknown }).adminiumDesktop = {
      onUpdateEvent: (cb: (event: { type: string }) => void) => {
        push = cb;
        return () => undefined;
      },
      quitAndInstall,
      setMenuLabels: vi.fn(async () => Promise.resolve()),
    };
    renderApp();
    await waitFor(() => expect(push).not.toBeNull());
    return { emit: (event) => act(() => push?.(event)), quitAndInstall };
  }

  it('follows a download from the click to "restart now", in one toast', async () => {
    const { emit, quitAndInstall } = await desktopWithUpdates();

    emit({ type: 'available', version: '9.9.9' });
    expect(await screen.findByText('A new version of Adminium is available')).toBeTruthy();

    // The click: said at once, before a byte has come down, and it REPLACES the notice.
    emit({ type: 'downloading', version: '9.9.9' });
    expect(await screen.findByText('Downloading the update in the background')).toBeTruthy();
    expect(screen.getByText('Downloading… 0%')).toBeTruthy();
    expect(screen.queryByText('A new version of Adminium is available')).toBeNull();

    emit({ type: 'progress', percent: 42 });
    expect(await screen.findByText('Downloading… 42%')).toBeTruthy();
    expect(screen.getAllByText('Downloading the update in the background')).toHaveLength(1);

    emit({ type: 'downloaded', version: '9.9.9' });
    expect(await screen.findByText('Update ready to install')).toBeTruthy();
    expect(screen.getByText('Restart Adminium to finish updating.')).toBeTruthy();
    expect(screen.queryByText('Downloading the update in the background')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }));
    expect(quitAndInstall).toHaveBeenCalledOnce();
  });

  it('says a failed download failed, with the short reason the main process sent', async () => {
    const { emit } = await desktopWithUpdates();
    emit({ type: 'downloading' });
    expect(await screen.findByText('Downloading the update in the background')).toBeTruthy();

    emit({ type: 'error', message: 'Cannot download "x", status 404' });
    expect(await screen.findByText('The update could not be downloaded')).toBeTruthy();
    expect(screen.getByText('Cannot download "x", status 404')).toBeTruthy();
    expect(screen.queryByText('Downloading the update in the background')).toBeNull();
  });

  it('uses its own words when a failure carries no reason, and a retry shows the download again', async () => {
    const { emit } = await desktopWithUpdates();
    emit({ type: 'downloading' });
    emit({ type: 'error' });
    expect(await screen.findByText('The download did not finish. You can try again.')).toBeTruthy();

    emit({ type: 'downloading' });
    expect(await screen.findByText('Downloading the update in the background')).toBeTruthy();
    expect(screen.queryByText('The update could not be downloaded')).toBeNull();
  });

  it('a dismissed download toast stays closed while the percent moves, but the outcome still shows', async () => {
    const { emit } = await desktopWithUpdates();
    emit({ type: 'downloading' });
    expect(await screen.findByText('Downloading the update in the background')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByText('Downloading the update in the background')).toBeNull());

    emit({ type: 'progress', percent: 60 });
    expect(screen.queryByText('Downloading… 60%')).toBeNull();

    emit({ type: 'downloaded', version: '9.9.9' });
    expect(await screen.findByText('Update ready to install')).toBeTruthy();
  });

  it('a window opened mid-download shows the download from its first percent', async () => {
    const { emit } = await desktopWithUpdates();
    emit({ type: 'progress', percent: 73 });
    expect(await screen.findByText('Downloading the update in the background')).toBeTruthy();
    expect(screen.getByText('Downloading… 73%')).toBeTruthy();
  });
});

describe('the About card flow', () => {
  it('follows a `downloading` started elsewhere (the menu dialog)', () => {
    const next = desktopUpdateFlowReducer(
      { phase: 'available', version: '9.9.9', percent: 0, errorMessage: 'old' },
      { kind: 'event', event: { type: 'downloading' } },
    );
    expect(next).toEqual({ phase: 'downloading', version: '9.9.9', percent: 0, errorMessage: null });
  });
});
