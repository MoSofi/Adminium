// SPDX-License-Identifier: MIT
/**
 * THE SUM A NOTICE GIVES BACK, TOLD AGAIN WHEN IT CHANGES. A member who gives
 * notice is told what goes back on their last day. Staff may refund part of
 * the same charge before that day, for another reason, and a charge gives back
 * no more than it still holds (`give-back.ts`). So each hour, and once more on
 * the day itself, the sum as it stood when the member was last told is
 * compared with the sum now. Where a refund made since changed it, the member
 * is mailed the new sum and the payment managers are told both.
 *
 * Told once a change: when it was last told is kept with the membership's
 * notices, and moved on before the mail is sent; given back when no mail could
 * be queued, so the next run tries again.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership } from '@adminium/meta';

import { noticeSumLines, translatorForLocale } from '../email/builtins.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { enqueueEmail, MEMBERSHIP_ENDING_TEMPLATE_KEY } from '../email/send.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { noticeMoney, tellPaymentManagers } from '../payments/notices.js';
import { noticeSum } from './give-back.js';
import { dayText } from './moments.js';
import { noticeEndOf } from './states.js';
import { appOf, memberAddress, moneyText, type UkNoticeDeps } from './uk.js';

export type NoticeToldDeps = UkNoticeDeps & { hub?: NotificationPublisher | undefined };

export async function tellNoticeSum(deps: NoticeToldDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<'same' | 'told' | 'later'> {
  const end = noticeEndOf(membership);
  if (end === null) return 'same';
  const repo = membershipsRepo(deps.meta);
  // Not marked by its cancel (a server stopped in between): told as of now.
  if (await repo.takeNotice(membership.id, 'notice-told', end, at)) return 'same';
  const last = await repo.noticeAt(membership.id, 'notice-told', end);
  if (last === null) return 'same';
  const app = await appOf(deps, entry, membership);
  const periods = await repo.periodsOf(membership.id);
  const [before, now] = [await noticeSum(deps.meta, periods, end, app.zone, last + 1), await noticeSum(deps.meta, periods, end, app.zone)];
  if (before === now) return 'same';
  if (!(await repo.noticeAgain(membership.id, 'notice-told', end, last, at))) return 'same';
  const to = await memberAddress(deps, entry, membership);
  if (to !== null) {
    const locale = await recipientLocale(deps.meta, null).catch(() => 'en_US');
    const { t } = await translatorForLocale(deps.meta, locale);
    const lines = noticeSumLines(t, { endsOn: dayText(end, locale, app.zone), refund: now === null ? null : moneyText(now, membership.currency, locale) });
    const sent = await enqueueEmail({ meta: deps.meta }, { to, always: true, locale, templateKey: MEMBERSHIP_ENDING_TEMPLATE_KEY, ...(app.replyTo === null ? {} : { replyTo: app.replyTo }), vars: { appName: app.appName, ...lines } }).catch(() => null);
    if (sent === null) {
      await repo.noticeAgain(membership.id, 'notice-told', end, at, last);
      deps.logger?.warn({ membership: membership.id }, 'the new sum of a notice could not be mailed; the next run tries again');
      return 'later';
    }
  }
  await tellPaymentManagers(
    { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-notice-sum:${membership.id}:${String(at)}`,
      words: (locale) => ({
        title: { key: 'memberships.noticeSumTitle', fallback: 'A refund told to a member has changed' },
        body: membership.mode !== 'live'
          ? { key: 'memberships.noticeSumTest', fallback: 'A member with a test membership of {app} gave notice and was told {before} goes back on {date}. After a test refund made since, it is {amount}. No real money goes back.' }
          : { key: 'memberships.noticeSum', fallback: 'A member of {app} gave notice and was told {before} goes back on {date}. After a refund made since, it is {amount}. They were told.' },
        values: { app: app.appName, before: noticeMoney(before ?? '0', membership.currency, locale), amount: noticeMoney(now ?? '0', membership.currency, locale), date: dayText(end, locale, app.zone) },
      }),
    },
  ).catch(() => 0);
  return 'told';
}
