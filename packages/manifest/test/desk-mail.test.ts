// SPDX-License-Identifier: AGPL-3.0-only
/** What a received mail may do to a ticket, and what becomes of a reply on its way out. */
import { describe, expect, it } from 'vitest';

import {
  ccPlan,
  DESK_CC_MAX,
  deliveryAfter,
  loopVerdict,
  referencesFor,
  threadDecision,
  undeliveredEffect,
  type DeskLoopFacts,
  type DeskThreadFacts,
  type DeskThreadTicket,
} from '../src/desk/mail.js';

const ticket = (over: Partial<DeskThreadTicket> = {}): DeskThreadTicket => ({
  id: '7',
  mergedFrom: null,
  state: 'waiting',
  addressState: 'confirmed',
  senderIsTicket: true,
  senderIsCustomer: false,
  ccCount: 0,
  ...over,
});

const facts = (over: Partial<DeskThreadFacts> = {}): DeskThreadFacts => ({
  trust: 'unknown',
  fromOk: true,
  byToken: null,
  staleToken: false,
  byMessageId: null,
  byCcCopy: null,
  duplicate: null,
  others: [],
  noAutoReply: false,
  ...over,
});

describe('the sender check decides how far a mail reaches', () => {
  it.each([
    ['token', 'pass', 'attach'],
    ['token', 'unknown', 'attach'],
    ['token', 'fail', 'hold'],
    ['message-id', 'pass', 'attach'],
    ['message-id', 'unknown', 'hold'],
    ['message-id', 'fail', 'hold'],
  ] as const)('a reply tied by %s, the check %s: %s', (via, trust, act) => {
    const found = ticket();
    const decision = threadDecision(facts({ trust, ...(via === 'token' ? { byToken: found } : { byMessageId: found }) }));
    expect(decision.act).toBe(act);
    if (decision.act === 'attach') expect(decision.via).toBe(via);
  });

  it.each([
    ['pass', 'follow-up'],
    ['unknown', 'hold'],
    ['fail', 'hold'],
  ] as const)('a reply to a closed ticket, the check %s: %s', (trust, act) => {
    const decision = threadDecision(facts({ trust, byToken: ticket({ state: 'closed' }) }));
    expect(decision.act).toBe(act);
    if (decision.act === 'hold') expect(decision.reason).toBe(trust === 'fail' ? 'sender-check' : 'closed-unverified');
    if (decision.act === 'follow-up') expect(decision).toMatchObject({ of: '7', addressState: 'confirmed', acknowledge: true });
  });

  it('opens a new ticket for a stranger: answered only when the check passed, held when it failed', () => {
    expect(threadDecision(facts({ trust: 'pass' }))).toMatchObject({ act: 'new', acknowledge: true, addressState: 'confirmed' });
    expect(threadDecision(facts({ trust: 'unknown' }))).toMatchObject({ act: 'new', acknowledge: false, addressState: 'unverified' });
    expect(threadDecision(facts({ trust: 'fail' }))).toMatchObject({ act: 'hold', reason: 'sender-check', ticket: null });
    // Nothing automatic answers a mail the loop guard or its age keeps from an answer.
    expect(threadDecision(facts({ trust: 'pass', noAutoReply: true }))).toMatchObject({ act: 'new', acknowledge: false });
  });

  it('holds a mail whose From is not one plain address, whatever ties it', () => {
    expect(threadDecision(facts({ trust: 'pass', fromOk: false, byToken: ticket() }))).toMatchObject({ act: 'hold', reason: 'sender-check', ticket: '7' });
  });
});

describe("a ticket's address is proven only by the secret sent to it, or a check that passed", () => {
  const unverified = (over: Partial<DeskThreadTicket> = {}) => ticket({ addressState: 'unverified', ...over });

  it('a reply carrying the token, from the address, confirms it', () => {
    expect(threadDecision(facts({ trust: 'unknown', byToken: unverified() }))).toMatchObject({ act: 'attach', via: 'token', confirms: true });
  });

  it('a Message-ID with a check that passed confirms it; with none it is held', () => {
    expect(threadDecision(facts({ trust: 'pass', byMessageId: unverified() }))).toMatchObject({ act: 'attach', via: 'message-id', confirms: true });
    expect(threadDecision(facts({ trust: 'unknown', byMessageId: unverified() }))).toMatchObject({ act: 'hold', reason: 'not-verified' });
  });

  it('a forged From is held, and confirms nothing', () => {
    expect(threadDecision(facts({ trust: 'unknown', byToken: unverified({ senderIsTicket: false }) }))).toMatchObject({ act: 'hold', reason: 'different-sender' });
    expect(threadDecision(facts({ trust: 'fail', byToken: unverified() }))).toMatchObject({ act: 'hold', reason: 'sender-check' });
  });

  it('a confirmed second address of the customer may post, and proves nothing about the ticket\'s', () => {
    expect(threadDecision(facts({ byToken: unverified({ senderIsTicket: false, senderIsCustomer: true }) }))).toMatchObject({ act: 'attach', confirms: false });
  });

  it('a confirmed address stays as it is', () => {
    expect(threadDecision(facts({ byToken: ticket() }))).toMatchObject({ act: 'attach', confirms: false });
  });

  it('while an address waits on a confirm press, nothing joins the thread, even with the right token', () => {
    for (const trust of ['pass', 'unknown'] as const) {
      expect(threadDecision(facts({ trust, byToken: ticket({ addressState: 'pending' }) }))).toMatchObject({ act: 'hold', reason: 'unconfirmed', ticket: '7' });
    }
  });
});

