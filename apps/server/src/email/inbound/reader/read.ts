// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE MAIL, READ: what the worker parsed, turned into the typed reading the
 * support thread acts on ({@link MailReading}).
 *
 * The order matters:
 *   1. the text is cleaned (line ends, control characters);
 *   2. our secrets are scrubbed out of it (`scrub.ts`), before anything else
 *      sees it, so neither stored text can hold one;
 *   3. the reply is trimmed from the scrubbed text (`trim.ts`);
 *   4. both are cut at {@link MAIL_STORED_TEXT_MAX} UTF-8 bytes, on a
 *      character's edge. The whole scrubbed text (up to
 *      {@link MAIL_FULL_TEXT_MAX}) rides along for the private file that
 *      keeps it, and is never stored in a row.
 *
 * What is decided here: the kind of mail (a message, or a delivery or
 * feedback report, read BEFORE any loop rule), and how far its sender can be
 * believed (`trust.ts`). What is not: whether it attaches, holds or starts a
 * ticket, whether its loop signals silence it, what its Cc may do. Those are
 * the thread's, which reads this.
 *
 * Addresses are plain and lower case, and only ever facts about the mail:
 * `Reply-To` and `Sender` are never a recipient, and a Cc is nobody until an
 * agent says so.
 */
import { createHash } from 'node:crypto';

import { normaliseAddress } from '../../../public-api/claim-code.js';
import { PLAIN_DOTTED } from '../../plain-address.js';
import { MAIL_FULL_TEXT_MAX, MAIL_REFERENCES_MAX, MAIL_STORED_TEXT_MAX, MAIL_SUBJECT_MAX } from './limits.js';
import { messageIdOf, readReport, type DeliveryReport } from './report.js';
import { scrubPatterns, scrubText, type ScrubScope } from './scrub.js';
import { senderTrust, type MailTrustRule, type TrustVerdict } from './trust.js';
import { trimReply, type TrimCut } from './trim.js';
import type { ParsedMail, ParsedMailbox, ParsedPart } from './worker.js';

/** What may make this mail one that no automatic answer goes to. Facts only: the loop guard decides. */
export interface MailSignals {
  /** `Auto-Submitted`, lower case, its first word; null when absent. Anything but `no` is automatic. */
  autoSubmitted: string | null;
  /** `Precedence`, lower case (`bulk`, `list`, `junk`). */
  precedence: string | null;
  /** A mailing list's headers (`List-Id`, `List-Unsubscribe`). */
  list: boolean;
  /** Microsoft's `X-Auto-Response-Suppress`, as sent. */
  autoResponseSuppress: string | null;
  /** An `X-Loop` header of any value. */
  xLoop: boolean;
  /** `Return-Path`: `<>` (a bounce or other automatic mail), an address, or absent (the source adds none). */
  returnPath: 'empty' | 'present' | 'absent';
  /** The sender is a mail system's (`mailer-daemon@`, `postmaster@`, `owner-…@`, `…-request@`). */
  system: boolean;
}

export interface MailText {
  /** The whole text, scrubbed, cut at {@link MAIL_STORED_TEXT_MAX} bytes. */
  stored: string;
  storedCut: boolean;
  /** The new words, scrubbed and trimmed, cut the same way. The whole text when nothing could be cut. */
  reply: string;
  replyCut: boolean;
  /** What the trim cut at, or null. */
  trimmedBy: TrimCut | null;
  /** The whole text, scrubbed, for the private file. Never stored in a row. */
  full: string;
  /** The whole text was longer than {@link MAIL_FULL_TEXT_MAX}, or its HTML longer than the worker reads. */
  fullCut: boolean;
  /** It came from HTML: the mail had no text part. */
  fromHtml: boolean;
  /** How many of our reply addresses and links were taken out. */
  scrubbed: { addresses: number; links: number };
  /** SHA-256 of the whole text with spaces folded: with the sender and `Message-ID`, what tells one mail from another. */
  hash: string;
}

export interface MailReading {
  kind: 'message' | 'delivery-report' | 'feedback-report';
  /** The sender this server read (the one the event is stored under), normalised; null when `From` is not one plain address. */
  from: string | null;
  /** The display name beside it, when the parser read the same address. A stranger's words. */
  fromName: string | null;
  replyTo: string[];
  to: string[];
  cc: string[];
  subject: string | null;
  messageId: string | null;
  inReplyTo: string | null;
  /** The first, then the newest, at most {@link MAIL_REFERENCES_MAX}. */
  references: string[];
  /** When the source received it (its own receipt time), else when this server stored it. Never the sender's `Date`. */
  receivedAt: number;
  /** The sender's `Date`, which they can set to anything. */
  sentAt: number | null;
  trust: TrustVerdict;
  signals: MailSignals;
  text: MailText;
  /** Everything that is not the text, each by its index for whoever stores attachments. */
  parts: ParsedPart[];
  /** For a report kind: what it says. */
  report: DeliveryReport | null;
  /** Header lines and addresses past the limits, not read. */
  dropped: { headers: number; addresses: number };
}

export interface ReadingContext {
  /** The one `From` address the header reader found, normalised, or null (`head.ts`). */
  from: string | null;
  rule: MailTrustRule;
  scope: ScrubScope;
  /** The source's receipt time, when it gave one. */
  occurredAt: number | null;
  /** When the event was stored. */
  storedAt: number;
}

const encoder = new TextEncoder();

