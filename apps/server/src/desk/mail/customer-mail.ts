// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MAILS A DESK SENDS A CUSTOMER OUTSIDE A TICKET'S THREAD:
 *
 *  - The confirm mail (`desk-confirm`): a guest sent the web form, and their
 *    request starts when they press the link in it. It carries the business's
 *    name, the request's code and the link, and nothing the guest wrote: the
 *    address is anybody's typing until it is pressed.
 *  - The confirm a person on the staff asks for (`desk-confirm-ask`), for an
 *    address a chat or a mail gave: which of the two it says, and no code.
 *  - The new personal link (`desk-link`): an old one ended and its holder
 *    asked for another. It goes only to the ticket's own proved address (the
 *    route decides that), with a new code, so the old link stays shut whoever holds it.
 *
 * Each is a built-in Email template in the ticket's language (one of the 8,
 * else US English), from the business as its legal pages name it, sent
 * through the desk's own outgoing mail: the workspace's sender, service mail,
 * marked `Auto-Submitted`, under a desk `Message-ID` of its own. None is a
 * message of the ticket's thread, and none carries a reply token.
 *
 * Nothing is sent, and a guest's request is not taken ({@link DeskCustomerMail.ready}),
 * while the server has no sender that works or the app's customer side has
 * no address for the link to open.
 */
import type { MetaDb } from '@adminium/meta';

import { bareAddress } from '../../email/document.js';
import { emailSenderReady } from '../../email/send-ready.js';
import { enqueueEmail, senderFor, type EmailLogger, type EnqueueEmailDeps } from '../../email/send.js';
import { domainOfAddress } from '../../email/sender/free-mail.js';
import { postalAddressOf } from '../../email/sender/marketing-settings.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import type { DeskConfirmMail } from '../customer.js';
import { deskDoorRows, textOf } from '../door-rows.js';
import { ticketLock } from '../locks.js';
import { confirmLinkOf, deskMailIdentity, requestLinkOf } from './identity.js';
import { mintMessageId } from './keys.js';
import { linkExpiresAt, newLinkCode } from './links.js';
import { deskMailRows, type DeskTarget } from './rows.js';
import type { DeskLinkMail } from './wiring.js';

/** The templates the mails go out as (what the send log and the job name them by). */
export const DESK_CONFIRM_MAIL_KEY = 'desk-confirm';
export const DESK_CONFIRM_ASK_MAIL_KEY = 'desk-confirm-ask';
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

export function createDeskCustomerMail(deps: DeskCustomerMailDeps): DeskCustomerMail {
  const senderReady = deps.senderReady ?? (() => emailSenderReady(deps.meta, deps.secret));

  /** The app and business a desk speaks as, and where its links go; null base when its customer side has no address. */
  async function identityOf(target: DeskTarget): Promise<{ app: string; business: string; base: string | null } | null> {
    const app = await appKeyOfTable(deps.meta, target.connectionId, target.tickets.id);
    if (app === null) return null;
    const identity = await deskMailIdentity({ meta: deps.meta, hostFor: deps.hostFor }, { app, connectionId: target.connectionId });
    return { app, ...identity };
  }

  async function send(target: DeskTarget, input: { key: string; to: string; locale: string; vars: Record<string, string>; dedupe: string | null }): Promise<boolean> {
    // As the workspace of the desk's database sends, else as the server's relay: the From is said here, as a reply's is.
    const { from, sender } = await senderFor(deps.meta, null, { connectionId: target.connectionId, templateKey: input.key });
    const domain = from === null ? null : domainOfAddress(bareAddress(from));
    const postal = (await postalAddressOf(deps.meta)) ?? input.vars['business'] ?? '';
    const job = await enqueueEmail(
      { meta: deps.meta, secret: deps.secret, ...(deps.logger === undefined ? {} : { logger: deps.logger }), ...(deps.enqueue === undefined ? {} : { enqueue: deps.enqueue }) },
      {
        to: input.to,
        templateKey: input.key,
        locale: input.locale,
        vars: { postal, ...input.vars },
        sender: { ...sender, from },
        mailClass: 'service',
        ...(input.dedupe === null ? {} : { dedupeKey: input.dedupe }),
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
      const link = confirmLinkOf(identity.base, token);
      // The web form's guest is told of their request; an address a chat or a mail gave is asked about alone.
      const source = textOf(ticket?.['source']);
      const asked = source === 'chat' || source === 'email';
      await send(target, {
        key: asked ? DESK_CONFIRM_ASK_MAIL_KEY : DESK_CONFIRM_MAIL_KEY,
        to,
        locale,
        vars: asked
          ? { business: identity.business, link, chat: source === 'chat' ? 'yes' : '', wrote: source === 'email' ? 'yes' : '' }
          : { business: identity.business, link, code: textOf(ticket?.['code']) ?? '' },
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
      const link = requestLinkOf(identity.base, renewed.code);
      await send(target, {
        key: DESK_LINK_MAIL_KEY,
        to: renewed.to,
        locale,
        vars: { business: identity.business, link, code: renewed.ticketCode },
        // Never collapsed: a second ask made the code again, and only its own mail carries the code that opens.
        dedupe: null,
      });
    },
  };
}