describe('threads, merges and copies', () => {
  it('lands on the ticket a merged one became part of, and says which it named', () => {
    const decision = threadDecision(facts({ byToken: ticket({ id: '12', mergedFrom: '10' }) }));
    expect(decision).toMatchObject({ act: 'attach', ticket: '12', mergedFrom: '10' });
  });

  it("holds a Cc's answer to their copy, though its References name the thread", () => {
    expect(threadDecision(facts({ trust: 'pass', byCcCopy: ticket(), byMessageId: ticket() }))).toMatchObject({ act: 'hold', reason: 'from-cc', ticket: '7' });
  });

  it('holds mail on a ticket marked as spam, or from a sender marked as spam, after every check of who wrote', () => {
    expect(threadDecision(facts({ byToken: ticket({ spam: true }) }))).toMatchObject({ act: 'hold', reason: 'spam', ticket: '7' });
    expect(threadDecision(facts({ spamSender: true, byToken: ticket() }))).toMatchObject({ act: 'hold', reason: 'spam', ticket: '7' });
    expect(threadDecision(facts({ trust: 'pass', spamSender: true }))).toMatchObject({ act: 'hold', reason: 'spam', ticket: null });
    // A failed sender check, another address or a Cc keeps its own reason: letting a sender always through lifts only the spam hold.
    expect(threadDecision(facts({ trust: 'fail', spamSender: true }))).toMatchObject({ act: 'hold', reason: 'sender-check' });
    expect(threadDecision(facts({ spamSender: true, byToken: ticket({ senderIsTicket: false }) }))).toMatchObject({ act: 'hold', reason: 'different-sender' });
    expect(threadDecision(facts({ trust: 'pass', spamSender: false }))).toMatchObject({ act: 'new' });
  });

  it('says who the sender of a held mail is to its ticket, apart from why it is held', () => {
    // A stranger with a thread's Message-ID is held for the unproved sender, and is still nobody's customer.
    expect(threadDecision(facts({ trust: 'unknown', byMessageId: ticket({ senderIsTicket: false }) }))).toEqual({ act: 'hold', reason: 'not-verified', ticket: '7', sender: 'other' });
    expect(threadDecision(facts({ trust: 'fail', byToken: ticket({ senderIsTicket: false }) }))).toMatchObject({ reason: 'sender-check', sender: 'other' });
    expect(threadDecision(facts({ trust: 'unknown', byMessageId: ticket() }))).toMatchObject({ reason: 'not-verified', sender: 'ticket' });
    expect(threadDecision(facts({ trust: 'unknown', byMessageId: ticket({ senderIsTicket: false, senderIsCustomer: true }) }))).toMatchObject({ reason: 'not-verified', sender: 'customer' });
    expect(threadDecision(facts({ trust: 'fail' }))).toEqual({ act: 'hold', reason: 'sender-check', ticket: null, sender: null });
  });

  it('a stale token opens a new ticket, and says so', () => {
    expect(threadDecision(facts({ staleToken: true }))).toMatchObject({ act: 'new', staleToken: true });
  });

  it('a repeat of the same mail is ignored; the same Message-ID with other words is held', () => {
    expect(threadDecision(facts({ duplicate: 'same', byToken: ticket() }))).toEqual({ act: 'ignore', reason: 'same-mail' });
    expect(threadDecision(facts({ duplicate: 'different-text', byToken: ticket() }))).toMatchObject({ act: 'hold', reason: 'same-id-different-text' });
  });
});

