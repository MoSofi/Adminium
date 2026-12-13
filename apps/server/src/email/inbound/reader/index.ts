// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The mail reader: a stored mail parsed in a limited worker thread, its sender
 * trust, its text scrubbed and trimmed, a delivery report read for what it is.
 * The channel joins it (`joinReader`); the support thread joins it in turn
 * (`joinHandler`) and acts on the {@link MailReading}.
 */
export * from './limits.js';
export { createMailReader, MAIL_WORKER_LIMITS, type MailEventRef, type MailHandler, type MailPartBytes, type MailReader, type MailReaderDeps } from './reader.js';
export { capUtf8, cleanText, readingOf, type MailReading, type MailSignals, type MailText, type ReadingContext } from './read.js';
export { messageIdOf, readReport, reportTypeOf, REPORT_RECIPIENTS_MAX, type DeliveryAction, type DeliveryRecipient, type DeliveryReport } from './report.js';
export { mailScrubScope } from './scope.js';
export { MICROSOFT_AUTH_AS, parseIdlessAuthResults, senderCheckOf } from './trust.js';
export { scrubPatterns, scrubText, SCRUBBED_ADDRESS, SCRUBBED_LINK, type ScrubScope } from './scrub.js';
export { REPLY_MARKER_CLOSE, REPLY_MARKER_OPEN, trimReply, type TrimCut, type Trimmed } from './trim.js';
export { parseAuthResults, senderTrust, SENDER_TRUSTS, SERVICE_AUTH_HEADER, type AuthResult, type AuthResults, type MailTrustRule, type SenderTrust, type TrustVerdict, type TrustWhy } from './trust.js';
export { htmlToText, parseHere, parseInWorker, type ParsedMail, type ParsedMailbox, type ParsedPart, type WorkerAnswer, type WorkerLimits } from './worker.js';
