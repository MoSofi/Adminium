// SPDX-License-Identifier: AGPL-3.0-only
/**
 * READING MAIL A RESEND ACCOUNT RECEIVED: the `resend` source of the mail
 * channel.
 *
 * ─── One way in, on every server ────────────────────────────────────────────
 * Resend's webhook carries only a mail's metadata, never its content, so the
 * content is always read through the API. A desktop, which Resend cannot
 * call, reads once a minute on the mail channel's schedule. A server Resend
 * can call reads the same way, and the webhook only says "read now": a
 * genuine one queues the channel's read at once and stores nothing itself. A
 * webhook that never comes delays mail by a minute and loses none.
 *
 * ─── History is never read ──────────────────────────────────────────────────
 * The account starts at "now". Where reading stands is the received time and
 * id of the newest mail stored with every earlier one stored too; it moves
 * only once the mail up to it is stored, so a missed minute delays mail and
 * loses none, and a crash re-reads what it had not yet stored (a repeat is the
 * core's to drop). Mail is read oldest first.
 *
 * ─── Resend keeps received mail for a while, not for ever ───────────────────
 * Unlike a mailbox, mail waits at Resend only so long ({@link RESEND_KEEPS_MS}).
 * While no app reads the account, nothing is downloaded, and the oldest mail
 * waiting is noted; once it has waited {@link RESEND_WINDOW_WARN_MS}, the
 * people who manage this server's settings are told, once.
 *
 * ─── What is stored ─────────────────────────────────────────────────────────
 * The raw message, exactly as Resend's link gives it, with one line put in
 * front: {@link RESEND_AUTH_HEADER}, what Resend's receiving server found about
 * the sender (SPF, DKIM, DMARC). A trace line in front is what every mail
 * server adds; the reader trusts only the FIRST line of a mail from this
 * source ({@link resendAuthOf}), never a copy further down, which a sender
 * could have written. A mail larger than {@link RESEND_MESSAGE_MAX}, or one
 * Resend kept no content for, is stored as its header block alone.
 *
 * ─── What is read but never stored ──────────────────────────────────────────
 * Gmail's forwarding confirmation, which an owner forwarding Gmail here needs
 * and has no inbox to read: from Google's forwarding sender, passing DKIM and
 * DMARC as Google. Its code (in its subject) is kept sealed for the owner to
 * read in Settings, until mail is forwarded or a day passes. The mail itself
 * never reaches the core, and its link is never opened.
 *
 * ─── Bounds ─────────────────────────────────────────────────────────────────
 * One read lists at most {@link RESEND_LIST_PAGES} pages and downloads at most
 * {@link RESEND_FETCH_MAX} mails, within {@link RESEND_POLL_MS}. While
 * {@link MAILBOX_WAITING_MAX} of the account's mail waits for the reader,
 * nothing more is downloaded.
 */
import type { MetaDb } from '@adminium/meta';

import { decryptSecret, encryptSecret } from '../../config/secrets.js';
import type { InboundAccept, InboundAccount, InboundCandidate, InboundDelivery, InboundProof } from '../../inbound/index.js';
import { mailCandidate, mailTooLargeCandidate, MAIL_INBOUND_CHANNEL, type MailSource } from '../inbound/index.js';
import { MAILBOX_ALERT_AFTER_MS, MAILBOX_MESSAGE_MAX, MAILBOX_WAITING_MAX } from '../mailbox/poll.js';
import { createResendApi, ResendFailure, type ReceivedEmail, type ReceivedListItem, type ResendApi, type ResendApiDeps, type ResendAuthentication } from './api.js';
import { resendKey } from './key.js';
import type { ResendErrorCode, ResendPollFields, ResendRow, ResendStore } from './store.js';
import { svixRefusal } from './svix.js';

