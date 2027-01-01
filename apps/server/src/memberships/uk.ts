// SPDX-License-Identifier: MIT
/**
 * THE UK SUBSCRIPTION RULES (DMCCA 2024 Part 4 Ch. 2; SI 2026/1275), for the
 * memberships made from 1 January 2027 (s.275(3): never one made before,
 * also when it renews).
 *
 * ── WHEN THEY APPLY ────────────────────────────────────────────────────────
 * Per member table: on, off, or — unset — when the business's own country
 * (the pay page's shop country) is the United Kingdom. A
 * rehearsal's test memberships get them too, to its sample rows, so the
 * notices can be walked.
 *
 * ── WHAT THE ENGINE SENDS ─────────────────────────────────────────────────
 * Built-in mails, always sent (an admin cannot switch them off), each once per
 * membership and moment (`adminium_membership_notices`):
 *   - THE END-OF-CONTRACT NOTICE (s.261, reg 35): when a membership is
 *     cancelled — by the member, on the cancel page, by staff, at the payment
 *     service — or withdrawn from: the day it ends and any refund, well within
 *     the 24 hours an online cancel allows (the hourly run, or at once).
 *   - THE REMINDER BEFORE A TRIAL'S FIRST CHARGE (s.258(3), Sch 23 Pt 3): a
 *     trial with a card is a concessionary period; its member is told what the
 *     first payment is, when, the minimum they pay if they do nothing, and how
 *     and by when to end it, inside the window the join page states.
 *   - THE RENEWAL REMINDER (ss.258–259, reg 34): before the renewal that
 *     ends each six months of the contract (counted from its start, or from
 *     a trial's first charge), before every renewal of a plan longer than
 *     six months, and once more 60 days ahead of a yearly one; inside the
 *     same window as the trial's.
 *   - THE RENEWAL COOLING-OFF NOTICE (ss.265–266, reg 36): on the first day
 *     after a yearly renewal, or after a trial's first charge: 14 days to
 *     cancel, the days after the cancel given back. Withdraw opens for those
 *     14 days (`actions.ts`).
 *
 * ── ONE MAIL, NOT TWO ──────────────────────────────────────────────────────
 * While the rules apply to a membership, the app's own mails these replace
 * are held for it (`ukHoldsAppMail`, read by the outbox): its renewal
 * reminders, and its mail on a move to cancelling or (after a cancel or a
 * withdrawal) to ended.
 *
 * Product research, not legal advice.
 */
import { addInterval } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipNoticeKind, type MembershipPeriod, type MembershipSettings } from '@adminium/meta';

import { translatorForLocale, ukCoolingOffLines, ukEndingLines, ukRenewalReminderLines, ukTrialReminderLines } from '../email/builtins.js';
import { MEMBERSHIP_COOLING_OFF_TEMPLATE_KEY, MEMBERSHIP_ENDING_TEMPLATE_KEY, MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY, MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import { contractBase, remindsBefore, ukCovers, ukRulesOn, WALK_CAP } from './uk-hold.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { guestBaseOn } from '../public-api/guest-base.js';
import { readPlan } from './link.js';
import { dayText } from './moments.js';
import type { MirrorDeps } from './mirror.js';
import { isYearly, quantityTimes, renewalNoticeDays, type MembershipPlan } from './plans.js';
import { handedPrice } from './price-move.js';
import { servedOut } from './served.js';
import { DAY_MS, endingOf, noticeEndOf, RENEW_DAYS_DEFAULT } from './states.js';
import { noticeSum, wasPaid } from './give-back.js';
import { appZone, endLeavesWithdrawal, minimumTermEndsOn, termStart } from './terms.js';

export { remindsBefore, UK_RULES_FROM, ukCovers, ukHoldsAppMail, ukRulesOn } from './uk-hold.js';

export type UkNoticeDeps = MirrorDeps & {
  /** How the app speaks for itself: its name, where a reply goes, its phone (`outbox/sender.ts` `appContact`). */
  contact?: ((connectionId: string, appKey: string) => Promise<{ name: string | null; phone: string | null; replyTo: string | null }>) | undefined;
  logger?: { warn(obj: Record<string, unknown>, msg?: string): void } | undefined;
  now?: () => number;
};


/** The member's address, as the member row keeps it; null when it keeps none. */
export async function memberAddress(deps: MirrorDeps, entry: MembershipEntry, membership: Membership): Promise<string | null> {
  if (membership.memberKey === null) return null;
  const row = await deps.sources.readRow(membership.connectionId, entry.members, membership.memberKey).catch(() => null);
  const value = row?.[entry.member.email];
  return typeof value === 'string' && value.includes('@') ? value.trim() : null;
}

/** A sum in its currency, as a person reads it in their language. */
export function moneyText(amount: string, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(`${locale.replace('_', '-')}-u-nu-latn`, { style: 'currency', currency }).format(Number(amount));
  } catch {
    return `${amount} ${currency}`;
  }
}

