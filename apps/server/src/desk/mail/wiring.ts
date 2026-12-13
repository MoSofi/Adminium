// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mail and the desk, put together: which desk a mailbox's mail is for, the
 * desk's tables at the moment a mail is read, and the one place a desk's
 * intake joins. Built once by the server; the handler is joined to the mail
 * reader, and the delivery writer to everything that learns a reply's fate.
 */
import { createHash } from 'node:crypto';

import type { deskCore } from '@adminium/manifest';
import { formMarksRepo, type MetaDb } from '@adminium/meta';

import type { ConnectionManager } from '../../connections/manager.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import type { EmailLogger, EmailSendReport } from '../../email/send.js';
import { IMAP_SOURCE } from '../../email/mailbox/poll.js';
import { RESEND_SOURCE } from '../../email/resend/source.js';
import type { ResendStore } from '../../email/resend/store.js';
import type { MailboxStore } from '../../email/mailbox/store.js';
import { mailboxReplyAddressing } from '../../email/mailbox/test-mail.js';
import type { MailEventRef, MailPartBytes, MailReading } from '../../email/inbound/reader/index.js';
import type { InboundHandled } from '../../inbound/types.js';
import { PermanentlyRefusedError, StoppedAtDeliveryError } from '../../jobs/email-send.js';
import type { NotificationPublisher } from '../../notifications/notify.js';
import { dsnCryptoFromSecret } from '../../connections/crypto.js';
import { openPointer, sealPointer } from '../../public-api/sign-in-link.js';
import { deskRuleOf } from '../rule.js';
import { ownAddressGuard } from './own-addresses.js';
import { createDeskDelivery, type DeskDelivery, type DeskDeliveryDeps } from './delivery.js';
import { createDeskMailHandler, DESK_NEW_TICKETS_PER_SENDER_HOUR, deskReaderKey, parseDeskReaderKey, type DeskInbox, type DeskIntake, type DeskSenderCap } from './inbound.js';
import { deskMailKeys, deskMessageIdParts, type DeskMailKeys } from './keys.js';
import { createDeskLinks, type DeskLinkRoutes, type DeskLinks } from './links.js';
import { deskMailRows, type DeskTarget, type DeskTicketRow } from './rows.js';

const HOUR_MS = 60 * 60_000;
/** The mark a new ticket of a sender is counted by. */
const NEW_TICKET_PURPOSE = 'desk-new-ticket';

/** Sends a ticket's personal link again, fresh for 30 days: its words are the desk's mail. */
export type DeskLinkMail = (input: { target: DeskTarget & { key: string }; ticket: DeskTicketRow; keyId: string; at: number }) => Promise<void>;

export interface DeskMailWiringDeps {
  meta: MetaDb;
  secret: string;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  mailboxes: Pick<MailboxStore, 'byAccount' | 'list'>;
  /** The server's Resend account, when one is connected: it names the app that reads it, as a mailbox does. */
  resend?: Pick<ResendStore, 'byAccount' | 'get'> | undefined;
  ownAddresses(): Promise<readonly string[]>;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  replan?: DeskDeliveryDeps['replan'];
  /** The staff verbs' part of a reply's delivery (its clocks, its later state): joined once they are built. */
  changed?: DeskDeliveryDeps['changed'];
  /** The inbound core's own question: is an older event from this sender still waiting? */
  earlierWaiting?: ((eventId: string) => Promise<boolean>) | undefined;
  /** The key addresses are hashed with (`claim-code.ts` `addressKey`). */
  addressSecret: Buffer;
  now?: (() => number) | undefined;
}

