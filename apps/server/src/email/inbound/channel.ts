// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MAIL CHANNEL of the inbound core: what a customer's mail is, from the
 * moment a door or a mailbox hands it over until the reader acts on it.
 *
 * Every way mail comes in produces the same thing: the raw message, as bytes,
 * and the source it came through. A source is one of:
 *   - a mailbox this server reads (IMAP, Microsoft, Google), polled
 *     on this channel's own schedule, once a minute ({@link MAIL_CATCH_UP_CRON});
 *   - a service that calls the door (Resend), `POST
 *     /api/v1/inbound/mail/<source>/<token>`, named in
 *     {@link MAIL_DOOR_SOURCES} so the request log hides its token.
 * Sources join with {@link MailInboundChannel.addSource}. With none, the
 * channel asks for no sweep and no schedule queues anything.
 *
 * What is stored (see {@link mailCandidate}): the exact bytes (sealed into a
 * file past 256 KiB), the header block as the head the failed list reads, and
 * the keyed hash of the one `From` address, so an erasure finds the mail. A
 * mail with no readable `From` has no subject: nothing could erase it, so a
 * failed one keeps its body {@link MAIL_UNATTRIBUTED_BODY_MS} (7 days).
 *
 * What it means is the reader's work (`reader/`: limits, a worker thread,
 * sender trust, the scrub, delivery reports), and then the support thread's.
 * Until a reader is joined, an event waits: a mail is never dropped for want
 * of code to read it.
 */
import { maskAddress } from '../../public-api/claim-code.js';
import {
  InboundDeferError,
  InboundFailedError,
  INBOUND_SOURCE_MAX,
  type InboundAccept,
  type InboundAccount,
  type InboundCandidate,
  type InboundChannel,
  type InboundDelivery,
  type InboundHandled,
  type InboundOpened,
  type InboundProof,
} from '../../inbound/index.js';
import { fromAddressOf, mailHeadOf, mailSubject } from './head.js';
import { MAIL_DOOR_SOURCES, MAIL_INBOUND_CHANNEL } from './names.js';
import type { MailTrustRule } from './reader/trust.js';

export { MAIL_DOOR_SOURCES, MAIL_INBOUND_CHANNEL } from './names.js';

/** What an event of this channel is, until the reader says more. */
export const MAIL_EVENT_KIND = 'message';
/**
 * A mail larger than a mailbox reads in one piece: only its header block is
 * stored, as its body, so the reader can say that one came, from whom, and
 * that it is too large, without a single byte of it being lost silently.
 */
export const MAIL_TOO_LARGE_KIND = 'too-large';
/** The largest request the mail door takes. A service's notice is small: it names the mail, which is then fetched. */
export const MAIL_DOOR_BODY_LIMIT = 1024 * 1024;
/** How often a connected mailbox is asked what arrived. */
export const MAIL_CATCH_UP_CRON = '* * * * *';
const DAY_MS = 24 * 60 * 60 * 1000;
/** A failed mail with no readable sender keeps its body this long: no erasure can find it, so it goes sooner than mail that names a sender. */
export const MAIL_UNATTRIBUTED_BODY_MS = 7 * DAY_MS;

const SOURCE_NAME = /^[a-z0-9-]{1,32}$/;

/** One way mail comes in. */
export interface MailSource {
  /** Its name in a door's path and on its events: `imap`, `graph`, `gmail`, `resend`. */
  readonly name: string;
  /** Whether it is connected now, so the channel has something to ask. */
  connected(): Promise<boolean>;
  /** For a source that calls the door: who it is connected to now, and its proof over the exact bytes. */
  door?: { account(): Promise<InboundAccount>; prove(delivery: InboundDelivery): Promise<InboundProof> } | undefined;
  /** For a mailbox: reads what arrived since it last asked, hands it to `accept`, bounded and safe to repeat. */
  poll?(accept: InboundAccept): Promise<unknown>;
  /**
   * Where the sender trust of this source's mail on `account` comes from
   * (`reader/trust.ts`): for a mailbox, the server ID its own server writes
   * into `Authentication-Results`, recorded when it was connected. Left out,
   * nothing it brings can be believed, and every mail is `unknown`.
   */
  trustRule?(account: string): Promise<MailTrustRule>;
  /** The addresses mail comes in at through this source, so a reply's quote of them is scrubbed of its tag. */
  addresses?(): Promise<readonly string[]>;
}

/** Acts on one stored mail: the reader, joined by whoever reads mail. */
export type MailReader = (event: InboundOpened & { raw: Buffer }) => Promise<InboundHandled>;

