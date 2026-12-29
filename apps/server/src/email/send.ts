// SPDX-License-Identifier: MIT
/**
 * The outbound-email ENQUEUE half (the handler half is `jobs/email-send.ts`).
 *
 * WHY A JOB AND NOT A DIRECT SEND. An SMTP round trip is a network call with a
 * remote timeout; doing it inline would put a third party on the critical path
 * of `POST /auth/password/forgot` and `POST /users`. The queue already owns
 * retry/backoff/dead-lettering (`jobs/worker.ts`), so `email.send` rides
 * `adminium_jobs` — no outbox table, no migration (v1 decision).
 *
 * WHY RENDERING HAPPENS AT ENQUEUE TIME. The template row, the recipient's
 * locale and the substitution vars are all request-scoped facts. Resolving
 * them later would mean a job that fails minutes after the request because a
 * template was edited, or one that renders in the wrong language because the
 * recipient changed their preference in between.
 *
 * WHY BYTES DO NOT. An attachment is a library file and the brand mark is a
 * shipped PNG; the payload carries their IDS and delivery reads the bytes
 * right before `sendMail`. A queue that copied every PDF into every row
 * would be a second file store with no retention policy.
 *
 * WHY THE BODY IS ENCRYPTED AT REST. A rendered password-reset or invite mail
 * contains the PLAINTEXT single-use token — the exact thing
 * `adminium_password_resets` stores only as a SHA-256 so that reading the meta
 * store cannot become an account takeover. `adminium_jobs.payload` is readable
 * through `GET /jobs/:id`, so parking the rendered HTML there raw would undo
 * that guarantee through the back door. The envelope (recipient, subject,
 * html, text, from) is therefore sealed with the same AES-256-GCM primitive
 * that protects DSNs and TOTP secrets (`config/secrets.ts`); the plaintext
 * payload carries only the template key, the locale and file ids, which are
 * not secrets.
 *
 * TWO KEYS, TWO PURPOSES. {@link emailEnvelopeKey} seals the queued body;
 * `emailSecretKey` (config.ts) opens the stored SMTP password. Separate HKDF
 * salts, — a job row and a settings row are different blast radii and must
 * not share a key.
 *
 * DEGRADATION IS THE DEFAULT. Email is optional infrastructure: a self-hosted
 * instance with no SMTP must keep working. Every path here returns quietly
 * when the transport is unconfigured, a template is missing, or the recipient
 * has no address — the CALLER's fallback (the copyable activation link, the
 * in-app notification row) is the product, not an error page.
 */
import {
  emailTemplatesRepo,
  filesRepo,
  JOB_PRIORITY_SCREEN,
  jobsRepo,
  settingsRepo,
  type EmailAttachment,
  type ConsentPurpose,
  type EmailBrand,
  type EnqueueJobInput,
  type Job,
  type MetaDb,
  NO_MAILBOX_DOMAIN,
} from '@adminium/meta';
import { dirForLocale, isLocaleId } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';
import { namesAPlaceholder } from '@adminium/manifest';

import { deriveKey, encryptSecret } from '../config/secrets.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { BUILTIN_EMAIL_TEMPLATE_KEYS, builtinEmailTemplates, resolveEmailTemplate, translatorForLocale } from './builtins.js';
import { proseNumber } from '../i18n/bcp47.js';
import { qrCarries } from '../qr/index.js';
import { configureSmtpNetwork, emailSecretKey, resolveSmtpConfig } from './config.js';
import { bareAddress } from './document.js';
import { isShippedMark } from './marks.js';
import {
  DEFAULT_EMAIL_MARK,
  MARK_CID,
  effectiveBrand,
  renderEmail,
  type EmailInlineRef,
  type RenderEmailInput,
  type RenderedEmail,
} from './render.js';
import type { MarketingCarry } from './marketing-carry.js';
import { PLAIN_DOTTED, PLAIN_RECIPIENT } from './plain-address.js';
import type { EmailCalendarPart, EmailRenderSource, EmailSendAttachmentRef, EmailSendInlineRef } from './types.js';
import { resolveMailSender, SERVER_SENDER, type MailSender, type SendAbout } from './workspace-sender.js';
import { configureTrialMail, queueThroughRelay, relayInUse, shownName, trialMailOn } from './trial-relay.js';

/** The `adminium_jobs.kind` of a queued outbound email. */
export const EMAIL_SEND_JOB_KIND = 'email.send';

/**
 * Payload envelope version. `2` (39) adds `attachments` and `inline`
 * references beside the sealed body; `3` adds QR codes (a ticket's) inside the
 * sealed envelope — their text is a door credential, never in the plain
 * payload. `1` and `2` rows still deliver; a server older than `3` refuses a
 * `3` row loudly rather than send it with broken images. Only a message that
 * carries a QR code is queued as `3`: every other one stays `2`, which a
 * server of the release before reads, so mail queued during a rolling deploy
 * (or before a rollback) is still delivered.
 */
export const EMAIL_SEND_PAYLOAD_VERSION = 3;

/** The version a message without a QR code is queued as ({@link EMAIL_SEND_PAYLOAD_VERSION}). */
export const EMAIL_SEND_PAYLOAD_VERSION_PLAIN = 2;

/**
 * The version a MARKETING message is queued as: its sealed envelope carries
 * the class and the one-click unsubscribe headers, and delivery signs it and
 * switches the relay's tracking off. A server older than `4` refuses the row
 * (and the queue tries it again, then gives up where an operator can see it)
 * rather than send a marketing mail without its unsubscribe headers.
 */
export const EMAIL_SEND_PAYLOAD_VERSION_MARKETING = 4;

/** The two classes of mail to a contact; mail to staff has none. */
export type EmailMailClass = 'marketing' | 'service';

/**
 * What a marketing mail was judged on when it was queued: the purpose it
 * writes for, the basis it went on, and the person it is about. Sealed with
 * it, so the hand-over asks the same question again (`jobs/email-send.ts`):
 * a "no" for that purpose given since it was queued stops it there.
 */
export interface MarketingStanding {
  purpose: ConsentPurpose;
  basis: 'consent' | 'existing-customers';
  person: { connectionId: string; table: string; key: string } | null;
}

/**
 * A service mail sent for a consent purpose (an app outbox kind's
 * `outbox.purposes`: a survey invitation sent as service mail): the purpose
 * and the person it is about. Sealed with it, so the hand-over asks again
 * (`jobs/email-send.ts`): a "no" for that purpose given since it was queued
 * stops it there. The do-not-email list never stops it (service mail).
 */
export interface ServiceObjection {
  purpose: ConsentPurpose;
  person: { connectionId: string; table: string; key: string } | null;
}

