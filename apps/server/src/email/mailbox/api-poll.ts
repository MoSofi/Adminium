// SPDX-License-Identifier: AGPL-3.0-only
/**
 * READING A MICROSOFT OR GOOGLE MAILBOX, ONCE A MINUTE: the `graph` and
 * `gmail` sources of the mail channel.
 *
 * The same rules as over IMAP (`poll.ts`): history is never read, the place
 * moves only once the mail up to it is stored, one poll stores at most
 * {@link MAILBOX_POLL_MAX}, nothing more is fetched while
 * {@link MAILBOX_WAITING_MAX} of the mailbox's mail waits for the reader, and a
 * mailbox read again after more than a week asks a person first.
 *
 * ─── When the provider forgot the place ─────────────────────────────────────
 * Reading starts again from the last stored mail, less an hour
 * (`api-readers.ts`). More than a poll's worth since then stops for a person:
 * bring it in, or start from now.
 *
 * ─── When the sign-in ends ──────────────────────────────────────────────────
 * The provider refused the renewal (`signed-out`) or this server's app
 * (`app-refused`): nothing more can be read until a person acts, so the admins
 * are told at once, naming whose sign-in it was. Mail waits in the mailbox.
 */
import type { MetaDb } from '@adminium/meta';

import type { InboundAccept, InboundCandidate } from '../../inbound/index.js';
import { mailCandidate, mailTooLargeCandidate, MAIL_INBOUND_CHANNEL } from '../inbound/index.js';
import { ApiFailure } from './api-http.js';
import type { ApiContext, ApiMessageRef, ApiReader } from './api-readers.js';
import type { MailboxPause, MailboxPollFields, MailboxRow, MailboxStore } from './store.js';

/** Fetched and stored together. */
const BATCH = 20;
/** Asked for at a time: the place is kept after each step. */
const STEP = 50;
/** Steps in one poll at most, so pages with nothing to read cannot keep it. */
const STEPS_MAX = 40;
const HOUR = 60 * 60 * 1000;

/** The provider's id for one message. */
export function apiProviderId(source: 'graph' | 'gmail', id: string): string {
  return `${source}:${id}`;
}

export interface ApiPollDeps {
  meta: MetaDb;
  store: MailboxStore;
  now: () => number;
  pollMs: number;
  pollMax: number;
  waitingMax: number;
  gapMs: number;
  testWindowMs: number;
  context(mailbox: MailboxRow, deadline: number): Promise<ApiContext>;
  reader(kind: 'microsoft' | 'google'): ApiReader;
  /** Records a failure and tells the admins when it is time. */
  failed(mailbox: MailboxRow, failure: ApiFailure, at: number): Promise<void>;
  pause(mailbox: MailboxRow, reason: MailboxPause, count: number | null, fields: MailboxPollFields, at: number): Promise<void>;
  waiting(accountKey: string): Promise<number>;
  /** Which plus-address test mail a raw message is, if one of this mailbox's. */
  testMailOf(raw: Buffer, hash: string): 'plain' | 'plus' | null;
}