/** The member's own page in their app, where a service or a mail sends them back; empty while the app has no address. */
export async function memberPageOf(deps: Pick<UkNoticeDeps, 'meta'>, entry: Pick<MembershipEntry, 'returnTo'>, membership: Pick<Membership, 'appKey' | 'connectionId'>): Promise<string> {
  const base = await guestBaseOn({ meta: deps.meta }, membership.appKey, membership.connectionId).catch(() => null);
  return base === null ? '' : `${base.replace(/\/+$/, '')}${entry.returnTo}`;
}

/** What the mail needs of the app: its name, its clock and the member's page. */
export async function appOf(deps: UkNoticeDeps, entry: MembershipEntry, membership: Membership): Promise<{ appName: string; zone: string; page: string; replyTo: string | null; phone: string | null }> {
  const contact = deps.contact === undefined ? null : await deps.contact(membership.connectionId, membership.appKey).catch(() => null);
  const appName = contact?.name ?? membership.appKey;
  const zone = await appZone(deps.meta, membership.connectionId);
  return { appName, zone, page: await memberPageOf(deps, entry, membership), replyTo: contact?.replyTo ?? null, phone: contact?.phone ?? null };
}

/** Sends a notice once; the notice given back when no mail could be queued, so the next run tries again. */
export async function sendOnce(
  deps: UkNoticeDeps,
  membership: Membership,
  kind: MembershipNoticeKind,
  about: number,
  build: (locale: string) => Promise<{ templateKey: string; vars: Record<string, string> }>,
  to: string,
  replyTo: string | null,
  asked: string | null = null,
): Promise<'sent' | 'skip'> {
  const repo = membershipsRepo(deps.meta);
  if (!(await repo.takeNotice(membership.id, kind, about, (deps.now ?? Date.now)()))) return 'skip';
  // The member's language is the app's to know; the notice is sent in the install's own (or the one the member wrote in).
  const locale = asked ?? (await recipientLocale(deps.meta, null).catch(() => 'en_US'));
  const sent = await enqueueEmail({ meta: deps.meta }, { to, always: true, locale, ...(replyTo === null ? {} : { replyTo }), ...(await build(locale)) }).catch(() => null);
  if (sent === null) {
    await repo.giveBackNotice(membership.id, kind, about);
    deps.logger?.warn({ membership: membership.id, kind }, 'a UK notice could not be queued; the next run tries again');
    return 'skip';
  }
  return 'sent';
}

/**
 * The end-of-contract notice (s.261): the day the membership ends and any
 * refund. `endsAt` is that day; `refunded` what was given back, if anything;
 * `owed` what the payment service did not give back; `bank` what waits for the
 * bank to decide a dispute. `nothing`: a withdrawal that nothing comes of, said
 * so. `withdrewAt`: the member withdrew then, after it had ended on `endsAt`.
 */