/** One plain address, and nothing a header could be split on or a list made of. */
export const REPLY_TO = PLAIN_DOTTED;

/**
 * One plain address and nothing else (no name, no angle brackets, no list):
 * what a marketing mail's recipient must be. The do-not-email list is asked
 * by the bare address, and a mail server delivers `<x@y>` or `Name <x@y>` to
 * `x@y`, so anything else could pass the list and still arrive
 * (`plain-address.ts`, the class every address check shares).
 */
export { PLAIN_RECIPIENT };

/**
 * A Reply-To as a message carries it: the value trimmed when it is one plain
 * address of at most 254 characters, else null (no header). It rides the
 * sealed envelope, which an older server reads without it: that server sends
 * the message without the header, never refuses it.
 */
export function replyToOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const address = value.trim();
  return address.length > 0 && address.length <= 254 && REPLY_TO.test(address) ? address : null;
}

/**
 * Retry budget for one message. Five attempts on the worker's 30 s-doubling
 * backoff spans ~8 minutes, which covers a restarting relay without keeping a
 * password-reset mail alive long past the 30-minute token TTL.
 */
export const EMAIL_SEND_MAX_ATTEMPTS = 5;

/**
 * HKDF salt for the QUEUED-BODY key. Distinct from `EMAIL_KEY_SALT` in
 * config.ts (which scopes the SMTP password) exactly as `auth/totp.ts` and
 * `connections/crypto.ts` are distinct from each other: one compromised
 * ciphertext must not be readable by another subsystem's key.
 */
const EMAIL_ENVELOPE_SALT = 'adminium:email-envelope:v1';

/** Derives the key that seals a queued message body at rest. */
export function emailEnvelopeKey(masterSecret: string): Buffer {
  return deriveKey(masterSecret, EMAIL_ENVELOPE_SALT);
}

/** Built-in template keys this server sends through (see `email/builtins.ts`). */
export const PASSWORD_RESET_TEMPLATE_KEY = 'password-reset';
export const USER_INVITE_TEMPLATE_KEY = 'user-invite';

/**
 * The template key a notification's email channel renders through. One key for
 * every notification kind: the row's own `title`/`body` ARE the content, so a
 * per-kind template would be thirty near-identical rows for an operator to keep
 * in sync — and every kind added later would silently have no email at all.
 */
export const NOTIFICATION_EMAIL_TEMPLATE_KEY = 'notification';

/**
 * The document a mapping drew, on its way out.
 *
 * Here rather than in `documents/deliver.ts` because `builtins.ts` says these
 * constants live in this file, and `email-render.test.ts` checks that every one
 * of them is seeded. A key the send layer can name from somewhere else is a key
 * that gate cannot see.
 */
export const DOCUMENT_READY_TEMPLATE_KEY = 'document-ready';
/** A guest's booking through an app's public page (`public-api/confirm.ts`). */
export const BOOKING_CONFIRMATION_TEMPLATE_KEY = 'booking-confirmation';
/** The code that raises a found session to verified, and the notice an address change sends the old one. */
export const SIGN_IN_CODE_TEMPLATE_KEY = 'sign-in-code';
export const EMAIL_CHANGED_TEMPLATE_KEY = 'email-changed';
/** The link that confirms a staff account's new sign-in address, sent to that address (`routes/me`). */
export const EMAIL_CHANGE_CONFIRM_TEMPLATE_KEY = 'email-change-confirm';
/** Asks an account that already exists whether a staff record is theirs (`people-accounts/`). */
export const PERSON_LINK_CONFIRM_TEMPLATE_KEY = 'person-link-confirm';
/** A client's one-use sign-in link to an app's guest side (`public-api/sign-in-link.ts`). */
export const SIGN_IN_LINK_TEMPLATE_KEY = 'sign-in-link';
/** A child's own sign-in, asked for by their guardian (`public-api/child-login.ts`). */
export const CHILD_LOGIN_TEMPLATE_KEY = 'child-login';
/** The same, told to every guardian of the child (`public-api/child-login.ts`). */
export const CHILD_LOGIN_ASKED_TEMPLATE_KEY = 'child-login-asked';
/** A child's sign-in that waits, sent again to somebody who asked to sign in with its address. */
export const CHILD_LOGIN_AGAIN_TEMPLATE_KEY = 'child-login-again';
/** An invitation to a customer surface's group (`public-api/surface-invite.ts`). */
export const SURFACE_INVITE_TEMPLATE_KEY = 'surface-invite';
/** The last email to a guest who deleted their details (`DELETE /public/account`). */
export const DETAILS_DELETED_TEMPLATE_KEY = 'details-deleted';
/** A pay link to a shop's customer, and the receipt for a payment the pay page took (`payments/emails.ts`). */
export const PAYMENT_LINK_TEMPLATE_KEY = 'payment-link';
export const PAYMENT_RECEIPT_TEMPLATE_KEY = 'payment-receipt';
/** A stranger's sign-up on a form, waiting for its click (`forms/mail.ts`). */
export const SIGN_UP_CONFIRM_TEMPLATE_KEY = 'sign-up-confirm';
export const MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY = 'membership-cancel-received';
/** The UK end-of-contract notice and the reminder before a trial's first charge (`memberships/uk.ts`). */
export const MEMBERSHIP_ENDING_TEMPLATE_KEY = 'membership-ending';
export const MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY = 'membership-trial-reminder';
/** The UK renewal reminder and cooling-off notice, the serious-reason decision, the cancel page's last warning, and the price mails (`memberships/`). */
export const MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY = 'membership-renewal-reminder';
export const MEMBERSHIP_COOLING_OFF_TEMPLATE_KEY = 'membership-cooling-off';
export const MEMBERSHIP_CANCEL_DECISION_TEMPLATE_KEY = 'membership-cancel-decision';
export const MEMBERSHIP_FORM_ENDING_TEMPLATE_KEY = 'membership-form-ending';
export const MEMBERSHIP_PRICE_OFFER_TEMPLATE_KEY = 'membership-price-offer';
export const MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY = 'membership-price-notice';
/** Asks whether something a person told their own page is still right, before it is deleted (`health/remind.ts`). */
export const STILL_RIGHT_TEMPLATE_KEY = 'still-right';
/** The mail that asks a person to confirm marketing texts (`sms/marketing/confirm.ts`). */
export const TEXT_MARKETING_CONFIRM_TEMPLATE_KEY = 'text-marketing-confirm';
/** A staff member's reply in a website chat, to the address the visitor left (`chat/reply-mail.ts`). */
export const CHAT_REPLY_TEMPLATE_KEY = 'chat-reply';
/** A one-time link for a person to connect their own outside account (`connected-accounts/notices.ts`). */
export const CONNECT_LINK_TEMPLATE_KEY = 'connect-link';
/** Tells a person, at the address on file, which outside account was connected for them. */
export const ACCOUNT_CONNECTED_TEMPLATE_KEY = 'account-connected';
/** A board's figures, mailed to each recipient as they may read them (`jobs/board-email.ts`). */
export const BOARD_EMAIL_TEMPLATE_KEY = 'board-email';

