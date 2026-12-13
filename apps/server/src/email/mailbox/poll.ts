// SPDX-License-Identifier: AGPL-3.0-only
/**
 * READING A CONNECTED MAILBOX, ONCE A MINUTE: the `imap` source of the mail
 * channel.
 *
 * ─── History is never read ──────────────────────────────────────────────────
 * A mailbox starts at "now": its first connect stores the newest UID there
 * is, and only mail after it is ever read. After that the place (the
 * numbering, `UIDVALIDITY`, and the last UID stored) moves only once the mail
 * up to it is stored, so a missed minute delays mail and loses none, and a
 * crash re-reads what it had not yet stored (a repeat is the core's to drop).
 *
 * A person decides, and nothing is read until they do, when:
 *   - the numbering changed: every message would look new;
 *   - an app reads it again after more than {@link MAILBOX_GAP_MS} without
 *     reading, and mail waits: "bring them in" or "start from now".
 *
 * ─── Bounds ─────────────────────────────────────────────────────────────────
 * One poll reads at most {@link MAILBOX_POLL_MAX} messages and runs at most
 * {@link MAILBOX_POLL_MS}. While {@link MAILBOX_WAITING_MAX} of a mailbox's
 * mail waits to be read by the reader, nothing more is fetched: the queue
 * empties first. A message past {@link MAILBOX_MESSAGE_MAX} bytes is stored as
 * its header block alone (`too-large`), never dropped. Mailboxes are read side
 * by side, a few at a time, so one slow server holds up no other.
 *
 * ─── What a poll reads but never stores ─────────────────────────────────────
 * The plus-address test's own mails (`test.ts`): each carries the test's secret
 * in one header, and only the hash of the secret is kept. One that matches
 * counts as arrived, and is never handed to the core. The plain one also shows
 * the name the mailbox's server writes its sender checks under: this server
 * sent it with none, so the topmost `Authentication-Results` it arrives with
 * are that server's (`senderCheckOf`). Mail on that mailbox is then judged by
 * that name (the source's `trustRule`), and until a test shows one, by none.
 *
 * ─── Health ─────────────────────────────────────────────────────────────────
 * Every poll records when it asked and how it ended. A failure keeps its
 * step, code and at most 200 characters of the server's own words. A mailbox
 * still failing after {@link MAILBOX_ALERT_AFTER_MS}, or one a person must decide
 * about, tells the people who manage this server's settings, once, until it
 * is healthy again.
 */
import { createHash } from 'node:crypto';

import type { MetaDb } from '@adminium/meta';

import type { InboundAccept, InboundCandidate } from '../../inbound/index.js';
import { headerLines, mailCandidate, mailHeadOf, mailTooLargeCandidate, MAIL_INBOUND_CHANNEL, senderCheckOf, type MailSource, type MailTrustRule } from '../inbound/index.js';
import { ApiFailure } from './api-http.js';
import { createApiPollOne } from './api-poll.js';
import type { ApiContext, ApiReader } from './api-readers.js';
import { guardMailboxHost, isImapPort, openMailboxSecret, type MailboxHostCheck } from './guard.js';
import { ImapFailure, ImapSession, type ImapInbox, type ImapNet } from './imap-client.js';
import { MAILBOX_MESSAGE_MAX } from './limits.js';
import type { MailboxPause, MailboxPollFields, MailboxRow, MailboxStore } from './store.js';

/** The source's name, on its events and in the failed list. */
export const IMAP_SOURCE = 'imap';
/** Messages one poll reads, at most: the rest wait for the next minute. */
export const MAILBOX_POLL_MAX = 500;
/** How long one poll of one mailbox may run. */
export const MAILBOX_POLL_MS = 30_000;
/** While this many of a mailbox's mail wait for the reader, a poll fetches nothing more. */
export const MAILBOX_WAITING_MAX = 200;
export { MAILBOX_MESSAGE_MAX } from './limits.js';
/** Fetched and stored together: at most this many messages… */
const BATCH_COUNT = 20;
/** …or this many bytes. */
const BATCH_BYTES = 8 * 1024 * 1024;
/** Mailboxes read at the same time. */
const SIDE_BY_SIDE = 4;
/** Reading that stopped this long (and has mail waiting) asks a person before it goes on. */
export const MAILBOX_GAP_MS = 7 * 24 * 60 * 60 * 1000;
/** A mailbox failing this long tells the admins. */
export const MAILBOX_ALERT_AFTER_MS = 10 * 60 * 1000;
/** How long a plus-address test waits for its two mails. */
export const MAILBOX_TEST_WINDOW_MS = 15 * 60 * 1000;
/** The header the test's mails carry: `<secret>.plain` or `<secret>.plus`. */
export const MAILBOX_TEST_HEADER = 'X-Adminium-Mailbox-Test';

