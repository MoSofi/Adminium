// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What erasing a person does to the mail they sent in: every stored event
 * under their address (`mailto:`, by the core's keyed hash) keeps only the mark
 * that stops a re-delivery, and its body (a file too) goes at once.
 *
 * Found by the address alone, so only a workspace-wide erasure runs it, as it
 * does the other stores matched by the address (`privacy/erase.ts`).
 * A mail stored with no readable sender has no hash and cannot be found here:
 * its channel keeps a failed one's body a week (`channel.ts`).
 */
import type { InboundCore } from '../../inbound/index.js';
import { mailSubject } from './head.js';

export interface MailErasure {
  /** How many stored mails still hold something of theirs. Writes nothing. */
  count(address: string): Promise<number>;
  /** Empties them; returns how many. */
  erase(address: string): Promise<number>;
}

export function createMailErasure(inbound: Pick<InboundCore, 'erase' | 'countFrom'>): MailErasure {
  return {
    count: (address) => inbound.countFrom(mailSubject(address)),
    erase: async (address) => (await inbound.erase({ subject: mailSubject(address) })).events,
  };
}
