// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The email pipeline's shared vocabulary — three types, no behaviour.
 *
 * It exists as its own module so the three halves of the pipeline can be
 * written against one another without importing one another: `config.ts`
 * produces an {@link EmailTransport}, `render.ts` produces the body an
 * {@link OutboundEmail} carries, and `send.ts` puts the two together inside a
 * job. Only this file is shared, so none of them can reach into another's
 * internals, and a test can stand in for any of them with an object literal.
 *
 * {@link EmailTransport} is deliberately one method wide. Everything a real
 * SMTP client also offers — pooling, verify(), DSN receipts, per-message
 * retry — is either the job worker's job (retry/backoff already exist there,
 * `jobs/worker.ts`) or something no caller has asked for. A one-method
 * interface is also the whole reason the test suite never opens a socket.
 */

/**
 * A resolved SMTP account: what `email.smtp` holds once the stored password is
 * decrypted. `pass` is PLAINTEXT — this type only ever exists in memory, on the
 * way from the settings row to a transport. Nothing may log a value of it, and
 * nothing may put one in a reply body.
 *
 * `secure: true` means implicit TLS (SMTPS, the connection is TLS from the
 * first byte — port 465). `secure: false` means a cleartext connection that is
 * upgraded with STARTTLS — port 587, and the ordinary case.
 */
export interface SmtpConfig {
  host: string;
  port: number;
  /** SMTP AUTH username. Empty string = an open relay that wants no auth. */
  user: string;
  /** SMTP AUTH password, plaintext. Empty when `user` is empty. */
  pass: string;
  /** Envelope + header From. May be `Name <addr@example.com>`. */
  from: string;
  /** Implicit TLS (465) rather than STARTTLS-on-cleartext (587). */
  secure: boolean;
  /**
   * The address `host` was checked at (`ADMINIUM_NETWORK_POLICY=strict`): the
   * transport dials it and keeps `host` for TLS, so the name is not looked up
   * a second time between the check and the connection.
   */
  address?: string | undefined;
  /**
   * Mail goes out through a Microsoft or Google sign-in instead of SMTP
   * (`mailbox/send-grant.ts`): the message nodemailer builds is handed to it.
   * `host`, `port` and `pass` are then not dialled.
   */
  signIn?: { provider: 'microsoft' | 'google'; account: string; send(mime: Buffer): Promise<EmailSendResult> } | undefined;
}

/**
 * One attachment or inline image, as BYTES. Never a path, never a URL: the
 * transport runs with `disableFileAccess` and `disableUrlAccess`, so this is
 * the only shape it can send — and the only shape it must ever be handed.
 */
export interface OutboundAttachment {
  filename: string;
  content: Buffer;
  contentType?: string | undefined;
  /** Present for an inline image the HTML references as `cid:<cid>`. */
  cid?: string | undefined;
}

/** A calendar entry a message carries: sent as a `text/calendar` part with its method, and as `invite.ics`. */
export interface EmailCalendarPart {
  method: 'REQUEST' | 'CANCEL';
  content: string;
}

/** One message, fully rendered — the transport adds only the From. */
export interface OutboundEmail {
  to: string;
  subject: string;
  html: string;
  /** The plain-text alternative. Never optional: a body with no text part is spam-filter bait. */
  text: string;
  /** Extra headers (e.g. `Auto-Submitted`, `List-Unsubscribe`). */
  headers?: Record<string, string>;
  /** Overrides the transport's `email.smtp.from` — a configured sender. */
  from?: string | undefined;
  /** Where a reply goes (`Reply-To`): one plain address, checked before it gets here. */
  replyTo?: string | undefined;
  /**
   * The `Message-ID` it goes with (`<…@…>`), when the sender names one: a
   * campaign mail's names its send-log row (`email/message-id.ts`), so a mail
   * service's later notice about it finds the row. Absent, the transport
   * makes one.
   */
  messageId?: string | undefined;
  /** The mail it answers (`In-Reply-To`), and the thread it is in (`References`, oldest first): a reply's mail app files it under them. */
  inReplyTo?: string | undefined;
  references?: readonly string[] | undefined;
  /** Sent by no person (`Auto-Submitted: auto-generated`): a receipt or a notice, which no auto-reply should answer. */
  autoSubmitted?: true | undefined;
  attachments?: OutboundAttachment[] | undefined;
  /** The calendar entry it carries, for a mail app to show as an invitation. */
  calendar?: EmailCalendarPart | undefined;
  /**
   * Adminium's own DKIM signature for this one message (a marketing mail
   * from a domain that has a key): nodemailer's `dkim` options, the private
   * key among them. Never logged, never stored: made at delivery from the
   * key store and handed straight to the transport.
   */
  dkim?: OutboundDkim | undefined;
}

