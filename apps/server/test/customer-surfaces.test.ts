// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Customer surfaces, as pure answers: which surface a host serves, which host
 * a surface's mail links use, what an audience lets through, and what the
 * domain map refuses.
 */
import { describe, expect, it } from 'vitest';

import { requestSurfaceOf } from '../src/public-api/surface-audience.js';
import { customerHostIn } from '../src/public-api/guest-base.js';
import { normalizeHost } from '../src/security/csrf.js';
import { audienceRefusal, customerSurfacesOf, primaryHostIn, surfaceIdForHost, type CustomerSurface } from '../src/surfaces/customer-surfaces.js';
import type { SurfaceSettings } from '../src/surfaces/settings.js';
import { validateDomainEntries } from '../src/surfaces/validate.js';

const settings: SurfaceSettings = {
  apps: { shop: { customerSurfaces: [{ id: 'trade', name: 'Trade', audience: 'group', skin: 'local-workshop' }, { id: 'main', name: 'Birch Row' }] }, 'shop~kiln': { customerSurfaces: [{ id: 'trade', name: 'Kiln trade' }] } },
  domains: {
    'www.shop.example': { appKey: 'shop', side: 'customer' },
    'shop.example': { appKey: 'shop', side: 'customer', primary: true },
    'trade.shop.example': { appKey: 'shop', side: 'customer', surface: 'trade' },
    'kiln.example': { appKey: 'shop', side: 'customer', instance: 'kiln', surface: 'trade' },
    'old.shop.example': { appKey: 'shop', side: 'customer', surface: 'gone' },
    'desk.shop.example': { appKey: 'shop', side: 'staff' },
  },
  statuses: {},
  installs: { shop: { id: 'ins_shop', connectionId: 'con_a' }, 'shop~kiln': { id: 'ins_kiln', connectionId: 'con_b' } },
};

describe('customer surfaces of an install', () => {
  it('always has surface one first, as it always was when nothing is said of it', () => {
    expect(customerSurfacesOf(settings, 'shop').map((s) => [s.id, s.name, s.audience, s.open])).toEqual([
      ['main', 'Birch Row', 'open', true],
      ['trade', 'Trade', 'group', true],
    ]);
    expect(customerSurfacesOf({ ...settings, apps: {} }, 'shop')).toEqual([{ id: 'main', name: null, audience: 'open', open: true, skin: undefined, soon: null }]);
  });

  it('serves a host’s own surface to its own install only, and nothing for a surface that is gone', () => {
    expect(surfaceIdForHost(settings, 'shop', 'TRADE.shop.example:443', normalizeHost)).toBe('trade');
    expect(surfaceIdForHost(settings, 'shop', 'www.shop.example', normalizeHost)).toBe('main');
    expect(surfaceIdForHost(settings, 'shop', 'studio.example', normalizeHost)).toBe('main');
    // Another install's host, and a staff host, are surface one here: a forged Host picks only this install's own.
    expect(surfaceIdForHost(settings, 'shop', 'kiln.example', normalizeHost)).toBe('main');
    expect(surfaceIdForHost(settings, 'shop', 'desk.shop.example', normalizeHost)).toBe('main');
    expect(surfaceIdForHost(settings, 'shop~kiln', 'kiln.example', normalizeHost)).toBe('trade');
    expect(surfaceIdForHost(settings, 'shop', 'old.shop.example', normalizeHost)).toBeNull();
  });

  it('finds the install a key serves by its own install, then by its database', () => {
    const on = (key: { installId?: string | null; connectionId: string }, host: string) => requestSurfaceOf(settings, { managedBy: 'shop', ...key }, host, normalizeHost);
    expect(on({ installId: 'ins_kiln', connectionId: 'con_a' }, 'kiln.example')).toMatchObject({ address: 'shop~kiln', installId: 'ins_kiln', id: 'trade' });
    expect(on({ connectionId: 'con_b' }, 'kiln.example')).toMatchObject({ address: 'shop~kiln', id: 'trade' });
    expect(on({ connectionId: 'con_a' }, 'trade.shop.example')).toMatchObject({ address: 'shop', id: 'trade', surface: { skin: 'local-workshop' } });
    expect(on({ connectionId: 'con_a' }, 'old.shop.example')).toMatchObject({ id: 'main', surface: null });
    expect(requestSurfaceOf(settings, { managedBy: null, connectionId: 'con_a' }, 'trade.shop.example', normalizeHost)).toBeNull();
  });

  it('sends mail links to the primary host, else the first, and never to another surface’s', () => {
    expect(primaryHostIn(settings.domains, 'shop')).toBe('shop.example');
    expect(customerHostIn(settings.domains, 'shop')).toBe('shop.example');
    expect(customerHostIn(settings.domains, 'shop', '', 'trade')).toBe('trade.shop.example');
    expect(customerHostIn(settings.domains, 'shop', 'kiln', 'trade')).toBe('kiln.example');
    expect(customerHostIn(settings.domains, 'shop', 'kiln')).toBeUndefined();
    // With no primary marked, the first host mapped: what surface one always used.
    expect(customerHostIn({ 'b.example': { appKey: 'shop', side: 'customer' }, 'a.example': { appKey: 'shop', side: 'customer' } }, 'shop')).toBe('b.example');
  });
});