/** The hash a test's secret is kept as. */
export function testHash(secret: string): string {
  return createHash('sha256').update(`adminium:mailbox-test:${secret}`, 'utf8').digest('hex');
}

/** Which test mail a header block is, when it is one of the test whose hash is `hash`. */
export function testMailOf(header: Buffer | string, hash: string): 'plain' | 'plus' | null {
  const text = typeof header === 'string' ? header : header.subarray(0, 64 * 1024).toString('latin1');
  const match = new RegExp(`^${MAILBOX_TEST_HEADER}:[ \\t]*([A-Za-z0-9_-]{16,64})\\.(plain|plus)[ \\t]*$`, 'im').exec(text.split(/\r?\n\r?\n/, 1)[0] ?? '');
  if (match === null) return null;
  return testHash(match[1]!) === hash ? (match[2] as 'plain' | 'plus') : null;
}

/** The provider's id for one message: a renumbered mailbox gives every message a new one. */
export function imapProviderId(uidValidity: string, uid: number): string {
  return `${IMAP_SOURCE}:${uidValidity}:${uid}`;
}

/** Gmail writes its sender checks under this name, above what a mail arrived with. */
export const GMAIL_AUTHSERV_ID = 'mx.google.com';

/** Why the admins are told: reading has failed for a while, a sign-in ended, or a person must decide. */
export type MailboxAlert = 'failing' | 'signed-out' | MailboxPause;

export interface MailboxPollDeps {
  meta: MetaDb;
  store: MailboxStore;
  /** `ADMINIUM_SECRET`, which opens a mailbox's password. */
  secret: string;
  /** Whether this server may read mailboxes now (the trial profile says no). */
  allowed(): boolean;
  /** Tells the admins; never throws. */
  alert(mailbox: MailboxRow, why: MailboxAlert): Promise<void>;
  hostCheck?: MailboxHostCheck | undefined;
  net?: ImapNet | undefined;
  now?: (() => number) | undefined;
  pollMs?: number | undefined;
  /** Microsoft and Google mailboxes: the context a reader calls with, and the reader. Absent: only IMAP is read. */
  api?: { context(mailbox: MailboxRow, deadline: number): Promise<ApiContext>; reader(kind: 'microsoft' | 'google'): ApiReader; sweep?(): Promise<unknown> } | undefined;
}

/** How many of this account's mail wait for the reader, up to the limit. */
async function waitingFor(meta: MetaDb, accountKey: string): Promise<number> {
  const rows = await meta.db
    .selectFrom('adminium_inbound_events')
    .select('id')
    .where('channel', '=', MAIL_INBOUND_CHANNEL)
    .where('account', '=', accountKey)
    .where('state', 'in', ['pending', 'working'])
    .limit(MAILBOX_WAITING_MAX)
    .execute();
  return rows.length;
}

/** Opens a session to one mailbox: guarded, its password opened, bounded by `deadline`. */
export async function openMailbox(
  target: { host: string; port: number; username: string; password: string },
  options: { hostCheck?: MailboxHostCheck | undefined; net?: ImapNet | undefined; deadline: number; now?: (() => number) | undefined; onStep?: ((step: string) => void) | undefined },
): Promise<ImapSession> {
  if (!isImapPort(target.port)) throw new ImapFailure('find', 'network-policy');
  options.onStep?.('find');
  const address = await guardMailboxHost(target.host, options.hostCheck);
  return ImapSession.open({
    host: target.host.replace(/\.$/, ''),
    address,
    port: target.port,
    username: target.username,
    password: target.password,
    net: options.net,
    deadline: options.deadline,
    commandTimeoutMs: 20_000,
    onStep: options.onStep,
    now: options.now,
  });
}

/** Splits messages into batches of a bounded count and size. */
function batches<T extends { size: number }>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const item of items) {
    const size = Math.min(item.size, MAILBOX_MESSAGE_MAX);
    if (current.length > 0 && (current.length >= BATCH_COUNT || bytes + size > BATCH_BYTES)) {
      out.push(current);
      current = [];
      bytes = 0;
    }
    current.push(item);
    bytes += size;
  }
  if (current.length > 0) out.push(current);
  return out;
}

export interface MailboxPollResult {
  outcome: 'read' | 'held' | 'paused' | 'failed' | 'skipped';
  stored: number;
}

