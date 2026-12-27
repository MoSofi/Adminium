// SPDX-License-Identifier: MIT
/**
 * A skin package's row says, per shop, whether the shop wears it, and when it
 * doesn't, why: switched off, or refused with the place and the reason the
 * server gave (comp map CD26). Never "broken": the shop's own look stands in.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { SkinState } from './addOnsApi.js';
import { SkinPackageState } from './SkinPackageState.js';

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => vi.unstubAllGlobals());

function draw(state: SkinState) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, state)));
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SkinPackageState addOnKey={state.key} version="1.0.0" />
    </QueryClientProvider>,
  );
}

const shop = (over: Partial<SkinState['shops'][number]>): SkinState['shops'][number] => ({ app: 'ecommerce-shop', hostInstall: 'i1', slug: '', connectionId: 'c1', enabled: true, wears: true, speaks: '1.0', problems: [], ...over });

describe('a skin package on its shops', () => {
  it('says which shop wears it, which is switched off, and why one is refused', async () => {
    draw({
      key: 'local-fern-skin',
      wants: '1.0',
      shops: [
        shop({}),
        shop({ hostInstall: 'i2', slug: 'kiln', enabled: false, wears: false }),
        shop({ hostInstall: 'i3', slug: 'moss', wears: false, problems: Array.from({ length: 7 }, (_, i) => ({ path: `skin.json › header › c.${String(i)}`, message: 'unknown prop `badge`' })) }),
      ],
    });
    expect(await screen.findByText('ecommerce-shop wears this skin.')).toBeTruthy();
    expect(screen.getByText('Switched off for ecommerce-shop (kiln): it shows the shop’s own look.')).toBeTruthy();
    expect(screen.getByText(/Not shown on ecommerce-shop \(moss\)/)).toBeTruthy();
    expect(screen.getAllByText('skin.json › header › c.0')).toHaveLength(1);
    expect(screen.getByText('and 2 more')).toBeTruthy();
  });

  it('says when it isn\'t attached to a shop yet', async () => {
    draw({ key: 'local-fern-skin', wants: '1.0', shops: [] });
    expect(await screen.findByText(/Not attached to a shop yet/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('puts it on a shop of its app from here, and says why it could not', async () => {
    const asked: unknown[] = [];
    let state: SkinState = { key: 'local-fern-skin', wants: '1.0', free: ['ecommerce-shop', 'ecommerce-shop~kiln'], shops: [] };
    let refuse = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost').pathname;
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        if (method !== 'POST') return jsonResponse(200, state);
        asked.push([url, JSON.parse(String(init?.body ?? (input instanceof Request ? await input.text() : '')))]);
        if (refuse) return jsonResponse(409, { error: { code: 'CONFLICT', message: 'Another change is running.' } });
        state = { ...state, free: ['ecommerce-shop~kiln'], shops: [shop({})] };
        return jsonResponse(200, { key: state.key, version: '1.0.0', app: 'ecommerce-shop', installs: [{ address: 'ecommerce-shop', change: 'attached' }] });
      }),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <SkinPackageState addOnKey="local-fern-skin" version="1.0.0" />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Use on ecommerce-shop (kiln)' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Use on ecommerce-shop' }));
    expect((await screen.findByRole('alert')).textContent).toBe('It could not be put on that shop: Another change is running.');
    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: 'Use on ecommerce-shop' }));
    expect(await screen.findByText('ecommerce-shop wears this skin.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Use on ecommerce-shop' })).toBeNull());
    expect(asked[1]).toEqual(['/api/v1/add-ons/skins/local-fern-skin/use', { version: '1.0.0', installs: ['ecommerce-shop'] }]);
  });
});
