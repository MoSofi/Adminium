// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Legal texts page's shared words: each kind's name, what a cell of the
 * matrix says, and the plain sentences for the publish refusals.
 *
 * One version number per install: a cell reads "Own, version N" or
 * "Server's, version N" with N the install's own number, the same N across
 * its row, and "Publish as version N" is always the scope's next number.
 */
import { getFormatters } from '@adminium/i18n';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import type { LegalKind } from './legalApi.js';

export function kindName(kind: LegalKind): string {
  switch (kind) {
    case 'legal_notice':
      return t('studio:legal.kind.legalNotice', 'Legal notice');
    case 'privacy':
      return t('studio:legal.kind.privacy', 'Privacy');
    case 'terms':
      return t('studio:legal.kind.terms', 'Terms');
    case 'withdrawal_info':
      return t('studio:legal.kind.withdrawal', 'Withdrawal information');
    case 'accessibility':
      return t('studio:legal.kind.accessibility', 'Accessibility statement');
  }
}

/** "Own, version N": the install's own text, in its version N. */
export const ownWords = (number: number): string => t('studio:legal.cell.own', 'Own, version {number}', { number });
/** "Server's, version N": the server's text, copied into the install's version N. */
export const serverWords = (number: number): string => t('studio:legal.cell.server', 'Server’s, version {number}', { number });
export const emptyWords = (): string => t('studio:legal.cell.empty', 'Empty');

/** A date as the page writes it, in the reader's language, with the house's digits (Western in Arabic too). */
export function dayOf(at: number, locale: string): string {
  return getFormatters(locale).date(at, 'medium');
}

/** A time of day, likewise. */
export function timeOf(at: number, locale: string): string {
  return getFormatters(locale).time(at);
}

/** A publish the server refused, in a sentence the owner can act on; null when it is not one of the two. */
export function publishRefusal(error: unknown, number: number | null): string | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (error.code === 'LEGAL_VERSION_MOVED') {
    const next = (error.details as { next?: unknown } | null | undefined)?.next;
    return typeof next === 'number'
      ? t('studio:legal.publish.moved', 'Someone published version {number} meanwhile. The texts are read again: check them, then publish as version {next}.', { number: next - 1, next })
      : t('studio:legal.publish.movedPlain', 'Someone published meanwhile. The texts are read again: check them before you publish.');
  }
  if (error.code === 'LEGAL_NOTHING_TO_PUBLISH') {
    return number === null
      ? t('studio:legal.publish.nothingFirst', 'There is nothing to publish yet: write a text and save it first.')
      : t('studio:legal.publish.nothing', 'Nothing changed since version {number}, so there is nothing to publish.', { number });
  }
  return null;
}
