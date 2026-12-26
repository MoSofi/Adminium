// SPDX-License-Identifier: MIT
/**
 * WHAT A CUSTOMER IS TOLD WHEN A LEDGER SAYS NO.
 *
 * Staff are told the ledger, the rule, the reason, what is left and of
 * what. A customer is told one of two things, and nothing else:
 *
 *  - a stock ledger's own no (not enough, expired, a batch needed), or its
 *    cap: OUT OF STOCK — with how many are left only where the owner chose
 *    to show it, and never of what;
 *  - a value ledger's own no (a card not valid, inactive, void, expired,
 *    empty, used up, over its limit, not this customer's): THE CARD WAS
 *    REFUSED — always the one answer `not-valid`, whichever it was, so a
 *    guess learns nothing about a card that exists.
 *
 * And two that are the shop's own choice and give nothing away, whatever was
 * typed: discounts, cards and packs are SWITCHED OFF right now, so nothing
 * new of them is taken (`add-on-off`); or what the row has of them STAYS as
 * it is, so this change has to wait (`add-on-keeps`). So does a change of
 * something an add-on follows (a parcel already on a round) while that
 * add-on cannot be asked (`add-on-holds`): never which add-on.
 *
 * Two more are said, because the customer can act on them: a save that hands
 * over more than one may ({@link TOO_MUCH_WORDS}: smaller, or in two parts),
 * and one that waits for rows before it (a moment, then again).
 *
 * Everything else — a plan that failed, an add-on that cannot be asked, a
 * rule that takes one row at a time, an open posting — is a refusal with no
 * name: none of it is the customer's to know.
 *
 * Pure.
 */
import { MISSES } from './code-guesses.js';
import { AppError, POSTING_ENGINE_REASONS } from '../../errors.js';

const ENGINE: ReadonlySet<string> = new Set(POSTING_ENGINE_REASONS);

export type PublicLedgerRefusal =
  | { code: 'PUBLIC_OUT_OF_STOCK'; params: { path?: (string | number)[]; child?: string; index?: number; left?: string } }
  | { code: 'PUBLIC_CARD_REFUSED'; params: { reason: 'not-valid' } }
  | { code: 'PUBLIC_WRITE_REFUSED'; params: { reason: 'too-much' } }
  | { code: 'PUBLIC_SLOT_BUSY'; params: Record<string, never> }
  | { code: null; params?: { reason: string } };

/** What a customer is told while an add-on is switched off or cannot be asked, and this would need it. */
export const SWITCHED_OFF_WORDS: Readonly<Record<string, string>> = {
  'add-on-off': 'Discount codes, gift cards and packs are switched off right now, so none can be used or bought here.',
  'add-on-keeps': 'What was taken off here stays as it is right now, so this cannot be changed at the moment. Please try again later.',
  // (Which add-on it is, is the shop's business.)
  'add-on-holds': 'This cannot be changed at the moment. Please try again later, or ask us.',
};

/** A row's place in a create with child rows, as a customer is told it. */
function placeOf(path: unknown): { path?: (string | number)[]; child?: string; index?: number } {
  if (!Array.isArray(path) || path.length === 0) return {};
  const [child, index] = path as (string | number)[];
  return { path: path as (string | number)[], ...(typeof child === 'string' ? { child } : {}), ...(typeof index === 'number' ? { index } : {}) };
}

/** A staff refusal of a ledger as a customer hears it; null when the error is not one. */
export function publicLedgerRefusal(error: unknown): PublicLedgerRefusal | null {
  if (!(error instanceof AppError) || error.code !== 'POSTING_REFUSED') return null;
  const details = (error.details ?? {}) as { reason?: unknown; family?: unknown; path?: unknown; shown?: unknown };
  const reason = typeof details.reason === 'string' ? details.reason : '';
  if (SWITCHED_OFF_WORDS[reason] !== undefined) return { code: null, params: { reason } };
  if (reason === 'too-much') return { code: 'PUBLIC_WRITE_REFUSED', params: { reason } };
  if (reason === 'rows-waiting') return { code: 'PUBLIC_SLOT_BUSY', params: {} };
  if (reason === '' || ENGINE.has(reason)) return { code: null };
  if (details.family === 'stock') {
    // What is left, as the owner chose to show it: worked out where the refusal was made, never here.
    const left = (error as { publicLeft?: unknown }).publicLeft;
    return { code: 'PUBLIC_OUT_OF_STOCK', params: { ...placeOf(details.path), ...(typeof left === 'string' ? { left } : {}) } };
  }
  if (details.family === 'value') return { code: 'PUBLIC_CARD_REFUSED', params: { reason: 'not-valid' } };
  return { code: null };
}

/**
 * A code typed where a card's code goes (`cardInputs`) that named nothing,
 * or something used up: answered as a card that is not valid is, word for
 * word and with no place. One answer for both, so a stranger typing codes
 * never learns which of them are cards. Null for any other refusal.
 */
export function cardMiss(named: { column?: string | undefined; reason: string } | null, cards: ReadonlySet<string> | undefined): Extract<PublicLedgerRefusal, { code: 'PUBLIC_CARD_REFUSED' }> | null {
  if (named === null || named.column === undefined || cards?.has(named.column) !== true || !MISSES.has(named.reason)) return null;
  return { code: 'PUBLIC_CARD_REFUSED', params: { reason: 'not-valid' } };
}

/** What a public quote says of each ledger: whether it would go through, and — refused — only what a save would tell a customer. */
export function publicPostings(
  outcomes: readonly { ledger: string; quote?: { state: 'ok' | 'refused' | 'unavailable'; reason?: string; line?: number; path?: (string | number)[]; left?: string } | undefined; family?: 'stock' | 'value' | undefined; publicLeft?: string | undefined }[] | undefined,
): { ledger: string; state: 'ok' | 'refused' | 'unavailable'; reason?: 'out-of-stock' | 'not-valid' | 'too-much'; path?: (string | number)[]; line?: number; left?: string }[] | undefined {
  const quoted = (outcomes ?? []).filter((call) => call.quote !== undefined);
  if (quoted.length === 0) return undefined;
  return quoted.map((call) => {
    const quote = call.quote!;
    if (quote.state !== 'refused') return { ledger: call.ledger, state: quote.state };
    if (quote.reason === 'too-much') return { ledger: call.ledger, state: 'refused' as const, reason: 'too-much' as const };
    const named = quote.reason !== undefined && !ENGINE.has(quote.reason) ? (call.family === 'stock' ? ('out-of-stock' as const) : call.family === 'value' ? ('not-valid' as const) : undefined) : undefined;
    return {
      ledger: call.ledger,
      state: 'refused' as const,
      ...(named === undefined ? {} : { reason: named }),
      ...(named !== 'out-of-stock' || quote.path === undefined ? {} : { path: quote.path }),
      ...(named !== 'out-of-stock' || quote.line === undefined ? {} : { line: quote.line }),
      ...(named !== 'out-of-stock' || call.publicLeft === undefined ? {} : { left: call.publicLeft }),
    };
  });
}
