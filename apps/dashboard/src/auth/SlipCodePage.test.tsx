// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Have a code?": a printed code however it was typed leads into the redeem
 * flow, and a wrong, used or expired one comes back with one answer.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { LoginPage } from './LoginPage.js';
import { ResetPage } from './ResetPage.js';
import { SlipCodePage } from './SlipCodePage.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

const navigate = vi.fn<(to: unknown) => Promise<void>>(() => Promise.resolve());
let search: Record<string, unknown> = {};
let token = 'ABCDE12345';
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate, history: { push: () => undefined }, options: { context: { queryClient: { clear: () => undefined } } } }),
  useSearch: () => search,
  useParams: () => ({ token }),
}));

let options: { names: boolean; codes: boolean };
let reset: () => Response;
let calls: string[];

beforeEach(() => {
  search = {};
  token = 'ABCDE12345';
  calls = [];
  navigate.mockClear();
  options = { names: true, codes: true };
  reset = () => jsonResponse(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid or expired reset token.', requestId: 'r' } });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const url = String(input);
      calls.push(url);
      if (url === '/api/v1/auth/sign-in-options') return Promise.resolve(jsonResponse(200, options));
      if (url === '/api/v1/branding') return Promise.resolve(jsonResponse(200, { data: { appName: 'Adminium', logoUrl: null } }));
      if (url === '/api/v1/setup/state') return Promise.resolve(jsonResponse(200, { data: { required: false, passwordMinLength: 10, databaseConnected: true } }));
      if (url === '/api/v1/auth/password/reset') return Promise.resolve(reset());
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

async function saveNewPassword(): Promise<void> {
  await userEvent.type(await screen.findByLabelText('Password'), 'Correct-Horse-9!');
  await userEvent.type(screen.getByLabelText('Confirm password'), 'Correct-Horse-9!');
  await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
}

describe('the sign-in page', () => {
  it('offers a code where this server has slips', async () => {
    open(<LoginPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Have a code?' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/login/code' });
  });

  it('does not where it has none', async () => {
    options = { names: false, codes: false };
    open(<LoginPage />);
    await screen.findByLabelText('Email');
    await waitFor(() => expect(calls).toContain('/api/v1/auth/sign-in-options'));
    expect(screen.queryByRole('button', { name: 'Have a code?' })).toBeNull();
  });
});

describe('entering a code', () => {
  it.each(['abcde-12345', ' ABCDE 12345 ', 'abcde12345'])('takes %j into the redeem flow', async (typed) => {
    open(<SlipCodePage />);
    await userEvent.type(screen.getByLabelText('Code'), typed);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/reset/$token', params: { token: 'ABCDE12345' } });
  });

  it('asks the server nothing about the code', async () => {
    open(<SlipCodePage />);
    await userEvent.type(screen.getByLabelText('Code'), 'ABCDE-12345');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(calls.filter((url) => url.includes('/auth/password'))).toEqual([]);
  });

  it('asks for something', async () => {
    open(<SlipCodePage />);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Enter the code from your slip.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says one thing for a code that did not work', async () => {
    search = { failed: '1' };
    open(<SlipCodePage />);
    expect((await screen.findByTestId('slip-code-failed')).textContent).toContain('That code doesn’t work');
  });
});

describe('redeeming', () => {
  it.each(['wrong', 'used', 'expired'])('a %s code comes back to the code screen', async () => {
    open(<ResetPage />);
    await saveNewPassword();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login/code', search: { failed: '1' } }));
  });

  it('a mailed link still goes to the expired-link page', async () => {
    token = 'admr_mailed-token';
    open(<ResetPage />);
    await saveNewPassword();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/state/$stateId', params: { stateId: 'expired-link' } }));
  });

  it('a good code goes on to sign in', async () => {
    reset = () => jsonResponse(200, { data: { ok: true } });
    open(<ResetPage />);
    await saveNewPassword();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login', search: { passwordSet: '1' } }));
  });
});