/**
 * The templates of the server's own mail to its staff: getting in and keeping
 * an account safe. Sent by an account flow ({@link EnqueueEmailInput.account})
 * they are system mail, which goes on once a trial has ended
 * ({@link configureEmailRuntime}'s `userMail`); everything else is user mail.
 */
export const SYSTEM_MAIL_TEMPLATE_KEYS: ReadonlySet<string> = new Set([
  PASSWORD_RESET_TEMPLATE_KEY,
  USER_INVITE_TEMPLATE_KEY,
  SIGN_IN_CODE_TEMPLATE_KEY,
  EMAIL_CHANGED_TEMPLATE_KEY,
  EMAIL_CHANGE_CONFIRM_TEMPLATE_KEY,
]);

/**
 * Inline last resort for the `notification` key, used ONLY when no row exists
 * in any locale — an instance whose boot seed has not run yet, or a test
 * harness that mounts `notify` without one. `email/builtins.ts` seeds a proper
 * localized row, and that row always wins.
 *
 * Deliberately content-free: everything visible comes from the notification
 * itself, so this carries no strings of its own to drift out of sync with the
 * eight locale bundles.
 */
export const NOTIFICATION_FALLBACK_TEMPLATE = {
  subject: '{{title}}',
  blocks: [
    { block: 'email.heading', id: 'heading', data: { text: '{{title}}', level: 1 } },
    { block: 'email.text', id: 'body', data: { text: '{{body}}' } },
    { block: 'email.divider', id: 'rule' },
    { block: 'email.footer', id: 'footer', data: { text: '{{actionUrl}}' } },
  ] as readonly unknown[],
} as const;

/** Minimal structured logger — satisfied by `app.log` / pino / the worker's. */
export interface EmailLogger {
  info(obj: Record<string, unknown>, msg?: string): void;
  warn(obj: Record<string, unknown>, msg?: string): void;
}

export interface EnqueueEmailDeps {
  meta: MetaDb;
  /**
   * `ADMINIUM_SECRET`. Optional: call sites holding an `Env` pass it
   * explicitly; the ones that do not (the notification writer sits deep in a
   * producer's call stack) fall back to the value the composition root handed
   * {@link configureEmailRuntime}.
   */
  secret?: string | undefined;
  logger?: EmailLogger | undefined;
  /** Queue writer; defaults to `jobsRepo(meta).enqueue` (tests may record). */
  enqueue?: ((input: EnqueueJobInput) => Promise<Job>) | undefined;
  /** Deliver no earlier than this instant (default: immediately). */
  runAt?: number | undefined;
}

export interface EnqueueEmailInput {
  to: string;
  templateKey: string;
  /**
   * Set ONLY by the server's own account flows (a password reset, an
   * invitation, a sign-in code, an address changed), with one of
   * {@link SYSTEM_MAIL_TEMPLATE_KEYS}: their mail is system mail, which goes
   * on after a trial's end and, on a trial, says the shipped words. A mail
   * that only names one of those keys (an automation step, a test send, an
   * assistant draft) is user mail like any other.
   */
  account?: true | undefined;
  /** Recipient locale id (`en_US`); defaults to the workspace default. */
  locale?: string | undefined;
  /**
   * Substitutions. Read the expected names off
   * `BUILTIN_EMAIL_TEMPLATE_VARS` rather than guessing — an omitted var is
   * re-emitted verbatim by the renderer, on purpose. A `generated` attachment's
   * token is resolved from here too: `vars[token]` must be a file id.
   */
  vars: Record<string, string>;
  /**
   * Numbers the text says ("expires in {{minutes}} minutes"), written in the
   * digits of the language the email is really sent in — the template row
   * found, which is US English when the recipient's language has none — and
   * put in `vars` beside the rest. Latin digits read as `String(value)` did.
   */
  counts?: Readonly<Record<string, number | string>> | undefined;
  /**
   * Used only when the key has NO stored row in any locale. A row that exists
   * but is disabled is an operator decision and always wins over this.
   */
  fallback?: { subject: string; blocks: readonly unknown[] } | undefined;
  /**
   * A security notice ("your address was changed"): a built-in the operator
   * switched off or archived is sent from its own shipped text instead, since
   * the person it protects must hear of the change whatever the settings say.
   */
  always?: boolean | undefined;
  /** The row to tell when the message fails for good. */
  report?: EmailSendReport | undefined;
  /** Collapses a second queueing of the same message while the first is pending or running. */
  dedupeKey?: string | undefined;
  /**
   * The template itself, as the caller already resolved and checked it (an
   * app's outbox checks every variable it names is filled): sent as it is,
   * never looked up again — an edit or a switch-off in between does not
   * change what was checked. Absent, the key and locale are resolved here.
   */
  template?: EmailRenderSource | undefined;
  /** Library files this one message carries besides the template's own (a drawn document). */
  attachments?: readonly EmailSendAttachmentRef[] | undefined;
  /**
   * The pictures from rows' file columns this message shows, by file id, each
   * checked by the caller against the row it is on (`outbox/row-pictures.ts`).
   * An image block naming one by its placeholder shows it; any other is left out.
   */
  pictures?: ReadonlySet<string> | undefined;
  /** Where a reply goes (`Reply-To`); anything but one plain address is left out. */
  replyTo?: string | undefined;
  /**
   * A library image to head the message with in place of the workspace's
   * mark (a shop's own logo on a pay email). Ignored when the file is gone.
   */
  markFileId?: string | undefined;
  /**
   * An app's own mail: the business it is from (its settings row's name).
   * When the template names no brand, the banner carries this name, and no
   * Adminium mark in front of it (the workspace logo still, when one is set).
   */
  brandName?: string | undefined;
  /**
   * The rows each `email.rows` block lists, by the block's id, as the sender
   * read them (an order's tickets): each row's variables.
   */
  rows?: Readonly<Record<string, readonly Readonly<Record<string, string>>[]>> | undefined;
  /**
   * Wording a person wrote in place of the template's (a held reminder edited
   * before it was approved). The body is plain text: paragraphs split on
   * blank lines, drawn as ONE text block in place of the template's blocks,
   * its variables filled in one pass and escaped like any other — never an
   * HTML block. Line breaks in the subject become spaces.
   */
  override?: { subject?: string | null | undefined; body?: string | null | undefined } | undefined;
  /**
   * Marketing or service mail to a contact (absent: mail to staff, or a
   * server notice, which has no class). Carried in the sealed envelope: a
   * permanent refusal at send time puts a contact's address on the
   * do-not-email list, and a marketing mail is signed at delivery.
   */
  mailClass?: EmailMailClass | undefined;
  /** What a marketing mail carries (`marketing.ts`): its list headers and its locked footer, drawn last. */
  /** A service mail's stop link headers (`List-Unsubscribe`), when it is sent for a consent purpose. */
  listHeaders?: Record<string, string> | undefined;
  /** The calendar entry this message carries, as the text of its `text/calendar` part. */
  calendar?: EmailCalendarPart | undefined;
  /** Where it stands in a conversation: its own `Message-ID`, made when it was written, and the mail it answers. */
  thread?: EmailThread | undefined;
  /** Sent by no person: marked `Auto-Submitted: auto-generated`. */
  autoSubmitted?: true | undefined;
  marketing?: MarketingCarry | undefined;
  /** What a marketing mail was judged on, asked again at the hand-over. */
  standing?: MarketingStanding | undefined;
  /** A service mail's consent purpose, asked again at the hand-over (service mail only). */
  objection?: ServiceObjection | undefined;
  /**
   * Mail about a record: the database it is in (null for none). Present, the
   * mail goes as the sender of that database's workspace, or as the one its
   * template names ("Send as"; `workspace-sender.ts`). Absent, it is mail
   * with no record (sign-in, invitations, notices) and goes as the server.
   */
  about?: { connectionId: string | null } | undefined;
  /** The sender as the caller already resolved it (for its marketing checks): used as it is, never asked again. */
  sender?: MailSender | undefined;
}

