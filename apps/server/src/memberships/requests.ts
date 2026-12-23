// SPDX-License-Identifier: MIT
/**
 * CANCELLATIONS STAFF DECIDE OR RECORD, and the last word to a member whose
 * membership the unsigned cancel page ended.
 *
 * ── A SERIOUS REASON (§ 314 BGB) ───────────────────────────────────────────
 * An extraordinary cancel, from the cancel page or a letter staff recorded,
 * is never decided by the engine: the ordinary cancel at the earliest end is
 * set at once as the member's fallback, and a request waits in the owner's
 * list (Payments → Memberships). Only the owners (Super Admins) read the
 * reason and decide, since a serious reason is often a medical one. They
 * accept it — the membership ends at once, the unused part refunded as
 * pre-filled, or on the day the member asked — or refuse it, saying why, and
 * the ordinary end stands. Either way the member is mailed the decision at
 * the address it came from (a letter's: the address on file).
 *
 * ── A LETTER OR AN E-MAIL ──────────────────────────────────────────────────
 * A cancellation that reached the business another way is recorded by staff
 * with the moment it arrived (§ 309 Nr. 13 BGB: text form suffices). That
 * moment, not the day it was typed in, decides the end: the end of the
 * period that ran then, or of the minimum term. One whose end has passed
 * meanwhile (a renewal charged after it arrived) ends now, the renewed part
 * given back. The member is sent the receipt the cancel page sends.
 *
 * ── NOT YOU? ───────────────────────────────────────────────────────────────
 * Anyone who knows an address and a first name can use the cancel page. So
 * three days before a membership cancelled there ends, the member is mailed
 * at the address on file: it ends then, because of a cancellation received
 * then, and signing in keeps it; or, at a service that ends only at once, that
 * nothing can.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type DsnCrypto, type Membership, type MembershipCancelRequest, type MembershipPeriod } from '@adminium/meta';

import { cancelDecisionLines, cancelReceivedLines, formEndingLines, translatorForLocale } from '../email/builtins.js';
import { MEMBERSHIP_CANCEL_DECISION_TEMPLATE_KEY, MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY, MEMBERSHIP_FORM_ENDING_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { tellPaymentManagers } from '../payments/notices.js';
import { canTakeBack, cancelTakesAt, endByNotice, type ActionAnswer, type ActionDeps } from './actions.js';
import { cancelDeclared, endOfDay, noticeBack, recordSeriousRequest } from './cancel-form.js';
import { readPlan } from './link.js';
import { dayText, momentText } from './moments.js';
import { cancelEnds } from './notice-end.js';
import type { MembershipPlan } from './plans.js';
import { tellRequest } from './request-rows.js';
import { entryOf } from './settle.js';
import { cancelNow, refundAfterEnd, runningPeriod, unusedPart, type RefundFn, type EndRefund } from './staff.js';
import { DAY_MS } from './states.js';
import { appZone } from './terms.js';
import { appOf, endingOf, memberAddress, moneyText, sendOnce, type UkNoticeDeps } from './uk.js';

/** How long before its end a membership cancelled on the cancel page is told so once more. */
export const FORM_ENDING_DAYS = 3;
/** The longest a refusal's reason may be. */
export const DECISION_NOTE_MAX = 1000;

export type RequestDeps = ActionDeps & Pick<UkNoticeDeps, 'contact' | 'logger'> & { crypto: DsnCrypto; hub?: NotificationPublisher | undefined };

const refused = (message: string): Extract<ActionAnswer, { ok: false }> => ({ ok: false, code: 'NOT_NOW', message });

type Ran = Pick<MembershipPeriod, 'kind' | 'state' | 'startsAt' | 'endsAt'>;
/** The paid period that ran at a moment. */
const periodAt = (periods: readonly Ran[], at: number): Ran | undefined => periods.find((one) => one.kind === 'period' && (one.state === 'paid' || one.state === 'refunded') && one.startsAt <= at && one.endsAt > at);

/**
 * The earliest end of a cancel as of the moment it arrived: the end of the
 * paid period that ran then (else what is paid now), or of the minimum term.
 */
export function earliestFromReceipt(
  membership: Pick<Membership, 'paidThrough' | 'createdAt'> & Partial<Pick<Membership, 'startsAt' | 'termMovedBy' | 'pauseUntil'>>,
  plan: Pick<MembershipPlan, 'minimumPeriods' | 'interval' | 'intervalCount'> | null,
  periods: readonly Ran[],
  receivedAt: number,
): number | null {
  return cancelTakesAt({ ...membership, paidThrough: periodAt(periods, receivedAt)?.endsAt ?? membership.paidThrough }, plan);
}

/**
 * A cancellation that arrived by letter or e-mail, recorded by staff with
 * the moment it arrived. Answers when it ends, and whether a serious reason
 * now waits for the owner.
 */
