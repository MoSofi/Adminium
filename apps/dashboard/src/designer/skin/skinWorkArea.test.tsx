// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A skin session's work area and "Your skins" on Designer
 * Home: the shop wearing the skin as this person's draft, the
 * panel drawn from the skin and its review, "Fix it" in the person's place,
 * Use on this shop through the upload and "use", and a skin started from a copy.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { AppToastProvider } from '../../pages/toasts.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { DesignerEvent, DesignerSession, SkinApp, SkinState } from '../api.js';
import { YourSkins } from '../home/YourSkins.js';
import { SkinWorkArea, skinWrites } from './SkinWorkArea.js';
import { SkinsOfferCard } from '../parts/chat.js';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', async (load) => ({ ...(await load<typeof import('@tanstack/react-router')>()), useNavigate: () => navigate }));

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => {
  vi.unstubAllGlobals();
  navigate.mockReset();
});

const SESSION: DesignerSession = {
  id: 'ds_000000000000000000000001',
  kind: 'skin',
  skin: { folder: 'harbour', app: 'ecommerce-shop', contract: '1.5', address: null, from: { kind: 'blank' } },
  appKey: 'ecommerce-shop',
  title: 'Harbour',
  target: 'web',
  connectionId: 'env:x',
  model: 'm',
  createdAt: 0,
  updatedAt: 0,
  turns: 1,
  version: null,
  createdApp: false,
  tokens: { in: 0, out: 0 },
};

const STATE = (over: Partial<SkinState> = {}): SkinState => ({
  folder: 'harbour',
  app: 'ecommerce-shop',
  address: null,
  contract: '1.5',
  skin: { name: 'Harbour', tokens: { light: { '--bg': '#f7f7f5', '--accent': '#1d3557' }, dark: { '--bg': '#121211' } }, faces: [{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }], slots: { header: {} } },
  slots: ['header', 'footer'],
  rulesSlots: ['header', 'announcement', 'footer'],
  files: { 'skin.json': 'e30=' },
  bytes: 2,
  mark: 'm1', pairs: [], local: { key: 'local-harbour-skin', version: '1.0.0', next: '1.0.0' },
  review: { verdict: 'changes', findings: [{ level: 'must-fix', code: 'aa', where: 'skin.json › tokens › light', words: '--accent on --bg is 2.1:1; it needs 4.5:1' }], languages: ['en'], incomplete: [{ language: 'de', missing: ['more'] }] },
  ...over,
});

function draw(state: SkinState, more: (url: string, init?: RequestInit) => Response | undefined = () => undefined, session: DesignerSession = SESSION) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, ...(init === undefined ? {} : { init }) });
      const answered = more(url, init);
      if (answered !== undefined) return answered;
      if (url.endsWith('/skin-draft')) return jsonResponse(200, { draftId: 'd1', bytes: 2 });
      // A server with no preview address: the shop's own pages (the frame has its own test).
      if (url.endsWith('/skin/frame')) return jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'This server has no preview address.' } });
      if (url.endsWith('/preview')) return jsonResponse(200, { url: `${window.location.origin}/apps/ecommerce-shop/customer/_preview/t1`, expiresAt: 1 });
      return jsonResponse(200, state);
    }),
  );
  const onFix = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SkinWorkArea session={session} turnsDone={1} working={false} onFix={onFix} />
    </QueryClientProvider>,
  );
  return { calls, onFix };
}

