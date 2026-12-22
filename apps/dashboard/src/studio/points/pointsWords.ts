// SPDX-License-Identifier: MIT
/** What a refused mark says, for the page and its dialogs. */
import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';

/** An update changed the point while the page was open. */
export const isChanged = (error: unknown): boolean => error instanceof ApiError && error.code === 'POINT_CHANGED';

/** A mark the server refused, in a sentence the person can act on. */
export function failureWords(error: unknown): string {
  return isChanged(error)
    ? t('studio:points.changed', 'An update changed this point while the page was open. Read it again, then mark it.')
    : t('studio:points.failed', 'That was not saved. Try again.');
}