/** The template with a person's wording in place of its own; unchanged where they wrote nothing. */
export function withOverride<T extends { subject: string; blocks: readonly Record<string, unknown>[] }>(source: T, override: EnqueueEmailInput['override']): T {
  if (override === undefined) return source;
  const subject = typeof override.subject === 'string' ? override.subject.replaceAll(/[\r\n]+/g, ' ').trim() : '';
  const paras =
    typeof override.body === 'string'
      ? override.body
          .replaceAll(/\r\n?/g, '\n')
          .split(/\n[ \t]*\n/)
          .map((para) => para.trim())
          .filter((para) => para !== '')
      : [];
  return {
    ...source,
    ...(subject === '' ? {} : { subject }),
    ...(paras.length === 0 ? {} : { blocks: [{ block: 'email.text', id: 'override-1', data: { paras } }] }),
  };
}

// --- composition-root runtime -------------------------------------------------------

let runtimeSecret: string | null = null;
let unconfiguredLogged = false;
/** Whether user mail goes out now; system mail always does. Asked at each queueing. */
let userMailOpen: () => boolean = () => true;

/**
 * Hands the master secret to the email layer once, from `compose.ts`.
 *
 * A module-level value rather than a parameter because the notification writer
 * (`notifications/notify.ts`) is called by producers all over the server that
 * have no reason to know about `Env` — threading a credential through every one
 * of them to serve one optional side effect would be the worse trade.
 */
export function configureEmailRuntime(opts: { secret: string; userMail?: (() => boolean) | undefined }): void {
  runtimeSecret = opts.secret;
  unconfiguredLogged = false;
  userMailOpen = opts.userMail ?? (() => true);
}

/** The configured master secret, or null before/without a composition root. */
export function emailRuntimeSecret(): string | null {
  return runtimeSecret;
}

/** Test seam: forget the runtime secret, the once-only log latch and a trial's mail rules. */
export function resetEmailRuntime(): void {
  runtimeSecret = null;
  unconfiguredLogged = false;
  userMailOpen = () => true;
  configureTrialMail(null);
  configureSmtpNetwork(null);
}

// --- payload ------------------------------------------------------------------------

/**
 * The sealed half of an `email.send` payload, before encryption. Everything
 * here is either a secret (the token inside `html`/`text`) or personal data
 * (`to`), which is why none of it appears in the stored row.
 */
interface EmailEnvelope {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string | undefined;
  /** Where a reply goes: one plain address. Absent: the From. */
  replyTo?: string | undefined;
  /** QR codes the HTML shows by `cid:`, each drawn from its text at delivery (`v: 3`). */
  qr?: { cid: string; text: string }[] | undefined;
  /** Marketing or service mail to a contact (`v: 4` for marketing); absent for mail to staff. */
  mailClass?: EmailMailClass | undefined;
  /** Headers the message goes with: a marketing mail's `List-Unsubscribe` and `List-Unsubscribe-Post`. */
  headers?: Record<string, string> | undefined;
  /** A marketing mail's standing when queued, asked again at the hand-over. */
  standing?: MarketingStanding | undefined;
  /** A service mail's consent purpose when queued, asked again at the hand-over. */
  objection?: ServiceObjection | undefined;
  /** The calendar entry the mail carries: an older server drops it and sends the mail without. */
  calendar?: EmailCalendarPart | undefined;
  /** Sent by one of the server's account flows ({@link EnqueueEmailInput.account}): sealed, so a row cannot claim it. */
  account?: true | undefined;
  /** Where it stands in a conversation: its own `Message-ID`, made when it was written, and the mail it answers. */
  thread?: EmailThread | undefined;
  /** Sent by no person: marked `Auto-Submitted: auto-generated`. */
  autoSubmitted?: true | undefined;
}

/**
 * A mail's place in a conversation. `messageId` is made once, when the mail
 * is written and stored with it, so every try sends the same mail and a reply
 * to it, or a report about it, finds it.
 */
export interface EmailThread {
  messageId: string;
  inReplyTo?: string | undefined;
  /** Oldest first: the thread's first mail, then its latest ten. */
  references?: readonly string[] | undefined;
}

/** The plaintext `adminium_jobs.payload` of an `email.send` row. */
/**
 * The row a message was sent for, told when the message fails for good — an
 * app's outbox row, which then reads `failed` instead of `sent`. Ids only:
 * the job row never holds an address.
 */
export interface EmailSendReport {
  app: string;
  connectionId: string;
  table: string;
  pk: Record<string, string | number>;
  /** When the row was marked sent: a later send of the same row is not this message's to fail. */
  sentAt?: number | undefined;
}

export interface EmailSendPayload {
  v: number;
  templateKey: string;
  locale: string;
  /** `enc:v1:` token over {@link EmailEnvelope} (config/secrets.ts). */
  envelope: string;
  /** Who to tell when the message cannot be delivered after every try. */
  report?: EmailSendReport;
  /** Library files whose bytes travel with the message; absent on `v: 1` rows.
   * */
  attachments?: EmailSendAttachmentRef[];
  /** Inline images the HTML references by `cid:`; absent on `v: 1` rows. */
  inline?: EmailSendInlineRef[];
}

