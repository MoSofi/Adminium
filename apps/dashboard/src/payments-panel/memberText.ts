// SPDX-License-Identifier: MIT
/**
 * The membership screens' small rules, shared by the Studio tab and the member
 * panel: how a day reads, a period's span, the earliest day a date picker
 * offers, which chip a membership wears. No words here: each screen says them
 * in its own namespace.
 */
import type { MemberView, PeriodView } from './memberPanelApi.js';

/** A day as the comps write it ("Fri 18 Sep"): the engine's moment, in this browser's time. */
export function dayOf(iso: string, locale: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(at));
}

/** A day and its time: "Mon 21 Sep, 10:40". */
export function dayTimeOf(iso: string, locale: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

/** The last day an instant closes ("paid through Tue 13 Oct" gives access until Mon 12 Oct). */
export function lastDayOf(iso: string, locale: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return dayOf(new Date(at - 1).toISOString(), locale);
}

/** When a cancelled membership is over: the end of what is paid, or the end of the day its member's notice runs out when that is sooner. */
export function endOf(membership: Pick<MemberView, 'paidThrough' | 'endsAt'>): string | null {
  const { paidThrough, endsAt } = membership;
  if (endsAt == null || paidThrough === null || Date.parse(endsAt) >= Date.parse(paidThrough)) return paidThrough;
  // The member has the last day whole: it is over a moment after it.
  return new Date(Date.parse(endsAt) + 1).toISOString();
}

/** A period's days, first to last: "13 Sep – 12 Oct" (the year only when it changes). */
export function spanOf(period: Pick<PeriodView, 'startsAt' | 'endsAt'>, locale: string): string {
  const from = new Date(Date.parse(period.startsAt));
  const to = new Date(Date.parse(period.endsAt) - 1);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return `${period.startsAt} – ${period.endsAt}`;
  const year = from.getFullYear() !== to.getFullYear();
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' as const } : {}) });
  return `${format.format(from)} – ${format.format(to)}`;
}

/** One day ("8 Sep"), for a joining fee's row. */
export function oneDayOf(iso: string, locale: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(at));
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** A day `days` from today, as a date input reads it (`YYYY-MM-DD`, this browser's calendar). */
export function dayInput(days: number, now: Date = new Date()): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${String(day.getFullYear())}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/**
 * The end of a chosen day, as the instant the server takes. The end, not the
 * start: "ends on Fri 18 Sep" keeps the whole of that day, and a day three
 * days ahead is then always at least three days away (the server's rule).
 */
export function endOfDay(day: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) return null;
  const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 0);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** The least notice a member gets of an earlier end: three days. */
export const NOTICE_DAYS = 3;

export type MemberChip = 'current' | 'trial' | 'pastDue' | 'lapsed' | 'pausing' | 'paused' | 'ending' | 'ended' | 'signupOpen' | 'signupClosed' | 'firstPayment' | 'scheduled';

/**
 * The chip a membership wears. "Pausing" is a pause booked from the
 * end of what is paid while it still runs; "Ending" is a cancel at the
 * period's end; "Sign-up open" a join still open at the service; a pay-link
 * membership not yet paid waits for its first payment; "Starts later" one
 * joined with its first day still ahead.
 */
export function chipOf(membership: Pick<MemberView, 'status' | 'way' | 'pauseFrom' | 'cancelAtPeriodEnd' | 'signupOpen'>): MemberChip {
  if (membership.status === 'ended') return 'ended';
  if (membership.signupOpen) return 'signupOpen';
  if (membership.status === 'pending') return membership.way === 'link' ? 'firstPayment' : 'signupClosed';
  if (membership.status === 'paused') return 'paused';
  if (membership.pauseFrom !== null) return 'pausing';
  if (membership.cancelAtPeriodEnd || membership.status === 'cancelling') return 'ending';
  if (membership.status === 'scheduled') return 'scheduled';
  if (membership.status === 'trialing') return 'trial';
  if (membership.status === 'past_due') return 'pastDue';
  if (membership.status === 'lapsed') return 'lapsed';
  return 'current';
}

export const CHIP_TONES: Record<MemberChip, 'pos' | 'info' | 'warn' | 'danger' | 'neutral'> = {
  current: 'pos',
  trial: 'info',
  pastDue: 'warn',
  lapsed: 'danger',
  pausing: 'neutral',
  paused: 'neutral',
  ending: 'warn',
  ended: 'neutral',
  signupOpen: 'info',
  signupClosed: 'neutral',
  firstPayment: 'info',
  scheduled: 'info',
};
