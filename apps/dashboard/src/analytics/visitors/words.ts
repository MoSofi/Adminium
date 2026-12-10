// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Visitors tab's words for the things the server names by a code: a
 * measure, a breakdown, a device, a bucket of screen width, time or scroll,
 * a source's kind. Every key is written out, so each one is found in the
 * catalogue by the key check.
 */
import { t } from '../../i18n/t.js';
import { countryName, formatCount, languageName } from './format.js';
import type { BreakdownId, SourceKind } from './model.js';
import type { MeasureId } from './visitorsApi.js';

/** A measure as the "What is counted" line lists it. */
export function measureWord(id: MeasureId): string {
  switch (id) {
    case 'views':
      return t('analytics:visitors.measure.views', 'views');
    case 'visitors':
      return t('analytics:visitors.measure.visitors', 'visitors');
    case 'source':
      return t('analytics:visitors.measure.source', 'sources');
    case 'campaign':
      return t('analytics:visitors.measure.campaign', 'campaigns');
    case 'country':
      return t('analytics:visitors.measure.country', 'country');
    case 'device':
      return t('analytics:visitors.measure.device', 'device');
    case 'language':
      return t('analytics:visitors.measure.language', 'language');
    case 'referrer':
      return t('analytics:visitors.measure.referrer', 'the full referring address');
    case 'measure':
      return t('analytics:visitors.measure.measure', 'screen, time and scroll');
    case 'clicks':
      return t('analytics:visitors.measure.clicks', 'clicks');
    case 'appScreens':
      return t('analytics:visitors.measure.appScreens', 'app screens');
    case 'perVisitor':
      return t('analytics:visitors.measure.perVisitor', 'returning visitors');
    case 'customer':
      return t('analytics:visitors.measure.customer', 'signed-in customers');
  }
}

export function breakdownTitle(id: BreakdownId): string {
  switch (id) {
    case 'country':
      return t('analytics:visitors.breakdown.country.title', 'Country');
    case 'device':
      return t('analytics:visitors.breakdown.device.title', 'Device');
    case 'browser':
      return t('analytics:visitors.breakdown.browser.title', 'Browser');
    case 'os':
      return t('analytics:visitors.breakdown.os.title', 'System');
    case 'language':
      return t('analytics:visitors.breakdown.language.title', 'Language');
    case 'referrer':
      return t('analytics:visitors.breakdown.referrer.title', 'Full referring address');
    case 'width':
      return t('analytics:visitors.breakdown.width.title', 'Screen width');
    case 'time':
      return t('analytics:visitors.breakdown.time.title', 'Time on page');
    case 'scroll':
      return t('analytics:visitors.breakdown.scroll.title', 'Scrolled');
    case 'appScreens':
      return t('analytics:visitors.breakdown.appScreens.title', 'App screens');
    case 'clicks':
      return t('analytics:visitors.breakdown.clicks.title', 'Clicks');
    case 'outlinks':
      return t('analytics:visitors.breakdown.outlinks.title', 'Links to other sites');
  }
}

export function breakdownSub(id: BreakdownId): string {
  switch (id) {
    case 'country':
      return t('analytics:visitors.breakdown.country.sub', 'Views · from the address, never stored');
    case 'device':
      return t('analytics:visitors.breakdown.device.sub', 'Views by device type');
    case 'browser':
      return t('analytics:visitors.breakdown.browser.sub', 'Views by browser');
    case 'os':
      return t('analytics:visitors.breakdown.os.sub', 'Views by operating system');
    case 'language':
      return t('analytics:visitors.breakdown.language.sub', 'Views by the browser’s language');
    case 'referrer':
      return t('analytics:visitors.breakdown.referrer.sub', 'Views by the page they came from');
    case 'width':
      return t('analytics:visitors.breakdown.width.sub', 'Views by the width of the screen');
    case 'time':
      return t('analytics:visitors.breakdown.time.sub', 'Views by how long the page stayed open');
    case 'scroll':
      return t('analytics:visitors.breakdown.scroll.sub', 'Views by how far down the page was scrolled');
    case 'appScreens':
      return t('analytics:visitors.breakdown.appScreens.sub', 'Screens of your apps’ customer sides');
    case 'clicks':
      return t('analytics:visitors.breakdown.clicks.sub', 'The buttons and links you count, by the name you gave each');
    case 'outlinks':
      return t('analytics:visitors.breakdown.outlinks.sub', 'Clicks on counted links, by the site they lead to');
  }
}