export interface MailInboundChannel extends InboundChannel {
  addSource(source: MailSource): void;
  /** The reader, once it is built. Until then every mail waits. */
  joinReader(reader: MailReader): void;
  /** The trust rule of one source's account; `none` for a source that gives none, or is gone. */
  trustRule(source: string, account: string): Promise<MailTrustRule>;
  /** Every address mail comes in at, through any source. */
  ownAddresses(): Promise<string[]>;
}

export interface MailInboundChannelDeps {
  /** Whether the outside can reach the door now, on the stored public address. */
  reach(): Promise<{ open: boolean; origin: string | null }>;
}

/**
 * One raw mail as the core stores it. `providerId` is the source's own id for
 * it (a UID with its UIDVALIDITY, a Graph id, a Resend id): a second delivery of
 * the same id is the same mail.
 */
export function mailCandidate(input: { providerId: string; raw: Buffer; occurredAt: number | null }): InboundCandidate {
  const head = mailHeadOf(input.raw);
  const from = fromAddressOf(head);
  return { providerId: input.providerId, kind: MAIL_EVENT_KIND, subject: from === null ? null : mailSubject(from), body: input.raw, head, occurredAt: input.occurredAt };
}

/** A mail too large to read: its header block alone, stored as its body ({@link MAIL_TOO_LARGE_KIND}). */
export function mailTooLargeCandidate(input: { providerId: string; header: Buffer; occurredAt: number | null }): InboundCandidate {
  const head = mailHeadOf(input.header);
  const from = fromAddressOf(head);
  return { providerId: input.providerId, kind: MAIL_TOO_LARGE_KIND, subject: from === null ? null : mailSubject(from), body: input.header, head, occurredAt: input.occurredAt };
}

export function createMailInboundChannel(deps: MailInboundChannelDeps): MailInboundChannel {
  const sources = new Map<string, MailSource>();
  let reader: MailReader | null = null;

  async function anyConnected(): Promise<boolean> {
    for (const source of sources.values()) {
      try {
        if (await source.connected()) return true;
      } catch {
        // It cannot say, so it is asked.
        return true;
      }
    }
    return false;
  }

  return {
    channel: MAIL_INBOUND_CHANNEL,
    bodyLimit: MAIL_DOOR_BODY_LIMIT,
    unattributedBodyMs: MAIL_UNATTRIBUTED_BODY_MS,
    catchUpCron: MAIL_CATCH_UP_CRON,

    addSource(source) {
      if (!SOURCE_NAME.test(source.name) || source.name.length > INBOUND_SOURCE_MAX) throw new Error(`A mail source name must be plain: ${source.name}.`);
      if (sources.has(source.name)) throw new Error(`The mail source ${source.name} is already added.`);
      if (source.door !== undefined && !(MAIL_DOOR_SOURCES as readonly string[]).includes(source.name)) {
        // Its token would be printed in the request log.
        throw new Error(`The mail source ${source.name} calls the door but is not in MAIL_DOOR_SOURCES.`);
      }
      sources.set(source.name, source);
    },

    joinReader(next) {
      reader = next;
    },

    async trustRule(name, account) {
      const source = sources.get(name);
      return source?.trustRule === undefined ? { kind: 'none' } : source.trustRule(account);
    },

    async ownAddresses() {
      const out: string[] = [];
      for (const source of sources.values()) {
        if (source.addresses === undefined) continue;
        for (const address of await source.addresses()) if (!out.includes(address)) out.push(address);
      }
      return out;
    },

    hasSource: anyConnected,

    reach: () => deps.reach(),

    async account(name) {
      const door = sources.get(name)?.door;
      return door === undefined ? { state: 'unknown' } : door.account();
    },

    async prove(delivery) {
      const door = sources.get(delivery.source)?.door;
      // `account` said it was there; one removed since is a refusal the provider retries.
      if (door === undefined) return { genuine: false, answer: 503, reason: 'source-gone' };
      return door.prove(delivery);
    },

    async handle(event) {
      if (reader === null) throw new InboundDeferError('no-reader');
      // Mail is stored as bytes; a row from anywhere else is not a mail.
      if (event.raw === null) throw new InboundFailedError('not-bytes');
      return reader({ ...event, raw: event.raw });
    },

    summarize({ body }) {
      // `body` is the header block (the head): who it says it is from, masked. A mail never holds what is sent to its sender.
      const from = fromAddressOf(body);
      return { masked: from === null ? null : maskAddress(from), holds: false };
    },

    async catchUp(accept) {
      for (const source of sources.values()) {
        if (source.poll === undefined) continue;
        try {
          if (!(await source.connected())) continue;
          await source.poll(accept);
        } catch {
          // One mailbox's trouble never keeps another from being read; the next minute asks again.
        }
      }
    },
  };
}
