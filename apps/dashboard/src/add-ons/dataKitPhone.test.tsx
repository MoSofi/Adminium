// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * THE PHONE PARTS AS AN ADD-ON'S PAGE USES THEM (`MapView`, `SignaturePad`,
 * `PhotoInput`). The parts themselves are pinned in `kit-host/`; here, what
 * the page's own side of them does:
 *
 * - each takes the real table, the language and the map setting from the
 *   dashboard, and a table that is not the add-on's own is refused by name;
 * - a page drawn again tells the part only what changed, so what the person
 *   did on the map is not undone;
 * - an upload carries the session's token as it is at that moment, and goes
 *   through the page's own `fetch` when it gives one;
 * - leaving the page takes the part down.
 */
import { ThemeProvider } from '@adminium/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfToken } from '../app/api.js';
import { bootstrapQuery } from '../app/bootstrap.js';
import { jsonResponse } from '../test/fixtures.js';
import { AddOnKeyContext } from './data-kit/context.js';
import { MapView, PhotoInput, SignaturePad } from './data-kit/phone.js';
import type { KitReply } from './data-kit/resolve.js';

type Given = Record<string, unknown> & { fetch: (path: string, init?: RequestInit) => Promise<Response>; route: (stops: unknown[]) => Promise<unknown>; onMovePin: (id: string, at: unknown) => unknown };
const mounts = vi.hoisted(() => ({ all: [] as { part: string; props: Record<string, unknown>; told: Record<string, unknown>[]; gone: boolean }[] }));
const part = vi.hoisted(() => (name: string) => ({
  default: async (element: Element, props: Record<string, unknown>) => {
    const mount = { part: name, props, told: [] as Record<string, unknown>[], gone: false };
    mounts.all.push(mount);
    element.textContent = `${name} drawn`;
    return { update: (change: Record<string, unknown>) => void mount.told.push(change), unmount: () => void (mount.gone = true) };
  },
}));
vi.mock('../kit-host/parts/map.js', () => part('map'));
vi.mock('../kit-host/parts/signature.js', () => part('signature'));
vi.mock('../kit-host/parts/photos.js', () => part('photos'));

const KIT: KitReply = {
  connectionId: 'cnx_1',
  tables: { proofs: { id: 'public.deliveries_proofs', can: { read: true, create: true, update: true, delete: false }, unreadable: [] } },
  hosts: [{ tableRef: 'shop:orders', id: 'public.shop_orders', label: 'Orders', via: 'link' }],
  has: {},
};
const MAPS = { enabled: true, server: 'https://maps.example', routing: true };

let asked: { url: string; init: RequestInit | undefined }[];
let client: QueryClient;
const page = (children: ReactNode): ReactNode => (
  <StrictMode>
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <AddOnKeyContext.Provider value="deliveries">
          <Suspense fallback="…">{children}</Suspense>
        </AddOnKeyContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>
);
/** The mount that stays: a strict page mounts twice and takes the first down. */
const live = () => mounts.all.filter((mount) => !mount.gone).at(-1)!;

