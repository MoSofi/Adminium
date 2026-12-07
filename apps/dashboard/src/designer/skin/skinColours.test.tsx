// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The skin's colours in the panel: swatches by group with a mark where a pair
 * misses, an editor that measures the pairs again as the person types, "Fix
 * it" with the kit's value, and the wait while the Designer changes the skin.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import type { DesignerSession, SkinState } from '../api.js';
import { contrastOf, SkinColours } from './SkinColours.js';

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => vi.unstubAllGlobals());

const SESSION = { id: 'ds_000000000000000000000001', kind: 'skin' } as DesignerSession;

const STATE = (): SkinState =>
  ({
    folder: 'harbour',
    contract: '1.3',
    skin: { name: 'Harbour', tokens: { light: { '--bg': '#ffffff', '--fg': '#111111', '--accent': '#f0f0f0' }, dark: { '--bg': '#121211' } } },
    slots: [],
    rulesSlots: [],
    files: {},
    bytes: 0,
    mark: 'm1',
    local: null,
    pairs: [
      { theme: 'light', fg: '--fg', on: '--bg', ratio: 18.88, need: 4.5, fix: null },
      { theme: 'light', fg: '--accent', on: '--bg', ratio: 1.13, need: 3, fix: { token: '--accent', value: '#949494' } },
    ],
    review: null,
  }) as unknown as SkinState;

function draw(waiting = false) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, ...(init === undefined ? {} : { init }) });
      return jsonResponse(200, { left: [] });
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SkinColours session={SESSION} state={STATE()} waiting={waiting} />
    </QueryClientProvider>,
  );
  return calls;
}

describe('the skin’s colours', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrastOf('#000000', '#ffffff')).toBe(21);
    expect(contrastOf('#777777', '#ffffff')).toBe(4.48);
  });

  it('marks a colour whose pair misses, measures again as the person types, and saves through the server’s check', async () => {
    const calls = draw();
    const accent = screen.getByRole('button', { name: 'Accent #f0f0f0, a pair misses its contrast' });
    expect(screen.getByRole('button', { name: 'Text #111111' })).toBeTruthy();
    fireEvent.click(accent);
    expect(screen.getByText('Editing Accent')).toBeTruthy();
    expect(screen.getByText(`${contrastOf('#f0f0f0', '#ffffff').toFixed(2)}:1, needs 3:1`)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Colours of the light or dark theme' })).toBeTruthy();
    const hex = screen.getByLabelText('Hex value') as HTMLInputElement;
    expect(hex.value).toBe('#f0f0f0');
    fireEvent.change(hex, { target: { value: '#1d3557' } });
    expect(screen.getByText(`${contrastOf('#1d3557', '#ffffff').toFixed(2)}:1, needs 3:1`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Fix it/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved. Every pair reads.');
    const saved = calls.find((call) => call.url.endsWith('/skin/tokens'));
    expect(saved?.init?.method).toBe('PUT');
    expect(JSON.parse(String(saved?.init?.body))).toEqual({ light: { '--accent': '#1d3557' } });
  });

  it('fixes a pair with the kit’s value', async () => {
    const calls = draw();
    fireEvent.click(screen.getByRole('button', { name: /^Accent/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Fix it: Accent #949494' }));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/skin/tokens'))).toBe(true));
    expect(JSON.parse(String(calls.find((call) => call.url.endsWith('/skin/tokens'))?.init?.body))).toEqual({ light: { '--accent': '#949494' } });
  });

  it('waits while the Designer changes the skin', () => {
    draw(true);
    fireEvent.click(screen.getByRole('button', { name: /^Accent/ }));
    expect(screen.getByText('The Designer is changing the skin: edit when it is done.')).toBeTruthy();
    expect((screen.getByLabelText('Hex value') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Fix it/ })).toBeNull();
  });
});