export async function sendEndingNotice(
  deps: UkNoticeDeps,
  entry: MembershipEntry,
  settings: Pick<MembershipSettings, 'ukRules'> | null | undefined,
  membership: Membership,
  input: { endsAt: number; refunded?: string | null; owed?: string | null; bank?: string | null; nothing?: boolean; withdrewAt?: number | null },
): Promise<'sent' | 'skip'> {
  if (!ukCovers(membership)) return 'skip';
  const own = settings === undefined ? await membershipsRepo(deps.meta).settingsFor(membership).catch(() => null) : settings;
  if (!(await ukRulesOn(deps.meta, own))) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  // A withdrawal after the end is news of its own, whatever was said of the end.
  return await sendOnce(deps, membership, 'ending', input.withdrewAt ?? input.endsAt, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const said = (sum: string | null | undefined) => (sum == null || /^0+(\.0+)?$/.test(sum) ? null : moneyText(sum, membership.currency, locale));
    return { templateKey: MEMBERSHIP_ENDING_TEMPLATE_KEY, vars: { appName: app.appName, ...ukEndingLines(t, { endsOn: dayText(input.endsAt, locale, app.zone), refund: said(input.refunded), owed: said(input.owed), bank: said(input.bank), nothing: input.nothing === true, withdrew: input.withdrewAt != null }) } };
  }, to, app.replyTo);
}

export { endingOf } from './states.js';

