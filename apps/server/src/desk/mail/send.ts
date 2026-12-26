// SPDX-License-Identifier: MIT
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
 *  - `desk-reply`, an agent's reply: their first name and their words under
 *    the `##- … -##` line, and `desk-cc`, the copy each Cc gets of it;
 *  - the desk's own mail (`DeskOwnMail`, told by its retry key): `desk-received`
 *    the acknowledgement of a new request, `desk-follow-up` a follow-up opened,
 *    `desk-solved` a request solved, `desk-survey` the one question after it.
 *    No person's words, and no copy to a Cc.
 * All are service mail, as the sender of the workspace the desk's database
 * is in, in the ticket's language; their wording is the Email templates'.
 *
 * The desk's own mail about a sample request goes nowhere (`own-hand.ts`
 * `sampleAddress`): its row reads `suppressed`, and its words begin with the
 * reason an app's outbox gives, so somebody trying the desk sees what would
 * have gone. An agent's reply is a person's own act, and goes.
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
import { deskCore } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import { emailSecretKey, resolveSmtpConfig } from '../../email/config.js';
import { enqueueEmail, isEmailConfigured, type EmailLogger, type EnqueueEmailDeps } from '../../email/send.js';
import { postalAddressOf } from '../../email/sender/marketing-settings.js';
import { resolveMailSender } from '../../email/workspace-sender.js';
import { translatorForLocale } from '../../email/builtins.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { instantOf } from '../../crud/states.js';
import { TEXT_SAMPLE } from '../../outbox/text-words.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace } from '../door-rows.js';
import { ticketLock } from '../locks.js';
import { sampleAddress } from '../own-hand.js';
import { eventData } from '../trusted.js';
import type { DeskDelivery } from './delivery.js';
import type { DeskInbox } from './inbound.js';
import type { DeskMailKeys } from './keys.js';
import { deskSendPlan, replyAboveLine } from './outbound.js';
import { deskMailIdentity, requestLinkOf } from './identity.js';
import { linkExpiresAt, newLinkCode } from './links.js';
import { deskMailRows, type DeskTarget } from './rows.js';
import { calendarOf, hoursOfTeam } from '../clocks.js';
import { deskHoursLine } from './words.js';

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
/** The copy of an agent's reply a Cc gets. */
export const DESK_CC_TEMPLATE_KEY = 'desk-cc';
/** A follow-up opened for a message to a closed request, a request solved, and the one question after it. */
export const DESK_FOLLOW_UP_TEMPLATE_KEY = 'desk-follow-up';
export const DESK_SOLVED_TEMPLATE_KEY = 'desk-solved';
export const DESK_SURVEY_TEMPLATE_KEY = 'desk-survey';

/** The mail a desk writes itself, each a message of the desk's own on its ticket. */
export type DeskOwnMail = 'received' | 'follow-up' | 'solved' | 'survey';

const OWN_TEMPLATE: Readonly<Record<DeskOwnMail, string>> = {
  received: DESK_RECEIVED_TEMPLATE_KEY,
  'follow-up': DESK_FOLLOW_UP_TEMPLATE_KEY,
  solved: DESK_SOLVED_TEMPLATE_KEY,
  survey: DESK_SURVEY_TEMPLATE_KEY,
};

/** Whether a ticket was opened through the trusted door: its history's first line says so (`desk/intake.ts`). */
async function throughTrustedDoor(rows: ReturnType<typeof deskDoorRows>, ticketId: string): Promise<boolean> {
  const [created] = await rows.where('events', { ticket_id: ticketId, kind: 'created' }, 1);
  const data = eventData(created?.['data']);
  // The trusted door's, or a chat a website proved signed in (`intake.chat`): either is mailed to an address nobody pressed a link for.
  return data['via'] === 'intake' || (data['via'] === 'chat' && data['proof'] === 'signed-in');
}

/**
 * The retry key a desk's own message is written under, which makes it once:
 * once a ticket for the receipt, the follow-up and the question; once a solve
 * for the solved mail, so a request solved again is told again.
 */
export function deskOwnMailKey(kind: DeskOwnMail, ticketId: string, solvedAt: number | null): string {
  return kind === 'solved' ? `solved:${ticketId}:${String(solvedAt ?? 0)}` : `${kind}:${ticketId}`;
}

/** Which of the desk's own mails a system message is, by its retry key: a receipt when it names none. */
export function deskOwnMailOf(retryKey: unknown): DeskOwnMail {
  const prefix = typeof retryKey === 'string' ? retryKey.slice(0, retryKey.indexOf(':')) : '';
  return prefix === 'follow-up' || prefix === 'solved' || prefix === 'survey' ? prefix : 'received';
}

/** How long a solved request takes a reply before it opens a new one, when the settings say nothing. */
const REOPEN_DAYS = 7;
const CLOSE_AFTER_DAYS = 7;

/** `held`: the desk's own mail about a sample request, which is never sent. */
export type DeskMailed = 'queued' | 'failed' | 'gone' | 'held';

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
  /** The words of one of the desk's own mails in a language, as its message row keeps them. */
  ownWords(kind: DeskOwnMail, locale: string | null): Promise<string>;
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

/**
 * The values one kind of mail reads beyond the shared ones: who answered (a
 * reply's first name), the desk's hours (a receipt), how long a reply opens a
 * solved request again, the earlier request a follow-up names.
 */
