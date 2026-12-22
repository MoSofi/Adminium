// SPDX-License-Identifier: MIT
/**
 * Studio › Translations, router-mounted:
 *
 * - the old Languages & translations address lands here;
 * - whoever lacks "Edit, import and export translations" reads the refusal: the grant named, no controls;
 * - the matrix: a cell's counts in its `aria-label`, zeros hidden from the icons; a site row, a package with no
 *   translations/ folder and an uninstalled one span the languages;
 * - the package page: room for edits, installs and their own edits, Copy to every install from the preview;
 * - the editor: origin chips, approving one draft and a run, "Still right", Polish and Arabic plurals as one field
 *   per category saved in the package's form, the core written through its own route, a filter with nothing in it,
 *   the legal kit locked in a language it ships, and "Write it…" opening the locked-word dialog;
 * - the Languages tab, and the languages screen behind "Add a language".
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { LanguageCounts, PackagePage, PackagesMatrix, PackageSummary, PackageWord, PackageWords } from '../../api/i18n.js';
import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const POLISH = ['pl', 'PL'].join('-');
const DEC_2 = Date.UTC(2026, 11, 2, 10);
const DEC_8 = Date.UTC(2026, 11, 8, 10);

const LANGUAGES = [
  { tag: 'en-US', locale: 'en_US', name: 'English', dir: 'ltr' as const, plurals: ['one', 'other'] },
  { tag: 'de-DE', locale: 'de_DE', name: 'Deutsch', dir: 'ltr' as const, plurals: ['one', 'other'] },
  { tag: 'ar-EG', locale: 'ar_EG', name: 'العربية', dir: 'rtl' as const, plurals: ['zero', 'one', 'two', 'few', 'many', 'other'] },
  { tag: POLISH, locale: 'pl_PL', name: 'Polski', dir: 'ltr' as const, plurals: ['one', 'few', 'many', 'other'] },
];

function counts(tag: string, over: Partial<LanguageCounts> = {}): LanguageCounts {
  return { tag, total: 100, written: 100, untranslated: 0, englishChanged: 0, aiDraft: 0, locked: 0, percent: 100, aiPercent: 0, ...over };
}

function summary(over: Partial<PackageSummary> & Pick<PackageSummary, 'kind' | 'key' | 'name'>): PackageSummary {
  return {
    scope: `${over.kind}:${over.key}`,
    version: '1.0.0',
    publisher: null,
    status: 'ok',
    problem: null,
    words: 100,
    installs: [],
    shippedLanguages: ['en-US', 'de-DE', 'ar-EG'],
    keptUntil: null,
    skinOf: null,
    site: null,
    ...over,
  };
}

const SHOP_INSTALLS = [
  { install: 'shop', name: 'Marrow Lane Bakery', connectionId: 'c1' },
  { install: 'shop~quay', name: 'Quayside Coffee', connectionId: 'c2' },
];
const SHOP = summary({ kind: 'app', key: 'shop', name: 'Online Shop', version: '1.4.2', words: 1486, installs: SHOP_INSTALLS });

const MATRIX: PackagesMatrix = {
  languages: LANGUAGES,
  groups: [
    {
      kind: 'core',
      packages: [
        { ...summary({ kind: 'core', key: 'adminium', name: 'Core words', scope: 'workspace', words: 11912 }), languages: [counts('de-DE'), counts('ar-EG'), counts(POLISH, { percent: 0, written: 0, untranslated: 11912 })] },
        {
          ...summary({ kind: 'kit', key: 'legal', name: 'Legal words', scope: 'kit:legal', words: 64, shippedLanguages: ['en-US', 'de-DE', 'ar-EG'] }),
          languages: [counts('de-DE', { locked: 64 }), counts('ar-EG', { locked: 64 }), counts(POLISH, { percent: 0, locked: 64 })],
        },
      ],
    },
    {
      kind: 'app',
      packages: [
        {
          ...SHOP,
          languages: [
            counts('de-DE', { englishChanged: 6, locked: 9 }),
            counts('ar-EG', { englishChanged: 6, locked: 9 }),
            counts(POLISH, { percent: 58, aiPercent: 31, untranslated: 609, aiDraft: 456, locked: 9 }),
          ],
        },
        { ...summary({ kind: 'app', key: 'loyalty', name: 'Loyalty Stamps', status: 'no-folder', words: null, publisher: 'Ferncastle Apps', shippedLanguages: [] }), languages: [] },
        { ...summary({ kind: 'app', key: 'old', name: 'Old Bookings', status: 'uninstalled', keptUntil: Date.UTC(2027, 0, 9) }), languages: [] },
      ],
    },
    { kind: 'addon', packages: [] },
    { kind: 'skin', packages: [] },
    {
      kind: 'site',
      packages: [{ ...summary({ kind: 'site', key: 'marrow', name: 'Marrow Lane', scope: null, status: 'site', words: null, site: { languages: ['en-US', 'de-DE', POLISH], pages: 6 } }), languages: [] }],
    },
  ],
};

const SHOP_PAGE: PackagePage = {
  package: SHOP,
  version: 4,
  parts: [
    { part: 'staff', words: 902 },
    { part: 'customer', words: 431 },
  ],
  languages: [
    { ...counts('en-US', { locked: 0 }), locale: 'en_US', name: 'English', dir: 'ltr', room: { used: 0, budget: 62464 } },
    { ...counts('de-DE', { englishChanged: 6, locked: 9 }), locale: 'de_DE', name: 'Deutsch', dir: 'ltr', room: { used: 2150, budget: 62464 } },
    { ...counts(POLISH, { percent: 58, aiPercent: 31, untranslated: 609, aiDraft: 456 }), locale: 'pl_PL', name: 'Polski', dir: 'ltr', room: { used: 31744, budget: 62464 } },
  ],
  installs: [
    { install: '', name: null, connectionId: null, edits: 14 },
    { install: 'shop', name: 'Marrow Lane Bakery', connectionId: 'c1', edits: 22 },
    { install: 'shop~quay', name: 'Quayside Coffee', connectionId: 'c2', edits: 3 },
  ],
  englishChanged: { words: 6, edits: 8 },
  templates: { emails: 4, texts: 2, edited: 1 },
};

function word(over: Partial<PackageWord> & Pick<PackageWord, 'key' | 'english'>): PackageWord {
  return { part: 'customer', keyedByEnglish: false, shipped: null, edit: null, state: 'untranslated', states: ['untranslated'], plural: null, accessibleName: false, lock: null, unusedSince: null, deleteAt: null, ...over };
}

const OLA = { id: 'u_ola', name: 'Ola Nowak' };
const aiEdit = (value: string) => ({ value, origin: 'ai', install: '', own: false, by: null, at: DEC_2, runId: 'run_1', approvedBy: null, approvedAt: null, sourceText: null });

function wordsReply(over: Partial<PackageWords> & Pick<PackageWords, 'items'>): PackageWords {
  return {
    scope: 'app:shop',
    install: '',
    locale: 'pl_PL',
    tag: POLISH,
    dir: 'ltr',
    version: 4,
    plural: 'pipe',
    parts: ['staff', 'customer', 'manifest'],
    counts: { all: 1486, untranslated: 609, changed: 0, ai: 456, locked: 9, unused: 2, edited: 3, shipped: 0 },
    total: over.items.length,
    capped: false,
    runs: [{ runId: 'run_1', drafts: 456, startedAt: DEC_2 }],
    ...over,
  };
}

const POLISH_WORDS = wordsReply({
  items: [
    word({ key: 'cart.title', english: 'Your basket', edit: aiEdit('Twój koszyk'), state: 'ai', states: ['ai'] }),
    word({ key: 'cart.items', english: '{count} item|{count} items', plural: ['one', 'few', 'many', 'other'] }),
    word({ part: 'manifest', key: 'Average order today', english: 'Average order today', keyedByEnglish: true }),
    word({ part: 'staff', key: 'orders.refund', english: 'Refund order', edit: { ...aiEdit('Zwróć pieniądze'), origin: 'person', by: OLA, at: DEC_8, runId: null }, state: 'edited', states: ['edited'] }),
    word({ key: 'promo.freeDelivery', english: 'Free delivery over {amount}', edit: aiEdit('Darmowa dostawa'), state: 'unused', states: ['unused'], unusedSince: DEC_2, deleteAt: Date.UTC(2027, 2, 6) }),
    word({ key: 'checkout.placeOrder', english: 'Order with obligation to pay', lock: { kind: 'package', shipped: false }, state: 'locked', states: ['locked', 'untranslated'] }),
  ],
});

const GERMAN_INSTALL_WORDS = wordsReply({
  install: 'shop',
  locale: 'de_DE',
  tag: 'de-DE',
  counts: { all: 1486, untranslated: 0, changed: 6, ai: 0, locked: 9, unused: 1, edited: 22, shipped: 1400 },
  runs: [],
  items: [
    word({
      key: 'pickup.note',
      english: 'Collect your basket from 7:30 am',
      shipped: 'Abholung Ihres Warenkorbs ab 7:30 Uhr',
      edit: { value: 'Abholung Ihres Warenkorbs ab 7 Uhr', origin: 'person', install: 'shop', own: true, by: { id: 'u_sam', name: 'Sam Whelan' }, at: DEC_2, runId: null, approvedBy: null, approvedAt: null, sourceText: 'Collect your basket from 7 am' },
      state: 'changed',
      states: ['changed', 'edited'],
    }),
    word({ key: 'cart.title', english: 'Your basket', shipped: 'Ihr Warenkorb', state: 'shipped', states: ['shipped'] }),
  ],
});

const ARABIC_CORE_WORDS = wordsReply({
  scope: 'workspace',
  locale: 'ar_EG',
  tag: 'ar-EG',
  dir: 'rtl',
  plural: 'icu',
  parts: ['common'],
  runs: [],
  items: [
    word({ part: 'common', key: 'cart.count', english: '{n, plural, one {# item} other {# items}}', plural: ['zero', 'one', 'two', 'few', 'many', 'other'] }),
    word({ part: 'common', key: 'cart.title', english: 'Your basket', shipped: 'سلتك', state: 'shipped', states: ['shipped'] }),
  ],
});

const LOCKED_POLISH = {
  language: { tag: POLISH, name: 'Polski' },
  sentence: 'I answer for this wording in Polski',
  words: [{ key: 'checkout.placeOrder', part: 'customer', english: 'Order with obligation to pay', shipped: false, value: null, checked: { tag: 'de-DE', name: 'Deutsch', value: 'Zahlungspflichtig bestellen' } }],
};

const MANIFEST = {
  version: 3,
  locales: [
    { locale: 'de_DE', tag: 'de-DE', english: 'German', native: 'Deutsch', dir: 'ltr', fontHint: 'latin', intlTag: 'de-DE', pluralCategories: ['one', 'other'], builtin: true, enabled: true, sortOrder: 0, overrideCount: 1 },
    { locale: 'pl_PL', tag: POLISH, english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: POLISH, pluralCategories: ['one', 'few', 'many', 'other'], builtin: false, enabled: true, sortOrder: 1, overrideCount: 0 },
  ],
};

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let systemActions: string[];
let wordsFor: (url: string) => PackageWords;

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['translator'], nav: { groups: [] }, systemActions } as never) });
      if (url.startsWith('/api/v1/i18n/manifest') || url.startsWith('/api/v1/i18n/locales')) {
        return method === 'PATCH' ? ok({ ok: true, version: 6, locale: null }) : ok(MANIFEST);
      }
      if (url === '/api/v1/i18n/packages') return ok(MATRIX);
      if (/^\/api\/v1\/i18n\/packages\/[^/?]+\/words\?/.test(url) && method === 'GET') return ok(wordsFor(url));
      if (url.startsWith('/api/v1/i18n/packages/app%3Ashop/copy-to-every-install')) {
        return ok({ ok: true, preview: url.includes('preview=1'), version: 5, copied: 22, replaced: 4, languages: [{ locale: 'de_DE', tag: 'de-DE', words: 9, replaces: 2 }, { locale: 'pl_PL', tag: POLISH, words: 13, replaces: 2 }] });
      }
      if (url.startsWith('/api/v1/i18n/packages/app%3Ashop/still-right')) return ok({ ok: true, version: 5, row: null });
      if (url.startsWith('/api/v1/i18n/packages/app%3Ashop/words') && method === 'PUT') return ok({ ok: true, version: 5, row: null });
      if (url === '/api/v1/i18n/packages/app%3Ashop') return ok(SHOP_PAGE);
      if (url === '/api/v1/i18n/packages/app%3Aloyalty') return ok({ ...SHOP_PAGE, package: MATRIX.groups[1]!.packages[1]!, parts: [], languages: [], installs: [], templates: null });
      if (url === '/api/v1/i18n/packages/kit%3Alegal') return ok({ ...SHOP_PAGE, package: MATRIX.groups[0]!.packages[1]!, installs: [], templates: null });
      if (url === '/api/v1/i18n/packages/workspace') return ok({ ...SHOP_PAGE, package: MATRIX.groups[0]!.packages[0]!, installs: [], templates: null, languages: [{ ...SHOP_PAGE.languages[1]!, tag: 'ar-EG', locale: 'ar_EG', name: 'العربية', dir: 'rtl' }] });
      if (url === '/api/v1/i18n/approve') return ok({ ok: true, version: 5, approved: 1 });
      if (url.startsWith('/api/v1/i18n/keys') && method === 'PUT') return ok({ ok: true, version: 4, row: null });
      if (url.startsWith('/api/v1/i18n/locked')) return method === 'PUT' ? ok({ ok: true, version: 7 }) : ok(LOCKED_POLISH);
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${url}` } }));
    }),
  );
  return calls;
}

async function renderAt(path: string) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { calls, router };
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());

function reset(): void {
  systemActions = ['translations.manage'];
  wordsFor = () => POLISH_WORDS;
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  reset();
});

describe('the address', () => {
  it('sends the old Languages & translations address here', async () => {
    const { router } = await renderAt('/settings/translations');
    await screen.findByTestId('translations-matrix');
    expect(router.state.location.pathname).toBe('/studio/translations');
  });
});

describe('the refusal', () => {
  it('names the grant, offers no controls and names nobody', async () => {
    systemActions = [];
    await renderAt('/studio/translations');
    const page = await screen.findByTestId('translations-refused');
    expect(within(page).getByRole('heading', { name: 'You can’t open Translations' })).toBeTruthy();
    expect(page.textContent).toContain('“Edit, import and export translations”');
    expect(within(page).queryAllByRole('button')).toHaveLength(0);
    expect(within(page).getAllByRole('link')).toHaveLength(1);
  });
});

describe('the matrix', () => {
  it('says each cell’s counts in words and draws only the counts that are not zero', async () => {
    await renderAt('/studio/translations');
    const table = await screen.findByTestId('translations-matrix');
    const cell = within(table).getByLabelText('Polski: 58% written; 609 untranslated, 0 English changed, 456 AI draft, 9 locked');
    expect([...cell.querySelectorAll('[data-count]')].map((one) => one.getAttribute('data-count'))).toEqual(['untranslated', 'aiDraft', 'locked']);
    expect(within(table).getAllByRole('columnheader').map((one) => one.textContent)).not.toContain('Englishen-US');
  });

  it('spans a site, a package with no folder and an uninstalled one across the languages', async () => {
    await renderAt('/studio/translations');
    const table = await screen.findByTestId('translations-matrix');
    expect(table.querySelector('[data-span="site"]')?.textContent).toContain('Its words live in the site: English, Deutsch, Polski.');
    expect(table.querySelector('[data-span="no-folder"]')?.textContent).toContain('it has no translations/ folder');
    expect(within(table).getByTestId('uninstalled-chip').textContent).toMatch(/^Uninstalled · kept until /);
  });

  it('names a language added on the server once, until dismissed', async () => {
    await renderAt('/studio/translations');
    const banner = await screen.findByTestId('translations-new-language');
    expect(banner.textContent).toContain('Polski was added, so every package now has a Polski column.');
    await userEvent.click(within(banner).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByTestId('translations-new-language')).toBeNull());
  });
});

describe('a package’s page', () => {
  it('offers an app’s own English first, to read and change, with nothing to fill or export', async () => {
    await renderAt('/studio/translations/app%3Ashop');
    const page = await screen.findByTestId('translations-package');
    const rows = [...page.querySelectorAll('[data-language]')];
    expect(rows.map((one) => one.getAttribute('data-language'))).toEqual(['en-US', 'de-DE', POLISH]);
    const english = within(rows[0] as HTMLElement);
    expect(rows[0]!.textContent).toContain('your wording wins');
    expect(english.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/studio/translations/app%3Ashop/en-US');
    expect(english.queryByRole('button')).toBeNull();
    expect(within(rows[1] as HTMLElement).getByRole('button', { name: 'More for Deutsch' })).toBeTruthy();
  });

  it('has no English row for the core’s words', async () => {
    await renderAt('/studio/translations/workspace');
    const page = await screen.findByTestId('translations-package');
    expect(page.querySelector('[data-language="en-US"]')).toBeNull();
  });

  it('shows room for edits, the installs with their own edits, and copies one install’s words from the preview', async () => {
    const { calls } = await renderAt('/studio/translations/app%3Ashop');
    const page = await screen.findByTestId('translations-package');
    expect(page.querySelector(`[data-language="${POLISH}"] [data-part="room"]`)?.textContent).toBe('31 of 61 KB');
    expect(page.querySelector('[data-install="shop"]')?.textContent).toContain('22 own edits');
    expect(screen.getByTestId('translations-english-changed').textContent).toContain('6 English words changed under your edits');
    expect(screen.getByTestId('translations-templates')).toBeTruthy();
    await userEvent.click(within(page.querySelector('[data-install="shop"]') as HTMLElement).getByTestId('copy-to-every-install'));
    const dialog = await screen.findByTestId('copy-every-dialog');
    await waitFor(() => expect(within(dialog).getByTestId('copy-every-replaces').textContent).toBe('4 every-install edits for the same words'));
    expect(within(dialog).getByTestId('copy-every-words').textContent).toBe('22 · Deutsch 9, Polski 13');
    expect(calls.some((call) => call.url.endsWith('copy-to-every-install?preview=1'))).toBe(true);
    await userEvent.click(screen.getByTestId('copy-every-run'));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/copy-to-every-install') && call.method === 'POST')).toBe(true));
    expect(calls.find((call) => call.url.endsWith('/copy-to-every-install'))?.body).toEqual({ install: 'shop' });
  });

  it('says why a package with no translations/ folder can’t be edited, and what still can be renamed', async () => {
    await renderAt('/studio/translations/app%3Aloyalty');
    const page = await screen.findByTestId('translations-no-folder');
    expect(within(page).getByRole('heading').textContent).toBe('This app’s screens can’t be edited yet');
    expect(page.textContent).toContain('Admin › Apps › Loyalty Stamps');
    expect(within(page).getByRole('button', { name: 'Open in Apps' })).toBeTruthy();
  });
});

describe('the editor', () => {
  it('draws one origin chip per word, a plural as Polish’s four fields, and the manifest label keyed by its English', async () => {
    await renderAt(`/studio/translations/app%3Ashop/${POLISH}`);
    const rows = await screen.findByTestId('editor-rows');
    const row = (key: string) => rows.querySelector(`[data-word$=":${key}"]`) as HTMLElement;
    expect(row('cart.title').textContent).toContain('AI draft · run of');
    expect(row('orders.refund').textContent).toContain('Edited by Ola Nowak');
    expect(row('Average order today').textContent).toContain('Keyed by its English');
    expect(row('promo.freeDelivery').textContent).toContain('No longer used since');
    expect(within(row('promo.freeDelivery')).getByTestId('word-delete-now')).toBeTruthy();
    const plural = within(row('cart.items')).getByRole('group');
    expect([...plural.querySelectorAll('input')].map((input) => input.getAttribute('data-category'))).toEqual(['one', 'few', 'many', 'other']);
    expect(plural.textContent).toContain('2–4');
    // Filter pills keep zero counts.
    expect(screen.getByRole('button', { name: /English changed\s*0/ })).toBeTruthy();
  });

  it('saves a plural in the package’s pipe form, one form per category', async () => {
    const { calls } = await renderAt(`/studio/translations/app%3Ashop/${POLISH}`);
    const rows = await screen.findByTestId('editor-rows');
    const group = within(rows.querySelector('[data-word$=":cart.items"]') as HTMLElement).getByRole('group');
    const inputs = [...group.querySelectorAll('input')];
    const values = ['{count} produkt', '{count} produkty', '{count} produktów', '{count} produktu'];
    for (const [i, input] of inputs.entries()) await userEvent.type(input, values[i]!.replaceAll('{', '{{'));
    await userEvent.click(document.body);
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url.endsWith('/words'))).toBe(true));
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ install: '', locale: 'pl_PL', part: 'customer', key: 'cart.items', value: values.join('|') });
  });

  it('approves one draft, and with a selection the run it came from', async () => {
    const { calls } = await renderAt(`/studio/translations/app%3Ashop/${POLISH}`);
    const rows = await screen.findByTestId('editor-rows');
    const draft = rows.querySelector('[data-word$=":cart.title"]') as HTMLElement;
    await userEvent.click(within(draft).getByTestId('word-approve'));
    await waitFor(() => expect(calls.filter((call) => call.url === '/api/v1/i18n/approve')).toHaveLength(1));
    expect(calls.find((call) => call.url === '/api/v1/i18n/approve')?.body).toEqual({ scope: 'app:shop', install: '', locale: 'pl_PL', keys: [{ part: 'customer', key: 'cart.title' }] });
    expect(screen.queryByTestId('editor-bulk')).toBeNull();
    await userEvent.click(within(draft).getByRole('checkbox'));
    const bulk = await screen.findByTestId('editor-bulk');
    expect(within(bulk).getByTestId('bulk-approve').textContent).toBe('Approve 1');
    await userEvent.click(within(bulk).getByTestId('bulk-approve-run'));
    await waitFor(() => expect(calls.filter((call) => call.url === '/api/v1/i18n/approve')).toHaveLength(2));
    expect(calls.filter((call) => call.url === '/api/v1/i18n/approve')[1]?.body).toEqual({ scope: 'app:shop', install: '', locale: 'pl_PL', runId: 'run_1' });
  });

  it('strikes the old English of a changed word and keeps the edit with “Still right”', async () => {
    wordsFor = () => GERMAN_INSTALL_WORDS;
    const { calls } = await renderAt('/studio/translations/app%3Ashop/de-DE?install=shop');
    const rows = await screen.findByTestId('editor-rows');
    const changed = rows.querySelector('[data-word$=":pickup.note"]') as HTMLElement;
    expect(changed.querySelector('[data-part="old-english"]')?.textContent).toBe('Collect your basket from 7 am');
    expect(changed.textContent).toContain('This install · Sam Whelan');
    expect(changed.textContent).toContain('Shipped Deutsch now reads “Abholung Ihres Warenkorbs ab 7:30 Uhr”.');
    expect(within(changed).getByTestId('word-copy-every')).toBeTruthy();
    await userEvent.click(within(changed).getByTestId('word-still-right'));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/still-right'))).toBe(true));
    expect(calls.find((call) => call.url.endsWith('/still-right'))?.body).toEqual({ install: 'shop', locale: 'de_DE', part: 'customer', key: 'pickup.note' });
  });

  it('writes the core’s words through its own route, an Arabic plural as six fields read in Arabic’s own direction', async () => {
    wordsFor = () => ARABIC_CORE_WORDS;
    const { calls } = await renderAt('/studio/translations/workspace/ar-EG');
    const rows = await screen.findByTestId('editor-rows');
    const group = within(rows.querySelector('[data-word$=":cart.count"]') as HTMLElement).getByRole('group');
    const inputs = [...group.querySelectorAll('input')];
    expect(inputs.map((input) => input.getAttribute('data-category'))).toEqual(['zero', 'one', 'two', 'few', 'many', 'other']);
    expect(inputs.every((input) => input.getAttribute('dir') === 'rtl')).toBe(true);
    expect(rows.querySelector('[data-word$=":cart.count"] p[lang="en"]')?.getAttribute('dir')).toBe('ltr');
    await userEvent.type(inputs[5]!, '# منتج');
    await userEvent.click(document.body);
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url === '/api/v1/i18n/keys')).toBe(true));
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
      locale: 'ar_EG',
      namespace: 'common',
      key: 'cart.count',
      value: '{n, plural, zero {} one {} two {} few {} many {} other {# منتج}}',
    });
  });

  it('says a filter is empty, with the way back to every word', async () => {
    wordsFor = (url) => (url.includes('state=changed') ? wordsReply({ items: [], total: 0 }) : POLISH_WORDS);
    await renderAt(`/studio/translations/app%3Ashop/${POLISH}?state=changed`);
    const empty = await screen.findByTestId('translations-empty');
    expect(within(empty).getByRole('heading').textContent).toBe('No English changes in Polski');
    await userEvent.click(within(empty).getByRole('button', { name: 'Show all 1,486 words' }));
    await screen.findByTestId('editor-rows');
  });

  it('locks the legal kit whole in a language it ships: the banner, no fields, no ticks', async () => {
    wordsFor = () =>
      wordsReply({
        scope: 'kit:legal',
        locale: 'de_DE',
        tag: 'de-DE',
        plural: 'plain',
        runs: [],
        items: [word({ part: 'legal', key: 'withdrawal.title', english: 'Right of withdrawal', shipped: 'Widerrufsrecht', lock: { kind: 'legal', shipped: true }, state: 'locked', states: ['locked', 'shipped'] })],
      });
    await renderAt('/studio/translations/kit%3Alegal/de-DE');
    expect((await screen.findByTestId('translations-locked-language')).textContent).toContain('Locked in Deutsch.');
    const rows = screen.getByTestId('editor-rows');
    expect(rows.querySelectorAll('input')).toHaveLength(0);
    expect(within(rows).queryAllByRole('checkbox')).toHaveLength(0);
    expect(rows.querySelector('[data-part="locked-field"]')?.textContent).toBe('Widerrufsrecht');
  });

  it('writes a locked word from “Write it…” only once the sentence is typed', async () => {
    const { calls } = await renderAt(`/studio/translations/app%3Ashop/${POLISH}`);
    const rows = await screen.findByTestId('editor-rows');
    const locked = rows.querySelector('[data-word$=":checkout.placeOrder"]') as HTMLElement;
    expect(locked.textContent).toContain('Not written: needs your typed confirmation');
    await userEvent.click(within(locked).getByTestId('word-write-locked'));
    const dialog = within(await screen.findByTestId('locked-word-dialog'));
    expect(dialog.getByText('Zahlungspflichtig bestellen')).toBeTruthy();
    expect(dialog.getByTestId('locked-word-sentence').textContent).toBe('I answer for this wording in Polski');
    await userEvent.type(dialog.getByTestId('locked-word-value'), 'Zamawiam z obowiązkiem zapłaty');
    const save = screen.getByTestId('locked-word-save');
    await userEvent.type(dialog.getByTestId('locked-word-typed'), 'I answer for this wording in');
    expect(save).toHaveProperty('disabled', true);
    await userEvent.type(dialog.getByTestId('locked-word-typed'), ' polski.');
    expect(save).toHaveProperty('disabled', false);
    await userEvent.click(save);
    await waitFor(() => {
      const put = calls.find((call) => call.method === 'PUT' && call.url.includes('/i18n/locked'));
      expect(put?.body).toEqual({ scope: 'app:shop', locale: 'pl_PL', key: 'checkout.placeOrder', value: 'Zamawiam z obowiązkiem zapłaty', sentence: 'I answer for this wording in polski.' });
    });
  });
});

describe('the Languages tab', () => {
  it('lists each language in its own name, direction and plural forms', async () => {
    await renderAt('/studio/translations?tab=languages');
    const table = await screen.findByTestId('translations-languages');
    const arabic = table.querySelector('[data-language="ar-EG"]') as HTMLElement;
    expect(arabic.textContent).toContain('Right to left');
    expect(arabic.textContent).toContain('zero, one, two, few, many, other');
    expect(table.querySelector('[data-language="en-US"]')?.textContent).toContain('the source');
    expect(screen.queryByTestId('translations-add-language')).toBeNull();
  });

  it('opens the languages screen from “Add a language” for whoever keeps the settings', async () => {
    systemActions = ['translations.manage', 'settings.manage'];
    const { calls } = await renderAt('/studio/translations?tab=languages');
    await userEvent.click(await screen.findByTestId('translations-add-language'));
    const manage = await screen.findByTestId('translations-manage-languages');
    await userEvent.click((await within(manage).findAllByRole('button', { name: 'Turn off' }))[0]!);
    await waitFor(() => expect(calls.some((call) => call.method === 'PATCH' && call.url === '/api/v1/i18n/locales/de_DE')).toBe(true));
  });
});
