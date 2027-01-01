// SPDX-License-Identifier: MIT
/**
 * AN APP'S PLAN, read from its plans table through the memberships mapping:
 * what a member signs up to, read again at every start (a price changed
 * after the page loaded is the price that is charged, and said so).
 *
 * A plan that does not read whole (no name, an amount that is no amount in
 * its currency, a period the engine does not bill by) is no plan: it is
 * never offered, and a start naming it is refused.
 */
import { SUBSCRIPTION_INTERVALS, type SubscriptionInterval } from '@adminium/add-on-contracts';
import { currencyScale, membershipEntrySchema, type MembershipEntry } from '@adminium/manifest';
import type { MembershipSettings } from '@adminium/meta';

import type { Row } from '../crud/mask.js';

/** The most places one membership may take, whatever a plan says. */
export const MEMBERSHIP_QUANTITY_MAX = 50;

export interface MembershipPlan {
  key: string;
  name: string;
  amount: string;
  currency: string;
  interval: SubscriptionInterval;
  intervalCount: number;
  trialDays: number;
  active: boolean;
  /** The most places a membership of it takes: 1 when the plan maps no quantity. */
  maxQuantity: number;
  joiningFee: string | null;
  /** A fixed number of periods, or null for one that renews until cancelled. */
  maxPeriods: number | null;
  /** Periods a member stays before a cancel takes effect, or null. */
  minimumPeriods: number | null;
  /** Months of notice a member gives once the first term is over (`notice-end.ts`), or null: a cancel ends with what is paid. */
  noticeMonths?: number | null;
  /** It sells recorded content only (`plans.content`, plan 92 LA27): no share back, and the right of withdrawal ends at first access with consent. */
  recorded?: boolean;
  /** By what rules its member may pause it themself; null when they may not. Lengths in whole periods. */
  pause?: { shortest: number; longest: number; aYear: number; noticeDays: number; fee: string | null; movesTerm: boolean } | null;
}

function text(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim();
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return null;
}

function whole(value: unknown, min: number, max: number): number | null {
  const read = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : typeof value === 'bigint' ? Number(value) : Number.NaN;
  return Number.isInteger(read) && read >= min && read <= max ? read : null;
}

