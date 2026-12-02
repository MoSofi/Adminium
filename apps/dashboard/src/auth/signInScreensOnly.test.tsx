// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Someone who opens only an app's own screens (a till's cashier) signs in on
 * the dashboard's address with nowhere named to go: they land on their
 * screens, as a document, without the dashboard drawn on the way. Everybody
 * else lands in the dashboard as before, with the bootstrap asked once.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { storeChallenge } from './authApi.js';
import { LoginPage } from './LoginPage.js';
import { OtpPage } from './OtpPage.js';
import { screensOpenUrl } from './screensLanding.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

const push = vi.fn();
let search: { returnTo?: string | undefined; next?: string | undefined } = {};

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: () => Promise.resolve(), history: { push }, options: { context: { queryClient: { clear: () => undefined } } } }),
  useSearch: () => search,
}));

const USER = { id: 'usr_1', name: 'Cara Cashier', email: 'cara@example.com' };
let bootstrapReply: { status: number; body: unknown };
const assign = vi.fn();
const original = window.location;
let fetched: string[] = [];

const screensOnly = (openUrl: unknown) => ({
  status: 403,
  body: { error: { code: 'APP_SCREENS_ONLY', message: 'This account opens its app’s own screens, not the dashboard.', requestId: 'r', details: { openUrl } } },
});

beforeEach(() => {
  push.mockReset();
  assign.mockReset();
  fetched = [];
  search = {};
  bootstrapReply = screensOnly('/apps/clients/staff/');
  Object.defineProperty(window, 'location', { configurable: true, value: { ...original, assign } });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const url = String(input);
      fetched.push(url);
      if (url === '/api/v1/branding') return Promise.resolve(jsonResponse(200, { data: { appName: 'Adminium', logoUrl: null, showVersion: true } }));
      if (url === '/api/v1/auth/login') return Promise.resolve(jsonResponse(200, { data: { user: USER } }));
      if (url === '/api/v1/auth/2fa/verify') return Promise.resolve(jsonResponse(200, { data: { user: USER } }));
      if (url === '/api/v1/bootstrap') return Promise.resolve(jsonResponse(bootstrapReply.status, bootstrapReply.body));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url, requestId: 'r' } }));
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  Object.defineProperty(window, 'location', { configurable: true, value: original });
});

async function signIn() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('Turn any database into a dashboard.');
  await userEvent.type(screen.getByLabelText('Email'), 'cara@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'tillroll2026');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('signing in as someone who opens only an app’s screens', () => {
  it('lands on their screens, never pushing the dashboard', async () => {
    await signIn();
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/apps/clients/staff/'));
    expect(push).not.toHaveBeenCalled();
  });

  it('lands on their app’s own staff address when it has one', async () => {
    bootstrapReply = screensOnly('https://till.example.test/');
    await signIn();
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://till.example.test/'));
    expect(push).not.toHaveBeenCalled();
  });

  it('follows no address that is not a path or a web address', async () => {
    bootstrapReply = screensOnly('javascript:alert(1)');
    await signIn();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/'));
    expect(assign).not.toHaveBeenCalled();
  });

  it('still follows a `next` naming their screens, without asking the dashboard', async () => {
    search = { next: '/apps/clients/staff/orders/7' };
    await signIn();
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/apps/clients/staff/orders/7'));
    expect(fetched).not.toContain('/api/v1/bootstrap');
  });

  it('lands there after the second step of a two-step sign-in too', async () => {
    storeChallenge('chl_1', undefined);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ThemeProvider>
          <OtpPage />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole('textbox', { name: /One-time code/ }));
    // Six digits send the code on their own.
    await userEvent.keyboard('123456');
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/apps/clients/staff/'));
    expect(push).not.toHaveBeenCalled();
  });
});

describe('signing in as anybody else', () => {
  it('lands in the dashboard, with the bootstrap asked once and kept', async () => {
    bootstrapReply = { status: 200, body: { data: { csrfToken: 'tok', nav: [] } } };
    await signIn();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/'));
    expect(assign).not.toHaveBeenCalled();
    expect(fetched.filter((url) => url === '/api/v1/bootstrap')).toHaveLength(1);
  });

  it('lands in the dashboard when the bootstrap cannot be read: the dashboard says why', async () => {
    bootstrapReply = { status: 500, body: { error: { code: 'INTERNAL', message: 'down', requestId: 'r' } } };
    await signIn();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/'));
    expect(fetched.filter((url) => url === '/api/v1/bootstrap')).toHaveLength(1);
  });
});

describe('the address of someone’s screens, as the server sends it', () => {
  it('is followed as a path of this origin, or an http(s) address', () => {
    for (const ok of ['/apps/clients/staff/', '/apps/clients/north/staff/', 'https://till.example.test/', 'http://till.example.test/']) expect(screensOpenUrl(ok), ok).toBe(ok);
  });

  it('is never followed elsewhere', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'javascript:alert(1)', 'data:text/html,x', 'https://user:pw@till.example.test/', 'till.example.test', '', null, undefined, 42]) {
      expect(screensOpenUrl(bad), String(bad)).toBeNull();
    }
  });
});
