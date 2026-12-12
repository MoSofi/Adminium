// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Fill with AI, router-mounted:
 *
 * - the button is absent without "Fill translations with AI", and off with the banner when there is no connection;
 * - the estimate for a person who may choose (connection, model, price, an editable cap) and for one who may not
 *   (the connection line, the read-only limit, the warning past it); Start sends what was picked;
 * - the run card: running (pause, the reserved batch), paused (the chip, Resume), done with words that need a person
 *   (Suggest again, Use) and failed words (Try these again);
 * - undo's counts, and "Stops the run first" for a run still going;
 * - the Languages tab's "Show AI drafts to customers".
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AiTranslationState, FillEstimate, FillRun, LanguageCounts, PackagePage, PackagesMatrix, PackageSummary, PackageWords } from '../../api/i18n.js';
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

const SWAHILI = 'sw-KE';
const DEC_10 = Date.UTC(2026, 11, 10, 10, 42);

const LANGUAGES = [
  { tag: 'en-US', locale: 'en_US', name: 'English', dir: 'ltr' as const, plurals: ['one', 'other'] },
  { tag: 'de-DE', locale: 'de_DE', name: 'Deutsch', dir: 'ltr' as const, plurals: ['one', 'other'] },
  { tag: SWAHILI, locale: 'sw_KE', name: 'Kiswahili', dir: 'ltr' as const, plurals: ['one', 'other'] },
];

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
  languages: LANGUAGES,
  groups: [
    { kind: 'core', packages: [] },
    { kind: 'app', packages: [{ ...SHOP, languages: [counts('de-DE'), counts(SWAHILI, { percent: 0, written: 0, untranslated: 609 })] }] },
    { kind: 'addon', packages: [] },
    { kind: 'skin', packages: [] },
    { kind: 'site', packages: [] },
  ],
};

const SHOP_PAGE: PackagePage = {
  package: SHOP,
  version: 4,
  parts: [{ part: 'staff', words: 402 }],
  languages: [{ ...counts(SWAHILI, { percent: 0, written: 0, untranslated: 609 }), locale: 'sw_KE', name: 'Kiswahili', dir: 'ltr', room: { used: 1024, budget: 30720 } }],
  installs: [{ install: '', name: null, connectionId: null, edits: 0 }],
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
  parts: ['staff', 'customer'],
  counts: { all: 609, untranslated: 609, changed: 0, ai: 0, locked: 0, unused: 0, edited: 0, shipped: 0 },
  total: 1,
  capped: false,
  items: [{ part: 'customer', key: 'gift.wrap', english: 'Gift wrap', keyedByEnglish: false, shipped: null, edit: null, state: 'untranslated', states: ['untranslated'], plural: null, accessibleName: false, lock: null, unusedSince: null, deleteAt: null }],
  runs: [],
};

const PRICE = { usd: 0.62, model: 'claude-fable-5-2', name: 'Claude Fable 5.2', inPerMillion: 8, outPerMillion: 40, listPriceOn: '2026-12-12' };

function estimate(over: Partial<FillEstimate> = {}): FillEstimate {
  return {
    scope: 'app:shop',
    install: '',
    locale: 'sw_KE',
    tag: SWAHILI,
    language: 'Kiswahili',
    connection: { id: 'env:anthropic', provider: 'anthropic', model: 'claude-fable-5-2', operator: true },
    noConnection: null,
    mayChoose: true,
    limit: null,
    parts: [
      { part: 'staff', words: 402 },
      { part: 'customer', words: 207 },
    ],
    leftAlone: { locked: 9, drafts: 456, people: 3, shipped: 0 },
    terms: { keep: ['Marrow Lane'], map: [{ from: 'basket', to: 'kikapu' }] },
    words: 609,
    batches: 18,
    tokensIn: 41_000,
    tokensOut: 28_000,
    thinking: 144_000,
    price: PRICE,
    cap: { tokens: 90_000, suggested: 90_000, overspend: 4_000, overLimit: false },
    checks: { room: { ok: true, usedBytes: 1024, budgetBytes: 30720, expectedBytes: 19_456 }, allowance: { ok: true, operator: true, left: 1_200_000 }, drafts: { shown: false } },
    ...over,
  };
}

