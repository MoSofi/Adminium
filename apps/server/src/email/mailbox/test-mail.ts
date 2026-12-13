// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "SEND A TEST": two mails to a connected mailbox, through this server's own
 * mail settings, to show both that mail reaches it and whether its host
 * delivers plus-addresses (`help+t1a2b3c@desk.example` to `help@desk.example`).
 *
 * Replies to a customer can go to a plus-address of the mailbox, which ties a
 * reply to its request. Not every host delivers those, and on one that does
 * not, every customer's reply would bounce back to them. So until a test
 * shows the plus-address arrived, mail sent for this mailbox uses its plain
 * address ({@link mailboxReplyAddressing}).
 *
 * Each test carries a fresh secret in one header, and only its hash is kept.
 * The poll counts a mail as arrived when it carries that secret, and never
 * stores it as mail (`poll.ts`). A test mail says it is automatic, so a desk
 * that sees one anyway answers nothing.
 */
import { randomBytes } from 'node:crypto';

import type { MetaDb } from '@adminium/meta';

import { translatorFor } from '../../i18n/server-i18n.js';
import { createSmtpTransport, emailSecretKey, resolveSmtpConfig } from '../config.js';
import type { EmailTransport, SmtpConfig } from '../types.js';
import { MAILBOX_TEST_HEADER, MAILBOX_TEST_WINDOW_MS, testHash } from './poll.js';
import type { MailboxRow, MailboxStore } from './store.js';

export class MailboxSendingOffError extends Error {
  override readonly name = 'MailboxSendingOffError';
}

/** `help+t1a2b3c@desk.example` for `help@desk.example`. */
export function plusFormOf(address: string, tag: string): string {
  const at = address.lastIndexOf('@');
  return `${address.slice(0, at)}+${tag}${address.slice(at)}`;
}

/** How a mail sent for this mailbox's account should take replies: at a plus-address, only once a test showed it arrives. */
export async function mailboxReplyAddressing(store: Pick<MailboxStore, 'byAccount'>, accountKey: string): Promise<'plus' | 'plain'> {
  const mailbox = await store.byAccount(accountKey);
  return mailbox?.plusAddressing === 'yes' ? 'plus' : 'plain';
}

/** Where a test stands, as the screen shows it. */
export type MailboxTestState = 'waiting' | 'passed' | 'plus-failed' | 'not-arrived';

export function testStateOf(mailbox: Pick<MailboxRow, 'test'>, at: number): MailboxTestState | null {
  const test = mailbox.test;
  if (test === null) return null;
  if (test.plainAt !== null && test.plusAt !== null) return 'passed';
  if (at - test.sentAt <= MAILBOX_TEST_WINDOW_MS) return 'waiting';
  return test.plainAt === null ? 'not-arrived' : 'plus-failed';
}

export interface MailboxTestDeps {
  meta: MetaDb;
  secret: string;
  store: MailboxStore;
  /** The transport for this server's mail settings; the real one when left out. */
  transport?: ((config: SmtpConfig) => EmailTransport) | undefined;
  now?: (() => number) | undefined;
}

/** Sends the two test mails. Throws {@link MailboxSendingOffError} when this server sends no mail. */
export async function sendMailboxTest(deps: MailboxTestDeps, mailbox: MailboxRow, by: string | null): Promise<{ sentAt: number }> {
  const now = deps.now ?? Date.now;
  const config = await resolveSmtpConfig(deps.meta, emailSecretKey(deps.secret));
  if (config === null) throw new MailboxSendingOffError('This server sends no mail.');
  const transport = (deps.transport ?? createSmtpTransport)(config);
  const secret = randomBytes(18).toString('base64url');
  const sentAt = now();
  // Every mail after the newest one the poll saw may be a test mail; nothing before it can be.
  const fromUid = Math.max(0, (mailbox.uidNext ?? (mailbox.lastUid ?? 0) + 1) - 1);
  await deps.store.startTest(mailbox.id, { hash: testHash(secret), sentAt, fromUid }, sentAt);
  const i18n = await translatorFor(deps.meta, by);
  const subject = i18n.t('email:mailbox.testSubject', { defaultValue: 'A test from Adminium' });
  const text = i18n.t('email:mailbox.testBody', {
    address: mailbox.address,
    defaultValue: 'Adminium sent this to check that mail reaches {address}. Nothing needs doing, and it is not kept as a message.',
  });
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headers = (which: 'plain' | 'plus') => ({ [MAILBOX_TEST_HEADER]: `${secret}.${which}`, 'Auto-Submitted': 'auto-generated' });
  await transport.send({ to: mailbox.address, subject, text, html: `<p>${escaped}</p>`, headers: headers('plain') });
  await transport.send({ to: plusFormOf(mailbox.address, `t${randomBytes(3).toString('hex')}`), subject, text, html: `<p>${escaped}</p>`, headers: headers('plus') });
  return { sentAt };
}
