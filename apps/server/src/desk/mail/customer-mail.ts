// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE TWO MAILS A DESK SENDS A CUSTOMER BY ITSELF, beside the agents' replies:
 *
 *  - The confirm mail: a guest sent the web form, and their request starts
 *    when they press the link in it. It carries the business's name and the
 *    link, and nothing of the request: the address is anybody's typing until
 *    it is pressed.
 *  - The new personal link: an old one ended and its holder asked for
 *    another. It goes only to the ticket's own proved address (the route
 *    decides that), with a new code, so the old link stays shut whoever holds it.
 *
 * Both are plain text in the ticket's language (one of the 8, else US
 * English), from the business as its legal pages name it, sent through the
 * desk's own outgoing mail: the workspace's sender, service mail, marked
 * `Auto-Submitted`, under a desk `Message-ID` of their own. Neither is a
 * message of the ticket's thread, and neither carries a reply token.
 *
 * Nothing is sent, and a guest's request is not taken ({@link DeskCustomerMail.ready}),
 * while the server has no sender that works or the app's customer side has
 * no address for the link to open.
 */
import type { MetaDb } from '@adminium/meta';

import { bareAddress } from '../../email/document.js';
import { emailSenderReady } from '../../email/send-ready.js';
import { enqueueRenderedEmail, senderFor, type EmailLogger, type EnqueueEmailDeps } from '../../email/send.js';
import { domainOfAddress } from '../../email/sender/free-mail.js';
import { translatorForLocale } from '../../email/builtins.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import type { DeskConfirmMail } from '../customer.js';
import { deskDoorRows } from '../door-rows.js';
import { ticketLock } from '../locks.js';
import { confirmLinkOf, deskMailIdentity, requestLinkOf } from './identity.js';
import { mintMessageId } from './keys.js';
import { linkExpiresAt, newLinkCode } from './links.js';
import { deskMailRows, type DeskTarget } from './rows.js';
import type { DeskLinkMail } from './wiring.js';

/** The template keys the two mails are queued under (what the send log and the job name them by). */
export const DESK_CONFIRM_MAIL_KEY = 'desk-confirm';
export const DESK_LINK_MAIL_KEY = 'desk-link';

/** The languages a desk writes its own mail in: a ticket's language as the mail layer names it. */
const MAIL_LOCALES = new Set(['en_US', 'de_DE', 'fr_FR', 'da_DK', 'cs_CZ', 'ar_EG', 'zh_CN', 'zh_TW']);

/** The locale a ticket's mail is written in: its language (`de-DE` → `de_DE`), else US English. */
export function deskMailLocale(language: unknown): string {
  const locale = typeof language === 'string' ? language.replace('-', '_') : '';
  return MAIL_LOCALES.has(locale) ? locale : 'en_US';
}

export interface DeskCustomerMailDeps {
  meta: MetaDb;
  secret: string;
  /** The app's customer host, when the caller holds the domain map. */
  hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
  /** Whether the server can send now; {@link emailSenderReady} unless a test says. */
  senderReady?: (() => Promise<boolean>) | undefined;
  /** The queue writer, for a test to record what was queued. */
  enqueue?: EnqueueEmailDeps['enqueue'] | undefined;
  logger?: EmailLogger | undefined;
}

export interface DeskCustomerMail {
  /** Whether a desk can mail its customers now: a sender that works, and a customer side for the links. */
  ready(target: DeskTarget): Promise<boolean>;
  confirm: DeskConfirmMail;
  link: DeskLinkMail;
}

/** Text as HTML: escaped, its paragraphs kept, the link made one. */
function htmlOf(text: string, link: string): string {
  const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  return text
    .split(/\n{2,}/)
    .map((paragraph) => (paragraph.trim() === link ? `<p><a href="${escape(link)}">${escape(link)}</a></p>` : `<p>${escape(paragraph).replaceAll('\n', '<br>')}</p>`))
    .join('\n');
}

