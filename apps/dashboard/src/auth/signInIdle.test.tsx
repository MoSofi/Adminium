// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/login?why=idle`: a person an app's screens signed out for being idle is
 * told why they are back at the sign-in, once, as a status line; every
 * language says it. Without `why`, the page greets as it always did.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { LoginPage } from './LoginPage.js';

const restoreI18n = installTestI18n();
afterAll(restoreI18n);

let search: { why?: 'idle'; passwordSet?: '1' } = {};

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: () => Promise.resolve(), history: { push: () => undefined }, options: { context: { queryClient: { clear: () => undefined } } } }),
  useSearch: () => search,
}));

const LINE = 'You were signed out after a while without use. Nothing was left on screen.';
const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW'];

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const url = String(input);
      if (url === '/api/v1/branding') return Promise.resolve(jsonResponse(200, { data: { appName: 'Adminium', logoUrl: null, showVersion: true } }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url, requestId: 'r' } }));
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function page() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('signed out for being idle', () => {
  it('says so as a status line', () => {
    search = { why: 'idle' };
    page();
    expect(screen.getByRole('status').textContent).toBe(LINE);
  });

  it('says nothing of it on a plain visit', () => {
    search = {};
    page();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('is said in every language', () => {
    const said = LOCALES.map((tag) => {
      const catalogue = JSON.parse(readFileSync(join(__dirname, '../../../../packages/i18n/locales', tag, 'common.json'), 'utf8')) as { auth: { signIn: { idle?: string } } };
      return catalogue.auth.signIn.idle;
    });
    expect(said[0]).toBe(LINE);
    expect(said.every((line) => typeof line === 'string' && line.length > 0)).toBe(true);
    // Each its own words, not English left in place.
    expect(new Set(said).size).toBe(LOCALES.length);
  });
});
