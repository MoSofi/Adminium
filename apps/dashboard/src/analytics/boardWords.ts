// SPDX-License-Identifier: AGPL-3.0-only
/** What one change to a board did, in words: History's rows and Milo's change cards. */
import { t } from '../i18n/t.js';
import type { BoardChangeView } from './api.js';

/** What a version did, in a few words. */
export function changeText(change: Pick<BoardChangeView, 'tool' | 'summary'>): string {
  const first = change.summary.figures[0]?.title ?? '';
  const count = change.summary.figures.length;
  const fields = change.summary.fields;
  if (change.tool === 'make_board') return t('analytics.history.made', 'Made the board');
  if (change.tool === 'restore') return t('analytics.history.restoredVersion', 'Put an earlier version back');
  if (change.tool === 'set_board_period') return t('analytics.history.period', 'Changed the period');
  if (change.tool === 'add_figure' || change.tool === 'add_to_board' || (fields.length === 1 && fields[0] === 'added' && count === 1)) {
    return t('analytics.history.added', 'Added “{title}”', { title: first });
  }
  if (fields.length === 1 && fields[0] === 'removed' && count === 1) return t('analytics.history.removed', 'Took off “{title}”', { title: first });
  if (fields.length === 1 && fields[0] === 'moved') {
    return count === 1 ? t('analytics.history.movedOne', 'Moved “{title}”', { title: first }) : t('analytics.history.moved', 'Moved {n} figures', { n: String(count) });
  }
  if (count === 1) return t('analytics.history.changedOne', 'Changed “{title}”', { title: first });
  return t('analytics.history.changed', 'Changed the board');
}

/** "2 hours ago", "yesterday", "28 Nov". */
export function whenText(at: number, now: number, lang: string): string {
  const minutes = Math.round((now - at) / 60_000);
  const relative = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (minutes < 1) return relative.format(0, 'minute');
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 2) return relative.format(-1, 'day');
  const sameYear = new Date(at).getUTCFullYear() === new Date(now).getUTCFullYear();
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(at);
}
