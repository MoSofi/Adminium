// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Add-ons › Skins: each catalog skin with who published it and who
 * approved it, its fit on this server (a skin that doesn't fit shows its line
 * and nothing to press), Install for one that fits, Preview and the
 * every-install switch for one installed, and a withdrawn skin with why.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { CatalogSkin, SkinsList } from './skinsApi.js';
import { languageGap, SkinsView } from './SkinsView.js';

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => vi.unstubAllGlobals());

const skin = (over: Partial<CatalogSkin>): CatalogSkin => ({
  key: 'skin-maker-glaze', name: { en: 'Glaze' }, tagline: { en: 'Soft and bright' }, app: { key: 'maker', contract: '1.1' }, author: { name: 'Mira Okafor' },
  license: 'MIT', fonts: [], languages: ['en', 'de'], shots: [], page: '', version: '1.0.0', integrity: 'sha512-x', minAdminiumVersion: '0.3.93', size: 1000,
  fit: { fits: true, speaks: '1.1', why: null }, installed: [], shops: [], ...over,
});

function draw(list: SkinsList, more: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, ...(init === undefined ? {} : { init }) });
    return more(url, init) ?? jsonResponse(200, list);
  }));
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SkinsView jobPollMs={1} />
    </QueryClientProvider>,
  );
  return calls;
}

const LIST = (skins: CatalogSkin[], over: Partial<SkinsList> = {}): SkinsList => ({ online: true, fetchedAt: 1, refusal: null, skins, withdrawn: [], everyInstall: {}, installs: { maker: ['maker', 'maker~kiln'] }, ...over });

describe('the Skins view', () => {
  it('credits the author and Adminium, says the fit, and offers Install only to a skin that fits', async () => {
    draw(LIST([skin({}), skin({ key: 'skin-maker-old', name: { en: 'Old' }, fit: { fits: false, speaks: '1.0', why: 'CONTRACT' } })], { withdrawn: [{ key: 'skin-maker-gone', app: 'maker', at: '2026-12-01', reason: 'It copied a real shop' }] }));
    expect(await screen.findByText('Glaze')).toBeTruthy();
    expect(screen.getAllByText('Published by Mira Okafor, reviewed and approved by Adminium')).toHaveLength(2);
    expect(screen.getAllByText('In full: en, de')).toHaveLength(2);
    expect(screen.getByText('Fits maker on this server')).toBeTruthy();
    expect(screen.getByText('Needs a newer maker: update the app first')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Install' })).toHaveLength(1);
    expect(screen.getByText('Withdrawn from the catalog: It copied a real shop')).toBeTruthy();
  });

  it('installs a skin on the shops chosen', async () => {
    const calls = draw(LIST([skin({})]), (url) => {
      if (url.endsWith('/add-ons/download')) return jsonResponse(200, { jobId: 'j1' });
      if (url.includes('/jobs/j1')) return jsonResponse(200, { data: { id: 'j1', status: 'succeeded' } });
      if (url.endsWith('/skins/skin-maker-glaze/use')) return jsonResponse(200, { key: 'skin-maker-glaze', version: '1.0.0', app: 'maker', installs: [] });
      return undefined;
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Install' }));
    // Every shop is ticked; one is taken off.
    fireEvent.click(screen.getByRole('checkbox', { name: 'maker~kiln' }));
    fireEvent.click(screen.getByRole('button', { name: 'Install and use' }));
    expect(await screen.findByText('Glaze is on maker')).toBeTruthy();
    const use = calls.find((c) => c.url.endsWith('/use'));
    expect(JSON.parse(String(use?.init?.body))).toEqual({ version: '1.0.0', installs: ['maker'] });
  });

  it('says what an update changes and which shops it changes, then updates those', async () => {
    const calls = draw(
      LIST([skin({ version: '1.2.0', installed: ['1.0.0'], shops: ['maker~kiln'], changes: [{ version: '1.2.0', line: { en: 'Darker cards' } }, { version: '1.1.0', line: { en: 'German words' } }, { version: '1.0.0', line: { en: 'First' } }] })]),
      (url) => {
        if (url.endsWith('/add-ons/download')) return jsonResponse(200, { jobId: 'j1' });
        if (url.includes('/jobs/j1')) return jsonResponse(200, { data: { id: 'j1', status: 'succeeded' } });
        if (url.endsWith('/use')) return jsonResponse(200, { key: 'skin-maker-glaze', version: '1.2.0', app: 'maker', installs: [] });
        return undefined;
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Update to 1.2.0' }));
    expect(screen.getByText('1.2.0: Darker cards')).toBeTruthy();
    expect(screen.getByText('1.1.0: German words')).toBeTruthy();
    expect(screen.queryByText('1.0.0: First')).toBeNull();
    expect(screen.getByText('It changes how these shops look: maker~kiln')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(await screen.findByText('Glaze 1.2.0 is installed')).toBeTruthy();
    expect(JSON.parse(String(calls.find((c) => c.url.endsWith('/use'))?.init?.body))).toEqual({ version: '1.2.0', installs: ['maker~kiln'] });
  });

  it('switches an installed skin on for every install after a confirm, and lists what it reached', async () => {
    const calls = draw(LIST([skin({ installed: ['1.0.0'] })]), (url, init) => {
      if (url.includes('/every-install/maker') && init?.method === 'PUT') return jsonResponse(200, { appKey: 'maker', skin: { key: 'skin-maker-glaze', version: '1.0.0' }, installs: [{ address: 'maker', follows: ['main'], keeps: [] }, { address: 'maker~kiln', follows: [], keeps: [{ id: 'trade', skin: null }] }] });
      return undefined;
    });
    expect(screen.queryByRole('button', { name: 'Install' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Preview on my shop' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use on every install of maker' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use on every install' }));
    expect(await screen.findByText('Every install of maker now follows this choice')).toBeTruthy();
    expect(screen.getByText('maker~kiln: trade keep their own choice')).toBeTruthy();
    expect(JSON.parse(String(calls.find((c) => c.init?.method === 'PUT')?.init?.body))).toEqual({ skin: { key: 'skin-maker-glaze', version: '1.0.0' } });
  });

  it('names the languages shoppers can pick that a skin has no words in', () => {
    expect(languageGap(skin({ languages: ['en', 'de'] }), ['en-US', 'de-DE'])).toBeNull();
    // Every language shoppers can pick here is compared, not the staff member's own.
    expect(languageGap(skin({ languages: ['en'] }), ['en-US', 'fr-FR', 'sw-KE'])).toEqual(['fr-FR', 'sw-KE']);
    expect(languageGap(skin({ languages: [] }), ['fr-FR'])).toBeNull();
  });

  it('says when the catalog is off, and when there is nothing yet', async () => {
    draw(LIST([], { online: false }));
    expect(await screen.findByText('The online catalog is off')).toBeTruthy();
    expect(screen.getByText('No skins for your apps yet')).toBeTruthy();
  });
});
