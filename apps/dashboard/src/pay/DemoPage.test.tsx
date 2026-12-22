// SPDX-License-Identifier: MIT
/**
 * The demo service's membership sign-up page: it names the plan, never its
 * key, and says what is charged when — a free trial first, a joining fee,
 * what is taken today.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import { DemoPage } from './DemoPage.js';
import { initPayWords } from './words.js';

let body: unknown;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(membership: boolean): Promise<void> {
  const { i18n } = await initPayWords(['en-US']);
  await act(async () => {
    render(
      <I18nProvider i18n={i18n}>
        <DemoPage attempt="cs_abc" locale="en-US" membership={membership} />
      </I18nProvider>,
    );
  });
}

describe('the demo sign-up page', () => {
  it('says the trial comes first, the joining fee, and what is charged today', async () => {
    const trialEnds = Date.UTC(2099, 0, 14, 12);
    body = { label: 'Unlimited', amount: '49.00', currency: 'EUR', status: 'open', name: 'Unlimited', interval: 'month', intervalCount: 1, firstChargeAt: trialEnds, joiningFee: '10.00', dueToday: '10.00' };
    await show(true);
    expect(await screen.findByText('Unlimited')).toBeTruthy();
    const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(trialEnds);
    expect(screen.getByText(`Free trial until ${date}, then €49.00 each period.`)).toBeTruthy();
    expect(screen.getByText('Plus a one-time joining fee of €10.00.')).toBeTruthy();
    expect(screen.getByText('Charged today: €10.00')).toBeTruthy();
  });

  it('says the day a membership starts, and never the word trial, when that is what the first charge waits for', async () => {
    const starts = Date.UTC(2099, 0, 25, 12);
    body = { label: 'Unlimited', amount: '49.00', currency: 'EUR', status: 'open', name: 'Unlimited', interval: 'month', intervalCount: 1, firstChargeAt: starts, firstChargeFor: 'start', joiningFee: null, dueToday: '0.00' };
    await show(true);
    const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(starts);
    expect(await screen.findByText(`Starts on ${date}: the first €49.00 is charged then, and the same each period after.`)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/trial/i);
  });

  it('says no trial when the first period is charged now, and nothing of the kind for a payment', async () => {
    body = { label: 'Off-peak', amount: '29.00', currency: 'EUR', status: 'open', name: 'Off-peak', interval: 'month', intervalCount: 1, firstChargeAt: null, joiningFee: null, dueToday: '29.00' };
    await show(true);
    expect(await screen.findByText('Charged today: €29.00')).toBeTruthy();
    expect(screen.queryByText(/Free trial until/)).toBeNull();
    expect(screen.queryByText(/joining fee/)).toBeNull();
    cleanup();
    body = { label: 'INV-0042', amount: '120.00', currency: 'EUR', status: 'open' };
    await show(false);
    expect(await screen.findByText('INV-0042')).toBeTruthy();
    expect(screen.queryByText(/Charged today/)).toBeNull();
  });
});