// --- the document → what the renderer and the queue need ----------------------------

/** Everything a stored document contributes to one send, resolved once. */
export interface PreparedEmail {
  render: Pick<RenderEmailInput, 'document' | 'brand' | 'mark' | 'imageFiles'>;
  /** A workspace's sender, else a configured sender's `Name <addr>`, or undefined for the transport's own. */
  from: string | undefined;
  /** The sender it goes as (`workspace-sender.ts`): its reply-to and postal address, or the server's (all null). */
  sender: MailSender;
  /** Fixed attachments — the library files that exist. */
  attachments: EmailSendAttachmentRef[];
  /** Fixed attachments whose file is missing or trashed — reported, never silently dropped. */
  missing: { id: string; fileId: string }[];
}

/**
 * Resolve a document's brand, mark, images and fixed attachments against the
 * workspace. Exported for the routes (test-send carries the on-screen
 * document) and the campaign runner.
 *
 * The From header is `"${fromName} <${fromEmail}>"` only when the document
 * names a configured sender; `validateDocument` refused anything else at save
 * time, and this re-checks so a stale row cannot send from an address the
 * operator has since removed.
 */
/** What a caller knows of whose mail it is: an app's (see `EnqueueEmailInput.brandName`). */
export interface PrepareEmailOptions {
  brandName?: string | undefined;
  /** The Application name as the banner says it, in place of the stored one (a trial's account mail: filtered). */
  appName?: string | undefined;
  /** Mail about a record: whose sender it goes as. Absent, the server's. */
  about?: SendAbout | undefined;
  /** The sender as the caller already resolved it; wins over `about`. */
  sender?: MailSender | undefined;
}

export async function prepareEmail(meta: MetaDb, doc: EmailRenderSource, options: PrepareEmailOptions = {}): Promise<PreparedEmail> {
  const settings = settingsRepo(meta);
  const [appName, accent, logoFileId, smtp, senders] = await Promise.all([
    settings.get('branding.appName'),
    settings.get('appearance.accent'),
    settings.get('branding.logoFileId'),
    settings.get('email.smtp'),
    settings.get('email.senders'),
  ]);
  const files = filesRepo(meta);

  // An app's mail names its business, and never wears Adminium's own mark in its stead.
  const business = options.brandName?.trim() ?? '';
  const fallback: RenderEmailInput['mark'] = business === '' ? { kind: 'mark', mark: DEFAULT_EMAIL_MARK } : undefined;
  // The mark: the document's choice, else the workspace logo when there is one, else the comp's default (an app's mail: none).
  const wanted = doc.brand?.mark ?? (logoFileId === null ? null : 'logo');
  let mark: RenderEmailInput['mark'];
  if (wanted === null) {
    mark = fallback;
  } else if (wanted === 'logo') {
    const logo = logoFileId === null ? null : await files.findById(logoFileId);
    mark = logo !== null && logo.deletedAt === null ? { kind: 'file', fileId: logo.id } : fallback;
  } else {
    mark = { kind: 'mark', mark: isShippedMark(wanted) ? wanted : DEFAULT_EMAIL_MARK };
  }

  // Images: only the file ids that exist travel by CID; the rest fall back to their URL.
  const imageFiles = new Set<string>();
  for (const block of doc.blocks) {
    if (block['block'] !== 'email.image') continue;
    const data = block['data'];
    const fileId = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)['fileId'] : undefined;
    // A picture from a row's file column is the sender's to check, for each message: never a library file.
    if (typeof fileId !== 'string' || fileId === '' || namesAPlaceholder(fileId)) continue;
    const row = await files.findById(fileId);
    if (row !== null && row.deletedAt === null) imageFiles.add(fileId);
  }

  const attachments: EmailSendAttachmentRef[] = [];
  const missing: PreparedEmail['missing'] = [];
  for (const attachment of doc.attachments) {
    if (attachment.kind !== 'file') continue;
    const row = await files.findById(attachment.fileId);
    if (row === null || row.deletedAt !== null) missing.push({ id: attachment.id, fileId: attachment.fileId });
    else attachments.push({ fileId: row.id, filename: row.filename });
  }

  // A workspace's sender wins over the document's own; the document's, over the relay's.
  const sender = options.sender ?? (options.about === undefined ? SERVER_SENDER : await resolveMailSender(meta, options.about));
  const from =
    sender.from ??
    senderHeader(doc.brand, [
      ...(smtp === null ? [] : [smtp.from]),
      ...senders.map((s) => (s.name.trim() === '' ? s.address : `${s.name} <${s.address}>`)),
    ]);

  return {
    render: {
      document: { subject: doc.subject, preheader: doc.preheader, blocks: doc.blocks, footer: doc.footer },
      brand: effectiveBrand(doc.brand, { appName: business === '' ? (options.appName ?? appName) : business, accent }),
      mark,
      imageFiles,
    },
    from,
    sender,
    attachments,
    missing,
  };
}

/** `Name <addr>` when the document's sender is configured; undefined otherwise.
 * */
export function senderHeader(brand: EmailBrand | null, configured: readonly string[]): string | undefined {
  if (brand === null || brand.fromEmail.trim() === '') return undefined;
  const wanted = bareAddress(brand.fromEmail);
  const match = configured.find((entry) => bareAddress(entry) === wanted);
  if (match === undefined) return undefined;
  const name = brand.fromName.trim();
  return name === '' ? wanted : `${name} <${wanted}>`;
}

/**
 * A `generated` attachment names a `{{token}}`; the caller fills it with a
 * file id per send. An unknown or non-file value is skipped with one
 * warning — the caller's contract, like an unresolved `{{var}}`.
 */
export async function resolveGeneratedAttachments(
  meta: MetaDb,
  attachments: readonly EmailAttachment[],
  vars: Record<string, string>,
  logger: EmailLogger | undefined,
): Promise<EmailSendAttachmentRef[]> {
  const out: EmailSendAttachmentRef[] = [];
  const files = filesRepo(meta);
  for (const attachment of attachments) {
    if (attachment.kind !== 'generated') continue;
    const name = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/.exec(attachment.token)?.[1] ?? attachment.token;
    const fileId = vars[name];
    const row = fileId === undefined || fileId === '' ? null : await files.findById(fileId);
    if (row === null || row.deletedAt !== null) {
      logger?.warn(
        { token: attachment.token, label: attachment.label },
        'generated attachment token did not resolve to a library file — skipped',
      );
      continue;
    }
    out.push({ fileId: row.id, filename: row.filename });
  }
  return out;
}

