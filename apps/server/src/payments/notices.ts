// SPDX-License-Identifier: MIT
/**
 * Telling the people who manage payments: one notice per thing, in each
 * reader's own language.
 *
 * Every payment manager (each role granting `payments.manage`, and every
 * Super Admin) is told, through the notifications system and its email leg.
 * The words are chosen per reader, from the `payments` words, when the
 * notice is written: the notification centre shows what is stored.
 *
 * TOLD ONCE. Each notice names what it is about (`landed:<attempt>`,
 * `key-refused:<service>:<mode>:<check time>`); the first writer claims that
 * name in the payment settings, in every process, and the others stay
 * quiet. The claims are dropped after 90 days.
 *
 * Kinds (the notice's `kind`, which is also what a person's notification
 * settings switch on and off):
 *   - `payments.landed`      a payment arrived and was recorded (a late SEPA success too);
 *   - `payments.needs-look`  a payment arrived and something did not follow:
 *                            not recorded, not the amount asked, after a void, twice,
 *                            in the other mode, or its recorded row went missing;
 *   - `payments.key-refused` a service refused its key: payments are paused;
 *   - `payments.webhook`     a service's webhook has gone quiet;
 *   - `payments.reads`       the sweep slowed: half the provider's read allowance is used;
 *   - `payments.keys-removed` a person removed a service's keys (Disconnect);
 *   - `payments.refund-failed`, `payments.dispute` (refunds and disputes say these);
 *   - `payments.card-testing` declines from many addresses paused the payments apps start;
 *   - `payments.auto-refund`  a free cancellation's money went back by itself (`refundOn`).
 */
import { paymentSettingsRepo, permissionsRepo, rolesRepo, usersRepo, type MetaDb, type PaymentAttempt } from '@adminium/meta';
import { z } from 'zod';

import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { serviceMark } from './service-name.js';

export const NOTICE_KINDS = ['payments.landed', 'payments.needs-look', 'payments.key-refused', 'payments.webhook', 'payments.reads', 'payments.keys-removed', 'payments.refund-failed', 'payments.dispute', 'payments.card-testing', 'payments.auto-refund'] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** The words of a notice: a key under `payments:notice.` for the title and one for the body, with their values. */
export interface NoticeWords {
  title: { key: string; fallback: string };
  body: { key: string; fallback: string };
  values: Record<string, string>;
  /** What the payment service said of it, in its own words: quoted after the body. */
  said?: string | null;
}

/** How much of a service's own words a notice quotes. */
const SAID_MAX = 300;
const SERVICE_SAID = { key: 'serviceSaid', fallback: 'The payment service said: “{said}”' };

/**
 * Everyone who may manage payments: each role granting `payments.manage`, and every Super Admin. `owners` narrows it
 * to the Super Admins (what only the business's owner reads: a member's serious reason), `others` to the rest.
 */
export async function paymentManagers(meta: MetaDb, audience: 'all' | 'owners' | 'others' = 'all'): Promise<string[]> {
  const roles = rolesRepo(meta);
  const roleIds = new Set<string>();
  const superAdmin = await roles.findBySlug('super-admin');
  if (superAdmin !== null && audience !== 'others') roleIds.add(superAdmin.id);
  for (const grant of audience === 'owners' ? [] : await permissionsRepo(meta).listForResource('system', 'payments.manage')) {
    if ((grant.actions as { allowed?: boolean }).allowed === true && grant.roleId !== superAdmin?.id) roleIds.add(grant.roleId);
  }
  const owners = audience === 'others' && superAdmin !== null ? new Set(await roles.usersInRole(superAdmin.id)) : new Set<string>();
  const people = new Set<string>();
  for (const roleId of roleIds) for (const userId of await roles.usersInRole(roleId)) if (!owners.has(userId)) people.add(userId);
  const active: string[] = [];
  for (const userId of people) {
    const user = await usersRepo(meta).findById(userId);
    if (user !== null && user.status === 'active') active.push(userId);
  }
  return active.sort();
}

/** How long a "told once" claim is kept. */
export const NOTICE_CLAIM_DAYS = 90;
export const NOTICE_CLAIM_PREFIX = 'notice:';

const claimSchema = z.object({ at: z.number() }).strict();

export interface NoticeDeps {
  meta: MetaDb;
  hub?: NotificationPublisher;
  now?: () => number;
}

/** A provider's name as a reader sees it. */
export function providerName(key: string): string {
  return serviceMark(key);
}

