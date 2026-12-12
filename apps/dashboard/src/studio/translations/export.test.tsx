// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Export for Adminium, router-mounted:
 *
 * - reached from the editor's header and from the language's ⋯ menu on the package page; not for the legal kit;
 * - the counts, the server's first ticks (flagged, imported and AI drafts unticked) and a tick changing them;
 * - each flagged fragment marked, with its reason, and the imported and AI-draft notes;
 * - the pills: unticked first, AI drafts;
 * - the never-offered list, counted per kind;
 * - the fluent tick and the save: the ticked keys and `fluent` sent, the file downloaded, then the saved state with
 *   the command, "Nothing was sent" and the later line;
 * - nothing to send.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AdminiumWordsFile, ExportCandidate, ExportPreview, LanguageCounts, PackagePage, PackagesMatrix, PackageSummary, PackageWords } from '../../api/i18n.js';
import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import { fileHead } from './ExportPage.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const SWAHILI = 'sw-KE';
const DEC_2 = Date.UTC(2026, 11, 2, 10);

function counts(tag: string, over: Partial<LanguageCounts> = {}): LanguageCounts {
  return { tag, total: 100, written: 100, untranslated: 0, englishChanged: 0, aiDraft: 0, locked: 0, percent: 100, aiPercent: 0, ...over };
}

const SHOP: PackageSummary = {
  scope: 'app:shop',
  kind: 'app',
  key: 'shop',
  name: 'Online Shop',
  version: '1.4.2',
  publisher: null,
  status: 'ok',
  problem: null,
  words: 609,
  installs: [],
  shippedLanguages: ['en-US', 'de-DE'],
  keptUntil: null,
  skinOf: null,
  site: null,
};

const MATRIX: PackagesMatrix = {
  languages: [
    { tag: 'en-US', locale: 'en_US', name: 'English', dir: 'ltr', plurals: ['one', 'other'] },
    { tag: SWAHILI, locale: 'sw_KE', name: 'Kiswahili', dir: 'ltr', plurals: ['one', 'other'] },
  ],
  groups: [
    { kind: 'core', packages: [] },
    { kind: 'app', packages: [{ ...SHOP, languages: [counts(SWAHILI)] }] },
    { kind: 'addon', packages: [] },
    { kind: 'skin', packages: [] },
    { kind: 'site', packages: [] },
  ],
};

const SHOP_PAGE: PackagePage = {
  package: SHOP,
  version: 4,
  parts: [{ part: 'customer', words: 609 }],
  languages: [{ ...counts(SWAHILI), locale: 'sw_KE', name: 'Kiswahili', dir: 'ltr', room: { used: 1024, budget: 30720 } }],
  installs: [{ install: '', name: null, connectionId: null, edits: 6 }],
  englishChanged: { words: 0, edits: 0 },
  templates: null,
};

const WORDS: PackageWords = {
  scope: 'app:shop',
  install: '',
  locale: 'sw_KE',
  tag: SWAHILI,
  dir: 'ltr',
  version: 4,
  plural: 'pipe',
  parts: ['customer'],
  counts: { all: 609, untranslated: 0, changed: 0, ai: 0, locked: 0, unused: 0, edited: 6, shipped: 0 },
  total: 0,
  capped: false,
  items: [],
  runs: [],
};

function candidate(over: Partial<ExportCandidate> & Pick<ExportCandidate, 'key' | 'english' | 'text'>): ExportCandidate {
  return { part: 'customer', origin: 'person', approved: false, by: { id: 'u_ama', name: 'Ama Mensah' }, at: DEC_2, flags: [], ticked: true, why: null, ...over };
}

const ITEMS: ExportCandidate[] = [
  candidate({ key: 'cart.title', english: 'Your basket', text: 'Kikapu chako' }),
  candidate({
    key: 'pickup.from',
    english: 'Collect from our shop',
    text: 'Chukua kutoka Marrow Lane',
    ticked: false,
    why: 'flagged',
    flags: [{ kind: 'business', start: 14, end: 25, text: 'Marrow Lane', source: 'Marrow Lane' }],
  }),
  candidate({
    key: 'help.contact',
    english: 'Ask us anything',
    text: 'Uliza Juma lolote',
    ticked: false,
    why: 'flagged',
    flags: [{ kind: 'person', start: 6, end: 10, text: 'Juma', source: 'Juma Otieno' }],
  }),
  candidate({ key: 'cart.empty', english: 'Your basket is empty', text: 'Kikapu chako ni tupu', origin: 'import', by: null, ticked: false, why: 'imported' }),
  candidate({ key: 'cart.total', english: 'Total', text: 'Jumla', origin: 'ai', by: null, ticked: false, why: 'ai-draft' }),
  candidate({ key: 'cart.checkout', english: 'Check out', text: 'Lipa', origin: 'ai', approved: true, by: null }),
];