function run(over: Partial<FillRun> = {}): FillRun {
  return {
    id: 'trr_1',
    scope: 'app:shop',
    install: '',
    locale: 'sw_KE',
    tag: SWAHILI,
    status: 'running',
    stopped: null,
    connectionId: 'env:anthropic',
    model: 'claude-fable-5-2',
    capTokens: 90_000,
    reservedTokens: 4_600,
    spentIn: 20_000,
    spentOut: 15_400,
    price: PRICE,
    parts: ['staff', 'customer'],
    terms: { keep: [], map: [] },
    total: 609,
    written: 318,
    left: 291,
    skipped: 0,
    batches: 8,
    drafts: 318,
    needYou: [],
    failed: [],
    waitUntil: null,
    error: null,
    undone: null,
    startedBy: { id: 'u_sam', name: 'Sam Whelan' },
    createdAt: DEC_10,
    updatedAt: DEC_10,
    finishedAt: null,
    ...over,
  };
}

const DONE = run({
  status: 'done',
  written: 604,
  left: 0,
  drafts: 601,
  batches: 18,
  reservedTokens: 0,
  finishedAt: DEC_10 + 6 * 60_000,
  needYou: [
    { part: 'customer', key: 'pickup.free', english: 'Free collection from {time}', text: 'Bure kuanzia 7:00', problems: ['It has a number the English does not: 7:00.'], suggestion: null, resolved: false },
    { part: 'customer', key: 'gift.wrap', english: 'Gift wrap', text: 'Ufungaji wa zawadi kwa karatasi ya mapambo na utepe', problems: ['It is 51 characters long, more than four times the English (9).'], suggestion: { text: 'Kufunga zawadi', problems: [], at: DEC_10 }, resolved: false },
  ],
  failed: [
    { part: 'staff', key: 'orders.export.csvHint', why: 'The answer was cut off. Twice.' },
    { part: 'staff', key: 'shifts.swap.note', why: 'The answer was cut off. Twice.' },
  ],
});

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let systemActions: string[];
let aiState: AiTranslationState;
let estimateReply: FillEstimate;
let runs: FillRun[];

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
      if (url.startsWith('/api/v1/i18n/packages/app%3Ashop/words') && method === 'PUT') return ok({ ok: true, version: 5, row: null });
      if (url === '/api/v1/i18n/ai') return ok(aiState);
      if (url === '/api/v1/i18n/ai/drafts') return ok({ ok: true, locale: 'sw_KE', show: (body as { show: boolean }).show, hiddenDrafts: 0, version: 5 });
      if (url === '/api/v1/i18n/fill/estimate') return ok(estimateReply);
      if (url === '/api/v1/i18n/fill') return ok(run());
      if (url.startsWith('/api/v1/i18n/runs?')) return ok({ items: runs });
      const action = /^\/api\/v1\/i18n\/runs\/trr_1\/(\w+)$/.exec(url)?.[1];
      if (action === 'pause') return ok(run({ status: 'paused' }));
      if (action === 'resume') return ok(run());
      if (action === 'retry') return ok(run({ ...DONE, status: 'running', failed: [] }));
      if (action === 'undo') return ok({ ...run({ status: 'undone', undone: { at: DEC_10, removed: 601, approvedKept: 1, personKept: 2 } }), stoppedFirst: false });
      if (action === 'suggest') return ok({ part: 'customer', key: 'pickup.free', english: 'Free collection from {time}', text: 'Bure kuanzia {time}', problems: [] });
      if (url === '/api/v1/llm/connections') return ok({ connections: [{ id: 'env:anthropic', provider: 'anthropic', source: 'environment', baseUrl: null, hasKey: true, model: 'claude-fable-5-2' }], selected: null, shadowed: [] });
      if (url.startsWith('/api/v1/llm/connections/')) return ok({ models: [{ id: 'claude-fable-5-2', label: 'Claude Fable 5.2' }, { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }], source: 'static' });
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

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => restoreI18n());