/** An amount in the reader's language, Latin digits, at the amount's own decimals. */
export function noticeMoney(amount: string, currency: string, locale: string): string {
  const decimals = (amount.split('.')[1] ?? '').length;
  try {
    // The decimal string itself: exact, where a Number would round past 15 digits.
    return new Intl.NumberFormat(`${locale.replace('_', '-')}-u-nu-latn`, { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount as `${number}`);
  } catch {
    return `${currency} ${amount}`;
  }
}

/** A day in the reader's language ("14 Nov"), Latin digits. */
export function noticeDay(at: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(`${locale.replace('_', '-')}-u-nu-latn`, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(at));
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

/** The words for a payment marked "Refund owed": how much, and for what. */
export function owedWords(attempt: Pick<PaymentAttempt, 'mode' | 'takenCurrency' | 'currency' | 'payableLabel'>, amount: string, locale: string, said: string | null = null): NoticeWords {
  if (attempt.mode !== 'live') return testOwedWords(attempt.payableLabel, noticeMoney(amount, attempt.takenCurrency ?? attempt.currency, locale), said);
  return {
    title: { key: 'memberships.refundOwedTitle', fallback: 'A refund is owed' },
    body: { key: 'look.refundOwed', fallback: '{amount} is owed back for {label}, and nothing sends it by itself. Refund it, or pay it another way.' },
    values: { amount: noticeMoney(amount, attempt.takenCurrency ?? attempt.currency, locale), label: attempt.payableLabel },
    said,
  };
}

/** A test payment's refund that was not made: told as a test, for no money is owed to anybody. */
export function testOwedWords(label: string, amount: string, said: string | null = null): NoticeWords {
  return {
    title: { key: 'look.titleTest', fallback: 'A test payment needs a look' },
    body: { key: 'look.refundOwedTest', fallback: 'The refund of {amount} for {label} was not made. It is a test payment: no money is owed.' },
    values: { amount, label },
    said,
  };
}

/** What the watch tells of a payment marked "Refund owed" under. */
export const owedAbout = (attemptId: string): string => `look:${attemptId}:REFUND_OWED`;

/** Takes the watch's name for a mark. False where a mark set then was told of since. */
async function firstOfMark(docs: ReturnType<typeof paymentSettingsRepo>, mark: { attemptId: string; at: number }, at: number): Promise<boolean> {
  const name = `${NOTICE_CLAIM_PREFIX}${owedAbout(mark.attemptId)}`;
  if (await docs.claim(name, claimSchema, { at }, at)) return true;
  const told = await docs.get(name, claimSchema);
  if (told !== null && told.at >= mark.at) return false;
  await docs.set(name, claimSchema, { at }, at);
  return true;
}

/** When the payment managers were last told that a refund of this payment is owed; null for never. */
export async function owedToldAt(meta: MetaDb, attemptId: string): Promise<number | null> {
  return (await paymentSettingsRepo(meta).get(`${NOTICE_CLAIM_PREFIX}${owedAbout(attemptId)}`, claimSchema))?.at ?? null;
}

/**
 * Tells every payment manager once about `about`. `words` is built per
 * reader (amounts and days are in their language). Best effort: a notice
 * that cannot be written never undoes what it reports. Returns how many were
 * told (0 when it was told before).
 *
 * `mark`: the notice is of a payment marked "Refund owed" at that moment. The
 * watch tells of such a mark too, under a name of its own: whoever finds it
 * first tells it, and the other says nothing.
 */
export async function tellPaymentManagers(
  deps: NoticeDeps,
  notice: { kind: NoticeKind | 'payments.money-redirect'; about: string; urgent?: boolean; actionUrl?: string; actorLabel?: string | null; actorId?: string | null; audience?: 'all' | 'owners' | 'others'; mark?: { attemptId: string; at: number } | undefined; words: (locale: string) => NoticeWords },
): Promise<number> {
  const at = (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const claimName = `${NOTICE_CLAIM_PREFIX}${notice.about}`;
  // Who to tell first: a notice claimed and then told to nobody (the lookup failed) would be lost for good.
  let managers: string[];
  try {
    managers = await paymentManagers(deps.meta, notice.audience ?? 'all');
  } catch {
    return 0;
  }
  if (managers.length === 0) return 0;
  try {
    if (!(await docs.claim(claimName, claimSchema, { at }, at))) return 0;
    if (notice.mark !== undefined && !(await firstOfMark(docs, notice.mark, at))) return 0;
  } catch {
    return 0;
  }
  let told = 0;
  for (const userId of managers) {
    try {
      const i18n = await translatorFor(deps.meta, userId);
      const locale = String(i18n.language || 'en-US');
      const words = notice.words(locale);
      // i18n-dynamic-key: each notice names its own words under `payments:notice.`, with the English beside them (a test holds the two together).
      const say = (part: { key: string; fallback: string }) => i18n.t(`payments:notice.${part.key}`, { defaultValue: part.fallback, ...words.values, said: words.said?.slice(0, SAID_MAX) ?? '' });
      await notify(
        deps.meta,
        { userId, kind: notice.kind, ...(notice.actorLabel == null ? {} : { actorLabel: notice.actorLabel }), ...(notice.actorId == null ? {} : { actorId: notice.actorId }), title: say(words.title), body: words.said == null || words.said === '' ? say(words.body) : `${say(words.body)} ${say(SERVICE_SAID)}`, actionUrl: notice.actionUrl ?? '/studio/payments' },
        { urgent: notice.urgent === true, at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
      );
      told += 1;
    } catch {
      // One person's notice failing never stops the others'.
    }
  }
  // Told to nobody: let the claim go, so the next run tries again.
  if (told === 0) for (const name of [claimName, ...(notice.mark === undefined ? [] : [`${NOTICE_CLAIM_PREFIX}${owedAbout(notice.mark.attemptId)}`])]) await docs.remove(name).catch(() => undefined);
  return told;
}

/** Which of these notices were told already: one read, so a run does not try hundreds of claims it would lose. */
export async function toldAlready(meta: MetaDb, abouts: readonly string[]): Promise<Set<string>> {
  const names = await paymentSettingsRepo(meta).existing(abouts.map((about) => `${NOTICE_CLAIM_PREFIX}${about}`));
  return new Set([...names].map((name) => name.slice(NOTICE_CLAIM_PREFIX.length)));
}

/** Drops "told once" claims older than the keep: the same thing is not told twice within it. */
export async function gcNoticeClaims(meta: MetaDb, at: number): Promise<number> {
  return paymentSettingsRepo(meta).gcPrefix(NOTICE_CLAIM_PREFIX, at - NOTICE_CLAIM_DAYS * 86_400_000);
}
