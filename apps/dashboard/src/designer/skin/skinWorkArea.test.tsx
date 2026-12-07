// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A skin session's work area (plan 86 S4, S5) and "Your skins" on Designer
 * Home (S1, S2): the shop wearing the skin as this person's draft, the
 * panel drawn from the skin and its review, "Fix it" in the person's place,
 * Use on this shop through the upload and E3, and a skin started from a copy.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { AppToastProvider } from '../../pages/toasts.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { DesignerSession, SkinApp, SkinState } from '../api.js';
import { YourSkins } from '../home/YourSkins.js';
import { SkinWorkArea } from './SkinWorkArea.js';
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
  skin: { folder: 'harbour', app: 'ecommerce-shop', contract: '1.3', address: null, from: { kind: 'blank' } },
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
  contract: '1.3',
  skin: { name: 'Harbour', tokens: { light: { '--bg': '#f7f7f5', '--accent': '#1d3557' }, dark: { '--bg': '#121211' } }, faces: [{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }], slots: { header: {} } },
  slots: ['header', 'footer'],
  rulesSlots: ['header', 'announcement', 'footer'],
  files: { 'skin.json': 'e30=' },
  bytes: 2,
  review: { verdict: 'changes', findings: [{ level: 'must-fix', code: 'aa', where: 'skin.json › tokens › light', words: '--accent on --bg is 2.1:1; it needs 4.5:1' }], languages: ['en'], incomplete: [{ language: 'de', missing: ['more'] }] },
  ...over,
});

function draw(state: SkinState, more: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, ...(init === undefined ? {} : { init }) });
      const answered = more(url, init);
      if (answered !== undefined) return answered;
      if (url.endsWith('/skin-draft')) return jsonResponse(200, { draftId: 'd1', bytes: 2 });
      if (url.endsWith('/preview')) return jsonResponse(200, { url: `${window.location.origin}/apps/ecommerce-shop/customer/_preview/t1`, expiresAt: 1 });
      return jsonResponse(200, state);
    }),
  );
  const onFix = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SkinWorkArea session={SESSION} turnsDone={1} working={false} onFix={onFix} />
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

    expect(screen.getByText('For ecommerce-shop, skin contract 1.3')).toBeTruthy();
    expect(screen.getByText('de lacks 1 word, so it doesn’t count yet.')).toBeTruthy();
    expect(screen.getByText('Drawn by the skin')).toBeTruthy();
    expect(screen.getByText('The shop’s own')).toBeTruthy();
    expect(screen.getByText('1 thing must be fixed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fix it' }));
    expect(onFix).toHaveBeenCalledWith('Fix this in the skin: --accent on --bg is 2.1:1; it needs 4.5:1 (skin.json › tokens › light)');
    // Nothing is packed while something must be fixed.
    expect((screen.getByRole('button', { name: 'Use on this shop' }) as HTMLButtonElement).disabled).toBe(true);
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
    expect(await screen.findByText('Harbour 1.0.0 is on ecommerce-shop now.')).toBeTruthy();
    expect(calls.find((call) => call.url.startsWith('/api/v1/add-ons/upload'))?.url).toBe('/api/v1/add-ons/upload?expectedSha512=sha512-abc');
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/use'))?.init?.body))).toEqual({ version: '1.0.0', installs: ['ecommerce-shop'] });
    // Submitting waits for "For the catalog".
    expect((screen.getByRole('button', { name: 'Submit to the catalog' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Your skins on Designer Home', () => {
  const APP: SkinApp = {
    key: 'ecommerce-shop',
    name: 'Online Shop',
    contract: '1.3',
    installed: [{ key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', own: true, contract: '1.3' }],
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
