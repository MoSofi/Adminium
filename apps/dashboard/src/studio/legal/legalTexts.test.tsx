// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Legal texts (`/studio/legal`), router-mounted:
 *
 *  - the matrix: this server's row and one per install, "Own, version N" /
 *    "Server's, version N" with the INSTALL's N across its row (never a number
 *    per kind), "Empty" for a needed kind with nothing shown, a new install's
 *    banner, every cell a named link; a table when wide, one card per row on
 *    a phone;
 *  - the editor: the toolbar holds the small Markdown's four marks and no
 *    Bold; a mark changes the text; the preview reads it through legal-kit's
 *    reader (a typed `<` stays text); Save draft writes the kind's draft to
 *    the install it names; "Publish as version N" sends N and says when other
 *    kinds' drafts go along; both refusals (`LEGAL_VERSION_MOVED`,
 *    `LEGAL_NOTHING_TO_PUBLISH`) are said in plain words; an old version is
 *    read-only and can start a new draft;
 *  - "Use this server's texts": the switch writes `follows`, and an install
 *    that names its own business while showing the server's legal notice is
 *    warned;
 *  - the business identity: what it reads as, its save, the empty state and
 *    the app's own settings as the source;
 *  - an app role sees its own install only, with no server row.
 *
 * Accessibility is asserted here because the axe sweep never reaches a
 * dashboard screen: the names below are the ones axe would check.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import type { InstallState, LegalMatrix, ScopeState, VersionSummary, VersionWhole } from './legalApi.js';
import { languageName } from './LegalEditor.js';
import { needLines } from './LegalNeeds.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

interface Call {
  method: string;
  url: string;
  body: unknown;
  install: string | null;
}

const NOV_14 = Date.UTC(2026, 10, 14, 10);
const TERMS_V3 = '## § 1 Scope\nThese terms apply to every order.';
const TERMS_DRAFT = '## § 1 Scope\nThese terms apply to every order, from 1 December.';

let roles: string[];
let systemActions: string[];
let matrix: LegalMatrix;
let shop: InstallState;
let server: ScopeState;
let versions: VersionSummary[];
let publishReply: { status: number; body: unknown };

