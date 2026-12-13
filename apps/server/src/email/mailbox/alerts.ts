// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "A mailbox stopped receiving mail": the notice everyone who manages this
 * server's settings gets, in the app and by e-mail, when a mailbox has failed
 * for ten minutes, or needs a person to decide where reading goes on.
 *
 * Once per trouble: the poll stamps when it told, and clears the stamp when
 * the mailbox is healthy again (`poll.ts`). A notice names the mailbox's
 * address and what to do. Never the server's words, which a notice by e-mail
 * would carry off the server.
 */
import type { MetaDb } from '@adminium/meta';

import { holdersOf } from '../../forms/mail.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../../notifications/notify.js';
import type { EmailLogger } from '../send.js';
import type { MailboxAlert } from './poll.js';
import type { MailboxRow } from './store.js';

/** The notice's kind: its own row in each person's notification settings. */
export const MAILBOX_NOTICE = 'mail.mailbox';

export interface MailboxAlertDeps {
  meta: MetaDb;
  /** `PERMISSIONS.settingsManage`: who connects and fixes mailboxes. */
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  now?: (() => number) | undefined;
}

/** Where the notice opens: the mailbox's own page. */
export function mailboxPage(id: string): string {
  return `/settings/mailboxes/${encodeURIComponent(id)}`;
}

export function createMailboxAlerts(deps: MailboxAlertDeps): (mailbox: MailboxRow, why: MailboxAlert) => Promise<void> {
  const now = deps.now ?? Date.now;
  return async (mailbox, why) => {
    try {
      for (const userId of await holdersOf(deps.meta, deps.manageGrant)) {
        const i18n = await translatorFor(deps.meta, userId);
        const address = mailbox.address;
        const title = i18n.t('email:mailbox.alertTitle', { address, defaultValue: '{address} stopped receiving mail' });
        const body =
          why === 'signed-out'
            ? i18n.t('email:mailbox.signedOutBody', {
                address,
                account: mailbox.username,
                defaultValue: 'The sign-in of {account}, which Adminium reads {address} with, has ended. Nothing is lost: mail waits in the mailbox. Open the mailbox and sign in again as {account}.',
              })
            : why === 'failing'
            ? i18n.t('email:mailbox.failingBody', {
                address,
                defaultValue: 'Adminium has not been able to read {address} for ten minutes. Nothing is lost: mail waits in the mailbox until it can be read again. Open the mailbox to see why.',
              })
            : why === 'numbering-changed'
              ? i18n.t('email:mailbox.numberingBody', {
                  address,
                  defaultValue: 'The mail server renumbered every message in {address}, so Adminium stopped reading it rather than take old mail for new. Open the mailbox to choose where reading goes on.',
                })
              : i18n.t('email:mailbox.gapBody', {
                  address,
                  defaultValue: 'Nothing read {address} for more than a week, and mail is waiting. Open the mailbox to bring it in, or to start from now.',
                });
        await notify(deps.meta, { userId, kind: MAILBOX_NOTICE, title, body, actionUrl: mailboxPage(mailbox.id) }, { at: now(), ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });
      }
    } catch (error) {
      deps.logger?.warn({ err: error, mailbox: mailbox.id }, 'a mailbox notice could not be written');
    }
  };
}
