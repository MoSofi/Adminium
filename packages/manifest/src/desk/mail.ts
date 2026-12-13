// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A MAIL MAY DO TO A TICKET: the rules a received mail is judged by, and
 * what happens to a reply on its way out. Facts in, a decision out. The engine
 * gathers the facts (which ticket a reply token or a Message-ID names, who the
 * sender is to it, how far the sender can be believed) and the door writes what
 * this decides.
 *
 * ── RECEIVED ──────────────────────────────────────────────────────────────
 * A mail's `From` proves nothing, so how far it reaches depends on how it is
 * tied to a ticket and on the sender check of the door it came through:
 *
 *                          pass          unknown              fail
 *   reply token            attach        attach               hold
 *   our Message-ID         attach        hold                 hold
 *   reply to a closed one  follow-up     hold                 hold
 *   no ticket              new, answered new, not answered    hold
 *   its Cc's               kept          wait for a click     dropped
 *
 * A reply token is a secret sent only to the ticket's address; a Message-ID
 * reaches everyone who saw the mail. So only the token, from the ticket's own
 * address, proves that address (and confirms it, when it was only `unverified`).
 * A ticket whose address waits on a confirm press (a typed address, a chat)
 * takes no mail into its thread at all until it is pressed.
 *
 * A ticket merged into another is followed to the one it is now part of, and
 * the sender is checked there. A sender who is not the ticket's (a colleague,
 * a forwarded copy, a Cc answering) is held for a person.
 *
 * Mail from a machine (an auto-reply, a list, a bounce) is ignored before any
 * of this, except a delivery report, which is read first and never makes a
 * ticket ({@link loopVerdict}).
 *
 * ── SENT ──────────────────────────────────────────────────────────────────
 * A reply's `delivery` moves only forward: queued, sent (handed to the mail
 * queue), accepted (the relay took it), or it ends failed, bounced or
 * suppressed. There is no "delivered": no mail service can say it was read.
 * A reply that did not get through puts the ticket back in front of a person
 * when it was the latest one ({@link undeliveredEffect}).
 *
 * Pure: no I/O, no import.
 */

/** How far a mail's sender can be believed, as its door's check reads it. */
export type DeskSenderTrust = 'pass' | 'unknown' | 'fail';

/**
 * How far a ticket's address is proven:
 *  - `confirmed`: by a confirm press, a sender check that passed, or a reply
 *    carrying the secret sent only to it;
 *  - `unverified`: it came in a mail's `From`. Staff may reply; it opens no
 *    portal and its mail carries no personal link;
 *  - `pending`: typed into a form or a chat, a confirm mail sent. Nothing
 *    joins the thread until it is pressed.
 */
export const DESK_ADDRESS_STATES = ['unverified', 'pending', 'confirmed'] as const;
export type DeskAddressState = (typeof DESK_ADDRESS_STATES)[number];

/** What became of a reply. */
export const DESK_DELIVERY_STATES = ['queued', 'sent', 'accepted', 'failed', 'bounced', 'suppressed'] as const;
export type DeskDelivery = (typeof DESK_DELIVERY_STATES)[number];

/** The states of a Cc: kept (mailed going forward), or waiting for an agent's click. */
export const DESK_CC_STATES = ['pending', 'kept'] as const;
export type DeskCcState = (typeof DESK_CC_STATES)[number];

/** At most this many Cc's on one ticket. */
export const DESK_CC_MAX = 10;

/** `References` keeps the thread's first Message-ID and its last ten. */
export const DESK_REFERENCES_KEPT = 10;

/** Why a mail was not acted on at all. */
export const DESK_IGNORE_REASONS = ['automatic', 'bulk', 'list', 'loop', 'null-return', 'mail-system', 'our-own', 'same-mail', 'report-unmatched'] as const;
export type DeskIgnoreReason = (typeof DESK_IGNORE_REASONS)[number];