/** The source's name, on its events, in the door's path and in the failed list. */
export const RESEND_SOURCE = 'resend';
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long Resend keeps received mail. */
export const RESEND_KEEPS_MS = 30 * DAY_MS;
/** Mail waiting unread this long tells the admins, while there is still time. */
export const RESEND_WINDOW_WARN_MS = 21 * DAY_MS;
/** A list page: Resend's largest. */
const PAGE = 100;
/** Pages one listing reads, at most. More than this since the last read, and the listing narrows to an earlier span. */
export const RESEND_LIST_PAGES = 5;
/** Narrowings, at most, before one read gives up as `too-many`. */
const NARROWINGS = 8;
/** Mails one read downloads, at most: the rest wait for the next. Resend takes ten calls a second for the whole team. */
export const RESEND_FETCH_MAX = 50;
/** How long one read may run. */
export const RESEND_POLL_MS = 30_000;
/** The largest message downloaded whole, as for a mailbox. A larger one is stored as its header block. */
export const RESEND_MESSAGE_MAX = MAILBOX_MESSAGE_MAX;
/** How long Gmail's forwarding code is shown. */
export const RESEND_GMAIL_CODE_MS = DAY_MS;

/** The line put in front of every stored mail: what Resend's receiving server found. */
export const RESEND_AUTH_HEADER = 'X-Adminium-Resend-Auth';

