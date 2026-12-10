// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the Visitors tab shows, worked out from the analytics read of the
 * period and of the days it is held against. Pure: no words, no React.
 *
 * - Views are what strangers opened: landing pages, forms on their own page,
 *   site pages, counted rows and app screens. A form opened in a page and a
 *   form sent are what happened on a page, not more pages, so they stand
 *   apart.
 * - Visitors are each day's different visitors, an estimate the server makes
 *   per day: a range's figure adds the days up, and says "about".
 * - A change is shown against the days held against only where both sides
 *   were counted: a measure turned on inside the period has no change, and a
 *   thing missing from the period before is "new" only when that period's
 *   list was read whole.
 * - A value seen fewer than 3 times is never named by the server; one that
 *   arrives under 3 still reads "few", never its number.
 */
import { daysOf, type DayRange } from './period.js';
import { TOP_ASKED, type BreakdownDim, type MeasureId, type ViewKind, type VisitorsData } from './visitorsApi.js';

/** Below this many views a value reads "few". */
export const FEW_BELOW = 3;
/** The most rows a card lists. */
export const ROWS_SHOWN = 7;

/** The kinds that are a page a stranger opened. */
export const VIEW_KINDS_OPENED: readonly ViewKind[] = ['page', 'form-page', 'site-page', 'row-view', 'app-screen'];

export type Change = { kind: 'ratio'; ratio: number } | { kind: 'new' } | null;

export interface Tile {
  id: 'views' | 'visitors' | 'formsSent' | 'counted';
  value: number;
  /** The days held against: their value, or null when there is nothing to hold it against. */
  prior: number | null;
  change: Change;
  /** An estimate ("about"). */
  about: boolean;
  /** Per day, for the little line; null where the comp draws none. */
  spark: number[] | null;
}

export interface Row {
  key: string;
  name: string;
  /** What kind of place it is ("Landing page", the site's name), or a count beside it. */
  where: Where | null;
  views: number;
  /** Its bar, as a share of the longest. */
  share: number;
  change: Change;
}

export type Where = { kind: 'landing' } | { kind: 'site'; site: string | null } | { kind: 'share'; ratio: number } | { kind: 'sourceKind'; sourceKind: SourceKind } | { kind: 'unknownCountry' };

export type SourceKind = 'search' | 'social' | 'email';

export interface FormRow {
  key: string;
  name: string;
  opened: number;
  sent: number;
  /** Each bar, as a share of the most opened. */
  openedShare: number;
  sentShare: number;
}

export interface CampaignRow {
  tag: 'utm_source' | 'utm_medium' | 'utm_campaign';
  value: string;
  views: number;
}

/** A breakdown's card: one measure, one or more of its dimensions. */
export type BreakdownId = 'country' | 'device' | 'browser' | 'os' | 'language' | 'referrer' | 'width' | 'time' | 'scroll' | 'appScreens' | 'clicks' | 'outlinks';

export interface Breakdown {
  id: BreakdownId;
  measure: MeasureId;
  /** When its measure was turned on, when that is inside or after the period's first day; null when counted the whole period. */
  since: string | null;
  total: number;
  rows: Row[];
}

export interface VisitorsModel {
  days: string[];
  viewsByDay: number[];
  /** Null on a day before visitors were counted. */
  visitorsByDay: (number | null)[];
  tiles: Tile[];
  /** No app marks an entry it counts: "Product views" is not shown, a line says how. */
  countedLabel: string | null;
  countedByDay: number[] | null;
  pages: Row[];
  products: Row[];
  forms: FormRow[];
  sources: Row[];
  /** The source measure was turned on inside the period. */
  sourcesSince: string | null;
  campaigns: CampaignRow[];
  campaignsSince: string | null;
  breakdowns: Breakdown[];
  /** The measures on anywhere, in their order. */
  measuresOn: MeasureId[];
  /** Nothing was counted in the period at all. */
  empty: boolean;
}