/** Why a mail waits for a person, as Held mail says it. */
export const DESK_HOLD_REASONS = [
  // The sender check failed, `From` was not one plain address, or there were two.
  'sender-check',
  // A Message-ID tied it to a ticket, but nothing proved the sender: a Message-ID is no secret.
  'not-verified',
  // Its sender is not the ticket's address, nor a confirmed address of its customer.
  'different-sender',
  // A Cc of the ticket answering the copy they were sent.
  'from-cc',
  // The ticket's address waits on a confirm press.
  'unconfirmed',
  // A reply to a closed ticket, from a sender the check could not vouch for.
  'closed-unverified',
  // The same Message-ID came before with other words: one of the two may be forged.
  'same-id-different-text',
  // Too large to read: only its header block was kept.
  'too-large',
  // Its ticket, or its sender, was marked as spam by a person (and the sender is not always allowed).
  'spam',
] as const;
export type DeskHoldReason = (typeof DESK_HOLD_REASONS)[number];

// ── the loop guard ──────────────────────────────────────────────────────────

/** The facts about a mail that say a machine sent it (the reader's `signals`), and whether its Message-ID is one of ours. */
export interface DeskLoopFacts {
  autoSubmitted: string | null;
  precedence: string | null;
  list: boolean;
  autoResponseSuppress: string | null;
  xLoop: boolean;
  returnPath: 'empty' | 'present' | 'absent';
  system: boolean;
  /** The mail's own Message-ID is one this desk sent: our mail come back. */
  ours: boolean;
}

export interface DeskLoopVerdict {
  /** Ignore it, and why; null when a person may have written it. */
  ignore: DeskIgnoreReason | null;
  /** It may be a person's, but nothing automatic may answer it. */
  noAutoReply: boolean;
}

/**
 * Whether a mail is one no ticket should come of. Run only on a message: a
 * delivery report is read before this, because its return path is empty and
 * this would ignore it.
 */
export function loopVerdict(facts: DeskLoopFacts): DeskLoopVerdict {
  const auto = facts.autoSubmitted;
  const ignore: DeskIgnoreReason | null = facts.ours
    ? 'our-own'
    : auto !== null && auto !== 'no'
      ? 'automatic'
      : facts.xLoop
        ? 'loop'
        : facts.returnPath === 'empty'
          ? 'null-return'
          : facts.system
            ? 'mail-system'
            : facts.precedence === 'bulk' || facts.precedence === 'junk'
              ? 'bulk'
              : facts.precedence === 'list' || facts.list
                ? 'list'
                : null;
  // Outlook asks for no automatic answer to some mail a person did write: it is read, and nothing automatic goes back.
  const suppress = facts.autoResponseSuppress !== null && /\b(all|oof|autoreply)\b/i.test(facts.autoResponseSuppress);
  return { ignore, noAutoReply: ignore !== null || suppress };
}

// ── the thread ──────────────────────────────────────────────────────────────

/** A ticket a mail was tied to, as the door found it: merges already followed. */
export interface DeskThreadTicket {
  /** The ticket the mail lands on: the one it was merged into, when it was. */
  id: string;
  /** The ticket the mail named, when that one was merged away; null otherwise. */
  mergedFrom: string | null;
  state: string;
  addressState: DeskAddressState;
  /** The sender is the ticket's own address. */
  senderIsTicket: boolean;
  /** The sender is a confirmed address of the ticket's customer, beside the ticket's own. */
  senderIsCustomer: boolean;
  /** Cc's already on the ticket. */
  ccCount: number;
  /** A person marked it as spam: nothing joins it until it is let back in. */
  spam?: boolean | undefined;
}

export interface DeskThreadFacts {
  trust: DeskSenderTrust;
  /** `From` is one plain address the reader and the strict header reading agree on. */
  fromOk: boolean;
  /** The ticket a reply token addressed to us names, the token checked. */
  byToken: DeskThreadTicket | null;
  /** A reply token of ours that no longer opens anything (a merge undone, a link turned, a key long gone). */
  staleToken: boolean;
  /** The ticket one of our Message-IDs in `In-Reply-To` or `References` names. */
  byMessageId: DeskThreadTicket | null;
  /** The ticket whose copy to a Cc this mail answers (`In-Reply-To` names that copy). */
  byCcCopy: DeskThreadTicket | null;
  /** This mail was posted before (same sender, Message-ID and words), or its Message-ID came with other words. */
  duplicate: 'same' | 'different-text' | null;
  /** The other people on the mail (`To` and `Cc`), plain and lower case, without our own addresses or the sender. */
  others: readonly string[];
  /** Nothing automatic may answer it (the loop guard's word, or mail too old for an answer). */
  noAutoReply: boolean;
  /** A person marked mail from this sender as spam, and nobody let them always through since. */
  spamSender?: boolean | undefined;
}

