// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What erasing a person does to the mail they sent in: every stored event
 * under their address (`mailto:`, by the core's keyed hash) keeps only the mark
 * that stops a re-delivery, and its body (a file too) goes at once. So do the
 * files that came with those mails and that no app's row took
 * (`attachments/`): found by the mails before they are emptied, because an
 * emptied mail no longer says whose it was. A file an app's row took goes
 * with that row's own erasure.
 *
 * Found by the address alone, so only a workspace-wide erasure runs it, as it
 * does the other stores matched by the address (`privacy/erase.ts`).
 * A mail stored with no readable sender has no hash and cannot be found here:
 * its channel keeps a failed one's body a week (`channel.ts`).
 */
import type { InboundCore } from '../../inbound/index.js';
import type { MailFiles } from './attachments/index.js';
import { mailSubject } from './head.js';

/** Mails looked at in one go for their files, before they are emptied. */
const ERASE_FILES_BATCH = 500;

export interface MailErasure {
  /** How many stored mails still hold something of theirs. Writes nothing. */
  count(address: string): Promise<number>;
  /** Empties them; returns how many. */
  erase(address: string): Promise<number>;
}

export function createMailErasure(inbound: Pick<InboundCore, 'erase' | 'countFrom' | 'idsFrom'>, files?: Pick<MailFiles, 'eraseEvents'>): MailErasure {
  return {
    count: (address) => inbound.countFrom(mailSubject(address)),
    erase: async (address) => {
      const subject = mailSubject(address);
      // The files first: once the mails are emptied, nothing says these were theirs.
      if (files !== undefined) {
        const ids = await inbound.idsFrom(subject, Number.MAX_SAFE_INTEGER);
        for (let at = 0; at < ids.length; at += ERASE_FILES_BATCH) await files.eraseEvents(ids.slice(at, at + ERASE_FILES_BATCH));
      }
      return (await inbound.erase({ subject })).events;
    },
  };
}