const SEARCH = new Set(['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'qwant', 'yandex', 'baidu', 'brave', 'startpage']);
const SOCIAL = new Set(['facebook', 'instagram', 'twitter', 'x', 'linkedin', 'pinterest', 'tiktok', 'reddit', 'youtube', 'threads', 'mastodon', 'bluesky', 'whatsapp', 'telegram']);
const EMAIL = new Set(['newsletter', 'email', 'mail', 'gmail', 'outlook']);

/** What kind of place a source is, from its folded name or host. */
export function sourceKindOf(source: string): SourceKind | null {
  const base = source.replace(/^www\./, '').split('.')[0] ?? source;
  if (SEARCH.has(base)) return 'search';
  if (SOCIAL.has(base)) return 'social';
  if (EMAIL.has(base)) return 'email';
  return null;
}

function changeOf(now: number, before: number | null | undefined, wholeBefore: boolean): Change {
  if (before === null) return null;
  if (before === undefined || before === 0) return wholeBefore && now > 0 ? { kind: 'new' } : null;
  return { kind: 'ratio', ratio: (now - before) / before };
}

function sum(values: readonly number[]): number {
  return values.reduce((total, one) => total + one, 0);
}

function dayOfMs(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString().slice(0, 10);
}

/** When a measure was turned on, when that is after the period's first day: its counts cover part of the period. */
function sinceIn(data: VisitorsData, measure: MeasureId): string | null {
  const one = data.measures.find((candidate) => candidate.id === measure);
  const since = dayOfMs(one?.since ?? null);
  return since !== null && since > data.from ? since : null;
}

function measureOn(data: VisitorsData, measure: MeasureId): boolean {
  return data.measures.find((candidate) => candidate.id === measure)?.on === true;
}

function thingKey(one: { kind: ViewKind; installId: string; thing: string; place: string }): string {
  return JSON.stringify([one.kind, one.installId, one.thing, one.place]);
}

function nameOf(data: VisitorsData, one: { kind: ViewKind; installId: string; thing: string; place: string }): string {
  const named = data.named.things.find((candidate) => candidate.kind === one.kind && candidate.installId === one.installId && candidate.thing === one.thing && candidate.place === one.place);
  return named?.name ?? one.thing;
}

function withShares<T extends { views: number }>(rows: readonly T[]): (T & { share: number })[] {
  const most = Math.max(0, ...rows.map((row) => row.views));
  return rows.map((row) => ({ ...row, share: most === 0 ? 0 : row.views / most }));
}

/** Each day's views of some kinds. */
function byDay(data: VisitorsData, days: readonly string[], kinds: readonly ViewKind[]): number[] {
  const per = new Map<string, number>();
  for (const point of data.series) if (kinds.includes(point.kind)) per.set(point.day, (per.get(point.day) ?? 0) + point.views);
  return days.map((day) => per.get(day) ?? 0);
}

function totalOf(data: VisitorsData | null, kinds: readonly ViewKind[]): number {
  return data === null ? 0 : sum(data.totals.filter((one) => kinds.includes(one.kind)).map((one) => one.views));
}

/** Whether the period before's list of a kind was read whole (shorter than asked): a thing missing from it was not counted there. */
function wholeList(data: VisitorsData | null, kinds: readonly ViewKind[]): boolean {
  if (data === null) return false;
  return kinds.every((kind) => data.tops.filter((one) => one.kind === kind).length < TOP_ASKED);
}

function topRows(data: VisitorsData, prior: VisitorsData | null, kinds: readonly ViewKind[], where: (one: VisitorsData['tops'][number]) => Where | null, compare: boolean): Row[] {
  const before = new Map<string, number>();
  for (const one of prior?.tops ?? []) if (kinds.includes(one.kind)) before.set(thingKey(one), one.views);
  const whole = wholeList(prior, kinds);
  const rows = data.tops
    .filter((one) => kinds.includes(one.kind))
    .sort((a, b) => b.views - a.views)
    .slice(0, ROWS_SHOWN)
    .map((one) => ({ key: thingKey(one), name: nameOf(data, one), where: where(one), views: one.views, change: compare && prior !== null ? changeOf(one.views, before.get(thingKey(one)), whole) : null }));
  return withShares(rows);
}

function breakdownOf(data: VisitorsData, dim: BreakdownDim): VisitorsData['breakdowns'][number] | undefined {
  return data.breakdowns.find((one) => one.dim === dim);
}

function valueRows(data: VisitorsData, prior: VisitorsData | null, dim: BreakdownDim, opts: { compare: boolean; where?: ((value: string, views: number, total: number) => Where | null) | undefined }): Row[] {
  const found = breakdownOf(data, dim);
  if (found === undefined) return [];
  const before = prior === null ? undefined : breakdownOf(prior, dim);
  const beforeOf = new Map((before?.values ?? []).map((one) => [one.value, one.views] as const));
  const whole = before !== undefined && before.values.length < TOP_ASKED;
  const rows = found.values.slice(0, ROWS_SHOWN).map((one) => ({
    key: one.value,
    name: one.value,
    where: opts.where?.(one.value, one.views, found.views) ?? null,
    views: one.views,
    change: opts.compare && prior !== null && before !== undefined ? changeOf(one.views, beforeOf.get(one.value), whole) : null,
  }));
  return withShares(rows);
}

/** The breakdowns' cards, each with its measure, in the order they are shown. */
export const BREAKDOWN_CARDS: readonly { id: BreakdownId; measure: MeasureId; dim: BreakdownDim | null }[] = [
  { id: 'country', measure: 'country', dim: 'country' },
  { id: 'device', measure: 'device', dim: 'device' },
  { id: 'language', measure: 'language', dim: 'language' },
  { id: 'browser', measure: 'device', dim: 'browser' },
  { id: 'os', measure: 'device', dim: 'os' },
  { id: 'referrer', measure: 'referrer', dim: 'referrer' },
  { id: 'width', measure: 'measure', dim: 'width' },
  { id: 'time', measure: 'measure', dim: 'time' },
  { id: 'scroll', measure: 'measure', dim: 'scroll' },
  { id: 'appScreens', measure: 'appScreens', dim: null },
  { id: 'clicks', measure: 'clicks', dim: 'click' },
  { id: 'outlinks', measure: 'clicks', dim: 'outlink' },
];

export interface ModelInput {
  data: VisitorsData;
  /** The days held against, or null for none. */
  prior: VisitorsData | null;
  range: Pick<DayRange, 'from' | 'to'>;
}

export function visitorsModel({ data, prior, range }: ModelInput): VisitorsModel {
  const days = daysOf(range);
  const compare = prior !== null;
  const viewsByDay = byDay(data, days, VIEW_KINDS_OPENED);
  const visitorsOn = measureOn(data, 'visitors');
  const visitorsSince = sinceIn(data, 'visitors');
  const visitorsPer = new Map(data.visitors.map((one) => [one.day, one.about] as const));
  const visitorsByDay = days.map((day) => (!visitorsOn && !visitorsPer.has(day) ? null : visitorsSince !== null && day < visitorsSince ? null : (visitorsPer.get(day) ?? 0)));

  const views = totalOf(data, VIEW_KINDS_OPENED);
  const sent = totalOf(data, ['form-sent']);
  const visitors = sum(data.visitors.map((one) => one.about));
  const priorVisitors = prior === null ? null : sum(prior.visitors.map((one) => one.about));
  const priorSince = (measure: MeasureId): boolean => sinceIn(data, measure) !== null;

  // What a counted row is shown under: the one name every counted entry gives, else none.
  const labels = [...new Set(data.named.installs.flatMap((one) => one.counted.map((entry) => entry.label)))];
  const rowViews = totalOf(data, ['row-view']);
  const counted = labels.length > 0 || rowViews > 0;
  const countedLabel = labels.length === 1 ? labels[0]! : counted ? '' : null;

  const tiles: Tile[] = [
    { id: 'views', value: views, prior: compare ? totalOf(prior, VIEW_KINDS_OPENED) : null, change: compare ? changeOf(views, totalOf(prior, VIEW_KINDS_OPENED), false) : null, about: false, spark: viewsByDay },
    {
      id: 'visitors',
      value: visitors,
      prior: compare && !priorSince('visitors') ? priorVisitors : null,
      change: compare && !priorSince('visitors') ? changeOf(visitors, priorVisitors, false) : null,
      about: true,
      spark: visitorsByDay.map((one) => one ?? 0),
    },
    { id: 'formsSent', value: sent, prior: compare ? totalOf(prior, ['form-sent']) : null, change: compare ? changeOf(sent, totalOf(prior, ['form-sent']), false) : null, about: false, spark: null },
  ];
  const countedByDay = counted ? byDay(data, days, ['row-view']) : null;
  if (counted) {
    tiles.push({ id: 'counted', value: rowViews, prior: compare ? totalOf(prior, ['row-view']) : null, change: compare ? changeOf(rowViews, totalOf(prior, ['row-view']), false) : null, about: false, spark: countedByDay });
  }

  const siteOf = (installId: string): string | null => data.named.installs.find((one) => one.installId === installId)?.site ?? null;
  const pages = topRows(data, prior, ['page', 'site-page'], (one) => (one.kind === 'site-page' ? { kind: 'site', site: siteOf(one.installId) } : { kind: 'landing' }), compare);
  const products = topRows(data, prior, ['row-view'], () => null, compare);

  const formKeys = new Map<string, FormRow>();
  for (const one of data.tops) {
    if (one.kind !== 'form-opened' && one.kind !== 'form-page' && one.kind !== 'form-sent') continue;
    const key = JSON.stringify([one.installId, one.thing]);
    const row = formKeys.get(key) ?? { key, name: nameOf(data, one), opened: 0, sent: 0, openedShare: 0, sentShare: 0 };
    if (one.kind === 'form-sent') row.sent += one.views;
    else row.opened += one.views;
    formKeys.set(key, row);
  }
  const formRows = [...formKeys.values()].sort((a, b) => b.opened - a.opened || b.sent - a.sent).slice(0, ROWS_SHOWN);
  const mostOpened = Math.max(0, ...formRows.map((row) => Math.max(row.opened, row.sent)));
  for (const row of formRows) {
    row.openedShare = mostOpened === 0 ? 0 : row.opened / mostOpened;
    row.sentShare = mostOpened === 0 ? 0 : row.sent / mostOpened;
  }

  const sourcesSince = sinceIn(data, 'source');
  const sources = measureOn(data, 'source') || breakdownOf(data, 'source') !== undefined
    ? valueRows(data, prior, 'source', { compare: compare && sourcesSince === null, where: (value) => { const kind = sourceKindOf(value); return kind === null ? null : { kind: 'sourceKind', sourceKind: kind }; } })
    : [];
  const campaignsSince = sinceIn(data, 'campaign');
  const campaigns: CampaignRow[] = [];
  for (const tag of ['utm_campaign', 'utm_source', 'utm_medium'] as const) {
    for (const one of breakdownOf(data, tag)?.values.slice(0, ROWS_SHOWN) ?? []) campaigns.push({ tag, value: one.value, views: one.views });
  }

  const breakdowns: Breakdown[] = [];
  for (const card of BREAKDOWN_CARDS) {
    if (!measureOn(data, card.measure)) continue;
    const since = sinceIn(data, card.measure);
    if (card.dim === null) {
      const rows = topRows(data, since === null ? prior : null, ['app-screen'], () => null, compare && since === null);
      breakdowns.push({ id: card.id, measure: card.measure, since, total: totalOf(data, ['app-screen']), rows });
      continue;
    }
    const found = breakdownOf(data, card.dim);
    const rows = valueRows(data, prior, card.dim, {
      compare: false,
      where: card.id === 'device' ? (_value, views, total) => ({ kind: 'share', ratio: total === 0 ? 0 : views / total }) : card.id === 'country' ? (value) => (value === '(unknown)' ? { kind: 'unknownCountry' } : null) : undefined,
    });
    breakdowns.push({ id: card.id, measure: card.measure, since, total: found?.views ?? 0, rows });
  }

  return {
    days,
    viewsByDay,
    visitorsByDay,
    tiles,
    countedLabel,
    countedByDay,
    pages,
    products,
    forms: formRows,
    sources,
    sourcesSince,
    campaigns,
    campaignsSince,
    breakdowns,
    measuresOn: data.measures.filter((one) => one.on).map((one) => one.id),
    empty: data.totals.length === 0 && data.history.length === 0,
  };
}

/** Whether a count reads "few" rather than its number. */
export function isFew(views: number): boolean {
  return views > 0 && views < FEW_BELOW;
}
