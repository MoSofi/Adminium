// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Is this your staff record?": nothing happens on opening the link, it names
 * nobody, and an expired, used or somebody else's link all read the same.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { ConfirmPersonPage } from './ConfirmPersonPage.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

const TOKEN = 'admp_test-token';
const navigate = vi.fn(() => Promise.resolve());
const clear = vi.fn();
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate, history: { push: () => undefined }, options: { context: { queryClient: { clear } } } }),
  useParams: () => ({ token: 'admp_test-token' }),
}));

let session: () => Response;
let confirmReply: () => Response;
let calls: string[] = [];
const refused = (status: number, code: string) => jsonResponse(status, { error: { code, message: 'This link is no longer valid.', requestId: 'r' } });
const ana = () => jsonResponse(200, { data: { user: { id: 'usr_1', name: 'Ana Silva', email: 'ana@example.test' }, roles: [] } });

beforeEach(() => {
  calls = [];
  navigate.mockClear();
  clear.mockClear();
  session = ana;
  confirmReply = () => jsonResponse(200, { row: '42' });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const url = String(input);
      calls.push(url);
      if (url === '/api/v1/branding') return Promise.resolve(jsonResponse(200, { data: { appName: 'Adminium', logoUrl: null } }));
      if (url === '/api/v1/auth/session') return Promise.resolve(session());
      if (url === '/api/v1/me/person-link/confirm') return Promise.resolve(confirmReply());
      if (url === '/api/v1/auth/logout') return Promise.resolve(jsonResponse(200, { data: { ok: true } }));
      return Promise.resolve(refused(404, 'NOT_FOUND'));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function open() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider resolveDir={() => 'ltr'}>
        <ConfirmPersonPage />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('the confirm page', () => {
  it('does nothing on opening, whoever is signed in', async () => {
    open();
    await screen.findByTestId('confirm-person-yes');
    expect(calls).not.toContain('/api/v1/me/person-link/confirm');
  });

  it('asks somebody signed out to sign in, and comes back here', async () => {
    session = () => refused(401, 'UNAUTHENTICATED');
    open();
    await userEvent.click(await screen.findByTestId('confirm-person-sign-in'));
    expect(navigate).toHaveBeenCalledWith({ to: '/login', search: { returnTo: `/account/confirm-person/${TOKEN}` } });
    expect(calls).not.toContain('/api/v1/me/person-link/confirm');
  });

  it('names no person, row or app before they have proved who they are', async () => {
    session = () => refused(401, 'UNAUTHENTICATED');
    open();
    const page = await screen.findByTestId('confirm-person');
    await screen.findByTestId('confirm-person-sign-in');
    expect(page.textContent).not.toMatch(/Ana|42|example\.test/);
  });

  it('confirms only when the holder presses the button', async () => {
    open();
    const yes = await screen.findByTestId('confirm-person-yes');
    expect(screen.getByTestId('confirm-person').textContent).toContain('Ana Silva');
    await userEvent.click(yes);
    await screen.findByTestId('confirm-person-continue');
    expect(calls.filter((url) => url === '/api/v1/me/person-link/confirm')).toHaveLength(1);
    expect(screen.getByTestId('confirm-person').textContent).not.toContain('42');
  });

  it('reads the same for an expired, a used, a replaced and somebody else\'s link', async () => {
    confirmReply = () => refused(410, 'CONFLICT');
    open();
    await userEvent.click(await screen.findByTestId('confirm-person-yes'));
    const dead = await screen.findByTestId('confirm-person-dead');
    expect(dead.textContent).toContain('expired');
    expect(dead.textContent).toContain('different account');
    expect(screen.queryByTestId('confirm-person-yes')).toBeNull();
  });

  it('lets them sign in as somebody else from a dead link', async () => {
    confirmReply = () => refused(410, 'CONFLICT');
    open();
    await userEvent.click(await screen.findByTestId('confirm-person-yes'));
    await userEvent.click(await screen.findByTestId('confirm-person-other'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login', search: { returnTo: `/account/confirm-person/${TOKEN}` } }));
    expect(calls).toContain('/api/v1/auth/logout');
    expect(clear).toHaveBeenCalled();
  });

  it('a failure that is not the link leaves the button to try again', async () => {
    confirmReply = () => refused(500, 'INTERNAL');
    open();
    await userEvent.click(await screen.findByTestId('confirm-person-yes'));
    await screen.findByText('That did not work. Try again.');
    expect(screen.getByTestId('confirm-person-yes')).toBeTruthy();
  });

  it('signed out while on the page: asks them to sign in again', async () => {
    confirmReply = () => refused(401, 'UNAUTHENTICATED');
    open();
    const yes = await screen.findByTestId('confirm-person-yes');
    session = () => refused(401, 'UNAUTHENTICATED');
    await userEvent.click(yes);
    await screen.findByTestId('confirm-person-sign-in');
  });
});
