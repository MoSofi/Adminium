// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK MESSAGE, MAILED. The message row is its own outbox: the verb that
 * writes it marks it `queued` in its transaction, and once that has committed
 * this hands it to the mail queue: the ticket's mail with the Message-ID the
 * row was written with, its thread, its Reply-To token and its files, and a
 * copy to each Cc. A row left `queued` (the server stopped between the commit
 * and the hand-over) is handed over again by the desk's sweep, with the same
 * Message-ID, so the customer gets one mail.
 *
 * What it goes out as:
 *  - `desk-reply`, an agent's reply: their words under the `##- … -##` line;
 *  - `desk-received`, the acknowledgement of a new request: no person's words.
 * Both are service mail, as the sender of the workspace the desk's database
 * is in, in the ticket's language; their wording is the Email templates'.
 *
 * Nothing goes while mail is not set up: the reply is marked failed, which
 * opens its ticket again and tells its assignee (`delivery.ts`).
 *
 * THE PERSONAL LINK. Every mail to a ticket's proved address carries it (a
 * button to the request's page on the customer side), and each mail opens it
 * for 30 days more: the first one makes the ticket's code, in the same write
 * as its end. An address not yet proved, a link stopped by an erase, and a
 * desk whose customer side has no address get no link; neither does a Cc copy,
 * since the link opens the customer's whole thread.
 */
import type { MetaDb } from '@adminium/meta';

import { emailSecretKey, resolveSmtpConfig } from '../../email/config.js';
import { enqueueEmail, isEmailConfigured, type EmailLogger, type EnqueueEmailDeps } from '../../email/send.js';
import { postalAddressOf } from '../../email/sender/marketing-settings.js';
import { resolveMailSender } from '../../email/workspace-sender.js';
import { translatorForLocale } from '../../email/builtins.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { instantOf } from '../../crud/states.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace } from '../door-rows.js';
import { ticketLock } from '../locks.js';
import type { DeskDelivery } from './delivery.js';
import type { DeskInbox } from './inbound.js';
import type { DeskMailKeys } from './keys.js';
import { deskSendPlan, replyAboveLine } from './outbound.js';
import { deskMailIdentity, requestLinkOf } from './identity.js';
import { linkExpiresAt, newLinkCode } from './links.js';
import { deskMailRows, type DeskTarget } from './rows.js';

/**
 * A chat's ticket whose typed address nobody confirmed: no mail goes to it,
 * since anybody may type anybody's address into a chat. A mail's own `From`
 * (`unverified` too) may be answered: the mail came from it.
 */
export const unconfirmedChat = (ticket: Readonly<Record<string, unknown>>): boolean => ticket['source'] === 'chat' && ticket['address_state'] !== 'confirmed';

/** An agent's reply, as mailed. */
export const DESK_REPLY_TEMPLATE_KEY = 'desk-reply';
/** The acknowledgement of a new request. */
export const DESK_RECEIVED_TEMPLATE_KEY = 'desk-received';

export type DeskMailed = 'queued' | 'failed' | 'gone';

export interface DeskMailSendDeps {
  meta: MetaDb;
  secret: string;
  keys: DeskMailKeys;
  delivery: () => DeskDelivery;
  /** The mailbox a desk's mail comes in at, by its reader key: where an answer goes. */
  mailboxOf(readerKey: string): Promise<Omit<DeskInbox, 'reader'> | null>;
  /** The app's customer host, when the caller holds the domain map: where a personal link goes. */
  hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
  logger?: EmailLogger | undefined;
  /** The queue writer; the jobs table by default. */
  enqueue?: EnqueueEmailDeps['enqueue'];
}

export interface DeskMailSend {
  /** Whether mail can go at all: with it off, Reply is off and notes still work. */
  sendingOn(): Promise<boolean>;
  /** The mailbox an answer to this desk's mail comes in at, as the reply verb asks it before a row is written. */
  mailboxOf(readerKey: string): Promise<Omit<DeskInbox, 'reader'> | null>;
  /** One message handed to the mail queue, as its row says (see the header). */
  send(target: DeskTarget & { key: string }, messageId: string, at: number): Promise<DeskMailed>;
  /** The domain a new desk message's Message-ID is made at: the desk's mailbox's, else the address its mail goes from. */
  messageDomain(target: DeskTarget & { key: string }): Promise<string>;
  /** An undelivered message marked to go again, as it was: false when it is not undelivered. */
  again(target: DeskTarget, messageId: string, at: number): Promise<boolean>;
  /** The words of the acknowledgement in a language, as its message row keeps them. */
  receivedWords(locale: string | null): Promise<string>;
}

