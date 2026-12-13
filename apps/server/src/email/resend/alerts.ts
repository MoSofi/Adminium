// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Resend account's notices, to everyone who manages this server's
 * settings, in the app and by e-mail, under the mailbox notice's own setting
 * (`MAILBOX_NOTICE`): Resend has failed for ten minutes, or mail has waited
 * there unread long enough that Resend will soon stop keeping it.
 *
 * Once per trouble: the read stamps when it told, and clears the stamp when
 * all is well again (`source.ts`). Never Resend's own words.
 */
import type { MetaDb } from '@adminium/meta';

import { holdersOf } from '../../forms/mail.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../../notifications/notify.js';
import { MAILBOX_NOTICE } from '../mailbox/alerts.js';
import type { EmailLogger } from '../send.js';
import type { ResendAlert } from './source.js';
import type { ResendRow } from './store.js';

/** Where a notice opens: the Resend account's own page. */
export const RESEND_PAGE = '/settings/mailboxes/resend';

export interface ResendAlertDeps {
  meta: MetaDb;
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  now?: (() => number) | undefined;
}

export function createResendAlerts(deps: ResendAlertDeps): (account: ResendRow, why: ResendAlert) => Promise<void> {
  const now = deps.now ?? Date.now;
  return async (account, why) => {
    try {
      for (const userId of await holdersOf(deps.meta, deps.manageGrant)) {
        const i18n = await translatorFor(deps.meta, userId);
        const title =
          why === 'failing'
            ? i18n.t('email:mailbox.resendFailingTitle', { defaultValue: 'Resend stopped handing over mail' })
            : i18n.t('email:mailbox.resendWindowTitle', { defaultValue: 'Mail is waiting at Resend unread' });
        const body =
          why === 'failing'
            ? i18n.t('email:mailbox.resendFailingBody', {
                defaultValue: 'Adminium has not been able to read your Resend account for ten minutes. Mail waits at Resend for 30 days, so nothing is lost yet. Open the Resend account to see why.',
              })
            : i18n.t('email:mailbox.resendWindowBody', {
                defaultValue: 'Some mail has waited at Resend for three weeks without being read. Resend keeps received mail for 30 days, then it is gone. Choose an app to read it, or open the Resend account to see why it waits.',
              });
        await notify(deps.meta, { userId, kind: MAILBOX_NOTICE, title, body, actionUrl: RESEND_PAGE }, { at: now(), ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });
      }
    } catch (error) {
      deps.logger?.warn({ err: error, account: account.id }, 'a Resend notice could not be written');
    }
  };
}