async function ownValues(
  place: DeskDoorPlace,
  rows: ReturnType<typeof deskDoorRows>,
  own: DeskOwnMail | null,
  ticket: Record<string, unknown>,
  message: Record<string, unknown>,
  settings: Record<string, unknown> | null,
  locale: string,
  t: Awaited<ReturnType<typeof translatorForLocale>>['t'],
): Promise<Record<string, string>> {
  if (own === null) {
    const author = textOf(message['author_id']);
    const agent = author === null ? null : await rows.byId('agents', author);
    return { agent: deskCore.firstNameOf(textOf(agent?.['name'])) ?? '' };
  }
  if (own === 'received') {
    const { input } = await calendarOf(place, await hoursOfTeam(place, textOf(ticket['team_id'])));
    return { hours: deskHoursLine(t, locale, input) };
  }
  if (own === 'solved') {
    const reopen = wholeOf(settings?.['reopen_days'], REOPEN_DAYS);
    const close = wholeOf(settings?.['close_after_days'], CLOSE_AFTER_DAYS);
    return { days: String(Math.max(1, Math.min(reopen, close))) };
  }
  if (own === 'follow-up') {
    const of = textOf(ticket['follow_up_of']);
    const earlier = of === null ? null : await rows.byId('tickets', of);
    return { earlier: textOf(earlier?.['code']) ?? of ?? '' };
  }
  return {};
}

/**
 * The Cc's the staff added (`cc.ts`), by address: their copy says so. Every
 * other Cc came on the customer's own mail. A staff edit writes its history
 * line in the same moment as the people it adds.
 */
async function addedByStaff(rows: ReturnType<typeof deskDoorRows>, ticketId: string, people: readonly Record<string, unknown>[]): Promise<Set<string>> {
  if (people.length === 0) return new Set();
  const edits = (await rows.where('events', { ticket_id: ticketId, kind: 'cc' }, 500)).filter((row) => textOf(row['by_user_id']) !== null).map((row) => instantOf(row['at']));
  const out = new Set<string>();
  for (const person of people) {
    const added = instantOf(person['added_at']);
    const address = textOf(person['address']);
    if (address !== null && added !== null && edits.includes(added)) out.add(address.toLowerCase());
  }
  return out;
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
    async ownWords(kind, locale) {
      const { t } = await translatorForLocale(deps.meta, (locale ?? 'en-US').replace('-', '_'));
      if (kind === 'follow-up') return t('email:deskMails.followUp.stored', { defaultValue: 'We opened this request for your message, because your earlier request was closed.' });
      if (kind === 'solved') return t('email:deskMails.solved.stored', { defaultValue: 'We marked your request as solved.' });
      if (kind === 'survey') return t('email:deskMails.survey.stored', { defaultValue: 'We asked whether we solved your request.' });
      return t('email:deskMails.received.stored', { defaultValue: 'We got your request and will reply as soon as we can.' });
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

      const own = side === 'system' ? deskOwnMailOf(message['retry_key']) : null;
      if (own !== null && (await sampleAddress(deps.meta, placeOf(target), ticket))) {
        await rows.update('messages', id, { delivery: 'suppressed', body: `${TEXT_SAMPLE}: ${String(message['body'] ?? '')}` });
        return 'held';
      }
      const templateKey = own === null ? DESK_REPLY_TEMPLATE_KEY : OWN_TEMPLATE[own];
      // The thread before it, oldest first: every message with a Message-ID, the customer's and ours.
      const thread = (await rows.where('messages', { ticket_id: ticketId }, 2000))
        .filter((row) => String(row['id']) !== id && textOf(row['message_id']) !== null)
        .sort((a, b) => (instantOf(a['created_at']) ?? 0) - (instantOf(b['created_at']) ?? 0) || Number(a['id']) - Number(b['id']))
        .map((row) => String(row['message_id']));
      // The desk's own mail (an acknowledgement) goes to the sender alone; a Cc gets the agents' messages once a person keeps them.
      const people = side === 'system' ? [] : await rows.where('people', { ticket_id: ticketId, state: 'kept' }, 50);
      const cc = people.map((row) => textOf(row['address'])).filter((one): one is string => one !== null);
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
      const vars: Record<string, string> = {
        link: '',
        business,
        reply: String(message['body'] ?? ''),
        above,
        code: textOf(ticket['code']) ?? ticketId,
        // A request another service sent through the trusted door, or a proven chat's question, is acknowledged in the desk's
        // own words alone: what its caller typed never rides in the mail (a leaked key, or a stolen session, would make the
        // desk's sender carry anybody's text).
        subject: own === 'received' && (await throughTrustedDoor(rows, ticketId)) ? '' : (textOf(ticket['subject']) ?? ''),
        postal: sender.postal ?? (await postalAddressOf(deps.meta)) ?? business,
        ...(await ownValues(placeOf(target), rows, own, ticket, message, settings ?? null, locale, i18n.t)),
      };
      // The question is the request's page with each answer chosen: no page, no question.
      if (own === 'survey') {
        if (link === null) return (await rows.update('messages', id, { delivery: 'failed' }), 'failed');
        Object.assign(vars, { yes: `${link}&answer=yes`, no: `${link}&answer=no` });
      }
      const attachments = files.map((row) => ({ fileId: String(row['file_id']), filename: textOf(row['name']) ?? 'file' }));
      const ccAdded = await addedByStaff(rows, ticketId, people);
      let mainQueued = false;
      for (const plan of plans) {
        const queued = await enqueueEmail(
          { meta: deps.meta, secret: deps.secret, ...(deps.logger === undefined ? {} : { logger: deps.logger }), ...(deps.enqueue === undefined ? {} : { enqueue: deps.enqueue }) },
          {
            to: plan.to,
            templateKey: plan.ccCopy ? DESK_CC_TEMPLATE_KEY : templateKey,
            locale,
            mailClass: 'service',
            sender,
            // The personal link goes to the ticket's own address alone.
            vars: plan.ccCopy ? { ...vars, added: ccAdded.has(plan.to.toLowerCase()) ? 'yes' : '' } : link === null ? vars : { ...vars, link },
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