function reset(): void {
  systemActions = ['translations.manage', 'translations.ai', 'llm.run'];
  aiState = {
    connection: { id: 'env:anthropic', provider: 'anthropic', model: 'claude-fable-5-2' },
    noConnection: null,
    mayFill: true,
    mayChoose: true,
    limit: null,
    languages: [
      { locale: 'en_US', tag: 'en-US', showDrafts: false, hiddenDrafts: 0 },
      { locale: 'de_DE', tag: 'de-DE', showDrafts: false, hiddenDrafts: 0 },
      { locale: 'sw_KE', tag: SWAHILI, showDrafts: false, hiddenDrafts: 670 },
    ],
  };
  estimateReply = estimate();
  runs = [];
}
reset();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  reset();
});

describe('the button', () => {
  it('is absent without “Fill translations with AI”', async () => {
    systemActions = ['translations.manage'];
    const { calls } = await renderAt(EDITOR);
    await screen.findByTestId('editor-rows');
    expect(screen.queryByTestId('fill-open')).toBeNull();
    expect(calls.some((call) => call.url.startsWith('/api/v1/i18n/ai') || call.url.startsWith('/api/v1/i18n/runs'))).toBe(false);
  });

  it('stays visible but off with no AI connection, with the banner and the way to set one up', async () => {
    aiState = { ...aiState, connection: null, noConnection: 'no-provider' };
    await renderAt(EDITOR);
    const banner = await screen.findByTestId('fill-off');
    expect(banner.textContent).toContain('Fill with AI needs an AI connection.');
    expect(within(banner).getByTestId('fill-set-up').getAttribute('href')).toBe('/studio/settings/ai');
    expect((screen.getByTestId('fill-open') as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks whoever can’t set up a connection to ask for one', async () => {
    systemActions = ['translations.manage', 'translations.ai'];
    aiState = { ...aiState, connection: null, noConnection: 'no-provider', mayChoose: false, limit: 60_000 };
    await renderAt(EDITOR);
    const banner = await screen.findByTestId('fill-off');
    expect(within(banner).queryByTestId('fill-set-up')).toBeNull();
    expect(banner.textContent).toContain('Ask the people who look after this server to set one up.');
  });
});

describe('the estimate', () => {
  it('lets a person with “Run AI assist” choose, prices a listed model and starts with what was picked', async () => {
    const { calls } = await renderAt(EDITOR);
    await waitFor(() => expect((screen.getByTestId('fill-open') as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(screen.getByTestId('fill-open'));
    const dialog = await screen.findByTestId('fill-dialog');
    await within(dialog).findByTestId('fill-estimate');
    expect(within(dialog).getByTestId('fill-left-alone').textContent).toBe('609 untranslated words. Left alone: 9 locked words, 456 AI drafts waiting for approval, and 3 words a person wrote.');
    expect(within(dialog).getByTestId('fill-price').textContent).toContain('$0.62');
    expect(within(dialog).getByTestId('fill-price').textContent).toContain('Claude Fable 5.2 list price on');
    expect(within(dialog).getByTestId('fill-terms').textContent).toContain('Marrow Lane');
    expect(within(dialog).getByTestId('fill-terms').textContent).toContain('basket');
    await waitFor(() => expect(within(dialog).getByTestId('fill-model').querySelectorAll('option')).toHaveLength(2));
    expect(within(dialog).getByTestId('fill-checks').textContent).toContain('The server’s AI allowance has about 1,200,000 tokens left.');
    expect(within(dialog).queryByTestId('fill-connection-line')).toBeNull();
    // Untick the staff screens, and stop at a lower cap.
    await userEvent.click(within(dialog.querySelector('[data-part="staff"]') as HTMLElement).getByRole('checkbox'));
    const cap = within(dialog).getByTestId('fill-cap') as HTMLInputElement;
    expect(cap.readOnly).toBe(false);
    await userEvent.clear(cap);
    await userEvent.type(cap, '50000');
    await waitFor(() => expect(calls.filter((call) => call.url === '/api/v1/i18n/fill/estimate').some((call) => (call.body as { capTokens?: number }).capTokens === 50_000)).toBe(true));
    await waitFor(() => expect((screen.getByTestId('fill-start') as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(screen.getByTestId('fill-start'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/fill')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/i18n/fill')?.body).toEqual({ scope: 'app:shop', install: '', locale: SWAHILI, parts: ['customer'], capTokens: 50_000 });
  });

  it('shows a translator the default connection and their limit, read-only, and warns past it', async () => {
    systemActions = ['translations.manage', 'translations.ai'];
    aiState = { ...aiState, mayChoose: false, limit: 60_000 };
    estimateReply = estimate({ mayChoose: false, limit: 60_000, cap: { tokens: 60_000, suggested: 69_000, overspend: 2_000, overLimit: true }, checks: { ...estimate().checks, allowance: { ok: true, operator: false, left: null } } });
    const { calls } = await renderAt(EDITOR);
    await waitFor(() => expect((screen.getByTestId('fill-open') as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(screen.getByTestId('fill-open'));
    const dialog = await screen.findByTestId('fill-dialog');
    const line = await within(dialog).findByTestId('fill-connection-line');
    expect(line.textContent).toContain('Uses the default connection: Anthropic · Claude Fable 5.2, up to 60,000 tokens a run.');
    expect(within(dialog).queryByTestId('fill-connection')).toBeNull();
    expect((within(dialog).getByTestId('fill-cap') as HTMLInputElement).readOnly).toBe(true);
    expect(within(dialog).getByTestId('fill-over-limit').textContent).toContain('about 69,000 tokens: more than your 60,000');
    expect(within(dialog).getByTestId('fill-checks').textContent).not.toContain('allowance');
    expect(calls.some((call) => call.url === '/api/v1/llm/connections')).toBe(false);
    await userEvent.click(screen.getByTestId('fill-start'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/fill')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/i18n/fill')?.body).toEqual({ scope: 'app:shop', install: '', locale: SWAHILI });
  });

  it('is offered on a language’s ⋯ menu of the package page', async () => {
    await renderAt('/studio/translations/app%3Ashop');
    await screen.findByTestId('translations-package');
    await userEvent.click(screen.getByRole('button', { name: 'More for Kiswahili' }));
    await userEvent.click(await screen.findByTestId('fill-menu'));
    expect(await screen.findByRole('heading', { name: 'Fill Kiswahili with AI' })).toBeTruthy();
  });
});

describe('the run card', () => {
  it('shows a run going: written and the batch in hand, and pauses it', async () => {
    runs = [run()];
    const { calls } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    expect(card.textContent).toContain('Filling Kiswahili with AI · 318 of 609 words');
    expect(card.textContent).toContain('Started by Sam Whelan at');
    expect(within(card).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('318');
    expect(within(card).getByTestId('fill-run-reserved').getAttribute('style')).not.toContain('--held: 0%');
    expect(within(card).getByTestId('fill-run-written').textContent).toContain('318 / 609');
    await userEvent.click(within(card).getByTestId('fill-pause'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/runs/trr_1/pause' && call.method === 'POST')).toBe(true));
  });

  it('marks a paused run and resumes it', async () => {
    runs = [run({ status: 'paused', reservedTokens: 0 })];
    const { calls } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    expect(within(card).getByTestId('fill-run-paused').textContent).toBe('Paused');
    expect(within(card).getByTestId('fill-run-why').textContent).toContain('Paused after the batch in hand.');
    await userEvent.click(within(card).getByTestId('fill-resume'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/runs/trr_1/resume')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/i18n/runs/trr_1/resume')?.body).toEqual({});
  });

  it('gives a run that stopped at its cap a higher one', async () => {
    runs = [run({ status: 'paused', stopped: 'cap', reservedTokens: 0 })];
    const { calls } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    expect(within(card).getByTestId('fill-run-why').textContent).toContain('It stopped at its cap of 90,000 tokens.');
    expect((within(card).getByTestId('fill-run-cap') as HTMLInputElement).value).toBe('135000');
    await userEvent.click(within(card).getByTestId('fill-resume'));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/i18n/runs/trr_1/resume')?.body).toEqual({ capTokens: 135_000 }));
  });

  it('ends with the words that need a person and those that failed', async () => {
    runs = [DONE];
    const { calls } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    expect(within(card).getByTestId('fill-run-title').textContent).toBe('Filled 604 of 609 words · 2 words need you');
    expect(within(card).getByTestId('fill-approve-run').textContent).toContain('Approve the run · 601');
    expect(within(card).getByTestId('fill-run-spent').textContent).toContain('≈ $0.62');
    const needs = within(card).getByTestId('fill-needs');
    const free = needs.querySelector('[data-need="pickup.free"]') as HTMLElement;
    expect(free.textContent).toContain('Has a number the English doesn’t: 7:00.');
    const wrap = needs.querySelector('[data-need="gift.wrap"]') as HTMLElement;
    expect(wrap.textContent).toContain('Suggested again');
    expect(within(wrap).getByTestId('fill-need-text').textContent).toBe('Kufunga zawadi');
    await userEvent.click(within(wrap).getByTestId('fill-need-use'));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url.endsWith('/words'))).toBe(true));
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ install: '', locale: 'sw_KE', part: 'customer', key: 'gift.wrap', value: 'Kufunga zawadi' });
    await userEvent.click(within(free).getByTestId('fill-need-suggest'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/runs/trr_1/suggest')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/i18n/runs/trr_1/suggest')?.body).toEqual({ part: 'customer', key: 'pickup.free', rejected: 'Bure kuanzia 7:00', reason: 'It has a number the English does not: 7:00.' });
    const failed = within(card).getByTestId('fill-failed');
    expect(failed.textContent).toContain('2 words failed');
    expect(failed.textContent).toContain('The answer for its batch was cut off twice.');
    expect(within(failed).getByTestId('fill-retry').textContent).toContain('Try these 2 again');
    await userEvent.click(within(failed).getByTestId('fill-retry'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/runs/trr_1/retry' && call.method === 'POST')).toBe(true));
  });

  it('“Write it” shows that word in the editor', async () => {
    runs = [DONE];
    const { router } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    await userEvent.click(within(card.querySelector('[data-need="gift.wrap"]') as HTMLElement).getByTestId('fill-need-write'));
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>)['q']).toBe('gift.wrap'));
  });
});

describe('undo', () => {
  it('names what it removes and what it skips, and that tokens are not given back', async () => {
    runs = [DONE];
    const { calls } = await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    await userEvent.click(within(card).getByTestId('fill-undo-open'));
    const dialog = await screen.findByTestId('fill-undo-dialog');
    expect(within(dialog).queryByTestId('fill-undo-stops')).toBeNull();
    expect(within(dialog).getByTestId('fill-undo-removes').textContent).toBe('601 AI drafts this run wrote');
    expect(within(dialog).getByTestId('fill-undo-skips').textContent).toContain('3 words');
    expect(dialog.textContent).toContain('The 35,400 tokens the run spent are not given back.');
    await userEvent.click(screen.getByTestId('fill-undo-run'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/runs/trr_1/undo' && call.method === 'POST')).toBe(true));
  });

  it('stops a run still going first', async () => {
    runs = [run()];
    await renderAt(EDITOR);
    const card = await screen.findByTestId('fill-run');
    await userEvent.click(within(card).getByTestId('fill-undo-open'));
    const dialog = await screen.findByTestId('fill-undo-dialog');
    expect(within(dialog).getByTestId('fill-undo-stops').textContent).toContain('Stops the run first');
  });
});

describe('the Languages tab', () => {
  it('switches “Show AI drafts to customers” per language, off by default, English being the source', async () => {
    const { calls } = await renderAt('/studio/translations?tab=languages');
    const table = await screen.findByTestId('translations-languages');
    expect(screen.getByTestId('drafts-note').textContent).toContain('Staff always see AI drafts, marked.');
    const english = table.querySelector('[data-language="en-US"]') as HTMLElement;
    expect(english.textContent).toContain('English is the source.');
    expect(within(english).queryByRole('switch')).toBeNull();
    const swahili = table.querySelector(`[data-language="${SWAHILI}"]`) as HTMLElement;
    await waitFor(() => expect(within(swahili).getByTestId('drafts-line').textContent).toContain('670 AI drafts customers don’t see.'));
    const toggle = within(swahili).getByRole('switch', { name: 'Show AI drafts to customers in Kiswahili' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await userEvent.click(toggle);
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/i18n/ai/drafts')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/i18n/ai/drafts')?.body).toEqual({ locale: 'sw_KE', show: true });
  });
});