describe("a mail's other people", () => {
  it('are kept when the check passed, wait for a click when it is unknown, and go when it failed', () => {
    expect(ccPlan('pass', ['a@x.example', 'b@x.example'], 0)).toEqual({ keep: ['a@x.example', 'b@x.example'], pending: [], dropped: 0 });
    expect(ccPlan('unknown', ['a@x.example'], 0)).toEqual({ keep: [], pending: ['a@x.example'], dropped: 0 });
    expect(ccPlan('fail', ['a@x.example'], 0)).toEqual({ keep: [], pending: [], dropped: 1 });
  });

  it(`stop at ${String(DESK_CC_MAX)} on a ticket, each once`, () => {
    const many = Array.from({ length: 6 }, (_, at) => `p${String(at)}@x.example`);
    expect(ccPlan('pass', [...many, many[0]!], 7)).toEqual({ keep: many.slice(0, 3), pending: [], dropped: 3 });
    const decision = threadDecision(facts({ byToken: ticket({ ccCount: 9 }), others: ['a@x.example', 'b@x.example'] }));
    expect(decision).toMatchObject({ act: 'attach', cc: { keep: [], pending: ['a@x.example'], dropped: 1 } });
  });
});

describe('the loop guard', () => {
  const plain: DeskLoopFacts = { autoSubmitted: null, precedence: null, list: false, autoResponseSuppress: null, xLoop: false, returnPath: 'present', system: false, ours: false };

  it('lets a person\'s mail through', () => {
    expect(loopVerdict(plain)).toEqual({ ignore: null, noAutoReply: false });
    expect(loopVerdict({ ...plain, autoSubmitted: 'no', returnPath: 'absent' })).toEqual({ ignore: null, noAutoReply: false });
  });

  it.each([
    [{ ours: true }, 'our-own'],
    [{ autoSubmitted: 'auto-replied' }, 'automatic'],
    [{ autoSubmitted: 'auto-generated' }, 'automatic'],
    [{ xLoop: true }, 'loop'],
    [{ returnPath: 'empty' as const }, 'null-return'],
    [{ system: true }, 'mail-system'],
    [{ precedence: 'bulk' }, 'bulk'],
    [{ precedence: 'junk' }, 'bulk'],
    [{ precedence: 'list' }, 'list'],
    [{ list: true }, 'list'],
  ])('ignores %o as %s', (over, reason) => {
    expect(loopVerdict({ ...plain, ...over })).toEqual({ ignore: reason, noAutoReply: true });
  });

  it('reads a mail that asks for no automatic answer, and sends none', () => {
    expect(loopVerdict({ ...plain, autoResponseSuppress: 'OOF, AutoReply' })).toEqual({ ignore: null, noAutoReply: true });
    expect(loopVerdict({ ...plain, autoResponseSuppress: 'DR' })).toEqual({ ignore: null, noAutoReply: false });
  });
});

describe('what became of a reply', () => {
  it('moves only forward; a failure after the relay took it is a bounce', () => {
    expect(deliveryAfter('queued', 'sent')).toBe('sent');
    expect(deliveryAfter('sent', 'accepted')).toBe('accepted');
    expect(deliveryAfter('accepted', 'failed')).toBe('bounced');
    expect(deliveryAfter('sent', 'failed')).toBe('failed');
    expect(deliveryAfter('accepted', 'bounced')).toBe('bounced');
    expect(deliveryAfter('queued', 'suppressed')).toBe('suppressed');
    // Late, repeated or out of order: nothing.
    expect(deliveryAfter('accepted', 'sent')).toBeNull();
    expect(deliveryAfter('bounced', 'accepted')).toBeNull();
    expect(deliveryAfter('failed', 'failed')).toBeNull();
    expect(deliveryAfter('sent', 'suppressed')).toBeNull();
    // Sent again, with its Message-ID.
    expect(deliveryAfter('bounced', 'queued-again')).toBe('queued');
    expect(deliveryAfter('accepted', 'queued-again')).toBeNull();
  });

  it('puts the ticket back in front of a person only for its latest reply', () => {
    expect(undeliveredEffect({ latest: true, state: 'waiting' })).toEqual({ moveTo: 'open', tell: true, voidRound: true });
    expect(undeliveredEffect({ latest: true, state: 'solved' })).toEqual({ moveTo: 'open', tell: true, voidRound: true });
    expect(undeliveredEffect({ latest: true, state: 'open' })).toEqual({ moveTo: null, tell: true, voidRound: true });
    expect(undeliveredEffect({ latest: false, state: 'waiting' })).toEqual({ moveTo: null, tell: false, voidRound: false });
  });

  it('keeps the first Message-ID of a thread and its last ten', () => {
    const ids = Array.from({ length: 15 }, (_, at) => `<m${String(at)}@x.example>`);
    expect(referencesFor(ids)).toEqual([ids[0], ...ids.slice(5)]);
    expect(referencesFor(['<a@x>', '<b@x>', '<a@x>'])).toEqual(['<a@x>', '<b@x>']);
  });
});
