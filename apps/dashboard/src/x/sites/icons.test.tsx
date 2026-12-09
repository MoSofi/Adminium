// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a site's page draws for its icons, its prices and its dates: every
 * icon the format names has a face and an unknown name draws nothing; money
 * in the page's language by the part's currency, else the install's; a date
 * as the language writes it.
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SITE_ICONS } from '@adminium/site';

import { SITE_ICON_FACES, siteIcon, siteMoney } from './icons.js';
import { siteDate } from './SiteApp.js';

describe('a site\'s icons, money and dates', () => {
  it('draws every icon the format names, hidden from a screen reader, and nothing for another', () => {
    expect(Object.keys(SITE_ICON_FACES).sort()).toEqual([...SITE_ICONS].sort());
    const { container } = render(<>{siteIcon('phone')}</>);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(siteIcon('toString')).toBeNull();
    expect(siteIcon('rocket')).toBeNull();
  });

  it('writes money in the page\'s language, by the part\'s currency or else the install\'s', () => {
    expect(siteMoney('en', 'GBP')(4.5, undefined)).toBe('£4.50');
    expect(siteMoney('en', 'GBP')('12', 'EUR')).toBe('€12.00');
    expect(siteMoney('de', 'EUR')(1234.5, undefined)).toBe('1.234,50 €');
    // No currency to say: the amount alone; a value that is no number, as it came.
    expect(siteMoney('en', null)(3, undefined)).toBe('3.00');
    expect(siteMoney('en', 'GBP')('ask us', undefined)).toBe('ask us');
    expect(siteMoney('en', 'GBP')(null, undefined)).toBe('');
    // A currency code Intl refuses falls back to the amount.
    expect(siteMoney('en', 'NOPE!')(2, undefined)).toBe('2.00');
  });

  it('writes a date as the page\'s language does, and anything else as it came', () => {
    expect(siteDate('2026-03-01', 'en')).toBe('March 1, 2026');
    expect(siteDate('2026-03-01', 'de')).toBe('1. März 2026');
    expect(siteDate('soon', 'en')).toBe('soon');
    expect(siteDate(null, 'en')).toBe('');
  });
});