/** Two sums in one currency's decimals, added exactly. */
export function addAmounts(a: string, b: string): string {
  const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
  const minor = (text: string) => {
    const [w = '0', f = ''] = text.split('.');
    return BigInt(w + f.padEnd(scale, '0'));
  };
  const text = (minor(a) + minor(b)).toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

/** The minimum a member pays when they do nothing: the period's price times the periods the term binds them to (one at least), and a joining fee not paid yet. */
export function minimumTotal(plan: Pick<MembershipPlan, 'amount' | 'minimumPeriods' | 'maxPeriods'>, quantity: number, joiningFee: string | null): string {
  const periods = Math.max(1, plan.minimumPeriods ?? 1);
  const each = quantityTimes(plan.amount, quantity);
  const [whole = '0', fraction = ''] = each.split('.');
  const scale = Math.max(fraction.length, joiningFee?.split('.')[1]?.length ?? 0);
  const minor = (text: string) => {
    const [w = '0', f = ''] = text.split('.');
    return BigInt(w + f.padEnd(scale, '0'));
  };
  const total = minor(`${whole}.${fraction}`) * BigInt(periods) + (joiningFee === null ? 0n : minor(joiningFee));
  const text = total.toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

/**
 * The reminder before a trial's first charge (s.258(3)): a trial with a card,
 * not cancelled, whose first charge falls inside the reminder window. Sent
 * once per trial end.
 */
export async function sendTrialReminder(
  deps: UkNoticeDeps,
  entry: MembershipEntry,
  settings: Pick<MembershipSettings, 'ukRules' | 'renewDaysBefore'> | null,
  membership: Membership,
  now: number,
): Promise<'sent' | 'skip'> {
  if (membership.status !== 'trialing' || membership.way !== 'provider' || !membership.trialWithCard || membership.cancelAtPeriodEnd || membership.trialEndsAt === null) return 'skip';
  if (membership.trialEndsAt <= now || !ukCovers(membership)) return 'skip';
  const plan = await readPlan(deps, entry, membership, membership.planKey).catch(() => null);
  if (plan === null) return 'skip';
  const days = renewalNoticeDays(settings?.renewDaysBefore ?? RENEW_DAYS_DEFAULT, plan);
  if (now < membership.trialEndsAt - days * DAY_MS) return 'skip';
  if (!(await ukRulesOn(deps.meta, settings))) return 'skip';
  if (await membershipsRepo(deps.meta).noticeSent(membership.id, 'reminder', membership.trialEndsAt)) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  const first = quantityTimes(membership.priceAmount, membership.quantity);
  // After a change of the app's currency the plan's fee is no sum in the member's, and the one they agreed to is not kept: none is named.
  const fee = plan.currency === membership.currency ? plan.joiningFee : null;
  const next = addInterval(membership.trialEndsAt, plan.interval, plan.intervalCount);
  return await sendOnce(deps, membership, 'reminder', membership.trialEndsAt, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const money = (amount: string) => moneyText(amount, membership.currency, locale);
    return {
      templateKey: MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY,
      vars: {
        appName: app.appName,
        ...ukTrialReminderLines(t, {
          chargeOn: dayText(membership.trialEndsAt!, locale, app.zone),
          // The joining fee is charged with the first period (plan 90 S15).
          amount: money(fee === null ? first : minimumTotal({ amount: first, minimumPeriods: 1, maxPeriods: null }, 1, fee)),
          each: money(first),
          period: plan.interval,
          periods: plan.intervalCount,
          minimum: money(minimumTotal({ ...plan, amount: membership.priceAmount }, membership.quantity, fee)),
          nextOn: plan.maxPeriods === 1 ? null : dayText(next, locale, app.zone),
          cancelBy: dayText(membership.trialEndsAt! - 1, locale, app.zone),
          page: app.page,
          reply: app.replyTo !== null,
          phone: app.phone,
        }),
      },
    };
  }, to, app.replyTo);
}

/** The days ahead of a yearly renewal the extra, earlier reminder goes (s.259(3)). */
export const EARLY_REMINDER_DAYS = 60;
/** The renewal cooling-off period (s.265). */
export const COOLING_OFF_DAYS = 14;

/** How many renewals from `renewal` on fall inside the minimum term: what doing nothing commits the member to (one at least). */
function periodsLeft(membership: Pick<Membership, 'createdAt' | 'startsAt' | 'termMovedBy' | 'paidThrough' | 'pauseUntil'>, plan: Pick<MembershipPlan, 'interval' | 'intervalCount' | 'minimumPeriods'>, renewal: number): number {
  const end = minimumTermEndsOn(membership, plan);
  if (end === null) return 1;
  let count = 0;
  for (let at = renewal; at < end && count < WALK_CAP; at = addInterval(at, plan.interval, plan.intervalCount)) count += 1;
  return Math.max(1, count);
}

/** A sum less another in one currency's decimals, or null when it is not more. */
function moreBy(a: string, b: string): string | null {
  const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
  const minor = (text: string) => {
    const [w = '0', f = ''] = text.split('.');
    return BigInt(w + f.padEnd(scale, '0'));
  };
  const diff = minor(a) - minor(b);
  if (diff <= 0n) return null;
  const text = diff.toString().padStart(scale + 1, '0');
  return scale === 0 ? text : `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}

/** A sum times a count, exactly. */
function times(amount: string, count: number): string {
  return minimumTotal({ amount, minimumPeriods: count, maxPeriods: null }, 1, null);
}

/**
 * The reminder before a statutory renewal (s.258, Sch 23 Pt 3): a running
 * membership not cancelled or pausing, its next renewal one the rules name,
 * inside the reminder window (or, for a yearly plan, the 60 days before it
 * for the extra one). Once per renewal and kind.
 */
export async function sendRenewalReminder(
  deps: UkNoticeDeps,
  entry: MembershipEntry,
  settings: Pick<MembershipSettings, 'ukRules' | 'renewDaysBefore'> | null,
  membership: Membership,
  now: number,
): Promise<'sent' | 'skip'> {
  if (membership.status !== 'active' || membership.way === 'trial' || membership.cancelAtPeriodEnd || membership.endsOn !== null) return 'skip';
  const renewal = membership.renewsOn ?? membership.paidThrough;
  // A pause from this renewal: nothing renews. From a later one, this renewal is charged as ever.
  if (renewal === null || (membership.pauseFrom !== null && membership.pauseFrom <= renewal) || renewal <= now || !ukCovers(membership)) return 'skip';
  // Far from any window: nothing to read.
  if (now < renewal - EARLY_REMINDER_DAYS * DAY_MS) return 'skip';
  const plan = await readPlan(deps, entry, membership, membership.planKey).catch(() => null);
  if (plan === null) return 'skip';
  const days = renewalNoticeDays(settings?.renewDaysBefore ?? RENEW_DAYS_DEFAULT, plan);
  const inWindow = now >= renewal - days * DAY_MS;
  const kind: 'reminder' | 'early-reminder' | null = inWindow ? 'reminder' : isYearly(plan) && days < EARLY_REMINDER_DAYS ? 'early-reminder' : null;
  if (kind === null) return 'skip';
  const base = contractBase(membership);
  if (!remindsBefore(base, renewal, plan)) return 'skip';
  // A plan of a fixed number of periods ends instead of renewing past them.
  if ((await servedOut(deps, entry, membership, plan.maxPeriods)) === 'yes') return 'skip';
  if (!(await ukRulesOn(deps.meta, settings))) return 'skip';
  if (await membershipsRepo(deps.meta).noticeSent(membership.id, kind, renewal)) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  // What the renewal charges: a plan booked for the renewal, the moved price once it applies, else the price paid now.
  // Where the app's currency was changed since, a plan's price now is no sum in theirs: what was told to the service then is charged, else the price they have (`renewLink`).
  const toBe = membership.nextPlanKey === null ? null : await readPlan(deps, entry, membership, membership.nextPlanKey).catch(() => null);
  const told = toBe === null || toBe.currency === membership.currency || membership.provider === null ? null : await membershipsRepo(deps.meta).latestPrice({ ...membership, provider: membership.provider, planKey: toBe.key });
  const booked = toBe === null || toBe.currency === membership.currency ? toBe : told === null ? null : { ...toBe, amount: told.amount };
  const moving = membership.priceMoveFrom !== null && renewal >= membership.priceMoveFrom - DAY_MS;
  const planPrice = plan.currency === membership.currency ? plan.amount : membership.priceAmount;
  // One handed to the service already is charged as it was handed over, whatever the plan costs by now.
  const price = booked?.amount ?? (moving ? ((await handedPrice(deps.meta, membership))?.amount ?? planPrice) : membership.priceAmount);
  const terms = booked ?? plan;
  const amount = quantityTimes(price, membership.quantity);
  const previous = quantityTimes(membership.priceAmount, membership.quantity);
  const next = addInterval(renewal, terms.interval, terms.intervalCount);
  return await sendOnce(deps, membership, kind, renewal, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const money = (sum: string) => moneyText(sum, membership.currency, locale);
    const more = moreBy(amount, previous);
    return {
      templateKey: MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY,
      vars: {
        appName: app.appName,
        ...ukRenewalReminderLines(t, {
          renewOn: dayText(renewal, locale, app.zone),
          amount: money(amount),
          previous: money(previous),
          difference: more === null ? null : money(more),
          lower: more === null && moreBy(previous, amount) !== null,
          each: money(amount),
          period: terms.interval,
          periods: terms.intervalCount,
          minimum: money(times(amount, periodsLeft(membership, plan, renewal))),
          nextOn: dayText(next, locale, app.zone),
          cancelBy: dayText(renewal - 1, locale, app.zone),
          page: app.page,
          reply: app.replyTo !== null,
          phone: app.phone,
        }),
      },
    };
  }, to, app.replyTo);
}

/**
 * The paid period a renewal cooling-off runs for (s.265): the period paid
 * at a yearly plan's renewal, or the first paid after a trial, whose 14 days
 * run now. Null for any other, and where the rules do not apply.
 */
export async function coolingOffPeriod(
  deps: Pick<UkNoticeDeps, 'meta' | 'sources'>,
  entry: MembershipEntry,
  settings: Pick<MembershipSettings, 'ukRules'> | null | undefined,
  membership: Membership,
  now: number,
): Promise<{ period: MembershipPeriod; afterTrial: boolean } | null> {
  // Ended meanwhile by its business or by itself: the 14 days run on. Asked again once withdrawn from, it answers the same.
  if ((!endLeavesWithdrawal(membership) && membership.withdrawal !== 'renewal') || membership.way === 'trial' || !ukCovers(membership)) return null;
  const repo = membershipsRepo(deps.meta);
  const periods = (await repo.periodsOf(membership.id)).filter((one) => one.kind === 'period' && wasPaid(one) && one.startsAt <= now && now < one.startsAt + COOLING_OFF_DAYS * DAY_MS);
  if (periods.length === 0) return null;
  const period = periods.sort((a, b) => b.startsAt - a.startsAt)[0]!;
  const afterTrial = membership.trialEndsAt !== null && Math.abs(period.startsAt - membership.trialEndsAt) < DAY_MS;
  // The first period of a membership with no trial is the sign-up's own withdrawal period, not a renewal.
  const renewed = period.startsAt > termStart(membership) + DAY_MS;
  if (!afterTrial) {
    if (!renewed) return null;
    const plan = await readPlan(deps as never, entry, membership, membership.planKey).catch(() => null);
    if (plan === null || !isYearly(plan)) return null;
  }
  const own = settings === undefined ? await repo.settingsFor(membership).catch(() => null) : settings;
  if (!(await ukRulesOn(deps.meta, own))) return null;
  return { period, afterTrial };
}

/** The renewal cooling-off notice, on the first day of its 14 (or as soon as the hourly run comes). Once per period. */
export async function sendCoolingOff(deps: UkNoticeDeps, entry: MembershipEntry, settings: Pick<MembershipSettings, 'ukRules'> | null, membership: Membership, now: number): Promise<'sent' | 'skip'> {
  if (membership.status !== 'active' || membership.cancelAtPeriodEnd) return 'skip';
  const found = await coolingOffPeriod(deps, entry, settings, membership, now);
  if (found === null) return 'skip';
  const repo = membershipsRepo(deps.meta);
  if (await repo.noticeSent(membership.id, 'cooling-off', found.period.startsAt)) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  const until = found.period.startsAt + COOLING_OFF_DAYS * DAY_MS;
  return await sendOnce(deps, membership, 'cooling-off', found.period.startsAt, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    return {
      templateKey: MEMBERSHIP_COOLING_OFF_TEMPLATE_KEY,
      vars: {
        appName: app.appName,
        ...ukCoolingOffLines(t, { startedOn: dayText(found.period.startsAt, locale, app.zone), until: dayText(until, locale, app.zone), afterTrial: found.afterTrial, page: app.page, reply: app.replyTo !== null, phone: app.phone }),
      },
    };
  }, to, app.replyTo);
}

/** One membership's notices in the hourly run: the end of one cancelled, the reminders before a trial's charge and a renewal, the cooling-off. */
export async function ukNoticesOf(deps: UkNoticeDeps, entry: MembershipEntry, settings: MembershipSettings, membership: Membership, now: number): Promise<number> {
  if (!ukCovers(membership)) return 0;
  let sent = 0;
  const end = endingOf(membership);
  // Ending by a notice: with what is given back on that day.
  const back = end === null || noticeEndOf(membership) !== end ? null : await noticeSum(deps.meta, await membershipsRepo(deps.meta).periodsOf(membership.id), end, await appZone(deps.meta, membership.connectionId));
  if (end !== null && (await sendEndingNotice(deps, entry, settings, membership, { endsAt: end, refunded: back })) === 'sent') sent += 1;
  if ((await sendTrialReminder(deps, entry, settings, membership, now)) === 'sent') sent += 1;
  if ((await sendRenewalReminder(deps, entry, settings, membership, now)) === 'sent') sent += 1;
  if ((await sendCoolingOff(deps, entry, settings, membership, now)) === 'sent') sent += 1;
  return sent;
}