function preview(over: Partial<ExportPreview> = {}): ExportPreview {
  return {
    preview: true,
    package: { kind: 'app', key: 'shop', name: 'Online Shop', version: '1.4.2' },
    language: { tag: SWAHILI, locale: 'sw_KE', name: 'Kiswahili', dir: 'ltr' },
    fileName: `shop-1.4.2.${SWAHILI}.adminium-words.json`,
    counts: { differ: 6, ticked: 2, flagged: 2, imported: 1, aiDrafts: 1 },
    items: ITEMS,
    never: { locked: 9, renames: 3, templates: 2, ownInstall: { words: 4, installs: [{ install: 'shop', name: 'Marrow Lane Bakery', words: 4 }] }, instance: 5, sites: 1 },
    ...over,
  };
}

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let systemActions: string[];
let previewReply: ExportPreview;

function fileOf(keys: { part: string; key: string }[], fluent: boolean): AdminiumWordsFile {
  const entries = keys.map(({ part, key }) => {
    const one = ITEMS.find((item) => item.part === part && item.key === key)!;
    return { part, key, text: one.text, origin: one.origin, english: one.english };
  });
  return { format: 'adminium-words/1', package: { kind: 'app', key: 'shop', version: '1.4.2' }, language: SWAHILI, fluent, entries };
}

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body: unknown = init?.body === undefined ? undefined : JSON.parse(String(init.body));
      calls.push({ method, url, body });
      const ok = (data: unknown) => Promise.resolve(jsonResponse(200, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['translator'], nav: { groups: [] }, systemActions } as never) });
      if (url.startsWith('/api/v1/i18n/manifest')) return ok({ version: 3, locales: [] });
      if (url === '/api/v1/i18n/packages') return ok(MATRIX);
      if (url === '/api/v1/i18n/packages/app%3Ashop') return ok(SHOP_PAGE);
      if (/^\/api\/v1\/i18n\/packages\/app%3Ashop\/words\?/.test(url)) return ok(WORDS);
      if (url === '/api/v1/i18n/packages/kit%3Alegal') {
        return ok({ ...SHOP_PAGE, package: { ...SHOP, scope: 'kit:legal', kind: 'kit', key: 'legal', name: 'Legal words' }, installs: [] });
      }
      if (/^\/api\/v1\/i18n\/packages\/kit%3Alegal\/words\?/.test(url)) return ok({ ...WORDS, scope: 'kit:legal' });
      if (url === '/api/v1/i18n/ai') return ok({ connection: null, noConnection: 'none', mayFill: false, mayChoose: false, limit: null, languages: [] });
      if (url === '/api/v1/i18n/export-for-adminium?preview=1') return ok(previewReply);
      if (url === '/api/v1/i18n/export-for-adminium') {
        const sent = body as { keys: { part: string; key: string }[]; fluent: boolean };
        return ok({ preview: false, fileName: previewReply.fileName, words: sent.keys.length, file: fileOf(sent.keys, sent.fluent) });
      }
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

const EDITOR = `/studio/translations/app%3Ashop/${SWAHILI}`;
const EXPORT = `${EDITOR}/export`;

const rowOf = (page: HTMLElement, key: string): HTMLElement => page.querySelector<HTMLElement>(`[role="row"][data-key="${key}"]`)!;
const rowKeys = (page: HTMLElement): (string | null)[] => [...page.querySelectorAll('[role="row"][data-key]')].map((one) => one.getAttribute('data-key'));

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());

function reset(): void {
  systemActions = ['translations.manage'];
  previewReply = preview();
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  reset();
});

