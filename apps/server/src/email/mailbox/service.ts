// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CONNECTING, CHANGING AND REMOVING A MAILBOX, and what the Mailboxes screens
 * read.
 *
 * ─── Connecting ─────────────────────────────────────────────────────────────
 * A connect runs every step a poll will (find the server, secure the
 * connection, sign in, open the inbox, read the newest message's header) and
 * saves only when all of them pass. It starts at "now": the newest UID it saw
 * is where reading begins, so mail already in the mailbox is never read.
 *
 * A change runs the same steps. Pointed at another account (another server or
 * another sign-in), the mailbox is a new one: a new account key, a new start
 * at "now", its old place dropped. The same account keeps its place. The
 * address names the mailbox and does not change: another address is another
 * mailbox.
 *
 * ─── What leaves this file ──────────────────────────────────────────────────
 * Never the password: a view says only that one is saved. A failure carries
 * its step, its code and at most 200 characters of the server's own words.
 */
import type { MetaDb } from '@adminium/meta';

import { MAIL_INBOUND_CHANNEL } from '../inbound/index.js';
import { PLAIN_DOTTED } from '../plain-address.js';
import { isImapPort, openMailboxSecret, sealMailboxSecret, type MailboxHostCheck } from './guard.js';
import { ApiFailure, type ApiFailureCode } from './api-http.js';
import type { ApiContext, ApiReader } from './api-readers.js';
import { ImapFailure, IMAP_STEPS, type ImapFailureCode, type ImapNet, type ImapStep } from './imap-client.js';
import { GMAIL_AUTHSERV_ID, MAILBOX_POLL_MAX, MAILBOX_POLL_MS, openMailbox } from './poll.js';
import { MailboxConflictError, type MailboxFailureCode, type MailboxHold, type MailboxPause, type MailboxRow, type MailboxSenderCheckState, type MailboxStore, type PlusAddressing } from './store.js';
import { sendMailboxTest, testStateOf, type MailboxTestDeps, type MailboxTestState } from './test-mail.js';

/** The ways a mailbox can be connected: a password (`imap`), a Microsoft or Google sign-in, or Resend (not in this version). */
export const MAILBOX_WAYS = ['imap', 'microsoft', 'google', 'resend'] as const;
export type MailboxWay = (typeof MAILBOX_WAYS)[number];

/** Why a way cannot be used now. */
export type MailboxWayReason =
  /** `ADMINIUM_NETWORK_FEATURES=off`: it needs the provider's servers on the internet. */
  | 'network-off'
  /** This server's operator keeps mailboxes off (the trial profile). */
  | 'trial-mode'
  | 'hosted-mode'
  /** Not in this version. */
  | 'later';

/** Microsoft and Google mailboxes: the context a reader calls with, and the reader. */
export interface MailboxApiDeps {
  context(mailbox: MailboxRow, deadline: number): Promise<ApiContext>;
  reader(kind: 'microsoft' | 'google'): ApiReader;
}

export interface MailboxWayView {
  way: MailboxWay;
  available: boolean;
  reason: MailboxWayReason | null;
}

/** How a mailbox is doing, in one word, most urgent first. */
export type MailboxHealth = 'off' | 'needs-person' | 'failing' | 'waiting-for-app' | 'held-back' | 'catching-up' | 'healthy';

export interface MailboxView {
  id: string;
  revision: number;
  way: MailboxWay;
  address: string;
  host: string;
  port: number;
  /** The sign-in: over IMAP the user name, with Microsoft or Google the account that signed in. */
  username: string;
  /** Always true: a password or a sign-in is saved. It is never shown. */
  passwordSaved: true;
  /** Microsoft: a shared mailbox, read with `username`'s sign-in. */
  shared: boolean;
  /** When the provider ends the sign-in by itself (Google, for an app still in testing); null when it did not say. */
  signInEndsAt: number | null;
  reader: string | null;
  health: MailboxHealth;
  paused: { reason: MailboxPause; at: number; count: number | null } | null;
  error: { code: MailboxFailureCode; step: ImapStep | null; detail: string | null; at: number } | null;
  failingSince: number | null;
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  /** Messages waiting in the mailbox beyond what has been read. */
  backlog: number;
  heldBack: MailboxHold | null;
  plusAddressing: PlusAddressing;
  test: { state: MailboxTestState; sentAt: number; plainAt: number | null; plusAt: number | null } | null;
  /**
   * Whose checks its mail's senders are judged by. IMAP: what the last plain test mail showed (null before any).
   * Microsoft and Google: `provider`, their own (Gmail's under `server`).
   */
  senderCheck: { state: MailboxSenderCheckState | 'provider'; server: string | null; at: number | null } | null;
  /** Since when mail is read: the connect, or the last "start from now". */
  baselineAt: number;
  createdAt: number;
}

export interface MailboxFailureView {
  step: ImapStep;
  code: ImapFailureCode | ApiFailureCode;
  detail: string | null;
}

export interface MailboxConnectResult {
  connected: boolean;
  mailbox: MailboxView | null;
  /** The steps that passed, in order. */
  passed: ImapStep[];
  failure: MailboxFailureView | null;
}

export class MailboxInputError extends Error {
  override readonly name = 'MailboxInputError';

  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export class MailboxStateError extends Error {
  override readonly name = 'MailboxStateError';

  constructor(
    readonly reason: 'not-paused' | 'too-many' | 'unknown-reader' | 'gone' | 'wrong-kind',
    message: string,
  ) {
    super(message);
  }
}

export interface MailboxServiceDeps {
  meta: MetaDb;
  store: MailboxStore;
  secret: string;
  /** May this server read mailboxes now, and if not why: the trial profile's answer. */
  policy(): { allowed: boolean; reason: 'trial-mode' | 'hosted-mode' | null };
  networkFeatures: boolean;
  /** The apps that read mail: their key and name. */
  readers(): Promise<readonly { key: string; name: string }[]>;
  /** Whether this server sends mail. */
  sending(): Promise<boolean>;
  hostCheck?: MailboxHostCheck | undefined;
  net?: ImapNet | undefined;
  transport?: MailboxTestDeps['transport'];
  api?: MailboxApiDeps | undefined;
  now?: (() => number) | undefined;
}

export interface MailboxConnectInput {
  address: string;
  host: string;
  port: number;
  username?: string | undefined;
  password: string;
}

function healthOf(row: MailboxRow, allowed: boolean): MailboxHealth {
  if (!allowed) return 'off';
  if (row.paused !== null) return 'needs-person';
  if (row.error !== null && row.failingSince !== null) return 'failing';
  if (row.heldBack === 'no-reader') return 'waiting-for-app';
  if (row.heldBack === 'backpressure') return 'held-back';
  if (row.backlog > 0) return 'catching-up';
  return 'healthy';
}

export function mailboxView(row: MailboxRow, allowed: boolean, at: number): MailboxView {
  const state = testStateOf(row, at);
  return {
    id: row.id,
    revision: row.revision,
    way: row.kind,
    address: row.address,
    host: row.host,
    port: row.port,
    username: row.username,
    passwordSaved: true,
    shared: row.kind !== 'imap' && row.address !== row.username.toLowerCase(),
    signInEndsAt: row.signInEndsAt,
    reader: row.reader,
    health: healthOf(row, allowed),
    paused: row.paused,
    error: row.error,
    failingSince: row.failingSince,
    checkedAt: row.checkedAt,
    okAt: row.okAt,
    lastMessageAt: row.lastMessageAt,
    backlog: row.backlog,
    heldBack: row.heldBack,
    plusAddressing: row.plusAddressing,
    test: row.test === null || state === null ? null : { state, sentAt: row.test.sentAt, plainAt: row.test.plainAt, plusAt: row.test.plusAt },
    senderCheck:
      row.kind === 'microsoft'
        ? { state: 'provider', server: null, at: null }
        : row.kind === 'google'
          ? { state: 'provider', server: GMAIL_AUTHSERV_ID, at: null }
          : row.senderCheck,
    baselineAt: row.baselineAt,
    createdAt: row.createdAt,
  };
}

/** One hour of a mailbox's last day: what arrived, and what became of it. */
export interface MailboxHour {
  /** The hour's start, epoch ms. */
  at: number;
  received: number;
  done: number;
  ignored: number;
  failed: number;
  waiting: number;
}

export interface MailboxEventView {
  at: number;
  state: 'done' | 'ignored' | 'failed' | 'waiting' | 'erased';
  /** The reader's or the core's stable reason; never a word of the mail. */
  reason: string | null;
  tooLarge: boolean;
}

const HOUR = 60 * 60 * 1000;

function stateOf(state: string): MailboxEventView['state'] {
  if (state === 'processed') return 'done';
  if (state === 'ignored' || state === 'failed' || state === 'erased') return state;
  return 'waiting';
}

export function createMailboxService(deps: MailboxServiceDeps) {
  const now = deps.now ?? Date.now;
  const allowed = (): boolean => deps.policy().allowed;

  function inputOf(input: MailboxConnectInput): { address: string; host: string; port: number; username: string; password: string } {
    const address = input.address.trim();
    if (address.length > 254 || !PLAIN_DOTTED.test(address)) throw new MailboxInputError('address', 'That is not one plain e-mail address.');
    const host = input.host.trim().toLowerCase().replace(/\.$/, '');
    if (host.length === 0) throw new MailboxInputError('host', 'Name the mail server.');
    if (!isImapPort(input.port)) throw new MailboxInputError('port', 'A mailbox is read on port 993 (TLS) or 143 (STARTTLS).');
    // The address names the mailbox, lowercased; signing in with it is the usual sign-in.
    const username = (input.username ?? '').trim() || address.toLowerCase();
    if (input.password.length === 0) throw new MailboxInputError('password', 'Enter the password.');
    return { address: address.toLowerCase(), host, port: input.port, username, password: input.password };
  }

  /** Runs every step against a mailbox, and gives back where reading would start. */
  async function check(target: { host: string; port: number; username: string; password: string }): Promise<
    { ok: true; passed: ImapStep[]; place: { uidValidity: string; uidNext: number; lastUid: number } } | { ok: false; passed: ImapStep[]; failure: MailboxFailureView }
  > {
    const passed: ImapStep[] = [];
    let current: ImapStep = 'find';
    const step = (next: string): void => {
      if ((IMAP_STEPS as readonly string[]).includes(next) && next !== current) {
        passed.push(current);
        current = next as ImapStep;
      }
    };
    let session;
    try {
      session = await openMailbox(target, { hostCheck: deps.hostCheck, net: deps.net, deadline: now() + MAILBOX_POLL_MS, now, onStep: step });
    } catch (error) {
      if (!(error instanceof ImapFailure)) throw error;
      return { ok: false, passed, failure: { step: error.step, code: error.code, detail: error.detail } };
    }
    try {
      const inbox = await session.examineInbox();
      step('read');
      if (inbox.exists > 0) {
        const newest = await session.uidsFrom(Math.max(1, inbox.uidNext - 1));
        if (newest.length > 0) await session.fetchHeaders(newest.slice(-1));
      }
      passed.push('read');
      return { ok: true, passed, place: { uidValidity: inbox.uidValidity, uidNext: inbox.uidNext, lastUid: inbox.uidNext - 1 } };
    } catch (error) {
      if (!(error instanceof ImapFailure)) throw error;
      return { ok: false, passed, failure: { step: error.step, code: error.code, detail: error.detail } };
    } finally {
      await session.close();
    }
  }

  async function need(id: string): Promise<MailboxRow> {
    const row = await deps.store.get(id);
    if (row === null) throw new MailboxStateError('gone', 'No such mailbox.');
    return row;
  }

  const view = (row: MailboxRow): MailboxView => mailboxView(row, allowed(), now());

  return {
    view,

    async ways(): Promise<MailboxWayView[]> {
      const policy = deps.policy();
      return MAILBOX_WAYS.map((way) => {
        if (!policy.allowed) return { way, available: false, reason: policy.reason ?? 'trial-mode' };
        if (way === 'imap') return { way, available: true, reason: null };
        // Resend's own screen connects it (`email/resend`).
        if (way === 'resend' && deps.networkFeatures) return { way, available: true, reason: null };
        // Mailbox login reaches a mail server on the install's own network; the others need the provider's.
        if (!deps.networkFeatures) return { way, available: false, reason: 'network-off' };
        if (way === 'microsoft' || way === 'google') return { way, available: deps.api !== undefined, reason: deps.api !== undefined ? null : 'later' };
        return { way, available: false, reason: 'later' };
      });
    },

    async list(): Promise<MailboxView[]> {
      return (await deps.store.list()).map(view);
    },

    async get(id: string): Promise<MailboxView> {
      return view(await need(id));
    },

    readers: () => deps.readers(),
    sending: () => deps.sending(),

    async connect(input: MailboxConnectInput, by: string | null): Promise<MailboxConnectResult> {
      const fields = inputOf(input);
      if ((await deps.store.byAddress(fields.address)) !== null) throw new MailboxConflictError('That address is already connected.');
      const checked = await check(fields);
      if (!checked.ok) return { connected: false, mailbox: null, passed: checked.passed, failure: checked.failure };
      const row = await deps.store.create(
        { kind: 'imap', address: fields.address, host: fields.host, port: fields.port, username: fields.username, sealedSecret: sealMailboxSecret(fields.password, deps.secret), ...checked.place },
        by,
        now(),
      );
      return { connected: true, mailbox: view(row), passed: checked.passed, failure: null };
    },

    async change(id: string, revision: number, input: Omit<MailboxConnectInput, 'address' | 'password'> & { password?: string | undefined }): Promise<MailboxConnectResult> {
      const before = await need(id);
      if (before.kind !== 'imap') throw new MailboxStateError('wrong-kind', 'This mailbox reads with a sign-in: sign in again instead.');
      const password = input.password === undefined || input.password.length === 0 ? openMailboxSecret(before.sealedSecret, deps.secret) : input.password;
      const fields = inputOf({ ...input, address: before.address, password });
      const checked = await check(fields);
      if (!checked.ok) return { connected: false, mailbox: null, passed: checked.passed, failure: checked.failure };
      // Another server or another sign-in is another account: it starts again from now.
      const another = fields.host !== before.host || fields.username.toLowerCase() !== before.username.toLowerCase();
      const row = await deps.store.change(
        id,
        revision,
        { host: fields.host, port: fields.port, username: fields.username, sealedSecret: sealMailboxSecret(fields.password, deps.secret), fresh: another ? checked.place : null },
        now(),
      );
      return { connected: true, mailbox: view(row), passed: checked.passed, failure: null };
    },

    async setReader(id: string, revision: number, reader: string | null): Promise<MailboxView> {
      if (reader !== null && !(await deps.readers()).some((one) => one.key === reader)) throw new MailboxStateError('unknown-reader', 'No installed app reads mail by that name.');
      return view(await deps.store.setReader(id, revision, reader, now()));
    },

    /** "Start from now": what waits in the mailbox stays there, and reading begins after the newest message. */
    async startFromNow(id: string, revision: number): Promise<MailboxConnectResult> {
      const before = await need(id);
      if (before.kind !== 'imap') {
        const api = deps.api;
        if (api === undefined) throw new MailboxStateError('wrong-kind', 'This server does not read that kind of mailbox.');
        try {
          const context = await api.context(before, now() + MAILBOX_POLL_MS);
          const cursor = await api.reader(before.kind).start(context, now());
          return { connected: true, mailbox: view(await deps.store.restart(id, revision, { uidValidity: null, lastUid: null, uidNext: null, cursor }, now())), passed: [], failure: null };
        } catch (error) {
          if (!(error instanceof ApiFailure)) throw error;
          return { connected: false, mailbox: null, passed: [], failure: { step: error.step, code: error.code, detail: error.detail } };
        }
      }
      const checked = await check({ host: before.host, port: before.port, username: before.username, password: openMailboxSecret(before.sealedSecret, deps.secret) });
      if (!checked.ok) return { connected: false, mailbox: null, passed: checked.passed, failure: checked.failure };
      return { connected: true, mailbox: view(await deps.store.restart(id, revision, checked.place, now())), passed: checked.passed, failure: null };
    },

    /**
     * "Bring them in": after a gap, reading goes on from where it stopped. After
     * a renumbering, from the day before the last stored mail, when that is at
     * most a poll's worth; a repeat of a mail already stored is the reader's to
     * know by its Message-ID.
     */
    async bringIn(id: string, revision: number): Promise<MailboxConnectResult> {
      const before = await need(id);
      if (before.paused === null) throw new MailboxStateError('not-paused', 'Reading is not stopped.');
      if (before.paused.reason === 'gap' || before.kind !== 'imap') return { connected: true, mailbox: view(await deps.store.resume(id, revision, null, now())), passed: [], failure: null };
      const password = openMailboxSecret(before.sealedSecret, deps.secret);
      let session;
      try {
        session = await openMailbox({ host: before.host, port: before.port, username: before.username, password }, { hostCheck: deps.hostCheck, net: deps.net, deadline: now() + MAILBOX_POLL_MS, now });
      } catch (error) {
        if (!(error instanceof ImapFailure)) throw error;
        return { connected: false, mailbox: null, passed: [], failure: { step: error.step, code: error.code, detail: error.detail } };
      }
      try {
        const inbox = await session.examineInbox();
        const since = await session.uidsSince((before.lastMessageAt ?? before.baselineAt) - 24 * HOUR);
        if (since.length > MAILBOX_POLL_MAX) throw new MailboxStateError('too-many', `More than ${MAILBOX_POLL_MAX} messages arrived since then. Start from now instead.`);
        const first = since[0];
        const place = { uidValidity: inbox.uidValidity, lastUid: first === undefined ? inbox.uidNext - 1 : first - 1 };
        return { connected: true, mailbox: view(await deps.store.resume(id, revision, place, now())), passed: [], failure: null };
      } catch (error) {
        if (!(error instanceof ImapFailure)) throw error;
        return { connected: false, mailbox: null, passed: [], failure: { step: error.step, code: error.code, detail: error.detail } };
      } finally {
        await session.close();
      }
    },

    async sendTest(id: string, by: string | null): Promise<MailboxView> {
      const row = await need(id);
      await sendMailboxTest({ meta: deps.meta, secret: deps.secret, store: deps.store, transport: deps.transport, now }, row, by);
      return view(await need(id));
    },

    async remove(id: string): Promise<MailboxRow> {
      const row = await deps.store.remove(id);
      if (row === null) throw new MailboxStateError('gone', 'No such mailbox.');
      return row;
    },

    /** The last 24 hours of a mailbox's mail, by the hour, and its newest events. Never a word of a mail. */
    async day(id: string): Promise<{ hours: MailboxHour[]; recent: MailboxEventView[] }> {
      const row = await need(id);
      const end = now();
      const start = Math.floor((end - 24 * HOUR) / HOUR) * HOUR + HOUR;
      const events = await deps.meta.db
        .selectFrom('adminium_inbound_events')
        .select(['receivedAt', 'state', 'reason', 'kind'])
        .where('channel', '=', MAIL_INBOUND_CHANNEL)
        .where('account', '=', row.accountKey)
        .where('receivedAt', '>=', start - HOUR)
        .orderBy('receivedAt', 'desc')
        .limit(5000)
        .execute();
      const hours: MailboxHour[] = [];
      for (let at = start - HOUR; at < end; at += HOUR) hours.push({ at, received: 0, done: 0, ignored: 0, failed: 0, waiting: 0 });
      for (const event of events) {
        const received = Number(event.receivedAt);
        if (received < end - 24 * HOUR) continue;
        const hour = hours[Math.floor((received - (start - HOUR)) / HOUR)];
        if (hour === undefined) continue;
        hour.received += 1;
        const state = stateOf(event.state);
        if (state === 'done' || state === 'erased') hour.done += 1;
        else if (state === 'ignored') hour.ignored += 1;
        else if (state === 'failed') hour.failed += 1;
        else hour.waiting += 1;
      }
      const recent = events.slice(0, 10).map((event) => ({ at: Number(event.receivedAt), state: stateOf(event.state), reason: event.reason, tooLarge: event.kind === 'too-large' }));
      return { hours: hours.slice(-24), recent };
    },
  };
}

export type MailboxService = ReturnType<typeof createMailboxService>;