/** At most `max` UTF-8 bytes of `text`, cut on a character's edge. */
export function capUtf8(text: string, max: number): { text: string; cut: boolean } {
  // A character is at most 3 bytes per UTF-16 unit, so a short text needs no encoding at all.
  if (text.length * 3 <= max) return { text, cut: false };
  const bytes = encoder.encode(text);
  if (bytes.length <= max) return { text, cut: false };
  let end = max;
  // Back off the continuation bytes of a character cut in two.
  while (end > 0 && (bytes[end]! & 0xc0) === 0x80) end -= 1;
  return { text: new TextDecoder('utf-8').decode(bytes.subarray(0, end)), cut: true };
}

/** Line ends as `\n`, no control characters but tab and line end, no empty lines at either end. Direction marks stay: Arabic text needs them. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/gu, '\n')
    // eslint-disable-next-line no-control-regex -- the control characters are what this removes
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '')
    .replace(/[ \t]+$/gmu, '')
    .replace(/^\n+/u, '')
    .replace(/\s+$/u, '');
}

function plainAddresses(list: readonly ParsedMailbox[]): string[] {
  const out: string[] = [];
  for (const one of list) {
    const address = one.address.trim();
    if (address.length === 0 || address.length > 254 || !PLAIN_DOTTED.test(address)) continue;
    const normal = normaliseAddress(address);
    if (!out.includes(normal)) out.push(normal);
  }
  return out;
}

function headerOf(headers: readonly { name: string; value: string }[], name: string): string | null {
  return headers.find((one) => one.name === name)?.value ?? null;
}

function referencesOf(value: string | null): string[] {
  if (value === null) return [];
  const ids = [...value.matchAll(/<[^<>\s]{1,994}>/gu)].map((one) => one[0]);
  if (ids.length <= MAIL_REFERENCES_MAX) return ids;
  return [ids[0]!, ...ids.slice(ids.length - (MAIL_REFERENCES_MAX - 1))];
}

function signalsOf(headers: readonly { name: string; value: string }[], from: string | null): MailSignals {
  const word = (name: string): string | null => {
    const value = headerOf(headers, name);
    if (value === null) return null;
    return (value.trim().split(/[\s;(]/u)[0] ?? '').toLowerCase().slice(0, 32) || null;
  };
  const returnPath = headerOf(headers, 'return-path');
  const local = from === null ? '' : from.slice(0, from.lastIndexOf('@'));
  return {
    autoSubmitted: word('auto-submitted'),
    precedence: word('precedence'),
    list: headers.some((one) => one.name === 'list-id' || one.name === 'list-unsubscribe'),
    autoResponseSuppress: headerOf(headers, 'x-auto-response-suppress')?.trim().slice(0, 64) ?? null,
    xLoop: headers.some((one) => one.name === 'x-loop'),
    returnPath: returnPath === null ? 'absent' : /^\s*<\s*>\s*$/u.test(returnPath) ? 'empty' : 'present',
    system: /^(mailer-daemon|postmaster|owner-.+|.+-request)$/u.test(local),
  };
}

function sentAtOf(date: string | null): number | null {
  if (date === null) return null;
  const at = Date.parse(date);
  return Number.isFinite(at) ? at : null;
}

/** The reading (see the header). */
export function readingOf(mail: ParsedMail, context: ReadingContext): MailReading {
  const fromHtml = mail.text === null && mail.htmlText !== null;
  const raw = cleanText(mail.text ?? mail.htmlText ?? '');
  const scrubbed = scrubText(raw, scrubPatterns(context.scope));
  const full = capUtf8(scrubbed.text, MAIL_FULL_TEXT_MAX);
  const trimmed = trimReply(full.text);
  const stored = capUtf8(full.text, MAIL_STORED_TEXT_MAX);
  const reply = capUtf8(trimmed.reply, MAIL_STORED_TEXT_MAX);

  const reportType = readReport({ contentType: headerOf(mail.headers, 'content-type'), status: mail.report.status, returned: mail.report.returned });
  const parsedFrom = mail.from.find((one) => context.from !== null && one.address.trim().toLowerCase() === context.from);
  const subject = mail.subject === null ? null : cleanText(mail.subject).replace(/\s+/gu, ' ').trim().slice(0, MAIL_SUBJECT_MAX);

  return {
    kind: reportType === null ? 'message' : reportType.type === 'delivery-status' ? 'delivery-report' : 'feedback-report',
    from: context.from,
    fromName: parsedFrom === undefined || parsedFrom.name.trim() === '' ? null : cleanText(parsedFrom.name).replace(/\s+/gu, ' ').trim().slice(0, 200),
    replyTo: plainAddresses(mail.replyTo),
    to: plainAddresses(mail.to),
    cc: plainAddresses(mail.cc),
    subject,
    messageId: messageIdOf(mail.messageId),
    inReplyTo: messageIdOf(mail.inReplyTo),
    references: referencesOf(mail.references),
    receivedAt: context.occurredAt ?? context.storedAt,
    sentAt: sentAtOf(mail.date),
    trust: senderTrust({ headers: mail.headers, from: context.from, parsedFrom: mail.from, rule: context.rule }),
    signals: signalsOf(mail.headers, context.from),
    text: {
      stored: stored.text,
      storedCut: stored.cut,
      reply: reply.text,
      replyCut: reply.cut,
      trimmedBy: trimmed.cut,
      full: full.text,
      fullCut: full.cut || mail.htmlCut,
      fromHtml,
      scrubbed: { addresses: scrubbed.addresses, links: scrubbed.links },
      hash: createHash('sha256').update(full.text.replace(/\s+/gu, ' ').trim(), 'utf8').digest('hex'),
    },
    parts: mail.parts,
    report: reportType,
    dropped: { headers: mail.headersDropped, addresses: mail.addressesDropped },
  };
}