function freshFixtures(): void {
  matrix = {
    server: {
      number: 2,
      publishedAt: NOV_14,
      kinds: [
        { kind: 'legal_notice', state: 'own', changed: false, followedBy: ['shop'] },
        { kind: 'privacy', state: 'own', changed: false, followedBy: [] },
      ],
    },
    installs: [
      {
        scope: 'mf_shop',
        key: 'shop',
        address: 'shop',
        name: 'Online Shop',
        connectionId: 'con_1',
        reads: true,
        number: 3,
        publishedAt: NOV_14,
        kinds: [
          { kind: 'legal_notice', state: 'server', followsServer: true, changed: false, needed: false },
          { kind: 'privacy', state: 'own', followsServer: false, changed: false, needed: false },
          { kind: 'terms', state: 'own', followsServer: false, changed: true, needed: false },
          { kind: 'withdrawal_info', state: 'own', followsServer: false, changed: false, needed: false },
        ],
        identityNamed: true,
      },
      {
        scope: 'mf_shopb',
        key: 'shop',
        address: 'shop~b',
        name: 'Brindle Yarns shop',
        connectionId: 'con_2',
        reads: true,
        number: null,
        publishedAt: null,
        kinds: [
          { kind: 'legal_notice', state: 'empty', followsServer: false, changed: false, needed: true },
          { kind: 'privacy', state: 'empty', followsServer: false, changed: false, needed: true },
          { kind: 'terms', state: 'empty', followsServer: false, changed: false, needed: true },
          { kind: 'withdrawal_info', state: 'empty', followsServer: false, changed: false, needed: true },
        ],
        identityNamed: false,
      },
    ],
  };
  shop = {
    scope: 'mf_shop',
    number: 3,
    publishedAt: NOV_14,
    next: 4,
    key: 'shop',
    address: 'shop',
    name: 'Online Shop',
    reads: true,
    kinds: [
      { kind: 'legal_notice', published: '## Impressum\nFennick Print Works', source: 'server', fromServerNumber: 2, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: true, server: { number: 2, body: '## Impressum\nFennick Print Works' } },
      { kind: 'privacy', published: 'Privacy, own.', source: 'own', fromServerNumber: null, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: false, server: { number: 2, body: 'Privacy, the server’s.' } },
      { kind: 'terms', published: TERMS_V3, source: 'own', fromServerNumber: null, publishedLanguage: null, language: null, draft: TERMS_DRAFT, changed: true, followsServer: false, server: null },
      { kind: 'withdrawal_info', published: 'You may withdraw within 14 days.', source: 'own', fromServerNumber: null, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: false, server: null },
    ],
    identity: { identity: { name: 'Fennick Print Works', address: 'Kanalstraße 14\n20457 Hamburg', email: 'hello@fennick.example', representative: 'Mara Fennick' }, source: 'studio', written: { name: 'Fennick Print Works', address: 'Kanalstraße 14\n20457 Hamburg', email: 'hello@fennick.example', representative: 'Mara Fennick' } },
    needs: null,
  };
  server = {
    scope: 'server',
    number: 2,
    publishedAt: NOV_14,
    next: 3,
    kinds: [
      { kind: 'legal_notice', published: '## Impressum\nFennick Print Works', source: 'own', fromServerNumber: null, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: false, server: null },
      { kind: 'privacy', published: 'Privacy, the server’s.', source: 'own', fromServerNumber: null, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: false, server: null },
    ],
  };
  versions = [
    { number: 3, cause: 'publish', publishedAt: NOV_14, publishedByName: 'Mara Fennick', kinds: [{ kind: 'legal_notice', fromServerNumber: 2 }, { kind: 'terms', fromServerNumber: null }] },
    { number: 2, cause: 'server', publishedAt: NOV_14 - 86_400_000 * 20, publishedByName: null, kinds: [{ kind: 'legal_notice', fromServerNumber: 1 }, { kind: 'terms', fromServerNumber: null }] },
    { number: 1, cause: 'import', publishedAt: NOV_14 - 86_400_000 * 40, publishedByName: null, kinds: [{ kind: 'terms', fromServerNumber: null }] },
  ];
  publishReply = { status: 200, body: { data: { number: 4 } } };
}

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ method, url, body, install: headers['x-adminium-install'] ?? null });
      const ok = (data: unknown, status = 200) => Promise.resolve(jsonResponse(status, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles, nav: { groups: [] }, systemActions }) });
      if (url === '/api/v1/legal' && method === 'GET') return ok({ data: matrix });
      if (url === '/api/v1/legal/needs') return ok({ data: { installs: [] } });
      if (url === '/api/v1/legal/server' && method === 'GET') return ok({ data: server });
      if (url === '/api/v1/legal/server/versions') return ok({ data: { versions: [{ number: 2, cause: 'publish', publishedAt: NOV_14, publishedByName: 'Mara Fennick', kinds: [{ kind: 'legal_notice', fromServerNumber: null }] }] } });
      if (url === '/api/v1/legal/apps/shop' && method === 'GET') return ok({ data: shop });
      if (url === '/api/v1/legal/apps/shop/versions') return ok({ data: { versions } });
      if (url === '/api/v1/legal/apps/shop/versions/1') {
        const whole: VersionWhole = { number: 1, cause: 'import', publishedAt: versions[2]!.publishedAt, publishedByName: null, texts: [{ kind: 'terms', body: '## Old terms\nAs the app kept them.', fromServerNumber: null, language: null }] };
        return ok({ data: whole });
      }
      if (url.startsWith('/api/v1/legal/apps/shop/drafts/') && method === 'PUT') {
        const kind = url.split('/').pop()!;
        const { body: text, language = null } = body as { body: string; language?: string | null };
        shop = { ...shop, kinds: shop.kinds.map((one) => (one.kind === kind ? { ...one, draft: text, language, changed: text !== one.published || language !== one.publishedLanguage } : one)) };
        return ok({ data: { kind, body: text, followsServer: false, language, updatedAt: Date.UTC(2026, 11, 2, 10, 12) } });
      }
      if (url === '/api/v1/legal/apps/shop/publish' && method === 'POST') return ok(publishReply.body, publishReply.status);
      if (url.startsWith('/api/v1/legal/apps/shop/follow/') && method === 'PUT') {
        const kind = url.split('/').pop()!;
        const follows = (body as { follows: boolean }).follows;
        shop = { ...shop, kinds: shop.kinds.map((one) => (one.kind === kind ? { ...one, followsServer: follows } : one)) };
        return ok({ data: { kind, follows, number: follows ? 4 : null } });
      }
      if (url === '/api/v1/legal/apps/shop/identity' && method === 'PUT') {
        const written = body as InstallState['identity']['written'];
        shop = { ...shop, identity: { identity: written, source: 'studio', written } };
        return ok({ data: shop.identity });
      }
      if (url === '/api/v1/legal/apps/shop~b' && method === 'GET') {
        const empty: InstallState = {
          ...shop,
          scope: 'mf_shopb',
          address: 'shop~b',
          name: 'Brindle Yarns shop',
          number: null,
          publishedAt: null,
          next: 1,
          kinds: shop.kinds.map((one) => ({ ...one, published: null, source: null, fromServerNumber: null, publishedLanguage: null, language: null, draft: null, changed: false, followsServer: false })),
          identity: { identity: null, source: null, written: null },
        };
        return ok({ data: empty });
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${method} ${url}` } }));
    }),
  );
  return calls;
}

function wideScreen(wide: boolean): void {
  window.matchMedia = ((query: string) =>
    ({
      matches: wide,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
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
afterAll(() => {
  restoreI18n();
});
beforeEach(() => {
  roles = ['super-admin'];
  systemActions = ['users.manage', 'settings.manage', 'privacy.manage'];
  freshFixtures();
  wideScreen(true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the matrix', () => {
  it('numbers each install once: the same N across its row, the server row its own', async () => {
    await renderAt('/studio/legal');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Which text each app shows, per kind. One row per app install.')).toBeTruthy();
    const rows = within(table).getAllByTestId('legal-row');
    expect(rows).toHaveLength(3);
    // This server: its own sequence; terms, withdrawal and the accessibility statement are each app's own.
    expect(within(rows[0]!).getAllByText('Version 2')).toHaveLength(2);
    expect(within(rows[0]!).getAllByText('Each app writes its own')).toHaveLength(3);
    // The shop: every cell names version 3, the install's number, whose ever text it is.
    expect(within(rows[1]!).getByText('Server’s, version 3')).toBeTruthy();
    expect(within(rows[1]!).getAllByText('Own, version 3')).toHaveLength(3);
    expect(within(rows[1]!).getByText('Version 4 drafted')).toBeTruthy();
    // The new install: empty, needed, never another install's texts.
    expect(within(rows[2]!).getAllByText('Empty')).toHaveLength(4);
    expect(screen.getByText('Brindle Yarns shop has no legal texts yet')).toBeTruthy();
    expect(within(rows[2]!).getByRole('link', { name: 'Business identity: empty' })).toBeTruthy();
  });

  it('names every cell for a screen reader and opens the editor at that kind', async () => {
    const { router } = await renderAt('/studio/legal');
    const cell = await screen.findByRole('link', { name: 'Online Shop, Terms: Own, version 3, Version 4 drafted. Open' });
    await userEvent.click(cell);
    await waitFor(() => expect(router.state.location.search).toEqual({ scope: 'shop', kind: 'terms' }));
    expect(await screen.findByTestId('legal-editor')).toBeTruthy();
  });

  it('is one card per row on a phone', async () => {
    wideScreen(false);
    await renderAt('/studio/legal');
    const list = await screen.findByRole('list', { name: 'Which text each app shows, per kind. One row per app install.' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(list).getByRole('region', { name: 'Online Shop' })).toBeTruthy();
  });

  it('shows an app role its own install only, with no server row', async () => {
    roles = ['shop-owner'];
    systemActions = [];
    matrix = { installs: [matrix.installs[0]!] };
    await renderAt('/studio/legal');
    const rows = await screen.findAllByTestId('legal-row');
    expect(rows).toHaveLength(1);
    expect(screen.queryByText('This server')).toBeNull();
    // One install: its identity is one press from the top.
    expect(screen.getAllByRole('link', { name: 'Business identity' }).length).toBeGreaterThan(0);
  });

  it('says so when there is nothing to write', async () => {
    roles = ['editor'];
    systemActions = [];
    matrix = { installs: [] };
    await renderAt('/studio/legal');
    expect(await screen.findByText('No legal texts to write here')).toBeTruthy();
  });
});

describe('the editor', () => {
  it('offers only the small Markdown’s marks, and a mark changes the text', async () => {
    await renderAt('/studio/legal?scope=shop&kind=terms');
    const toolbar = await screen.findByRole('toolbar', { name: 'Formatting' });
    expect(within(toolbar).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Heading', 'Bulleted list', 'Numbered list', 'Link']);
    expect(within(toolbar).queryByRole('button', { name: 'Bold' })).toBeNull();
    expect(screen.getByText('Headings, paragraphs, lists and links.')).toBeTruthy();

    const area = screen.getByLabelText<HTMLTextAreaElement>('Draft of version 4, Markdown');
    expect(area.value).toBe(TERMS_DRAFT);
    area.setSelectionRange(area.value.length, area.value.length);
    await userEvent.click(within(toolbar).getByRole('button', { name: 'Bulleted list' }));
    expect(area.value.split('\n').pop()).toBe('- These terms apply to every order, from 1 December.');
    expect(screen.getByTestId('legal-saved').textContent).toBe('Not saved');
  });

  it('previews through the apps’ own reader: headings, lists, links, and a typed < stays text', async () => {
    await renderAt('/studio/legal?scope=shop&kind=terms');
    const area = await screen.findByLabelText<HTMLTextAreaElement>('Draft of version 4, Markdown');
    await userEvent.clear(area);
    await userEvent.type(area, '## Prices{enter}- a <b>bold</b> claim{enter}{enter}Ask [[us](https://shop.example/contact).');
    const doc = screen.getByTestId('legal-preview-doc');
    expect(within(doc).getByRole('heading', { name: 'Prices' })).toBeTruthy();
    expect(within(doc).getByRole('listitem').textContent).toBe('a <b>bold</b> claim');
    expect(doc.querySelector('b')).toBeNull();
    expect(within(doc).getByRole('link', { name: 'us' }).getAttribute('href')).toBe('https://shop.example/contact');
    expect(screen.getByText('Draft preview · version 4')).toBeTruthy();
    // The Arabic page runs right to left around the owner's text.
    await userEvent.click(screen.getByRole('radio', { name: 'Arabic page · RTL' }));
    const region = screen.getByRole('region', { name: 'Preview of an Arabic page, right to left' });
    expect(region.getAttribute('dir')).toBe('rtl');
    expect(within(region).getByRole('heading', { name: 'الشروط' })).toBeTruthy();
  });

  it('saves the draft to the install it names', async () => {
    const { calls } = await renderAt('/studio/legal?scope=shop&kind=terms');
    const area = await screen.findByLabelText<HTMLTextAreaElement>('Draft of version 4, Markdown');
    await userEvent.type(area, ' Thank you.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/drafts/terms')).toBe(true));
    const put = calls.find((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/drafts/terms')!;
    expect(put.body).toEqual({ body: `${TERMS_DRAFT} Thank you.`, language: null });
    expect(put.install).toBe('mf_shop');
    await waitFor(() => expect(screen.getByTestId('legal-saved').textContent).toMatch(/^Draft saved /));
  });

  it('saves the language a text is written in, and marks the preview up as it', async () => {
    const { calls } = await renderAt('/studio/legal?scope=shop&kind=terms');
    const picker = await screen.findByLabelText<HTMLSelectElement>(/Written in/);
    expect(picker.value).toBe('');
    expect(within(picker).getByRole('option', { name: 'This server’s language' })).toBeTruthy();
    expect(within(picker).getByRole('option', { name: 'German · Deutsch' })).toBeTruthy();
    await userEvent.selectOptions(picker, 'de-DE');
    expect(screen.getByTestId('legal-saved').textContent).toBe('Not saved');
    expect(screen.getByTestId('legal-preview-doc').getAttribute('lang')).toBe('de-DE');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/drafts/terms')).toBe(true));
    expect(calls.find((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/drafts/terms')!.body).toEqual({ body: TERMS_DRAFT, language: 'de-DE' });
    // A language the eight do not name is still offered when the text has it.
    expect(languageName('sv-SE', 'en-US')).toBe('Swedish · svenska');
    expect(languageName('en-US', 'en-US')).toBe('English');
    expect(languageName('zh-TW', 'en-US')).toBe('Traditional Chinese · 繁體中文');
  });

  it('publishes as the install’s next number, and says which other drafts go along', async () => {
    shop = { ...shop, kinds: shop.kinds.map((one) => (one.kind === 'privacy' ? { ...one, draft: 'Privacy, edited.', changed: true } : one)) };
    const { calls } = await renderAt('/studio/legal?scope=shop&kind=terms');
    expect(await screen.findByText('Publishing also publishes the drafts of: Privacy.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Publish as version 4' }));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/legal/apps/shop/publish')).toBe(true));
    const post = calls.find((call) => call.url === '/api/v1/legal/apps/shop/publish')!;
    expect(post.body).toEqual({ expect: 4 });
    expect(post.install).toBe('mf_shop');
    expect(await screen.findByText('Published as version 4')).toBeTruthy();
  });

  it('says plainly when someone published meanwhile', async () => {
    publishReply = { status: 409, body: { error: { code: 'LEGAL_VERSION_MOVED', message: 'Someone published meanwhile: the next version is 5.', details: { next: 5 } } } };
    const { calls } = await renderAt('/studio/legal?scope=shop&kind=terms');
    await userEvent.click(await screen.findByRole('button', { name: 'Publish as version 4' }));
    const alert = await screen.findByTestId('legal-refusal');
    expect(alert.textContent).toContain('Someone published version 4 meanwhile. The texts are read again: check them, then publish as version 5.');
    // The scope is read again.
    await waitFor(() => expect(calls.filter((call) => call.method === 'GET' && call.url === '/api/v1/legal/apps/shop').length).toBeGreaterThan(1));
  });

  it('says plainly when nothing changed', async () => {
    publishReply = { status: 409, body: { error: { code: 'LEGAL_NOTHING_TO_PUBLISH', message: 'Nothing changed since the last version: there is nothing to publish.' } } };
    await renderAt('/studio/legal?scope=shop&kind=withdrawal_info');
    await userEvent.click(await screen.findByRole('button', { name: 'Publish as version 4' }));
    expect((await screen.findByTestId('legal-refusal')).textContent).toContain('Nothing changed since version 3, so there is nothing to publish.');
  });

  it('reads an old version locked, and starts a new draft from it', async () => {
    await renderAt('/studio/legal?scope=shop&kind=terms');
    const list = await screen.findByTestId('legal-versions');
    await waitFor(() => expect(within(list).getAllByTestId('legal-version')).toHaveLength(4));
    expect(within(list).getByText('Moved from the app')).toBeTruthy();
    expect(within(list).getByText('In force')).toBeTruthy();
    await userEvent.click(within(list).getByRole('button', { name: 'View Version 1' }));
    const area = await screen.findByLabelText<HTMLTextAreaElement>('Version 1, as published, Markdown');
    await waitFor(() => expect(area.value).toBe('## Old terms\nAs the app kept them.'));
    expect(area.readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: /Publish as version/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'New draft from version 1' }));
    const draft = screen.getByLabelText<HTMLTextAreaElement>('Draft of version 4, Markdown');
    expect(draft.value).toBe('## Old terms\nAs the app kept them.');
    expect(draft.readOnly).toBe(false);
  });

  it('keeps Write and Preview as real tabs on a phone', async () => {
    wideScreen(false);
    await renderAt('/studio/legal?scope=shop&kind=terms');
    const tabs = await screen.findByRole('tablist', { name: 'Write or preview' });
    const preview = within(tabs).getByRole('tab', { name: 'Preview' });
    await userEvent.click(preview);
    expect(screen.getByRole('tabpanel', { name: 'Preview' })).toBeTruthy();
    expect(screen.getByTestId('legal-preview')).toBeTruthy();
  });

  it('writes the server’s own set without a source switch', async () => {
    await renderAt('/studio/legal?scope=server&kind=legal_notice');
    expect(await screen.findByRole('button', { name: 'Publish as version 3' })).toBeTruthy();
    expect(screen.queryByTestId('legal-source')).toBeNull();
    // The server keeps the legal notice and the privacy notice only.
    const nav = screen.getByRole('navigation', { name: 'Kinds of text' });
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
  });
});

describe('“Use this server’s texts”', () => {
  it('locks the text to the server’s, and warns when the install names its own business', async () => {
    await renderAt('/studio/legal?scope=shop&kind=legal_notice');
    const group = await screen.findByRole('radiogroup', { name: 'Where this app’s legal notice comes from' });
    expect(within(group).getByRole('radio', { name: /Use this server’s texts/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('legal-lock').textContent).toContain('This app shows this server’s text.');
    expect(screen.getByLabelText<HTMLTextAreaElement>('This server’s text, its version 2, Markdown').readOnly).toBe(true);
    expect(screen.getByTestId('legal-wrong-trader').textContent).toContain('Its customers would read another trader’s details.');
  });

  it('switches to the app’s own, and back, through the follow switch', async () => {
    const { calls } = await renderAt('/studio/legal?scope=shop&kind=privacy');
    const group = await screen.findByRole('radiogroup', { name: 'Where this app’s privacy notice comes from' });
    await userEvent.click(within(group).getByRole('radio', { name: /Use this server’s texts/ }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/follow/privacy')).toBe(true));
    const put = calls.find((call) => call.url === '/api/v1/legal/apps/shop/follow/privacy')!;
    expect(put.body).toEqual({ follows: true });
    expect(put.install).toBe('mf_shop');
    expect(await screen.findByText('This app now uses this server’s text, as its version 4.')).toBeTruthy();
  });
});

describe('the business identity', () => {
  it('reads as the legal notice will, and saves what was typed', async () => {
    const { calls } = await renderAt('/studio/legal?scope=shop&view=identity');
    const name = await screen.findByLabelText<HTMLInputElement>(/Business name/);
    expect(name.value).toBe('Fennick Print Works');
    const lines = screen.getByTestId('legal-identity-lines');
    expect(within(lines).getByText('Fennick Print Works')).toBeTruthy();
    // Phone is optional; the regulated profession's fields appear with the switch.
    await userEvent.type(screen.getByLabelText(/^Phone/), '+49 40 5550 1234');
    await userEvent.click(screen.getByRole('switch', { name: 'A regulated profession' }));
    await userEvent.type(screen.getByLabelText(/^Chamber/), 'Ärztekammer Westmark');
    expect(within(lines).getByText('Ärztekammer Westmark')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url === '/api/v1/legal/apps/shop/identity')).toBe(true));
    const put = calls.find((call) => call.url === '/api/v1/legal/apps/shop/identity')!;
    expect(put.install).toBe('mf_shop');
    expect(put.body).toEqual({
      name: 'Fennick Print Works',
      address: 'Kanalstraße 14\n20457 Hamburg',
      email: 'hello@fennick.example',
      phone: '+49 40 5550 1234',
      representative: 'Mara Fennick',
      profession: { chamber: 'Ärztekammer Westmark' },
    });
    expect(await screen.findByText('Business identity saved')).toBeTruthy();
  });

  it('says a new install names no seller, never another’s', async () => {
    await renderAt('/studio/legal?scope=shop~b&view=identity');
    expect((await screen.findByTestId('legal-identity-empty')).textContent).toContain('It is never taken from another app or from this server.');
    expect(screen.getByTestId('legal-identity-status').textContent).toBe('4 needed fields empty');
    // Nothing to save while the name is empty and nothing was written.
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true);
  });

  it('says when the app’s own settings name the business', async () => {
    shop = { ...shop, identity: { identity: { name: 'Fennick (from the app)' }, source: 'app', written: null } };
    await renderAt('/studio/legal?scope=shop&view=identity');
    expect((await screen.findByTestId('legal-identity-from-app')).textContent).toContain('Read from Online Shop’s own settings.');
    expect(screen.getByLabelText<HTMLInputElement>(/Business name/).value).toBe('Fennick (from the app)');
  });

  it('refuses an e-mail address that is not one before it is sent', async () => {
    await renderAt('/studio/legal?scope=shop&view=identity');
    const email = await screen.findByLabelText<HTMLInputElement>(/^E-mail/);
    await userEvent.clear(email);
    await userEvent.type(email, 'hello at fennick');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Use one e-mail address, such as hello@example.com.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('copying the app’s earlier texts', () => {
  it('says how it went above the editor: copied, drafts, or failed and tried again', async () => {
    shop = { ...shop, import: { state: 'done', outcome: 'published', versions: 3, error: null, triedAt: NOV_14 } };
    await renderAt('/studio/legal?scope=shop&kind=terms');
    expect((await screen.findByTestId('legal-import-line')).textContent).toBe('Your earlier texts were copied in as version 3.');
    cleanup();

    shop = { ...shop, import: { state: 'failed', outcome: null, versions: 0, error: 'the settings row is missing', triedAt: NOV_14 } };
    await renderAt('/studio/legal?scope=shop&kind=terms');
    const failed = await screen.findByTestId('legal-import-line');
    expect(failed.getAttribute('role')).toBe('alert');
    expect(failed.textContent).toBe('Copying your earlier texts failed: the settings row is missing. It is tried again on the next update.');
  });

  it('says nothing when there was nothing to copy', async () => {
    shop = { ...shop, import: { state: 'done', outcome: 'nothing', versions: 0, error: null, triedAt: NOV_14 } };
    await renderAt('/studio/legal?scope=shop&kind=terms');
    await screen.findByRole('toolbar', { name: 'Formatting' });
    expect(screen.queryByTestId('legal-import-line')).toBeNull();
  });

  it('counts a failed copy as a need, never a pause', () => {
    const lines = needLines({ scope: 'ins_1', key: 'shop', address: 'shop', name: 'Online Shop', number: 1, eu: true, missing: [], identityMissing: false, importFailed: true });
    expect(lines.map((line) => line.title)).toEqual(['Earlier texts not copied yet']);
  });
});
