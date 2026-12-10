// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The plain words of what is counted, shared by Studio › Privacy › Tracking and Analytics › Visitors › What is
 * counted. They live in the `tracking` namespace (deferred: `useTrackingMessages`), never in `studio`, because the
 * read-only list is shown outside Studio too. The screen never says "signal", "class", "facet" or "door".
 */
import { getI18nInstance, t } from '../i18n/t.js';
import type { Asking, MeasureGroupKey, MeasureId, Preset } from './trackingApi.js';

export const MEASURE_WORDS: Readonly<Record<MeasureId, () => { name: string; what: string }>> = {
  views: () => ({ name: t('tracking:measure.views.name', 'Page views'), what: t('tracking:measure.views.what', 'Each page seen, per day. Known bots are left out.') }),
  visitors: () => ({
    name: t('tracking:measure.visitors.name', 'Different visitors (about)'),
    what: t('tracking:measure.visitors.what', 'An estimate per day from the address and browser, forgotten at midnight. Never stored.'),
  }),
  source: () => ({ name: t('tracking:measure.source.name', 'Source sites'), what: t('tracking:measure.source.what', 'The site that linked here, as a name: Google, Instagram, a newsletter.') }),
  campaign: () => ({ name: t('tracking:measure.campaign.name', 'Campaign tags'), what: t('tracking:measure.campaign.what', 'The utm_ tags on links you shared.') }),
  referrer: () => ({
    name: t('tracking:measure.referrer.name', 'Full referring address'),
    what: t('tracking:measure.referrer.what', 'The linking page’s address, its first two parts. Webmail and search keep the site name only.'),
  }),
  country: () => ({
    name: t('tracking:measure.country.name', 'Country'),
    what: t('tracking:measure.country.what', 'From the visitor’s address, which is then dropped. An unknown country counts as your strictest region.'),
  }),
  device: () => ({ name: t('tracking:measure.device.name', 'Device, browser and system'), what: t('tracking:measure.device.what', 'Phone, tablet or computer; the browser’s and system’s names.') }),
  language: () => ({ name: t('tracking:measure.language.name', 'Language'), what: t('tracking:measure.language.what', 'The browser’s first language.') }),
  measure: () => ({
    name: t('tracking:measure.measure.name', 'Screen, time and scroll'),
    what: t('tracking:measure.measure.what', 'Screen width, time on a page and how far down they read, in ranges.'),
  }),
  clicks: () => ({ name: t('tracking:measure.clicks.name', 'Clicks and outside links'), what: t('tracking:measure.clicks.what', 'Buttons you marked “Count clicks”, and links to other sites.') }),
  appScreens: () => ({ name: t('tracking:measure.appScreens.name', 'App screens'), what: t('tracking:measure.appScreens.what', 'Screens of your apps’ customer sides, by name.') }),
  perVisitor: () => ({
    name: t('tracking:measure.perVisitor.name', 'Per visitor, across visits'),
    what: t('tracking:measure.perVisitor.what', 'The pages one visitor saw, joined to them if they send a form. Sets a cookie after a yes.'),
  }),
  customer: () => ({
    name: t('tracking:measure.customer.name', 'What a signed-in customer looked at'),
    what: t('tracking:measure.customer.what', 'Shown on the customer’s record as “Recently looked at”.'),
  }),
};

export const GROUP_WORDS: Readonly<Record<MeasureGroupKey, () => { name: string; what: string }>> = {
  visits: () => ({ name: t('tracking:group.visits.name', 'Visits'), what: t('tracking:group.visits.what', 'How many times pages were seen, and about how many people.') }),
  from: () => ({ name: t('tracking:group.from.name', 'Where visitors come from'), what: t('tracking:group.from.what', 'The site or link that sent them.') }),
  devices: () => ({ name: t('tracking:group.devices.name', 'Devices and languages'), what: t('tracking:group.devices.what', 'Read from what every browser sends anyway.') }),
  script: () => ({
    name: t('tracking:group.script.name', 'Needs a small script'),
    what: t('tracking:group.script.what', 'A small script reads the screen and scrolling in the visitor’s browser.'),
  }),
  remember: () => ({ name: t('tracking:group.remember.name', 'Remembers a visitor'), what: t('tracking:group.remember.what', 'A cookie keeps one visitor’s pages across visits.') }),
  customer: () => ({ name: t('tracking:group.customer.name', 'Linked to a customer'), what: t('tracking:group.customer.what', 'What a signed-in customer looked at, on their record.') }),
};

