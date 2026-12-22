// SPDX-License-Identifier: MIT
/**
 * The test panel: one row per step the server offers, the
 * next renewal named for what it does to this membership, a step sent as
 * `{ id, step }`, its row outlined and a status line after it, and a refusal
 * in the reader's words.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemberPanelView, MemberView, RehearseStep } from './memberPanelApi.js';
import MemberTestPanel from './MemberTestPanel.js';

function viewOf(rehearse: RehearseStep[], way: MemberView['way'] = 'provider'): MemberPanelView {
  return {
    membership: {
      id: 'ms_test',
      memberKey: 'mem_1',
      customerKey: 'cus_1',
      way,
      provider: way === 'provider' ? 'demo' : null,
      mode: 'test',
      status: way === 'trial' ? 'trialing' : 'active',
      planKey: 'Unlimited',
      nextPlanKey: null,
      priceAmount: '49.00',
      currency: 'EUR',
      quantity: 1,
      paidThrough: null,
      renewsOn: null,
      cancelAtPeriodEnd: false,
      trialEndsAt: null,
      pauseFrom: null,
      priceMoveFrom: null,
      needsLook: false,
      needsLookReason: null,
      signupOpen: false,
      signupExpiresAt: null,
      graceEndsAt: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      endedAt: null,
    },
    periods: [],
    actions: [],
    unused: null,
    rehearse,
    plan: null,
    plans: [],
    mayRefund: false,
    deskWays: ['card', 'cash', 'bank-transfer'],
  };
}

let calls: { url: string; body: unknown }[];
let answer: Response | null;

beforeEach(() => {
  calls = [];
  answer = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body === undefined ? null : JSON.parse(String(init.body)) });
      return answer ?? new Response(JSON.stringify({ data: { done: true, refunded: null } }), { status: 200, headers: { 'content-type': 'application/json' } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(view: MemberPanelView, onDone: () => void = () => undefined): Promise<void> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <MemberTestPanel view={view} onDone={onDone} />
      </QueryClientProvider>,
    );
  });
}

describe('the test panel', () => {
  it('lists only the steps the server offers, under the band only the rehearser sees', async () => {
    await show(viewOf(['next-renewal', 'renewal-fails', 'member-cancels']));
    expect(screen.getByRole('complementary', { name: 'Test panel' })).toBeTruthy();
    expect(screen.getByText('Test membership — only you see this')).toBeTruthy();
    expect(screen.getByTestId('rehearse-next-renewal-run').textContent).toBe('Move to the next renewal');
    expect(screen.getByText('The renewal is paid; a new period starts.')).toBeTruthy();
    expect(screen.getByTestId('rehearse-renewal-fails-run').textContent).toBe('Make the next renewal fail');
    expect(screen.getByTestId('rehearse-member-cancels-run').textContent).toBe('Cancel at the payment service');
    expect(screen.queryByTestId('rehearse-dispute')).toBeNull();
    expect(screen.queryByTestId('rehearse-pay-outstanding')).toBeNull();
  });

  it('offers the service giving up on a failed renewal', async () => {
    await show(viewOf(['service-gives-up', 'pay-outstanding']));
    expect(screen.getByTestId('rehearse-service-gives-up-run').textContent).toBe('Make the payment service give up');
    expect(screen.getByText('The service stops retrying the failed renewal; the membership lapses.')).toBeTruthy();
  });

  it('names the next renewal for what it does to a trial without a card and to a pay-link member', async () => {
    await show(viewOf(['next-renewal'], 'trial'));
    expect(screen.getByTestId('rehearse-next-renewal-run').textContent).toBe('End the trial now');
    expect(screen.getByText('The trial ends now, as its last day would end it.')).toBeTruthy();
    cleanup();
    await show(viewOf(['next-renewal'], 'link'));
    expect(screen.getByText('The next pay-link period is written due now.')).toBeTruthy();
  });

  it('runs a step, outlines its row and says the member panel shows the new state', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    await show(viewOf(['next-renewal', 'renewal-fails']), onDone);
    await user.click(screen.getByTestId('rehearse-renewal-fails-run'));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.url).toMatch(/\/api\/v1\/payments\/memberships\/rehearse$/);
    expect(calls[0]!.body).toEqual({ id: 'ms_test', step: 'renewal-fails' });
    expect((await screen.findByTestId('rehearse-done')).textContent).toBe('Done: Make the next renewal fail. The member panel shows the new state.');
    expect(screen.getByTestId('rehearse-renewal-fails').className).toContain('border-accent');
    expect(screen.getByTestId('rehearse-next-renewal').className).not.toContain('border-accent');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('says a refused step in the reader’s words, with no done line', async () => {
    const user = userEvent.setup();
    answer = new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'NOT_NOW', details: { reason: 'not-now' } } }), { status: 422, headers: { 'content-type': 'application/json' } });
    await show(viewOf(['pay-outstanding']));
    await user.click(screen.getByTestId('rehearse-pay-outstanding-run'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('This cannot be done to this membership now. Look again.');
    expect(screen.queryByTestId('rehearse-done')).toBeNull();
  });
});