export async function recordLetter(
  deps: RequestDeps & { refund: RefundFn },
  entry: MembershipEntry,
  membership: Membership,
  input: { receivedAt: number; kind: 'ordinary' | 'extraordinary'; reason: string | null; endsOn: string | null; locale: string },
): Promise<({ ok: true; endsAt: number | null; request: boolean } & EndRefund) | Extract<ActionAnswer, { ok: false }>> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  if (input.receivedAt > now + 60_000) return refused('The moment it arrived cannot be later than now.');
  if (input.receivedAt < membership.createdAt) return refused('It arrived before this membership started.');
  if (membership.status === 'ended' || membership.status === 'pending') return refused('This membership has ended.');
  const reason = input.kind === 'extraordinary' ? (input.reason?.trim() ?? '') : '';
  if (input.kind === 'extraordinary' && reason === '') return refused('Say the serious reason.');
  const zone = await appZone(deps.meta, membership.connectionId);
  const plan = await readPlan(deps, entry, membership, membership.planKey);
  const wished = input.endsOn === null ? null : endOfDay(input.endsOn, zone);
  const periods = await repo.periodsOf(membership.id);
  const ends = cancelEnds(membership, plan, { receivedAt: input.receivedAt, zone, wished, ran: periodAt(periods, input.receivedAt)?.endsAt ?? null });
  // Without a notice, the end of what was paid when it arrived; with one, the sooner day.
  const earliest = ends.noticeEnd ?? earliestFromReceipt(membership, plan, periods, input.receivedAt);
  const ending = membership.cancelAtPeriodEnd || membership.status === 'cancelling' || membership.endsOn !== null;
  let endsAt: number | null;
  let final = false;
  let over = false;
  let back: EndRefund = {};
  /** What the receipt says goes back for the days after a notice, what of it is owed, and what waits for the bank. */
  let after: { refund: string | null; owed: string | null; bank: string | null } = { refund: null, owed: null, bank: null };
  if (!ending && earliest !== null && earliest <= now && membership.way !== 'trial') {
    // Its end passed while it waited: ended now, what was paid for the days after that end given back.
    if (ends.noticeEnd === null) {
      const running = await runningPeriod(deps, membership, now);
      const unused = running === null || running.attemptId === null ? null : unusedPart(running, Math.max(earliest, running.startsAt));
      const answer = await cancelNow(deps, entry, membership, unused !== null && /^0+(\.0+)?$/.test(unused) ? null : unused);
      if (!answer.ok) return answer as Extract<ActionAnswer, { ok: false }>;
      back = refundOf(answer);
    } else {
      // By a notice, all that is paid for after it goes back, an upgrade's difference too.
      const answer = await endByNotice(deps, entry, membership, ends.noticeEnd);
      if (!answer.ok) return answer;
      after = { refund: answer.refunded, owed: answer.owed?.amount ?? null, bank: answer.bank };
      if (after.refund !== null || after.owed !== null || after.bank !== null) back = { refunded: after.refund !== null, ...(after.refund === null ? {} : { amount: after.refund }), ...(answer.owed === null ? {} : { owed: answer.owed }), ...(after.bank === null ? {} : { bank: after.bank }) };
    }
    endsAt = now;
    over = true;
  } else {
    const done = await cancelDeclared(deps, entry, membership, { plan, earliest: ends.noticeEnd === null ? earliest : ends.paid, wished, noticeEnd: ends.noticeEnd, by: 'letter', receivedAt: input.receivedAt });
    if (done.outcome === 'look') return refused('This membership cannot be cancelled now.');
    endsAt = done.endsAt;
    final = done.final;
    after = { refund: (await noticeBack(deps.meta, membership.id, zone))?.amount ?? null, owed: null, bank: null };
  }
  // The receipt the cancel page sends, to the address on file, with the moment it arrived.
  const to = await memberAddress(deps, entry, membership);
  if (to !== null) {
    const app = await appOf(deps, entry, membership);
    const { t } = await translatorForLocale(deps.meta, input.locale);
    const lines = cancelReceivedLines(t, {
      endsOn: endsAt === null ? null : dayText(endsAt, input.locale, zone),
      final,
      over,
      refund: after.refund === null ? null : moneyText(after.refund, membership.currency, input.locale),
      owed: after.owed === null ? null : moneyText(after.owed, membership.currency, input.locale),
      bank: after.bank === null ? null : moneyText(after.bank, membership.currency, input.locale),
      kind: input.kind,
      reason: reason === '' ? null : reason,
      plan: plan?.name ?? null,
      wished: wished === null ? null : dayText(wished, input.locale, zone),
    });
    await enqueueEmail(
      { meta: deps.meta },
      { to, templateKey: MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY, locale: input.locale, always: true, ...(app.replyTo === null ? {} : { replyTo: app.replyTo }), vars: { appName: app.appName, receivedAt: momentText(input.receivedAt, input.locale, zone), ...lines } },
    ).catch(() => null);
  }
  if (input.kind !== 'extraordinary') return { ok: true, endsAt, request: false, ...back };
  const fresh = (await repo.get(membership.id)) ?? membership;
  await recordSeriousRequest(deps, entry, fresh, { source: 'letter', reason: deps.crypto.encrypt(reason), address: null, locale: input.locale, receivedAt: input.receivedAt, wishedOn: wished, fallbackAt: fresh.status === 'ended' ? null : endsAt }, now);
  const app = await appOf(deps, entry, membership).catch(() => ({ appName: membership.appKey }));
  await tellPaymentManagers(
    { meta: deps.meta, now: () => now, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-cancel-letter:${membership.id}:${String(input.receivedAt)}`,
      audience: 'owners',
      words: () => ({
        title: { key: 'memberships.title', fallback: 'Memberships need a look' },
        body: { key: 'memberships.cancelLetterSerious', fallback: 'A cancellation of {app} for a serious reason, received by letter or e-mail, waits for your decision under Payments → Memberships.' },
        values: { app: app.appName },
      }),
    },
  ).catch(() => 0);
  return { ok: true, endsAt, request: true, ...back };
}

/** What became of the refund, of an answer that says it. */
export const refundOf = ({ refunded, amount, owed, bank, withdrew }: EndRefund): EndRefund => ({
  ...(refunded === undefined ? {} : { refunded }),
  ...(amount === undefined ? {} : { amount }),
  ...(owed === undefined ? {} : { owed }),
  ...(bank === undefined ? {} : { bank }),
  ...(withdrew === undefined ? {} : { withdrew }),
});

/** What the owner decided: accept (end it now, with a refund, or on the day the member asked), or refuse with why. */
export type RequestDecision = { accept: true; end: 'now' | 'asked'; refund: string | null } | { accept: false; note: string };

/** Where a decision goes: the address the request came from, else the address on file. */
async function decisionAddress(deps: RequestDeps, entry: MembershipEntry, membership: Membership, request: MembershipCancelRequest): Promise<string | null> {
  if (request.address !== null) {
    try {
      return deps.crypto.decrypt(request.address).trim();
    } catch {
      return null;
    }
  }
  return memberAddress(deps, entry, membership);
}

/**
 * The owner's decision on a request, once. Accepting at once ends the
 * membership now (`cancelNow`, the refund given as staff left it), or gives the
 * refund of one that has ended meanwhile (`refundAfterEnd`); on the day asked,
 * the hourly run ends it then. The decision mail goes either way, and names
 * the sum that goes back, not the one asked for.
 */
export async function decideRequest(
  deps: RequestDeps & { refund: RefundFn },
  request: MembershipCancelRequest,
  decision: RequestDecision,
  by: string,
): Promise<({ ok: true; request: MembershipCancelRequest; refunded: boolean | null } & Omit<EndRefund, 'refunded'>) | Extract<ActionAnswer, { ok: false }>> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  if (request.state !== 'open') return refused('This request was decided already.');
  const membership = await repo.get(request.membershipId);
  const settings = membership === null ? null : await repo.settingsFor(membership);
  const entry = settings === null ? null : await entryOf(settings);
  if (membership === null || entry === null) return refused('This membership cannot be read now.');
  let back: EndRefund = {};
  let decided: MembershipCancelRequest | null;
  let endsAt: number | null;
  if (decision.accept && decision.end === 'asked') {
    if (request.wishedOn === null || request.wishedOn <= now) return refused('The member asked for no day still ahead: end it now instead.');
    if (request.fallbackAt !== null && request.wishedOn >= request.fallbackAt) return refused('The day asked is not before the ordinary end: nothing would change.');
    if (membership.status === 'ended') return refused('This membership has ended.');
    decided = await repo.decideRequest(request.id, request.version, { state: 'accepted', endsAt: request.wishedOn, refund: decision.refund, note: null, decidedBy: by }, now);
    endsAt = request.wishedOn;
  } else if (decision.accept) {
    const answer = membership.status === 'ended' ? await refundAfterEnd(deps, membership, decision.refund) : await cancelNow(deps, entry, membership, decision.refund);
    if (!answer.ok) return answer as Extract<ActionAnswer, { ok: false }>;
    back = refundOf(answer);
    decided = await repo.decideRequest(request.id, request.version, { state: 'accepted', endsAt: now, refund: decision.refund, note: null, decidedBy: by, doneAt: now }, now);
    endsAt = now;
  } else {
    const note = decision.note.trim();
    if (note === '' || note.length > DECISION_NOTE_MAX) return refused('Say why the reason is not accepted.');
    decided = await repo.decideRequest(request.id, request.version, { state: 'refused', endsAt: null, refund: null, note, decidedBy: by }, now);
    endsAt = membership.status === 'ended' ? membership.endedAt : (endingOf(membership) ?? request.fallbackAt);
  }
  if (decided === null) return refused('This request changed meanwhile. Look again.');
  // The app hears that it was decided, not how: what it kept for it goes.
  await tellRequest(deps, entry, membership, decided).catch(() => false);
  await sendDecision(deps, entry, membership, decided, {
    endsAt,
    endedNow: decision.accept && decision.end === 'now',
    refund: back.amount ?? null,
    owed: back.owed?.amount ?? null,
    bank: back.bank ?? null,
    // Given on the day it ends: what that comes to then is not known yet.
    then: decision.accept && decision.end === 'asked' ? decision.refund : null,
  });
  return { ok: true, request: decided, ...back, refunded: back.refunded ?? null };
}

/** The decision mail, in the language the member wrote in. */
async function sendDecision(deps: RequestDeps, entry: MembershipEntry, membership: Membership, request: MembershipCancelRequest, input: { endsAt: number | null; endedNow: boolean; refund: string | null; owed: string | null; bank: string | null; then: string | null }): Promise<void> {
  const to = await decisionAddress(deps, entry, membership, request);
  if (to === null) return;
  const app = await appOf(deps, entry, membership);
  const locale = request.locale;
  const { t } = await translatorForLocale(deps.meta, locale);
  const said = (sum: string | null) => (sum === null || /^0+(\.0+)?$/.test(sum) ? null : moneyText(sum, membership.currency, locale));
  const lines = cancelDecisionLines(t, {
    accepted: request.state === 'accepted',
    receivedAt: momentText(request.receivedAt, locale, app.zone),
    endsOn: input.endsAt === null ? null : dayText(input.endsAt, locale, app.zone),
    endedNow: input.endedNow,
    refund: said(input.refund),
    owed: said(input.owed),
    bank: said(input.bank),
    then: said(input.then),
    note: request.note,
  });
  const sent = await enqueueEmail({ meta: deps.meta }, { to, templateKey: MEMBERSHIP_CANCEL_DECISION_TEMPLATE_KEY, locale, always: true, ...(app.replyTo === null ? {} : { replyTo: app.replyTo }), vars: { appName: app.appName, ...lines } }).catch(() => null);
  if (sent === null) deps.logger?.warn({ membership: membership.id }, 'the decision on a serious-reason cancel could not be mailed');
}

/** The accepted ends whose day has come: each membership ended now, its refund given, once. One that has ended meanwhile, or in a run cut short, is still given its refund. */
export async function carryOutRequests(deps: ActionDeps & Pick<UkNoticeDeps, 'contact' | 'logger'> & { refund?: RefundFn | undefined }, connectionId: string, now: number): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  let done = 0;
  for (const request of await repo.requestsDue(connectionId, now)) {
    const membership = await repo.get(request.membershipId);
    const settings = membership === null ? null : await repo.settingsFor(membership);
    const entry = settings === null ? null : await entryOf(settings);
    const giving = { ...deps, refund: deps.refund ?? (async () => false) };
    if (membership !== null && entry !== null && membership.status !== 'ended') {
      const answer = await cancelNow(giving, entry, membership, request.refund, 'itself');
      // A service away: the next run tries again.
      if (!answer.ok) continue;
    } else if (membership !== null) await refundAfterEnd(giving, membership, request.refund, true);
    if (await repo.requestDone(request.id, now)) done += 1;
  }
  return done;
}

/**
 * The cancel page's last word (three days before the end): it ends then,
 * because of a cancellation received then; signing in keeps it. Sent to the
 * address on file, once per end.
 */
export async function sendFormEnding(deps: UkNoticeDeps, entry: MembershipEntry, membership: Membership, now: number): Promise<'sent' | 'skip'> {
  if (membership.cancelledBy !== 'form' || membership.cancelReceivedAt === null || membership.status === 'ended') return 'skip';
  const end = endingOf(membership);
  if (end === null || now >= end || now < end - FORM_ENDING_DAYS * DAY_MS) return 'skip';
  // One cancelled within the three days was told its end by the receipt already.
  if (membership.cancelReceivedAt >= end - FORM_ENDING_DAYS * DAY_MS) return 'skip';
  if (await membershipsRepo(deps.meta).noticeSent(membership.id, 'form-ending', end)) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  const received = membership.cancelReceivedAt;
  return await sendOnce(deps, membership, 'form-ending', end, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    return { templateKey: MEMBERSHIP_FORM_ENDING_TEMPLATE_KEY, vars: { appName: app.appName, ...formEndingLines(t, { endsOn: dayText(end, locale, app.zone), receivedAt: momentText(received, locale, app.zone), page: app.page, final: !canTakeBack(membership) }) } };
  }, to, app.replyTo);
}