export interface DeskMailWiring {
  keys: DeskMailKeys;
  delivery: DeskDelivery;
  handler: (reading: MailReading, event: MailEventRef, parts?: MailPartBytes) => Promise<InboundHandled>;
  /** A desk's tables by its reader key, as they stand now. */
  target(readerKey: string): Promise<DeskTarget | null>;
  /** The mailbox a mail came in at. */
  inboxOf(source: string, account: string): Promise<DeskInbox | null>;
  /** The mailbox a desk reads, by its reader key: where an answer to its mail goes. Null when none reads for it. */
  mailboxOf(readerKey: string): Promise<DeskInbox | null>;
  /** The desk's writer of received mail joins here; until then mail for a desk waits. */
  joinIntake(intake: DeskIntake): void;
  links: DeskLinks;
  /** Whether an address is one of the desk's own: refused at a confirm, a sign-in and a staff add. */
  ownAddress(address: string): Promise<boolean>;
  /** What the public routes are given. */
  linkRoutes: DeskLinkRoutes;
  /** The mail that carries a new personal link joins here; until then a renew sends nothing. */
  joinLinkMail(send: DeskLinkMail): void;
  /**
   * A mail job's report about a row: told when the row is one of a desk's
   * messages, and then true; false for any other row, which the outbox is told of.
   */
  reported(report: EmailSendReport, event: deskCore.DeskDeliveryEvent, reason: string, at: number): Promise<boolean>;
  /** A mail service's notice about one of our desk mails, by its `Message-ID`: true when a desk held it. */
  noticed(messageId: string, event: deskCore.DeskDeliveryEvent, reason: string, at: number): Promise<boolean>;
}

/**
 * What a mail job's give-up says of a desk reply: refused for good is a
 * bounce; stopped at the hand-over by the do-not-email list, or by an earlier
 * hard bounce, is suppressed.
 */
export function deskDeliveryOfError(error: unknown): { event: deskCore.DeskDeliveryEvent; reason: string } {
  if (error instanceof PermanentlyRefusedError) return { event: 'bounced', reason: /^\d{3}$/.test(String(error.refusal.code)) ? String(error.refusal.code) : 'refused' };
  if (error instanceof StoppedAtDeliveryError) return error.why === 'do-not-email' || error.why === 'hard-bounce' ? { event: 'suppressed', reason: error.why } : { event: 'failed', reason: error.why };
  return { event: 'failed', reason: 'gave-up' };
}