describe('a surface’s audience', () => {
  const surface = (over: Partial<CustomerSurface>): CustomerSurface => ({ id: 'trade', name: 'Trade', audience: 'open', open: true, skin: undefined, soon: null, ...over });
  const verified = { level: 'verified' as const, addr: 'h1' };
  const ask = (over: Partial<CustomerSurface>, session: { level: 'lookup' | 'verified'; addr: string | null } | null, opts: { everySurface?: boolean; signInDoor?: boolean } = {}) =>
    audienceRefusal({ surface: surface(over), everySurface: opts.everySurface ?? false, signInDoor: opts.signInDoor ?? false, session, isMember: async (hash) => hash === 'h1' });

  it('lets anyone in on an open surface, and only what stays open everywhere on one switched off', async () => {
    expect(await ask({}, null)).toBeNull();
    expect(await ask({ open: false }, verified)).toBe('closed');
    expect(await ask({ open: false }, null, { signInDoor: true })).toBe('closed');
    expect(await ask({ open: false }, null, { everySurface: true })).toBeNull();
  });

  it('asks a signed-in surface for a verified session, keeping its doors in open', async () => {
    expect(await ask({ audience: 'signed-in' }, null)).toBe('sign-in');
    expect(await ask({ audience: 'signed-in' }, { level: 'lookup', addr: null })).toBe('sign-in');
    expect(await ask({ audience: 'signed-in' }, null, { signInDoor: true })).toBeNull();
    expect(await ask({ audience: 'signed-in' }, null, { everySurface: true })).toBeNull();
    expect(await ask({ audience: 'signed-in' }, verified)).toBeNull();
  });

  it('asks a group’s surface whether the session’s proved address is on its list', async () => {
    expect(await ask({ audience: 'group' }, verified)).toBeNull();
    expect(await ask({ audience: 'group' }, { level: 'verified', addr: 'h2' })).toBe('not-member');
    expect(await ask({ audience: 'group' }, { level: 'verified', addr: null })).toBe('not-member');
    expect(await ask({ audience: 'group' }, null)).toBe('sign-in');
  });
});

describe('the domain map, with surfaces', () => {
  const ctx = { requestHost: 'studio.example', surfaces: [{ appKey: 'shop', side: 'customer' }, { appKey: 'shop', side: 'staff' }] as never, settings };
  const codes = (entries: Parameters<typeof validateDomainEntries>[0]) => validateDomainEntries(entries, ctx).issues.map((issue) => issue.code);

  it('keeps a surface and a primary, and writes surface one as nothing', () => {
    const { normalized, issues } = validateDomainEntries(
      { 'Trade.Shop.Example': { appKey: 'shop', side: 'customer', surface: 'trade', primary: true }, 'shop.example': { appKey: 'shop', side: 'customer', surface: 'main' } },
      ctx,
    );
    expect(issues).toEqual([]);
    expect(normalized).toEqual({ 'trade.shop.example': { appKey: 'shop', side: 'customer', surface: 'trade', primary: true }, 'shop.example': { appKey: 'shop', side: 'customer' } });
  });

  it('refuses a surface the install lacks, a surface on a staff side, and two primaries for one surface', () => {
    expect(codes({ 'a.example': { appKey: 'shop', side: 'customer', surface: 'members' } })).toEqual(['unknown_customer_surface']);
    expect(codes({ 'a.example': { appKey: 'shop', side: 'staff', surface: 'trade' } })).toEqual(['surface_on_staff']);
    expect(codes({ 'a.example': { appKey: 'shop', side: 'staff', primary: true } })).toEqual(['surface_on_staff']);
    expect(
      codes({
        'a.example': { appKey: 'shop', side: 'customer', surface: 'trade', primary: true },
        'b.example': { appKey: 'shop', side: 'customer', surface: 'trade', primary: true },
        'c.example': { appKey: 'shop', side: 'customer', primary: true },
      }),
    ).toEqual(['two_primaries']);
  });
});