/** An amount as the currency writes it, or null: no more decimals than the currency has, never negative. */
export function amountIn(value: unknown, currency: string, { zero = false }: { zero?: boolean } = {}): string | null {
  const raw = text(value);
  if (raw === null || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const scale = currencyScale(currency);
  const [units = '0', cents = ''] = raw.split('.');
  if (cents.replace(/0+$/, '').length > scale) return null;
  const fixed = scale === 0 ? String(BigInt(units)) : `${String(BigInt(units))}.${cents.padEnd(scale, '0').slice(0, scale)}`;
  if (!zero && /^0+(\.0+)?$/.test(fixed)) return null;
  return fixed;
}

function yes(value: unknown): boolean {
  return value === true || value === 1 || value === 1n || (typeof value === 'string' && ['true', 't', '1', 'yes', 'y', 'on'].includes(value.trim().toLowerCase()));
}

/** The rules a plan's row gives for a member's own pause: none where it is not allowed, or says no length or no number a year. */
function pauseRulesOf(word: MembershipEntry['plans']['memberPause'], row: Row, currency: string): MembershipPlan['pause'] & object | null {
  if (word === undefined || !yes(row[word.allowed])) return null;
  const longest = whole(row[word.longest], 1, 60);
  const aYear = whole(row[word.aYear], 1, 60);
  const shortest = word.shortest === undefined || row[word.shortest] == null ? 1 : whole(row[word.shortest], 1, 60);
  if (longest === null || aYear === null || shortest === null || shortest > longest) return null;
  return {
    shortest,
    longest,
    aYear,
    noticeDays: word.notice === undefined || row[word.notice] == null ? 0 : (whole(row[word.notice], 0, 365) ?? 0),
    fee: word.fee === undefined || row[word.fee] == null ? null : amountIn(row[word.fee], currency),
    movesTerm: word.movesTerm !== undefined && yes(row[word.movesTerm]),
  };
}

/** Where a mapping's currency is read: the database's own, or a column of the app's one-row settings table. */
export interface CurrencySources {
  connectionCurrency(connectionId: string): Promise<string | null>;
  setting?(connectionId: string, tableName: string, column: string): Promise<unknown>;
}

/** The currency an app's plans are sold in, or null: none is set yet, or each plan's own row says it (`column`). */
export async function planCurrency(entry: Pick<MembershipEntry, 'plans'>, connectionId: string, sources: CurrencySources): Promise<string | null> {
  const named = entry.plans.currency;
  if ('fixed' in named) return named.fixed;
  if ('connection' in named) return sources.connectionCurrency(connectionId);
  if (!('setting' in named)) return null;
  const held = await sources.setting?.(connectionId, named.setting.table, named.setting.column);
  return typeof held === 'string' && held.trim() !== '' ? held.trim().toUpperCase() : null;
}

/**
 * A member's plan as it is sold now, in the currency it is sold in now (`currency`): the app's may have been changed
 * since the member joined, and then no amount of the plan is one of theirs. Its terms are read all the same, also while
 * its price still has the decimals of the currency the member joined in.
 */
export function planNow(entry: Pick<MembershipEntry, 'plans'>, key: string, row: Row, currency: string | null, soldIn: string): MembershipPlan | null {
  const own = 'column' in entry.plans.currency ? (text(row[entry.plans.currency.column])?.toUpperCase() ?? null) : null;
  // A currency typed in the app's settings that is no currency code says nothing: the member's own stands.
  const now = [currency, own].find((one) => one !== null && /^[A-Z]{3}$/.test(one)) ?? soldIn;
  const plan = planOf(entry, key, row, now);
  if (plan !== null || now === soldIn) return plan;
  const was = planOf(entry, key, row, soldIn);
  return was === null ? null : { ...was, currency: now };
}

/** The plan a row of the plans table is, or null when it does not read whole. `currency` is the one the mapping names, read already. */
export function planOf(entry: Pick<MembershipEntry, 'plans'>, key: string, row: Row, currency: string | null): MembershipPlan | null {
  const plans = entry.plans;
  const name = text(row[plans.name]);
  const resolved = currency ?? ('column' in plans.currency ? text(row[plans.currency.column])?.toUpperCase() ?? null : null);
  if (name === null || resolved === null || !/^[A-Z]{3}$/.test(resolved)) return null;
  const amount = amountIn(row[plans.amount], resolved);
  const interval = text(row[plans.period])?.toLowerCase() ?? '';
  const intervalCount = whole(row[plans.periodCount], 1, 36);
  if (amount === null || !(SUBSCRIPTION_INTERVALS as readonly string[]).includes(interval) || intervalCount === null) return null;
  const trialDays = plans.trialDays == null ? 0 : (whole(row[plans.trialDays] ?? 0, 0, 365) ?? 0);
  const maxQuantity = plans.quantity == null ? 1 : (whole(row[plans.quantity], 1, MEMBERSHIP_QUANTITY_MAX) ?? 1);
  const fee = plans.joiningFee == null || row[plans.joiningFee] == null ? null : amountIn(row[plans.joiningFee], resolved);
  const maxPeriods = plans.maxPeriods == null || row[plans.maxPeriods] == null ? null : whole(row[plans.maxPeriods], 1, 999);
  const minimumPeriods = plans.minimumPeriods == null || row[plans.minimumPeriods] == null ? null : whole(row[plans.minimumPeriods], 1, 999);
  const noticeMonths = plans.noticeMonths == null || row[plans.noticeMonths] == null ? null : whole(row[plans.noticeMonths], 1, NOTICE_MONTHS_MOST);
  const pause = pauseRulesOf(plans.memberPause, row, resolved);
  return {
    key,
    name: name.slice(0, 200),
    amount,
    currency: resolved,
    interval: interval as SubscriptionInterval,
    intervalCount,
    trialDays,
    active: yes(row[plans.active]),
    maxQuantity,
    joiningFee: fee,
    maxPeriods,
    minimumPeriods,
    noticeMonths,
    ...(pause === null ? {} : { pause }),
    recorded: plans.content != null && plans.content.recorded.includes(text(row[plans.content.column]) ?? ''),
  };
}

/** The longest notice a plan may ask for: a longer number on its row is not read. */
export const NOTICE_MONTHS_MOST = 12;

/** A member hears of a yearly renewal at least this many days ahead, whatever lead the admin chose. */
export const YEARLY_NOTICE_DAYS = 30;
/** The longest a minimum term may bind a consumer before it is warned of, in months. */
export const MINIMUM_TERM_WARN_MONTHS = 24;

/** Whether a plan renews a year or more at a time. */
export function isYearly(plan: { interval: string; intervalCount: number }): boolean {
  return (plan.interval === 'year' && plan.intervalCount >= 1) || (plan.interval === 'month' && plan.intervalCount >= 12);
}

/**
 * Days ahead a member hears of a renewal: the admin's lead, and a month at
 * least before a renewal of a year or more — the one charge a person may
 * not see coming.
 */
export function renewalNoticeDays(leadDays: number, plan: { interval: string; intervalCount: number } | null): number {
  return plan !== null && isYearly(plan) ? Math.max(leadDays, YEARLY_NOTICE_DAYS) : leadDays;
}

/** A plan row's period, read as the engine bills it, or null when it does not read. */
export function periodOf(entry: Pick<MembershipEntry, 'plans'>, row: Row): { interval: string; intervalCount: number } | null {
  const interval = text(row[entry.plans.period])?.toLowerCase() ?? '';
  const intervalCount = whole(row[entry.plans.periodCount], 1, 36);
  return (SUBSCRIPTION_INTERVALS as readonly string[]).includes(interval) && intervalCount !== null ? { interval, intervalCount } : null;
}

/** How many months a plan's minimum term binds a member, or null for none (a day is 1/30.44 of a month, a week 7 days). */
export function minimumTermMonths(plan: Pick<MembershipPlan, 'interval' | 'intervalCount' | 'minimumPeriods'>): number | null {
  if (plan.minimumPeriods === null) return null;
  const periods = plan.intervalCount * plan.minimumPeriods;
  switch (plan.interval) {
    case 'year':
      return periods * 12;
    case 'month':
      return periods;
    case 'week':
      return (periods * 7) / 30.44;
    default:
      return periods / 30.44;
  }
}

/**
 * The active plans whose minimum term binds a member for longer than a
 * consumer contract may in Germany (two years), each with its months: what
 * the Memberships card warns of. Read from the plan rows alone, priced or
 * not.
 */
export function longTermPlans(entry: Pick<MembershipEntry, 'plans'>, rows: readonly { key: string; row: Row }[]): { key: string; name: string; months: number }[] {
  const out: { key: string; name: string; months: number }[] = [];
  for (const { key, row } of rows) {
    const period = periodOf(entry, row);
    const column = entry.plans.minimumPeriods;
    const minimumPeriods = column == null || row[column] == null ? null : whole(row[column], 1, 999);
    if (period === null || minimumPeriods === null || !yes(row[entry.plans.active])) continue;
    const months = minimumTermMonths({ interval: period.interval as SubscriptionInterval, intervalCount: period.intervalCount, minimumPeriods });
    if (months !== null && months > MINIMUM_TERM_WARN_MONTHS) out.push({ key, name: (text(row[entry.plans.name]) ?? key).slice(0, 200), months: Math.round(months) });
  }
  return out;
}

/** An amount times a quantity, in the amount's own decimals. */
export function quantityTimes(amount: string, quantity: number): string {
  if (quantity === 1) return amount;
  const [whole = '0', fraction = ''] = amount.split('.');
  const minor = BigInt(whole + fraction) * BigInt(quantity);
  const text = minor.toString().padStart(fraction.length + 1, '0');
  return fraction.length === 0 ? text : `${text.slice(0, -fraction.length)}.${text.slice(-fraction.length)}`;
}

/** Two amounts added, in the larger of their decimals. */
export function amountPlus(a: string, b: string): string {
  const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
  const minor = (amount: string): bigint => {
    const [whole = '0', fraction = ''] = amount.split('.');
    return BigInt(whole + fraction.padEnd(scale, '0'));
  };
  const text = (minor(a) + minor(b)).toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

/** The mapping its settings keep, or null when there is none it can read. */
export async function entryOf(settings: MembershipSettings | null): Promise<MembershipEntry | null> {
  if (settings === null) return null;
  // The settings keep the word with its tables made real (`main.memberships`): checked as the app wrote it, then given its real tables back.
  const kept = settings.mapping as { members?: unknown; plans?: { table?: unknown; currency?: unknown }; periods?: { table?: unknown }; pauses?: { table?: unknown }; requests?: { table?: unknown }; startRequires?: { table?: unknown } } | null;
  const real = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 255;
  if (kept === null || typeof kept !== 'object' || !real(kept.members) || !real(kept.plans?.table) || !real(kept.periods?.table)) return null;
  if (kept.pauses !== undefined && !real(kept.pauses.table)) return null;
  if (kept.requests !== undefined && !real(kept.requests.table)) return null;
  if (kept.startRequires !== undefined && !real(kept.startRequires.table)) return null;
  // A currency kept in a setting names its table made real too (`main.settings`): checked plain, given back after.
  const currency = kept.plans?.currency as { setting?: { table?: unknown } } | undefined;
  const settingTable = currency !== null && typeof currency === 'object' && currency.setting !== undefined ? currency.setting.table : undefined;
  if (settingTable !== undefined && !real(settingTable)) return null;
  const plainCurrency = settingTable === undefined ? kept.plans?.currency : { ...currency, setting: { ...currency!.setting, table: 'settings' } };
  const parsed = membershipEntrySchema.safeParse({ ...kept, members: 'members', plans: { ...kept.plans, table: 'plans', currency: plainCurrency }, periods: { ...kept.periods, table: 'periods' }, ...(kept.pauses === undefined ? {} : { pauses: { ...kept.pauses, table: 'pauses' } }), ...(kept.requests === undefined ? {} : { requests: { ...kept.requests, table: 'requests' } }), ...(kept.startRequires === undefined ? {} : { startRequires: { ...kept.startRequires, table: 'asks' } }) });
  if (!parsed.success) return null;
  const plans = { ...parsed.data.plans, table: kept.plans!.table as string };
  if (settingTable !== undefined && 'setting' in plans.currency) plans.currency = { setting: { ...plans.currency.setting, table: settingTable as string } };
  return { ...parsed.data, members: kept.members, plans, periods: { ...parsed.data.periods, table: kept.periods!.table as string }, ...(parsed.data.pauses === undefined ? {} : { pauses: { ...parsed.data.pauses, table: kept.pauses!.table as string } }), ...(parsed.data.requests === undefined ? {} : { requests: { ...parsed.data.requests, table: kept.requests!.table as string } }), ...(parsed.data.startRequires === undefined ? {} : { startRequires: { ...parsed.data.startRequires, table: kept.startRequires!.table as string } }) };
}
