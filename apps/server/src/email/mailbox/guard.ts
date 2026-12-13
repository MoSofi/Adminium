// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where a mailbox may be read from, and its password at rest.
 *
 * A host and port a person types, with the server's answer shown back, would
 * make this server a scanner of its own network. So a mailbox host goes
 * through the same guard as the mail server's (`checkSmtpHost`): a bare name
 * or address, metadata addresses always refused, and under a strict network
 * policy this machine and private ranges refused, every address a name gives
 * checked, and the checked address the one dialled. It is asked when the
 * mailbox is saved and again before every connect, because a name can point
 * somewhere else tomorrow. Only the two IMAP ports are dialled.
 */
import { decryptSecret, deriveKey, encryptSecret } from '../../config/secrets.js';
import { HostLookupFailedError, ValidationFailedError } from '../../errors.js';
import { checkSmtpHost } from '../config.js';
import { IMAP_PORTS, ImapFailure, type ImapPort } from './imap-client.js';

/** The salt of the key a mailbox's password is sealed under. Its own, so no other secret opens with it. */
export const MAILBOX_KEY_SALT = 'adminium:mailbox-secret:v1';

export function mailboxSecretKey(masterSecret: string): Buffer {
  return deriveKey(masterSecret, MAILBOX_KEY_SALT);
}

export function sealMailboxSecret(password: string, masterSecret: string): string {
  return encryptSecret(password, mailboxSecretKey(masterSecret));
}

export function openMailboxSecret(sealed: string, masterSecret: string): string {
  return decryptSecret(sealed, mailboxSecretKey(masterSecret));
}

export function isImapPort(port: number): port is ImapPort {
  return (IMAP_PORTS as readonly number[]).includes(port);
}

/** A host name or address, and nothing else: no scheme, port, credentials or path. */
export const MAILBOX_HOST = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.?$|^\d{1,3}(?:\.\d{1,3}){3}$|^\[?[0-9A-Fa-f:]{2,39}\]?$/;

/** What a host check can be asked with: the real guard, or a test's. */
export type MailboxHostCheck = (host: string) => Promise<string | null>;

/**
 * The guard, as a mailbox step sees it: the address to dial (null: the name),
 * or an {@link ImapFailure} at the "find" step.
 */
export async function guardMailboxHost(host: string, check: MailboxHostCheck = checkSmtpHost): Promise<string | null> {
  if (!MAILBOX_HOST.test(host)) throw new ImapFailure('find', 'not-found');
  try {
    return await check(host.replace(/\.$/, ''));
  } catch (error) {
    if (error instanceof HostLookupFailedError) throw new ImapFailure('find', 'not-found');
    if (error instanceof ValidationFailedError) throw new ImapFailure('find', 'network-policy');
    throw error;
  }
}