/** What becomes of each other person on the mail. */
export interface DeskCcPlan {
  keep: string[];
  pending: string[];
  /** Past the ticket's {@link DESK_CC_MAX}, or not kept at all. */
  dropped: number;
}

/**
 * Who a held mail's sender is to the ticket it names, worked out apart from
 * why it is held: `ticket`, its own address; `customer`, another confirmed
 * address of its customer; `other`, anybody else; null when it names none.
 * A mail held for its sender check is still somebody else's when its `From`
 * is not the ticket's, and nobody lets it in as the customer's words unless a
 * person says so.
 */
export type DeskHeldSender = 'ticket' | 'customer' | 'other';

/** Who the sender is to a ticket the mail names. */
export function senderTo(ticket: Pick<DeskThreadTicket, 'senderIsTicket' | 'senderIsCustomer'> | null): DeskHeldSender | null {
  if (ticket === null) return null;
  return ticket.senderIsTicket ? 'ticket' : ticket.senderIsCustomer ? 'customer' : 'other';
}

export type DeskThreadDecision =
  | { act: 'ignore'; reason: DeskIgnoreReason }
  | { act: 'hold'; reason: DeskHoldReason; ticket: string | null; sender: DeskHeldSender | null }
  | {
      act: 'attach';
      ticket: string;
      mergedFrom: string | null;
      via: 'token' | 'message-id';
      /** The reply proves the ticket's address: it was `unverified`, and becomes `confirmed`. */
      confirms: boolean;
      cc: DeskCcPlan;
    }
  | { act: 'follow-up'; of: string; acknowledge: boolean; addressState: DeskAddressState; cc: DeskCcPlan }
  | { act: 'new'; acknowledge: boolean; addressState: DeskAddressState; staleToken: boolean; cc: DeskCcPlan };

/** The other people on a mail, as the trust allows, within a ticket's room for Cc's. */
export function ccPlan(trust: DeskSenderTrust, others: readonly string[], onTicket: number): DeskCcPlan {
  const room = Math.max(0, DESK_CC_MAX - onTicket);
  const unique = [...new Set(others)];
  if (trust === 'fail') return { keep: [], pending: [], dropped: unique.length };
  const taken = unique.slice(0, room);
  const dropped = unique.length - taken.length;
  return trust === 'pass' ? { keep: taken, pending: [], dropped } : { keep: [], pending: taken, dropped };
}

/** What a received message does: attach, follow up, open a ticket, wait for a person, or nothing. */
export function threadDecision(facts: DeskThreadFacts): DeskThreadDecision {
  if (facts.duplicate === 'same') return { act: 'ignore', reason: 'same-mail' };
  const named = facts.byToken ?? facts.byMessageId ?? facts.byCcCopy;
  // Whose words these are is the ticket's question, whatever the hold's reason: a Message-ID alone ties a stranger as well.
  const sender = senderTo(named);
  const hold = (reason: DeskHoldReason): DeskThreadDecision => ({ act: 'hold', reason, ticket: named?.id ?? null, sender });
  if (facts.duplicate === 'different-text') return hold('same-id-different-text');
  if (!facts.fromOk || facts.trust === 'fail') return hold('sender-check');

  // A Cc answering the copy they were sent (whose References name the thread too): theirs to read, not the customer's to post.
  if (facts.byToken === null && facts.byCcCopy !== null) return hold('from-cc');

  // A sender marked as spam waits, last of all, so letting them always through lifts this hold and no check of who they are.
  if (named === null) {
    if (facts.spamSender === true) return hold('spam');
    const addressState: DeskAddressState = facts.trust === 'pass' ? 'confirmed' : 'unverified';
    return { act: 'new', acknowledge: facts.trust === 'pass' && !facts.noAutoReply, addressState, staleToken: facts.staleToken, cc: ccPlan(facts.trust, facts.others, 0) };
  }

  const via = facts.byToken !== null ? 'token' : 'message-id';
  // A Message-ID reaches everyone who saw the mail: alone, it ties nothing without a sender check that passed.
  if (via === 'message-id' && facts.trust !== 'pass') return hold(named.state === 'closed' ? 'closed-unverified' : 'not-verified');
  if (!named.senderIsTicket && !named.senderIsCustomer) return hold('different-sender');
  if (named.addressState === 'pending') return hold('unconfirmed');
  if (named.spam === true || facts.spamSender === true) return hold('spam');

  if (named.state === 'closed') {
    if (facts.trust !== 'pass') return hold('closed-unverified');
    return { act: 'follow-up', of: named.id, acknowledge: !facts.noAutoReply, addressState: 'confirmed', cc: ccPlan(facts.trust, facts.others, 0) };
  }

  // Only the secret sent to it, or a check that passed, from the ticket's own address, proves that address.
  const confirms = named.addressState === 'unverified' && named.senderIsTicket && (via === 'token' || facts.trust === 'pass');
  return { act: 'attach', ticket: named.id, mergedFrom: named.mergedFrom, via, confirms, cc: ccPlan(facts.trust, facts.others, named.ccCount) };
}

