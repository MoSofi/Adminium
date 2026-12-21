// SPDX-License-Identifier: MIT
/**
 * A TICKET'S LINKS, AND THE PROOF OF ITS ADDRESS.
 *
 * Three secrets go out in a desk's mail, and each is kept the least it can be:
 *
 *  - The reply token, in the Reply-To (`keys.ts`): an HMAC over the ticket and
 *    its `epoch`. Nothing usable is stored; adding one to the epoch ends every
 *    token sent before.
 *  - The personal link: a hidden code on the ticket (`link_code`), which opens
 *    the ticket's page. It lasts 30 days from the newest mail that carried it
 *    (`link_expires_at`, stamped as each goes), and only an address that is
 *    proved is ever sent one.
 *  - The confirm link: a one-use challenge kept hashed, for 24 hours. Pressing
 *    it proves the address the ticket's mail went to, and nothing else. Only
 *    the newest works: a new one takes back the one before, unless the mail
 *    before still waits to go (that mail is the one that arrives). At most
 *    {@link DESK_CONFIRMS_PER_TICKET_DAY} go for one ticket in a day, and at
 *    most {@link DESK_CONFIRMS_PER_ADDRESS_DAY} to one mailbox (`mailboxOf`)
 *    from the whole install: "Send it again" floods nobody.
 *
 * An address change, a split and an erase make all three again
 * ({@link rotateTicketLinks}); an erase also stops the personal link for
 * good. A merge and its undo make the personal link and the confirm links
 * again, but keep the reply epoch: a merge joins one customer's tickets, so
 * an old reply token reaches nobody new, and a reply with it lands where the
 * ticket went (and comes home with the undo). A confirm is taken only while the ticket's address is still the one
 * it was sent to.
 */
import { createHash } from 'node:crypto';

import { jobsRepo, publicChallengesRepo, type MetaDb, type PublicChallenge } from '@adminium/meta';

import { withNamedLocks } from '../../crud/capacity/locks.js';
import { generateCode } from '../../crud/decided-columns.js';
import { AppError } from '../../errors.js';
import { mailboxOf } from '../../public-api/anonymous-caps.js';
import { DAY_MS, hashAddress, normaliseAddress } from '../../public-api/claim-code.js';
import { hashLinkToken, newLinkToken } from '../../public-api/sign-in-link.js';
import { ticketLock } from '../locks.js';
import { DESK_TRUSTED_PER_ADDRESS_DAY, DESK_TRUSTED_PER_KEY_DAY, DeskTrustedLimitError } from '../trusted.js';
import { deskMailRows, type DeskTarget } from './rows.js';

/** How long a confirm link works, once. */
export const DESK_CONFIRM_TTL_MS = 24 * 60 * 60_000;
/** How long a personal link works after the newest mail that carried it. */
export const DESK_LINK_TTL_MS = 30 * 24 * 60 * 60_000;
/** The challenge purpose of a confirm link. */
export const DESK_CONFIRM_PURPOSE = 'row-confirm';
/** Confirm mails one ticket is sent in a day. */
export const DESK_CONFIRMS_PER_TICKET_DAY = 3;
/** Confirm mails one mailbox is sent in a day, by every desk of the install. */
export const DESK_CONFIRMS_PER_ADDRESS_DAY = 5;
/** The mark a confirm mail to a mailbox is counted by: never a link, so nothing presses it. */
const CONFIRM_SENT_PURPOSE = 'row-confirm-sent';

/** A confirm mail past a day's number: nothing is sent, and the link sent before still works. */
export class DeskConfirmLimitError extends AppError {
  constructor(per: 'ticket' | 'address') {
    super(429, 'DESK_CONFIRM_LIMIT', 'Enough confirm mails went to this address today. Ask again tomorrow.', { per });
  }
}

/** What a ticket's confirm mail is queued under: one mail at a time, while it waits to go. */
export function confirmMailDedupe(target: Pick<DeskTarget, 'connectionId' | 'tickets'>, ticketId: string): string {
  return `desk-confirm:${target.connectionId}:${target.tickets.id}:${ticketId}`;
}

/** One-way, under the install's address key: whose confirm mails a day's count is of. */
function mailboxSubject(addressSecret: Buffer, address: string): string {
  return `desk-confirm:${hashAddress(addressSecret, mailboxOf(normaliseAddress(address)))}`;
}
/** The mark a trusted request is counted by: never a link, so nothing presses it. */
export const DESK_TRUSTED_PURPOSE = 'desk-intake';
/** One-way: whose trusted requests, a mailbox's or a key's, a day's count is of. */
const trustedMailbox = (addressSecret: Buffer, address: string): string => `desk-intake:${hashAddress(addressSecret, mailboxOf(normaliseAddress(address)))}`;
/** One event's marks, by its retry key's digest. */
const trustedEventMark = (retryKey: string): string => `desk-intake:${createHash('sha256').update(retryKey).digest('hex')}`;
export const trustedKeySubject = (apiKeyId: string): string => `desk-intake-key:${createHash('sha256').update(apiKeyId).digest('hex')}`;
/** A personal link's code: 100 bits, in the letters a code is read in. */
const LINK_CODE_LENGTH = 20;