/** nodemailer's per-message `dkim` options, as `email/sender/dkim.ts` builds them. */
export interface OutboundDkim {
  domainName: string;
  keySelector: string;
  privateKey: string;
  headerFieldNames: string;
  skipFields: string;
}

/**
 * Somewhere a rendered message can be handed to. The real one wraps nodemailer
 * ({@link import('./config.js').createSmtpTransport}); tests inject a recorder.
 *
 * A `send` that resolves means the SMTP server ACCEPTED the message, not that
 * it was delivered — nothing downstream may promise otherwise. A rejection is
 * thrown, and the job worker decides whether it is worth another attempt.
 */
/**
 * What the relay said. Void from a transport that does not report it (every
 * test recorder); the SMTP transport returns the reply line, because Workflow
 * Logs draws it as an automation step's log — "250 OK · delivered to …"
 * — and a discarded reply cannot be shown later.
 */
export interface EmailSendResult {
  /** e.g. `250 2.0.0 Ok: queued as 4B1C2`. */
  response?: string | undefined;
  messageId?: string | undefined;
}

export interface EmailTransport {
  send(msg: OutboundEmail): Promise<EmailSendResult | void>;
}

// --- the document, as every half of the pipeline sees it -------------------

import type { EmailAttachment, EmailBlockStyle, EmailBrand } from '@adminium/meta';

/**
 * One block as the editor and the renderer both see it. A type alias, not an
 * interface: an alias gets the implicit index signature that lets a block be
 * handed to the repo's open `Record<string, unknown>[]` without a cast.
 */
export type EmailBlock = {
  id: string;
  block: string;
  data: Record<string, unknown>;
  style: EmailBlockStyle;
  /** Shown only when this variable has a value (see the manifest package's `placeholders.ts`). */
  showWhen?: { var: string } | undefined;
  /** What a text block says in its own place when it has none. */
  otherwise?: string | undefined;
};

export interface EmailDocument {
  /** ≤300; CR/LF stripped at render (a subject is a header). */
  subject: string;
  /** ≤300; the inbox preview line. */
  preheader: string;
  blocks: EmailBlock[];
  /** ≤2000, pre-wrap; the fixed footer. */
  footer: string;
  /** null = the workspace defaults. */
  brand: EmailBrand | null;
  attachments: EmailAttachment[];
}

/** A document as a send needs it — a row or a normalized document both fit. */
export type EmailRenderSource = {
  subject: string;
  preheader: string;
  blocks: readonly Record<string, unknown>[];
  footer: string;
  brand: EmailBrand | null;
  attachments: readonly EmailAttachment[];
};

// --- what a queued message references ---------------------------------------

/** A fixed attachment: the library file whose bytes travel with the message. */
export interface EmailSendAttachmentRef {
  fileId: string;
  filename: string;
}

/** An inline image the HTML references by `cid:` — a shipped mark, or a library file (the logo, a Files image). */
export type EmailSendInlineRef =
  | { cid: string; kind: 'mark'; mark: string }
  /** `maxBytes`: a picture from a row's file column, weighed again before it is attached. */
  | { cid: string; kind: 'file'; fileId: string; maxBytes?: number | undefined };
