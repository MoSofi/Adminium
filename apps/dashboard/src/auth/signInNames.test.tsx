// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The sign-in and forgot screens take a name once anybody here has one, and
 * stay the plain email forms otherwise. Forgot never promises a mail to a name.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { ForgotPage } from './ForgotPage.js';
import { LoginPage } from './LoginPage.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: () => Promise.resolve(), history: { push: () => undefined }, options: { context: { queryClient: { clear: () => undefined } } } }),
  useSearch: () => ({}),
}));

let names: boolean | 'broken';
let posted: { url: string; body: unknown }[];

beforeEach(() => {
  names = true;
  posted = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: { body?: string }) => {
      const url = String(input);
      if (url === '/api/v1/auth/sign-in-options') {
        return Promise.resolve(names === 'broken' ? jsonResponse(500, { error: { code: 'INTERNAL', message: 'x', requestId: 'r' } }) : jsonResponse(200, { names }));
      }
      if (url === '/api/v1/branding') return Promise.resolve(jsonResponse(200, { data: { appName: 'Adminium', logoUrl: null } }));
      if (url.startsWith('/api/v1/system/info')) return Promise.resolve(jsonResponse(200, { smtpConfigured: true, runtime: 'server', networkFeaturesAllowed: true }));
      if (url === '/api/v1/auth/login') {
        posted.push({ url, body: JSON.parse(init?.body ?? '{}') });
        return Promise.resolve(jsonResponse(401, { error: { code: 'INVALID_CREDENTIALS', message: 'no', requestId: 'r' } }));
      }
      if (url === '/api/v1/auth/password/forgot') {
        posted.push({ url, body: JSON.parse(init?.body ?? '{}') });
        return Promise.resolve(jsonResponse(200, { data: { ok: true } }));
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url, requestId: 'r' } }));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function open(node: React.ReactNode) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider resolveDir={() => 'ltr'}>{node}</ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('signing in with a name', () => {
  it('takes a bare name once anybody here has one, and says so when it does not match', async () => {
    open(<LoginPage />);
    const field = await screen.findByLabelText('Email or sign-in name');
    await userEvent.type(field, 'noa.hughes');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]!.body).toMatchObject({ email: 'noa.hughes' });
    await screen.findByText('That sign-in name or email and password don’t match.');
  });

  it.each([false, 'broken'] as const)('stays the email form when the answer is %s', async (answer) => {
    names = answer;
    open(<LoginPage />);
    const field = await screen.findByLabelText('Email');
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => url === '/api/v1/auth/sign-in-options')).toBe(true));
    expect(field.getAttribute('type')).toBe('email');
    await userEvent.type(field, 'noa.hughes');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('Enter a valid email address.');
    expect(posted).toEqual([]);
  });
});

describe('forgot with a name', () => {
  it('promises no mail to a bare name, and points at the workplace', async () => {
    open(<ForgotPage />);
    await userEvent.type(await screen.findByLabelText('Email or sign-in name'), 'noa.hughes');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await screen.findByText('What happens next');
    expect(screen.getByText(/ask your workplace for a new sign-in link/)).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
    expect(screen.queryByText(/noa\.hughes/)).toBeNull();
  });

  it('an address still gets the usual answer', async () => {
    open(<ForgotPage />);
    await userEvent.type(await screen.findByLabelText('Email or sign-in name'), 'ana@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await screen.findByText('Check your email');
  });
});