/** The queue-side shape of the renderer's inline references: the mark and library files — never a QR code (see {@link qrRefs}). */
export function inlineRefs(rendered: RenderedEmail): EmailSendInlineRef[] {
  return rendered.inline.flatMap((ref: EmailInlineRef): EmailSendInlineRef[] =>
    ref.kind === 'mark'
      ? [{ cid: ref.cid, kind: 'mark', mark: ref.mark }]
      : ref.kind === 'file'
        ? [{ cid: ref.cid, kind: 'file', fileId: ref.fileId, ...(ref.maxBytes === undefined ? {} : { maxBytes: ref.maxBytes }) }]
        : [],
  );
}

/** The QR codes a render shows: sealed in the envelope, since each text is a door credential. */
export function qrRefs(rendered: Pick<RenderedEmail, 'inline'>): { cid: string; text: string }[] {
  return rendered.inline.flatMap((ref) => (ref.kind === 'qr' ? [{ cid: ref.cid, text: ref.text }] : []));
}

// --- enqueue ------------------------------------------------------------------------

export interface EnqueueRenderedEmailInput {
  to: string;
  templateKey: string;
  locale: string;
  rendered: Pick<RenderedEmail, 'subject' | 'html' | 'text' | 'inline'>;
  from?: string | undefined;
  /** Where a reply goes; anything but one plain address is left out. */
  replyTo?: string | undefined;
  attachments?: readonly EmailSendAttachmentRef[] | undefined;
  /** Collapses duplicates while a job with the same key is pending/running. */
  dedupeKey?: string | null | undefined;
  report?: EmailSendReport | undefined;
  /** Marketing or service mail to a contact; see {@link EnqueueEmailInput.mailClass}. */
  mailClass?: EmailMailClass | undefined;
  /** A marketing mail's list headers. */
  headers?: Record<string, string> | undefined;
  /** What a marketing mail was judged on, asked again at the hand-over (marketing mail only). */
  standing?: MarketingStanding | undefined;
  /** A service mail's consent purpose, asked again at the hand-over (service mail only). */
  objection?: ServiceObjection | undefined;
  /** The calendar entry the mail carries. */
  calendar?: EmailCalendarPart | undefined;
  /** Where it stands in a conversation: its own `Message-ID`, made when it was written, and the mail it answers. */
  thread?: EmailThread | undefined;
  /** Sent by no person: marked `Auto-Submitted: auto-generated`. */
  autoSubmitted?: true | undefined;
}

/**
 * Seal an already-rendered message and queue it. The lower half of
 * {@link enqueueEmail}, used directly by test sends (which render the
 * on-screen document) and by anything else that already has a body.
 * Returns null when no secret is available — never throws.
 */
export async function enqueueRenderedEmail(
  deps: EnqueueEmailDeps,
  input: EnqueueRenderedEmailInput,
): Promise<Job | null> {
  return await queueRendered(deps, input, false);
}

/** Mail somebody waits for in front of a screen: they go on only with its link or its code. It never waits behind an import. */
const WAITED_FOR_KEYS: ReadonlySet<string> = new Set([
  PASSWORD_RESET_TEMPLATE_KEY,
  SIGN_IN_CODE_TEMPLATE_KEY,
  SIGN_IN_LINK_TEMPLATE_KEY,
  CHILD_LOGIN_AGAIN_TEMPLATE_KEY,
  BOOKING_CONFIRMATION_TEMPLATE_KEY,
  SIGN_UP_CONFIRM_TEMPLATE_KEY,
  EMAIL_CHANGE_CONFIRM_TEMPLATE_KEY,
  PERSON_LINK_CONFIRM_TEMPLATE_KEY,
  TEXT_MARKETING_CONFIRM_TEMPLATE_KEY,
]);

/** {@link enqueueRenderedEmail}; `account` only from {@link enqueueEmail}, for an account flow's mail. */
async function queueRendered(deps: EnqueueEmailDeps, input: EnqueueRenderedEmailInput, account: boolean): Promise<Job | null> {
  const secret = deps.secret ?? runtimeSecret;
  if (secret === null || secret === undefined || secret.length === 0) {
    logUnconfiguredOnce(deps.logger, 'no master secret is available to the email layer');
    return null;
  }
  const to = input.to.trim();
  if (to.length === 0) return null;
  // The one check: every mail is queued here, and that domain can never be delivered to.
  if (to.toLowerCase().includes(`@${NO_MAILBOX_DOMAIN}`)) {
    deps.logger?.info({ templateKey: input.templateKey }, 'an email was not queued: its recipient signs in with a name and has no mailbox');
    return null;
  }
  // Past a trial's end date only the account flows' mail goes out: every other kind stops here, where all mail is queued.
  if (!account && !userMailOpen()) {
    deps.logger?.info({ templateKey: input.templateKey }, 'an email was not queued: this trial has ended, so only sign-in and account mail goes out');
    return null;
  }
  if (input.mailClass === 'marketing' && !PLAIN_RECIPIENT.test(to)) {
    deps.logger?.warn({ templateKey: input.templateKey }, 'a marketing mail was not queued: its recipient is not one plain e-mail address');
    return null;
  }

  const qr = qrRefs(input.rendered);
  // A QR code draws at most so many bytes of text: one longer is never queued, to be refused by the worker after it was told sent.
  const unfit = qr.find((code) => !qrCarries(code.text));
  if (unfit !== undefined) {
    deps.logger?.warn({ templateKey: input.templateKey, cid: unfit.cid }, 'an email was not queued: its QR code holds more text than a QR code here carries');
    return null;
  }
  // On a trial every message goes through the operator's relay, shaped and counted there (`trial-relay.ts`); so does
  // every message of an installation using the operator's mail server because it has none of its own.
  if (await relayInUse(deps.meta)) {
    return await queueThroughRelay(
      deps.meta,
      {
        templateKey: input.templateKey,
        account,
        to,
        locale: input.locale,
        marketing: input.mailClass === 'marketing',
        replyTo: replyToOf(input.replyTo) ?? undefined,
        runAt: deps.runAt,
        html: input.rendered.html,
        text: input.rendered.text,
      },
      async (shaped) =>
        await queueEnvelope(deps, secret, { ...input, to: shaped.to, from: shaped.from, replyTo: shaped.replyTo, rendered: { ...input.rendered, html: shaped.html, text: shaped.text } }, shaped.runAt, account),
      deps.logger,
    );
  }
  return await queueEnvelope(deps, secret, { ...input, to }, deps.runAt, account);
}

