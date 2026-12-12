// SPDX-License-Identifier: AGPL-3.0-only
/** What one change to a board did, in the Analytics place's words: History's rows. */
import { t } from '../i18n/t.js';
import type { BoardChangeView } from './api.js';
import { boardChangeOf } from './boardChange.js';

/** What a version did, in a few words. */
export function changeText(change: Pick<BoardChangeView, 'tool' | 'summary'>): string {
  const { kind, title, n } = boardChangeOf(change);
  switch (kind) {
    case 'made':
      return t('analytics.history.made', 'Made the board');
    case 'restoredVersion':
      return t('analytics.history.restoredVersion', 'Put an earlier version back');
    case 'period':
      return t('analytics.history.period', 'Changed the period');
    case 'added':
      return t('analytics.history.added', 'Added “{title}”', { title });
    case 'removed':
      return t('analytics.history.removed', 'Took off “{title}”', { title });
    case 'movedOne':
      return t('analytics.history.movedOne', 'Moved “{title}”', { title });
    case 'moved':
      return t('analytics.history.moved', 'Moved {n} figures', { n: String(n) });
    case 'changedOne':
      return t('analytics.history.changedOne', 'Changed “{title}”', { title });
    default:
      return t('analytics.history.changed', 'Changed the board');
  }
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
