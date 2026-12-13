// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mailboxes this server reads mail from: the IMAP reader, the Microsoft Graph
 * and Gmail readers with their sign-in, where reading stands, its health, and
 * the Settings → Mailboxes routes. Joined to the mail channel as its `imap`,
 * `graph` and `gmail` sources (`wiring.ts`).
 */
export { createMailboxAlerts, mailboxPage, MAILBOX_NOTICE } from './alerts.js';
export { guardMailboxHost, mailboxSecretKey, MAILBOX_KEY_SALT, openMailboxSecret, sealMailboxSecret } from './guard.js';
export { createImapNet, ImapFailure, ImapSession, IMAP_FAILURES, IMAP_PORTS, IMAP_STEPS, type ImapFailureCode, type ImapNet, type ImapStep } from './imap-client.js';
export {
  createMailboxPoller,
  GMAIL_AUTHSERV_ID,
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
export { mailboxCallbackRoutes, mailboxRoutes, type MailboxRoutesDeps } from './routes.js';
export { API_FAILURES, ApiFailure, fetchApi, MAILBOX_ENDPOINTS, type ApiFetch, type ApiFailureCode, type MailboxEndpoints } from './api-http.js';
export { apiProviderId } from './api-poll.js';
export { createGmailReader, createGraphReader, GRAPH_ROUND_MAX, readerFor, type ApiReader } from './api-readers.js';
export { callbackOf, MAILBOX_PROVIDERS, scopesFor, SIGN_IN_CALLBACK_PATH, type MailboxProvider } from './providers.js';
export { createMailSendGrant, EMAIL_SETTINGS_PAGE, MAIL_SENDING_NOTICE, sendGrantView, forgetSendGrant, type MailSendGrant, type SendGrantView } from './send-grant.js';
export { createMailboxSignIn, SIGN_IN_MS, SIGN_IN_OUTCOMES, type MailboxSignIn, type SignInOutcome } from './sign-in.js';
export { createMailboxService, mailboxView, MAILBOX_WAYS, type MailboxService, type MailboxView } from './service.js';
export { createMailboxStore, MailboxConflictError, MAILBOX_KINDS, MAILBOX_SENDER_CHECKS, type MailboxRow, type MailboxSenderCheck, type MailboxStore } from './store.js';
export { mailboxReplyAddressing, plusFormOf, sendMailboxTest, testStateOf } from './test-mail.js';
export { createMailboxWiring, type MailboxWiring, type MailboxWiringDeps } from './wiring.js';