export function createMailboxPoller(deps: MailboxPollDeps) {
  const now = deps.now ?? Date.now;
  const pollMs = deps.pollMs ?? MAILBOX_POLL_MS;

  /**
   * Records a failure, and tells the admins once it has lasted. An ended
   * sign-in is told at once: waiting cannot mend it, only a person signing in.
   */
  async function failed(mailbox: MailboxRow, failure: ImapFailure | ApiFailure, at: number): Promise<void> {
    const since = mailbox.failingSince ?? at;
    const ended = failure instanceof ApiFailure && (failure.code === 'signed-out' || failure.code === 'app-refused');
    const due = mailbox.alertedAt === null && (ended || at - since >= MAILBOX_ALERT_AFTER_MS);
    await deps.store.record(
      mailbox.id,
      mailbox.accountKey,
      { checkedAt: at, error: { code: failure.code, step: failure.step, detail: failure.detail, at }, failingSince: since, ...(due ? { alertedAt: at } : {}) },
      at,
    );
    if (due) await deps.alert(mailbox, ended ? 'signed-out' : 'failing');
  }

  async function pause(mailbox: MailboxRow, reason: MailboxPause, count: number | null, fields: MailboxPollFields, at: number): Promise<void> {
    await deps.store.record(mailbox.id, mailbox.accountKey, { ...fields, checkedAt: at, okAt: at, paused: { reason, at, count }, alertedAt: at }, at);
    await deps.alert(mailbox, reason);
  }

  /** Marks the plus-address test's mails that have arrived. Their UIDs, so the read below leaves them out. */
  async function lookForTest(session: ImapSession, mailbox: MailboxRow, at: number): Promise<{ uids: Set<number>; fields: MailboxPollFields }> {
    const uids = new Set<number>();
    const test = mailbox.test;
    if (test === null || (test.plainAt !== null && test.plusAt !== null)) return { uids, fields: {} };
    if (at - test.sentAt > MAILBOX_TEST_WINDOW_MS) {
      // The plain mail came and the plus-address one never did: this host does not deliver them.
      return { uids, fields: test.plainAt !== null && test.plusAt === null && mailbox.plusAddressing !== 'no' ? { plusAddressing: 'no' } : {} };
    }
    const candidates = (await session.uidsFrom(test.fromUid + 1)).slice(0, MAILBOX_POLL_MAX);
    const fields: MailboxPollFields = {};
    for (const [uid, header] of await session.fetchHeaderField(candidates, MAILBOX_TEST_HEADER)) {
      const which = testMailOf(Buffer.concat([header, Buffer.from('\r\n')]), test.hash);
      if (which === null) continue;
      uids.add(uid);
      if (which === 'plain' && test.plainAt === null) {
        fields.testPlainAt = at;
        const whole = (await session.fetchHeaders([uid])).get(uid);
        if (whole !== undefined) fields.senderCheck = { ...senderCheckOf(headerLines(mailHeadOf(Buffer.concat([whole, Buffer.from('\r\n\r\n')])))), at };
      }
      if (which === 'plus' && test.plusAt === null) fields.testPlusAt = at;
    }
    if ((fields.testPlusAt ?? test.plusAt) !== null) fields.plusAddressing = 'yes';
    return { uids, fields };
  }

  /** Reads what arrived after the place, stores it, and moves the place after each stored batch. */
  async function read(session: ImapSession, mailbox: MailboxRow, inbox: ImapInbox, accept: InboundAccept, skip: Set<number>, deadline: number): Promise<{ stored: number; fields: MailboxPollFields }> {
    const after = mailbox.lastUid ?? inbox.uidNext - 1;
    const waiting = await session.uidsFrom(after + 1);
    const take = waiting.slice(0, MAILBOX_POLL_MAX);
    let lastUid = after;
    let lastMessageAt = mailbox.lastMessageAt;
    let stored = 0;
    let done = 0;
    const metas = [];
    for (let k = 0; k < take.length; k += 100) metas.push(...(await session.fetchMeta(take.slice(k, k + 100))));
    for (const batch of batches(metas)) {
      if (now() >= deadline) break;
      const whole = batch.filter((one) => one.size <= MAILBOX_MESSAGE_MAX && !skip.has(one.uid)).map((one) => one.uid);
      const large = batch.filter((one) => one.size > MAILBOX_MESSAGE_MAX && !skip.has(one.uid)).map((one) => one.uid);
      const bodies = await session.fetchBodies(whole);
      const headers = await session.fetchHeaders(large);
      const events: InboundCandidate[] = [];
      for (const one of batch) {
        if (skip.has(one.uid)) continue;
        const providerId = imapProviderId(inbox.uidValidity, one.uid);
        const raw = bodies.get(one.uid);
        if (raw !== undefined) {
          // A test mail that came late, or was not found by the header search: never stored.
          if (mailbox.test !== null && testMailOf(raw, mailbox.test.hash) !== null) continue;
          events.push(mailCandidate({ providerId, raw, occurredAt: one.receivedAt }));
          continue;
        }
        const header = headers.get(one.uid);
        // A message the server no longer has (moved away meanwhile): nothing to store.
        if (header !== undefined) events.push(mailTooLargeCandidate({ providerId, header, occurredAt: one.receivedAt }));
      }
      if (events.length > 0) {
        const result = await accept({ channel: MAIL_INBOUND_CHANNEL, account: mailbox.accountKey, source: IMAP_SOURCE, events });
        stored += result.stored;
      }
      // Stored: the place moves past this batch, and is kept at once, so a crash later re-reads none of it.
      lastUid = Math.max(lastUid, ...batch.map((one) => one.uid));
      for (const one of batch) if (one.receivedAt !== null && (lastMessageAt === null || one.receivedAt > lastMessageAt)) lastMessageAt = one.receivedAt;
      done += batch.length;
      await deps.store.record(mailbox.id, mailbox.accountKey, { lastUid, ...(lastMessageAt === null ? {} : { lastMessageAt }) }, now());
    }
    return { stored, fields: { lastUid, uidValidity: inbox.uidValidity, backlog: Math.max(0, waiting.length - done), ...(lastMessageAt === null ? {} : { lastMessageAt }) } };
  }

  const pollApi =
    deps.api === undefined
      ? null
      : createApiPollOne({
          meta: deps.meta,
          store: deps.store,
          now,
          pollMs,
          pollMax: MAILBOX_POLL_MAX,
          waitingMax: MAILBOX_WAITING_MAX,
          gapMs: MAILBOX_GAP_MS,
          testWindowMs: MAILBOX_TEST_WINDOW_MS,
          context: deps.api.context,
          reader: deps.api.reader,
          failed,
          pause,
          waiting: (accountKey) => waitingFor(deps.meta, accountKey),
          testMailOf,
        });

  async function pollOne(mailbox: MailboxRow, accept: InboundAccept): Promise<MailboxPollResult> {
    if (mailbox.paused !== null) return { outcome: 'skipped', stored: 0 };
    if (mailbox.kind !== 'imap') return pollApi === null ? { outcome: 'skipped', stored: 0 } : pollApi(mailbox as MailboxRow & { kind: 'microsoft' | 'google' }, accept);
    const at = now();
    const deadline = at + pollMs;
    let session: ImapSession;
    try {
      session = await openMailbox(
        { host: mailbox.host, port: mailbox.port, username: mailbox.username, password: openMailboxSecret(mailbox.sealedSecret, deps.secret) },
        { hostCheck: deps.hostCheck, net: deps.net, deadline, now },
      );
    } catch (error) {
      if (!(error instanceof ImapFailure)) throw error;
      await failed(mailbox, error, at);
      return { outcome: 'failed', stored: 0 };
    }
    try {
      const inbox = await session.examineInbox();
      if (mailbox.uidValidity !== null && inbox.uidValidity !== mailbox.uidValidity) {
        // Every UID means another message now. How many arrived since the last one stored, so a person can choose.
        const since = await session.uidsSince((mailbox.lastMessageAt ?? mailbox.baselineAt) - 24 * 60 * 60 * 1000);
        await pause(mailbox, 'numbering-changed', since.length, { uidNext: inbox.uidNext, error: { code: 'numbering-changed', step: 'open', detail: null, at } }, at);
        return { outcome: 'paused', stored: 0 };
      }
      const test = await lookForTest(session, mailbox, at);
      const base: MailboxPollFields = { ...test.fields, checkedAt: at, uidNext: inbox.uidNext, error: null, failingSince: null, alertedAt: null };
      const after = mailbox.lastUid ?? inbox.uidNext - 1;
      if (mailbox.reader === null) {
        // Nothing reads it: its mail stays in the mailbox, and the place holds.
        const waiting = (await session.uidsFrom(after + 1)).filter((uid) => !test.uids.has(uid)).length;
        await deps.store.record(mailbox.id, mailbox.accountKey, { ...base, okAt: now(), backlog: waiting, heldBack: 'no-reader' }, now());
        return { outcome: 'held', stored: 0 };
      }
      if (at - mailbox.movedAt > MAILBOX_GAP_MS) {
        const waiting = (await session.uidsFrom(after + 1)).filter((uid) => !test.uids.has(uid)).length;
        if (waiting > 0) {
          await pause(mailbox, 'gap', waiting, { ...base, backlog: waiting }, at);
          return { outcome: 'paused', stored: 0 };
        }
      }
      if ((await waitingFor(deps.meta, mailbox.accountKey)) >= MAILBOX_WAITING_MAX) {
        const waiting = (await session.uidsFrom(after + 1)).length;
        await deps.store.record(mailbox.id, mailbox.accountKey, { ...base, okAt: now(), backlog: waiting, heldBack: 'backpressure' }, now());
        return { outcome: 'held', stored: 0 };
      }
      const result = await read(session, mailbox, inbox, accept, test.uids, deadline);
      await deps.store.record(mailbox.id, mailbox.accountKey, { ...base, ...result.fields, okAt: now(), movedAt: now(), heldBack: null }, now());
      return { outcome: 'read', stored: result.stored };
    } catch (error) {
      if (!(error instanceof ImapFailure)) throw error;
      await failed(mailbox, error, at);
      return { outcome: 'failed', stored: 0 };
    } finally {
      await session.close();
    }
  }

  /** Every mailbox of these kinds this server reads, a few side by side. One's trouble never stops another. */
  async function pollAll(accept: InboundAccept, kinds: readonly MailboxRow['kind'][] = ['imap']): Promise<MailboxPollResult[]> {
      if (!deps.allowed()) return [];
      const mailboxes = (await deps.store.list()).filter((one) => one.paused === null && kinds.includes(one.kind));
      const results: MailboxPollResult[] = [];
      let next = 0;
      const worker = async (): Promise<void> => {
        for (;;) {
          const mailbox = mailboxes[next];
          next += 1;
          if (mailbox === undefined) return;
          try {
            results.push(await pollOne(mailbox, accept));
          } catch {
            // This server's own trouble (the database): the next minute asks again, from the same place.
            results.push({ outcome: 'failed', stored: 0 });
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(SIDE_BY_SIDE, mailboxes.length) }, worker));
      return results;
  }

  return {
    pollOne,
    pollAll,

    /**
     * The mail channel's `imap` source. `addresses` lists the connected mailboxes' own addresses, lower-cased, for a
     * reader that leaves this server's own addresses out of a mail's people; a channel that does not ask ignores it.
     * Its trust rule is the name the mailbox's server writes its sender checks under, once a test mail showed it.
     * Until then (and for a mailbox gone) none: its mail reads as unknown.
     */
    source(): MailSource {
      const source = {
        name: IMAP_SOURCE,
        trustRule: async (account: string): Promise<MailTrustRule> => {
          const mailbox = await deps.store.byAccount(account);
          const check = mailbox?.kind === 'imap' ? mailbox.senderCheck : null;
          return check?.state === 'found' && check.server !== null ? { kind: 'authentication-results', authservIds: [check.server] } : { kind: 'none' };
        },
        connected: async () => deps.allowed() && (await deps.store.list()).some((one) => one.paused === null && one.kind === 'imap'),
        poll: (accept: InboundAccept) => pollAll(accept),
        addresses: async (): Promise<string[]> => [...new Set((await deps.store.list()).map((one) => one.address.toLowerCase()))],
      };
      return source;
    },

    /**
     * The `graph` and `gmail` sources: Microsoft and Google mailboxes, read through their APIs. Their trust rules
     * are the provider's own checks: Microsoft 365's on mail Exchange stamped as from outside, Gmail's under
     * {@link GMAIL_AUTHSERV_ID} (`reader/trust.ts`).
     */
    apiSources(): MailSource[] {
      return (
        [
          ['graph', 'microsoft'],
          ['gmail', 'google'],
        ] as const
      ).map(([name, kind]) => ({
        name,
        connected: async () => deps.api !== undefined && deps.allowed() && (await deps.store.list()).some((one) => one.paused === null && one.kind === kind),
        trustRule: async (account: string): Promise<MailTrustRule> => {
          if ((await deps.store.byAccount(account))?.kind !== kind) return { kind: 'none' };
          return kind === 'microsoft' ? { kind: 'microsoft-365' } : { kind: 'authentication-results', authservIds: [GMAIL_AUTHSERV_ID] };
        },
        poll: async (accept: InboundAccept) => {
          // Ended sign-ins are cleared a minute at a time; never in a test's way.
          await deps.api?.sweep?.().catch(() => undefined);
          return pollAll(accept, [kind]);
        },
      }));
    },
  };
}

export type MailboxPoller = ReturnType<typeof createMailboxPoller>;
