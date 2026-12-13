// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE KEYS A DESK MATCHES MAIL WITH, and the secrets its mail carries.
 *
 * ── MATCH KEYS ────────────────────────────────────────────────────────────
 * An address or a Message-ID is never compared as text. MySQL's usual
 * collation reads `adà@` as `ada@` and ignores case and trailing spaces, so a
 * plain `WHERE address = ?` would put a stranger's mail on another customer's
 * ticket. Each is stored and looked up as a keyed digest in hex
 * (`address_key`, `message_id_key`): equal only when the values are, on every
 * engine. Keyed, because an address digest outlives an erasure and a plain one
 * could be walked back by trying addresses. The key comes from the install's
 * address keys, so a renewed key still finds what older ones wrote: a lookup
 * asks for every version's digest at once.
 *
 * ── THE REPLY TOKEN ───────────────────────────────────────────────────────
 * A customer's mail asks for replies at a plus-address of the mailbox:
 *
 *     help+r42.k7m2q9x4c8v1n3b6@hearth.example
 *
 * `42` is the ticket, and the rest an HMAC over the desk, the ticket and its
 * `epoch`. Nothing usable is stored: the address can be printed again on every
 * mail, and adding one to the epoch (a merge, a changed address, an erase)
 * makes every earlier one a stale token. Lower case only, because some mail
 * systems fold the case of what they deliver.
 *
 * ── MESSAGE-IDS ───────────────────────────────────────────────────────────
 * A desk mail's Message-ID is made when its message is written, stored on the
 * message, and sent on every try, so a reply to it is found long after the
 * job that sent it is gone, and a retry threads as the same mail. A Cc's copy
 * carries the message's Message-ID with a mark of its own, so an answer to the
 * copy is known for a Cc's.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import type { MetaDb } from '@adminium/meta';

import { addressKeyRing } from '../../consent/keys.js';
import { mailboxOf } from '../../public-api/anonymous-caps.js';
import { normaliseAddress } from '../../public-api/claim-code.js';

const MATCH = 'desk-mail:match:v1';
const REPLY = 'desk-mail:reply:v1';

/** RFC 4648 base32, lower case, no padding. */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes: Buffer): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** The MAC's length in the address: 10 bytes, 16 characters. */
const MAC_BYTES = 10;
const MAC_CHARS = 16;
/** A ticket key as written in a token: as it is, or `x` and its hex. */
const PLAIN_KEY = /^[a-z0-9-]{1,36}$/;
const KEY_MAX_BYTES = 24;
/** An address's local part holds 64 characters at most. */
const LOCAL_MAX = 64;

/** A Message-ID as compared: its brackets gone, the domain in lower case (the left part is case-sensitive). */
export function normaliseMessageId(raw: string): string | null {
  const bare = raw.trim().replace(/^</, '').replace(/>$/, '').trim();
  const at = bare.lastIndexOf('@');
  if (at <= 0 || at === bare.length - 1 || /[\s<>]/.test(bare)) return null;
  return `${bare.slice(0, at)}@${bare.slice(at + 1).toLowerCase()}`;
}

function digest(keyHex: string, value: string): string {
  return createHmac('sha256', Buffer.from(keyHex, 'hex')).update(value, 'utf8').digest('hex');
}

/** A ticket key as a token writes it, or null when it is too long to fit. */
function tokenKeyOf(ticket: string): string | null {
  // A key that starts with `x` is written as hex too, so `x…` always means hex.
  if (PLAIN_KEY.test(ticket) && !ticket.startsWith('x')) return ticket;
  const bytes = Buffer.from(ticket, 'utf8');
  return bytes.length === 0 || bytes.length > KEY_MAX_BYTES ? null : `x${bytes.toString('hex')}`;
}

function ticketOfTokenKey(written: string): string | null {
  if (written.startsWith('x')) return /^x(?:[0-9a-f]{2})+$/.test(written) ? Buffer.from(written.slice(1), 'hex').toString('utf8') : null;
  return PLAIN_KEY.test(written) ? written : null;
}

/** What a reply-token address says, before its MAC is checked. */
export interface ReplyTokenParts {
  ticket: string;
  mac: string;
}

/** Reads `help+r42.k7m2…@hearth.example` against the mailbox `help@hearth.example`; null when it is no token of that mailbox. */
export function readReplyToken(address: string, mailbox: string): ReplyTokenParts | null {
  const plain = normaliseAddress(address);
  const box = normaliseAddress(mailbox);
  const at = plain.lastIndexOf('@');
  const boxAt = box.lastIndexOf('@');
  if (at <= 0 || boxAt <= 0 || plain.slice(at) !== box.slice(boxAt)) return null;
  const local = plain.slice(0, at);
  const prefix = `${box.slice(0, boxAt)}+r`;
  if (!local.startsWith(prefix)) return null;
  const rest = local.slice(prefix.length);
  const dot = rest.lastIndexOf('.');
  if (dot <= 0) return null;
  const mac = rest.slice(dot + 1);
  const ticket = ticketOfTokenKey(rest.slice(0, dot));
  if (ticket === null || !new RegExp(`^[${ALPHABET}]{${String(MAC_CHARS)}}$`).test(mac)) return null;
  return { ticket, mac };
}

/** The mark a Cc's copy adds to its message's Message-ID: a short digest of the Cc's address key. */
function ccMarkOf(addressKey: string): string {
  return `c${createHash('sha256').update(addressKey).digest('hex').slice(0, 12)}`;
}