/** The words for a value the server folds: "(other)", "(direct)", "(unknown)", "(none)". */
function folded(value: string): string | null {
  switch (value) {
    case '(other)':
      return t('analytics:visitors.value.other', '(other)');
    case '(direct)':
      return t('analytics:visitors.value.direct', 'direct');
    case '(unknown)':
      return t('analytics:visitors.value.unknown', 'Unknown');
    case '(none)':
      return t('analytics:visitors.value.none', 'Not said');
    default:
      return null;
  }
}

function deviceWord(value: string): string {
  switch (value) {
    case 'mobile':
      return t('analytics:visitors.device.mobile', 'Phone');
    case 'desktop':
      return t('analytics:visitors.device.desktop', 'Desktop');
    case 'tablet':
      return t('analytics:visitors.device.tablet', 'Tablet');
    case 'other':
      return t('analytics:visitors.device.other', 'Other');
    default:
      return value;
  }
}

function widthWord(locale: string, value: string): string {
  if (value.startsWith('<')) return t('analytics:visitors.width.under', 'Under {px} px', { px: formatCount(locale, Number(value.slice(1))) });
  if (value.endsWith('+')) return t('analytics:visitors.width.over', '{px} px and wider', { px: formatCount(locale, Number(value.slice(0, -1))) });
  const [from = '', to = ''] = value.split('-');
  return t('analytics:visitors.width.between', '{from}–{to} px', { from: formatCount(locale, Number(from)), to: formatCount(locale, Number(to)) });
}

function timeWord(value: string): string {
  switch (value) {
    case '<10s':
      return t('analytics:visitors.time.under10s', 'Under 10 seconds');
    case '10-30s':
      return t('analytics:visitors.time.s10to30', '10 to 30 seconds');
    case '30s-1m':
      return t('analytics:visitors.time.s30to1m', '30 seconds to a minute');
    case '1-3m':
      return t('analytics:visitors.time.m1to3', '1 to 3 minutes');
    case '3-10m':
      return t('analytics:visitors.time.m3to10', '3 to 10 minutes');
    case '10m+':
      return t('analytics:visitors.time.over10m', 'Over 10 minutes');
    default:
      return value;
  }
}

function scrollWord(locale: string, value: string): string {
  if (value === '100') return t('analytics:visitors.scroll.all', 'All the way down');
  const [from = '', to = ''] = value.split('-');
  return t('analytics:visitors.scroll.between', '{from}–{to}%', { from: formatCount(locale, Number(from)), to: formatCount(locale, Number(to)) });
}

/** A breakdown's value as the reader reads it. */
export function valueWord(locale: string, id: BreakdownId | 'source' | 'campaign', value: string): string {
  const fold = folded(value);
  if (fold !== null) return fold;
  switch (id) {
    case 'country':
      return countryName(locale, value);
    case 'language':
      return languageName(locale, value);
    case 'device':
      return deviceWord(value);
    case 'width':
      return widthWord(locale, value);
    case 'time':
      return timeWord(value);
    case 'scroll':
      return scrollWord(locale, value);
    default:
      return value;
  }
}

export function sourceKindWord(kind: SourceKind): string {
  switch (kind) {
    case 'search':
      return t('analytics:visitors.sourceKind.search', 'search');
    case 'social':
      return t('analytics:visitors.sourceKind.social', 'social');
    case 'email':
      return t('analytics:visitors.sourceKind.email', 'email');
  }
}
