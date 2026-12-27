// SPDX-License-Identifier: MIT
/**
 * The customer's pay page, state by state, against a pretend server: what it
 * shows, what it never shows, one h1 on every state, the polite region, focus
 * after a press, the language menu's keys, and the bank card's copy buttons.
 */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import type { PayPage } from './api.js';
import { BACK_AFTER_MS, monogram, PayApp, RECEIPT_POLL_MS } from './PayApp.js';
import { initPayWords } from './words.js';

const SHOP = { name: 'Crumb & Co.', email: 'hello@crumbandco.de', phone: '+49 30 1234567', hasLogo: false };
const PAYABLE = { label: 'INV-0042', currency: 'EUR', due: '120.00', total: '120.00', alreadyPaid: null, dueDate: '2026-11-02', lines: null };
const BANK = {
  source: 'manual',
  method: 'bank-transfer',
  label: null,
  details: { accounts: [{ currency: 'EUR', holder: 'Crumb & Co. GmbH', iban: 'DE89370400440532013000', bic: 'COBADEFFXXX' }] },
};

function pageOf(patch: Partial<PayPage>): PayPage {
  return { state: 'ready', test: false, shop: SHOP, payable: PAYABLE, ways: [{ source: 'payments-stripe', method: 'card', label: null, details: null }, BANK], processing: null, attempt: null, ...patch };
}

let answers: Record<string, unknown>;

function answer(url: string): Response {
  const body = Object.entries(answers).find(([path]) => url.endsWith(path))?.[1];
  if (body === undefined) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

async function show(route: Parameters<typeof PayApp>[0]['route'], locale: 'en_US' | 'ar_EG' = 'en_US'): Promise<void> {
  const { i18n } = await initPayWords([locale.replace('_', '-')]);
  const wrap = (node: ReactNode): ReactNode => <I18nProvider i18n={i18n}>{node}</I18nProvider>;
  await act(async () => {
    render(wrap(<PayApp route={route} />));
  });
}

const TOKEN = 'AAAAAAAAAAAAAAAAAAAAAA';

beforeEach(() => {
  answers = {};
  vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(String(url))));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('dir');
});

