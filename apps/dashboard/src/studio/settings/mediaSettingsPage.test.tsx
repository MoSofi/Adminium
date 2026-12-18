// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Video players: a fixed list of services, switched on one by one.
 *
 * Worth proving: every service is listed with the host it lets a customer
 * page frame, and no box to type an address into; a switch writes the whole
 * list with that one service moved and the others as they were; a failed save
 * says so and moves nothing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { MediaSettingsPage } from './MediaSettingsPage.js';
import { MEDIA_PLAYERS, type MediaSettings } from './mediaApi.js';

const KNOWN: MediaSettings['known'] = [
  { key: 'youtube', origins: ['https://www.youtube-nocookie.com'] },
  { key: 'vimeo', origins: ['https://player.vimeo.com'] },
  { key: 'bunny', origins: ['https://iframe.mediadelivery.net', 'https://player.mediadelivery.net'] },
  { key: 'mux', origins: ['https://player.mux.com'] },
  { key: 'wistia', origins: ['https://fast.wistia.net'] },
  { key: 'loom', origins: ['https://www.loom.com'] },
  { key: 'cloudflare', origins: ['https://iframe.videodelivery.net'] },
];

let stored: MediaSettings;
let writes: unknown[];
let failWrites = false;

beforeEach(async () => {
  await installTestI18n();
  stored = { players: ['vimeo'], known: KNOWN };
  writes = [];
  failWrites = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/settings/media')) {
        if (method === 'PUT') {
          const body = JSON.parse(init!.body as string) as { players: MediaSettings['players'] };
          writes.push(body);
          if (failWrites) return jsonResponse(500, { error: { code: 'INTERNAL', message: 'no' } });
          stored = { ...stored, players: body.players };
        }
        return jsonResponse(200, { data: stored });
      }
      return jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MediaSettingsPage />
    </QueryClientProvider>,
  );
}

describe('Settings → Video players', () => {
  it('lists every service with the host it frames, and no box to type one into', async () => {
    open();
    expect((await screen.findByRole('switch', { name: 'Allow Vimeo videos' })).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Allow YouTube videos' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getAllByRole('switch')).toHaveLength(MEDIA_PLAYERS.length);
    expect(screen.getByText('Customer pages may frame iframe.mediadelivery.net, player.mediadelivery.net.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('switches one service on, keeping the others as they were', async () => {
    open();
    await userEvent.click(await screen.findByRole('switch', { name: 'Allow YouTube videos' }));
    await waitFor(() => expect(writes).toEqual([{ players: ['youtube', 'vimeo'] }]));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Allow YouTube videos' }).getAttribute('aria-checked')).toBe('true'));
    await userEvent.click(screen.getByRole('switch', { name: 'Allow Vimeo videos' }));
    await waitFor(() => expect(writes.at(-1)).toEqual({ players: ['youtube'] }));
  });

  it('says so when a save fails, and moves nothing', async () => {
    failWrites = true;
    open();
    await userEvent.click(await screen.findByRole('switch', { name: 'Allow Loom videos' }));
    expect((await screen.findByRole('alert')).textContent).toContain('This could not be saved. Try again.');
    expect(screen.getByRole('switch', { name: 'Allow Loom videos' }).getAttribute('aria-checked')).toBe('false');
  });
});