/** Where a confirm link leads back to: the desk and the ticket, sealed, never in the clear. */
export interface DeskLinkSeal {
  seal(value: string): string;
  open(sealed: string | null): string | null;
}

export interface DeskLinkDeps {
  meta: MetaDb;
  /** The key addresses are hashed with (`claim-code.ts` `addressKey`). */
  addressSecret: Buffer;
  seal: DeskLinkSeal;
  /** Our own addresses: never proved as a customer's. */
  ownAddress(address: string): Promise<boolean>;
  /** What a press that proved an address sets going once it is in: a guest's request becomes work (the intake). */
  afterConfirm?: (() => ((target: DeskTarget & { key: string }, ticketId: string, at: number) => Promise<void>) | null) | undefined;
}

/** One-way, for a challenge's `subject`: which ticket's confirm links a rotation takes back. */
export function ticketSubject(deskKey: string, ticketId: string): string {
  return `desk:${createHash('sha256').update(JSON.stringify([deskKey, ticketId])).digest('hex')}`;
}

/** A fresh personal-link code. */
export function newLinkCode(): string {
  return generateCode('', LINK_CODE_LENGTH);
}

/** When a personal link stamped at `sentAt` ends. */
export function linkExpiresAt(sentAt: number): number {
  return sentAt + DESK_LINK_TTL_MS;
}

export type DeskConfirmOutcome = 'confirmed' | 'already' | 'expired';

/** A press that proved the address, and the request it opens for whoever pressed: its desk, the ticket, and its personal link's code. */
export interface DeskConfirmOpened {
  outcome: DeskConfirmOutcome;
  /** Null when the press proved nothing, or the request cannot be opened by its link (merged, its link stopped for good). */
  opened: { target: DeskTarget & { key: string }; ticketId: string; linkCode: string } | null;
}

export interface DeskLinks {
  /**
   * A confirm link for the ticket's address as it is now: its token, to put in
   * the mail. Null when the ticket has no address. The one sent before stops
   * working; past a day's number ({@link DeskConfirmLimitError}) none is made.
   */
  startConfirm(target: DeskTarget & { key: string }, input: { keyId: string; ticketId: string; at: number }): Promise<string | null>;
  /** Whether a confirm link still works, spending nothing: what its page shows before the press. */
  peekConfirm(input: { keyId: string; token: string; at: number }): Promise<boolean>;
  /** The press: the address is proved, once. `already` for an address proved since by other means. */
  takeConfirm(target: (deskKey: string) => Promise<DeskTarget | null>, input: { keyId: string; token: string; at: number }): Promise<DeskConfirmOutcome>;
  /**
   * The press, and then the request opened for the one who pressed it: they
   * hold the mailbox the confirm link went to, which is all the personal link
   * asks of anyone it is mailed to. Its code is kept (open for 30 days from
   * now, when it had ended), and made when there is none yet; a link stopped
   * for good stays stopped.
   */
  takeConfirmOpening(target: (deskKey: string) => Promise<DeskTarget | null>, input: { keyId: string; token: string; at: number }): Promise<DeskConfirmOpened>;
  /** A sent mail carried the personal link: it works for 30 days from now. */
  stampLinkExpiry(target: DeskTarget, ticketId: string, sentAt: number): Promise<void>;
  /**
   * Every link of a ticket made again: a new personal-link code, a new reply
   * epoch, its confirm links taken back. `stop`: an erase, after which no
   * personal link opens it again. `keepEpoch`: the reply tokens sent before
   * stay good (a merge, its undo). Runs in the caller's transaction when it has one.
   */
  rotateTicketLinks(target: DeskTarget & { key: string }, input: { ticketId: string; at: number; stop?: boolean | undefined; keepEpoch?: boolean | undefined }): Promise<void>;
  /**
   * A request through the trusted door, counted before it is written: one more
   * from its key, and, for a signed-in person's, one more for their mailbox
   * (`mailboxOf`), from the whole install. Each event is counted once, by its
   * retry key: a repeat, or a retry after a write that failed, counts nothing
   * more (the caller holds the retry key's name, so two at once are one). Past
   * a day's number ({@link DeskTrustedLimitError}) it is refused and its marks
   * are taken back, so its retry is refused again. `keyId` is the customer
   * side's key the marks are kept under.
   */
  countTrusted(input: { keyId: string; apiKeyId: string; address: string | null; retryKey: string; at: number }): Promise<void>;
}

