// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER THIS SERVER HAS A SENDER THAT WORKS NOW: what a mail that must
 * reach a stranger asks before anything is written on its account (a guest's
 * request waits for the confirm mail, so none is taken when it cannot go).
 *
 * A sender is any transport the send job delivers through:
 *  - the server's own mail server (`email.smtp` with a host and password);
 *  - a Microsoft or Google sign-in that sends through the provider's API
 *    (`email.smtp` naming the sign-in), as long as the sign-in has not been
 *    stopped: an ended or refused sign-in stamps why, and nothing goes
 *    through it until somebody signs in again;
 *  - the operator's relay (a trial, or a server with no mail server of its
 *    own while the operator set one).
 *
 * Resend reads mail here and sends none of its own: a server that sends
 * through Resend does it as through any mail server (its SMTP), which is the
 * first case.
 *
 * Never throws: a stored value that cannot be read (a secret that changed, a
 * host refused on a strict network) is a sender that does not work.
 */
import { settingsRepo, type MetaDb } from '@adminium/meta';

import { sendGrantView } from './mailbox/send-grant.js';
import { isEmailConfigured } from './send.js';
import { relayInUse } from './trial-relay.js';

export async function emailSenderReady(meta: MetaDb, secret: string | null): Promise<boolean> {
  try {
    if (!(await isEmailConfigured(meta, secret))) return false;
    // The operator's relay is used in place of anything stored: it works whatever the stored sign-in says.
    if (await relayInUse(meta)) return true;
    const stored = await settingsRepo(meta).get('email.smtp');
    if (stored?.signIn === undefined) return true;
    const grant = await sendGrantView(meta);
    return grant !== null && grant.error === null;
  } catch {
    return false;
  }
}