/** Seal one message and put it on the queue, due at `runAt` (absent: now). */
async function queueEnvelope(deps: EnqueueEmailDeps, secret: string, input: EnqueueRenderedEmailInput, runAt: number | undefined, account: boolean): Promise<Job | null> {
  const qr = qrRefs(input.rendered);
  const envelope: EmailEnvelope = {
    to: input.to,
    subject: input.rendered.subject,
    html: input.rendered.html,
    text: input.rendered.text,
    ...(input.from === undefined ? {} : { from: input.from }),
    // A Reply-To that is one plain address: never a list, a name or anything a header could be split on.
    ...(replyToOf(input.replyTo) === null ? {} : { replyTo: replyToOf(input.replyTo)! }),
    ...(qr.length === 0 ? {} : { qr }),
    ...(input.mailClass === undefined ? {} : { mailClass: input.mailClass }),
    ...(input.headers === undefined || Object.keys(input.headers).length === 0 ? {} : { headers: input.headers }),
    ...(input.mailClass !== 'marketing' || input.standing === undefined ? {} : { standing: input.standing }),
    ...(input.mailClass !== 'service' || input.objection === undefined ? {} : { objection: input.objection }),
    ...(input.calendar === undefined ? {} : { calendar: input.calendar }),
    ...(account ? { account: true as const } : {}),
    ...(input.thread === undefined ? {} : { thread: input.thread }),
    ...(input.autoSubmitted === true ? { autoSubmitted: true as const } : {}),
  };
  const inline = inlineRefs(input.rendered as RenderedEmail);
  const attachments = [...(input.attachments ?? [])];
  const payload: EmailSendPayload = {
    v: input.mailClass === 'marketing' ? EMAIL_SEND_PAYLOAD_VERSION_MARKETING : qr.length > 0 ? EMAIL_SEND_PAYLOAD_VERSION : EMAIL_SEND_PAYLOAD_VERSION_PLAIN,
    templateKey: input.templateKey,
    locale: input.locale,
    envelope: encryptSecret(JSON.stringify(envelope), emailEnvelopeKey(secret)),
    ...(attachments.length === 0 ? {} : { attachments }),
    ...(inline.length === 0 ? {} : { inline }),
    ...(input.report === undefined ? {} : { report: input.report }),
  };

  const enqueue = deps.enqueue ?? ((job: EnqueueJobInput) => jobsRepo(deps.meta).enqueue(job));
  return await enqueue({
    kind: EMAIL_SEND_JOB_KIND,
    payload: payload as unknown as Record<string, unknown>,
    maxAttempts: EMAIL_SEND_MAX_ATTEMPTS,
    ...(WAITED_FOR_KEYS.has(input.templateKey) && input.mailClass !== 'marketing' ? { priority: JOB_PRIORITY_SCREEN } : {}),
    ...(runAt === undefined ? {} : { runAt }),
    ...(input.dedupeKey === undefined ? {} : { dedupeKey: input.dedupeKey }),
  });
}

/**
 * Renders `templateKey` for `to` and queues it.
 *
 * Returns the queued job, or `null` when nothing was queued — no SMTP, no
 * secret, no template row, or a template the operator disabled. NEVER throws
 * for any of those: the caller's own fallback is the contract.
 */
/** The keys of the server's own mail (its built-ins), drawn with a dark stylesheet too. */
const SERVER_MAIL_KEYS: ReadonlySet<string> = new Set(BUILTIN_EMAIL_TEMPLATE_KEYS);

export async function enqueueEmail(
  deps: EnqueueEmailDeps,
  input: EnqueueEmailInput,
): Promise<Job | null> {
  const { meta } = deps;
  const secret = deps.secret ?? runtimeSecret;
  if (secret === null || secret === undefined || secret.length === 0) {
    logUnconfiguredOnce(deps.logger, 'no master secret is available to the email layer');
    return null;
  }
  const to = input.to.trim();
  if (to.length === 0) return null;
  // A marketing mail's recipient must be one plain address: refused below, in `enqueueRenderedEmail`.

  // Cheap short-circuit: an instance with no SMTP must not accumulate a queue
  // of mail it can never deliver, so the check is here and not in the handler.
  // It is also the one call in this function that can throw (a bad stored host,
  // a password encrypted under a different ADMINIUM_SECRET) — and this function
  // promises its callers that it never does. `isEmailConfigured` is the door
  // that DOES surface those, for the routes that want to explain them.
  try {
    if ((await resolveSmtpConfig(meta, emailSecretKey(secret))) === null) {
      logUnconfiguredOnce(deps.logger, 'SMTP is not configured — outbound email is disabled');
      return null;
    }
  } catch (error) {
    deps.logger?.warn({ err: error }, 'stored SMTP settings could not be resolved');
    return null;
  }

  const locale = input.locale ?? (await recipientLocale(meta, null));
  // An account flow's own mail; on a trial it says the shipped words, whatever was edited or translated here, with its names filtered.
  const account = input.account === true && SYSTEM_MAIL_TEMPLATE_KEYS.has(input.templateKey);
  const fixed = trialMailOn() && account;
  const found = fixed ? await shippedTemplate(input.templateKey, locale) : (input.template ?? (await resolveTemplate(meta, input, locale, deps.logger)));
  if (found === null) return null;
  const row = fixed ? found : withOverride(found, input.override);
  // A stored row says its own language (US English, when the recipient's had none); the rest are written in `locale`.
  const own = (found as { locale?: unknown }).locale;
  const written = typeof own === 'string' ? own : locale;
  const given = fixed ? namesShown(input.vars) : input.vars;
  const vars =
    input.counts === undefined
      ? given
      : { ...given, ...Object.fromEntries(Object.entries(input.counts).map(([name, value]) => [name, proseNumber(value, written)])) };

  const prepared = await prepareEmail(meta, row, {
    brandName: input.brandName,
    ...(fixed ? { appName: shownName(await settingsRepo(meta).get('branding.appName')) } : {}),
    ...(input.sender !== undefined ? { sender: input.sender } : input.about === undefined ? {} : { about: { connectionId: input.about.connectionId, templateKey: input.templateKey } }),
  });
  // Where a reply goes: the mail's own address, else its sender's.
  const replyTo = input.replyTo ?? prepared.sender.replyTo ?? undefined;
  for (const gone of prepared.missing) {
    deps.logger?.warn(
      { templateKey: input.templateKey, attachmentId: gone.id, fileId: gone.fileId },
      'a fixed attachment names a missing or trashed file — the send will fail at delivery',
    );
    // Queue it anyway with the reference: the handler fails LOUDLY on it,
    // which is what makes the dead-letter row an operator can act on.
    prepared.attachments.push({ fileId: gone.fileId, filename: gone.fileId });
  }
  const generated = await resolveGeneratedAttachments(meta, row.attachments, vars, deps.logger);
  if (input.markFileId !== undefined) {
    const logo = await filesRepo(meta).findById(input.markFileId);
    if (logo !== null && logo.deletedAt === null) prepared.render.mark = { kind: 'file', fileId: logo.id };
  }

  const rendered = renderEmail({
    ...prepared.render,
    locale,
    vars,
    ...(input.pictures === undefined ? {} : { pictures: input.pictures }),
    dir: isLocaleId(locale) ? dirForLocale(locale) : 'ltr',
    ...(input.rows === undefined ? {} : { rows: input.rows }),
    ...(input.marketing === undefined ? {} : { locked: input.marketing.locked }),
    // The server's own mail also reads well in a dark mail client; a template a person built keeps one palette.
    ...(SERVER_MAIL_KEYS.has(input.templateKey) ? { serverMail: true } : {}),
  });

  return await queueRendered(
    { ...deps, secret },
    {
      to,
      templateKey: input.templateKey,
      locale,
      rendered,
      from: prepared.from,
      ...(replyTo === undefined ? {} : { replyTo }),
      attachments: [...prepared.attachments, ...generated, ...(input.attachments ?? [])],
      report: input.report,
      ...(input.dedupeKey === undefined ? {} : { dedupeKey: input.dedupeKey }),
      ...(input.mailClass === undefined ? {} : { mailClass: input.mailClass }),
      ...(input.marketing !== undefined ? { headers: input.marketing.headers } : input.listHeaders === undefined ? {} : { headers: input.listHeaders }),
      ...(input.calendar === undefined ? {} : { calendar: input.calendar }),
      ...(input.thread === undefined ? {} : { thread: input.thread }),
      ...(input.autoSubmitted === true ? { autoSubmitted: true as const } : {}),
      ...(input.standing === undefined ? {} : { standing: input.standing }),
      ...(input.objection === undefined ? {} : { objection: input.objection }),
    },
    account,
  );
}

