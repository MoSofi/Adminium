// SPDX-License-Identifier: MIT
/**
 * A public demo as people see it: the accounts on the sign-in page, one press
 * each; what a demo with no copy to give says; and the setup's screens saying
 * why they are locked. Any other server shows none of it.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { install } from '../app/refusalWords.js';
import { setRefusalWords } from '../app/refusals.js';
import { LoginPage } from '../auth/LoginPage.js';
import { installTestI18n } from '../i18n/testing.js';
import { offByOperatorWords } from '../settings/OffByOperator.js';
import { StudioGuard } from '../studio/StudioGuard.js';
import { jsonResponse } from '../test/fixtures.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => () => Promise.resolve(),
  useRouter: () => ({ navigate: () => Promise.resolve(), history: { push: () => undefined }, options: { context: { queryClient: { clear: () => undefined } } } }),
  useSearch: () => ({}),
}));

const ACCOUNTS = [
  { label: 'Owner', email: 'owner@example.com', password: 'demo-password' },
  { label: 'Staff', email: 'staff@example.com', password: 'demo-password' },
];
let demo: { accounts: typeof ACCOUNTS } | null;
let systemActions: string[];
let refuse: { status: number; code: string } | null;
let logins: unknown[];

beforeEach(async () => {
  demo = { accounts: ACCOUNTS };
  systemActions = ['audit.read'];
  refuse = null;
  logins = [];
  await install();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: { body?: string }) => {
      const url = String(input);
      if (url === '/api/v1/system/info') return Promise.resolve(jsonResponse(200, { version: '1.0.0', smtpConfigured: false, demo }));
      if (url === '/api/v1/bootstrap') return Promise.resolve(jsonResponse(200, { data: { roles: ['super-admin'], systemActions } }));
      if (url === '/api/v1/auth/login') {
        logins.push(JSON.parse(init?.body ?? '{}'));
        if (refuse !== null) return Promise.resolve(jsonResponse(refuse.status, { error: { code: refuse.code, message: 'In English.', requestId: 'r' } }));
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url, requestId: 'r' } }));
    }),
  );
});
afterEach(() => {
  setRefusalWords(null);
  vi.unstubAllGlobals();
});

function show(ui: React.ReactNode) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <Suspense fallback="loading">{ui}</Suspense>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('the sign-in page', () => {
  it('lists the demo’s accounts, and one press signs in as that person', async () => {
    show(<LoginPage />);
    expect(await screen.findByRole('region', { name: 'This is a demo' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Sign in as Staff/ }));
    expect(logins).toEqual([expect.objectContaining({ email: 'staff@example.com', password: 'demo-password' })]);
  });

  it('says which it is when there is no copy to give', async () => {
    refuse = { status: 429, code: 'DEMO_LIMIT' };
    show(<LoginPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Sign in as Owner/ }));
    expect(await screen.findByText('Too many demos were started from this network. Try again in an hour.')).toBeTruthy();
  });

  it('shows no accounts on any other server', async () => {
    demo = null;
    show(<LoginPage />);
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url) === '/api/v1/system/info')).toBe(true));
    expect(screen.queryByText('This is a demo')).toBeNull();
  });
});

describe('the setup’s screens', () => {
  it('say that the setup is locked, by role and by right, and open what the demo keeps', async () => {
    show(
      <>
        <StudioGuard>by role</StudioGuard>
        <StudioGuard requires="users.manage">by right</StudioGuard>
        <StudioGuard requires="audit.read">the audit log</StudioGuard>
      </>,
    );
    expect(await screen.findAllByRole('heading', { name: 'The setup is locked in this demo' })).toHaveLength(2);
    expect(screen.queryByText('by role')).toBeNull();
    expect(screen.queryByText('by right')).toBeNull();
    expect(screen.getByText('the audit log')).toBeTruthy();
  });

  it('open as ever on any other server', async () => {
    demo = null;
    show(<StudioGuard>by role</StudioGuard>);
    expect(await screen.findByText('by role')).toBeTruthy();
  });

  it('a refused change says why', () => {
    expect(offByOperatorWords('setupWrites', 'demo-mode')).toBe('This is a demo, so its setup cannot be changed. Records can.');
    expect(offByOperatorWords('mailOut', 'demo-mode')).toBe('This is switched off in the demo.');
  });
});