describe('the way in', () => {
  it('opens from the editor’s header', async () => {
    const { router } = await renderAt(EDITOR);
    const open = await screen.findByTestId('export-open');
    expect(open.textContent).toBe('Export for Adminium');
    await userEvent.click(open);
    await screen.findByTestId('export-counts');
    expect(router.state.location.pathname).toBe(`/studio/translations/app%3Ashop/${SWAHILI}/export`);
  });

  it('opens from the language’s ⋯ menu on the package page', async () => {
    const { router } = await renderAt('/studio/translations/app%3Ashop');
    const more = await screen.findByRole('button', { name: 'More for Kiswahili' });
    await userEvent.click(more);
    await userEvent.click(await screen.findByTestId('export-menu'));
    await screen.findByTestId('export-counts');
    expect(router.state.location.pathname).toBe(EXPORT);
  });

  it('is not offered for the legal kit', async () => {
    await renderAt(`/studio/translations/kit%3Alegal/${SWAHILI}`);
    await screen.findByTestId('editor-install');
    expect(screen.queryByTestId('export-open')).toBeNull();
  });
});

describe('the words', () => {
  it('says nothing leaves, counts the words and keeps the server’s first ticks', async () => {
    await renderAt(EXPORT);
    const page = await screen.findByTestId('translations-export');
    expect(within(page).getByRole('note').textContent).toContain('Nothing leaves this server.');
    const countsLine = await within(page).findByTestId('export-counts');
    expect(countsLine.textContent).toContain('6 differ from what ships');
    expect(countsLine.textContent).toContain('2 ticked');
    expect(countsLine.textContent).toContain('2 flagged, unticked');
    expect(countsLine.textContent).toContain('1 imported, unticked');
    expect(within(page).getByRole('checkbox', { name: 'Send cart.title' }).getAttribute('aria-checked')).toBe('true');
    for (const key of ['pickup.from', 'help.contact', 'cart.empty', 'cart.total']) {
      expect(within(page).getByRole('checkbox', { name: `Send ${key}` }).getAttribute('aria-checked')).toBe('false');
    }
    expect(within(page).getByTestId('export-save').textContent).toContain('Save the file · 2 words');
    expect(within(page).queryAllByRole('button', { name: /^Send$/ })).toHaveLength(0);
  });

  it('marks each flagged fragment and says why', async () => {
    await renderAt(EXPORT);
    const page = await screen.findByTestId('translations-export');
    await within(page).findByTestId('export-counts');
    const business = rowOf(page, 'pickup.from');
    expect(business.querySelector('mark')?.textContent).toBe('Marrow Lane');
    expect(business.querySelector('[data-part="text"]')?.textContent).toBe('Chukua kutoka Marrow Lane');
    expect(business.textContent).toContain('Your business’s name');
    const person = rowOf(page, 'help.contact');
    expect(person.querySelector('mark[data-flag="person"]')?.textContent).toBe('Juma');
    expect(person.textContent).toContain('A person’s name');
    expect(person.textContent).toContain('Juma Otieno is a user on this server');
    expect(rowOf(page, 'cart.empty').textContent).toContain('Tick it only if you wrote it');
    expect(rowOf(page, 'cart.total').textContent).toContain('AI draft');
    expect(rowOf(page, 'cart.checkout').textContent).toContain('AI · approved');
    expect(rowOf(page, 'cart.title').textContent).toContain('Written by Ama Mensah');
    expect(within(page).getByTestId('export-ai-note').textContent).toContain('Approve them first, or tick them yourself');
  });

  it('shows the unticked first, and only AI drafts behind their pill', async () => {
    await renderAt(EXPORT);
    const page = await screen.findByTestId('translations-export');
    await within(page).findByTestId('export-counts');
    expect(rowKeys(page)).toEqual(['pickup.from', 'help.contact', 'cart.empty', 'cart.total', 'cart.title', 'cart.checkout']);
    await userEvent.click(within(page).getByRole('button', { name: /AI drafts/ }));
    expect(rowKeys(page)).toEqual(['cart.total']);
    await userEvent.click(within(page).getByRole('button', { name: /^All/ }));
    expect(rowKeys(page)).toEqual(ITEMS.map((one) => one.key));
  });

  it('counts a tick at once', async () => {
    await renderAt(EXPORT);
    const page = await screen.findByTestId('translations-export');
    await within(page).findByTestId('export-counts');
    await userEvent.click(within(page).getByRole('checkbox', { name: 'Send cart.empty' }));
    await userEvent.click(within(page).getByRole('checkbox', { name: 'Send cart.title' }));
    expect(within(page).getByTestId('export-counts').textContent).toContain('0 imported, unticked');
    expect(within(page).getByTestId('export-save').textContent).toContain('Save the file · 2 words');
    // The row stays where it was.
    expect(rowKeys(page)[2]).toBe('cart.empty');
  });

  it('lists what is never offered, counted per kind', async () => {
    await renderAt(EXPORT);
    const never = await screen.findByTestId('export-never');
    expect(within(never).getByRole('heading', { name: 'Never offered' })).toBeTruthy();
    const kinds = [...never.querySelectorAll('[data-never]')].map((one) => [one.getAttribute('data-never'), one.textContent]);
    expect(kinds).toEqual([
      ['locked', '9 locked words. Legal wording is never sent, in any language.'],
      ['renames', '3 renames. Your own names for tables, columns and pages.'],
      ['templates', '2 e-mail and text-message words. They belong to your templates.'],
      ['install', '4 words only Marrow Lane Bakery uses. An install’s own words stay with it.'],
      ['instance', '5 words Online Shop wrote for this server while it was set up.'],
      ['sites', 'Sites. Their words are your business’s own.'],
    ]);
  });

  it('says so when nothing differs', async () => {
    previewReply = preview({ items: [], counts: { differ: 0, ticked: 0, flagged: 0, imported: 0, aiDrafts: 0 } });
    await renderAt(EXPORT);
    const empty = await screen.findByTestId('export-empty');
    expect(empty.textContent).toContain('Nothing to send yet');
    expect((screen.getByTestId('export-save') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the save', () => {
  it('sends the ticked keys and the fluent tick, saves the file and shows how to send it', async () => {
    const created: Blob[] = [];
    const clicked: string[] = [];
    vi.stubGlobal('URL', Object.assign(Object.create(URL) as typeof URL, { createObjectURL: (blob: Blob) => (created.push(blob), 'blob:words'), revokeObjectURL: () => undefined }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });
    const { calls } = await renderAt(EXPORT);
    const page = await screen.findByTestId('translations-export');
    await within(page).findByTestId('export-counts');
    await userEvent.click(within(page).getByRole('checkbox', { name: 'Send cart.total' }));
    const fluent = within(page).getByTestId('export-fluent');
    expect(fluent.textContent).toContain('I speak Kiswahili fluently');
    expect(fluent.textContent).toContain('“contributed”');
    expect(fluent.textContent).toContain('“reviewed”');
    await userEvent.click(within(fluent).getByRole('checkbox'));
    await userEvent.click(within(page).getByTestId('export-save'));

    const saved = await screen.findByTestId('export-saved');
    const sent = calls.find((one) => one.url === '/api/v1/i18n/export-for-adminium' && one.method === 'POST');
    expect(sent?.body).toEqual({
      scope: 'app:shop',
      locale: SWAHILI,
      fluent: true,
      keys: [
        { part: 'customer', key: 'cart.title' },
        { part: 'customer', key: 'cart.total' },
        { part: 'customer', key: 'cart.checkout' },
      ],
    });
    expect(clicked).toEqual([`shop-1.4.2.${SWAHILI}.adminium-words.json`]);
    const file = JSON.parse(await created[0]!.text()) as AdminiumWordsFile;
    expect(file.entries.find((one) => one.key === 'cart.total')?.origin).toBe('ai');
    expect(file.fluent).toBe(true);

    expect(within(saved).getByRole('status').textContent).toContain(`Saved shop-1.4.2.${SWAHILI}.adminium-words.json · 3 words.`);
    expect(within(saved).getByRole('status').textContent).toContain('Nothing was sent.');
    expect(within(saved).getByTestId('export-command').textContent).toBe(`adminium words accept shop-1.4.2.${SWAHILI}.adminium-words.json --repo .`);
    expect(within(saved).getByText('Today')).toBeTruthy();
    expect(within(saved).getByTestId('export-later').textContent).toContain('When adminium.dev takes translations');
    expect(within(saved).queryAllByRole('button', { name: /send/i })).toHaveLength(0);
    expect(within(saved).getByTestId('export-file-head').textContent).toContain('"format": "adminium-words/1"');
    expect(within(saved).getByTestId('export-file-head').textContent).toContain('… 1 more');
    click.mockRestore();
  });
});

describe('the file’s head', () => {
  it('is the file’s JSON with the first two words and a count', () => {
    const file = fileOf(
      ITEMS.map(({ part, key }) => ({ part, key })),
      false,
    );
    const head = fileHead(file);
    expect(head.startsWith('{\n  "format": "adminium-words/1",')).toBe(true);
    expect(head).toContain('"fluent": false,\n  "entries": [');
    expect(head).toContain(`${JSON.stringify(file.entries[1])}\n    … 4 more\n  ]\n}`);
  });
});
