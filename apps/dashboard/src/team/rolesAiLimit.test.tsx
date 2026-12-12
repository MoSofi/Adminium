// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "AI limit per run (tokens)" beside "Fill translations with AI": one number
 * field per role that may fill without "Run AI assist", saved through the
 * limits route; empty clears the role's own limit.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import { ShellHarness } from '../test/shellHarness.js';
import { RolesPage } from './RolesPage.js';

const ROLES = [
  { id: 'role_sa', slug: 'super-admin', name: 'Super Admin', description: null, isBuiltin: true, memberCount: 1, createdAt: 1, updatedAt: 1 },
  { id: 'role_admin', slug: 'admin', name: 'Admin', description: null, isBuiltin: true, memberCount: 1, createdAt: 1, updatedAt: 1 },
  { id: 'role_tr', slug: 'translator', name: 'Translator', description: null, isBuiltin: false, memberCount: 2, createdAt: 1, updatedAt: 1 },
];

const LIMITS = {
  default: 200_000,
  roles: [
    { id: 'role_sa', name: 'Super Admin', slug: 'super-admin', tokens: null, fills: true, chooses: true },
    { id: 'role_admin', name: 'Admin', slug: 'admin', tokens: null, fills: true, chooses: true },
    { id: 'role_tr', name: 'Translator', slug: 'translator', tokens: 60_000, fills: true, chooses: false },
  ],
};

function installFetch(catalogKeys: string[]) {
  const puts: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/i18n/ai/limits/') && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as { tokens: number | null };
        puts.push({ url, body });
        return Promise.resolve(jsonResponse(200, { ...LIMITS, roles: LIMITS.roles.map((one) => (one.id === 'role_tr' ? { ...one, tokens: body.tokens } : one)) }));
      }
      if (url === '/api/v1/i18n/ai/limits') return Promise.resolve(jsonResponse(200, LIMITS));
      if (url === '/api/v1/roles') return Promise.resolve(jsonResponse(200, { roles: ROLES }));
      if (url === '/api/v1/roles/grantable') return Promise.resolve(jsonResponse(200, { all: true, grants: [] }));
      if (url.startsWith('/api/v1/bootstrap')) return Promise.resolve(jsonResponse(200, { data: makeBootstrap({}) }));
      if (url === '/api/v1/permissions/catalog') {
        return Promise.resolve(
          jsonResponse(200, {
            system: catalogKeys.map((key) => ({ key, label: key, category: 'operations' })),
            tableActions: ['read'],
            pageActions: ['view'],
          }),
        );
      }
      if (/^\/api\/v1\/roles\/role_\w+\/permissions$/.test(url)) return Promise.resolve(jsonResponse(200, { roleId: 'x', grants: [] }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: url } }));
    }),
  );
  return puts;
}

function renderRoles() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ShellHarness>
        <Suspense fallback={null}>
          <RolesPage />
        </Suspense>
      </ShellHarness>
    </QueryClientProvider>,
  );
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());
afterEach(() => vi.unstubAllGlobals());

describe('RolesPage — the AI limit per run', () => {
  it('names the permission row, and gives a field only to a role that fills without “Run AI assist”', async () => {
    const puts = installFetch(['system:translations:ai', 'system:llm:run']);
    renderRoles();
    expect(await screen.findByText('Fill translations with AI')).toBeTruthy();
    const box = await screen.findByTestId('roles-ai-limits');
    expect(box.textContent).toContain('AI limit per run (tokens)');
    expect(box.textContent).toContain('200,000');
    const inputs = within(box).getAllByTestId('ai-limit-input');
    expect(inputs).toHaveLength(1);
    const field = inputs[0] as HTMLInputElement;
    expect(field.value).toBe('60000');
    expect(within(box).getByLabelText('Translator')).toBe(field);

    const user = userEvent.setup();
    await user.clear(field);
    await user.type(field, '80000{Enter}');
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ url: '/api/v1/i18n/ai/limits/role_tr', body: { tokens: 80_000 } });

    await user.clear(field);
    await user.type(field, '12');
    expect(within(box).getByRole('alert').textContent).toContain('A whole number from 1,000 to 50,000,000');
    expect((within(box).getByTestId('ai-limit-save') as HTMLButtonElement).disabled).toBe(true);

    await user.clear(field);
    await user.click(within(box).getByTestId('ai-limit-save'));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]?.body).toEqual({ tokens: null });
  });

  it('is absent where the permission is not offered', async () => {
    installFetch(['system:users:manage']);
    renderRoles();
    await screen.findByTestId('roles-matrix');
    expect(screen.queryByTestId('roles-ai-limits')).toBeNull();
  });
});
