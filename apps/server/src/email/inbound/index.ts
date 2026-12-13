// SPDX-License-Identifier: AGPL-3.0-only
/** The mail channel of the inbound core (`channel.ts`): sources join it, the reader acts on what they store. */
export {
  MAIL_CATCH_UP_CRON,
  MAIL_DOOR_BODY_LIMIT,
  MAIL_DOOR_SOURCES,
  MAIL_EVENT_KIND,
  MAIL_INBOUND_CHANNEL,
  MAIL_TOO_LARGE_KIND,
  MAIL_UNATTRIBUTED_BODY_MS,
  createMailInboundChannel,
  mailCandidate,
  mailTooLargeCandidate,
  type MailInboundChannel,
  type MailInboundChannelDeps,
  type MailReader,
  type MailSource,
} from './channel.js';
export { createMailErasure, type MailErasure } from './erasure.js';
export { fromAddressOf, headerLines, mailHeadOf, mailSubject } from './head.js';
export { mailInboundRoutes, type MailInboundRoutesDeps } from './routes.js';
export * from './reader/index.js';
export * from './attachments/index.js';