describe('a skin session’s work area', () => {
  it('stages the skin as a draft, shows the shop wearing it, and draws the panel from the review', async () => {
    const { calls, onFix } = draw(STATE());
    const frame = await screen.findByTitle('The shop wearing the skin');
    expect(frame.getAttribute('src')).toBe(`${window.location.origin}/apps/ecommerce-shop/customer/_preview/t1`);
    const staged = calls.find((call) => call.url.endsWith('/skin-draft'));
    expect(staged?.url).toBe('/api/v1/surfaces/ecommerce-shop/customer-surfaces/main/skin-draft');
    expect(JSON.parse(String(staged?.init?.body))).toEqual({ files: { 'skin.json': 'e30=' } });
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/preview'))?.init?.body))).toEqual({ skin: { draft: 'd1' } });

    expect(screen.getByText('For ecommerce-shop, skin contract 1.5')).toBeTruthy();
    expect(screen.getByText('de lacks 1 word, so it doesn’t count yet.')).toBeTruthy();
    expect(screen.getByText('Drawn by the skin')).toBeTruthy();
    expect(screen.getByText('The shop’s own')).toBeTruthy();
    expect(screen.getByText('1 thing must be fixed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fix it' }));
    expect(onFix).toHaveBeenCalledWith('Fix this in the skin: --accent on --bg is 2.1:1; it needs 4.5:1 (skin.json › tokens › light)');
    // Nothing is packed while something must be fixed.
    expect((screen.getByRole('button', { name: 'Use on this shop' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('frames the preview on the preview’s address, tells it the view, and hands on what its look check found', async () => {
    const PREVIEW = 'https://preview.example.test';
    const { calls } = draw(STATE(), (url) =>
      url.endsWith('/skin/frame') ? jsonResponse(200, { url: `${PREVIEW}/designer-preview/enter?ticket=t&to=%2Fapps%2Fecommerce-shop%2Fcustomer%2F`, origin: PREVIEW, root: '/apps/ecommerce-shop/customer/' }) : url.endsWith('/skin/rendered') ? new Response(null, { status: 204 }) : undefined,
    );
    const frame = (await screen.findByTitle('The shop wearing the skin')) as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe(`${PREVIEW}/designer-preview/enter?ticket=t&to=%2Fapps%2Fecommerce-shop%2Fcustomer%2F`);
    expect(calls.some((call) => call.url.endsWith('/preview'))).toBe(false);
    expect(screen.getByText('The look check needs the preview open: it runs in your browser.')).toBeTruthy();
    // Light or dark goes to the frame, to its origin only.
    // The frame's window, as the page sees it (a test browser loads no other site).
    const told = vi.fn();
    const inside = { postMessage: told } as unknown as Window;
    Object.defineProperty(frame, 'contentWindow', { configurable: true, get: () => inside });
    fireEvent.click(within(screen.getByRole('group', { name: 'Light or dark' })).getByRole('button', { name: 'Dark' }));
    expect(told).toHaveBeenLastCalledWith({ type: 'adminium:skin-view', theme: 'dark', lang: '', profile: 'private' }, PREVIEW);
    // A report from anywhere but the frame is not heard.
    const report = { type: 'adminium:skin-frame', path: '/apps/ecommerce-shop/customer/basket', rules: true, skinned: true, ran: true, theme: 'dark', lang: 'en', findings: [{ level: 'should-fix', code: 'words-faint', where: 'footer', words: 'The footer’s words read at 3.1:1.' }] };
    window.dispatchEvent(new MessageEvent('message', { data: report, origin: 'https://elsewhere.test', source: inside }));
    window.dispatchEvent(new MessageEvent('message', { data: report, origin: PREVIEW, source: window }));
    expect(calls.some((call) => call.url.endsWith('/skin/rendered'))).toBe(false);
    window.dispatchEvent(new MessageEvent('message', { data: report, origin: PREVIEW, source: inside }));
    expect(await screen.findByText('The footer’s words read at 3.1:1.')).toBeTruthy();
    expect(screen.getByText('rules screen')).toBeTruthy();
    expect((screen.getByLabelText('Page') as HTMLInputElement).value).toBe('/basket');
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/skin/rendered'))).toBe(true));
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/skin/rendered'))?.init?.body))).toEqual({
      mark: 'm1', path: '/basket', rules: true, theme: 'dark', lang: 'en', findings: [{ level: 'should-fix', code: 'words-faint', where: 'footer', words: 'The footer’s words read at 3.1:1.' }],
    });
  });

  it('reads the skin again after each step that wrote it, so the preview wears the files while the turn runs', async () => {
    let current = STATE();
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, ...(init === undefined ? {} : { init }) });
        if (url.endsWith('/skin-draft')) return jsonResponse(200, { draftId: 'd1', bytes: 2 });
        if (url.endsWith('/skin/frame')) return jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'This server has no preview address.' } });
        if (url.endsWith('/preview')) return jsonResponse(200, { url: `${window.location.origin}/apps/ecommerce-shop/customer/_preview/t1`, expiresAt: 1 });
        return jsonResponse(200, current);
      }),
    );
    const client = createQueryClient();
    const area = (wrote: number) => (
      <QueryClientProvider client={client}>
        <SkinWorkArea session={SESSION} turnsDone={1} wrote={wrote} working onFix={vi.fn()} />
      </QueryClientProvider>
    );
    const view = render(area(0));
    await waitFor(() => expect(calls.filter((call) => call.url.endsWith('/skin-draft'))).toHaveLength(1), { timeout: 3000 });
    const reads = calls.filter((call) => call.url.endsWith(`/sessions/${SESSION.id}/skin`)).length;
    // A step of the turn wrote the skin: the session itself has not changed, and no turn has ended.
    current = STATE({ files: { 'skin.json': 'eyJhIjoxfQ==' }, mark: 'm2' });
    view.rerender(area(1));
    await waitFor(() => expect(calls.filter((call) => call.url.endsWith('/skin-draft'))).toHaveLength(2), { timeout: 3000 });
    expect(calls.filter((call) => call.url.endsWith(`/sessions/${SESSION.id}/skin`)).length).toBeGreaterThan(reads);
    expect(JSON.parse(String(calls.filter((call) => call.url.endsWith('/skin-draft'))[1]?.init?.body))).toEqual({ files: { 'skin.json': 'eyJhIjoxfQ==' } });
  });

  it('counts the steps that change the skin’s files, done ones only', () => {
    const step = (seq: number, tool: string, state: 'running' | 'done' | 'failed') => ({ seq, turn: 1, at: 0, kind: 'step', id: `s${String(seq)}`, tool, label: tool, state }) as unknown as DesignerEvent;
    expect(skinWrites([step(1, 'write_slot', 'running'), step(2, 'write_slot', 'done'), step(3, 'check_skin', 'done'), step(4, 'use_font', 'failed'), step(5, 'set_skin_tokens', 'done'), step(6, 'delete_file', 'done')])).toBe(3);
  });

  it('says why the shop shows nothing with its public API off, and where to turn it on', async () => {
    draw(STATE({ publicApi: 'off' }));
    expect(await screen.findByText('The shop can’t read its products here: its public API is off.')).toBeTruthy();
    expect(screen.getByText(/Turn on “Serve the public API” on Studio’s Public API page, then reload the preview\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the Public API page' }).getAttribute('href')).toBe('/studio/public-api');
  });

  it('says how to serve the public API on a server that doesn’t', async () => {
    draw(STATE({ publicApi: 'unserved' }));
    expect(await screen.findByText(/Set ADMINIUM_PUBLIC_API_ORIGINS/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open the Public API page' })).toBeNull();
  });

  it('says nothing of the public API while it is on', async () => {
    draw(STATE({ publicApi: 'on' }));
    expect(await screen.findByTitle('The shop wearing the skin')).toBeTruthy();
    expect(screen.queryByText(/public API/)).toBeNull();
  });

  it('opens a shop on its own domain in a tab, since it can’t be framed here', async () => {
    draw(STATE(), (url) => (url.endsWith('/preview') ? jsonResponse(200, { url: 'https://shop.example/_preview/t1', expiresAt: 1 }) : undefined));
    expect(await screen.findByText(/This shop has its own address/)).toBeTruthy();
    expect(screen.queryByTitle('The shop wearing the skin')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Open in a new tab' })[0]?.getAttribute('href')).toBe('https://shop.example/_preview/t1');
  });

  it('packs, uploads and uses the skin on the shop', async () => {
    const { calls } = draw(STATE({ review: { verdict: 'pass', findings: [], languages: ['en'], incomplete: [] } }), (url) => {
      if (url.endsWith('/skin/pack')) return jsonResponse(200, { fileName: 'local-harbour-skin-1.0.0.tgz', key: 'local-harbour-skin', version: '1.0.0', integrity: 'sha512-abc', tarball: 'AAEC' });
      if (url.startsWith('/api/v1/add-ons/upload')) return jsonResponse(200, { key: 'local-harbour-skin', version: '1.0.0', name: 'Harbour', files: 3 });
      if (url.endsWith('/use')) return jsonResponse(200, { key: 'local-harbour-skin', version: '1.0.0', app: 'ecommerce-shop', installs: [{ address: 'ecommerce-shop', change: 'installed' }] });
      return undefined;
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Use on this shop' }));
    // The dialog first: preview, then where. Nothing is packed before Make it live.
    expect(await screen.findByText('Preview on your shop first')).toBeTruthy();
    expect(screen.getByText('Every customer page of ecommerce-shop')).toBeTruthy();
    expect(calls.some((call) => call.url.endsWith('/skin/pack'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Make it live' }));
    expect(await screen.findByText('Harbour 1.0.0 is on ecommerce-shop now.')).toBeTruthy();
    expect(calls.find((call) => call.url.startsWith('/api/v1/add-ons/upload'))?.url).toBe('/api/v1/add-ons/upload?expectedSha512=sha512-abc');
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/use'))?.init?.body))).toEqual({ version: '1.0.0', installs: ['ecommerce-shop'] });
    // Submitting waits for "For the catalog".
    expect((screen.getByRole('button', { name: 'Submit to the catalog' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Use on this shop', () => {
  const passing = (over: Partial<SkinState> = {}) => STATE({ review: { verdict: 'pass', findings: [], languages: ['en'], incomplete: [] }, ...over });
  const answers = (opts: { review?: boolean; installs?: string[]; everyInstall?: Record<string, { key: string; version: string }> }) => (url: string) => {
    if (url.endsWith('/system/info')) return jsonResponse(200, { packageReview: opts.review === true });
    if (url.startsWith('/api/v1/add-ons/skins') && !url.includes('/use')) return jsonResponse(200, { online: false, fetchedAt: null, refusal: null, skins: [], withdrawn: [], everyInstall: opts.everyInstall ?? {}, installs: { 'ecommerce-shop': opts.installs ?? ['ecommerce-shop'] } });
    if (url.endsWith('/skin/pack')) return jsonResponse(200, { fileName: 'local-harbour-skin-1.0.1.tgz', key: 'local-harbour-skin', version: '1.0.1', integrity: 'sha512-abc', tarball: 'AAEC' });
    if (url.startsWith('/api/v1/add-ons/upload')) return jsonResponse(200, opts.review === true ? { key: 'local-harbour-skin', version: '1.0.1', review: { status: 'pending' } } : { key: 'local-harbour-skin', version: '1.0.1' });
    if (url.endsWith('/use')) return jsonResponse(200, { key: 'local-harbour-skin', version: '1.0.1', app: 'ecommerce-shop', installs: [] });
    return undefined;
  };

  it('uses it on the shop and each other shop ticked, asking first to save a version already live as the next', async () => {
    const { calls } = draw(passing({ local: { key: 'local-harbour-skin', version: '1.0.0', next: '1.0.1' } }), answers({ installs: ['ecommerce-shop', 'ecommerce-shop~partner-a', 'ecommerce-shop~partner-b'] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use on this shop' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Also ecommerce-shop~partner-b' }));
    expect((screen.getByRole('checkbox', { name: 'Also ecommerce-shop~partner-a' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Make it live' }));
    expect(await screen.findByRole('alertdialog', { name: 'Version 1.0.0 is live on ecommerce-shop. Save this as 1.0.1 and use it?' })).toBeTruthy();
    expect(calls.some((call) => call.url.endsWith('/skin/pack'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Save as 1.0.1' }));
    expect(await screen.findByText('Harbour 1.0.1 is on ecommerce-shop, ecommerce-shop~partner-b now.')).toBeTruthy();
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/use'))?.init?.body))).toEqual({ version: '1.0.1', installs: ['ecommerce-shop', 'ecommerce-shop~partner-b'] });
  });

  it('opens the preview in a tab, on the preview’s address when the server has one', async () => {
    const open = vi.fn();
    vi.stubGlobal('open', open);
    draw(passing(), answers({}));
    fireEvent.click(await screen.findByRole('button', { name: 'Use on this shop' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Preview on ecommerce-shop' }));
    // No preview address here: the shop's own preview ticket.
    await waitFor(() => expect(open).toHaveBeenCalledWith(`${window.location.origin}/apps/ecommerce-shop/customer/_preview/t1`, '_blank', 'noopener'));
  });

  it('sends it for the operator’s check on a server that checks packages, and says the switch keeps another skin on every install', async () => {
    const { calls } = draw(passing(), answers({ review: true, everyInstall: { 'ecommerce-shop': { key: 'skin-ecommerce-shop-tide', version: '1.2.0' } } }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use on this shop' }));
    expect(await screen.findByText('This server’s operator checks every skin before it is worn. ecommerce-shop keeps its look until then.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Preview (only you, on this server’s preview address)' })).toBeTruthy();
    expect(await screen.findByText(/Every install of ecommerce-shop wears skin-ecommerce-shop-tide/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Studio › Skins' }).getAttribute('href')).toBe('/studio/add-ons#skins');
    fireEvent.click(screen.getByRole('button', { name: 'Send for the operator’s check' }));
    expect(await screen.findByText(/Harbour 1.0.1 is held until the server’s operator checks it/)).toBeTruthy();
    expect(calls.some((call) => call.url.endsWith('/use'))).toBe(false);
  });
});

describe('Your skins on Designer Home', () => {
  const APP: SkinApp = {
    key: 'ecommerce-shop',
    name: 'Online Shop',
    contract: '1.5',
    installed: [{ key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', own: true, contract: '1.5' }],
    looks: [{ id: 'poster', name: 'Poster', author: 'the Shop authors' }],
    sessions: [{ id: 'ds_000000000000000000000009', title: 'Harbour', folder: 'harbour', updatedAt: Date.now() }],
  };
  const home = (apps: SkinApp[], more: (url: string, init?: RequestInit) => Response | undefined = () => undefined) => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, ...(init === undefined ? {} : { init }) });
        return more(url, init) ?? jsonResponse(200, { apps });
      }),
    );
    const view = render(
      <QueryClientProvider client={createQueryClient()}>
        <AppToastProvider>
          <YourSkins model={{ connectionId: 'env:x', model: 'm' } as never} />
        </AppToastProvider>
      </QueryClientProvider>,
    );
    return { calls, view };
  };

  it('shows nothing where no app takes a skin', async () => {
    const { calls, view } = home([]);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(view.container.textContent).toBe('');
  });

  it('starts the next version of the shop’s own skin', async () => {
    const { calls } = home([APP], (url, init) => (url === '/api/v1/designer/sessions' && init?.method === 'POST' ? jsonResponse(201, { session: { ...SESSION, id: 'ds_000000000000000000000002' }, turn: null }) : undefined));
    expect(await screen.findByText('Online Shop')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue Harbour' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make a skin' }));
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'Dune' } });
    fireEvent.change(screen.getByLabelText('Start from'), { target: { value: 'own|local-dune-skin|1.2.0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/design/$sessionId', params: { sessionId: 'ds_000000000000000000000002' } }));
    expect(JSON.parse(String(calls.find((call) => call.init?.method === 'POST')?.init?.body))).toEqual({
      connectionId: 'env:x',
      model: 'm',
      skin: { app: 'ecommerce-shop', name: 'Dune', from: { kind: 'own', key: 'local-dune-skin', version: '1.2.0' } },
      kind: 'skin',
      target: 'web',
    });
  });

  it('starts a copy of a built-in look, saying first what a copy can’t take', async () => {
    const { calls } = home([APP], (url, init) => (url === '/api/v1/designer/sessions' && init?.method === 'POST' ? jsonResponse(201, { session: { ...SESSION, id: 'ds_000000000000000000000003' }, turn: null }) : undefined));
    fireEvent.click(await screen.findByRole('button', { name: 'Make a skin' }));
    fireEvent.change(screen.getByLabelText('Its name'), { target: { value: 'Harbour' } });
    expect(screen.getByRole('option', { name: 'A copy of Poster (built in)' })).toBeTruthy();
    expect(screen.queryByText(/A copy takes the look’s colours and faces/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Start from'), { target: { value: 'look|poster' } });
    const note = screen.getByText(/A copy takes the look’s colours and faces\. Its drawings/);
    expect(screen.getByLabelText('Start from').getAttribute('aria-describedby')).toBe(note.id);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/design/$sessionId', params: { sessionId: 'ds_000000000000000000000003' } }));
    expect(JSON.parse(String(calls.find((call) => call.init?.method === 'POST')?.init?.body)).skin).toEqual({ app: 'ecommerce-shop', name: 'Harbour', from: { kind: 'look', id: 'poster' } });
  });
});

describe('a skin started as a copy of a built-in look', () => {
  const PREVIEW = 'https://preview.example.test';
  const LOOK = { id: 'poster', name: 'Poster', author: 'the Shop authors' };
  const COPYING: DesignerSession = { ...SESSION, skin: { ...SESSION.skin!, from: { kind: 'built-in', look: 'poster', name: 'Poster', author: 'the Shop authors', copied: false } } };
  const CONTRACT = { app: 'ecommerce-shop', contract: '1.5' };
  const FRAME = { url: `${PREVIEW}/designer-preview/enter?ticket=t&to=%2F`, origin: PREVIEW, root: '/apps/ecommerce-shop/customer/', copy: { look: LOOK, contract: CONTRACT } };
  const REPORT = { type: 'adminium:skin-frame', path: '/apps/ecommerce-shop/customer/', rules: false, skinned: false, ran: true, theme: 'light', lang: 'en', look: 'poster', findings: [] };
  const COPIED = { type: 'adminium:skin-copied', look: 'poster', skin: { name: 'Poster copy' }, files: { 'fonts/OFL-Lora.txt': 'T0ZM' }, losses: ['The drawings stay behind.'] };

  async function framed(more: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
    const drawn = draw(STATE(), (url, init) => (url.endsWith('/skin/frame') ? jsonResponse(200, FRAME) : (more(url, init) ?? (url.endsWith('/skin/rendered') ? new Response(null, { status: 204 }) : undefined))), COPYING);
    const frame = (await screen.findByTitle('The shop wearing the skin')) as HTMLIFrameElement;
    const told = vi.fn();
    const inside = { postMessage: told } as unknown as Window;
    Object.defineProperty(frame, 'contentWindow', { configurable: true, get: () => inside });
    const asks = () => told.mock.calls.filter((call) => (call[0] as { type: string }).type === 'adminium:skin-copy');
    const send = (data: unknown, origin = PREVIEW, source: unknown = inside) => window.dispatchEvent(new MessageEvent('message', { data, origin, source: source as Window }));
    return { ...drawn, asks, send };
  }

  it('asks the frame wearing the look to read itself once, and hands its copy to the server', async () => {
    const { calls, asks, send } = await framed((url) => (url.endsWith('/skin/copy') ? jsonResponse(200, { losses: ['The drawings stay behind.'] }) : undefined));
    expect(screen.getByText('Reading Poster off the shop: its colours and faces…')).toBeTruthy();
    send(REPORT);
    send(REPORT);
    expect(asks()).toEqual([[{ type: 'adminium:skin-copy', look: LOOK, contract: CONTRACT }, PREVIEW]]);
    // What a frame wearing the look shows is not the skin's look check.
    expect(calls.some((call) => call.url.endsWith('/skin/rendered'))).toBe(false);
    // Its answer is heard from the frame alone.
    send(COPIED, 'https://elsewhere.test');
    send(COPIED, PREVIEW, window);
    expect(calls.some((call) => call.url.endsWith('/skin/copy'))).toBe(false);
    send(COPIED);
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/skin/copy'))).toBe(true));
    const put = calls.find((call) => call.url.endsWith('/skin/copy'));
    expect(put?.url).toBe(`/api/v1/designer/sessions/${SESSION.id}/skin/copy`);
    expect(put?.init?.method).toBe('PUT');
    expect(JSON.parse(String(put?.init?.body))).toEqual({ look: 'poster', skin: { name: 'Poster copy' }, files: { 'fonts/OFL-Lora.txt': 'T0ZM' }, losses: ['The drawings stay behind.'] });
  });

  it('says when the shop never wore the look, and asks again after Try again', async () => {
    const { asks, send } = await framed();
    send(REPORT);
    send({ type: 'adminium:skin-copied', look: 'poster', error: 'not-worn' });
    expect(await screen.findByText('The shop never said it wears Poster: this release may not take a look from its settings yet. Nothing was written.')).toBeTruthy();
    expect(asks()).toHaveLength(1);
    // Try again loads the frame again; its next report is asked once more.
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByText(/never said it wears Poster/)).toBeNull();
    expect(screen.getByText('Reading Poster off the shop: its colours and faces…')).toBeTruthy();
    const frame = (await screen.findByTitle('The shop wearing the skin')) as HTMLIFrameElement;
    const again = vi.fn();
    const inside = { postMessage: again } as unknown as Window;
    Object.defineProperty(frame, 'contentWindow', { configurable: true, get: () => inside });
    send(REPORT, PREVIEW, inside);
    expect(again).toHaveBeenCalledWith({ type: 'adminium:skin-copy', look: LOOK, contract: CONTRACT }, PREVIEW);
  });

  it('says why a copy the server refused was not written', async () => {
    const { send } = await framed((url) => (url.endsWith('/skin/copy') ? jsonResponse(409, { error: { code: 'CONFLICT', message: 'The skin is being changed. Try again in a moment.' } }) : undefined));
    send(REPORT);
    send(COPIED);
    expect(await screen.findByText('The copy could not be written: The skin is being changed. Try again in a moment.')).toBeTruthy();
  });

  it('names what the copy could not take once it is written', async () => {
    const copied: DesignerSession = { ...SESSION, skin: { ...SESSION.skin!, from: { kind: 'built-in', look: 'poster', name: 'Poster', author: 'the Shop authors', copied: true, losses: ['The drawings stay behind.', 'Light --font-display was left out.'] } } };
    draw(STATE(), () => undefined, copied);
    expect(await screen.findByText('What the copy could not take')).toBeTruthy();
    expect(screen.getByText('A copy of Poster by the Shop authors: its colours and faces.')).toBeTruthy();
    expect(screen.getByText('Light --font-display was left out.')).toBeTruthy();
    expect(screen.queryByText(/Reading Poster off the shop/)).toBeNull();
  });
});

describe('the skins offered before a new look is made', () => {
  const CARD = {
    id: 'c1',
    type: 'skins' as const,
    app: 'ecommerce-shop',
    skins: [
      { key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', source: 'installed' as const, own: true as const },
      { key: 'skin-ecommerce-shop-tide', version: '1.0.0', name: 'Tide', author: 'Mira', source: 'catalog' as const, line: 'Calm and clear' },
    ],
  };

  it('offers Use it on each, Start from this one only on one installed here, and a new one', () => {
    const onUse = vi.fn();
    const onStart = vi.fn();
    const onNew = vi.fn();
    render(<SkinsOfferCard card={CARD} answered={false} busy={false} onUse={onUse} onStart={onStart} onNew={onNew} />);
    expect(screen.getByText('2 skins already fit this shop')).toBeTruthy();
    expect(screen.getByText('By Mira, in the catalog · Calm and clear')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Use it' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Start from this one' })).toHaveLength(1);
    fireEvent.click(screen.getAllByRole('button', { name: 'Use it' })[1] as HTMLElement);
    expect(onUse).toHaveBeenCalledWith('skin-ecommerce-shop-tide');
    fireEvent.click(screen.getByRole('button', { name: 'Start from this one' }));
    expect(onStart).toHaveBeenCalledWith('local-dune-skin');
    fireEvent.click(screen.getByRole('button', { name: 'Make a new one' }));
    expect(onNew).toHaveBeenCalled();
  });

  it('says what was chosen once answered', () => {
    render(<SkinsOfferCard card={CARD} answered picked={{ key: 'skin-ecommerce-shop-tide', action: 'use' }} busy={false} onUse={vi.fn()} onStart={vi.fn()} onNew={vi.fn()} />);
    expect(screen.getByText('You chose Tide.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open Studio › Add-ons › Skins/ }).getAttribute('href')).toBe('/studio/add-ons#skins');
    expect(screen.queryByRole('button', { name: 'Use it' })).toBeNull();
  });
});
