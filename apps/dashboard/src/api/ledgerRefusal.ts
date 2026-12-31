// SPDX-License-Identifier: MIT
/**
 * A LEDGER'S REFUSAL, IN THE READER'S OWN LANGUAGE.
 *
 * A save that hands a row to an add-on's ledger (stock, a gift card) can be
 * refused for a reason the add-on or Adminium names: there is not enough
 * left, the code is not valid, the row still holds something. The server
 * answers the reason as a word and a sentence in English; every screen that
 * shows a failed save shows that sentence. Here the word is turned into a
 * sentence of the reader's language, once, where the dashboard's saves come
 * back — so no screen has to know the reasons.
 *
 * Each reason is its own literal key: a key built from the word would be one
 * no check could hold against the eight bundles.
 */
import { ApiError } from '../app/api.js';
import { t } from '../i18n/t.js';

/** The sentence for a reason a ledger refused with, or null for a word this build does not know. */
export function ledgerRefusalText(reason: unknown, details: { waiting?: unknown; name?: unknown; cause?: unknown } = {}): string | null {
  switch (reason) {
    case 'out-of-stock':
      return t('errors:POSTING_REASON.out-of-stock', 'There is not enough of this left.');
    case 'expired':
      return t('errors:POSTING_REASON.expired', 'This has expired.');
    case 'needs-batch':
      return t('errors:POSTING_REASON.needs-batch', 'Choose which batch this comes from.');
    case 'not-valid':
      return t('errors:POSTING_REASON.not-valid', 'This code is not valid.');
    case 'inactive':
      return t('errors:POSTING_REASON.inactive', 'This is not active yet.');
    case 'void':
      return t('errors:POSTING_REASON.void', 'This has been cancelled.');
    case 'empty':
      return t('errors:POSTING_REASON.empty', 'Nothing is left on this.');
    case 'used-up':
      return t('errors:POSTING_REASON.used-up', 'This has been used up.');
    case 'over-limit':
      return t('errors:POSTING_REASON.over-limit', 'This would go over a limit.');
    case 'needs-customer':
      return t('errors:POSTING_REASON.needs-customer', 'This needs a customer whose address is confirmed.');
    case 'refund-over':
      return t('errors:POSTING_REASON.refund-over', 'This is more than was paid this way.');
    case 'not-allowed':
      return t('errors:POSTING_REASON.not-allowed', 'This is not allowed here.');
    case 'blocked':
      return t('errors:POSTING_REASON.blocked', 'This is blocked and cannot be used.');
    case 'number-known':
      return t('errors:POSTING_REASON.number-known', 'This number is already in stock.');
    case 'number-unknown':
      return t('errors:POSTING_REASON.number-unknown', 'This number is not in stock.');
    case 'not-ours':
      return t('errors:POSTING_REASON.not-ours', 'These goods belong to somebody else.');
    case 'mapped-changed':
      return t('errors:POSTING_REASON.mapped-changed', 'This row still holds something: put it back first, then change it.');
    case 'receipt-open':
      return t('errors:POSTING_REASON.receipt-open', 'This still holds something: put it back first.');
    case 'one-at-a-time':
      return t('errors:POSTING_REASON.one-at-a-time', 'These rows are saved one at a time.');
    case 'add-on-unavailable':
      return t('errors:POSTING_REASON.add-on-unavailable', 'The add-on this depends on cannot be asked right now, so this cannot be saved.');
    case 'add-on-off':
      return t('errors:POSTING_REASON.add-on-off', 'The add-on behind this is switched off right now, so nothing new of it can be used here.');
    case 'add-on-keeps':
      return t('errors:POSTING_REASON.add-on-keeps', 'This keeps what it has from an add-on that is switched off right now. It can still be paid or cancelled, but not changed like this until the add-on is on again.');
    case 'add-on-holds': {
      const name = typeof details.name === 'string' && details.name !== '' ? details.name : 'Add-on';
      if (details.cause === 'away') return t('errors:POSTING_REASON.add-on-holds-away', 'The add-on “{name}” has something of its own on this row and cannot be asked right now. Add-ons in Studio says what it needs. Save this again after that.', { name });
      if (details.cause === 'unread') return t('errors:POSTING_REASON.add-on-holds-unread', 'Nobody can tell right now whether the add-on “{name}” has something of its own on this row, so this was not saved. Add-ons in Studio says what it needs. Save this again after that.', { name });
      return t('errors:POSTING_REASON.add-on-holds', 'The add-on “{name}” has something of its own on this row and is switched off here. Switch it on first, then save this again.', { name });
    }
    case 'planner-failed':
      return t('errors:POSTING_REASON.planner-failed', 'The add-on this depends on did not answer as it should, so nothing was saved.');
    case 'too-large':
      return t('errors:POSTING_REASON.too-large', 'This is more than can be saved in one go.');
    case 'too-much':
      return t('errors:POSTING_REASON.too-much', 'This is more than can be taken in one go. Make it smaller, or send it in two parts.');
    case 'rows-waiting':
      return t('errors:POSTING_REASON.rows-waiting', 'Rows saved before this are still being worked out: {waiting}. This needs them first, so it was not saved. Try again in a moment. If they go on waiting, Add-ons in Studio shows which they are and what to do.', { waiting: typeof details.waiting === 'number' ? details.waiting : 1 });
    case 'hooked':
      return t('errors:POSTING_REASON.hooked', 'Project code changes a table the add-on keeps, so nothing can be recorded there during a save.');
    case 'guarded':
      return t('errors:POSTING_REASON.guarded', 'A table the add-on keeps has a lock of its own, so nothing can be recorded there during a save.');
    case 'card-pays-card':
      return t('errors:POSTING_REASON.card-pays-card', 'This cannot be paid for this way.');
    case 'too-many-tries':
      return t('errors:POSTING_REASON.too-many-tries', 'That was wrong too many times. Wait a while, then try again.');
    default:
      return null;
  }
}