export function createDeskMailWiring(deps: DeskMailWiringDeps): DeskMailWiring {
  const keys = deskMailKeys(deps.meta, deps.secret);
  const delivery = createDeskDelivery({ meta: deps.meta, hub: deps.hub, logger: deps.logger, replan: deps.replan, changed: deps.changed });
  let intake: DeskIntake | null = null;
  let linkMail: DeskLinkMail | null = null;
  const crypto = dsnCryptoFromSecret(deps.secret);
  const ownAddress = ownAddressGuard(deps.ownAddresses);
  const links = createDeskLinks({
    meta: deps.meta,
    addressSecret: deps.addressSecret,
    ownAddress,
    afterConfirm: () => (intake?.confirmed === undefined ? null : (desk, ticketId, at) => intake!.confirmed!(desk, ticketId, at)),
    seal: { seal: (value) => sealPointer(crypto, value), open: (sealed) => { const value = openPointer(crypto, sealed); return typeof value === 'string' ? value : null; } },
  });

  async function target(readerKey: string): Promise<DeskTarget | null> {
    const place = parseDeskReaderKey(readerKey);
    if (place === null) return null;
    const view = await deps.viewFor(place.connectionId);
    if (view === null) return null;
    let tickets;
    try {
      tickets = view.table(place.ticketTable);
    } catch {
      return null;
    }
    const rule = deskRuleOf(tickets.table);
    if (rule === undefined) return null;
    const data = await deps.manager.data(place.connectionId);
    return { connectionId: place.connectionId, view, tickets, rule, db: data.db as DeskTarget['db'], dialect: data.dialect };
  }

  async function inboxOf(source: string, account: string): Promise<DeskInbox | null> {
    // A Resend account names its reader, as a mailbox does. Nothing tests plus addresses there, so replies go to its plain address.
    if (source === RESEND_SOURCE) {
      const row = await deps.resend?.byAccount(account);
      if (row === undefined || row === null || row.address === null) return null;
      return { reader: row.reader, address: row.address, replyAddressing: 'plain' };
    }
    if (source !== IMAP_SOURCE) return null;
    const mailbox = await deps.mailboxes.byAccount(account);
    if (mailbox === null) return null;
    return { reader: mailbox.reader, address: mailbox.address, replyAddressing: await mailboxReplyAddressing(deps.mailboxes, account) };
  }

  async function mailboxOf(readerKey: string): Promise<DeskInbox | null> {
    const mailbox = (await deps.mailboxes.list()).find((one) => one.reader === readerKey);
    if (mailbox !== undefined) return inboxOf(IMAP_SOURCE, mailbox.accountKey);
    const resend = await deps.resend?.get();
    return resend !== undefined && resend !== null && resend.reader === readerKey && resend.address !== null ? { reader: resend.reader, address: resend.address, replyAddressing: 'plain' } : null;
  }

  // A sender's new tickets, counted as a form's answers are (a mark first, then the hour counted), in Adminium's own store.
  const marks = formMarksRepo(deps.meta);
  const senderCap: DeskSenderCap = async ({ desk, sender, at }) => {
    const subject = `desk-new:${createHash('sha256').update(`${desk}\n${sender}`).digest('hex')}`;
    const id = await marks.mark({ subject, purpose: NEW_TICKET_PURPOSE }, at);
    if ((await marks.sentSince(subject, at - HOUR_MS, NEW_TICKET_PURPOSE)) > DESK_NEW_TICKETS_PER_SENDER_HOUR) {
      await marks.unmark([id]);
      return { ok: false };
    }
    return { ok: true, release: () => marks.unmark([id]) };
  };
  const handler = createDeskMailHandler({ keys, inboxOf, target, ownAddresses: deps.ownAddresses, delivery, intake: () => intake, earlierWaiting: deps.earlierWaiting, senderCap, now: deps.now });

  /** The desk whose word keeps a table, on a connection. */
  async function targetOfTable(connectionId: string, tableId: string): Promise<DeskTarget | null> {
    const view = await deps.viewFor(connectionId);
    const owner = view?.model.tables.find((table) => table.desk !== undefined && Object.values(table.desk.tables).includes(tableId));
    return owner === undefined ? null : target(deskReaderKey(connectionId, owner.id));
  }

  return {
    keys,
    delivery,
    handler,
    target,
    inboxOf,
    mailboxOf,
    joinIntake(next) {
      intake = next;
    },
    links,
    ownAddress,
    linkRoutes: {
      links,
      target,
      ownAddress,
      async renew({ connectionId, keyId, code, at }) {
        const view = await deps.viewFor(connectionId);
        for (const table of view?.model.tables ?? []) {
          if (table.desk === undefined) continue;
          const desk = await target(deskReaderKey(connectionId, table.id));
          if (desk === null) continue;
          const ticket = await deskMailRows(desk).ticketByLinkCode(code);
          if (ticket === null) continue;
          // Only to the ticket's own proved address, and never after an erase.
          if (ticket.linkStopped || ticket.addressState !== 'confirmed' || ticket.email === null) return;
          if (linkMail === null) {
            deps.logger?.warn({ connectionId }, 'a new personal link was asked for, and no desk mail is joined to send it');
            return;
          }
          await linkMail({ target: { ...desk, key: deskReaderKey(connectionId, table.id) }, ticket, keyId, at });
          return;
        }
      },
    },
    joinLinkMail(send) {
      linkMail = send;
    },
    async reported(report, event, reason, at) {
      const desk = await targetOfTable(report.connectionId, report.table);
      if (desk === null || desk.rule.tables.messages !== report.table) return false;
      const id = report.pk['id'];
      if (id === undefined) return true;
      await delivery.moved(desk, { message: { id: String(id) }, event, source: event === 'accepted' ? 'relay' : event === 'suppressed' ? 'stop-list' : 'send', reason, at });
      return true;
    },
    async noticed(messageId, event, reason, at) {
      const parts = deskMessageIdParts(messageId);
      if (parts === null) return false;
      // A Cc's copy that bounced is that Cc's: it moves no ticket.
      if (parts.ccMark !== null) return true;
      const keysOf = await keys.messageKeys(parts.message);
      const resendReader = (await deps.resend?.get())?.reader ?? null;
      const readers = new Set([...(await deps.mailboxes.list()).map((mailbox) => mailbox.reader), resendReader].filter((reader): reader is string => reader !== null && parseDeskReaderKey(reader) !== null));
      for (const reader of readers) {
        const desk = await target(reader);
        if (desk === null) continue;
        if ((await delivery.moved(desk, { message: { keys: keysOf }, event, source: 'notice', reason, at })) !== 'unknown') return true;
      }
      return true;
    },
  };
}
