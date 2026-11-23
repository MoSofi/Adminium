// SPDX-License-Identifier: AGPL-3.0-only
/** What Record keeping says of periods, days and an app's own words, in the reader's language. */
import { tagForLocale, type LocaleId } from '@adminium/i18n';

import { getI18nInstance, t } from '../../../i18n/t.js';
import type { Period, PeriodUnit } from './recordsApi.js';

export function localeTagNow(): string {
  const language = getI18nInstance()?.language ?? 'en-US';
  return language.includes('_') ? tagForLocale(language as LocaleId) : language;
}

/** An app's words in the reader's language, else its en-US, which a manifest always has. */
export function labelFor(labels: unknown, fallback = ''): string {
  if (typeof labels === 'string') return labels;
  if (typeof labels !== 'object' || labels === null) return fallback;
  const all = labels as Record<string, string>;
  const tag = localeTagNow();
  return all[tag] ?? all[tag.split('-')[0] ?? ''] ?? all['en-US'] ?? fallback;
}

export function periodWords(period: Period): string {
  const { n: count, unit } = period;
  if (unit === 'days') return t('studio:privacy.records.days', '{count, plural, one {# day} other {# days}}', { count });
  if (unit === 'months') return t('studio:privacy.records.months', '{count, plural, one {# month} other {# months}}', { count });
  return t('studio:privacy.records.years', '{count, plural, one {# year} other {# years}}', { count });
}

export function unitWord(unit: PeriodUnit): string {
  if (unit === 'days') return t('studio:privacy.records.unitDays', 'days');
  if (unit === 'months') return t('studio:privacy.records.unitMonths', 'months');
  return t('studio:privacy.records.unitYears', 'years');
}

/** Roughly, in days: enough to say whether one period is shorter than another. */
export function periodDays(period: Period): number {
  return period.n * (period.unit === 'days' ? 1 : period.unit === 'months' ? 30.44 : 365.25);
}

/** `Mon 23 Nov 2026`, with the weekday, as every date on this page reads. */
export function dayWords(value: number | string): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat(localeTagNow(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

/** `Mon 23 Nov, 03:00`. */
export function momentWords(value: number): string {
  return new Intl.DateTimeFormat(localeTagNow(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
}

export function numberWords(value: number): string {
  return new Intl.NumberFormat(localeTagNow()).format(value);
}

export function thenWords(then: 'delete' | 'empty' | 'bundle'): string {
  if (then === 'empty') return t('studio:privacy.records.thenEmpty', 'Empty the personal fields');
  return t('studio:privacy.records.thenDelete', 'Delete');
}
