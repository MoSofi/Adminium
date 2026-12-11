// SPDX-License-Identifier: AGPL-3.0-only
/**
 * /settings/translations integration: super-admin gating, the key browser,
 * saving an override, resetting to the built-in, and the locale manager's
 * enable/disable.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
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

const MANIFEST = {
  version: 3,
  locales: [
    {
      locale: 'de_DE',
      tag: 'de-DE',
      english: 'German',
      native: 'Deutsch',
      dir: 'ltr',
      fontHint: 'latin',
      intlTag: 'de-DE',
      pluralCategories: ['one', 'other'],
      builtin: true,
      enabled: true,
      sortOrder: 0,
      overrideCount: 1,
    },
    {
      locale: 'sw_KE',
      tag: 'sw-KE',
      english: 'Swahili',
      native: 'Kiswahili',
      dir: 'ltr',
      fontHint: 'latin',
      intlTag: 'sw-KE',
      pluralCategories: ['one', 'other'],
      builtin: false,
      enabled: true,
      sortOrder: 1,
      overrideCount: 0,
    },
  ],
};

const KEYS_PAGE = {
  version: 3,
  total: 1,
  groups: [{ group: 'account', count: 1 }],
  items: [
    {
      namespace: 'common',
      key: 'account.title',
      source: 'Account',
      builtin: 'Konto',
      override: 'Mein Konto',
      stale: false,
      a11yCritical: false,
      updatedAt: 1_750_000_000_000,
    },
  ],
};

const SENTENCE = 'I answer for this legal wording in Kiswahili';
const LOCKED_SWAHILI = {
  language: { tag: 'sw-KE', name: 'Kiswahili' },
  sentence: SENTENCE,
  words: [
    { key: 'buttons.order', part: 'shared', english: 'Order with obligation to pay', shipped: false, value: null, checked: { tag: 'de-DE', name: 'Deutsch', value: 'Zahlungspflichtig bestellen' } },
    { key: 'email.receipt.subject', part: 'shared', english: 'We received your withdrawal', shipped: false, value: 'Tumepokea', checked: null },
  ],
};
const LOCKED_GERMAN = {
  language: { tag: 'de-DE', name: 'Deutsch' },
  sentence: null,
  words: [{ key: 'buttons.order', part: 'shared', english: 'Order with obligation to pay', shipped: true, value: 'Zahlungspflichtig bestellen', checked: { tag: 'fr-FR', name: 'Français', value: 'Commande avec obligation de paiement' } }],
};

interface Recorded {
  method: string;
  url: string;
  body: unknown;
}

function stubFetch(roles: string[], systemActions?: string[]) {
  const calls: Recorded[] = [];
  const fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    calls.push({ method, url, body });

    if (url.startsWith('/api/v1/bootstrap')) {
      return Promise.resolve(jsonResponse(200, { data: makeBootstrap({ roles, nav: { groups: [] }, ...(systemActions === undefined ? {} : { systemActions }) }) }));
    }
    if (url.startsWith('/api/v1/i18n/manifest')) {
      return Promise.resolve(jsonResponse(200, MANIFEST));
    }
    if (url.startsWith('/api/v1/i18n/bundle')) {
      return Promise.resolve(
        jsonResponse(200, { locale: 'de_DE', namespace: 'common', version: 3, overrides: {} }),
      );
    }
    if (url.startsWith('/api/v1/i18n/keys') && method === 'GET') {
      return Promise.resolve(jsonResponse(200, KEYS_PAGE));
    }
    if (url.startsWith('/api/v1/i18n/keys') && method === 'PUT') {
      return Promise.resolve(jsonResponse(200, { ok: true, version: 4, row: null }));
    }
    if (url.startsWith('/api/v1/i18n/keys') && method === 'DELETE') {
      return Promise.resolve(jsonResponse(200, { ok: true, version: 5, row: null }));
    }
    if (url.startsWith('/api/v1/i18n/locked') && method === 'GET') {
      return Promise.resolve(jsonResponse(200, url.includes('locale=de_DE') ? LOCKED_GERMAN : LOCKED_SWAHILI));
    }
    if (url.startsWith('/api/v1/i18n/locked') && method === 'PUT') {
      return Promise.resolve(jsonResponse(200, { ok: true, version: 7 }));
    }
    if (url.startsWith('/api/v1/i18n/locales') && method === 'PATCH') {
      return Promise.resolve(jsonResponse(200, { ok: true, version: 6, locale: null }));
    }
    return Promise.resolve(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_t' } }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

async function renderPage(roles: string[] = ['super-admin'], systemActions?: string[]) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const stub = stubFetch(roles, systemActions);
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, {
    history: createMemoryHistory({ initialEntries: ['/settings/translations'] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...stub, queryClient };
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
  vi.restoreAllMocks();
});

describe('/settings/translations', () => {
  it('renders the 403 state without the translations key', async () => {
    await renderPage(['editor'], ['settings.manage']);
    expect(await screen.findByText(/don’t have access|do not have access|forbidden/i)).toBeTruthy();
  });

  it('opens the words to a translator, and keeps the languages to the settings key', async () => {
    await renderPage(['translator'], ['translations.manage']);
    expect(await screen.findByLabelText('Translation')).toBeTruthy();
    expect(screen.queryByText('Available languages')).toBeNull();
  });

  it('lists the locales, including a custom one, with its override count', async () => {
    await renderPage();
    // The language manager's rows; the legal words' picker lists them as options too.
    expect(await screen.findByText('Kiswahili', { selector: ':not(option)' })).toBeTruthy();
    expect(screen.getByText('Deutsch', { selector: ':not(option)' })).toBeTruthy();
    // The custom locale is labelled as such — a built-in cannot be deleted and
    // the UI has to make that distinction visible.
    expect(screen.getAllByText(/Custom/).length).toBeGreaterThan(0);
  });

  it('saves an override through PUT /i18n/keys', async () => {
    const { calls } = await renderPage();
    const field = await screen.findByLabelText('Translation');
    await userEvent.clear(field);
    await userEvent.type(field, 'Konto neu');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const put = calls.find((c) => c.method === 'PUT' && c.url.includes('/i18n/keys'));
      expect(put?.body).toMatchObject({
        locale: 'de_DE',
        namespace: 'common',
        key: 'account.title',
        value: 'Konto neu',
      });
    });
  });

  it('resets to the built-in with a DELETE, not an empty write', async () => {
    const { calls } = await renderPage();
    await screen.findByLabelText('Translation');
    await userEvent.click(screen.getByRole('button', { name: /Reset to built-in/ }));

    await waitFor(() => {
      const del = calls.find((c) => c.method === 'DELETE' && c.url.includes('/i18n/keys'));
      expect(del).toBeDefined();
      // A blank write is a DIFFERENT operation ("render nothing"), so
      // reset must never be implemented as one.
      expect(calls.some((c) => c.method === 'PUT' && c.body !== undefined && (c.body as { value?: string }).value === '')).toBe(false);
    });
  });

  it('turns a language off through PATCH /i18n/locales', async () => {
    const { calls } = await renderPage();
    await screen.findByText('Kiswahili', { selector: ':not(option)' });
    const offButtons = screen.getAllByRole('button', { name: 'Turn off' });
    await userEvent.click(offButtons[0] as HTMLElement);

    await waitFor(() => {
      const patch = calls.find((c) => c.method === 'PATCH' && c.url.includes('/i18n/locales'));
      expect(patch?.body).toMatchObject({ enabled: false });
    });
  });

  it('writes a legal word in a new language only once the sentence is typed', async () => {
    const { calls } = await renderPage();
    const legal = within(await screen.findByTestId('legal-words'));
    // A language the kit does not ship comes first: each word may be written.
    expect(await legal.findByText('Order with obligation to pay')).toBeTruthy();
    expect(legal.getByText('Not written yet: customers read the English.')).toBeTruthy();
    expect(legal.getByText('Tumepokea')).toBeTruthy();
    await userEvent.click(legal.getByRole('button', { name: 'Write it…' }));

    const dialog = within(await screen.findByTestId('locked-word-dialog'));
    expect(dialog.getByText('Zahlungspflichtig bestellen')).toBeTruthy();
    expect(dialog.getByTestId('locked-word-sentence').textContent).toBe(SENTENCE);
    await userEvent.type(dialog.getByTestId('locked-word-value'), 'Agiza kwa wajibu wa kulipa');
    const save = screen.getByTestId('locked-word-save');
    expect(save).toHaveProperty('disabled', true);
    await userEvent.type(dialog.getByTestId('locked-word-typed'), 'I answer for this legal wording in');
    expect(save).toHaveProperty('disabled', true);
    await userEvent.type(dialog.getByTestId('locked-word-typed'), ' kiswahili.');
    expect(save).toHaveProperty('disabled', false);
    await userEvent.click(save);

    await waitFor(() => {
      const put = calls.find((c) => c.method === 'PUT' && c.url.includes('/i18n/locked'));
      expect(put?.body).toEqual({ scope: 'kit:legal', locale: 'sw_KE', key: 'buttons.order', value: 'Agiza kwa wajibu wa kulipa', sentence: 'I answer for this legal wording in kiswahili.' });
    });
  });

  it('shows a language the kit ships as locked, with nothing to write', async () => {
    await renderPage();
    const legal = within(await screen.findByTestId('legal-words'));
    await legal.findByText('Not written yet: customers read the English.');
    await userEvent.selectOptions(legal.getByRole('combobox', { name: 'Language' }), 'de_DE');
    expect(await legal.findByTestId('legal-words-locked')).toBeTruthy();
    expect(legal.getByText('Locked in Deutsch.')).toBeTruthy();
    expect(legal.getByText('Zahlungspflichtig bestellen')).toBeTruthy();
    expect(legal.queryByRole('button', { name: 'Write it…' })).toBeNull();
  });
});
