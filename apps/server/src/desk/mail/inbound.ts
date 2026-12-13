// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A RECEIVED MAIL, AT THE DESK THAT READS ITS MAILBOX: what it is, which
 * ticket it belongs to, and what it may do there. Joined to the mail reader
 * (`mailReader.joinHandler`); what it decides is written by the desk's
 * intake, in one transaction (`DeskIntake`).
 *
 * In this order, each step before anything that could be fooled by it:
 *
 *   1. Too large to read: only the header block was kept. It is held for a
 *      person, never read as an empty message, once the loop guard has had
 *      its say on that header (a machine's mail tells nobody).
 *   2. A delivery report, before any loop rule (its return path is empty, and
 *      the loop guard would drop it): it must name a Message-ID this desk
 *      stored, and a failed recipient that is the address that mail went to;
 *      then it can only mark that reply and put its ticket in front of a
 *      person (`delivery.ts`). A report about a Cc's copy is that Cc's and
 *      moves no reply, whoever wrote it. A feedback report moves nothing.
 *   3. The loop guard: auto-replies, lists, bounces, our own mail come back.
 *   4. The facts the thread rules need, all looked up by keyed digests: the
 *      ticket a reply token names (checked against its epoch), the ticket one
 *      of our Message-IDs names, a Cc's copy answered, the same mail seen
 *      before, who the sender is to the ticket, the other people on the mail.
 *   5. `threadDecision`, and the intake writes it. A sender who has opened
 *      {@link DESK_NEW_TICKETS_PER_SENDER_HOUR} tickets within the hour waits
 *      (unspent, as an older mail of theirs makes a later one wait): a forged
 *      `From` floods no queue, and nothing they sent is lost.
 *
 * Until a desk's intake has joined, a mail that needs one waits, unspent, as
 * it did before any reader: nothing is lost, and nothing half-done is stored.
 */
import { createHash } from 'node:crypto';

import { deskCore } from '@adminium/manifest';

import { outboxJobOfMessageId, sendIdOfMessageId } from '../../email/message-id.js';
import { MAIL_TOO_LARGE_KIND } from '../../email/inbound/channel.js';
import type { MailEventRef, MailPartBytes, MailReading } from '../../email/inbound/reader/index.js';
import { InboundDeferError, type InboundHandled } from '../../inbound/types.js';
import { mailboxOf } from '../../public-api/anonymous-caps.js';
import { normaliseAddress } from '../../public-api/claim-code.js';
import type { DeskDelivery } from './delivery.js';
import { deskMessageIdParts, isCcMarkOf, markMailboxOf, normaliseMessageId, readReplyToken, senderMarkKey, senderMarkKeys, type DeskMailKeys } from './keys.js';
import { deskMailRows, type DeskMailRows, type DeskTarget, type DeskTicketRow } from './rows.js';

/** A mail older than this when it arrives gets no automatic answer: it was sent before anything here could have answered it. */
export const DESK_AUTO_REPLY_WITHIN_MS = 24 * 60 * 60 * 1000;
/** How many of a mail's `References` are looked up, newest first, beside its `In-Reply-To`. */
const REFERENCES_READ = 5;
/** New tickets one sender (by mailbox: `+tags` and Gmail's dots are the same sender) opens on a desk in an hour; the next waits. */
export const DESK_NEW_TICKETS_PER_SENDER_HOUR = 10;

/** One more new ticket for a sender, counted: `ok` false when it is past the hour's number. `release` gives it back. */
export type DeskSenderCap = (input: { desk: string; sender: string; at: number }) => Promise<{ ok: true; release: () => Promise<void> } | { ok: false }>;

/** The mailbox a mail came in at, as its source keeps it. */
export interface DeskInbox {
  /** The desk that reads it (`desk:<connection>:<ticket table>`), or null when no app does. */
  reader: string | null;
  /** The mailbox's own address. */
  address: string;
  /** Whether replies may go to a plus-address of it (`help+r…@`): only once a test showed one arrives. */
  replyAddressing: 'plus' | 'plain';
}

/** A desk's place, by its reader key. */
export const deskReaderKey = (connectionId: string, ticketTable: string): string => `desk:${connectionId}:${ticketTable}`;

export function parseDeskReaderKey(key: string): { connectionId: string; ticketTable: string } | null {
  const match = /^desk:([^:]{1,64}):([^:]{1,200})$/.exec(key);
  return match === null ? null : { connectionId: match[1]!, ticketTable: match[2]! };
}

/** What the intake is handed: everything decided, and what it was decided from. */
export interface DeskIntakeInput {
  desk: DeskTarget & { key: string };
  inbox: DeskInbox;
  event: MailEventRef;
  reading: MailReading;
  decision: Exclude<deskCore.DeskThreadDecision, { act: 'ignore' }>;
  /** The digests it is stored under: its sender's address, its Message-ID, and the mail as a whole. */
  keys: { from: string | null; messageId: string | null; dedupe: string };
  /** The mail's parts, for the files it brought; absent where the reader handed none. */
  parts?: MailPartBytes | undefined;
  /** No mail of the desk's own may answer it (an auto-reply, a list, a mail long delayed): absent, one may. */
  noAutoReply?: boolean | undefined;
}

/** The desk's own writer of received mail: one transaction per mail, safe to run twice (its rows hold the event id unique). */
export interface DeskIntake {
  take(input: DeskIntakeInput): Promise<InboundHandled>;
  /** A ticket's address was confirmed by its link: a guest's request becomes work now. */
  confirmed?(target: DeskTarget & { key: string }, ticketId: string, at: number): Promise<void>;
}

export interface DeskMailHandlerDeps {
  keys: DeskMailKeys;
  /** The mailbox an event came in at; null when the source keeps none by that account. */
  inboxOf(source: string, account: string): Promise<DeskInbox | null>;
  /** A desk's tables, by its reader key; null when it is gone or is no desk. */
  target(readerKey: string): Promise<DeskTarget | null>;
  /** Our own addresses: never a Cc. */
  ownAddresses(): Promise<readonly string[]>;
  delivery: DeskDelivery;
  /** The desk's intake, once it has joined. */
  intake(): DeskIntake | null;
  /** Whether an older mail from this event's sender is still to be acted on: it goes first. */
  earlierWaiting?: ((eventId: string) => Promise<boolean>) | undefined;
  /** The count of new tickets per sender (see the header); without it nothing is counted. */
  senderCap?: DeskSenderCap | undefined;
  now?: (() => number) | undefined;
}

const ignored = (reason: string): InboundHandled => ({ outcome: 'ignored', reason });

/** Whether a Message-ID is one Adminium made: a desk message, an outbox or a campaign mail. */
function isOurMessageId(messageId: string | null): boolean {
  return messageId !== null && (deskMessageIdParts(messageId) !== null || outboxJobOfMessageId(messageId) !== null || sendIdOfMessageId(messageId) !== null);
}

/** One mail as a whole, so a second door's copy of it is known: its sender, its Message-ID and its words. */
export function dedupeKeyOf(reading: Pick<MailReading, 'from' | 'messageId' | 'text'>): string {
  const id = reading.messageId === null ? '' : (normaliseMessageId(reading.messageId) ?? '');
  return createHash('sha256').update(`${reading.from ?? ''}\n${id}\n${reading.text.hash}`, 'utf8').digest('hex');
}

export function createDeskMailHandler(deps: DeskMailHandlerDeps): (reading: MailReading, event: MailEventRef, parts?: MailPartBytes) => Promise<InboundHandled> {
  const now = deps.now ?? Date.now;

  /** The ticket a reply token among the mail's recipients opens, or whether one of ours opened nothing. */
  async function byToken(desk: DeskTarget & { key: string }, rows: DeskMailRows, inbox: DeskInbox, reading: MailReading): Promise<{ ticket: DeskTicketRow | null; mergedFrom: string | null; stale: boolean }> {
    let stale = false;
    for (const address of [...reading.to, ...reading.cc]) {
      const parts = readReplyToken(address, inbox.address);
      if (parts === null) continue;
      const named = await rows.ticket(parts.ticket);
      if (named !== null && (await deps.keys.tokenOpens({ desk: desk.key, ticket: named.id, epoch: named.epoch, mac: parts.mac }))) {
        const landing = await rows.landing(named.id);
        if (landing !== null) return { ticket: landing.ticket, mergedFrom: landing.mergedFrom, stale: false };
      }
      stale = true;
    }
    return { ticket: null, mergedFrom: null, stale };
  }

  /** The ticket our Message-IDs in `In-Reply-To` and `References` name, and whether one names a Cc's copy. */
  async function byMessageId(rows: DeskMailRows, reading: MailReading, fromKeys: readonly string[]): Promise<{ thread: { ticket: DeskTicketRow; mergedFrom: string | null } | null; ccCopy: { ticket: DeskTicketRow; mergedFrom: string | null } | null }> {
    const asked = [reading.inReplyTo, ...[...reading.references].reverse().slice(0, REFERENCES_READ)].filter((id): id is string => id !== null);
    let thread: { ticket: DeskTicketRow; mergedFrom: string | null } | null = null;
    let ccCopy: { ticket: DeskTicketRow; mergedFrom: string | null } | null = null;
    for (const [at, id] of asked.entries()) {
      const ours = deskMessageIdParts(id);
      const message = await rows.messageByKeys(await deps.keys.messageKeys(ours?.message ?? id));
      if (message === null) continue;
      // A message a merge moved answers the ticket it was written on: followed from there, the mail is marked as that ticket's.
      const landing = await rows.landing(message.mergedFrom ?? message.ticketId);
      if (landing === null) continue;
      // An answer to the copy a Cc was sent: only `In-Reply-To` says which copy was answered.
      if (at === 0 && ours?.ccMark !== null && ours?.ccMark !== undefined && fromKeys.some((key) => isCcMarkOf(ours.ccMark!, key))) ccCopy = landing;
      else thread ??= landing;
      // A copy is only ever the first asked, so once the thread is found nothing more is.
      if (thread !== null) break;
    }
    return { thread, ccCopy };
  }

  async function threadTicket(rows: DeskMailRows, found: { ticket: DeskTicketRow; mergedFrom: string | null } | null, from: string | null, fromKeys: readonly string[]): Promise<deskCore.DeskThreadTicket | null> {
    if (found === null) return null;
    const { ticket } = found;
    const senderIsTicket = from !== null && ticket.email !== null && normaliseAddress(ticket.email) === from;
    const senderIsCustomer = !senderIsTicket && ticket.customerId !== null && (await rows.customerHolds(ticket.customerId, fromKeys));
    return { id: ticket.id, mergedFrom: found.mergedFrom, state: ticket.state, addressState: ticket.addressState, senderIsTicket, senderIsCustomer, ccCount: await rows.ccCount(ticket.id), spam: ticket.spam };
  }

  async function duplicateOf(rows: DeskMailRows, reading: MailReading, dedupe: string): Promise<'same' | 'different-text' | null> {
    if ((await rows.messageByDedupe(dedupe)) !== null) return 'same';
    if (reading.messageId === null) return null;
    // The same Message-ID with other words, from a customer: one of the two may be forged, so neither is dropped.
    const earlier = await rows.messagesByKeys(await deps.keys.messageKeys(reading.messageId));
    return earlier.some((message) => message.side === 'customer' && message.dedupeKey !== dedupe) ? 'different-text' : null;
  }

  async function report(desk: DeskTarget, rows: DeskMailRows, reading: MailReading): Promise<InboundHandled> {
    const found = reading.report;
    // A complaint moves no ticket and stops no address: the mail service's own notice is what does.
    if (found === null || found.type !== 'delivery-status' || found.originalMessageId === null) return ignored('report-unmatched');
    if (found.outcome !== 'failed') return ignored('report-not-failed');
    const ours = deskMessageIdParts(found.originalMessageId);
    // A Cc's copy is theirs: its bounce, true or written by the Cc, says nothing of the reply the customer was sent.
    if (ours !== null && ours.ccMark !== null) return ignored('report-cc');
    const keys = await deps.keys.messageKeys(ours?.message ?? found.originalMessageId);
    // It must say the mail failed for the address that mail went to: a report anyone writes about somebody else's copy moves nothing.
    const message = await rows.messageByKeys(keys);
    const to = message === null ? null : ((await rows.ticket(message.ticketId))?.email ?? null);
    const failed = to === null ? undefined : found.recipients.find((one) => one.action === 'failed' && one.address !== null && markMailboxOf(one.address) === markMailboxOf(to));
    if (failed === undefined) return ignored('report-unmatched');
    const status = failed.status ?? 'failed';
    const outcome = await deps.delivery.moved(desk, { message: { keys }, event: 'bounced', source: 'report', reason: /^\d\.\d{1,3}\.\d{1,3}$/.test(status) ? status : 'failed', at: reading.receivedAt });
    return outcome === 'unknown' ? ignored('report-unmatched') : { outcome: 'processed' };
  }

  return async (reading, event, parts) => {
    const inbox = await deps.inboxOf(event.source, event.account);
    // The mailbox is gone, or no app reads it now: it waits, as mail with no reader does, and is not lost.
    if (inbox === null || inbox.reader === null) throw new InboundDeferError('no-desk');
    const target = await deps.target(inbox.reader);
    if (target === null) throw new InboundDeferError('no-desk');
    const desk = { ...target, key: inbox.reader };
    const rows = deskMailRows(desk);

    const tooLarge = event.kind === MAIL_TOO_LARGE_KIND;
    if (!tooLarge && reading.kind === 'delivery-report') return report(desk, rows, reading);
    if (!tooLarge && reading.kind === 'feedback-report') return ignored('report-feedback');

    // Too large or not, a machine's mail is no person's: its header says as much as a whole mail would.
    const loop = deskCore.loopVerdict({ ...reading.signals, ours: isOurMessageId(reading.messageId) });
    if (loop.ignore !== null) return ignored(loop.ignore);

    const own = new Set((await deps.ownAddresses()).map((address) => mailboxOf(normaliseAddress(address))));
    own.add(mailboxOf(normaliseAddress(inbox.address)));
    // Mail from our own address is our own mail come back: a forwarding loop, or a reply token used as a sender.
    if (reading.from !== null && own.has(mailboxOf(reading.from))) return ignored('our-own');

    const fromKeys = reading.from === null ? [] : await deps.keys.addressKeys(reading.from);
    const token = await byToken(desk, rows, inbox, reading);
    const ids = await byMessageId(rows, reading, fromKeys);
    const dedupe = dedupeKeyOf(reading);
    const others = [...reading.to, ...reading.cc].filter((address) => address !== reading.from && !own.has(mailboxOf(address)) && readReplyToken(address, inbox.address) === null);

    const facts: deskCore.DeskThreadFacts = {
      trust: reading.trust.trust,
      fromOk: reading.from !== null,
      byToken: await threadTicket(rows, token.ticket === null ? null : { ticket: token.ticket, mergedFrom: token.mergedFrom }, reading.from, fromKeys),
      staleToken: token.stale,
      byMessageId: await threadTicket(rows, ids.thread, reading.from, fromKeys),
      byCcCopy: await threadTicket(rows, ids.ccCopy, reading.from, fromKeys),
      duplicate: tooLarge ? null : await duplicateOf(rows, reading, dedupe),
      others,
      noAutoReply: loop.noAutoReply || now() - reading.receivedAt > DESK_AUTO_REPLY_WITHIN_MS,
      spamSender: reading.from !== null && (await rows.senderMark(await senderMarkKeys(deps.keys, reading.from))) === 'spam',
    };
    const decided = deskCore.threadDecision(facts);
    if (decided.act === 'ignore') return ignored(decided.reason);
    const named = facts.byToken ?? facts.byMessageId ?? facts.byCcCopy;
    // Only its header block was kept: a person reads that much, and nothing joins a thread from it.
    const decision: DeskIntakeInput['decision'] = tooLarge ? { act: 'hold', reason: 'too-large', ticket: named?.id ?? null, sender: deskCore.senderTo(named) } : decided;

    const intake = deps.intake();
    if (intake === null) throw new InboundDeferError('no-intake');
    // A person's older mail first: a reply and a "never mind" must land in the order they were written. Waiting spends no try.
    if (deps.earlierWaiting !== undefined && (await deps.earlierWaiting(event.id))) throw new InboundDeferError('earlier-first');
    // A sender's new tickets are counted by the hour: past the number, the mail waits for the next hour, unspent.
    const opens = decision.act === 'new' || decision.act === 'follow-up';
    const charged = opens && reading.from !== null && deps.senderCap !== undefined ? await deps.senderCap({ desk: desk.key, sender: await senderMarkKey(deps.keys, reading.from), at: now() }) : null;
    if (charged !== null && !charged.ok) throw new InboundDeferError('sender-cap');
    const messageKey = reading.messageId === null ? null : await deps.keys.messageKey(reading.messageId);
    const fromKey = reading.from === null ? null : await deps.keys.addressKey(reading.from);
    try {
      return await intake.take({ desk, inbox, event, reading, decision, keys: { from: fromKey, messageId: messageKey, dedupe }, parts, noAutoReply: facts.noAutoReply });
    } catch (error) {
      if (charged?.ok === true) await charged.release().catch(() => undefined);
      throw error;
    }
  };
}