/**
 * The sentence for a reason a price was refused with — a code that does not
 * stand, a reduction by hand past its giver's limit, an order whose price
 * stands — or null for a word this build does not know. `details` carries
 * the figure a sentence names: the spend a code needs, the most that may be
 * taken off.
 */
export function adjustRefusalText(reason: unknown, details: { amount?: unknown; max?: unknown } = {}): string | null {
  const amount = typeof details.amount === 'string' ? details.amount : '';
  const max = typeof details.max === 'string' ? details.max : '';
  switch (reason) {
    case 'unknown':
      return t('errors:ADJUST_REASON.unknown', 'No code like this is on offer here.');
    case 'used-up':
      return t('errors:ADJUST_REASON.used-up', 'This code has been used as many times as it can be.');
    case 'needs-minimum':
      return t('errors:ADJUST_REASON.needs-minimum', 'This code needs a spend of {amount} or more.', { amount });
    case 'not-for-these-items':
      return t('errors:ADJUST_REASON.not-for-these-items', 'This code is not for anything on this order.');
    case 'needs-sign-in':
      return t('errors:ADJUST_REASON.needs-sign-in', 'This code is for a signed-in customer.');
    case 'needs-customer':
      return t('errors:ADJUST_REASON.needs-customer', 'Name the customer first: this code is kept for one use each.');
    case 'over-ceiling':
      return t('errors:ADJUST_REASON.over-ceiling', 'This is more than you may take off. The most is {max}.', { max });
    case 'expired':
      return t('errors:ADJUST_REASON.expired', 'This code has expired.');
    case 'inactive':
      return t('errors:ADJUST_REASON.inactive', 'This code is not active.');
    case 'void':
      return t('errors:ADJUST_REASON.void', 'This code was voided.');
    case 'not-yet':
      return t('errors:ADJUST_REASON.not-yet', 'This code cannot be used yet.');
    case 'over-limit':
      return t('errors:ADJUST_REASON.over-limit', 'This customer has used this code as often as it allows.');
    case 'frozen':
      return t('errors:ADJUST_REASON.frozen', 'This order’s price stands: it cannot be changed any more.');
    case 'not-allowed':
      return t('errors:ADJUST_REASON.not-allowed', 'You may not change this.');
    case 'refund-over':
      return t('errors:ADJUST_REASON.refund-over', 'This is more than is left to give back.');
    default:
      return null;
  }
}

/**
 * The sentence for a reason an order line's design was refused with — by the
 * add-on that checks designs, or by Adminium matching the features it uses to
 * the ones the line pays for — or null for a word this build does not know.
 */
