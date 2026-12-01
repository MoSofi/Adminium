// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The doors a closed customer surface keeps, below the route: its config
 * while the key keeps an entry open everywhere, its human check while such
 * an entry asks for one, and nothing else; and the config it answers names
 * only those entries, with no way in.
 */
import { describe, expect, it } from 'vitest';

import { everySurfaceConfig, everySurfaceDoor } from '../src/public-api/surface-audience.js';

const scope = (...entries: { everySurface?: boolean; humanCheck?: boolean }[]) => ({ byRef: new Map(entries.map((entry, i) => [`e${String(i)}`, entry])) });

describe('a closed surface’s doors', () => {
  it('keeps the config for a key with an entry open everywhere, and the challenge only when one asks for the check', () => {
    const legal = { everySurface: true };
    const cancel = { everySurface: true, humanCheck: true };
    const order = { humanCheck: true };
    expect(everySurfaceDoor('/public/config', scope(legal, order))).toBe('config');
    expect(everySurfaceDoor('/public/challenge', scope(legal, order))).toBeNull();
    expect(everySurfaceDoor('/public/challenge', scope(legal, cancel))).toBe('challenge');
    // A key that keeps nothing open everywhere keeps no door.
    expect(everySurfaceDoor('/public/config', scope(order))).toBeNull();
    expect(everySurfaceDoor('/public/challenge', scope(order))).toBeNull();
    // Nor any other route, a sign-in door among them.
    for (const route of ['/public/claim/link', '/public/claim/link/verify', '/public/session', '/public/texts']) expect(everySurfaceDoor(route, scope(cancel)), route).toBeNull();
  });

  it('answers a config of the entries open everywhere, with no sign-in and no documents', () => {
    const config = {
      version: 1 as const,
      timezone: 'Europe/London',
      claim: { strategy: 'email', ref: 'customers', match: ['email'] },
      documents: { create: true },
      refs: { products: { actions: ['list'] }, legal: { actions: ['list'], everySurface: true as const }, withdrawals: { actions: ['create'], everySurface: true as const } },
    };
    expect(everySurfaceConfig(config as unknown as Parameters<typeof everySurfaceConfig>[0])).toEqual({
      version: 1,
      timezone: 'Europe/London',
      claim: null,
      documents: { create: false },
      refs: { legal: { actions: ['list'], everySurface: true }, withdrawals: { actions: ['create'], everySurface: true } },
    });
  });
});
