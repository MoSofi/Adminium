// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mailboxes this server reads mail from: the IMAP reader, where reading
 * stands, its health, and the Settings → Mailboxes routes. Joined to the mail
 * channel as its `imap` source (`wiring.ts`).
 */
export { createMailboxAlerts, mailboxPage, MAILBOX_NOTICE } from './alerts.js';
export { guardMailboxHost, mailboxSecretKey, MAILBOX_KEY_SALT, openMailboxSecret, sealMailboxSecret } from './guard.js';
export { createImapNet, ImapFailure, ImapSession, IMAP_FAILURES, IMAP_PORTS, IMAP_STEPS, type ImapFailureCode, type ImapNet, type ImapStep } from './imap-client.js';
export {
  createMailboxPoller,
  imapProviderId,
  IMAP_SOURCE,
  MAILBOX_ALERT_AFTER_MS,
  MAILBOX_GAP_MS,
  MAILBOX_MESSAGE_MAX,
  MAILBOX_POLL_MAX,
  MAILBOX_POLL_MS,
  MAILBOX_TEST_HEADER,
  MAILBOX_TEST_WINDOW_MS,
  MAILBOX_WAITING_MAX,
  testHash,
  testMailOf,
  type MailboxAlert,
  type MailboxPoller,
} from './poll.js';
export { mailboxRoutes, type MailboxRoutesDeps } from './routes.js';
export { createMailboxService, mailboxView, MAILBOX_WAYS, type MailboxService, type MailboxView } from './service.js';
export { createMailboxStore, MailboxConflictError, MAILBOX_KINDS, type MailboxRow, type MailboxStore } from './store.js';
export { mailboxReplyAddressing, plusFormOf, sendMailboxTest, testStateOf } from './test-mail.js';
export { createMailboxWiring, type MailboxWiring, type MailboxWiringDeps } from './wiring.js';