export function checkRefusalText(reason: unknown): string | null {
  switch (reason) {
    case 'too-long':
      return t('errors:CHECK_REASON.too-long', 'The words are too long for this part of the design.');
    case 'required-empty':
      return t('errors:CHECK_REASON.required-empty', 'A part of the design that must be filled in is empty.');
    case 'font-not-allowed':
      return t('errors:CHECK_REASON.font-not-allowed', 'This font is not one the design offers.');
    case 'size-out-of-range':
      return t('errors:CHECK_REASON.size-out-of-range', 'This size is outside what the design allows.');
    case 'colour-not-allowed':
      return t('errors:CHECK_REASON.colour-not-allowed', 'This colour is not one the design offers.');
    case 'choice-not-allowed':
      return t('errors:CHECK_REASON.choice-not-allowed', 'This choice is not one the design offers.');
    case 'part-locked':
      return t('errors:CHECK_REASON.part-locked', 'This part of the design cannot be changed.');
    case 'file-missing':
      return t('errors:CHECK_REASON.file-missing', 'The design needs a file that is not there.');
    case 'file-kind':
      return t('errors:CHECK_REASON.file-kind', 'This kind of file cannot be used here.');
    case 'design-unknown':
      return t('errors:CHECK_REASON.design-unknown', 'This design cannot be found.');
    case 'format-unknown':
      return t('errors:CHECK_REASON.format-unknown', 'This design was saved in a way this shop cannot read.');
    case 'feature-not-paid':
      return t('errors:CHECK_REASON.feature-not-paid', 'The design uses something that is not paid for on this line.');
    case 'feature-not-used':
      return t('errors:CHECK_REASON.feature-not-used', 'This line pays for something the design does not use.');
    case 'feature-paid-twice':
      return t('errors:CHECK_REASON.feature-paid-twice', 'This line pays for the same thing twice.');
    case 'design-too-large':
      return t('errors:CHECK_REASON.design-too-large', 'This design is too large to be checked.');
    case 'check-unavailable':
      return t('errors:CHECK_REASON.check-unavailable', 'Designs cannot be checked right now, so this cannot be saved.');
    case 'check-failed':
      return t('errors:CHECK_REASON.check-failed', 'The add-on that checks designs did not answer as it should, so nothing was saved.');
    default:
      return null;
  }
}

/**
 * A failed save as the reader is told it: a ledger's refusal with its
 * sentence in their language (and what is left, when the server said), any
 * other error as it came. The code, the status and the details are kept, so
 * whatever routes on them still does.
 */
export function inReadersWords(error: unknown): unknown {
  if (error instanceof ApiError && error.code === 'CHECK_REFUSED') {
    const words = checkRefusalText((error.details as { reason?: unknown } | null | undefined)?.reason) ?? t('errors:CHECK_REFUSED', 'This design cannot be ordered as it is.');
    return new ApiError(error.status, error.code, words, error.requestId, error.details);
  }
  if (error instanceof ApiError && error.code === 'ADJUST_REFUSED') {
    const told = (error.details ?? {}) as { reason?: unknown; amount?: unknown; max?: unknown };
    const words = adjustRefusalText(told.reason, told) ?? t('errors:ADJUST_REFUSED', 'This could not be applied to the price.');
    return new ApiError(error.status, error.code, words, error.requestId, error.details);
  }
  if (error instanceof ApiError && error.code === 'BALANCE_EXCEEDED') {
    // What is left is told only to whoever may read the row that keeps it.
    const { balance } = (error.details ?? {}) as { balance?: unknown };
    const words = typeof balance === 'number' ? t('errors:BALANCE_EXCEEDED_LEFT', 'That is more than the balance. At most {balance, number} is left.', { balance }) : t('errors:BALANCE_EXCEEDED', 'That is more than the balance.');
    return new ApiError(error.status, error.code, words, error.requestId, error.details);
  }
  if (!(error instanceof ApiError) || error.code !== 'POSTING_REFUSED') return error;
  const details = (error.details ?? {}) as { reason?: unknown; waiting?: unknown; name?: unknown; cause?: unknown };
  const said = ledgerRefusalText(details.reason, details) ?? t('errors:POSTING_REFUSED', 'This could not be saved: the add-on that keeps its records refused it.');
  return new ApiError(error.status, error.code, said, error.requestId, error.details);
}