/**
 * The ticket's personal link for one more mail (see the header): its code made
 * when it has none, and its end put 30 days from now, under the ticket's lock;
 * null when this mail carries none.
 */
async function personalLink(target: DeskTarget, ticket: Record<string, unknown>, base: string | null, at: number): Promise<string | null> {
  if (base === null || ticket['address_state'] !== 'confirmed' || flagOf(ticket['link_stopped'])) return null;
  const ticketId = String(ticket['id']);
  const code = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
    const rows = deskMailRows({ ...target, db });
    const now = await rows.ticket(ticketId);
    if (now === null || now.linkStopped || now.addressState !== 'confirmed') return null;
    if (now.linkCode === null) {
      const made = newLinkCode();
      await rows.renewLink(ticketId, made, linkExpiresAt(at));
      return made;
    }
    await rows.setLinkExpiry(ticketId, linkExpiresAt(at));
    return now.linkCode;
  });
  return code === null ? null : requestLinkOf(base, code);
}

/** The From the server's mail relay sends as, when no workspace names one. */
async function smtpFromOf(meta: MetaDb, secret: string): Promise<string | null> {
  try {
    return (await resolveSmtpConfig(meta, emailSecretKey(secret)))?.from ?? null;
  } catch {
    return null;
  }
}

const placeOf = (target: DeskTarget): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });

/** The domain of an address, for a Message-ID. */
export function domainOf(address: string | null): string {
  const at = address?.lastIndexOf('@') ?? -1;
  return address === null || at < 0 ? 'localhost' : address.slice(at + 1).replace(/[>\s].*$/, '');
}

