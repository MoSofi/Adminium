// SPDX-License-Identifier: MIT
import { t } from '../i18n/t.js';

/** The service's name, as its own mark (never translated). */
export function serviceName(provider: string): string {
  if (provider === 'payments-stripe') return 'Stripe';
  if (provider === 'payments-paypal') return 'PayPal';
  if (provider === 'payments-square') return 'Square';
  if (provider === 'payments-gocardless') return 'GoCardless';
  if (provider === 'demo') return t('payments:panel.demoService', 'the demo service');
  return provider.replace(/^payments-/, '');
}
