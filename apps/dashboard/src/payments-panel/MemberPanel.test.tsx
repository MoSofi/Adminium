// SPDX-License-Identifier: MIT
/**
 * The member panel against a pretend server: the head in the
 * comps' order, the actions the server lists and no others (the desk's as
 * buttons, a manager's under More), each action's sheet and what it sends,
 * cancel now's two steps with its pre-filled refund, a refusal in the reader's
 * words, and the test band and test panel only for a test membership.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppToastProvider } from '../pages/toasts.js';
import { fetchMemberPanel, type MemberPanelView, type MemberView, type PeriodView, type PlanLine } from './memberPanelApi.js';
import MemberPanel from './MemberPanel.js';
import { dayInput } from './memberText.js';

const RECORD = { connectionId: 'conn_1', table: 'main.members', memberKey: 'mem_7' };

function membershipOf(patch: Partial<MemberView> = {}): MemberView {
  return {
    id: 'ms_1',
    memberKey: 'mem_7',
    customerKey: 'cus_7',
    way: 'provider',
    provider: 'payments-stripe',
    mode: 'live',
    status: 'active',
    planKey: 'unlimited',
    nextPlanKey: null,
    priceAmount: '49.00',
    currency: 'EUR',
    quantity: 1,
    paidThrough: '2026-12-31T23:00:00.000Z',
    renewsOn: '2026-12-31T23:00:00.000Z',
    cancelAtPeriodEnd: false,
    trialEndsAt: null,
    pauseFrom: null,
    priceMoveFrom: null,
    needsLook: false,
    needsLookReason: null,
    signupOpen: false,
    signupExpiresAt: null,
    graceEndsAt: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    endedAt: null,
    ...patch,
  };
}

function periodOf(patch: Partial<PeriodView> = {}): PeriodView {
  return { id: 'per_2', kind: 'period', state: 'paid', amount: '49.00', currency: 'EUR', startsAt: '2026-12-01T00:00:00.000Z', endsAt: '2026-12-31T23:00:00.000Z', attemptId: 'att_2', periodKey: '2026-12', provider: 'payments-stripe', failureMessage: null, disputedAt: null, ...patch };
}

function planOf(patch: Partial<PlanLine> = {}): PlanLine {
  return { key: 'unlimited', name: 'Unlimited', amount: '49.00', currency: 'EUR', interval: 'month', intervalCount: 1, active: true, ...patch };
}

const PLANS: PlanLine[] = [planOf({ key: 'ten', name: 'Ten classes', amount: '89.00', interval: 'month', intervalCount: 3 }), planOf({ key: 'year', name: 'Unlimited yearly', amount: '490.00', interval: 'year' })];

function viewOf(patch: Partial<MemberPanelView> = {}, membership: Partial<MemberView> = {}): MemberPanelView {
  return {
    membership: membershipOf(membership),
    periods: [periodOf(), periodOf({ id: 'per_1', startsAt: '2026-11-01T00:00:00.000Z', endsAt: '2026-11-30T23:00:00.000Z', attemptId: 'att_1', periodKey: '2026-11' })],
    actions: ['pause', 'cancel', 'change', 'cancel-now', 'move-price'],
    unused: { periodId: 'per_2', amount: '24.50' },
    rehearse: [],
    plan: planOf(),
    plans: PLANS,
    mayRefund: true,
    deskWays: ['card', 'cash', 'bank-transfer'],
    ...patch,
  };
}

let calls: { method: string; url: string; body: unknown }[];
let answers: Record<string, unknown>;

beforeEach(() => {
  calls = [];
  answers = { 'POST /api/v1/payments/memberships/action': { data: { done: true, refunded: null } } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url: String(url), body: init?.body === undefined ? null : JSON.parse(String(init.body)) });
      const found = Object.entries(answers).find(([key]) => {
        const [m, path] = key.split(' ');
        return m === method && String(url).split('?')[0]!.endsWith(path!);
      });
      if (found === undefined) return new Response('{}', { status: 404 });
      if (found[1] instanceof Response) return found[1];
      return new Response(JSON.stringify(found[1]), { status: 200, headers: { 'content-type': 'application/json' } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const posts = (): unknown[] => calls.filter((call) => call.method === 'POST').map((call) => call.body);

async function show(view: MemberPanelView, onChanged?: () => void, client: QueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })): Promise<void> {
  const wrap = (node: ReactNode) => (
    <QueryClientProvider client={client}>
      <AppToastProvider>{node}</AppToastProvider>
    </QueryClientProvider>
  );
  await act(async () => {
    render(wrap(<MemberPanel record={RECORD} view={view} onChanged={onChanged} />));
  });
}

describe('the member panel', () => {
  it('reads plan, chip, paid through and renews in that order, with the periods newest first', async () => {
    await show(viewOf());
    expect(screen.getByTestId('member-plan').textContent).toBe('Unlimited');
    expect(screen.queryByText('unlimited')).toBeNull();
    expect(screen.getByTestId('member-chip').textContent).toBe('Current');
    const head = screen.getByTestId('member-head').textContent ?? '';
    expect(head).toMatch(/^Paid through .+Renews .+ · €49\.00 · Online · Stripe$/);
    const rows = screen.getAllByTestId(/^member-period-/).map((row) => row.getAttribute('data-testid'));
    expect(rows).toEqual(['member-period-per_2', 'member-period-per_1']);
    expect(screen.getByText('Adminium’s record')).toBeTruthy();
    expect(screen.queryByTestId('member-test-band')).toBeNull();
  });

  it('gives the desk its actions as buttons and a manager the rest under More, and nothing the server did not list', async () => {
    const user = userEvent.setup();
    await show(viewOf());
    const bar = screen.getByTestId('member-actions');
    expect(within(bar).getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Cancel at the end of the period' })).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Change plan at renewal' })).toBeTruthy();
    expect(within(bar).queryByRole('button', { name: 'Resume' })).toBeNull();
    // No Due period: no desk payment, even for a manager.
    expect(screen.queryByTestId('member-action-desk-payment')).toBeNull();
    await user.click(screen.getByTestId('member-more'));
    expect(await screen.findByRole('menuitem', { name: 'Cancel now' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: "Move to the plan's new price" })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Refund a period' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'End this trial early' })).toBeNull();
    // A live membership, to a manager: rehearsal is for test mode.
    expect(screen.getByTestId('member-rehearse-live').textContent).toBe('Rehearsal needs test mode. Your live members are never touched.');
  });

  it('shows the front desk no More, no refund and no rehearsal line', async () => {
    await show(viewOf({ actions: ['pause', 'cancel', 'change'], mayRefund: false }));
    expect(screen.queryByTestId('member-more')).toBeNull();
    expect(screen.queryByTestId('member-rehearse-live')).toBeNull();
  });

  it('pauses from the end of the paid period and reads the row again', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    await show(viewOf(), onChanged);
    await user.click(screen.getByTestId('member-action-pause'));
    const sheet = screen.getByTestId('member-sheet-pause');
    expect(within(sheet).getByText(/^The member keeps access until .+\. From .+ nothing is charged until you resume\./)).toBeTruthy();
    await user.click(within(sheet).getByTestId('member-sheet-pause-submit'));
    await waitFor(() => expect(posts()).toEqual([{ id: 'ms_1', action: 'pause' }]));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(await screen.findByText(/^The membership pauses from /)).toBeTruthy();
    expect(screen.queryByTestId('member-sheet-pause')).toBeNull();
  });

  it('books a plan change picked from the plans it may move to', async () => {
    const user = userEvent.setup();
    await show(viewOf());
    await user.click(screen.getByTestId('member-action-change'));
    const sheet = screen.getByTestId('member-sheet-change');
    expect(within(sheet).getByText('Now on Unlimited · €49.00 / month.')).toBeTruthy();
    const select = screen.getByTestId('member-change-plan') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual(['Choose a plan', 'Ten classes · €89.00 / 3 months', 'Unlimited yearly · €490.00 / year']);
    expect(screen.getByTestId('member-sheet-change-submit').getAttribute('aria-disabled')).toBe('true');
    await user.selectOptions(select, 'ten');
    await user.click(screen.getByTestId('member-sheet-change-submit'));
    await waitFor(() => expect(posts()).toEqual([{ id: 'ms_1', action: 'change', plan: 'ten' }]));
    expect(await screen.findByText('The change to Ten classes is booked.')).toBeTruthy();
  });

  it('says that a change waits for the member where their payment service asks them', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'NEEDS_MEMBER', details: { reason: 'needs-member' } } }), { status: 422, headers: { 'content-type': 'application/json' } });
    await show(viewOf());
    await user.click(screen.getByTestId('member-action-change'));
    await user.selectOptions(screen.getByTestId('member-change-plan'), 'ten');
    await user.click(screen.getByTestId('member-sheet-change-submit'));
    expect(await screen.findByText('The member must approve this at the payment service. Ask them to change the plan on their membership page.')).toBeTruthy();
  });

  it('upgrades now to a dearer plan of the same period, showing what is due now and then before it is made', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/preview'] = { data: { amount: '9.33', currency: 'EUR', until: '2026-12-31T23:00:00.000Z', then: '69.00' } };
    const plans = [...PLANS, planOf({ key: 'plus', name: 'Plus', amount: '69.00' }), planOf({ key: 'basic', name: 'Basic', amount: '29.00' })];
    await show(viewOf({ actions: ['pause', 'cancel', 'change', 'upgrade', 'desk-payment', 'cancel-now'], plans }, { way: 'link' }));
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Upgrade now' }));
    const sheet = screen.getByTestId('member-sheet-upgrade');
    // Only the dearer plan charged as often as the one it is on, chosen at once as the only one.
    const select = within(sheet).getByTestId('member-upgrade-plan') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual(['Choose a plan', 'Plus · €69.00 / month']);
    expect(select.value).toBe('plus');
    expect((await within(sheet).findByTestId('member-upgrade-due')).textContent).toBe('€9.33');
    expect(within(sheet).getByText(/^for the days until /)).toBeTruthy();
    expect(within(sheet).getByTestId('member-upgrade-then').textContent).toBe('€69.00 / month');
    await user.click(within(sheet).getByTestId('member-sheet-upgrade-submit'));
    await waitFor(() => expect(posts()).toEqual([{ id: 'ms_1', plan: 'plus' }, { id: 'ms_1', action: 'upgrade', plan: 'plus' }]));
    expect(await screen.findByText('The upgrade to Plus is made. The member moves to it once what is due is paid.')).toBeTruthy();
  });

  it('leaves out Upgrade now with no dearer plan of the same period, and confirms nothing the server refuses', async () => {
    const user = userEvent.setup();
    await show(viewOf({ actions: ['upgrade', 'cancel-now'] }));
    await user.click(screen.getByTestId('member-more'));
    expect(await screen.findByRole('menuitem', { name: 'Cancel now' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Upgrade now' })).toBeNull();
    cleanup();

    answers['POST /api/v1/payments/memberships/preview'] = new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'This change takes effect at your next renewal.', details: { reason: 'not-an-upgrade' } } }), { status: 422, headers: { 'content-type': 'application/json' } });
    await show(viewOf({ actions: ['upgrade'], plans: [planOf({ key: 'plus', name: 'Plus', amount: '69.00' })] }, { way: 'link' }));
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Upgrade now' }));
    expect(await screen.findByText('That plan is not an upgrade.')).toBeTruthy();
    expect(screen.getByTestId('member-sheet-upgrade-submit').getAttribute('aria-disabled')).toBe('true');
    await user.click(screen.getByTestId('member-sheet-upgrade-submit'));
    expect(posts()).toEqual([{ id: 'ms_1', plan: 'plus' }]);
  });

  it('says why a period failed, when its dispute opened, when a grace ends and when an open sign-up closes', async () => {
    await show(
      viewOf(
        {
          periods: [
            periodOf({ id: 'per_3', state: 'failed', attemptId: null, failureMessage: 'Your card was declined.' }),
            periodOf({ id: 'per_2', state: 'disputed', disputedAt: '2026-12-05T09:00:00.000Z' }),
            periodOf({ id: 'per_1', kind: 'trial', amount: '0.00', attemptId: null, provider: null }),
          ],
        },
        { status: 'past_due', graceEndsAt: '2027-01-04T23:00:00.000Z' },
      ),
    );
    expect(screen.getByTestId('member-period-per_3').textContent).toContain('The renewal failed: Your card was declined.');
    expect(screen.getByTestId('member-period-per_2').textContent).toMatch(/Dispute opened .+: decide when it closes/);
    expect(screen.getByTestId('member-period-per_1').textContent).toContain('Trial credits');
    expect(screen.getByTestId('member-head').textContent).toMatch(/The grace ends .+: the member keeps access until then\./);
    cleanup();
    await show(viewOf({}, { status: 'pending', signupOpen: true, signupExpiresAt: '2026-12-20T12:00:00.000Z' }));
    expect(screen.getByTestId('member-notice-signup').textContent).toMatch(/^A sign-up page is open until .+\. Nothing is charged until the member finishes it\.$/);
  });

  it('leaves out Change plan with no plan to move to, and names the current plan by its key when its row is gone', async () => {
    await show(viewOf({ plans: [], plan: null }));
    expect(screen.queryByTestId('member-action-change')).toBeNull();
    expect(screen.getByTestId('member-plan').textContent).toBe('unlimited');
  });

  it('names a booked plan change by the plan’s name', async () => {
    await show(viewOf({}, { nextPlanKey: 'ten' }));
    expect(screen.getByTestId('member-head').textContent).toMatch(/Ten classes from .+, booked/);
  });

  it('offers Refund a period only to someone who may refund', async () => {
    const user = userEvent.setup();
    await show(viewOf({ mayRefund: false }));
    await user.click(screen.getByTestId('member-more'));
    expect(await screen.findByRole('menuitem', { name: 'Cancel now' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Refund a period' })).toBeNull();
  });

  it('cancels now in two steps, with the unused part ticked and filled in', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = { data: { done: true, refunded: true } };
    await show(viewOf());
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel now' }));
    const sheet = screen.getByTestId('member-sheet-cancel-now');
    expect(within(sheet).getByText('Step 1 of 2')).toBeTruthy();
    expect(screen.getByTestId('member-cancel-refund').getAttribute('aria-checked')).toBe('true');
    expect((screen.getByTestId('member-cancel-amount') as HTMLInputElement).value).toBe('24.50');
    // More than the period took is refused before step 2.
    await user.clear(screen.getByTestId('member-cancel-amount'));
    await user.type(screen.getByTestId('member-cancel-amount'), '60');
    expect(within(sheet).getByText('Enter an amount above zero and no more than €49.00.')).toBeTruthy();
    await user.click(screen.getByTestId('member-sheet-cancel-now-next'));
    expect(screen.queryByTestId('member-sheet-cancel-now-confirm')).toBeNull();
    await user.clear(screen.getByTestId('member-cancel-amount'));
    await user.type(screen.getByTestId('member-cancel-amount'), '20');
    await user.click(screen.getByTestId('member-sheet-cancel-now-next'));
    const confirm = screen.getByTestId('member-sheet-cancel-now-confirm');
    expect(within(confirm).getByText('End this membership now and refund €20.00?')).toBeTruthy();
    expect(within(confirm).getByText("This can't be undone.")).toBeTruthy();
    expect(posts()).toEqual([]);
    await user.click(screen.getByTestId('member-sheet-cancel-now-submit'));
    await waitFor(() => expect(posts()).toEqual([{ id: 'ms_1', action: 'cancel-now', refund: '20' }]));
    expect((await screen.findByText(/has ended/)).textContent).toBe('The membership has ended. €20.00 is on its way back.');
  }, 20_000);

  it('cancels now with nothing to refund when nothing was paid online for the period', async () => {
    const user = userEvent.setup();
    await show(viewOf({ unused: null }));
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel now' }));
    expect(screen.getByText('Nothing was paid online for the period running now, so nothing is refunded here.')).toBeTruthy();
    expect(screen.queryByTestId('member-cancel-refund')).toBeNull();
    await user.click(screen.getByTestId('member-sheet-cancel-now-next'));
    expect(screen.getByText('End this membership now? Nothing is refunded.')).toBeTruthy();
    await user.click(screen.getByTestId('member-sheet-cancel-now-submit'));
    await waitFor(() => expect(posts()).toEqual([{ id: 'ms_1', action: 'cancel-now', refund: null }]));
  });

  it.each([
    [{ refunded: false, owed: { amount: '24.50', reason: 'Try again from 2026-12-31.' } }, 'The membership has ended. A refund of €24.50 is owed to the member: the payment service did not pay it out.', 'The payment service said: “Try again from 2026-12-31.”'],
    [{ refunded: false, owed: { amount: '24.50', reason: null } }, 'The membership has ended. A refund of €24.50 is owed to the member: the payment service did not pay it out.', null],
    [{ refunded: false, disputed: '24.50' }, 'The membership has ended. A refund of €24.50 is owed, and the payment is disputed. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.', null],
    [{ refunded: true, amount: '12.25' }, 'The membership has ended. €12.25 is on its way back.', null],
    [{ refunded: true, withdrew: true, amount: '49.00' }, 'The member withdrew at the same moment. Their withdrawal gives €49.00 back, and nothing is added.', null],
    [{ refunded: false, withdrew: true }, 'The member withdrew at the same moment. Their withdrawal decides what goes back.', null],
    [{ refunded: false }, 'The membership has ended. Nothing more was refunded: what was paid was given back already.', null],
  ])('says what became of the refund when it is not on its way: %j', async (data, title, why) => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = { data: { done: true, ...data } };
    await show(viewOf());
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel now' }));
    await user.click(screen.getByTestId('member-sheet-cancel-now-next'));
    await user.click(screen.getByTestId('member-sheet-cancel-now-submit'));
    expect(await screen.findByText(title)).toBeTruthy();
    if (why === null) expect(screen.queryByText(/The payment service said/)).toBeNull();
    else expect(screen.getByText(why)).toBeTruthy();
  });

  it('quotes the payment service’s reason to who may read it', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'SERVICE_AWAY', details: { reason: 'service-away', said: 'This mandate is being replaced.' } } }), { status: 422, headers: { 'content-type': 'application/json' } });
    await show(viewOf());
    await user.click(screen.getByTestId('member-action-cancel'));
    await user.click(screen.getByTestId('member-sheet-cancel-submit'));
    expect(await screen.findByText('The payment service refused this, and nothing changed. It said: “This mandate is being replaced.”')).toBeTruthy();
  });

  it('says a refusal in the reader’s words and keeps the sheet open', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = new Response(JSON.stringify({ error: { code: 'VALIDATION_FAILED', message: 'SERVICE_AWAY', details: { reason: 'service-away' } } }), { status: 422, headers: { 'content-type': 'application/json' } });
    await show(viewOf());
    await user.click(screen.getByTestId('member-action-cancel'));
    await user.click(screen.getByTestId('member-sheet-cancel-submit'));
    expect(await screen.findByText('The payment service did not answer. Nothing changed. Try again later.')).toBeTruthy();
    expect(screen.getByTestId('member-sheet-cancel')).toBeTruthy();
  });

  it('offers the desk only the ways this business records, and sends no till receipt without its number', async () => {
    const user = userEvent.setup();
    await show(viewOf({ actions: ['desk-payment'], deskWays: ['card', 'bank-transfer', 'till-receipt'], periods: [periodOf({ id: 'per_3', state: 'due', attemptId: null })] }, { way: 'link', provider: null }));
    await user.click(screen.getByTestId('member-action-desk-payment'));
    expect(screen.queryByTestId('member-desk-way-cash')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Till receipt/ }));
    const submit = screen.getByTestId('member-sheet-desk-submit');
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    await user.click(submit);
    expect(calls.some((call) => call.url.endsWith('/memberships/action'))).toBe(false);
    await user.type(screen.getByLabelText(/Receipt number/), '0417');
    await user.click(submit);
    await waitFor(() => expect(calls.find((call) => call.url.endsWith('/memberships/action'))?.body).toMatchObject({ action: 'desk-payment', way: 'till-receipt', reference: '0417' }));
  });

  it('takes a desk payment for the Due period with its way, reference and one key', async () => {
    const user = userEvent.setup();
    await show(viewOf({ actions: ['pause', 'cancel', 'change', 'desk-payment'], periods: [periodOf({ id: 'per_3', state: 'due', attemptId: null, startsAt: '2027-01-01T00:00:00.000Z', endsAt: '2027-01-31T23:00:00.000Z' }), periodOf()] }, { way: 'link', provider: null }));
    expect(screen.getByText(/^Due from /)).toBeTruthy();
    // The fourth front action goes under More.
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Take a desk payment' }));
    expect(screen.getByTestId('member-desk-amount').textContent).toBe('€49.00');
    expect(screen.getByTestId('member-sheet-desk').textContent).toContain('Unlimited · Period ·');
    await user.click(screen.getByText('Cash'));
    await user.type(screen.getByTestId('member-desk-reference'), 'R-118');
    await user.click(screen.getByTestId('member-sheet-desk-submit'));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = posts()[0] as Record<string, unknown>;
    expect(body).toMatchObject({ id: 'ms_1', action: 'desk-payment', periodId: 'per_3', way: 'cash', reference: 'R-118' });
    expect(typeof body.key).toBe('string');
    expect(await screen.findByText('Recorded €49.00 · Desk · Cash')).toBeTruthy();
  });

  it('ends a trial no sooner than three days from today', async () => {
    const user = userEvent.setup();
    await show(viewOf({ actions: ['cancel', 'end-trial'], periods: [] }, { status: 'trialing', way: 'trial', provider: null, trialEndsAt: '2027-01-20T09:00:00.000Z', paidThrough: null, renewsOn: null }));
    expect(screen.getByTestId('member-chip').textContent).toBe('Trial');
    expect(screen.getByTestId('member-head').textContent).toMatch(/^Trial ends .+ · no card yet$/);
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'End this trial early' }));
    const day = screen.getByTestId('member-end-trial-day') as HTMLInputElement;
    expect(day.value).toBe(dayInput(3));
    expect(day.min).toBe(dayInput(3));
    await user.click(screen.getByTestId('member-sheet-end-trial-submit'));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = posts()[0] as { id: string; action: string; endsAt: string };
    expect(body.action).toBe('end-trial');
    expect(new Date(body.endsAt).getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000);
  });

  it('records a cancellation by letter with the moment it arrived, a serious reason only with its words', async () => {
    const user = userEvent.setup();
    answers['POST /api/v1/payments/memberships/action'] = { data: { done: true, refunded: null, endsAt: '2027-02-05T09:00:00.000Z', request: false } };
    await show(viewOf({ actions: ['pause', 'cancel', 'change', 'record-cancel'] }));
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Record a cancellation by letter or e-mail' }));
    await user.clear(screen.getByTestId('member-record-time'));
    await user.type(screen.getByTestId('member-record-time'), '00:01');
    await user.click(screen.getByTestId('member-record-extraordinary'));
    // No reason yet: nothing is sent.
    await user.click(screen.getByTestId('member-sheet-record-cancel-submit'));
    expect(posts()).toHaveLength(0);
    await user.type(screen.getByTestId('member-record-reason'), 'Moved abroad.');
    await user.click(screen.getByTestId('member-sheet-record-cancel-submit'));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = posts()[0] as { action: string; kind: string; reason: string; endsOn: string | null; receivedAt: string };
    expect(body).toMatchObject({ action: 'record-cancel', kind: 'extraordinary', reason: 'Moved abroad.', endsOn: null });
    expect(new Date(body.receivedAt).getHours()).toBe(0);
  });

  it('says the day a member’s notice ends it, when that is before what is paid for', async () => {
    await show(viewOf({}, { cancelAtPeriodEnd: true, status: 'cancelling', renewsOn: null, paidThrough: '2027-03-01T10:00:00.000Z', endsAt: new Date(new Date(2026, 5, 11).getTime() - 1).toISOString() }));
    const head = screen.getByTestId('member-head').textContent ?? '';
    expect(head).toMatch(/Ends .*(Jun 11|11 Jun).*: access until .*(Jun 10|10 Jun)/);
  });

  it('marks a cancel made on the cancel page, and a price waiting for the member’s yes', async () => {
    await show(
      viewOf(
        { priceOffer: { amount: '55.00', previous: '49.00', currency: 'EUR', movesFrom: '2027-03-01T00:00:00.000Z', offeredAt: '2027-01-30T00:00:00.000Z', acceptedAt: null }, requests: [{ id: 'mcq_1', membershipId: 'ms_1', memberKey: 'mem_7', planKey: '7', source: 'form', state: 'open', receivedAt: '2027-01-29T10:00:00.000Z', wishedOn: null, fallbackAt: null, endsAt: null, refund: null, note: null, decidedAt: null, reason: null, reasonHidden: true, unused: null, unusedAsked: null, currency: 'EUR' }] },
        { cancelAtPeriodEnd: true, status: 'cancelling', cancelledBy: 'form', cancelReceivedAt: '2027-01-29T10:00:00.000Z' },
      ),
    );
    const head = screen.getByTestId('member-head').textContent ?? '';
    expect(head).toContain('Cancelled through the cancel page, without signing in');
    expect(head).toContain('the member has not agreed yet');
    expect(screen.getByTestId('member-notice-request')).toBeTruthy();
  });

  it('says that the member cancelled themselves', async () => {
    await show(viewOf({}, { cancelAtPeriodEnd: true, status: 'cancelling', cancelledBy: 'member', cancelReceivedAt: '2027-01-29T10:00:00.000Z' }));
    expect(screen.getByTestId('member-head').textContent).toContain('Cancelled by the member on ');
  });

  it('shows what needs a look and an open sign-up above the head', async () => {
    await show(viewOf({}, { needsLook: true, needsLookReason: 'discounted', signupOpen: true, status: 'pending' }));
    expect(screen.getByTestId('member-notice-signup').textContent).toBe('A sign-up page is open. Nothing is charged until the member finishes it.');
    expect(screen.getByTestId('member-notice-look').textContent).toBe('A discount applies at the payment service. The member has no access until someone looks.');
    expect(screen.getByTestId('member-chip').textContent).toBe('Sign-up open');
  });

  it('opens the refund on the one period paid online, saying a full refund ends it', async () => {
    const user = userEvent.setup();
    answers['GET /api/v1/payments/attempts/att_2/refund'] = { data: { label: 'Unlimited', provider: 'payments-stripe', test: false, taken: '49.00', currency: 'EUR', refundable: '49.00', paidWith: 'Visa ••4242', refusal: null } };
    await show(viewOf({ periods: [periodOf()] }));
    await user.click(screen.getByTestId('member-more'));
    await user.click(await screen.findByRole('menuitem', { name: 'Refund a period' }));
    expect(await screen.findByTestId('member-refund-ends')).toBeTruthy();
  });

  it('bands a test membership and docks the test panel to someone who may rehearse it', async () => {
    await show(viewOf({ rehearse: ['next-renewal', 'renewal-fails'] }, { mode: 'test' }));
    expect(screen.getByTestId('member-test-band').textContent).toBe('Test membership — sample data only');
    expect(screen.getByTestId('member-test-panel')).toBeTruthy();
    expect(screen.queryByTestId('member-rehearse-live')).toBeNull();
    expect(screen.getAllByText('Test').length).toBeGreaterThan(0);
  });

  it('reads the record, its periods and their lists again after an action, not the panel alone', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    // What the record page and its tabs hold: the member's row, its periods' rows, and another database's.
    client.setQueryData(['data', 'conn_1', 'main.members', { id: 'mem_7' }], { id: 'mem_7' });
    client.setQueryData(['data', 'conn_1', 'main.member_periods', 'linked', 'member', 'mem_7'], []);
    client.setQueryData(['widget-data', 'conn_1', 'main.member_periods'], []);
    client.setQueryData(['data', 'conn_2', 'main.orders', {}], []);
    await show(viewOf(), undefined, client);
    await user.click(screen.getByTestId('member-action-pause'));
    await user.click(screen.getByTestId('member-sheet-pause-submit'));
    await waitFor(() => expect(client.getQueryState(['data', 'conn_1', 'main.member_periods', 'linked', 'member', 'mem_7'])?.isInvalidated).toBe(true));
    expect(client.getQueryState(['data', 'conn_1', 'main.members', { id: 'mem_7' }])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['widget-data', 'conn_1', 'main.member_periods'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['data', 'conn_2', 'main.orders', {}])?.isInvalidated).toBe(false);
  });

  it('says a pause booked ahead pauses from its day, and paused since only once it has begun', async () => {
    await show(viewOf({ actions: ['resume', 'cancel'] }, { status: 'active', pauseFrom: '2027-01-14T10:00:00.000Z' }));
    expect(screen.getByTestId('member-chip').textContent).toBe('Pausing');
    const head = screen.getByTestId('member-head').textContent ?? '';
    expect(head).toMatch(/Pauses from .+\. Nothing is charged until someone resumes\./);
    expect(head).not.toContain('Paused since');
    cleanup();
    await show(viewOf({ actions: ['resume'] }, { status: 'paused', pauseFrom: '2026-12-01T10:00:00.000Z' }));
    expect(screen.getByTestId('member-chip').textContent).toBe('Paused');
    expect(screen.getByTestId('member-head').textContent).toMatch(/^Paused since /);
  });

  it('labels a pay-link membership not yet paid as waiting for its first payment', async () => {
    await show(viewOf({ actions: ['desk-payment'], periods: [periodOf({ state: 'due', attemptId: null })] }, { way: 'link', provider: null, status: 'pending', paidThrough: null, renewsOn: null }));
    expect(screen.getByTestId('member-chip').textContent).toBe('Waiting for the first payment');
    cleanup();
    // A sign-up at the service that was left: closed, as before.
    await show(viewOf({ actions: [] }, { status: 'pending', paidThrough: null, renewsOn: null }));
    expect(screen.getByTestId('member-chip').textContent).toBe('Sign-up closed');
  });

  it('sets each More entry’s icon beside its label, as the other menus do', async () => {
    const user = userEvent.setup();
    await show(viewOf());
    await user.click(screen.getByTestId('member-more'));
    const item = await screen.findByRole('menuitem', { name: 'Cancel now' });
    // The icon has a slot of its own, outside the label's.
    expect(item.querySelector('svg')).toBeTruthy();
    expect([...item.querySelectorAll('span')].some((span) => span.textContent === 'Cancel now' && span.querySelector('svg') === null)).toBe(true);
    expect(item.hasAttribute('data-destructive')).toBe(true);
    expect(screen.getByRole('menuitem', { name: "Move to the plan's new price" }).hasAttribute('data-destructive')).toBe(false);
  });
});

describe('asking a record for its membership', () => {
  it('reads null from the server’s { data: null }, and from an older server’s 404', async () => {
    answers['GET /api/v1/payments/memberships/member'] = { data: null };
    expect(await fetchMemberPanel(RECORD)).toBeNull();
    expect(new URL(calls[0]!.url, 'http://x').searchParams.toString()).toBe('connectionId=conn_1&table=main.members&memberKey=mem_7');
    delete answers['GET /api/v1/payments/memberships/member'];
    expect(await fetchMemberPanel(RECORD)).toBeNull();
  });

  it('hands back the membership when the record has one', async () => {
    answers['GET /api/v1/payments/memberships/member'] = { data: viewOf() };
    expect((await fetchMemberPanel(RECORD))?.plan?.name).toBe('Unlimited');
  });
});