/** The empty Cc plan, for a door that takes none (a web form, a chat). */
export function noCc(): DeskCcPlan {
  return { keep: [], pending: [], dropped: 0 };
}

// ── sent ────────────────────────────────────────────────────────────────────

/** What happened to a reply on its way. `queued-again`: a person sent it again, keeping its Message-ID. */
export type DeskDeliveryEvent = 'sent' | 'accepted' | 'failed' | 'bounced' | 'suppressed' | 'queued-again';

/**
 * A reply's delivery after an event, or null when the event changes nothing
 * (late, repeated, or about a later try). A failure after the relay took the
 * mail is a bounce: it left, and came back.
 */
export function deliveryAfter(current: DeskDelivery, event: DeskDeliveryEvent): DeskDelivery | null {
  switch (event) {
    case 'sent':
      return current === 'queued' ? 'sent' : null;
    case 'accepted':
      return current === 'queued' || current === 'sent' ? 'accepted' : null;
    case 'failed':
      return current === 'queued' || current === 'sent' ? 'failed' : current === 'accepted' ? 'bounced' : null;
    case 'bounced':
      return current === 'sent' || current === 'accepted' || current === 'queued' ? 'bounced' : null;
    case 'suppressed':
      return current === 'queued' ? 'suppressed' : null;
    case 'queued-again':
      return current === 'failed' || current === 'bounced' || current === 'suppressed' ? 'queued' : null;
  }
}

/** Whether a delivery means the reply never reached the customer. */
export function isUndelivered(delivery: DeskDelivery): boolean {
  return delivery === 'failed' || delivery === 'bounced' || delivery === 'suppressed';
}

export interface DeskUndeliveredEffect {
  /** The ticket's new state, or null to leave it. */
  moveTo: 'open' | null;
  /** Tell the assignee (or the team, unassigned) that the reply did not get through. */
  tell: boolean;
  /** The reply's first- or next-reply round is void: it neither met nor missed. */
  voidRound: boolean;
}

/**
 * What a reply that did not get through does to its ticket. Only the latest
 * public reply moves anything: a newer one went out since and carries its own
 * result. The ticket comes back to Open, so it is in front of a person again,
 * and the round that reply stopped counts for nothing.
 */
export function undeliveredEffect(input: { latest: boolean; state: string }): DeskUndeliveredEffect {
  if (!input.latest) return { moveTo: null, tell: false, voidRound: false };
  const moves = input.state === 'waiting' || input.state === 'solved' || input.state === 'on_hold';
  return { moveTo: moves ? 'open' : null, tell: true, voidRound: true };
}

/**
 * `References` for a reply: the thread's Message-IDs oldest first, as the
 * first and the last {@link DESK_REFERENCES_KEPT}, each once. Mail programs
 * thread on the first and the last few.
 */
export function referencesFor(thread: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique = thread.filter((id) => (seen.has(id) ? false : (seen.add(id), true)));
  if (unique.length <= DESK_REFERENCES_KEPT + 1) return unique;
  return [unique[0]!, ...unique.slice(-DESK_REFERENCES_KEPT)];
}
