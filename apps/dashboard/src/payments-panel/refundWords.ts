// SPDX-License-Identifier: MIT
/**
 * Why a payment cannot be refunded now, in the reader's language: the
 * server's refusal codes (`payments/refunds.ts`) and the one the panel knows
 * by itself — a payment recorded by hand goes back by hand.
 */
import { t } from '../i18n/t.js';
import type { PanelRefund } from './paymentPanelApi.js';
import { serviceName } from './serviceName.js';

/** The figures of a refund the app's own limit kept from being sent, written as money; null for another refusal. */
export function limitWords(details: unknown, money: (amount: string) => string): string | null {
  const { limit } = (typeof details === 'object' && details !== null ? details : {}) as { limit?: { paid?: unknown; gone?: unknown; fits?: unknown } };
  const { paid, gone, fits } = limit ?? {};
  if (typeof paid !== 'string' || typeof gone !== 'string' || typeof fits !== 'string') return null;
  const said = { paid: money(paid), gone: money(gone) };
  return Number(fits) > 0
    ? t('payments:refund.refusal.overLimit', '{paid} was paid online, and {gone} of it went back already, by hand or another way. At most {fits} can still go back. Nothing was sent.', { ...said, fits: money(fits) })
    : t('payments:refund.refusal.overLimitNone', '{paid} was paid online, and {gone} of it went back already, by hand or another way. Nothing more can go back. Nothing was sent.', said);
}

export function refusalWords(code: string, provider: string | null, fallback: string): string {
  switch (code) {
    case 'BY_HAND':
      return t('payments:panel.why.offline', 'This way to pay cannot be refunded online. Refund the customer by hand.');
    case 'IN_APP':
      return t('payments:refund.refusal.inApp', 'Refund this payment in its app, where its refunds are kept.');
    case 'OWED_GIVEN':
      return t('payments:refund.refusal.owedGiven', 'This refund was given already, or is on its way. Nothing more is owed.');
    case 'SERVICE_AWAY':
      return t('payments:refund.refusal.serviceAway', 'The payment service cannot be asked now: its add-on is switched off or not loaded yet. Nothing was sent. Try again once it is there.');
    case 'CHANGED':
      return t('payments:refund.refusal.changed', 'Another refund of this payment was made meanwhile. Look at what is left before you give more.');
    case 'PROCESSING':
      return t('payments:panel.why.pending', 'This payment is still waiting for the bank.');
    case 'FULLY_REFUNDED':
      return t('payments:panel.why.full', 'This payment is fully refunded.');
    case 'DISPUTED':
      return t('payments:panel.why.disputed', 'This payment is disputed. Answer the dispute in the {service} dashboard first.', { service: provider === null ? '' : serviceName(provider) });
    case 'NOT_TAKEN':
      return t('payments:panel.why.notTaken', 'No money was taken for this payment.');
    default:
      return fallback;
  }
}

/** Why a refund failed: the payment service's own words, or that it never answered or was never asked. */
export function whyRefundFailed(refund: Pick<PanelRefund, 'failureMessage' | 'unanswered' | 'unsent'>): string {
  if (refund.unanswered !== true) return refund.failureMessage ?? '';
  if (refund.unsent === true) return t('payments:panel.refund.unsentNext', 'Nothing was sent yet. Check at the payment service that nobody gave it back by hand, then send it.');
  return t('payments:panel.refund.unansweredNext', 'The payment service never answered, so it may have been made. Look there first.');
}