export function createDeskMailSend(deps: DeskMailSendDeps): DeskMailSend {
  const failed = async (target: DeskTarget, id: string, reason: string, at: number): Promise<DeskMailed> => {
    await deps.delivery().moved(target, { message: { id }, event: 'failed', source: 'send', reason, at });
    return 'failed';
  };

  return {
    sendingOn: () => isEmailConfigured(deps.meta, deps.secret),
    mailboxOf: (key) => deps.mailboxOf(key),
    async messageDomain(target) {
      const mailbox = await deps.mailboxOf(target.key);
      if (mailbox !== null) return domainOf(mailbox.address);
      const sender = await resolveMailSender(deps.meta, { connectionId: target.connectionId, templateKey: DESK_REPLY_TEMPLATE_KEY });
      const from = sender.from ?? (await smtpFromOf(deps.meta, deps.secret));
      return domainOf(from === null ? null : from.replace(/^.*<([^>]+)>.*$/, '$1'));
    },
    async again(target, id, at) {
      return (await deps.delivery().moved(target, { message: { id }, event: 'queued-again', source: 'send', reason: 'retry', at })) === 'moved';
    },
    async receivedWords(locale) {
      const i18n = await translatorForLocale(deps.meta, (locale ?? 'en-US').replace('-', '_'));
      return i18n.t('email:desk.receivedStored', { defaultValue: 'We received your request and will answer it as soon as we can.' });
    },
    async send(target, id, at) {
      const rows = deskDoorRows(placeOf(target));
      const message = await rows.byId('messages', id);
      if (message === null || message['delivery'] !== 'queued') return 'gone';
      const ticketId = String(message['ticket_id']);
      const ticket = await rows.byId('tickets', ticketId);
      const to = textOf(ticket?.['email']);
      const messageId = textOf(message['message_id']);
      const side = String(message['side']);
      if (ticket === null || to === null || messageId === null) {
        if (side !== 'agent') return (await rows.update('messages', id, { delivery: 'failed' }), 'failed');
        return failed(target, id, 'no-address', at);
      }
      // The reply verb refuses one first; a row that got here anyway (a sweep, an older server) goes nowhere either.
      if (unconfirmedChat(ticket)) {
        if (side !== 'agent') return (await rows.update('messages', id, { delivery: 'failed' }), 'failed');
        return failed(target, id, 'address-unconfirmed', at);
      }

      const templateKey = side === 'system' ? DESK_RECEIVED_TEMPLATE_KEY : DESK_REPLY_TEMPLATE_KEY;
      // The thread before it, oldest first: every message with a Message-ID, the customer's and ours.
      const thread = (await rows.where('messages', { ticket_id: ticketId }, 2000))
        .filter((row) => String(row['id']) !== id && textOf(row['message_id']) !== null)
        .sort((a, b) => (instantOf(a['created_at']) ?? 0) - (instantOf(b['created_at']) ?? 0) || Number(a['id']) - Number(b['id']))
        .map((row) => String(row['message_id']));
      // The desk's own mail (an acknowledgement) goes to the sender alone: a Cc a mail put on the ticket is mailed once a person answers.
      const cc = side === 'system' ? [] : (await rows.where('people', { ticket_id: ticketId, state: 'kept' }, 50)).map((row) => textOf(row['address'])).filter((one): one is string => one !== null);
      const files = (await rows.where('files', { message_id: id }, 50)).filter((row) => String(row['ticket_id']) === ticketId);

      const mailbox = await deps.mailboxOf(target.key);
      const sender = await resolveMailSender(deps.meta, { connectionId: target.connectionId, templateKey });
      const from = sender.from ?? (await smtpFromOf(deps.meta, deps.secret));
      const fromAddress = mailbox?.address ?? from?.replace(/^.*<([^>]+)>.*$/, '$1') ?? null;
      const [settings] = await rows.where('settings', {}, 1);
      const locale = (textOf(ticket['language']) ?? 'en-US').replace('-', '_');
      const i18n = await translatorForLocale(deps.meta, locale);
      const above = replyAboveLine(i18n.t('email:desk.replyAbove', { defaultValue: 'Please type your reply above this line' }));
      const app = (await appKeyOfTable(deps.meta, target.connectionId, target.tickets.id)) ?? '';
      // The install speaks as its own business (the name its legal pages carry), unless the desk names one.
      const identity = app === '' ? { business: sender.name ?? '', base: null } : await deskMailIdentity({ meta: deps.meta, hostFor: deps.hostFor }, { app, connectionId: target.connectionId });
      const business = textOf(settings?.['business_name']) ?? identity.business;
      const link = await personalLink(target, ticket, identity.base, at);

      const plans = await deskSendPlan(deps.keys, {
        desk: target.key,
        connectionId: target.connectionId,
        app,
        messagesTable: rows.table('messages').id,
        message: { id, messageId },
        ticket: { id: ticketId, epoch: wholeOf(ticket['epoch'], 0) },
        thread,
        to,
        cc,
        inbox: { address: fromAddress ?? to, replyAddressing: mailbox?.replyAddressing ?? 'plain' },
        automatic: side === 'system',
      });
      const vars = {
        link: '',
        business,
        reply: String(message['body'] ?? ''),
        above,
        code: textOf(ticket['code']) ?? ticketId,
        subject: textOf(ticket['subject']) ?? '',
        postal: sender.postal ?? (await postalAddressOf(deps.meta)) ?? business,
      };
      const attachments = files.map((row) => ({ fileId: String(row['file_id']), filename: textOf(row['name']) ?? 'file' }));
      let mainQueued = false;
      for (const plan of plans) {
        const queued = await enqueueEmail(
          { meta: deps.meta, secret: deps.secret, ...(deps.logger === undefined ? {} : { logger: deps.logger }), ...(deps.enqueue === undefined ? {} : { enqueue: deps.enqueue }) },
          {
            to: plan.to,
            templateKey,
            locale,
            mailClass: 'service',
            sender,
            // The personal link goes to the ticket's own address alone.
            vars: plan.ccCopy || link === null ? vars : { ...vars, link },
            thread: plan.thread,
            ...(mailbox === null && !plan.ccCopy ? {} : { replyTo: plan.replyTo }),
            ...(plan.autoSubmitted === undefined ? {} : { autoSubmitted: plan.autoSubmitted }),
            ...(plan.report === undefined ? {} : { report: plan.report }),
            // One mail per message and person: a second hand-over while the first waits is the same mail.
            dedupeKey: `desk:${target.connectionId}:${id}:${plan.thread.messageId}`,
            ...(attachments.length === 0 ? {} : { attachments }),
          },
        );
        if (!plan.ccCopy) mainQueued = queued !== null;
        // Mail is off: the copies are not sent either.
        if (!plan.ccCopy && queued === null) break;
      }
      // The desk's own mail has no fate to learn (`delivery.ts` follows an agent's reply alone): it is marked as it is handed over.
      if (side !== 'agent') {
        await rows.update('messages', id, { delivery: mainQueued ? 'sent' : 'failed' });
        return mainQueued ? 'queued' : 'failed';
      }
      if (!mainQueued) return failed(target, id, 'no-mail-server', at);
      await deps.delivery().moved(target, { message: { id }, event: 'sent', source: 'queue', reason: 'queued', at });
      return 'queued';
    },
  };
}
