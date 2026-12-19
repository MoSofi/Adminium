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
 * The six-monthly reminders, the extra yearly one and the renewal
 * cooling-off follow later.
 *
 * Product research, not legal advice.
 */
import { addInterval } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { connectionTenantConfig, membershipsRepo, type Membership, type MembershipSettings, type MetaDb } from '@adminium/meta';

import { translatorForLocale, ukEndingLines, ukTrialReminderLines } from '../email/builtins.js';
import { MEMBERSHIP_ENDING_TEMPLATE_KEY, MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import { businessCountry } from '../privacy/business.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { guestBaseOn } from '../public-api/guest-base.js';
import { readPlan } from './link.js';
import { dayText } from './moments.js';
import type { MirrorDeps } from './mirror.js';
import { quantityTimes, renewalNoticeDays, type MembershipPlan } from './plans.js';
import { DAY_MS, RENEW_DAYS_DEFAULT } from './states.js';

/** The first moment the UK rules reach: a membership made before it never does (s.275(3)). */
export const UK_RULES_FROM = Date.UTC(2027, 0, 1);

export type UkNoticeDeps = MirrorDeps & {
  /** How the app speaks for itself: its name, where a reply goes, its phone (`outbox/sender.ts` `appContact`). */
  contact?: ((connectionId: string, appKey: string) => Promise<{ name: string | null; phone: string | null; replyTo: string | null }>) | undefined;
  logger?: { warn(obj: Record<string, unknown>, msg?: string): void } | undefined;
  now?: () => number;
};

/** Whether the UK rules apply to this member table: its own setting, else the business's country. */
export async function ukRulesOn(meta: MetaDb, settings: Pick<MembershipSettings, 'ukRules'> | null): Promise<boolean> {
  if (settings?.ukRules === 'on') return true;
  if (settings?.ukRules === 'off') return false;
  return (await businessCountry(meta).catch(() => null)) === 'GB';
}

/** Whether a membership is one the UK rules reach: made on or after 1 January 2027 (a rehearsal's too, so it can be walked). */
export function ukCovers(membership: Pick<Membership, 'createdAt'>): boolean {
  return membership.createdAt >= UK_RULES_FROM;
}

/** The member's address, as the member row keeps it; null when it keeps none. */
async function memberAddress(deps: MirrorDeps, entry: MembershipEntry, membership: Membership): Promise<string | null> {
  if (membership.memberKey === null) return null;
  const row = await deps.sources.readRow(membership.connectionId, entry.members, membership.memberKey).catch(() => null);
  const value = row?.[entry.member.email];
  return typeof value === 'string' && value.includes('@') ? value.trim() : null;
}

/** A sum in its currency, as a person reads it in their language. */
function moneyText(amount: string, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(`${locale.replace('_', '-')}-u-nu-latn`, { style: 'currency', currency }).format(Number(amount));
  } catch {
    return `${amount} ${currency}`;
  }
}

/** What the mail needs of the app: its name, its clock and the member's page. */
async function appOf(deps: UkNoticeDeps, entry: MembershipEntry, membership: Membership): Promise<{ appName: string; zone: string; page: string; replyTo: string | null; phone: string | null }> {
  const contact = deps.contact === undefined ? null : await deps.contact(membership.connectionId, membership.appKey).catch(() => null);
  const appName = contact?.name ?? membership.appKey;
  const zone = (await connectionTenantConfig(deps.meta, membership.connectionId).catch(() => null))?.timezone ?? 'UTC';
  const base = await guestBaseOn({ meta: deps.meta }, membership.appKey, membership.connectionId).catch(() => null);
  return { appName, zone, page: base === null ? '' : `${base.replace(/\/+$/, '')}${entry.returnTo}`, replyTo: contact?.replyTo ?? null, phone: contact?.phone ?? null };
}

/** Sends a notice once; the notice given back when no mail could be queued, so the next run tries again. */
async function sendOnce(
  deps: UkNoticeDeps,
  membership: Membership,
  kind: 'ending' | 'reminder',
  about: number,
  build: (locale: string) => Promise<{ templateKey: string; vars: Record<string, string> }>,
  to: string,
  replyTo: string | null,
): Promise<'sent' | 'skip'> {
  const repo = membershipsRepo(deps.meta);
  if (!(await repo.takeNotice(membership.id, kind, about, (deps.now ?? Date.now)()))) return 'skip';
  // The member's language is the app's to know; the notice is sent in the install's own.
  const locale = await recipientLocale(deps.meta, null).catch(() => 'en_US');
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
 * refund. `endsAt` is that day; `refunded` what was given back, if anything.
 */
export async function sendEndingNotice(
  deps: UkNoticeDeps,
  entry: MembershipEntry,
  settings: Pick<MembershipSettings, 'ukRules'> | null | undefined,
  membership: Membership,
  input: { endsAt: number; refunded?: string | null },
): Promise<'sent' | 'skip'> {
  if (!ukCovers(membership)) return 'skip';
  const own = settings === undefined ? await membershipsRepo(deps.meta).settingsFor(membership).catch(() => null) : settings;
  if (!(await ukRulesOn(deps.meta, own))) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  return await sendOnce(deps, membership, 'ending', input.endsAt, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const refund = input.refunded == null || /^0+(\.0+)?$/.test(input.refunded) ? null : moneyText(input.refunded, membership.currency, locale);
    return { templateKey: MEMBERSHIP_ENDING_TEMPLATE_KEY, vars: { appName: app.appName, ...ukEndingLines(t, { endsOn: dayText(input.endsAt, locale, app.zone), refund }) } };
  }, to, app.replyTo);
}

/** The end a cancelled membership comes to, as the notice names it: the later day asked for, else what was paid (or the trial). */
export function endingOf(membership: Pick<Membership, 'endsOn' | 'paidThrough' | 'trialEndsAt' | 'status' | 'cancelAtPeriodEnd'>): number | null {
  if (!(membership.cancelAtPeriodEnd || membership.status === 'cancelling' || membership.endsOn !== null)) return null;
  return membership.endsOn ?? membership.paidThrough ?? membership.trialEndsAt;
}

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
  const fee = plan.joiningFee;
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

/** One membership's notices in the hourly run: the end of one cancelled, the reminder before a trial's charge. */
export async function ukNoticesOf(deps: UkNoticeDeps, entry: MembershipEntry, settings: MembershipSettings, membership: Membership, now: number): Promise<number> {
  if (!ukCovers(membership)) return 0;
  let sent = 0;
  const end = endingOf(membership);
  if (end !== null && (await sendEndingNotice(deps, entry, settings, membership, { endsAt: end })) === 'sent') sent += 1;
  if ((await sendTrialReminder(deps, entry, settings, membership, now)) === 'sent') sent += 1;
  return sent;
}
