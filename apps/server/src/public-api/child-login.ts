// SPDX-License-Identifier: MIT
/**
 * A CHILD'S OWN SIGN-IN, from an age the app says (`guardians.adds.login`).
 *
 * A child a guardian added has no address, so nobody signs in as them. Once
 * old enough, their guardian names an address, and Adminium mails it a link.
 * The address becomes the child's only when that link is opened and Continue
 * pressed: whoever holds the mailbox said yes, and is signed in as the child
 * from then on. Until then nothing about the child changed.
 *
 * ── WHAT IS HELD WHEN IT OPENS ─────────────────────────────────────────────
 * Everything is asked again, not only when the link was asked for: the
 * guardian still follows the child, the child is still old enough and still
 * has no address, and the address is nobody else's. The address is written
 * where none is, in one conditional statement, so of two links one is kept.
 *
 * ── CAPS ───────────────────────────────────────────────────────────────────
 * One link open per child: another address takes the earlier one back, so a
 * mistyped address opens nothing once it is put right. Per address, as any
 * invitation: three in fifteen minutes, ten a day, whoever asks. An address
 * somebody signs in with already is sent nothing, and the guardian is told
 * the same as for any other.
 */
import { createHash, randomBytes } from 'node:crypto';

import { publicChallengesRepo, settingsRepo, type DsnCrypto, type MetaDb, type PublicChallenge } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { childLoginLines, translatorForLocale } from '../email/builtins.js';
import { CHILD_LOGIN_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import { appContact } from '../outbox/sender.js';
import { hashAddress, normaliseAddress } from './claim-code.js';
import { linkFreeText } from './plain-text.js';
import { linkSubject, newLinkToken, openPointer, sealPointer } from './sign-in-link.js';
import { INVITE_SENDS_15M, INVITE_SENDS_DAY, INVITE_TTL_DAYS, INVITE_TTL_MS } from './surface-invite.js';

/** The challenge purpose such a link is kept under; and that of the mark each mail leaves on its address. */
export const CHILD_LOGIN_PURPOSE = 'child-login';
const SENT_PURPOSE = 'child-login-sent';

/** What a link opens: the child by their key, the address it was sent to, and the guardian who asked. */
export interface ChildLogin {
  child: string;
  address: string;
  guardian: string;
}

const childSubject = (connectionId: string, tableId: string, child: string): string => `child:${createHash('sha256').update(JSON.stringify([connectionId, tableId, child])).digest('hex')}`;

export interface ChildLoginDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  crypto: DsnCrypto;
  addressSecret: Buffer;
}

/** Mails the address the link that makes it the child's own; `held`: it had as many as it may for now. */
export async function sendChildLogin(
  deps: ChildLoginDeps,
  input: { keyId: string; appKey: string | null; ref: string; connectionId: string; tableId: string; login: ChildLogin; by: string | null; base: string; surface: string | null; locale: string; now: number },
): Promise<'sent' | 'held' | 'no-mail'> {
  const challenges = publicChallengesRepo(deps.meta);
  const { now, login } = input;
  const address = normaliseAddress(login.address);
  const destinationHash = hashAddress(deps.addressSecret, address);
  const mailbox = linkSubject(destinationHash);
  if ((await challenges.sentSince(mailbox, now - 15 * 60_000, SENT_PURPOSE)) >= INVITE_SENDS_15M || (await challenges.sentSince(mailbox, now - 24 * 60 * 60_000, SENT_PURPOSE)) >= INVITE_SENDS_DAY) return 'held';
  await challenges.mark({ keyId: input.keyId, ref: input.ref, sessionId: null, subject: mailbox, purpose: SENT_PURPOSE }, now);
  const subject = childSubject(input.connectionId, input.tableId, login.child);
  await challenges.revokePurpose(subject, CHILD_LOGIN_PURPOSE, now);
  const { token, hash } = newLinkToken();
  await challenges.create(
    {
      keyId: input.keyId,
      ref: input.ref,
      destinationHash,
      // No code: it is opened by its link only.
      codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      expiresAt: now + INVITE_TTL_MS,
      sessionId: null,
      purpose: CHILD_LOGIN_PURPOSE,
      newDestinationEnc: sealPointer(deps.crypto, JSON.stringify({ ...login, address } satisfies ChildLogin)),
      subject,
      tokenHash: hash,
      surface: input.surface,
    },
    now,
  );
  const contact = input.appKey === null ? null : await appContact(deps.meta, deps.manager, input.appKey, input.connectionId);
  const appName = contact?.name ?? String((await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium');
  // A name typed by a person goes into a stranger's mail only as a name: anything else, and nobody is named.
  const by = input.by !== null && input.by.trim() !== '' && linkFreeText(input.by) ? input.by.trim() : null;
  const send = async (locale: string) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    return await enqueueEmail({ meta: deps.meta }, { to: address, templateKey: CHILD_LOGIN_TEMPLATE_KEY, locale, vars: { appName, link: `${input.base}/c#${token}`, ...childLoginLines(t, { by }) }, counts: { days: INVITE_TTL_DAYS } });
  };
  if ((await send(input.locale)) !== null) return 'sent';
  return input.locale !== 'en_US' && (await send('en_US')) !== null ? 'sent' : 'no-mail';
}

/** What such a challenge opens; null when it is not one, or its sealed address no longer is what it was made for. */
export function childLoginOf(deps: Pick<ChildLoginDeps, 'crypto' | 'addressSecret'>, challenge: PublicChallenge): ChildLogin | null {
  if (challenge.purpose !== CHILD_LOGIN_PURPOSE) return null;
  const pointer = openPointer(deps.crypto, challenge.newDestinationEnc);
  if (typeof pointer !== 'string') return null;
  try {
    const login = JSON.parse(pointer) as Partial<ChildLogin>;
    if (typeof login.child !== 'string' || typeof login.address !== 'string' || typeof login.guardian !== 'string') return null;
    return hashAddress(deps.addressSecret, login.address) === challenge.destinationHash ? { child: login.child, address: login.address, guardian: login.guardian } : null;
  } catch {
    return null;
  }
}