/** What the public routes are given of a desk's links. */
export interface DeskLinkRoutes {
  links: Pick<DeskLinks, 'peekConfirm' | 'takeConfirm' | 'takeConfirmOpening'>;
  /** A desk's tables, by its reader key. */
  target(deskKey: string): Promise<DeskTarget | null>;
  /** Whether an address is one this install reads mail at: it signs nobody in. */
  ownAddress(address: string): Promise<boolean>;
  /** A new personal link asked for with an old one's code: sent, or not, without saying which. */
  renew(input: { connectionId: string; keyId: string; code: string; at: number }): Promise<void>;
}

/** The live confirm challenge a token names on this key. */
async function liveConfirm(meta: MetaDb, keyId: string, token: string, at: number): Promise<PublicChallenge | null> {
  const challenge = await publicChallengesRepo(meta).findByTokenHash(hashLinkToken(token));
  if (challenge === null || challenge.purpose !== DESK_CONFIRM_PURPOSE || challenge.keyId !== keyId) return null;
  if (challenge.consumedAt !== null || challenge.expiresAt <= at) return null;
  return challenge;
}

export function createDeskLinks(deps: DeskLinkDeps): DeskLinks {
  const challenges = publicChallengesRepo(deps.meta);

  /** The press itself: the address proved once, and where the link led back to. */
  async function press(targetOf: (deskKey: string) => Promise<DeskTarget | null>, { keyId, token, at }: { keyId: string; token: string; at: number }): Promise<{ outcome: DeskConfirmOutcome; place: { target: DeskTarget & { key: string }; ticketId: string } | null }> {
    const expired = { outcome: 'expired' as const, place: null };
    const challenge = await liveConfirm(deps.meta, keyId, token, at);
    if (challenge === null) return expired;
    let place: unknown;
    try {
      place = JSON.parse(deps.seal.open(challenge.newDestinationEnc) ?? 'null');
    } catch {
      return expired;
    }
    if (!Array.isArray(place) || typeof place[0] !== 'string' || typeof place[1] !== 'string' || place[0] !== challenge.ref) return expired;
    const [deskKey, ticketId] = place as [string, string];
    const target = await targetOf(deskKey);
    if (target === null) return expired;
    const outcome = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
      const rows = deskMailRows({ ...target, db });
      const ticket = await rows.ticket(ticketId);
      // The address changed since: this link proves an address the ticket no longer has.
      if (ticket === null || ticket.email === null || hashAddress(deps.addressSecret, ticket.email) !== challenge.destinationHash) return 'expired' as const;
      if (await deps.ownAddress(ticket.email)) return 'expired' as const;
      if (!(await challenges.consume(challenge.id, at))) return 'expired' as const;
      if (ticket.addressState === 'confirmed') return 'already' as const;
      await rows.setAddressState(ticket.id, 'confirmed', at);
      await rows.event({ ticketId: ticket.id, kind: 'confirmed', data: { by: 'confirm-link' }, at });
      return 'confirmed' as const;
    });
    // Proved: a request that waited on the press is somebody's work from now. The press is done whatever this does:
    // the intake logs a failure itself and never throws.
    if (outcome === 'confirmed') await deps.afterConfirm?.()?.({ ...target, key: deskKey }, ticketId, at);
    return { outcome, place: outcome === 'expired' ? null : { target: { ...target, key: deskKey }, ticketId } };
  }

  return {
    async startConfirm(target, { keyId, ticketId, at }) {
      const ticket = await deskMailRows(target).ticket(ticketId);
      if (ticket === null || ticket.email === null) return null;
      if (await deps.ownAddress(ticket.email)) return null;
      const subject = ticketSubject(target.key, ticket.id);
      if ((await challenges.sentSince(subject, at - DAY_MS, DESK_CONFIRM_PURPOSE)) >= DESK_CONFIRMS_PER_TICKET_DAY) throw new DeskConfirmLimitError('ticket');
      // The mailbox's count is marked first, then read: two asks at once cannot both slip under it. An ask refused still counts.
      const mailbox = mailboxSubject(deps.addressSecret, ticket.email);
      await challenges.create({ keyId, ref: target.key, destinationHash: '-', codeHash: '-', expiresAt: at, sessionId: null, purpose: CONFIRM_SENT_PURPOSE, subject: mailbox }, at);
      if ((await challenges.sentSince(mailbox, at - DAY_MS, CONFIRM_SENT_PURPOSE)) > DESK_CONFIRMS_PER_ADDRESS_DAY) throw new DeskConfirmLimitError('address');
      // Only the newest link works: the one in the mail before is taken back. While that mail still waits to go it is
      // the one that will arrive (a second is the same mail), so its link is kept.
      if ((await jobsRepo(deps.meta).active(confirmMailDedupe(target, ticket.id))) === null) await challenges.revokePurpose(subject, DESK_CONFIRM_PURPOSE, at);
      const { token, hash } = newLinkToken();
      await challenges.create(
        {
          keyId,
          ref: target.key,
          destinationHash: hashAddress(deps.addressSecret, ticket.email),
          // No code goes with it: the link is the only way it is used.
          codeHash: '-',
          expiresAt: at + DESK_CONFIRM_TTL_MS,
          sessionId: null,
          purpose: DESK_CONFIRM_PURPOSE,
          newDestinationEnc: deps.seal.seal(JSON.stringify([target.key, ticket.id])),
          subject,
          tokenHash: hash,
        },
        at,
      );
      return token;
    },

    async countTrusted({ keyId, apiKeyId, address, retryKey, at }) {
      const key = trustedKeySubject(apiKeyId);
      // The event the marks are of: counted once, whatever is sent again.
      const event = trustedEventMark(retryKey);
      const counted = await deps.meta.db.selectFrom('adminium_public_challenges').select('id').where('subject', '=', key).where('purpose', '=', DESK_TRUSTED_PURPOSE).where('codeHash', '=', event).executeTakeFirst();
      if (counted !== undefined) return;
      // Marked first, then read, as a confirm mail's count is: two at once cannot both slip under it.
      const made: string[] = [];
      const mark = async (subject: string) => made.push((await challenges.create({ keyId, ref: 'desk-intake', destinationHash: '-', codeHash: event, expiresAt: at, sessionId: null, purpose: DESK_TRUSTED_PURPOSE, subject }, at)).id);
      try {
        await mark(key);
        if ((await challenges.sentSince(key, at - DAY_MS, DESK_TRUSTED_PURPOSE)) > DESK_TRUSTED_PER_KEY_DAY) throw new DeskTrustedLimitError('key');
        if (address === null) return;
        const mailbox = trustedMailbox(deps.addressSecret, address);
        await mark(mailbox);
        if ((await challenges.sentSince(mailbox, at - DAY_MS, DESK_TRUSTED_PURPOSE)) > DESK_TRUSTED_PER_ADDRESS_DAY) throw new DeskTrustedLimitError('address');
      } catch (error) {
        // Refused: its marks go, so the event is counted, and refused, again when it is sent again.
        if (error instanceof DeskTrustedLimitError && made.length > 0) await deps.meta.db.deleteFrom('adminium_public_challenges').where('id', 'in', made).execute();
        throw error;
      }
    },

    async peekConfirm({ keyId, token, at }) {
      return (await liveConfirm(deps.meta, keyId, token, at)) !== null;
    },

    async takeConfirm(targetOf, input) {
      return (await press(targetOf, input)).outcome;
    },

    async takeConfirmOpening(targetOf, input) {
      const pressed = await press(targetOf, input);
      if (pressed.outcome === 'expired' || pressed.place === null) return { outcome: pressed.outcome, opened: null };
      const { target, ticketId } = pressed.place;
      const linkCode = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
        const rows = deskMailRows({ ...target, db });
        const ticket = await rows.ticket(ticketId);
        if (ticket === null || ticket.mergedInto !== null || ticket.linkStopped || ticket.addressState !== 'confirmed') return null;
        if (ticket.linkCode !== null && ticket.linkExpiresAt !== null && ticket.linkExpiresAt > input.at) return ticket.linkCode;
        // A code made already is kept, so a mail that carries it opens it too: its 30 days start now, as a mail's would.
        if (ticket.linkCode !== null) {
          await rows.setLinkExpiry(ticket.id, linkExpiresAt(input.at));
          await rows.event({ ticketId: ticket.id, kind: 'link', data: { by: 'confirm' }, at: input.at });
          return ticket.linkCode;
        }
        const code = newLinkCode();
        await rows.renewLink(ticket.id, code, linkExpiresAt(input.at));
        await rows.event({ ticketId: ticket.id, kind: 'link', data: { by: 'confirm' }, at: input.at });
        return code;
      });
      return { outcome: pressed.outcome, opened: linkCode === null ? null : { target, ticketId, linkCode } };
    },

    async stampLinkExpiry(target, ticketId, sentAt) {
      await deskMailRows(target).setLinkExpiry(ticketId, linkExpiresAt(sentAt));
    },

    async rotateTicketLinks(target, { ticketId, at, stop, keepEpoch }) {
      await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
        await deskMailRows({ ...target, db }).rotateLinks(ticketId, newLinkCode(), stop === true, at, keepEpoch === true);
      });
      // Confirm links live in Adminium's own store: taken back after the ticket's own write, so a failure leaves them only shorter-lived.
      await challenges.revokePurpose(ticketSubject(target.key, ticketId), DESK_CONFIRM_PURPOSE, at);
    },
  };
}