describe('the pay page', () => {
  it('shows the shop, what is due and when, and the ways to pay, never the customer', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({});
    await show({ kind: 'link', token: TOKEN });
    expect(await screen.findByRole('heading', { level: 1, name: 'INV-0042' })).toBeTruthy();
    expect(screen.getByText('Amount due')).toBeTruthy();
    expect(screen.getByText('€120.00')).toBeTruthy();
    expect(screen.getByText(/^Due /)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pay by card and other ways/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pay by bank transfer/ })).toBeTruthy();
    expect(screen.getByText("You'll pay on the Stripe page. This shop never sees your card.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/adminium/i);
    expect(document.title).toBe('Pay INV-0042');
  });

  it('says how much of the total is already paid, in one sentence', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({ payable: { ...PAYABLE, due: '70.00', alreadyPaid: '50.00' } });
    await show({ kind: 'link', token: TOKEN });
    expect(await screen.findByText('€50.00 of €120.00 is already paid.')).toBeTruthy();
    expect(screen.getByText('€70.00')).toBeTruthy();
  });

  it('shows a dead link nothing of what it was for, with one h1 and the shop’s contact', async () => {
    for (const state of ['unknown', 'expired'] as const) {
      answers[`/pay/api/${TOKEN}`] = pageOf({ state, payable: null, ways: [] });
      await show({ kind: 'link', token: TOKEN });
      const heading = await screen.findByRole('heading', { level: 1 });
      expect(heading.textContent).toBe(state === 'expired' ? 'This pay link has expired.' : "This link doesn't work.");
      expect(screen.queryByText('INV-0042')).toBeNull();
      expect(screen.getAllByRole('link', { name: 'hello@crumbandco.de' }).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: /Pay by/ })).toBeNull();
      cleanup();
    }
  });

  it('keeps only the bank transfer when the link is locked for the hour', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({ state: 'locked', ways: [BANK] });
    await show({ kind: 'link', token: TOKEN });
    expect(await screen.findByText('Too many payment tries on this link.')).toBeTruthy();
    expect(screen.getByText('Please try again in an hour, or pay by bank transfer.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /card/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Pay by bank transfer/ })).toBeTruthy();
  });

  it('opens the bank details with copy buttons, moves focus to them, and goes back', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    answers[`/pay/api/${TOKEN}`] = pageOf({});
    await show({ kind: 'link', token: TOKEN });
    await user.click(await screen.findByRole('button', { name: /Pay by bank transfer/ }));
    const card = screen.getByRole('heading', { name: 'Bank transfer' });
    await waitFor(() => expect(document.activeElement).toBe(card));
    expect(screen.getByText('DE89 3704 0044 0532 0130 00')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copy IBAN' }));
    expect(writeText).toHaveBeenCalledWith('DE89370400440532013000');
    expect(await screen.findByText('IBAN copied.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copy Amount' }));
    expect(writeText).toHaveBeenLastCalledWith('120.00');
    await user.click(screen.getByRole('button', { name: /Other ways to pay/ }));
    expect(await screen.findByRole('button', { name: /Pay by card and other ways/ })).toBeTruthy();
  });

  it('thanks the customer on the way back, with the receipt line only when a receipt went out', async () => {
    for (const receiptSent of [true, false]) {
      answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], attempt: { provider: 'payments-stripe', amount: '120.00', currency: 'EUR', at: Date.UTC(2026, 9, 20), receiptSent } });
      await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
      expect(await screen.findByText('Thank you. Your payment of €120.00 arrived.')).toBeTruthy();
      expect(screen.getByText('Paid')).toBeTruthy();
      expect(screen.queryByText('A receipt is on its way to your email.') !== null).toBe(receiptSent);
      expect(screen.queryByText('Ask Crumb & Co. if you need a receipt.') !== null).toBe(!receiptSent);
      expect(screen.queryByText(/Download/)).toBeNull();
      cleanup();
    }
  });

  it('says what arrived in the currency it was paid in, when the record is no longer shown', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', payable: null, ways: [], attempt: { provider: 'payments-stripe', amount: '189.00', currency: 'USD', at: Date.UTC(2026, 9, 20), receiptSent: true } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect(await screen.findByText('Thank you. Your payment of $189.00 arrived.')).toBeTruthy();
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('says what arrived in the currency it was paid in, whatever the record is due in now', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], attempt: { provider: 'payments-stripe', amount: '189.00', currency: 'USD', at: Date.UTC(2026, 9, 20), receiptSent: true } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect(await screen.findByText('Thank you. Your payment of $189.00 arrived.')).toBeTruthy();
    expect(screen.getByText('$189.00')).toBeTruthy();
    expect(screen.queryByText(/€189/)).toBeNull();
  });

  it('says what a bank is still confirming in the currency it was paid in, when the record is no longer shown', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'processing', payable: null, ways: [], processing: { method: 'SEPA', startedAt: Date.UTC(2026, 9, 20) }, attempt: { provider: 'payments-stripe', amount: '189.00', currency: 'USD', at: Date.UTC(2026, 9, 20), receiptSent: null } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect((await screen.findAllByText(/A payment of \$189\.00 by SEPA was started/)).length).toBeGreaterThan(0);
  });

  it('in a tab opened beside a frame on the website: says it can be closed, with no way back', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], back: null, beside: true, attempt: { provider: 'payments-stripe', amount: '120.00', currency: 'EUR', at: 1, receiptSent: true } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect((await screen.findByTestId('pay-beside')).textContent).toBe('You can close this tab and go back to the website you came from.');
    expect(screen.queryByTestId('pay-back')).toBeNull();
    cleanup();
    // A declined card can try again here: it is not told to leave.
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'failed', ways: [], back: null, beside: true, attempt: { provider: 'payments-stripe', amount: '120.00', currency: 'EUR', at: 1, receiptSent: false } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    await screen.findAllByText(/./);
    expect(screen.queryByTestId('pay-beside')).toBeNull();
    cleanup();
    // Still to be paid: the ways to pay, and nothing about closing it.
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'ready', back: null, beside: true, attempt: null });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    await screen.findAllByText(/./);
    expect(screen.queryByTestId('pay-beside')).toBeNull();
    cleanup();
  });

  it('offers the way back to the app the record was paid in, once the visit is over, and only then', async () => {
    const back = { url: 'https://order.crumbandco.de/orders', app: 'Online Ordering' };
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], back, attempt: { provider: 'payments-stripe', amount: '120.00', currency: 'EUR', at: 1, receiptSent: true } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    const link = await screen.findByTestId('pay-back');
    expect(link.textContent).toContain('Back to Online Ordering');
    expect(link.getAttribute('href')).toBe('https://order.crumbandco.de/orders');
    cleanup();
    // A record still to be paid: no way back yet, the ways to pay.
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'ready', back, attempt: null });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    await screen.findAllByText(/./);
    expect(screen.queryByTestId('pay-back')).toBeNull();
    cleanup();
  });

  it('says nothing of a receipt while it is not known, asks again shortly, and then says what it is told', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const attempt = { provider: 'demo', amount: '120.00', currency: 'EUR', at: 1, receiptSent: null };
      const ask = async () => {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(RECEIPT_POLL_MS + 10);
        });
      };
      const said = () => [screen.queryByText('A receipt is on its way to your email.') !== null, screen.queryByText('Ask Crumb & Co. if you need a receipt.') !== null];
      answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], attempt });
      await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getAllByText('Thank you. Your payment of €120.00 arrived.').length).toBeGreaterThan(0);
      expect(said()).toEqual([false, false]);
      // An answer that no longer reads "paid" does not take the page from the customer.
      answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'unknown', ways: [], attempt: null });
      await ask();
      expect(screen.getAllByText('Thank you. Your payment of €120.00 arrived.').length).toBeGreaterThan(0);
      answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], attempt: { ...attempt, receiptSent: true } });
      await ask();
      expect(said()).toEqual([true, false]);
      // Known now: not asked again.
      answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', ways: [], attempt: { ...attempt, receiptSent: false } });
      await ask();
      expect(said()).toEqual([true, false]);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('taking the customer back to the app once paid', () => {
    const back = { url: 'https://order.crumbandco.de/orders', app: 'Online Ordering' };
    const attempt = { provider: 'payments-paypal', amount: '120.00', currency: 'EUR', at: 1, receiptSent: true };
    const original = window.location;
    let replace: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      replace = vi.fn();
      Object.defineProperty(window, 'location', { configurable: true, value: { ...original, href: 'https://pay.crumbandco.de/pay/back/abcdefghijklmnop', replace } });
    });

    afterEach(() => {
      vi.useRealTimers();
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    });

    /** Shows the page, then lets a little more than the wait go by. */
    async function showAndWait(page: PayPage, route: Parameters<typeof PayApp>[0]['route'] = { kind: 'back', nonce: 'abcdefghijklmnop', left: false }): Promise<void> {
      answers['/pay/api/back/abcdefghijklmnop'] = page;
      answers[`/pay/api/${TOKEN}`] = page;
      await show(route);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
    }

    async function waitPast(): Promise<void> {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(BACK_AFTER_MS + 100);
      });
    }

    it('says it is taking the customer back, and does so after a few seconds, keeping the link', async () => {
      await showAndWait(pageOf({ state: 'paid', ways: [], back, attempt }));
      expect(screen.getByText('Thank you. Your payment of €120.00 arrived.')).toBeTruthy();
      expect(screen.getByTestId('pay-going-back').textContent).toBe('Taking you back to Online Ordering…');
      expect(screen.getByTestId('pay-back').getAttribute('href')).toBe(back.url);
      expect(document.querySelector('[role="status"]')?.textContent).toContain('Taking you back to Online Ordering…');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(BACK_AFTER_MS - 500);
      });
      expect(replace).not.toHaveBeenCalled();
      await waitPast();
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith(back.url);
    });

    it('goes back to an app served from this server too', async () => {
      const own = { url: 'https://pay.crumbandco.de/apps/online-shop/customer/o', app: 'Online Shop' };
      await showAndWait(pageOf({ state: 'paid', ways: [], back: own, attempt }));
      await waitPast();
      expect(replace).toHaveBeenCalledWith(own.url);
    });

    it('goes back to a path on the host the page is on: a test payment, made by a signed-in person', async () => {
      const own = { url: '/apps/online-shop/customer/o', app: 'Online Shop' };
      await showAndWait(pageOf({ state: 'paid', ways: [], back: own, attempt }));
      expect(screen.getByTestId('pay-back').getAttribute('href')).toBe(own.url);
      await waitPast();
      expect(replace).toHaveBeenCalledWith(own.url);
    });

    it('stays when there is no app to go back to', async () => {
      await showAndWait(pageOf({ state: 'paid', ways: [], back: null, attempt }));
      expect(screen.getByText('Thank you. Your payment of €120.00 arrived.')).toBeTruthy();
      expect(screen.queryByTestId('pay-going-back')).toBeNull();
      await waitPast();
      expect(replace).not.toHaveBeenCalled();
    });

    it('stays in a tab opened beside a frame on the website', async () => {
      await showAndWait(pageOf({ state: 'paid', ways: [], back, beside: true, attempt }));
      expect(screen.getByTestId('pay-beside')).toBeTruthy();
      expect(screen.queryByTestId('pay-going-back')).toBeNull();
      await waitPast();
      expect(replace).not.toHaveBeenCalled();
    });

    it('stays while the payment is not finished, or did not go through', async () => {
      for (const state of ['failed', 'cancelled', 'processing', 'checking', 'shop-checks'] as const) {
        await showAndWait(pageOf({ state, ways: [], back, attempt, processing: state === 'processing' ? { method: null, startedAt: 1 } : null }));
        expect(screen.queryByTestId('pay-going-back')).toBeNull();
        await waitPast();
        expect(replace).not.toHaveBeenCalled();
        cleanup();
      }
    });

    it('stays on a pay link opened again after it was paid', async () => {
      await showAndWait(pageOf({ state: 'paid', ways: [], back, attempt: null }), { kind: 'link', token: TOKEN });
      expect(screen.getAllByText('This is paid. Thank you.').length).toBeGreaterThan(0);
      expect(screen.getByTestId('pay-back')).toBeTruthy();
      expect(screen.queryByTestId('pay-going-back')).toBeNull();
      await waitPast();
      expect(replace).not.toHaveBeenCalled();
    });

    it('never goes to an address that is not a web page', async () => {
      await showAndWait(pageOf({ state: 'paid', ways: [], back: { url: 'javascript:alert(1)', app: 'Online Ordering' }, attempt }));
      expect(screen.queryByTestId('pay-going-back')).toBeNull();
      await waitPast();
      expect(replace).not.toHaveBeenCalled();
    });
  });

  it('names the service it is checking with, and says the shop will check a payment that differs', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'checking', ways: [], attempt: { provider: 'payments-paypal', amount: '120.00', currency: 'EUR', at: 1, receiptSent: false } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect(await screen.findByText('Checking with PayPal…')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Checking with PayPal… This takes a few seconds.');
    cleanup();

    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'shop-checks', ways: [], attempt: { provider: 'payments-stripe', amount: '100.00', currency: 'EUR', at: 1, receiptSent: false } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect(await screen.findByText('The shop will check this payment')).toBeTruthy();
    expect(screen.queryByText(/Thank you/)).toBeNull();
  });

  it('says which page the customer left', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'cancelled', ways: [], attempt: { provider: 'payments-stripe', amount: '120.00', currency: 'EUR', at: 1, receiptSent: false } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: true });
    expect(await screen.findByText('You left the Stripe page before paying.')).toBeTruthy();
    expect(screen.getByText('Nothing was taken.')).toBeTruthy();
  });

  it('shows the test band on a test link', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({ test: true, ways: [{ source: 'demo', method: 'card', label: null, details: null }] });
    await show({ kind: 'link', token: TOKEN });
    expect(await screen.findByRole('note')).toBeTruthy();
    expect(screen.getByText('Test page — no money moves.')).toBeTruthy();
  });

  it('tells the staff on a test page that no real way is on for the record, and only them', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({ test: true, ways: [{ source: 'demo', method: 'card', label: null, details: null }, BANK] });
    await show({ kind: 'link', token: TOKEN });
    expect((await screen.findByTestId('pay-staff-no-way')).textContent).toBe(
      'Only you see this: no way to pay online is switched on for this record, so this test page offers only the demo service. Switch one on in Admin → Payments → Ways to pay.',
    );
    cleanup();
    // A real service is on: nothing to say. A live page never says it (customers read it).
    answers[`/pay/api/${TOKEN}`] = pageOf({ test: true, ways: [{ source: 'payments-stripe', method: 'card', label: null, details: null }, { source: 'demo', method: 'card', label: null, details: null }] });
    await show({ kind: 'link', token: TOKEN });
    await screen.findByRole('button', { name: /Pay by card and other ways/ });
    expect(screen.queryByTestId('pay-staff-no-way')).toBeNull();
    cleanup();
    answers[`/pay/api/${TOKEN}`] = pageOf({ ways: [BANK] });
    await show({ kind: 'link', token: TOKEN });
    await screen.findByRole('button', { name: /Pay by bank transfer/ });
    expect(screen.queryByTestId('pay-staff-no-way')).toBeNull();
  });

  const HELD = 'Payments in KWD are held: the Stripe pages do not agree on how KWD is written in three decimals, so no payment is taken in it until that is checked.';

  it('offers the other ways, not "Try again", when the service cannot take this currency', async () => {
    const user = userEvent.setup();
    answers[`/pay/api/${TOKEN}`] = pageOf({ payable: { ...PAYABLE, currency: 'KWD', due: '12.500', total: '12.500' } });
    answers[`/pay/api/${TOKEN}/challenge`] = { id: 'ch_1', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 };
    answers[`/pay/api/${TOKEN}/checkout`] = { state: 'failed', message: HELD, code: 'CURRENCY_UNSUPPORTED' };
    await show({ kind: 'link', token: TOKEN });
    await user.click(await screen.findByRole('button', { name: /Pay by card and other ways/ }));
    expect(await screen.findByText('The payment did not go through.')).toBeTruthy();
    expect(screen.getByText(HELD)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Choose another way' }));
    // Back on the list, without the service that cannot take it.
    expect(await screen.findByRole('button', { name: /Pay by bank transfer/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pay by card and other ways/ })).toBeNull();
    expect(screen.queryByText('The payment did not go through.')).toBeNull();
  });

  it('sends the customer to the shop when the service that cannot take this currency was the only way', async () => {
    const user = userEvent.setup();
    answers[`/pay/api/${TOKEN}`] = pageOf({ payable: { ...PAYABLE, currency: 'KWD', due: '12.500', total: '12.500' }, ways: [{ source: 'payments-stripe', method: 'card', label: null, details: null }] });
    answers[`/pay/api/${TOKEN}/challenge`] = { id: 'ch_1', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 };
    answers[`/pay/api/${TOKEN}/checkout`] = { state: 'failed', message: HELD, code: 'CURRENCY_UNSUPPORTED' };
    await show({ kind: 'link', token: TOKEN });
    await user.click(await screen.findByRole('button', { name: /Pay by card and other ways/ }));
    expect(await screen.findByText(HELD)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Choose another way' })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'hello@crumbandco.de' }).length).toBeGreaterThan(0);
  });

  it('still offers "Try again" when the service may take it on a second try', async () => {
    const user = userEvent.setup();
    answers[`/pay/api/${TOKEN}`] = pageOf({});
    answers[`/pay/api/${TOKEN}/challenge`] = { id: 'ch_1', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 };
    answers[`/pay/api/${TOKEN}/checkout`] = { state: 'failed', message: 'Stripe is not answering.', code: 'PROVIDER_UNAVAILABLE' };
    await show({ kind: 'link', token: TOKEN });
    await user.click(await screen.findByRole('button', { name: /Pay by card and other ways/ }));
    expect(await screen.findByText('Stripe is not answering.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Choose another way' })).toBeNull();
  });

  it('moves through the language menu by keys and gives focus back', async () => {
    const user = userEvent.setup();
    answers[`/pay/api/${TOKEN}`] = pageOf({});
    await show({ kind: 'link', token: TOKEN });
    const button = await screen.findByRole('button', { name: 'Language: English' });
    await user.click(button);
    const menu = screen.getByRole('menu', { name: 'Language' });
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items).toHaveLength(8);
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[1]);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(items[7]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('reads right to left in Arabic, with amounts and numbers left to right', async () => {
    answers[`/pay/api/${TOKEN}`] = pageOf({});
    await show({ kind: 'link', token: TOKEN }, 'ar_EG');
    const amount = await screen.findByText((_, node) => node?.classList.contains('pp-amount') === true);
    expect(amount.getAttribute('dir')).toBe('ltr');
    expect(amount.textContent).toMatch(/[0-9]/);
    expect(amount.textContent).not.toMatch(/[٠-٩]/);
  });

  it('calls a shop with no name "the shop", and draws no empty tile', async () => {
    answers['/pay/api/back/abcdefghijklmnop'] = pageOf({ state: 'paid', shop: { ...SHOP, name: '' }, ways: [], attempt: { provider: 'demo', amount: '0.39', currency: 'EUR', at: 1, receiptSent: false } });
    await show({ kind: 'back', nonce: 'abcdefghijklmnop', left: false });
    expect(await screen.findByText('Ask the shop if you need a receipt.')).toBeTruthy();
    expect(document.querySelector('.pp-monogram')).toBeNull();
  });

  it('draws a two-letter tile for a shop with no logo', () => {
    expect(monogram('Crumb & Co.')).toBe('C&');
    expect(monogram('  9 Lives Bakery')).toBe('9L');
  });
});