export function createApiPollOne(deps: ApiPollDeps) {
  const { now } = deps;

  /** How much waits since the mail last stored, up to a poll's worth and one. */
  async function waitingSince(reader: ApiReader, context: ApiContext, mailbox: MailboxRow): Promise<number> {
    const from = mailbox.lastMessageAt ?? mailbox.baselineAt;
    const listed = await reader.since(context, from + 1, deps.pollMax + 1);
    if (listed.refs.length > 0 || listed.cursor === null) return listed.refs.length;
    // Graph lists by a new round from that moment.
    const changes = await reader.changes(context, listed.cursor, deps.pollMax + 1);
    return changes === 'forgotten' ? deps.pollMax + 1 : changes.refs.length;
  }

  /** The test's fields for what arrived, and whether this mail is one of the test's. */
  function testOf(mailbox: MailboxRow, raw: Buffer, fields: MailboxPollFields, at: number): boolean {
    const test = mailbox.test;
    if (test === null) return false;
    const which = deps.testMailOf(raw, test.hash);
    if (which === null) return false;
    if (which === 'plain' && test.plainAt === null) fields.testPlainAt = at;
    if (which === 'plus' && test.plusAt === null) {
      fields.testPlusAt = at;
      fields.plusAddressing = 'yes';
    }
    return true;
  }

  /** Fetches and stores the messages, in batches; the cursor is moved by the caller once all are stored. */
  async function store(reader: ApiReader, context: ApiContext, mailbox: MailboxRow, refs: readonly ApiMessageRef[], accept: InboundAccept, fields: MailboxPollFields, since: number | null): Promise<{ stored: number; done: boolean; lastMessageAt: number | null }> {
    let stored = 0;
    let lastMessageAt = since;
    for (let k = 0; k < refs.length; k += BATCH) {
      if (now() >= context.deadline) return { stored, done: false, lastMessageAt };
      const events: InboundCandidate[] = [];
      for (const ref of refs.slice(k, k + BATCH)) {
        const message = await reader.fetch(context, ref);
        if (message === null) continue;
        const providerId = apiProviderId(reader.source, ref.id);
        const receivedAt = message.receivedAt ?? ref.receivedAt;
        if (receivedAt !== null && (lastMessageAt === null || receivedAt > lastMessageAt)) lastMessageAt = receivedAt;
        if (message.kind === 'whole') {
          // The plus-address test's own mail: counted, never stored.
          if (testOf(mailbox, message.raw, fields, now())) continue;
          events.push(mailCandidate({ providerId, raw: message.raw, occurredAt: receivedAt }));
        } else {
          events.push(mailTooLargeCandidate({ providerId, header: message.header, occurredAt: receivedAt }));
        }
      }
      if (events.length > 0) {
        const result = await accept({ channel: MAIL_INBOUND_CHANNEL, account: mailbox.accountKey, source: reader.source, events });
        stored += result.stored;
      }
    }
    return { stored, done: true, lastMessageAt };
  }

  return async function pollApi(mailbox: MailboxRow & { kind: 'microsoft' | 'google' }, accept: InboundAccept): Promise<{ outcome: 'read' | 'held' | 'paused' | 'failed' | 'skipped'; stored: number }> {
    if (mailbox.paused !== null) return { outcome: 'skipped', stored: 0 };
    const at = now();
    const deadline = at + deps.pollMs;
    const reader = deps.reader(mailbox.kind);
    try {
      const context = await deps.context(mailbox, deadline);
      // A first call proves the sign-in before anything is decided.
      await context.token();
      const base: MailboxPollFields = { checkedAt: at, error: null, failingSince: null, alertedAt: null };
      const test = mailbox.test;
      if (test !== null && test.plainAt !== null && test.plusAt === null && at - test.sentAt > deps.testWindowMs && mailbox.plusAddressing !== 'no') base.plusAddressing = 'no';

      if (mailbox.reader === null) {
        // Nothing reads it: its mail stays in the mailbox, and the place holds.
        await deps.store.record(mailbox.id, mailbox.accountKey, { ...base, okAt: now(), backlog: await waitingSince(reader, context, mailbox), heldBack: 'no-reader' }, now());
        return { outcome: 'held', stored: 0 };
      }
      if (at - mailbox.movedAt > deps.gapMs) {
        const waiting = await waitingSince(reader, context, mailbox);
        if (waiting > 0) {
          await deps.pause(mailbox, 'gap', waiting, { ...base, backlog: waiting }, at);
          return { outcome: 'paused', stored: 0 };
        }
      }
      if ((await deps.waiting(mailbox.accountKey)) >= deps.waitingMax) {
        await deps.store.record(mailbox.id, mailbox.accountKey, { ...base, okAt: now(), heldBack: 'backpressure', backlog: Math.max(1, mailbox.backlog) }, now());
        return { outcome: 'held', stored: 0 };
      }

      const fields: MailboxPollFields = { ...base };
      let cursor = mailbox.cursor;
      let lastMessageAt = mailbox.lastMessageAt;
      let stored = 0;
      let taken = 0;
      let more = true;
      let cut = false;
      let restarted = false;
      // A step at a time, the place kept after each, so a slow minute still moves on.
      for (let round = 0; more && taken < deps.pollMax && round < STEPS_MAX; round += 1) {
        if (now() >= deadline) {
          cut = true;
          break;
        }
        const step = Math.min(STEP, deps.pollMax - taken);
        let changes = cursor === null ? 'forgotten' : await reader.changes(context, cursor, step);
        if (changes === 'forgotten') {
          if (restarted) {
            // Forgotten again at once: Graph cut a round short. A person decides.
            await deps.pause(mailbox, 'gap', null, { ...fields, ...(lastMessageAt === null ? {} : { lastMessageAt }) }, at);
            return { outcome: 'paused', stored };
          }
          restarted = true;
          // Again from the last mail stored, less an hour; a repeat is the core's to drop.
          const from = (lastMessageAt ?? mailbox.baselineAt) - HOUR;
          const listed = await reader.since(context, from, deps.pollMax);
          if (listed.more && listed.refs.length >= deps.pollMax) {
            await deps.pause(mailbox, 'gap', listed.refs.length + 1, { ...fields, backlog: listed.refs.length + 1 }, at);
            return { outcome: 'paused', stored };
          }
          if (listed.refs.length === 0 && listed.cursor !== null) {
            cursor = listed.cursor;
            continue;
          }
          changes = { refs: listed.refs, cursor: listed.cursor ?? (await reader.start(context, from)), more: false };
        }
        const result = await store(reader, context, mailbox, changes.refs, accept, fields, lastMessageAt);
        stored += result.stored;
        taken += changes.refs.length;
        lastMessageAt = result.lastMessageAt;
        if (!result.done) {
          // Cut short: the place stays; what was stored is known again by its id.
          cut = true;
          if (lastMessageAt !== null) await deps.store.record(mailbox.id, mailbox.accountKey, { lastMessageAt }, now());
          break;
        }
        cursor = changes.cursor;
        more = changes.more;
        await deps.store.record(mailbox.id, mailbox.accountKey, { cursor, ...(lastMessageAt === null ? {} : { lastMessageAt }) }, now());
      }
      const after: MailboxPollFields = { ...fields, okAt: now(), movedAt: now(), heldBack: null, backlog: more || cut ? Math.max(1, mailbox.backlog) : 0 };
      if (lastMessageAt !== null) after.lastMessageAt = lastMessageAt;
      await deps.store.record(mailbox.id, mailbox.accountKey, after, now());
      return { outcome: 'read', stored };
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      await deps.failed(mailbox, error, at);
      return { outcome: 'failed', stored: 0 };
    }
  };
}
