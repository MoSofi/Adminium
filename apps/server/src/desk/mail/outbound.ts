// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A DESK MAIL GOES OUT WITH, beside its words: the parts that let the
 * answer find its ticket again, and let nothing else.
 *
 *  - Its own `Message-ID`, made once when the message is written and stored
 *    on its row (`message_id`): a try again sends the very same mail, and a
 *    reply or a delivery report naming it is matched against what is stored.
 *  - `In-Reply-To` the mail it answers, and `References`: the thread's first
 *    mail and its latest ten.
 *  - A `Reply-To` carrying the ticket's reply token (`help+r<ticket>.<mac>@`)
 *    once the mailbox has shown a plus-address arrives; the plain mailbox
 *    until then, when the `Message-ID`s alone thread a reply.
 *  - `Auto-Submitted: auto-generated` on what no person wrote.
 *
 * A Cc is sent a copy of its own: one mail per Cc, to them alone, with no
 * link, no token and nobody else's address, under a `Message-ID` of its own
 * that marks whose copy it is. An answer to it comes back as that Cc's.
 *
 * The words of the mail, and the `##- … -##` line above what it quotes, are
 * the caller's; {@link replyAboveLine} makes that line.
 */
import { deskCore } from '@adminium/manifest';

import { REPLY_MARKER_CLOSE, REPLY_MARKER_OPEN } from '../../email/inbound/reader/trim.js';
import type { EmailSendReport, EmailThread } from '../../email/send.js';
import { ccCopyMessageId, type DeskMailKeys } from './keys.js';

/**
 * The line a desk mail's words start under, in the mail's own language: what
 * is written above it in an answer is the answer (the reader cuts there).
 * Its words are given; the ends are the reader's.
 */
export function replyAboveLine(words: string): string {
  const plain = words.replaceAll(/[\r\n]+/g, ' ').replaceAll(REPLY_MARKER_OPEN, '').replaceAll(REPLY_MARKER_CLOSE, '').trim();
  return `${REPLY_MARKER_OPEN} ${plain} ${REPLY_MARKER_CLOSE}`;
}

export interface DeskSendInput {
  /** The desk's reader key, which its reply tokens are made for. */
  desk: string;
  connectionId: string;
  /** The app the desk belongs to: what an undelivered mail is reported against. */
  app: string;
  /** The messages table, and the row this mail is. */
  messagesTable: string;
  message: { id: string; messageId: string };
  ticket: { id: string; epoch: number };
  /** The `Message-ID`s of the thread before it, oldest first; the one it answers last. */
  thread: readonly string[];
  /** Who the ticket's mail goes to. */
  to: string;
  /** Its Cc's, kept on the ticket. */
  cc: readonly string[];
  inbox: { address: string; replyAddressing: 'plus' | 'plain' };
  /** Written by no person: a receipt, a notice, an automatic answer. */
  automatic: boolean;
}

/** One mail of a desk message: to whom, and what it goes with. */
export interface DeskSendPlan {
  to: string;
  thread: EmailThread;
  replyTo: string;
  autoSubmitted?: true;
  /** Only the ticket's own mail reports its fate on the message: a Cc's copy is theirs, and moves no ticket. */
  report?: EmailSendReport;
  /** Whether this is a Cc's copy: no link and no token go in it. */
  ccCopy: boolean;
}

export async function deskSendPlan(keys: DeskMailKeys, input: DeskSendInput): Promise<DeskSendPlan[]> {
  const references = deskCore.referencesFor(input.thread);
  const inReplyTo = input.thread.at(-1);
  const threaded = (messageId: string): EmailThread => ({ messageId, ...(inReplyTo === undefined ? {} : { inReplyTo }), ...(references.length === 0 ? {} : { references }) });
  const token = input.inbox.replyAddressing === 'plus' ? await keys.replyAddress({ desk: input.desk, ticket: input.ticket.id, epoch: input.ticket.epoch, mailbox: input.inbox.address }) : null;
  const auto = input.automatic ? { autoSubmitted: true as const } : {};
  const plans: DeskSendPlan[] = [
    {
      to: input.to,
      thread: threaded(input.message.messageId),
      replyTo: token ?? input.inbox.address,
      ...auto,
      report: { app: input.app, connectionId: input.connectionId, table: input.messagesTable, pk: { id: input.message.id } },
      ccCopy: false,
    },
  ];
  const seen = new Set([input.to.toLowerCase()]);
  for (const address of input.cc) {
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    plans.push({ to: address, thread: threaded(ccCopyMessageId(input.message.messageId, await keys.addressKey(address))), replyTo: input.inbox.address, ...auto, ccCopy: true });
  }
  return plans;
}