/** A desk Message-ID: `edm.` and 128 random bits, at the From's domain. */
export function mintMessageId(domain: string): string {
  const host = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(domain.toLowerCase()) ? domain.toLowerCase() : 'localhost';
  return `<edm.${base32(randomBytes(16))}@${host}>`;
}

/** The Message-ID of a Cc's copy of a message: the message's, with the Cc's mark. */
export function ccCopyMessageId(messageId: string, addressKey: string): string {
  const plain = normaliseMessageId(messageId);
  if (plain === null) throw new Error('A copy is made of a Message-ID that does not read as one.');
  const at = plain.lastIndexOf('@');
  return `<${plain.slice(0, at)}.${ccMarkOf(addressKey)}${plain.slice(at)}>`;
}

/** A Message-ID read as ours: the message it names and, for a Cc's copy, the mark. Null for anybody else's. */
export function deskMessageIdParts(raw: string): { message: string; ccMark: string | null } | null {
  const plain = normaliseMessageId(raw);
  if (plain === null) return null;
  const at = plain.lastIndexOf('@');
  const match = /^(edm\.[a-z2-7]{26})(?:\.(c[0-9a-f]{12}))?$/.exec(plain.slice(0, at));
  if (match === null) return null;
  return { message: `<${match[1]!}${plain.slice(at)}>`, ccMark: match[2] ?? null };
}

/** Whether a Cc's mark is that of this address key. */
export function isCcMarkOf(mark: string, addressKey: string): boolean {
  return mark === ccMarkOf(addressKey);
}

export interface DeskMailKeys {
  /** The digest an address is stored under now. */
  addressKey(address: string): Promise<string>;
  /** Every digest an address may have been stored under, newest first. */
  addressKeys(address: string): Promise<string[]>;
  /** The digest a Message-ID is stored under now, or null when it does not read as one. */
  messageKey(messageId: string): Promise<string | null>;
  /** Every digest it may have been stored under. */
  messageKeys(messageId: string): Promise<string[]>;
  /**
   * The plus-address replies to this ticket go to, at its mailbox; null when the
   * ticket's key or the mailbox's name leaves no room for one (the plain
   * address is used, and replies thread by Message-ID).
   */
  replyAddress(input: { desk: string; ticket: string; epoch: number; mailbox: string }): Promise<string | null>;
  /** Whether a token's MAC is this ticket's at this epoch, under any key version. */
  tokenOpens(input: { desk: string; ticket: string; epoch: number; mac: string }): Promise<boolean>;
}

const tokenBody = (desk: string, ticket: string, epoch: number): string => `${desk}\n${ticket}\n${String(epoch)}`;
const macOf = (keyHex: string, desk: string, ticket: string, epoch: number): string =>
  base32(createHmac('sha256', Buffer.from(keyHex, 'hex')).update(tokenBody(desk, ticket, epoch), 'utf8').digest().subarray(0, MAC_BYTES));

export function deskMailKeys(meta: MetaDb, secret: string): DeskMailKeys {
  const ring = addressKeyRing(meta, secret);
  return {
    async addressKey(address) {
      return digest(await ring.derivedForWrite(MATCH), `a:${normaliseAddress(address)}`);
    },
    async addressKeys(address) {
      return (await ring.derivedAll(MATCH)).map((key) => digest(key, `a:${normaliseAddress(address)}`));
    },
    async messageKey(messageId) {
      const plain = normaliseMessageId(messageId);
      return plain === null ? null : digest(await ring.derivedForWrite(MATCH), `m:${plain}`);
    },
    async messageKeys(messageId) {
      const plain = normaliseMessageId(messageId);
      return plain === null ? [] : (await ring.derivedAll(MATCH)).map((key) => digest(key, `m:${plain}`));
    },
    async replyAddress({ desk, ticket, epoch, mailbox }) {
      const written = tokenKeyOf(ticket);
      const box = normaliseAddress(mailbox);
      const at = box.lastIndexOf('@');
      if (written === null || at <= 0) return null;
      const local = `${box.slice(0, at)}+r${written}.${macOf(await ring.derivedForWrite(REPLY), desk, ticket, epoch)}`;
      return local.length > LOCAL_MAX ? null : `${local}${box.slice(at)}`;
    },
    async tokenOpens({ desk, ticket, epoch, mac }) {
      const given = Buffer.from(mac, 'utf8');
      for (const key of await ring.derivedAll(REPLY)) {
        const wanted = Buffer.from(macOf(key, desk, ticket, epoch), 'utf8');
        if (wanted.length === given.length && timingSafeEqual(wanted, given)) return true;
      }
      return false;
    },
  };
}

/**
 * The mailbox a spam mark is kept under: an address without its `+tag`, and
 * Gmail's without its dots (`mailboxOf`), so a spammer who writes
 * `seller+2@` or `s.eller@gmail.com` is the same sender still.
 */
export const markMailboxOf = (address: string): string => mailboxOf(normaliseAddress(address));

/** The digest a spam mark of this sender is written under now (see {@link markMailboxOf}). */
export function senderMarkKey(keys: Pick<DeskMailKeys, 'addressKey'>, address: string): Promise<string> {
  return keys.addressKey(markMailboxOf(address));
}

/** Every digest a mark of this sender may be under: its mailbox's, and the address's own (marks written before they keyed on the mailbox). */
export async function senderMarkKeys(keys: Pick<DeskMailKeys, 'addressKeys'>, address: string): Promise<string[]> {
  return [...new Set([...(await keys.addressKeys(markMailboxOf(address))), ...(await keys.addressKeys(address))])];
}