export function createDeskCustomerMail(deps: DeskCustomerMailDeps): DeskCustomerMail {
  const senderReady = deps.senderReady ?? (() => emailSenderReady(deps.meta, deps.secret));

  /** The app and business a desk speaks as, and where its links go; null base when its customer side has no address. */
  async function identityOf(target: DeskTarget): Promise<{ app: string; business: string; base: string | null } | null> {
    const app = await appKeyOfTable(deps.meta, target.connectionId, target.tickets.id);
    if (app === null) return null;
    const identity = await deskMailIdentity({ meta: deps.meta, hostFor: deps.hostFor }, { app, connectionId: target.connectionId });
    return { app, ...identity };
  }

  async function send(target: DeskTarget, input: { key: string; to: string; locale: string; subject: string; text: string; link: string; dedupe: string | null }): Promise<boolean> {
    const { from } = await senderFor(deps.meta, null, { connectionId: target.connectionId });
    const domain = from === null ? null : domainOfAddress(bareAddress(from));
    const job = await enqueueRenderedEmail(
      { meta: deps.meta, secret: deps.secret, ...(deps.logger === undefined ? {} : { logger: deps.logger }), ...(deps.enqueue === undefined ? {} : { enqueue: deps.enqueue }) },
      {
        to: input.to,
        templateKey: input.key,
        locale: input.locale,
        rendered: { subject: input.subject, text: input.text, html: htmlOf(input.text, input.link), inline: [] },
        ...(from === null ? {} : { from }),
        mailClass: 'service',
        dedupeKey: input.dedupe,
        thread: { messageId: mintMessageId(domain ?? 'localhost') },
        autoSubmitted: true,
      },
    );
    return job !== null;
  }

  return {
    async ready(target) {
      if (!(await senderReady())) return false;
      return ((await identityOf(target))?.base ?? null) !== null;
    },

    async confirm({ target, ticketId, token }) {
      const ticket = await deskDoorRows(target).byId('tickets', ticketId);
      const to = ticket === null ? null : ticket['email'];
      if (typeof to !== 'string' || to === '') return;
      const identity = await identityOf(target);
      if (identity === null || identity.base === null) {
        deps.logger?.warn({ connectionId: target.connectionId }, 'a request’s confirm mail was not sent: its customer side has no address');
        return;
      }
      const locale = deskMailLocale(ticket?.['language']);
      const { t } = await translatorForLocale(deps.meta, locale);
      const link = confirmLinkOf(identity.base, token);
      const values = { business: identity.business, link };
      await send(target, {
        key: DESK_CONFIRM_MAIL_KEY,
        to,
        locale,
        subject: t('email:deskMail.confirm.subject', { ...values, defaultValue: "Confirm your request to {business}" }),
        text: t('email:deskMail.confirm.body', { ...values, defaultValue: "Hello,\n\nYou sent a request to {business}. It starts once you confirm that this address is yours. Open the link, then press Confirm:\n\n{link}\n\nThe link works once, for 24 hours. If you didn’t send a request, ignore this email: nothing happens unless the button is pressed.\n\n{business}" }),
        link,
        dedupe: `desk-confirm:${target.connectionId}:${target.tickets.id}:${ticketId}`,
      });
    },

    async link({ target, ticket, at }) {
      const identity = await identityOf(target);
      if (identity === null || identity.base === null) {
        deps.logger?.warn({ connectionId: target.connectionId }, 'a new personal link was not sent: its customer side has no address');
        return;
      }
      // A new code, open for 30 days from this mail: the old link, whoever holds it, stays shut.
      const renewed = await withNamedLocks(target, [ticketLock(target.connectionId, ticket.id)], async (db) => {
        const rows = deskMailRows({ ...target, db });
        const now = await rows.ticket(ticket.id);
        if (now === null || now.linkStopped || now.addressState !== 'confirmed' || now.email === null) return null;
        const code = newLinkCode();
        await rows.renewLink(now.id, code, linkExpiresAt(at));
        await rows.event({ ticketId: now.id, kind: 'link', data: { by: 'renew' }, at });
        const raw = await deskDoorRows({ ...target, db }).byId('tickets', now.id);
        return { to: now.email, code, ticketCode: now.code ?? '', language: raw?.['language'] };
      });
      if (renewed === null) return;
      const locale = deskMailLocale(renewed.language);
      const { t } = await translatorForLocale(deps.meta, locale);
      const link = requestLinkOf(identity.base, renewed.code);
      const values = { business: identity.business, link, code: renewed.ticketCode };
      await send(target, {
        key: DESK_LINK_MAIL_KEY,
        to: renewed.to,
        locale,
        subject: t('email:deskMail.link.subject', { ...values, defaultValue: "A new link to your request {code}" }),
        text: t('email:deskMail.link.body', { ...values, defaultValue: "Hello,\n\nHere is a new link to your request {code} at {business}:\n\n{link}\n\nIt works for 30 days. Links sent to you before no longer open it. If you didn’t ask for a new link, you can ignore this email.\n\n{business}" }),
        link,
        // Never collapsed: a second ask made the code again, and only its own mail carries the code that opens.
        dedupe: null,
      });
    },
  };
}