export const ASKING_WORDS: Readonly<Record<Asking, () => string>> = {
  none: () => t('tracking:asking.none', 'Just counts'),
  notice: () => t('tracking:asking.notice', 'Tells them and lets them say no'),
  yes: () => t('tracking:asking.yes', 'Asks first'),
};

export const PRESET_WORDS: Readonly<Record<Preset, () => { name: string; on: string; sees: string }>> = {
  off: () => ({ name: t('tracking:preset.off.name', 'Off'), on: t('tracking:preset.off.on', 'Nothing.'), sees: t('tracking:preset.off.sees', 'No banner, no cookie.') }),
  countsAsBefore: () => ({
    name: t('tracking:preset.countsAsBefore.name', 'Counts (as before)'),
    on: t('tracking:preset.countsAsBefore.on', 'Page views, per page and day.'),
    sees: t('tracking:preset.countsAsBefore.sees', 'No banner, no cookie.'),
  }),
  counts: () => ({
    name: t('tracking:preset.counts.name', 'Counts'),
    on: t('tracking:preset.counts.on', 'Page views, different visitors (about), source sites, campaign tags, country, device, browser and system, language.'),
    sees: t('tracking:preset.counts.sees', 'No banner, no cookie. A footer link to say no.'),
  }),
  perVisitor: () => ({
    name: t('tracking:preset.perVisitor.name', 'Per visitor'),
    on: t('tracking:preset.perVisitor.on', 'Page views, and the pages one visitor saw across visits, once they say yes.'),
    sees: t('tracking:preset.perVisitor.sees', 'A banner asks first. A cookie only after a yes.'),
  }),
  everything: () => ({
    name: t('tracking:preset.everything.name', 'Everything'),
    on: t('tracking:preset.everything.on', 'Every measure: the counts above, the full referring address, the small script, clicks, app screens, per visitor and a signed-in customer’s views.'),
    sees: t('tracking:preset.everything.sees', 'A banner with three choices. A cookie only after a yes.'),
  }),
  custom: () => ({ name: t('tracking:preset.custom.name', 'Custom'), on: t('tracking:preset.custom.on', 'Whatever you set in What is counted.'), sees: t('tracking:preset.custom.sees', 'Depends on what you set.') }),
};

/** A day as the screen says it: "3 Dec", in the reader's language. */
export function shortDay(at: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(at));
}

/** A month as the country table names its build: "Nov 2026". */
export function monthName(month: string, locale: string): string {
  const [year, number] = month.split('-').map(Number);
  if (year === undefined || number === undefined || !Number.isFinite(year) || !Number.isFinite(number)) return month;
  return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, number - 1, 1)));
}

/** A number in the reader's language. */
export function num(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** A place as the screen names it: "Landing pages", "Forms", "Your site Marrow Lane", "Bakery: customer side". */
export function placeName(door: string, places: readonly { door: string; name: string }[]): string {
  if (door === 'pages') return t('tracking:place.pages', 'Landing pages');
  if (door === 'forms') return t('tracking:place.forms', 'Forms');
  const key = door.slice(door.indexOf(':') + 1);
  const name = places.find((one) => one.door === door)?.name || key;
  return door.startsWith('site:') ? t('tracking:place.site', 'Your site {name}', { name }) : t('tracking:place.app', '{name}: customer side', { name });
}

/** The reader's language, as dates, numbers and country names are written in it. */
export function locale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}
