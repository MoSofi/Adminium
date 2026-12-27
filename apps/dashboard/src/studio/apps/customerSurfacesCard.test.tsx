// SPDX-License-Identifier: MIT
/**
 * The app page's Customer surfaces card.
 *
 * Worth proving: each surface shows its domains with the primary marked, its
 * audience and skin, and its state; "Make primary" saves the domain map with
 * one primary for that surface; a domain moves to another surface; a surface
 * is added with an id made from its name and saved whole; a group's surface
 * lists its invited addresses, invites one and takes one off; surface one has
 * no remove.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import type { StaffTarget } from '../../pages/staffLink.js';
import { jsonResponse } from '../../test/fixtures.js';
import { CustomerSurfacesCard, surfaceIdFrom } from './CustomerSurfacesCard.js';
import { domainsFromRows, domainsWith, rowsFromDomains, type CustomerSurfaceDto, type SurfaceDomainTarget } from './hostedAppsApi.js';

let surfaces: CustomerSurfaceDto[];
let domains: Record<string, SurfaceDomainTarget>;
let members: { id: string; email: string; invitedAt: number }[];
let calls: { method: string; url: string; body?: unknown }[];
let everyInstall: { key: string; version: string } | null = null;
let installSkin: string | null = null;

beforeEach(async () => {
  await installTestI18n();
  calls = [];
  everyInstall = null;
  installSkin = null;
  surfaces = [
    { id: 'main', name: null, audience: 'open', open: true, domains: ['shop.example', 'www.shop.example'], primary: 'shop.example', members: 0, soon: null },
    { id: 'trade', name: 'Trade', audience: 'group', open: true, skin: 'local-workshop', domains: ['trade.shop.example'], primary: 'trade.shop.example', members: 1, soon: null },
  ];
  domains = {
    'shop.example': { appKey: 'maker', side: 'customer', primary: true },
    'www.shop.example': { appKey: 'maker', side: 'customer' },
    'trade.shop.example': { appKey: 'maker', side: 'customer', surface: 'trade' },
  };
  members = [{ id: 'smb_1', email: 'buyer@trade.example', invitedAt: 1 }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      calls.push({ method, url, ...(body === undefined ? {} : { body }) });
      if (url.endsWith('/surfaces/maker/customer-surfaces') && method === 'PUT') {
        const sent = (body as { surfaces: { id: string; name?: string }[] }).surfaces;
        const sentFull = sent as { id: string; name?: string; open?: boolean; soon?: CustomerSurfaceDto['soon'] }[];
        surfaces = sentFull.map((one) => {
          const held = surfaces.find((s) => s.id === one.id);
          if (held === undefined) return { id: one.id, name: one.name ?? null, audience: 'open', open: true, domains: [], primary: null, members: 0, soon: null };
          return { ...held, open: one.open ?? held.open, soon: one.soon === undefined ? held.soon : one.soon };
        });
        return jsonResponse(200, { surfaces, skins: [{ key: 'local-workshop', name: 'Workshop' }], most: 8 });
      }
      if (url.endsWith('/surfaces/maker/customer-surfaces')) return jsonResponse(200, { surfaces, skins: [{ key: 'local-workshop', name: 'Workshop' }], most: 8, everyInstall, installSkin });
      if (url.endsWith('/surfaces/domains') && method === 'PUT') return jsonResponse(200, body as Record<string, unknown>);
      if (url.endsWith('/api/v1/surfaces')) return jsonResponse(200, { surfaces: [], domains, instances: {} });
      if (url.endsWith('/customer-surfaces/trade/members') && method === 'POST') {
        members = [...members, { id: 'smb_2', email: (body as { email: string }).email, invitedAt: 2 }];
        return jsonResponse(200, { member: members.at(-1), created: true, mail: 'sent' });
      }
      if (url.includes('/customer-surfaces/trade/members/') && method === 'DELETE') {
        members = members.filter((one) => !url.endsWith(one.id));
        return jsonResponse(200, { members });
      }
      if (url.endsWith('/customer-surfaces/trade/members')) return jsonResponse(200, { members });
      if (url.endsWith('/customer-surfaces/main/preview') && method === 'POST') return jsonResponse(200, { url: 'https://shop.example/apps/maker/customer/_preview/t1', expiresAt: 1 });
      return jsonResponse(200, {});
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function card(looks: StaffTarget | null = null) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <CustomerSurfacesCard address="maker" appName="Birch Row" looks={looks} />
    </QueryClientProvider>,
  );
}

const article = async (name: string) => within(await screen.findByRole('article', { name }));

describe('the Customer surfaces card', () => {
  it('leads to the app’s own looks from a surface that wears them, and from no other', async () => {
    card({ external: true, href: '/apps/maker/staff/look' });
    const link = (await article('Birch Row')).getByRole('link', { name: 'Change the look: Birch Row' });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/apps/maker/staff/look', '_blank']);
    // Trade wears a skin package: the looks are not what is seen there.
    expect((await article('Trade')).queryByRole('link', { name: /Change the look/ })).toBeNull();
  });

  it('offers no such link while a package is worn, or where the app has no screen for it', async () => {
    installSkin = 'local-workshop';
    const first = card({ external: true, href: '/apps/maker/staff/look' });
    expect((await article('Birch Row')).queryByRole('link', { name: /Change the look/ })).toBeNull();
    first.unmount();
    installSkin = null;
    card();
    expect((await article('Birch Row')).queryByRole('link', { name: /Change the look/ })).toBeNull();
  });

  it('shows each surface with its domains, primary, audience and skin', async () => {
    card();
    const main = await article('Birch Row');
    expect(main.getByText('Primary · used in e-mail links')).toBeTruthy();
    expect(main.getByRole('button', { name: 'Make primary' })).toBeTruthy();
    expect(main.getByText('Open')).toBeTruthy();
    // Surface one never goes.
    expect(main.queryByRole('button', { name: 'Remove surface' })).toBeNull();
    const trade = await article('Trade');
    expect(trade.getByText('Group only')).toBeTruthy();
    expect((trade.getByLabelText('Who can open it') as HTMLSelectElement).value).toBe('group');
    expect((trade.getByLabelText('Skin') as HTMLSelectElement).value).toBe('local-workshop');
    expect(await trade.findByText('buyer@trade.example')).toBeTruthy();
  });

  it('names the skin a surface that follows its shop wears', async () => {
    installSkin = 'local-workshop';
    card();
    const main = await article('Birch Row');
    const select = main.getByLabelText('Skin') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(select.options[0]?.textContent).toBe('Same as the install (Workshop)');
  });

  it('locks the skin of a surface that follows its install while a skin is chosen for every install', async () => {
    everyInstall = { key: 'skin-maker-glaze', version: '1.0.0' };
    card();
    const main = await article('Birch Row');
    const select = main.getByLabelText('Skin') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(main.getByText('Chosen for every install of this app in Add-ons › Skins: skin-maker-glaze')).toBeTruthy();
    // A surface with its own pick keeps it, and may change it.
    const trade = await article('Trade');
    expect((trade.getByLabelText('Skin') as HTMLSelectElement).disabled).toBe(false);
  });

  it('makes a domain its surface’s primary, and moves one to another surface', async () => {
    card();
    const main = await article('Birch Row');
    await userEvent.click(main.getByRole('button', { name: 'Make primary' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT' && call.url.endsWith('/surfaces/domains'))).toBe(true));
    const saved = (calls.find((call) => call.method === 'PUT' && call.url.endsWith('/surfaces/domains'))!.body as { domains: Record<string, SurfaceDomainTarget> }).domains;
    expect(saved['www.shop.example']).toEqual({ appKey: 'maker', side: 'customer', primary: true });
    expect(saved['shop.example']).toEqual({ appKey: 'maker', side: 'customer' });
    expect(saved['trade.shop.example']).toEqual({ appKey: 'maker', side: 'customer', surface: 'trade' });

    calls.length = 0;
    await userEvent.selectOptions(main.getByLabelText('Surface for www.shop.example'), 'trade');
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    const moved = (calls.find((call) => call.method === 'PUT')!.body as { domains: Record<string, SurfaceDomainTarget> }).domains;
    expect(moved['www.shop.example']).toEqual({ appKey: 'maker', side: 'customer', surface: 'trade' });
  });

  it('adds a surface with an id made from its name, and saves the list whole', async () => {
    card();
    await article('Trade');
    await userEvent.type(screen.getByLabelText('Add a surface'), 'Course members');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    const sent = (calls.find((call) => call.method === 'PUT')!.body as { surfaces: unknown[] }).surfaces;
    expect(sent).toEqual([
      { id: 'main', audience: 'open', open: true, soon: null },
      { id: 'trade', name: 'Trade', audience: 'group', open: true, skin: 'local-workshop', soon: null },
      { id: 'course-members', name: 'Course members', audience: 'open', open: true },
    ]);
  });

  it('sets a surface back to the install’s skin by leaving the skin out', async () => {
    card();
    const trade = await article('Trade');
    await userEvent.selectOptions(trade.getByLabelText('Skin'), '');
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    const sent = (calls.find((call) => call.method === 'PUT')!.body as { surfaces: Record<string, unknown>[] }).surfaces;
    expect(sent[1]).toEqual({ id: 'trade', name: 'Trade', audience: 'group', open: true, soon: null });
  });

  it('puts a surface in one of three states, coming soon with its page, and previews it', async () => {
    card();
    const main = await article('Birch Row');
    await userEvent.selectOptions(main.getByLabelText('State of Birch Row'), 'soon');
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    const sent = (calls.find((call) => call.method === 'PUT')!.body as { surfaces: Record<string, unknown>[] }).surfaces;
    expect(sent[0]).toEqual({ id: 'main', audience: 'open', open: true, soon: { message: null, opensOn: null } });
    expect(await main.findByText('Coming soon', { selector: 'span' })).toBeTruthy();

    calls.length = 0;
    await userEvent.type(await main.findByLabelText('Message on the page'), 'Doors open in spring.');
    await userEvent.type(main.getByLabelText('Opening day'), '2027-03-01');
    await userEvent.click(main.getByRole('button', { name: 'Save the page' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    const page = (calls.find((call) => call.method === 'PUT')!.body as { surfaces: Record<string, unknown>[] }).surfaces;
    expect(page[0]).toMatchObject({ open: true, soon: { message: 'Doors open in spring.', opensOn: '2027-03-01' } });

    const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    await userEvent.click(main.getByRole('button', { name: 'Preview the site' }));
    await waitFor(() => expect(tab.location.href).toBe('https://shop.example/apps/maker/customer/_preview/t1'));
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();

    calls.length = 0;
    await userEvent.selectOptions(main.getByLabelText('State of Birch Row'), 'closed');
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    expect((calls.find((call) => call.method === 'PUT')!.body as { surfaces: Record<string, unknown>[] }).surfaces[0]).toMatchObject({ open: false, soon: null });
  });

  it('says a surface with no domain cannot be previewed', async () => {
    surfaces = [surfaces[0]!, { ...surfaces[1]!, domains: [], primary: null, soon: { message: null, opensOn: null } }];
    card();
    const trade = await article('Trade');
    expect(trade.getByText('Map a domain to this surface to preview it.')).toBeTruthy();
    expect((trade.getByRole('button', { name: 'Preview the site' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('invites an address to a group and takes one off', async () => {
    card();
    const trade = await article('Trade');
    await trade.findByText('buyer@trade.example');
    await userEvent.type(trade.getByLabelText('Invite by e-mail'), 'second@trade.example');
    await userEvent.click(trade.getByRole('button', { name: 'Invite' }));
    expect(await trade.findByText('second@trade.example')).toBeTruthy();
    expect(trade.getByText('Invitation sent to second@trade.example.')).toBeTruthy();
    await userEvent.click(trade.getByRole('button', { name: 'Take buyer@trade.example off' }));
    await waitFor(() => expect(trade.queryByText('buyer@trade.example')).toBeNull());
  });
});

describe('the pieces', () => {
  it('makes a surface id from a name, never one taken', () => {
    expect(surfaceIdFrom('Trade buyers', [])).toBe('trade-buyers');
    expect(surfaceIdFrom('Trade', ['trade'])).toBe('trade-2');
    expect(surfaceIdFrom('2024 Club!', [])).toBe('club');
    expect(surfaceIdFrom('Ü', [])).toBe('u');
    expect(surfaceIdFrom('—', [])).toBe('surface');
  });

  it('keeps a domain’s surface and primary through a save on Hosted apps', () => {
    expect(domainsFromRows(rowsFromDomains(domains))).toEqual(domains);
    // A staff side has no surface.
    expect(domainsFromRows(rowsFromDomains({ 'desk.example': { appKey: 'maker', side: 'staff' } }))).toEqual({ 'desk.example': { appKey: 'maker', side: 'staff' } });
  });

  it('keeps one primary per surface in the domain map', () => {
    const next = domainsWith(domains, 'trade.shop.example', { surface: 'main' });
    expect(next['trade.shop.example']).toEqual({ appKey: 'maker', side: 'customer' });
    expect(next['shop.example']).toEqual({ appKey: 'maker', side: 'customer', primary: true });
  });
});
