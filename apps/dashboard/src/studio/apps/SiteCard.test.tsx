// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site app's card in Studio: what anyone can see and where its forms go
 * from the server's compiled entries, the visitor switch (held off while the
 * site was never published), its address, and why visitors cannot reach the
 * server, linked to what fixes it.
 */
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { makeBootstrap } from '../../test/fixtures.js';
import { renderListPage } from '../../test/workspaceLists.js';
import type { AppSettingsView, InstalledApp, SiteFacts } from './appsApi.js';
import { columnWords, SiteCard, tableWords } from './SiteCard.js';
import { siteReachLink, siteReachReason } from './siteReach.js';

const APP = { key: 'pepperwell', version: '1.0.0', source: 'folder', sides: [{ side: 'customer', prefix: '/apps/pepperwell/customer', navAvailable: false, openUrl: '/apps/pepperwell/customer/', state: 'on' }], site: true, status: 'enabled' } as unknown as InstalledApp;
const SETTINGS = { off: [] } as unknown as AppSettingsView;
const FACTS: SiteFacts = { published: true, rev: 3, anyone: [{ table: 'menu_items', columns: ['name', 'description', 'unit_price'] }], formsInto: [{ table: 'messages' }, { table: 'booking_requests' }] };

function reach(state: string) {
  return { data: { state, origin: state === 'reachable' ? 'https://pepperwell.example' : null, checkedAt: 0, proxyUnchecked: false } };
}

beforeEach(async () => {
  await installTestI18n();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a site app in Studio', () => {
  it('names a table and its columns as a sentence reads them, and says why visitors cannot reach the server', () => {
    expect(tableWords('menu_items')).toBe('Menu items');
    expect(columnWords('unit_price')).toBe('unit price');
    expect(siteReachReason('reachable')).toBeNull();
    expect(siteReachReason('not-https')).toBe('This server has no public https address.');
    expect(siteReachReason('proxy-hidden')).toBe('This server is behind a proxy that hides visitors’ addresses.');
    expect(siteReachLink('this-computer')).toEqual({ label: 'Open the address settings', href: '/studio/settings#email-link-origin' });
    expect(siteReachLink('proxy-hidden')).toEqual({ label: 'See what to change', href: '/studio/privacy?tab=websites' });
  });

  it('says what anyone can see and where forms go; reachable, it warns of nothing', async () => {
    const onPatch = vi.fn();
    renderListPage(<SiteCard app={APP} settings={SETTINGS} busy={false} address="https://pepperwell.example/" onPatch={onPatch} />, makeBootstrap(), [
      ['/api/v1/sites/pepperwell', FACTS],
      ['/api/v1/privacy/reach', reach('reachable')],
    ]);
    expect((await screen.findByTestId('app-site-anyone')).textContent).toContain('Anyone can see: Menu items: name, description, unit price');
    expect(screen.getByTestId('app-site-forms').textContent).toContain('Forms go into: Messages, Booking requests');
    expect(screen.getByTestId('app-site-address').textContent).toContain('https://pepperwell.example/');
    await waitFor(() => expect((screen.getByRole('switch', { name: 'Visitors can see this site' }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByTestId('app-site-reach')).toBeNull();
    await userEvent.click(screen.getByRole('switch', { name: 'Visitors can see this site' }));
    expect(onPatch).toHaveBeenCalledWith({ off: ['customer'] });
  });

  it('holds the switch off for a site never published, and sends a missing address to its setting', async () => {
    renderListPage(<SiteCard app={APP} settings={SETTINGS} busy={false} address="http://192.0.2.10:4600/apps/pepperwell/customer/" onPatch={vi.fn()} />, makeBootstrap(), [
      ['/api/v1/sites/pepperwell', { ...FACTS, published: false, rev: null, anyone: [], formsInto: [] }],
      ['/api/v1/privacy/reach', reach('private-network')],
    ]);
    expect(await screen.findByText('Not online yet: publish it in the Designer.')).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: 'Visitors can see this site' });
    expect((toggle as HTMLButtonElement).disabled).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByTestId('app-site-anyone').textContent).toContain('Anyone can see: nothing from your tables');
    expect(screen.queryByTestId('app-site-forms')).toBeNull();
    const warning = await screen.findByTestId('app-site-reach');
    expect(warning.textContent).toContain('Visitors can’t reach this server yet');
    expect(warning.textContent).toContain('This server has no public https address.');
    expect(screen.getByTestId('app-site-reach-link').textContent).toContain('Open the address settings');
    expect(screen.getByTestId('app-site-reach-link').getAttribute('href')).toBe('/studio/settings#email-link-origin');
  });

  it('sends any other reason to the privacy page\'s reach card', async () => {
    renderListPage(<SiteCard app={APP} settings={SETTINGS} busy={false} address="https://pepperwell.example/" onPatch={vi.fn()} />, makeBootstrap(), [
      ['/api/v1/sites/pepperwell', FACTS],
      ['/api/v1/privacy/reach', reach('proxy-hidden')],
    ]);
    const link = await screen.findByTestId('app-site-reach-link');
    expect(link.textContent).toContain('See what to change');
    expect(link.getAttribute('href')).toBe('/studio/privacy?tab=websites');
  });
});
