// SPDX-License-Identifier: MIT
/**
 * Words the member panel and its test panel share: a membership's chip
 * and a refused action in the reader's words, by the server's reason.
 */
import { ApiError } from '../app/api.js';
import { t } from '../i18n/t.js';
import { refusalReasonOf, serviceSaidOf, type StaffAction } from './memberPanelApi.js';
import type { MemberChip } from './memberText.js';

export function chipWord(chip: MemberChip): string {
  switch (chip) {
    case 'current':
      return t('payments:member.status.current', 'Current');
    case 'trial':
      return t('payments:member.status.trial', 'Trial');
    case 'pastDue':
      return t('payments:member.status.pastDue', 'Past due');
    case 'lapsed':
      return t('payments:member.status.lapsed', 'Lapsed');
    case 'pausing':
      return t('payments:member.status.pausing', 'Pausing');
    case 'paused':
      return t('payments:member.status.paused', 'Paused');
    case 'ending':
      return t('payments:member.status.ending', 'Ending');
    case 'ended':
      return t('payments:member.status.ended', 'Ended');
    case 'signupOpen':
      return t('payments:member.status.signupOpen', 'Sign-up open');
    case 'signupClosed':
      return t('payments:member.status.signupClosed', 'Sign-up closed');
    case 'firstPayment':
      return t('payments:member.status.firstPayment', 'Waiting for the first payment');
    case 'scheduled':
      return t('payments:member.status.scheduled', 'Starts later');
  }
}

/** A refusal in the reader's words (the server's `reason`), or its own message. */
export function actionErrorText(error: unknown, action: StaffAction | 'rehearse'): string {
  switch (refusalReasonOf(error)) {
    case 'not-now':
      return t('payments:member.error.notNow', 'This cannot be done to this membership now. Look again.');
    case 'service-away': {
      const reason = serviceSaidOf(error);
      if (reason !== null) return t('payments:member.error.serviceRefused', 'The payment service refused this, and nothing changed. It said: “{reason}”', { reason });
      return t('payments:member.error.serviceAway', 'The payment service did not answer. Nothing changed. Try again later.');
    }
    case 'same-plan':
      return action === 'move-price' ? t('payments:member.error.samePrice', 'The member pays this price already.') : t('payments:member.error.samePlan', 'The member is on this plan already.');
    case 'not-supported':
      return t('payments:member.error.notSupported', 'This payment service cannot do that.');
    case 'not-an-upgrade':
      return t('payments:member.error.notUpgrade', 'That plan is not an upgrade.');
    case 'needs-member':
      return t('payments:member.error.needsMember', 'The member must approve this at the payment service. Ask them to change the plan on their membership page.');
    case 'other-currency':
      return t('payments:member.error.otherCurrency', 'The plans are sold in another currency now than the one this member joined with. The member keeps their own price. For another plan or price, they join again.');
    case 'plan':
      return t('payments:member.error.plan', 'No such plan.');
    default:
      return t('payments:member.error.failed', 'That did not work: {message}', { message: error instanceof ApiError ? error.message : String(error) });
  }
}
