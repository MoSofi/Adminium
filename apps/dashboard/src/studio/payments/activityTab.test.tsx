// SPDX-License-Identifier: MIT
/**
 * Studio → Payments → Activity, against a pretend server:
 *
 *  1. "Needs a look" says each flag's sentence and offers "Mark as checked",
 *     which needs a note where money may be owed back, sends it, and leaves
 *     the row in place with who checked it;
 *  2. someone who may only see payments reads it all, exports it, and is
 *     offered nothing to act on;
 *  3. the list filters on the server, opens a row's story in a drawer, and
 *     says when there is nothing, nothing that matches, or an error;
 *  4. a webhook that went quiet while the sweep found a payment sends the
 *     person to Setup.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { AppToastProvider } from '../../pages/toasts.js';
import { jsonResponse } from '../../test/fixtures.js';

import { ActivityTab, storyOf } from './ActivityTab.js';
import type { ActivityRow } from './activityApi.js';
import type { ModeView, ServiceView } from './paymentsApi.js';

const NOW = Date.UTC(2026, 9, 20, 10, 2);

function row(patch: Partial<ActivityRow> = {}): ActivityRow {
  return {
    id: 'pat_1',
    kind: 'attempt',
    at: NOW,
    service: 'payments-stripe',
    mode: 'live',
    payable: { kind: 'document', connectionId: null, tableName: null, rowKey: 'doc_42', label: 'INV-0042' },
    amount: '120.00',
    currency: 'EUR',
    state: 'recorded',
    paidWith: 'Visa ••4242',
    way: 'card',
    group: 'paid',
    asked: { amount: '120.00', currency: 'EUR' },
    times: { started: NOW, settled: NOW + 60_000, recorded: NOW + 61_000, updated: NOW + 61_000 },
    refs: { attempt: 'pat_1', checkout: 'cs_live_a1', payment: 'pi_3Q8f', refund: null },
    refundSource: null,
    flag: null,
    check: null,
    refund: null,
    dispute: null,
    ...patch,
  };
}

const NOT_RECORDED = row({ id: 'pat_51', payable: { kind: 'document', connectionId: null, tableName: null, rowKey: 'doc_51', label: 'INV-0051' }, amount: '80.00', asked: { amount: '80.00', currency: 'EUR' }, state: 'record_refused', flag: { code: 'paid-not-recorded', reason: 'ALREADY_PAID', message: 'This invoice is paid.' } });
const DIFFERS = row({ id: 'pat_50', payable: { kind: 'document', connectionId: null, tableName: null, rowKey: 'doc_50', label: 'INV-0050' }, amount: '100.00', state: 'record_refused', flag: { code: 'amount-differs', reason: 'AMOUNT_DIFFERS', message: 'x' } });
const AT_STRIPE = row({ id: 'prf_1', kind: 'refund', amount: '20.00', asked: { amount: '20.00', currency: 'EUR' }, state: 'succeeded', group: 'refunded', refundSource: 'provider', flag: { code: 'refunded-at-provider', reason: null, message: null } });

function mode(over: Partial<ModeView> = {}): ModeView {
  return { fields: [], check: null, accountId: null, webhookUrl: null, firstEventAt: null, firstPaymentAt: null, ...over };
}

const STRIPE: ServiceView = { key: 'payments-stripe', name: 'Card payments', description: { key: 'x', fallback: 'x' }, status: 'enabled', loaded: true, hasPaths: true, path: null, stopped: false, liveOn: true, test: mode(), live: mode(), checklist: [] } as unknown as ServiceView;

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function stub(answers: { open?: ActivityRow[]; list?: ActivityRow[] | 'error'; count?: number; mayRefund?: boolean; more?: Record<string, unknown> } = {}): Call[] {
  const calls: Call[] = [];
  let open = answers.open ?? [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown) });
      if (url === '/api/v1/bootstrap' && answers.mayRefund === true) return Promise.resolve(jsonResponse(200, { data: { roles: [], systemActions: ['payments.view', 'payments.manage', 'payments.refund'] } }));
      const extra = Object.entries(answers.more ?? {}).find(([path]) => url === path);
      // One the server wrote down needs no look any more.
      if (extra !== undefined && JSON.stringify(extra[1]).includes('"state":"recorded"')) open = open.filter((one) => !url.includes(one.id));
      if (extra !== undefined) return Promise.resolve(extra[1] instanceof Response ? extra[1].clone() : jsonResponse(200, extra[1]));
      if (url === '/api/v1/payments/activity/count') return Promise.resolve(jsonResponse(200, { data: { open: answers.count ?? open.length } }));
      if (url === '/api/v1/payments/activity?open=1') return Promise.resolve(jsonResponse(200, { data: { rows: open, more: false, next: null } }));
      if (url.startsWith('/api/v1/payments/activity/attempts/') && method === 'POST') {
        open = open.filter((one) => !url.includes(one.id));
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.startsWith('/api/v1/payments/activity.csv')) return Promise.resolve(new Response('when\r\n', { status: 200, headers: { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename="payments-activity.csv"' } }));
      if (url.startsWith('/api/v1/payments/activity')) {
        if (answers.list === 'error') return Promise.resolve(jsonResponse(500, { error: { code: 'INTERNAL', message: 'down' } }));
        const filtered = url.includes('state=failed') ? [] : (answers.list ?? []);
        return Promise.resolve(jsonResponse(200, { data: { rows: filtered, more: false, next: null } }));
      }
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'not stubbed' } }));
    }),
  );
  return calls;
}

function show(props: { canManage?: boolean; services?: ServiceView[]; onOpenSetup?: () => void } = {}) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <AppToastProvider>
        <ActivityTab services={props.services ?? [STRIPE]} canManage={props.canManage ?? true} onOpenSetup={props.onOpenSetup ?? (() => undefined)} />
      </AppToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const textOf = (element: Element | null): string => element?.textContent ?? '';

describe('ActivityTab', () => {
  beforeAll(installTestI18n);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  afterAll(() => vi.unstubAllGlobals());

  it('says how much of a refund is owed, and why the service did not make it', async () => {
    const flag = { code: 'refund-owed' as const, reason: 'REFUND_OWED', message: 'x' };
    stub({ open: [row({ id: 'pat_60', flag: { ...flag, owed: '15.00', said: 'Try again from 2026-12-31.' } }), row({ id: 'pat_61', flag: { ...flag, owed: '20.00' } }), row({ id: 'pat_62', flag })], list: [] });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(screen.getByTestId('activity-needs-look-count'))).toBe('3'));
    expect(textOf(card)).toContain('Refund owed: €15.00 of €120.00 for INV-0042. The payment service did not pay it out. Refund it again later, or pay it another way and mark it as checked. The payment service said: “Try again from 2026-12-31.”');
    expect(textOf(card)).toContain('Refund owed: €20.00 of €120.00 for INV-0042.');
    expect(textOf(card).match(/The payment service said/g)).toHaveLength(1);
    expect(textOf(card)).toContain('Refund owed: INV-0042 · €120.00 was cancelled, and its refund did not start by itself.');
  });

  it('says why a refund was not sent that the app’s own limit kept back, and what can still go back', async () => {
    const flag = { code: 'refund-owed' as const, reason: 'REFUND_OWED', message: 'x', owed: '120.00' };
    stub({ open: [row({ id: 'pat_65', flag: { ...flag, limit: { paid: '120.00', gone: '20.00', fits: '100.00' } } }), row({ id: 'pat_66', flag: { ...flag, limit: { paid: '120.00', gone: '120.00', fits: '0.00' } } })], list: [] });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('Refund owed: €120.00 for INV-0042. It was not sent: €120.00 was paid online, and €20.00 of it went back already, by hand or another way. At most €100.00 can still go back. Refund that, or mark it as checked.'));
    expect(textOf(card)).toContain('Refund owed? €120.00 for INV-0042 was not sent: €120.00 was paid online, and €120.00 of it went back already, by hand or another way. Nothing more can go back. Look whether the customer has the money, and mark it as checked.');
  });

  it('sends a person to the payment service first where a refund never got an answer', async () => {
    const flag = { code: 'refund-owed' as const, reason: 'REFUND_OWED', message: 'x', owed: '40.00', unanswered: true };
    stub({ open: [row({ id: 'pat_65', flag, refund: { refundable: '120.00', refusal: null } })], list: [], mayRefund: true });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('Refund owed? €40.00 for INV-0042 was asked of Stripe, and no answer came. It may have been made. Look there first: if the customer has the money, mark it as checked. If not, refund it.'));
    expect(within(card).getAllByRole('button', { name: /^Refund/ })).toHaveLength(1);
  });

  it('asks whether a payment is written down by hand already where its answer came after somebody had marked it as checked', async () => {
    stub({ open: [{ ...NOT_RECORDED, flag: { code: 'paid-not-recorded', reason: 'CHECKED_BEFORE', message: 'x' } }], list: [] });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('The answer came after somebody had marked it as checked. Look whether it was recorded by hand then. If it was, mark this as checked. If not, record it by hand first.'));
  });

  it('never says that nothing was taken where a card reader charge got no answer, and asks what was found', async () => {
    const flag = { code: 'reader-unanswered' as const, reason: 'READER_NO_ANSWER', message: 'x' };
    const left = row({ id: 'pat_68', state: 'failed', group: 'failed', flag, refund: null });
    const calls = stub({ open: [left], list: [left], mayRefund: true });
    const user = show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('No answer: €120.00 for INV-0042 was sent to a card reader, and Stripe never answered. The card may have been charged. Look there first. If it was charged, record the payment by hand. Then mark this as checked.'));
    expect(within(card).queryByRole('button', { name: /^Refund/ })).toBeNull();
    expect(storyOf(left, [], 'en-US').map((step) => step.text)).toEqual(['Started', 'Stripe never answered', 'The card may have been charged']);
    expect(screen.queryByText('Did not go through', { selector: 'span' })).toBeNull();
    // Whoever looked says what they found.
    await user.click(within(card).getByRole('button', { name: /Mark as checked/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Mark as checked/ }));
    expect(calls.filter((call) => call.method === 'POST')).toEqual([]);
  });

  it('says that nothing was sent yet where the payment service could not be asked, with the same press', async () => {
    const flag = { code: 'refund-owed' as const, reason: 'REFUND_OWED', message: 'x', owed: '40.00', unanswered: true, unsent: true };
    stub({ open: [row({ id: 'pat_66', flag, refund: { refundable: '120.00', refusal: null } })], list: [], mayRefund: true });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('Refund owed? €40.00 for INV-0042 was not sent yet: Stripe could not be asked. Check there that nobody gave it back by hand, then refund it. If the customer has the money, mark it as checked.'));
    expect(within(card).getAllByRole('button', { name: /^Refund/ })).toHaveLength(1);
  });

  it('asks a person to look where a cancelled record changed since or is gone, with the refund to start', async () => {
    const refund = { refundable: '120.00', refusal: null };
    const flag = { code: 'refund-owed' as const, reason: 'REFUND_OWED', message: 'x', look: true };
    stub({ open: [row({ id: 'pat_63', flag, refund }), row({ id: 'pat_64', flag: { ...flag, owed: '20.00' }, refund })], list: [], mayRefund: true });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    const look = (sum: string) => `Refund owed? INV-0042 · ${sum} was cancelled, and has changed since or is gone. Nothing was sent back. Look whether it is still owed: give it back, or mark it as checked.`;
    await waitFor(() => expect(textOf(card)).toContain(look('€120.00')));
    expect(textOf(card)).toContain(look('€20.00'));
    expect(within(card).getAllByRole('button', { name: /^Refund/ })).toHaveLength(2);
  });

  it('says each flag in its own words, with the count', async () => {
    stub({ open: [NOT_RECORDED, DIFFERS, { ...AT_STRIPE, payable: null }], list: [row()] });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(screen.getByTestId('activity-needs-look-count'))).toBe('3'));
    expect(textOf(card)).toContain('Paid at Stripe, not recorded: INV-0051 · €80.00. The invoice was already paid in full.');
    expect(textOf(card)).toContain('Paid, but the amount differs: Stripe took €100.00, the invoice was for €120.00.');
    expect(textOf(card)).toContain('Refunded in the Stripe dashboard: €20.00. Recorded.');
    expect(within(card).getAllByRole('button', { name: 'Mark as checked' })).toHaveLength(3);
  });

  it('says why the record did not follow a refund, by what went wrong', async () => {
    const refund = (id: string, reason: string) => ({ ...AT_STRIPE, id, refundSource: 'staff' as const, flag: { code: 'refund-record' as const, reason, message: null } });
    stub({ open: [refund('rfd_1', 'NOT_WRITTEN'), refund('rfd_2', 'RECORD_GONE'), refund('rfd_3', 'MORE_THAN_PAID'), refund('rfd_4', 'CURRENCY_DIFFERS'), refund('rfd_5', 'OVER_LIMIT')], list: [] });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(screen.getByTestId('activity-needs-look-count'))).toBe('5'));
    expect(textOf(card)).toContain('Refunded €20.00. With what was given back before, that is more than INV-0042 allows. The refund is written down. Look whether the customer got money back twice.');
    expect(textOf(card)).toContain('Refunded €20.00, but it could not be written to INV-0042 yet. It is tried again by itself.');
    expect(textOf(card)).toContain('Refunded €20.00, but the payment it refunds is no longer in INV-0042. Nothing was written.');
    expect(textOf(card)).toContain('Refunds on INV-0042 now stand above what was paid. The record shows what was paid as refunded, and no more.');
    expect(textOf(card)).toContain('Refunded €20.00 at Stripe, in another currency than INV-0042 was paid in. Nothing was written to the record.');
  });

  it('asks for a note before marking money that may be owed back as checked, then keeps the row with who checked it', async () => {
    const calls = stub({ open: [NOT_RECORDED], list: [] });
    const user = show();
    await user.click(await screen.findByRole('button', { name: 'Mark as checked' }));
    const dialog = await screen.findByRole('dialog');
    expect(textOf(dialog)).toContain('Paid at Stripe, not recorded: INV-0051');
    expect(within(dialog).getByText('Note (required)')).toBeTruthy();
    await user.click(screen.getByTestId('activity-check-save'));
    expect(await within(dialog).findByText('Say what you checked.')).toBeTruthy();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    await user.type(screen.getByTestId('activity-check-note'), 'Refunded by bank transfer.');
    await user.click(screen.getByTestId('activity-check-save'));
    await waitFor(() => expect(calls.find((call) => call.method === 'POST')?.url).toBe('/api/v1/payments/activity/attempts/pat_51/check'));
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ note: 'Refunded by bank transfer.' });
    const checked = await screen.findByTestId('activity-checked-pat_51');
    expect(textOf(checked)).toBe('Checked by you · Refunded by bank transfer.');
    await waitFor(() => expect(document.activeElement).toBe(checked));
    expect(await screen.findByText('Marked as checked')).toBeTruthy();
  });

  const CHANGED = row({ id: 'pat_70', payable: { kind: 'profile', connectionId: 'c', tableName: 'periods', rowKey: '7', label: 'Monthly' }, amount: '30.00', asked: { amount: '30.00', currency: 'EUR' }, state: 'record_refused', recordable: true, flag: { code: 'amount-differs', reason: 'CURRENCY_DIFFERS', message: 'x' } });

  it('records a payment taken before the currency of its app was changed, with one press', async () => {
    const calls = stub({ open: [CHANGED], list: [], more: { '/api/v1/payments/activity/attempts/pat_70/record': { data: { state: 'recorded', reason: null } } } });
    const user = show();
    const flag = await screen.findByTestId('activity-flag-pat_70');
    expect(textOf(flag)).toContain('Paid, not recorded: Stripe took €30.00 on Monthly, and the currency of its app was changed meanwhile. Record it, or refund it.');
    await user.dblClick(within(flag).getByRole('button', { name: 'Record it' }));
    expect(await screen.findByText('Recorded: €30.00 on Monthly.')).toBeTruthy();
    expect(calls.filter((call) => call.method === 'POST').map((call) => call.url)).toEqual(['/api/v1/payments/activity/attempts/pat_70/record']);
    // The list and the count are asked for again.
    await waitFor(() => expect(calls.filter((call) => call.url === '/api/v1/payments/activity?open=1').length).toBeGreaterThan(1));
  });

  it('says what came of a press that did not record it', async () => {
    const conflict = (reason: string) => new Response(JSON.stringify({ error: { code: 'CONFLICT', message: 'x', details: { reason } } }), { status: 409, headers: { 'content-type': 'application/json' } });
    const answers: [unknown, string][] = [
      [{ data: { state: 'refused', reason: 'ALREADY_PAID' } }, 'Not recorded: €30.00 on Monthly. The row now says why.'],
      [{ data: { state: 'waits', reason: null } }, 'The record could not be written just now. Adminium tries it again by itself.'],
      [conflict('NOT_OPEN'), 'Somebody has recorded this payment or looked after it already.'],
      [conflict('BUSY'), 'Another payment for Monthly is on its way. Try again once it is through.'],
    ];
    for (const [answer, said] of answers) {
      stub({ open: [CHANGED], list: [], more: { '/api/v1/payments/activity/attempts/pat_70/record': answer } });
      const user = show();
      await user.click(await screen.findByTestId('activity-record-pat_70'));
      expect(await screen.findByText(said)).toBeTruthy();
      cleanup();
    }
  });

  it('offers no recording to who may only see payments, nor where the service took another currency than was asked', async () => {
    stub({ open: [CHANGED, { ...CHANGED, id: 'pat_71', recordable: false, asked: { amount: '30.00', currency: 'USD' } }, { ...CHANGED, id: 'pat_72', recordable: false }], list: [] });
    show();
    expect(textOf(await screen.findByTestId('activity-flag-pat_71'))).toContain('Paid, but in another currency: Stripe took €30.00, Monthly asked for $30.00.');
    expect(textOf(screen.getByTestId('activity-flag-pat_72'))).toContain('Paid, not recorded: Stripe took €30.00 on Monthly, and the currency of its app was changed meanwhile.');
    expect(screen.getAllByRole('button', { name: 'Record it' })).toHaveLength(1);
    cleanup();
    stub({ open: [CHANGED, row({ id: 'pat_73', payable: CHANGED.payable, flag: { code: 'other-currency', reason: 'OTHER_CURRENCY', message: 'x' } })], list: [] });
    show({ canManage: false });
    expect(textOf(await screen.findByTestId('activity-flag-pat_73'))).toContain('Recorded in another currency: Monthly · €120.00. Its app may add it to money in the currency it uses now.');
    expect(screen.queryByRole('button', { name: 'Record it' })).toBeNull();
  });

  it('shows who checked a flag before, by name', async () => {
    stub({ open: [], list: [] });
    show();
    expect(await screen.findByTestId('activity-nothing-needs-look')).toBeTruthy();
    cleanup();
    stub({ open: [{ ...AT_STRIPE, check: { at: NOW, by: 'usr_1', byName: 'Mara Lind', note: 'Matches the refund Lena asked for by email.' } }] });
    show();
    expect(textOf(await screen.findByTestId('activity-checked-prf_1'))).toBe('Checked by Mara Lind · Matches the refund Lena asked for by email.');
  });

  it('offers a refund on a flag where money may be owed back, only to whoever may refund, through the two-step refund', async () => {
    const refundable = { ...NOT_RECORDED, refund: { refundable: '80.00', refusal: null } };
    stub({ open: [refundable, { ...DIFFERS, refund: { refundable: '100.00', refusal: null } }], list: [] });
    show();
    await screen.findByText(/Paid at Stripe, not recorded/);
    expect(screen.queryByRole('button', { name: /^Refund/ })).toBeNull();
    cleanup();
    const calls = stub({
      open: [refundable, { ...DIFFERS, refund: { refundable: '100.00', refusal: null } }, { ...AT_STRIPE }],
      list: [],
      mayRefund: true,
      more: {
        '/api/v1/payments/attempts/pat_51/refund': { data: { label: 'INV-0051', provider: 'payments-stripe', test: false, taken: '80.00', currency: 'EUR', refundable: '80.00', paidWith: 'Visa ••4242', refusal: null } },
        '/api/v1/payments/refunds': { data: { refund: { id: 'rf_9', attemptId: 'pat_51', amount: '80.00', currency: 'EUR', state: 'pending', source: 'staff', failureMessage: null, createdAt: NOW, settledAt: null }, fresh: true } },
      },
    });
    const user = show();
    await user.click(await screen.findByRole('button', { name: 'Refund €80.00' }));
    expect(screen.getAllByRole('button', { name: 'Refund' })).toHaveLength(1);
    const dialog = await screen.findByRole('dialog', { name: /Refund a payment/ });
    expect(await within(dialog).findByText('Up to €80.00 can be refunded')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    const confirm = await screen.findByRole('dialog', { name: /Refund €80\.00 to Visa ••4242\?/ });
    await user.click(within(confirm).getByRole('button', { name: 'Refund' }));
    expect(await screen.findByText('Refund of €80.00 requested.')).toBeTruthy();
    expect(calls.find((call) => call.url === '/api/v1/payments/refunds')?.body).toMatchObject({ attemptId: 'pat_51', amount: '80.00', reason: 'requested_by_customer' });
  });

  it('says plainly that the payment service is not there, and has nothing to press then', async () => {
    const owes = row({ id: 'pat_67', lookAt: NOW, flag: { code: 'refund-owed', reason: null, message: 'Owed.', owed: '20.00', unanswered: true, unsent: true }, refund: { refundable: '120.00', refusal: null } });
    const preview = { label: 'INV-0042', provider: 'payments-stripe', test: false, taken: '120.00', currency: 'EUR', refundable: '120.00', paidWith: 'Visa ••4242', refusal: { code: 'SERVICE_AWAY', message: 'x' }, seen: '120.00', owed: '20.00', given: null };
    stub({ open: [owes], list: [], mayRefund: true, more: { '/api/v1/payments/attempts/pat_67/refund?owed=1': { data: preview } } as never });
    const user = show();
    await user.click(await screen.findByRole('button', { name: /^Refund/ }));
    const dialog = await screen.findByRole('dialog', { name: /Refund a payment/ });
    expect(await within(dialog).findByText('The payment service cannot be asked now: its add-on is switched off or not loaded yet. Nothing was sent. Try again once it is there.')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('starts a refund that is owed with the sum owed, and says when somebody gave it already', async () => {
    const owes = row({ id: 'pat_52', lookAt: NOW, flag: { code: 'refund-owed', reason: null, message: 'Owed.', owed: '20.00' }, refund: { refundable: '120.00', refusal: null } });
    const preview = { label: 'INV-0042', provider: 'payments-stripe', test: false, taken: '120.00', currency: 'EUR', refundable: '120.00', paidWith: 'Visa ••4242', refusal: null, seen: '120.00', owed: '20.00', given: null };
    const given = { ...preview, refundable: '100.00', seen: '100.00', owed: null, refusal: { code: 'OWED_GIVEN', message: 'x' }, given: { id: 'rf_8', attemptId: 'pat_52', amount: '20.00', currency: 'EUR', state: 'succeeded', source: 'staff', failureMessage: null, createdAt: NOW, settledAt: NOW } };
    const more: Record<string, unknown> = {
      '/api/v1/payments/attempts/pat_52/refund?owed=1': { data: preview },
      '/api/v1/payments/refunds': new Response(JSON.stringify({ error: { code: 'CONFLICT', message: 'x', requestId: 'req_1', details: { reason: 'OWED_GIVEN' } } }), { status: 409, headers: { 'content-type': 'application/json' } }),
    };
    const calls = stub({ open: [owes], list: [], mayRefund: true, more: more as never });
    const user = show();
    await user.click(await screen.findByRole('button', { name: /^Refund/ }));
    const dialog = await screen.findByRole('dialog', { name: /Refund a payment/ });
    await waitFor(() => expect((within(dialog).getByLabelText('Amount', { selector: 'input' }) as HTMLInputElement).value).toBe('20.00'));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    // Somebody else gives it while the question is open.
    more['/api/v1/payments/attempts/pat_52/refund?owed=1'] = { data: given };
    await user.click(within(await screen.findByRole('dialog', { name: /Refund €20\.00/ })).getByRole('button', { name: 'Refund' }));
    const told = await screen.findByRole('dialog', { name: /Refund a payment/ });
    await waitFor(() => expect(textOf(told)).toContain('This refund was given already, or is on its way. Nothing more is owed.'));
    expect(calls.find((call) => call.url === '/api/v1/payments/refunds')?.body).toMatchObject({ amount: '20.00', seen: '120.00', owed: true });
    expect(within(told).queryByRole('button', { name: 'Continue' })?.getAttribute('aria-disabled') ?? 'true').toBe('true');
  });

  it('says what is owed back and was not paid online, with no refund to start for that alone', async () => {
    const refund = { refundable: '70.00', refusal: null };
    const alone = row({ id: 'pat_61', lookAt: NOW, flag: { code: 'refund-owed', reason: null, message: 'x', byHand: '80.00' }, refund });
    const both = row({ id: 'pat_62', lookAt: NOW, flag: { code: 'refund-owed', reason: null, message: 'x', owed: '50.00', byHand: '30.00' }, refund });
    stub({ open: [alone, both], list: [], mayRefund: true });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    const byHand = (sum: string) => `Refund owed: €${sum} for INV-0042 was not paid online. Give it back by hand, and mark it as checked.`;
    await waitFor(() => expect(textOf(card)).toContain(byHand('80.00')));
    expect(textOf(card)).toContain('Refund owed: €50.00 of €120.00 for INV-0042.');
    expect(textOf(card)).toContain(byHand('30.00'));
    expect(within(card).getAllByRole('button', { name: /^Refund/ })).toHaveLength(1);
  });

  it('says a disputed payment needs answering in the service, in the list, the flag and its story', async () => {
    const disputed = row({ id: 'pat_33', group: 'disputed', flag: { code: 'disputed', reason: null, message: null }, refund: { refundable: '120.00', refusal: { code: 'DISPUTED', message: 'x' } }, dispute: { state: 'open', at: NOW + 3_600_000, closedAt: null } });
    stub({ open: [disputed], list: [disputed], mayRefund: true });
    const user = show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('Disputed: INV-0042 · €120.00. Answer it in the Stripe dashboard.'));
    // Refunds wait for the dispute: no refund here, and "Mark as checked" needs no note.
    expect(within(card).queryByRole('button', { name: /^Refund/ })).toBeNull();
    const table = await screen.findByTestId('activity-table');
    expect(textOf(table)).toContain('Disputed');
    await user.click(within(table).getByRole('button', { name: /INV-0042/ }));
    const drawer = await screen.findByTestId('activity-drawer');
    expect(textOf(drawer)).toContain('Dispute opened by the card holder');
    expect(textOf(drawer)).toContain('Answer it in the Stripe dashboard');
  });

  it('shows a refund owed beside its dispute: the sum, the day, and not to pay it another way', async () => {
    const of = (id: string, more: Record<string, unknown>) => row({ id, group: 'disputed', flag: { code: 'disputed', reason: null, message: null, ...more } as never, refund: { refundable: '120.00', refusal: { code: 'DISPUTED', message: 'x' } }, dispute: { state: 'open', at: NOW, closedAt: null } });
    const decided = row({ id: 'pat_43', flag: { code: 'refund-owed', reason: 'REFUND_OWED', message: 'x', owed: '15.00', waits: true } });
    stub({ open: [of('pat_40', { owed: '15.00', waits: true, due: Date.UTC(2026, 11, 31, 12) }), of('pat_41', { owed: '16.00', waits: true }), of('pat_42', { owed: '17.00' }), decided], list: [], mayRefund: true });
    show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(screen.getByTestId('activity-needs-look-count'))).toBe('4'));
    const text = textOf(card);
    expect(text.match(/Disputed: INV-0042 · €120.00\. Answer it in the Stripe dashboard\./g)).toHaveLength(3);
    expect(text).toMatch(/Refund owed: €15\.00 by [^.]*31[^.]*\. Do not pay it another way: if the dispute is won, Adminium sends the money by itself\./);
    expect(text).toContain('Refund owed: €16.00. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.');
    expect(text).toContain('Refund owed: €17.00. Do not pay it another way while the dispute is open.');
    expect(text).toContain('The dispute is decided, and Adminium asks the payment service for it by itself.');
    expect(text).not.toContain('or pay it another way');
  });

  it('dates a dispute by when it opened, and says a lost one went back to the customer', async () => {
    const opened = NOW + 18 * 60_000;
    const stampOf = (at: number) => new Intl.DateTimeFormat('en-US-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
    const disputed = row({ id: 'pat_34', group: 'disputed', lookAt: opened, flag: { code: 'disputed', reason: null, message: null }, dispute: { state: 'open', at: opened, closedAt: null, outcome: null } });
    const lost = row({ id: 'prf_9', kind: 'refund', at: opened + 60_000, lookAt: opened + 60_000, state: 'succeeded', group: 'refunded', refundSource: 'dispute', flag: { code: 'dispute-lost', reason: null, message: null } });
    stub({ open: [disputed, lost], list: [lost, row({ id: 'pat_35', dispute: { state: 'closed', at: opened, closedAt: opened + 60_000, outcome: 'lost' } })] });
    const user = show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('Dispute lost: €120.00 went back to the customer on INV-0042. Recorded as a refund.'));
    expect(textOf(screen.getByTestId('activity-flag-pat_34'))).toContain(stampOf(opened));
    expect(textOf(screen.getByTestId('activity-flag-pat_34'))).not.toContain(stampOf(NOW));
    const table = await screen.findByTestId('activity-table');
    await user.click(within(table).getAllByRole('button', { name: /INV-0042/ })[1]!);
    expect(textOf(await screen.findByTestId('activity-drawer'))).toContain('The dispute was lost: the money went back to the customer.');
  });

  it('lets someone who may only see payments read and export, with nothing to act on', async () => {
    const calls = stub({ open: [NOT_RECORDED], list: [row()] });
    const user = show({ canManage: false });
    expect(textOf(await screen.findByTestId('activity-view-only'))).toBe('You can view payments. Ask someone who manages payments to act.');
    await screen.findByText(/Paid at Stripe, not recorded/);
    expect(screen.queryByRole('button', { name: 'Mark as checked' })).toBeNull();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    await user.click(screen.getByTestId('activity-export'));
    expect(await screen.findByText('Downloaded payments-activity.csv')).toBeTruthy();
    expect(calls.some((call) => call.url === '/api/v1/payments/activity.csv')).toBe(true);
  });

  it('lists every payment, filters on the server, and opens one row’s story', async () => {
    const calls = stub({ open: [], list: [row()] });
    const user = show();
    const table = await screen.findByTestId('activity-table');
    expect(textOf(table)).toContain('INV-0042');
    expect(textOf(table)).toContain('Visa ••4242 · Stripe');
    expect(textOf(table)).toContain('€120.00');
    expect(textOf(table)).toContain('Paid');
    await user.click(within(table).getByRole('button', { name: /INV-0042/ }));
    const drawer = await screen.findByTestId('activity-drawer');
    expect(textOf(drawer)).toContain('Started');
    expect(textOf(drawer)).toContain('Stripe says paid');
    expect(textOf(drawer)).toContain('Recorded');
    expect(textOf(drawer)).toContain('pi_3Q8f');
    expect(within(drawer).getByRole('button', { name: 'Copy Stripe payment id' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.selectOptions(screen.getByTestId('activity-filter-state'), 'failed');
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/payments/activity?state=failed')).toBe(true));
    expect(await screen.findByText('No payments match these filters.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByTestId('activity-table')).toBeTruthy();
  });

  it('names PayPal once where the way and the service are both PayPal, in the list, a flag and the drawer', async () => {
    const paypal = row({ id: 'pat_60', service: 'payments-paypal', paidWith: 'PayPal', way: 'paypal', currency: 'USD', amount: '25.00', asked: { amount: '25.00', currency: 'USD' } });
    const refunded = row({ ...AT_STRIPE, id: 'prf_60', service: 'payments-paypal', paidWith: 'PayPal', way: 'paypal', currency: 'USD', amount: '10.00', asked: { amount: '10.00', currency: 'USD' } });
    stub({ open: [refunded], list: [paypal] });
    const user = show();
    const card = await screen.findByTestId('activity-needs-look');
    await waitFor(() => expect(textOf(card)).toContain('INV-0042 · PayPal · Live'));
    expect(textOf(card)).not.toContain('PayPal · PayPal');
    const table = await screen.findByTestId('activity-table');
    expect(textOf(table)).toContain('PayPal');
    expect(textOf(table)).not.toContain('PayPal · PayPal');
    await user.click(within(table).getByRole('button', { name: /INV-0042/ }));
    expect(textOf(await screen.findByTestId('activity-drawer'))).toContain('PayPal says paid');
  });

  it('tells a lost dispute’s money as returned to the customer in its story', async () => {
    const lost = row({ id: 'prf_70', kind: 'refund', amount: '120.00', state: 'succeeded', group: 'refunded', refundSource: 'dispute' });
    stub({ open: [], list: [lost] });
    const user = show();
    const table = await screen.findByTestId('activity-table');
    await user.click(within(table).getByRole('button', { name: /INV-0042/ }));
    const drawer = await screen.findByTestId('activity-drawer');
    expect(textOf(drawer)).toContain('Dispute lost — €120.00 returned to the customer');
    expect(textOf(drawer)).not.toContain('Refund of €120.00 started');
  });

  it('says when there are no payments yet, and when they could not be loaded', async () => {
    stub({ open: [], list: [] });
    show();
    expect(textOf(await screen.findByTestId('activity-empty'))).toContain('No payments yet.');
    cleanup();
    stub({ open: [], list: 'error' });
    show();
    const failed = await screen.findByTestId('activity-load-error');
    expect(textOf(failed)).toContain('Could not load payments');
    expect(within(failed).getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('sends the person to Setup when a webhook went quiet and the sweep found a payment', async () => {
    stub({ open: [], list: [] });
    const onOpenSetup = vi.fn();
    const quiet = { ...STRIPE, live: mode({ health: { lastEventAt: Date.now() - 6 * 3_600_000, lastBadAt: null, badThisHour: 0, caughtAt: Date.now() - 60_000, slowed: false } }) };
    const user = show({ services: [quiet], onOpenSetup });
    const item = await screen.findByTestId('activity-silent-payments-stripe:live');
    expect(textOf(item)).toContain('No webhook from Stripe for 6 hours. Adminium found a payment by checking Stripe.');
    await user.click(within(item).getByRole('button', { name: 'Open setup' }));
    expect(onOpenSetup).toHaveBeenCalled();
  });
});