const GOOGLE_FORWARDING = 'forwarding-noreply@google.com';
/** The code leads the subject in every language Gmail writes it in: `(#123456789) …`. */
const GMAIL_CODE = /^\(#(\d{6,12})\)/;

/** The first line of a stored mail, as {@link resendAuthOf} reads it. */
export function resendAuthLine(auth: ResendAuthentication): string {
  return `${RESEND_AUTH_HEADER}: spf=${auth.spf}; dkim=${auth.dkim}; dmarc=${auth.dmarc}\r\n`;
}

/** Resend gave no findings: the line is written all the same, so line one is always this source's own. */
const NO_FINDINGS: ResendAuthentication = { spf: 'unknown', dkim: 'unknown', dmarc: 'unknown' };

/**
 * The message's header block without any `X-Adminium-Resend-Auth` of its own,
 * folded lines and all: such a line can only be the sender's writing, so it
 * goes before this source writes its own above it. The body, and every other
 * byte, is left as it came.
 */
export function withoutResendAuth(raw: Buffer): Buffer {
  const text = raw.toString('latin1');
  const crlf = text.indexOf('\r\n\r\n');
  const lf = text.indexOf('\n\n');
  const end = crlf >= 0 && (lf < 0 || crlf < lf) ? crlf + 2 : lf >= 0 ? lf + 1 : text.length;
  const head = text.slice(0, end);
  if (!/^x-adminium-resend-auth[ \t]*:/im.test(head)) return raw;
  const lines = head.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const kept: string[] = [];
  let dropping = false;
  for (const line of lines) {
    // A folded line belongs to the field above it, and goes with it.
    if (!/^[ \t]/.test(line)) dropping = /^x-adminium-resend-auth[ \t]*:/i.test(line);
    if (!dropping) kept.push(line);
  }
  return Buffer.concat([Buffer.from(kept.join(''), 'latin1'), raw.subarray(Buffer.byteLength(head, 'latin1'))]);
}

const AUTH_LINE = new RegExp(`^${RESEND_AUTH_HEADER}: spf=([a-z_]{1,20}); dkim=([a-z_]{1,20}); dmarc=([a-z_]{1,20})\\r?\\n`);

/**
 * What Resend found about a stored mail's sender, read from its FIRST line
 * only, and only for mail of this source: a copy anywhere else in the mail is
 * the sender's own writing. Null when there is none.
 */
export function resendAuthOf(source: string, raw: Buffer): ResendAuthentication | null {
  if (source !== RESEND_SOURCE) return null;
  const match = AUTH_LINE.exec(raw.subarray(0, 200).toString('latin1'));
  if (match === null) return null;
  const check = (value: string | undefined) => (value === 'pass' || value === 'fail' || value === 'gray' || value === 'processing_failed' ? value : 'unknown');
  return { spf: check(match[1]), dkim: check(match[2]), dmarc: check(match[3]) };
}

/** More mail since the last read than one read can list in order, even narrowed. */
class TooManyError extends Error {
  override readonly name = 'TooManyError';
}

/** Why the admins are told. */
export type ResendAlert = 'failing' | 'window';

export interface ResendSourceDeps {
  meta: MetaDb;
  store: ResendStore;
  secret: string;
  /** Whether this server may read now: the trial profile's answer and the network switch. */
  allowed(): boolean;
  /** Tells the admins; never throws. */
  alert(account: ResendRow, why: ResendAlert): Promise<void>;
  /** Queues the mail channel's read at once: what a genuine webhook does. */
  wake?: (() => Promise<unknown>) | undefined;
  /** For tests: how Resend is called. */
  api?: Omit<ResendApiDeps, 'key'> | undefined;
  now?: (() => number) | undefined;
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

/** In reading order: received time, then id. */
const order = (a: { receivedAt: number; id: string }, b: { receivedAt: number; id: string }): number => a.receivedAt - b.receivedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Whether a listed mail comes after where reading stands. */
function after(item: ReceivedListItem, mark: { at: number; id: string | null }): boolean {
  if (item.receivedAt !== mark.at) return item.receivedAt > mark.at;
  return mark.id === null || item.id > mark.id;
}

/** A header block built from what Resend says of a mail, for one whose raw message is not read. */
function headerBlock(email: Pick<ReceivedEmail, 'headers' | 'from' | 'subject'>): Buffer {
  const lines: string[] = [];
  const clean = (value: string) => value.replace(/[\r\n]+/g, ' ');
  const names = Object.keys(email.headers).filter((name) => name.trim().toLowerCase() !== RESEND_AUTH_HEADER.toLowerCase());
  if (names.length > 0) for (const name of names) lines.push(`${name}: ${clean(email.headers[name] ?? '')}`);
  else lines.push(`from: ${clean(email.from)}`, `subject: ${clean(email.subject)}`);
  return Buffer.from(`${lines.join('\r\n')}\r\n\r\n`, 'utf8');
}

function fromAddress(from: string): string {
  const angle = /<([^<>]+)>\s*$/.exec(from);
  return (angle?.[1] ?? from).trim().toLowerCase();
}

export interface ResendSource {
  source(): MailSource;
  /** One read now, as the channel's schedule runs it. */
  poll(accept: InboundAccept): Promise<void>;
  /** The API for a key, as this source calls it. */
  api(key: string): ResendApi;
}

export function createResendSource(deps: ResendSourceDeps): ResendSource {
  const now = deps.now ?? Date.now;
  const key = resendKey(deps.secret);
  const api = (plain: string): ResendApi => createResendApi({ key: plain, ...(deps.api ?? {}) });

  /**
   * Every mail listed after where reading stands, oldest first. Whatever order
   * Resend lists in, a span is read only once every mail in it was listed: when
   * one read cannot list them all, the span is halved from where reading stands
   * until it can. `until` is where the span ended (null: now, all of it).
   */
  async function listSince(client: ResendApi, mark: { at: number; id: string | null }, deadline: number): Promise<{ items: ReceivedListItem[]; until: number | null }> {
    let until: number | null = null;
    for (let narrowing = 0; narrowing <= NARROWINGS; narrowing += 1) {
      const seen = new Map<string, ReceivedListItem>();
      let cursor: string | undefined;
      let more = true;
      for (let page = 0; page < RESEND_LIST_PAGES && more; page += 1) {
        if (now() > deadline) throw new ResendFailure('network');
        const answer = await client.listReceived({ since: mark.at, until: until ?? undefined, after: cursor, limit: PAGE });
        for (const item of answer.items) seen.set(item.id, item);
        more = answer.hasMore && answer.items.length > 0;
        cursor = answer.items.at(-1)?.id;
      }
      if (!more) {
        const end = until;
        return { items: [...seen.values()].filter((item) => after(item, mark) && (end === null || item.receivedAt < end)).sort(order), until };
      }
      until = mark.at + Math.max(1, Math.floor(((until ?? now()) - mark.at) / 2));
    }
    throw new TooManyError();
  }

  async function record(account: ResendRow, fields: ResendPollFields): Promise<void> {
    await deps.store.record(account.accountKey, fields, now());
  }

  async function fail(account: ResendRow, code: ResendErrorCode, at: number): Promise<void> {
    const failingSince = account.failingSince ?? at;
    const fields: ResendPollFields = { checkedAt: at, error: { code, detail: null, at }, failingSince };
    const told = account.alertedAt !== null;
    if (!told && at - failingSince >= MAILBOX_ALERT_AFTER_MS) {
      fields.alertedAt = at;
      await deps.alert(account, 'failing');
    }
    await record(account, fields);
  }

  /** The oldest mail waiting unread, and whether it is time to say so. */
  async function noteWaiting(account: ResendRow, waiting: readonly ReceivedListItem[], at: number, fields: ResendPollFields): Promise<void> {
    const oldest = waiting[0]?.receivedAt ?? null;
    fields.waitingSince = oldest;
    if (oldest === null) fields.windowAlertedAt = null;
    else if (account.windowAlertedAt === null && at - oldest >= RESEND_WINDOW_WARN_MS) {
      fields.windowAlertedAt = at;
      await deps.alert(account, 'window');
    }
  }

  function isGmailConfirmation(item: Pick<ReceivedListItem, 'from' | 'subject'>): boolean {
    return fromAddress(item.from) === GOOGLE_FORWARDING && GMAIL_CODE.test(item.subject.trim());
  }

  /** Gmail's code, kept when the confirmation is genuinely Google's. */
  async function readGmailConfirmation(client: ResendApi, item: ReceivedListItem, fields: ResendPollFields): Promise<void> {
    const email = await client.getReceived(item.id);
    const code = GMAIL_CODE.exec(email.subject.trim())?.[1];
    // Only a mail that passes DKIM and DMARC as Google: a forged "confirmation" shows no code.
    if (code !== undefined && email.authentication?.dkim === 'pass' && email.authentication.dmarc === 'pass' && fromAddress(email.from) === GOOGLE_FORWARDING) {
      fields.gmail = { sealedCode: encryptSecret(code, key), at: item.receivedAt };
    }
  }

  async function candidateOf(client: ResendApi, item: ReceivedListItem): Promise<InboundCandidate> {
    let email: ReceivedEmail;
    try {
      email = await client.getReceived(item.id);
    } catch (error) {
      // Resend kept no content for a mail received over the account's quota: what is known of it is kept, never dropped.
      if (error instanceof ResendFailure && error.code === 'above-quota')
        return mailTooLargeCandidate({ providerId: item.id, header: Buffer.concat([Buffer.from(resendAuthLine(NO_FINDINGS), 'latin1'), headerBlock({ headers: {}, from: item.from, subject: item.subject })]), occurredAt: item.receivedAt });
      throw error;
    }
    // Always written, so line one is always this source's own, never a sender's.
    const line = Buffer.from(resendAuthLine(email.authentication ?? NO_FINDINGS), 'latin1');
    if (email.raw === null) return mailTooLargeCandidate({ providerId: email.id, header: Buffer.concat([line, headerBlock(email)]), occurredAt: email.receivedAt });
    try {
      const raw = await client.download(email.raw.url, RESEND_MESSAGE_MAX);
      return mailCandidate({ providerId: email.id, raw: Buffer.concat([line, withoutResendAuth(raw)]), occurredAt: email.receivedAt });
    } catch (error) {
      if (error instanceof ResendFailure && error.code === 'too-large') return mailTooLargeCandidate({ providerId: email.id, header: Buffer.concat([line, headerBlock(email)]), occurredAt: email.receivedAt });
      throw error;
    }
  }

  async function poll(accept: InboundAccept): Promise<void> {
    if (!deps.allowed()) return;
    const account = await deps.store.get();
    if (account === null) return;
    const at = now();
    const deadline = at + RESEND_POLL_MS;
    let client: ResendApi;
    try {
      client = api(decryptSecret(account.sealedKey, key));
    } catch {
      // A key this server cannot open (its secret changed): the person pastes it again.
      await fail(account, 'auth', at);
      return;
    }
    // Resend keeps mail so long: a place older than that lists nothing Resend still has, and Resend refuses the date.
    const oldest = at - RESEND_KEEPS_MS + 60 * 60 * 1000;
    const mark = account.watermark.at < oldest ? { at: oldest, id: null } : account.watermark;
    const fields: ResendPollFields = { checkedAt: at };
    try {
      const listed = await listSince(client, mark, deadline);
      const hold = account.reader === null ? 'no-reader' : (await waitingFor(deps.meta, account.accountKey)) >= MAILBOX_WAITING_MAX ? 'backpressure' : null;
      const codeAt = account.gmail?.at ?? null;
      let moved: { at: number; id: string | null } = mark;
      /** Set once a mail is left unread: where reading stands cannot pass it. */
      let blocked = false;
      const waiting: ReceivedListItem[] = [];
      let stored = 0;
      let lastMessageAt: number | null = null;
      let forwarded = false;
      for (const item of listed.items) {
        if (isGmailConfirmation(item)) {
          // Read once, while it is fresh: an older one, or one already shown, is passed over. Never stored.
          if ((codeAt === null || item.receivedAt > codeAt) && at - item.receivedAt < RESEND_GMAIL_CODE_MS) await readGmailConfirmation(client, item, fields);
          if (!blocked) moved = { at: item.receivedAt, id: item.id };
          continue;
        }
        if (codeAt !== null && item.receivedAt > codeAt) forwarded = true;
        if (hold !== null || blocked || stored >= RESEND_FETCH_MAX || now() > deadline) {
          blocked = true;
          waiting.push(item);
          continue;
        }
        const candidate = await candidateOf(client, item);
        await accept({ channel: MAIL_INBOUND_CHANNEL, account: account.accountKey, source: RESEND_SOURCE, events: [candidate] });
        stored += 1;
        lastMessageAt = item.receivedAt;
        moved = { at: item.receivedAt, id: item.id };
        // Where reading stands moves with each mail stored, so a failure later in the read loses no step.
        await record(account, { watermark: moved });
      }
      // A narrowed span that held nothing more to read: reading moves to its end, so the next read lists past it.
      if (!blocked && listed.until !== null && moved.at < listed.until - 1) moved = { at: listed.until - 1, id: null };
      // Mail forwarded after the code came: forwarding works, so the code has done its work. And it never outlives a day.
      if (fields.gmail === undefined && account.gmail !== null && (forwarded || at - account.gmail.at >= RESEND_GMAIL_CODE_MS)) fields.gmail = null;
      await noteWaiting(account, waiting, at, fields);
      await record(account, {
        ...fields,
        watermark: moved,
        okAt: now(),
        backlog: waiting.length + (listed.until === null ? 0 : 1),
        heldBack: hold,
        error: null,
        failingSince: null,
        alertedAt: null,
        ...(lastMessageAt === null ? {} : { lastMessageAt }),
      });
    } catch (error) {
      if (error instanceof TooManyError) {
        await fail(account, 'too-many', at);
        return;
      }
      if (!(error instanceof ResendFailure)) throw error;
      await fail(account, error.code, at);
    }
  }

  async function account(): Promise<InboundAccount> {
    const row = await deps.store.get();
    if (row === null || row.webhook === null) return { state: 'unknown' };
    if (!deps.allowed()) return { state: 'unavailable' };
    return { state: 'ready', account: row.accountKey };
  }

  async function prove(delivery: InboundDelivery): Promise<InboundProof> {
    const row = await deps.store.get();
    if (row === null || row.webhook === null || row.accountKey !== delivery.account) return { genuine: false, answer: 401, reason: 'unknown-account' };
    let signing: string;
    try {
      signing = decryptSecret(row.webhook.sealedSecret, key);
    } catch {
      return { genuine: false, answer: 503, reason: 'secret-unreadable' };
    }
    const refusal = svixRefusal({ secret: signing, headers: delivery.headers, body: delivery.body, now: delivery.now });
    if (refusal === 'malformed') return { genuine: false, answer: 400, reason: 'malformed' };
    if (refusal !== null) return { genuine: false, answer: 401, reason: refusal === 'stale' ? 'stale' : 'signature' };
    // Genuine. It names a mail, which is read through the API like any other: the webhook only says "now".
    try {
      const event = JSON.parse(delivery.body.toString('utf8')) as { type?: unknown };
      if (event.type === 'email.received') void deps.wake?.()?.catch(() => undefined);
    } catch {
      // A genuine notice this server cannot read changes nothing: the next read finds the mail anyway.
    }
    return { genuine: true, events: [] };
  }

  return {
    api,
    poll,
    source: () => ({
      name: RESEND_SOURCE,
      connected: async () => deps.allowed() && (await deps.store.get()) !== null,
      door: { account, prove },
      // Resend's own verdict, which this source writes as each stored mail's first line (`candidateOf`).
      trustRule: async () => ({ kind: 'resend-auth' }),
      // The address mail comes in at, so a reply's quote of it is scrubbed of its tag.
      addresses: async () => {
        const address = (await deps.store.get())?.address ?? null;
        return address === null ? [] : [address];
      },
      poll: (accept) => poll(accept),
    }),
  };
}