/**
 * The From a document goes out with: its sender's (a workspace's, for mail
 * about a record: `about`), else its configured sender, else the transport's
 * `email.smtp.from`; null with no mail set up. What a marketing send's sender
 * checks are about.
 */
export async function fromOf(meta: MetaDb, brand: EmailBrand | null, about?: SendAbout | MailSender): Promise<string | null> {
  return (await senderFor(meta, brand, about)).from;
}

/** {@link fromOf}, with the sender it goes as (its postal address and reply-to, for the marketing checks and carry). */
export async function senderFor(meta: MetaDb, brand: EmailBrand | null, about?: SendAbout | MailSender): Promise<{ from: string | null; sender: MailSender }> {
  const sender = about === undefined ? SERVER_SENDER : 'workspace' in about ? about : await resolveMailSender(meta, about);
  if (sender.from !== null) return { from: sender.from, sender };
  const settings = settingsRepo(meta);
  const [smtp, senders] = await Promise.all([settings.get('email.smtp'), settings.get('email.senders')]);
  const configured = [...(smtp === null ? [] : [smtp.from]), ...senders.map((s) => (s.name.trim() === '' ? s.address : `${s.name} <${s.address}>`))];
  return { from: senderHeader(brand, configured) ?? smtp?.from ?? null, sender };
}

/** True when this instance can actually deliver mail right now. */
export async function isEmailConfigured(meta: MetaDb, secret: string | null): Promise<boolean> {
  const resolved = secret ?? runtimeSecret;
  if (resolved === null || resolved.length === 0) return false;
  return (await resolveSmtpConfig(meta, emailSecretKey(resolved))) !== null;
}

/**
 * The stored row for `templateKey`, or the caller's inline fallback when the
 * key has never been seeded.
 *
 * The distinction the two extra lookups buy: `resolveEmailTemplate` returns
 * null both for "no such template" and for "the operator switched this one
 * off", and only the first of those may be papered over with a fallback.
 */
async function resolveTemplate(
  meta: MetaDb,
  input: EnqueueEmailInput,
  locale: string,
  logger: EmailLogger | undefined,
): Promise<EmailRenderSource | null> {
  const row = await resolveEmailTemplate(meta, input.templateKey, locale);
  if (row !== null) return row;
  if (input.always === true) {
    const def = builtinEmailTemplates((await translatorForLocale(meta, locale)).t).find((d) => d.key === input.templateKey);
    if (def !== undefined) {
      return { subject: def.subject, preheader: def.preheader ?? '', blocks: def.blocks, footer: def.footer, brand: null, attachments: [] };
    }
  }

  if (input.fallback !== undefined && !(await templateExists(meta, input.templateKey, locale))) {
    return {
      subject: input.fallback.subject,
      preheader: '',
      blocks: input.fallback.blocks as Record<string, unknown>[],
      footer: '',
      brand: null,
      attachments: [],
    };
  }
  logger?.warn(
    { templateKey: input.templateKey, locale },
    'no enabled email template for this key — nothing sent',
  );
  return null;
}

/** A built-in template's shipped words in `locale`, with no translation an admin wrote; null for a key that is not built in. */
async function shippedTemplate(key: string, locale: string): Promise<EmailRenderSource | null> {
  const def = builtinEmailTemplates((await createServerI18n({ locale })).t).find((d) => d.key === key);
  if (def === undefined) return null;
  return { subject: def.subject, preheader: def.preheader ?? '', blocks: def.blocks, footer: def.footer, brand: null, attachments: [] };
}

/** The names an account mail says (the Application name, the person's, who invited them), as a trial's mail may carry them. */
function namesShown(vars: Record<string, string>): Record<string, string> {
  const out = { ...vars };
  for (const name of ['appName', 'name', 'inviterName']) {
    if (typeof out[name] === 'string') out[name] = shownName(out[name]);
  }
  return out;
}

/** Whether a mail has a template {@link resolveEmailTemplate} looks at: one of its rows, or the text Adminium ships. */
async function templateExists(meta: MetaDb, key: string, locale: string): Promise<boolean> {
  if ((BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key)) return true;
  const own = await settingsRepo(meta).get('locale.default');
  return (await emailTemplatesRepo(meta).siblings(key)).some((row) => row.locale === locale || row.locale === 'en_US' || row.locale === own);
}

/**
 * "Email is off" is a deployment posture, not an incident: logging it on every
 * notification would drown the log of any instance that simply never set SMTP
 * up. One line per process, at info.
 */
function logUnconfiguredOnce(logger: EmailLogger | undefined, msg: string): void {
  if (unconfiguredLogged) return;
  unconfiguredLogged = true;
  logger?.info({ kind: EMAIL_SEND_JOB_KIND }, msg);
}

export { MARK_CID };