beforeEach(() => {
  mounts.all = [];
  asked = [];
  setCsrfToken('csrf-1');
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(bootstrapQuery().queryKey, { user: { id: 'usr_dana' }, prefs: { locale: 'de_DE' }, roles: [], maps: MAPS } as never);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      asked.push({ url, init });
      if (url.endsWith('/kit')) return jsonResponse(200, KIT);
      return jsonResponse(200, { data: { legs: [{ distanceM: 1200, durationS: 240, estimate: false }] } });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the map', () => {
  const pins = [
    { id: '1', lat: '52.52000', lng: '13.40000', label: 'First' },
    { id: '2', lat: null, lng: null, label: 'Not placed' },
    { id: '3', lat: 52.5, lng: 13.3, label: 'Third' },
  ];

  it('takes the dashboard\'s language and map setting, reads positions held as text, and measures the way itself', async () => {
    render(page(<MapView pins={pins} route aria-label="Stops" />));
    await screen.findByText('map drawn');
    const props = live().props as Given;
    expect(props).toMatchObject({ locale: 'de-DE', maps: MAPS, ariaLabel: 'Stops' });
    expect((props['pins'] as { id: string; lat: number }[]).map((pin) => [pin.id, pin.lat])).toEqual([['1', 52.52], ['3', 52.5]]);
    // Not theirs to switch maps on: no way there is offered.
    expect(props).not.toHaveProperty('settingsHref');
    expect(props).not.toHaveProperty('onMovePin');
    await expect(props.route([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }])).resolves.toEqual({ legs: [{ distanceM: 1200, durationS: 240, estimate: false }] });
    const way = asked.find((call) => call.url === '/api/v1/geo/route')!;
    expect(JSON.parse(String(way.init?.body))).toEqual({ stops: [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }] });
  });

  it('is told only what changed, and always calls the page\'s newest function', async () => {
    const first = vi.fn();
    const second = vi.fn(async () => ({ refused: 'Not yours to move' }));
    const drawn = render(page(<MapView pins={pins} onMovePin={first} />));
    await screen.findByText('map drawn');
    // The same places in a new list, and a new function: nothing the part needs to hear.
    drawn.rerender(page(<MapView pins={pins.map((pin) => ({ ...pin }))} onMovePin={second} />));
    expect(live().told).toEqual([]);
    await expect((live().props as Given).onMovePin('1', { lat: 1, lng: 1 })).resolves.toEqual({ refused: 'Not yours to move' });
    expect(first).not.toHaveBeenCalled();
    drawn.rerender(page(<MapView pins={pins.slice(0, 1)} onMovePin={second} selected="1" />));
    expect(live().told).toEqual([{ pins: [{ id: '1', label: 'First', lat: 52.52, lng: 13.4 }], selected: '1' }]);
    // Taken away again: said, so that dragging is off.
    drawn.rerender(page(<MapView pins={pins.slice(0, 1)} selected="1" />));
    expect(live().told.at(-1)).toEqual({ onMovePin: undefined });
  });

  it('draws the list alone while the session names no maps', async () => {
    client.setQueryData(bootstrapQuery().queryKey, { user: { id: 'usr_dana' }, prefs: { locale: 'en_US' }, roles: [] } as never);
    render(page(<MapView pins={pins} />));
    await screen.findByText('map drawn');
    expect(live().props['maps']).toEqual({ enabled: false, server: null, routing: false });
  });
});

describe('the signature pad and the photo field', () => {
  it('send for the real table, with the token as it is now, through the page\'s own fetch', async () => {
    const mine = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(async () => new Response('{}'));
    render(page(<SignaturePad table="proofs" column="signature" onChange={() => undefined} fetch={mine} />));
    await screen.findByText('signature drawn');
    const props = live().props as Given;
    expect(props).toMatchObject({ connectionId: 'cnx_1', table: 'public.deliveries_proofs', column: 'signature', value: null, disabled: false, invalid: false });
    setCsrfToken('csrf-2');
    await props.fetch('/api/v1/files?x', { method: 'POST', headers: { 'content-type': 'image/png', 'x-adminium-csrf': '' } });
    expect(mine).toHaveBeenCalledWith('/api/v1/files?x', { method: 'POST', headers: { 'content-type': 'image/png', 'x-adminium-csrf': 'csrf-2' } });
    expect(asked.some((call) => call.url.startsWith('/api/v1/files'))).toBe(false);
  });

  it('refuse a table that is not the add-on\'s own', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    client.setQueryData(['add-on-kit', 'deliveries'], KIT);
    for (const table of ['shop:orders', 'public.deliveries_proofs', 'people']) {
      expect(() => render(page(<PhotoInput table={table} column="photos" onChange={() => undefined} />)), table).toThrow(/not .*(own table|a table of)/);
      cleanup();
    }
    expect(mounts.all).toEqual([]);
    quiet.mockRestore();
  });

  it('are taken down when the page is left', async () => {
    const drawn = render(page(<PhotoInput table="proofs" column="photos" value={['file_1']} max={3} onChange={() => undefined} />));
    await screen.findByText('photos drawn');
    expect(live().props).toMatchObject({ value: ['file_1'], max: 3 });
    drawn.unmount();
    await waitFor(() => expect(mounts.all.every((mount) => mount.gone)).toBe(true));
  });
});
