// SPDX-License-Identifier: MIT
/**
 * Built-in transactional email templates and their boot-time seed.
 *
 * A fresh install has ZERO rows in `adminium_email_templates` — the table, the
 * repo, the routes and the editor all shipped, but nothing ever wrote a
 * template. So the first thing every install needs is content, and it has to
 * arrive the way `seedBuiltinRoles` delivers roles (packages/meta
 * bootstrap.ts): idempotent natural-key upserts, re-run at EVERY boot so an
 * existing install picks up new built-ins without a migration.
 *
 * WHO OWNS A ROW. `is_builtin_copy` is the whole distinction: true means "the
 * server wrote this verbatim", and every editor write clears it to false. So
 * this module:
 *
 *   - inserts a missing row  → `is_builtin_copy = true`
 *   - refreshes a `true` row → only when the rendered content actually
 *     differs, which is how a re-translated string reaches installs that
 *     never touched the template
 *   - NEVER touches a `false` row — an admin's wording is theirs, and an
 *     upgrade that silently reverted it would be indistinguishable from data
 *     loss
 * - NEVER touches an ARCHIVED row either: archiving is a human decision about
 *   that row, and a seed that resurrected a pristine built-in at the next
 *   restart would undo it silently. "Reset to built-in" ({@link
 *   resetBuiltinEmailTemplate}) is the explicit way back.
 *
 * THE ENVELOPE. The comp's footer is a fixed field, not a block, so a
 * built-in is expressed as `{ blocks, footer }` and seeded that way. Rows
 * written before wave 0026 hold the footer as a trailing block; the repo
 * lifts it on read, so the change detection below compares like with like and
 * rewrites a pristine legacy row exactly once.
 *
 * LOCALE. Rows are keyed `(key, locale)`, and the seed writes one row per
 * TEMPLATE LANGUAGE ({@link emailTemplateLanguages}): one on a new install,
 * more when somebody adds them. A person who reads another language is sent
 * the shipped text of theirs, with no row (see {@link resolveEmailTemplate}).
 *
 * ICU → `{{var}}`. The locale bundles hold ordinary ICU messages with ordinary
 * `{name}` arguments, which is what translators and the message validator
 * expect. The seed calls `t()` with the PLACEHOLDER TEXT as each argument's
 * value (`{ url: '{{url}}' }`), so ICU substitutes it verbatim and the stored
 * row ends up holding `{{url}}` for the renderer to fill per send. That keeps
 * one template row serving every recipient, and it is not the banned
 * `.replace()`-on-a-`t()`-result pattern (`adminium/no-t-result-replace`) —
 * the substitution happens inside ICU, through declared arguments.
 *
 * NO ICU PLURAL/SELECT IN THESE MESSAGES. Every argument is substituted with a
 * PLACEHOLDER STRING at seed time, so `{expiresInMinutes, plural, …}` would ask
 * ICU to pluralize the literal text `{{expiresInMinutes}}` and throw. Keep the
 * built-in messages to plain `{arg}` arguments — the count is not known until
 * the send, and by then ICU is long gone.
 *
 * BRANDING. `{{appName}}` only, which every call site already passes from
 * `branding.appName` (default "Adminium"). `brand` stays null on a built-in:
 * the workspace's name and accent are what the banner shows.
 */

import { BUILTIN_LOCALE_IDS, type BuiltinLocaleId } from '@adminium/i18n';
import { createServerI18n, type I18nInstance } from '@adminium/i18n/server';
import {
  emailTemplatesRepo,
  isBootstrapRequired,
  readI18nVersion,
  settingsRepo,
  workspacesRepo,
  writeBool,
  type EmailAttachment,
  type EmailCategory,
  type EmailTemplate,
  type MetaDb,
  type UpsertEmailTemplateInput,
} from '@adminium/meta';

import { loadOverrideMap } from '../i18n/server-i18n.js';
import { contentHashOf } from './content-hash.js';

/** One stored block, in the `{ block, id?, label?, data? }` shape holds. */
export type EmailTemplateBlock = Record<string, unknown>;

export interface BuiltinEmailTemplate {
  key: string;
  /** Admin-facing label in the templates list — localized like everything else. */
  name: string;
  subject: string;
  /** The line a mail client shows beside the subject; none when absent. */
  preheader?: string;
  blocks: EmailTemplateBlock[];
  /** The fixed footer. */
  footer: string;
  category: EmailCategory;
  /**
   * What travels with the message. A `generated` entry names a `{{token}}`
   * the enqueue site fills with a file id per send — which is how one stored
   * row attaches a DIFFERENT document to every recipient.
   */
  attachments?: EmailAttachment[];
}

/**
 * The keys a fresh install is guaranteed to have — one per flow that is
 * otherwise DEAD without mail: forgot-password 202s into the void, an invite
 * degrades to a link the inviter hands over out of band, and the notification
 * `email` channel is stored intent nothing reads.
 *
 * These MUST stay in step with the `*_TEMPLATE_KEY` constants in
 * `./send.ts` — a key an enqueue site names but this module never seeds
 * resolves to no row, and `enqueueEmail` then quietly sends nothing.
 */
export const BUILTIN_EMAIL_TEMPLATE_KEYS = [
  'password-reset',
  'user-invite',
  'notification',
  /*
   * DEP-39: the plan wrote this key as `document.ready`. Every other template
   * key in this file, and every one an operator sees in the Email Templates
   * manager, is kebab-case — a single dotted key would be the odd one out in a
   * list of four. The dot survives where it belongs: the AUDIT action really is
   * `document.rendered`, and the i18n keys really are `email.documentReady.*`.
   */
  'document-ready',
  /*
   * A guest's booking, made through an app's public page. The page is static
   * and has no server of its own, so the confirmation can only come from
   * here; any app whose guests book, order or buy reuses it.
   */
  'booking-confirmation',
  /*
   * A patient proving it is them: the code a found session types back to be
   * verified. And the notice to the OLD address when the address on a record
   * is changed, which is sent even when switched off (`always`).
   */
  'sign-in-code',
  'email-changed',
  'email-change-confirm',
  // An account that already exists, asked whether a staff record of an app is theirs.
  'person-link-confirm',
  /*
   * A client signing in by address alone: a one-use link to the app's own
   * guest side, and the same sign-in as a code for another device.
   */
  'sign-in-link',
  // An address invited to a customer surface's group: a link that signs them in there, making their customer record if need be.
  'surface-invite',
  'child-login',
  // The guardians of a child a sign-in was asked for: to which address, and how to take it back.
  'child-login-asked',
  // Somebody asked to sign in with an address a child's sign-in waits for: that invitation again, or an account of their own.
  'child-login-again',
  /*
   * A guest who deleted their details: told at the address they had, the
   * last email it receives — sent even when switched off (`always`).
   */
  'details-deleted',
  /*
   * A shop's customer and a pay link: the record's number, what is due and
   * the button to the pay page. Sent by staff from the record's Payment panel.
   */
  'payment-link',
  /*
   * The receipt for a payment made on the pay page, sent once when the
   * payment is written down, to the record's customer address.
   */
  'payment-receipt',
  /*
   * A stranger who ticked a form's agreement and must confirm it: one button
   * to the confirm page. Service mail, with the owner's own words once they
   * reword it here; the only word the stranger typed is their first name.
   */
  'sign-up-confirm',
  /*
   * A member who cancelled through the public cancel form, told at once that
   * it reached the business, when, what they sent (§ 312k(4) BGB), and when
   * the membership ends — or that someone will look at it. Only the name and
   * the reason are words the person typed, held to plain text by the form.
   */
  'membership-cancel-received',
  /*
   * The UK subscription rules' notices: the end-of-contract notice
   * when a membership is cancelled or withdrawn from (its end day and any
   * refund, first and largest), and the reminder before a trial's first
   * charge (what, when, the minimum, how and by when to end it). Service
   * mail, always sent.
   */
  'membership-ending',
  'membership-trial-reminder',
  /*
   * The UK reminder before a statutory renewal (each six months, every
   * renewal of a longer plan, and an earlier one for a yearly plan), and the
   * renewal cooling-off notice after a yearly renewal or a trial's first
   * charge. Service mail, always sent.
   */
  'membership-renewal-reminder',
  'membership-cooling-off',
  /*
   * The owner's decision on a cancellation for a serious reason: accepted
   * (the end, any refund) or refused (why, and the ordinary end that stands).
   * The only words staff typed are a refusal's reason.
   */
  'membership-cancel-decision',
  /*
   * Three days before a membership cancelled through the cancel page (signed
   * in or not) ends: the day, the day the cancellation arrived, and that
   * signing in keeps it. Service mail.
   */
  'membership-form-ending',
  /*
   * A dearer price offered where it needs the member's yes, and the second
   * price notice a few US states ask for 7 to 30 days before a new price is
   * charged. Service mail.
   */
  'membership-price-offer',
  'membership-price-notice',
  /*
   * Something a person told their own page, kept only while they say that it
   * is still right: asked once, a month before it is deleted (`health/remind.ts`).
   * Neither what it is about nor who it is about: not in the subject, the
   * words, the values it is sent with, nor the key and the name staff see.
   */
  'still-right',
  /*
   * A staff member's reply in a website chat, mailed to the address the
   * visitor left once they left the page. Service mail with the business's
   * name and the reply alone: never a word the visitor typed, never the
   * conversation, never a link back into it.
   */
  'chat-reply',
  /*
   * A one-time link for a person to connect their own outside account, and the
   * note saying which account was connected (`connected-accounts/notices.ts`).
   */
  'connect-link',
  'account-connected',
  /*
   * A person who agreed to marketing texts, in a country that expects the yes
   * confirmed (double opt-in): one button to the confirm page. Never a text
   * that asks them to reply, because a provider reads YES as an opt-in.
   */
  'text-marketing-confirm',
  /* A board's figures, to each staff recipient as they may read them. */
  'board-email',
  /*
   * A help desk's reply, and its acknowledgement of a new request: service
   * mail to the ticket's customer, under the line an answer is written above
   * (`desk/mail/send.ts`). The reply is the agent's words as they wrote them.
   */
  'desk-reply',
  'desk-received',
  /*
   * The rest of a help desk's own mail (`desk/mail/`): to a customer, the
   * confirm of a guest's request and the confirm a person asks for, a new
   * personal link, a solved request, the one question after it, a follow-up
   * opened and the copy a Cc gets; to the staff, the week's note.
   */
  'desk-confirm',
  'desk-confirm-ask',
  'desk-link',
  'desk-solved',
  'desk-survey',
  'desk-follow-up',
  'desk-cc',
  'desk-week',
] as const;

export type BuiltinEmailTemplateKey = (typeof BUILTIN_EMAIL_TEMPLATE_KEYS)[number];

/**
 * The `vars` each built-in reads, matching what the enqueue sites pass
 * (`routes/auth/handlers.ts`, `routes/users/index.ts`,
 * `notifications/notify.ts`, and the test-send route's samples).
 *
 * A caller that omits one does not get a blank: `renderEmail` re-emits
 * `{{resetUrl}}` verbatim, on purpose, because a visibly broken sentence gets
 * reported and a silently missing one does not. Read this list rather than
 * guess, and change it and the call sites in the same commit.
 */
export const BUILTIN_EMAIL_TEMPLATE_VARS: Readonly<
  Record<BuiltinEmailTemplateKey, readonly string[]>
> = {
  'password-reset': ['appName', 'name', 'email', 'resetUrl', 'expiresInMinutes'],
  'user-invite': ['appName', 'name', 'email', 'inviterName', 'activationUrl', 'expiresInDays'],
  notification: ['appName', 'name', 'title', 'body', 'actionUrl'],
  /*
   * `documentFileId` is not read by any block — it is the `generated`
   * attachment's token, resolved by `resolveGeneratedAttachments` against the
   * files table. It is listed here because this list is what a caller reads to
   * know what to pass, and omitting it would send an email about a document
   * with no document on it.
   */
  // `revisedLine` is a whole sentence or nothing (`documentRevisedLine`): nothing drops its paragraph.
  'document-ready': ['appName', 'kind', 'number', 'business', 'documentUrl', 'documentFileId', 'revisedLine'],
  'booking-confirmation': ['appName', 'venue', 'name', 'code', 'when', 'party', 'manageUrl', 'cancelHours', 'address', 'phone'],
  'sign-in-code': ['appName', 'code', 'minutes'],
  /*
   * `phoneLine` and `contactLine` are whole sentences, not fragments: the
   * send fills exactly one of them (`emailChangedLines`) and the other with
   * nothing, which drops its paragraph.
   */
  'email-changed': ['appName', 'name', 'newEmail', 'phoneLine', 'contactLine'],
  'email-change-confirm': ['appName', 'name', 'email', 'currentEmail', 'confirmUrl', 'expiresInHours'],
  'person-link-confirm': ['appName', 'name', 'email', 'confirmUrl', 'expiresInDays'],
  'sign-in-link': ['appName', 'link', 'code', 'minutes'],
  'surface-invite': ['appName', 'surfaceName', 'link', 'days'],
  'child-login': ['appName', 'link', 'ownLink', 'days', 'askedLine', 'keepsLine'],
  'child-login-asked': ['appName', 'link', 'days', 'whatLine'],
  'child-login-again': ['appName', 'ownLink', 'severalLine'],
  // One of `keptLine` and `stoppedLine` holds a sentence (`detailsDeletedLines`), as above.
  'details-deleted': ['appName', 'name', 'heldLine', 'giftsLine', 'keptLine', 'stoppedLine'],
  /*
   * `shop` is the shop's own name (the pay page settings), never the
   * software's. `dueLine` and `contactLine` are whole sentences or nothing
   * (`paymentEmailLines`), so a record with no due date or a shop with no
   * contact drops the paragraph.
   */
  'payment-link': ['shop', 'number', 'amount', 'payUrl', 'expiresOn', 'dueLine', 'contactLine'],
  // `balanceLine` says what is still due after this payment, or nothing.
  'payment-receipt': ['shop', 'number', 'amount', 'paidOn', 'method', 'balanceLine', 'contactLine'],
  /*
   * `business` is the business's own name (`privacy/business.ts`). `greeting`
   * and `purposeLine` are whole sentences filled per send (`signUpConfirmLines`):
   * the greeting holds the first name only when it passed the name rule, else
   * none. `postal` is the sender's postal address, else the business's name.
   */
  'sign-up-confirm': ['business', 'greeting', 'purposeLine', 'link', 'days', 'postal'],
  /*
   * `endsLine`, `undoLine` and `proofLine` are whole sentences or nothing; the
   * `…Line`s of the declaration quote what the person sent, each a whole line
   * with its label (`cancelReceivedLines`), held to plain text by the form.
   */
  'membership-cancel-received': ['appName', 'receivedAt', 'endsLine', 'undoLine', 'kindLine', 'reasonLine', 'planLine', 'wishLine', 'nameLine', 'proofLine'],
  // Whole sentences filled per send (`ukEndingLines`, `ukTrialReminderLines`); `refundLine` and `nextLine` may be empty.
  'membership-ending': ['appName', 'endsOn', 'endsLine', 'refundLine'],
  'membership-trial-reminder': ['appName', 'chargeOn', 'amount', 'cancelBy', 'page', 'continuesLine', 'chargeLine', 'previousLine', 'afterLine', 'minimumLine', 'nextLine', 'howLine', 'contactLine'],
  // Whole sentences filled per send (`ukRenewalReminderLines`, `ukCoolingOffLines`, `cancelDecisionLines`, `formEndingLines`, `priceOfferLines`, `priceNoticeLines`).
  'membership-renewal-reminder': ['appName', 'renewOn', 'amount', 'cancelBy', 'page', 'continuesLine', 'chargeLine', 'previousLine', 'afterLine', 'minimumLine', 'nextLine', 'howLine', 'contactLine'],
  'membership-cooling-off': ['appName', 'until', 'page', 'startLine', 'rightLine', 'refundLine', 'howLine', 'contactLine'],
  'membership-cancel-decision': ['appName', 'receivedAt', 'decisionLine', 'endsLine', 'refundLine', 'noteLine'],
  'membership-form-ending': ['appName', 'endsOn', 'receivedAt', 'page', 'endsLine', 'keepLine'],
  'membership-price-offer': ['appName', 'amount', 'previous', 'from', 'page', 'offerLine', 'acceptLine', 'keepLine', 'contactLine'],
  'membership-price-notice': ['appName', 'amount', 'previous', 'from', 'page', 'changeLine', 'howLine', 'contactLine'],
  // The business, the day it is deleted, and the person's own page. Nothing more is ever put here: a name would say who.
  'still-right': ['appName', 'until', 'page'],
  /*
   * `reply` is what the staff member wrote, as they wrote it; `postal` is the
   * sender's postal address, else the business's name. Nothing of the visitor.
   */
  'chat-reply': ['business', 'reply', 'postal'],
  'connect-link': ['business', 'name', 'link', 'days'],
  'account-connected': ['business', 'name', 'provider', 'account'],
  'board-email': ['appName', 'name', 'board', 'sender', 'figures', 'leftOutLine', 'boardUrl'],
  /*
   * `greeting` is a whole sentence (`signUpConfirmLines`' greeting); `phone`
   * is the number masked to its last digits (`+49 ••• 34`), never whole.
   */
  'text-marketing-confirm': ['business', 'greeting', 'phone', 'link', 'days', 'postal'],
  /*
   * `above` is the whole `##- … -##` line in the mail's language; `reply` the
   * agent's words; `code` and `subject` the ticket's; `postal` as above.
   */
  // `agent` is the agent's first name alone; `hours` a whole sentence of the desk's hours, or nothing.
  'desk-reply': ['business', 'reply', 'above', 'code', 'subject', 'postal', 'link', 'agent'],
  'desk-received': ['business', 'above', 'code', 'subject', 'postal', 'link', 'hours'],
  'desk-confirm': ['business', 'code', 'link', 'postal'],
  // One of `chat` and `wrote` holds a word: how the address came.
  'desk-confirm-ask': ['business', 'link', 'postal', 'chat', 'wrote'],
  'desk-link': ['business', 'code', 'link', 'postal'],
  'desk-solved': ['business', 'above', 'code', 'days', 'postal', 'link'],
  // `yes` and `no` are the request's page, each with its answer chosen: the page's button saves it.
  'desk-survey': ['business', 'code', 'yes', 'no', 'postal'],
  'desk-follow-up': ['business', 'above', 'code', 'earlier', 'postal', 'link'],
  // `added` holds a word when the staff added this Cc.
  'desk-cc': ['business', 'agent', 'reply', 'code', 'postal', 'added'],
  // Every figure a whole string in the reader's language; `teams` the lines of a split by team, or nothing.
  'desk-week': ['business', 'from', 'to', 'fromLong', 'toLong', 'created', 'solved', 'met', 'metLine', 'teams', 'ratings', 'postal'],
};

/**
 * The placeholders of a system email that may ride in a link to an outside
 * host somebody ticked (a help page that names the app): names of the
 * business and plain numbers of time, nothing of a person and nothing of this
 * server's (a link, a sign-in code, a document). Every other placeholder, one
 * added later included, is refused in a link to an outside host.
 */
export const BUILTIN_EMAIL_SHAREABLE_VARS: ReadonlySet<string> = new Set(['appName', 'shop', 'business', 'venue', 'kind', 'expiresInMinutes', 'expiresInDays', 'minutes', 'days', 'cancelHours']);

/**
 * What the seed hands ICU as each argument's value: the literal placeholder
 * the renderer will later substitute.
 */
const VAR = {
  appName: '{{appName}}',
  name: '{{name}}',
  email: '{{email}}',
  inviterName: '{{inviterName}}',
  resetUrl: '{{resetUrl}}',
  activationUrl: '{{activationUrl}}',
  currentEmail: '{{currentEmail}}',
  confirmUrl: '{{confirmUrl}}',
  expiresInHours: '{{expiresInHours}}',
  actionUrl: '{{actionUrl}}',
  title: '{{title}}',
  body: '{{body}}',
  expiresInMinutes: '{{expiresInMinutes}}',
  expiresInDays: '{{expiresInDays}}',
  kind: '{{kind}}',
  number: '{{number}}',
  business: '{{business}}',
  documentUrl: '{{documentUrl}}',
  documentFileId: '{{documentFileId}}',
  venue: '{{venue}}',
  code: '{{code}}',
  when: '{{when}}',
  party: '{{party}}',
  manageUrl: '{{manageUrl}}',
  cancelHours: '{{cancelHours}}',
  address: '{{address}}',
  phone: '{{phone}}',
  minutes: '{{minutes}}',
  newEmail: '{{newEmail}}',
  phoneLine: '{{phoneLine}}',
  contactLine: '{{contactLine}}',
  link: '{{link}}',
  surfaceName: '{{surfaceName}}',
  days: '{{days}}',
  provider: '{{provider}}',
  account: '{{account}}',
  revisedLine: '{{revisedLine}}',
  heldLine: '{{heldLine}}',
  giftsLine: '{{giftsLine}}',
  keptLine: '{{keptLine}}',
  stoppedLine: '{{stoppedLine}}',
  shop: '{{shop}}',
  amount: '{{amount}}',
  payUrl: '{{payUrl}}',
  expiresOn: '{{expiresOn}}',
  dueLine: '{{dueLine}}',
  paidOn: '{{paidOn}}',
  method: '{{method}}',
  balanceLine: '{{balanceLine}}',
  greeting: '{{greeting}}',
  purposeLine: '{{purposeLine}}',
  postal: '{{postal}}',
  reply: '{{reply}}',
  board: '{{board}}',
  sender: '{{sender}}',
  figures: '{{figures}}',
  leftOutLine: '{{leftOutLine}}',
  boardUrl: '{{boardUrl}}',
  above: '{{above}}',
  subject: '{{subject}}',
  agent: '{{agent}}',
  hours: '{{hours}}',
  earlier: '{{earlier}}',
  yes: '{{yes}}',
  no: '{{no}}',
  from: '{{from}}',
  to: '{{to}}',
  fromLong: '{{fromLong}}',
  toLong: '{{toLong}}',
  created: '{{created}}',
  solved: '{{solved}}',
  met: '{{met}}',
  metLine: '{{metLine}}',
  teams: '{{teams}}',
  ratings: '{{ratings}}',
  receivedAt: '{{receivedAt}}',
  endsLine: '{{endsLine}}',
  undoLine: '{{undoLine}}',
  kindLine: '{{kindLine}}',
  reasonLine: '{{reasonLine}}',
  planLine: '{{planLine}}',
  wishLine: '{{wishLine}}',
  nameLine: '{{nameLine}}',
  proofLine: '{{proofLine}}',
  endsOn: '{{endsOn}}',
  refundLine: '{{refundLine}}',
  chargeOn: '{{chargeOn}}',
  cancelBy: '{{cancelBy}}',
  page: '{{page}}',
  continuesLine: '{{continuesLine}}',
  chargeLine: '{{chargeLine}}',
  previousLine: '{{previousLine}}',
  afterLine: '{{afterLine}}',
  minimumLine: '{{minimumLine}}',
  nextLine: '{{nextLine}}',
  howLine: '{{howLine}}',
  renewOn: '{{renewOn}}',
  until: '{{until}}',
  startLine: '{{startLine}}',
  rightLine: '{{rightLine}}',
  decisionLine: '{{decisionLine}}',
  noteLine: '{{noteLine}}',
  askedLine: '{{askedLine}}',
  whatLine: '{{whatLine}}',
  ownLink: '{{ownLink}}',
  severalLine: '{{severalLine}}',
  keepsLine: '{{keepsLine}}',
  keepLine: '{{keepLine}}',
  previous: '{{previous}}',
  offerLine: '{{offerLine}}',
  acceptLine: '{{acceptLine}}',
  changeLine: '{{changeLine}}',
} as const;

function heading(text: string): EmailTemplateBlock {
  return { block: 'email.heading', id: 'heading', data: { text, level: 1 } };
}

function paragraph(id: string, text: string): EmailTemplateBlock {
  return { block: 'email.text', id, data: { text } };
}

function button(label: string, url: string): EmailTemplateBlock {
  return { block: 'email.button', id: 'action', data: { label, url } };
}

/**
 * i18next's `t` narrowed to what this module uses. Keys are always string
 * literals at the call sites below — `adminium/no-dynamic-i18n-key` forbids
 * assembling them, and it is right to: a fabricated key is invisible to the
 * extractor and renders as a raw dotted string in someone's inbox.
 */
export type Translate = I18nInstance['t'];

/** The "paste this link" footer, shared by every built-in that has a button. */
function linkFallback(t: Translate, url: string): string {
  return t('email:linkFallback', {
    url,
    defaultValue: 'If the button doesn’t work, paste this link into your browser: {url}',
  });
}

function passwordResetTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'password-reset',
    name: t('email:passwordReset.name', { defaultValue: 'Password reset' }),
    subject: t('email:passwordReset.subject', {
      appName: VAR.appName,
      defaultValue: 'Reset your {appName} password',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:passwordReset.heading', { defaultValue: 'Reset your password' })),
      paragraph(
        'intro',
        t('email:passwordReset.intro', {
          name: VAR.name,
          email: VAR.email,
          defaultValue: 'Hi {name}, we received a request to reset the password for {email}.',
        }),
      ),
      button(t('email:passwordReset.action', { defaultValue: 'Choose a new password' }), VAR.resetUrl),
      // SINGLE-USE AND TIME-LIMITED, both stated. The reset token is stored as
      // a hash and consumed on first use; a recipient who does not know that
      // reads a second click failing as "the email is broken" and asks for
      // another one, which invalidates the link they still have open.
      paragraph(
        'notice',
        t('email:passwordReset.notice', {
          expiresInMinutes: VAR.expiresInMinutes,
          defaultValue:
            'This link works only once and expires in {expiresInMinutes} minutes. If you didn’t ' +
            'ask to reset your password, you can ignore this email — your current password ' +
            'stays active.',
        }),
      ),
    ],
    footer: linkFallback(t, VAR.resetUrl),
  };
}

/**
 * Sent to the NEW address. It names the account asking, because whoever reads
 * it may not be that person: somebody can type another person's address, and
 * this mail is what stops the address moving without them.
 */
function emailChangeConfirmTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'email-change-confirm',
    name: t('email:emailChangeConfirm.name', { defaultValue: 'Confirm a new sign-in address' }),
    subject: t('email:emailChangeConfirm.subject', {
      appName: VAR.appName,
      defaultValue: 'Confirm your new {appName} sign-in address',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:emailChangeConfirm.heading', { defaultValue: 'Confirm your new address' })),
      paragraph(
        'intro',
        t('email:emailChangeConfirm.intro', {
          name: VAR.name,
          appName: VAR.appName,
          currentEmail: VAR.currentEmail,
          email: VAR.email,
          defaultValue: 'Hi {name}, someone signed in to {appName} as {currentEmail} asked to sign in with {email} from now on.',
        }),
      ),
      button(t('email:emailChangeConfirm.action', { defaultValue: 'Confirm this address' }), VAR.confirmUrl),
      paragraph(
        'notice',
        t('email:emailChangeConfirm.notice', {
          expiresInHours: VAR.expiresInHours,
          defaultValue:
            'Open this link while signed in to that account. It works only once and expires in {expiresInHours} hours. ' +
            'If you don’t know this account, ignore this email: nothing changes.',
        }),
      ),
    ],
    footer: linkFallback(t, VAR.confirmUrl),
  };
}

function personLinkConfirmTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'person-link-confirm',
    name: t('email:personLinkConfirm.name', { defaultValue: 'Confirm a staff record is yours' }),
    subject: t('email:personLinkConfirm.subject', {
      appName: VAR.appName,
      defaultValue: 'Confirm your staff record on {appName}',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:personLinkConfirm.heading', { defaultValue: 'Is this you?' })),
      paragraph(
        'intro',
        t('email:personLinkConfirm.intro', {
          name: VAR.name,
          appName: VAR.appName,
          email: VAR.email,
          defaultValue: 'Hi {name}, {appName} has a staff record for you and wants to link it to the account you sign in with as {email}.',
        }),
      ),
      button(t('email:personLinkConfirm.action', { defaultValue: 'Yes, this is me' }), VAR.confirmUrl),
      paragraph(
        'notice',
        t('email:personLinkConfirm.notice', {
          expiresInDays: VAR.expiresInDays,
          defaultValue: 'Open this link while signed in to that account. It works only once and expires in {expiresInDays} days. If this isn’t you, ignore this email: nothing changes.',
        }),
      ),
    ],
    footer: linkFallback(t, VAR.confirmUrl),
  };
}

function userInviteTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'user-invite',
    name: t('email:userInvite.name', { defaultValue: 'Team invitation' }),
    subject: t('email:userInvite.subject', {
      appName: VAR.appName,
      defaultValue: 'You have been invited to {appName}',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:userInvite.heading', { defaultValue: 'You’ve been invited' })),
      paragraph(
        'intro',
        t('email:userInvite.intro', {
          appName: VAR.appName,
          email: VAR.email,
          inviterName: VAR.inviterName,
          defaultValue:
            '{inviterName} invited you to join {appName}. Accept the invitation to set a ' +
            'password for {email} and sign in.',
        }),
      ),
      button(t('email:userInvite.action', { defaultValue: 'Accept the invitation' }), VAR.activationUrl),
      paragraph(
        'notice',
        t('email:userInvite.notice', {
          expiresInDays: VAR.expiresInDays,
          defaultValue:
            'This invitation works only once and expires in {expiresInDays} days. If you weren’t ' +
            'expecting it, you can ignore this email.',
        }),
      ),
    ],
    footer: linkFallback(t, VAR.activationUrl),
  };
}

/**
 * ONE row for every notification kind, not thirty. The notification's own
 * `title`/`body` are the content (see `notifications/notify.ts`), so a per-kind
 * template would be a wall of near-identical rows for an operator to keep in
 * sync — and any kind added later would silently have no email at all.
 */
function notificationTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'notification',
    name: t('email:notification.name', { defaultValue: 'Notification' }),
    subject: VAR.title,
    category: 'transactional',
    blocks: [
      heading(VAR.title),
      // `body` and `actionUrl` are both optional on a notification row; the
      // renderer drops a block whose text resolves to nothing, so an empty one
      // costs an absent paragraph rather than a blank box.
      paragraph('body', VAR.body),
      button(
        t('email:notification.action', { appName: VAR.appName, defaultValue: 'Open {appName}' }),
        VAR.actionUrl,
      ),
    ],
    footer: t('email:notification.footer', {
      appName: VAR.appName,
      defaultValue:
        'You are receiving this because email notifications are on for your {appName} ' +
        'account. You can turn them off in your notification preferences.',
    }),
  };
}


/**
 * The document a mapping drew, on its way to the person it names.
 *
 * ─── THE ATTACHMENT IS THE MESSAGE ─────────────────────────────────────────
 *
 * The bytes travel with it, as a `generated` attachment whose token the send
 * fills with that document's own file id. So one stored row serves every
 * recipient and every document, and nothing here has to know what an invoice
 * is.
 *
 * ─── AND THE BUTTON IS OPTIONAL WITHOUT BEING CONDITIONAL ──────────────────
 *
 * `renderButton` returns null when its url resolves to nothing, so a send that
 * passes no `documentUrl` drops the block rather than drawing a button to
 * nowhere. That matters because most sends have no url to give: a public
 * claim-bound link exists only for a document a customer asked for, and an
 * operator emailing from the record page has nothing the recipient could open.
 */
/**
 * What a `document-ready` email says when the document was sent before.
 *
 * A row drawn again is the same document under the same number, so a second
 * email reads exactly like the first — and somebody holding two invoices
 * numbered INV-1 cannot tell which to pay. The sentence is filled per send
 * (one stored row serves every document), and is nothing for a first copy.
 */
export function documentRevisedLine(t: Translate, revised: boolean): string {
  return revised
    ? t('email:documentReady.revised', { defaultValue: 'This copy replaces the one we sent you earlier under the same number.' })
    : '';
}

function documentReadyTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'document-ready',
    name: t('email:documentReady.name', { defaultValue: 'Document ready' }),
    subject: t('email:documentReady.subject', {
      kind: VAR.kind,
      number: VAR.number,
      business: VAR.business,
      defaultValue: 'Your {kind} {number} from {business}',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:documentReady.heading', { kind: VAR.kind, defaultValue: 'Your {kind} is ready' })),
      paragraph(
        'body',
        t('email:documentReady.body', {
          kind: VAR.kind,
          number: VAR.number,
          business: VAR.business,
          defaultValue: '{business} has drawn {kind} {number} for you. It is attached to this email.',
        }),
      ),
      // Only when this copy replaces one already sent: see `documentRevisedLine`.
      paragraph('revised', VAR.revisedLine),
      button(t('email:documentReady.button', { defaultValue: 'Open it online' }), VAR.documentUrl),
    ],
    // NOT an unsubscribe line: this is a document somebody asked for or is
    // owed, which is the definition of a transactional message. Saying "you
    // can turn these off" would be offering something that is not on offer.
    footer: t('email:documentReady.footer', {
      business: VAR.business,
      defaultValue: 'You are receiving this because {business} drew this document for you.',
    }),
    attachments: [
      /*
       * The label is what an operator sees in the attachments editor, and
       * NOTHING substitutes it — `resolveGeneratedAttachments` reads the token
       * and takes the filename from the file row. A `{{number}}` here would
       * show as those literal braces, forever.
       */
      {
        id: 'document',
        kind: 'generated',
        label: t('email:documentReady.attachment', { defaultValue: 'The document' }),
        token: VAR.documentFileId,
      },
    ],
  };
}

/**
 * A guest's booking: the code to show on arrival, when, for how many, and
 * the way back to change it. Subject and preheader say the essentials so an
 * inbox list alone is enough.
 */
function bookingConfirmationTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'booking-confirmation',
    name: t('email:bookingConfirmation.name', { defaultValue: 'Booking confirmation' }),
    subject: t('email:bookingConfirmation.subject', { venue: VAR.venue, defaultValue: 'Your table at {venue} is booked' }),
    preheader: t('email:bookingConfirmation.preheader', {
      code: VAR.code,
      when: VAR.when,
      party: VAR.party,
      defaultValue: 'Booking {code} · {when} · party of {party}',
    }),
    category: 'transactional',
    blocks: [
      heading(t('email:bookingConfirmation.heading', { defaultValue: 'Your table is booked' })),
      paragraph(
        'intro',
        t('email:bookingConfirmation.intro', {
          venue: VAR.venue,
          defaultValue: 'We’re holding a table for you at {venue}. Show this code when you arrive.',
        }),
      ),
      { block: 'email.box', id: 'code', data: { label: t('email:bookingConfirmation.codeLabel', { defaultValue: 'Booking code' }), value: VAR.code } },
      {
        block: 'email.list',
        id: 'details',
        data: {
          items: [
            t('email:bookingConfirmation.when', { when: VAR.when, defaultValue: 'When: {when}' }),
            t('email:bookingConfirmation.party', { party: VAR.party, defaultValue: 'Party: {party}' }),
            t('email:bookingConfirmation.guest', { name: VAR.name, defaultValue: 'Name: {name}' }),
          ],
        },
      },
      button(t('email:bookingConfirmation.action', { defaultValue: 'Manage your booking' }), VAR.manageUrl),
      paragraph(
        'cancel',
        t('email:bookingConfirmation.cancel', {
          cancelHours: VAR.cancelHours,
          defaultValue: 'You can cancel online up to {cancelHours} hours before.',
        }),
      ),
    ],
    // Transactional, like a receipt: the venue's address and phone, not an
    // unsubscribe line.
    footer: t('email:bookingConfirmation.footer', {
      venue: VAR.venue,
      address: VAR.address,
      phone: VAR.phone,
      defaultValue: '{venue} · {address} · {phone}',
    }),
  };
}

/**
 * The code a patient types back to prove the address is theirs. The code is
 * the whole point, so it leads the subject and sits in its own box.
 */
function signInCodeTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'sign-in-code',
    name: t('email:signInCode.name', { defaultValue: 'Sign-in code' }),
    subject: t('email:signInCode.subject', { code: VAR.code, appName: VAR.appName, defaultValue: '{code} is your {appName} code' }),
    preheader: t('email:signInCode.preheader', { minutes: VAR.minutes, defaultValue: 'It works for {minutes} minutes.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:signInCode.heading', { defaultValue: 'Your code' })),
      paragraph(
        'intro',
        t('email:signInCode.intro', {
          minutes: VAR.minutes,
          defaultValue: 'Type this code to confirm it’s you. It works for {minutes} minutes.',
        }),
      ),
      { block: 'email.box', id: 'code', data: { label: t('email:signInCode.codeLabel', { defaultValue: 'Code' }), value: VAR.code } },
      paragraph(
        'notice',
        t('email:signInCode.notice', {
          defaultValue: 'If you didn’t ask for it, you can ignore this email: nobody can use it without the code.',
        }),
      ),
    ],
    footer: t('email:signInCode.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * The closing sentence of the `email-changed` notice, in the recipient's
 * language, as the two variables the template reads: the number to ring when
 * the practice has one, else "contact us straight away" as before. Exactly
 * one of the two holds a sentence; the other is empty, and the renderer drops
 * a paragraph that fills to nothing.
 *
 * Filled per send rather than seeded into the row because the number is the
 * app's, read from its settings row when the change is made, and one stored
 * row serves every app on the install.
 */
export function emailChangedLines(t: Translate, phone: string | null): { phoneLine: string; contactLine: string } {
  if (phone === null) {
    return { phoneLine: '', contactLine: t('email:emailChanged.notice', { defaultValue: 'If this wasn’t you, contact us straight away.' }) };
  }
  return { phoneLine: t('email:emailChanged.noticePhone', { phone, defaultValue: 'If this wasn’t you, ring us on {phone}.' }), contactLine: '' };
}

/** Sent to the OLD address when a record's address is changed: the one way its owner hears of it. */
function emailChangedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'email-changed',
    name: t('email:emailChanged.name', { defaultValue: 'Email address changed' }),
    subject: t('email:emailChanged.subject', { appName: VAR.appName, defaultValue: 'Your email address at {appName} was changed' }),
    category: 'transactional',
    blocks: [
      heading(t('email:emailChanged.heading', { defaultValue: 'Your email address was changed' })),
      paragraph(
        'intro',
        t('email:emailChanged.intro', {
          name: VAR.name,
          appName: VAR.appName,
          newEmail: VAR.newEmail,
          defaultValue: 'Hi {name}, the email address on your record at {appName} is now {newEmail}.',
        }),
      ),
      // One of the two, never both: see `emailChangedLines`.
      paragraph('notice', VAR.contactLine),
      paragraph('phone', VAR.phoneLine),
    ],
    footer: t('email:emailChanged.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * Sent to the address a guest had when they deleted their details: what went
 * and what stays (their tickets and bookings, which the emails they already
 * have still open), so "delete" never reads as "cancel".
 */
/**
 * What the `details-deleted` notice says about the emails a person already
 * has, as the two variables its template reads — exactly one holds a
 * sentence, and the renderer drops the paragraph that fills to nothing.
 *
 * It is the APP that decides whether a forgotten person's own links stop
 * (`forget.links`), and one stored row serves every app on the install: the
 * notice used to promise "the emails you already have still open them" to
 * somebody whose links had just been stopped, in the same minute the app's
 * own dialog told them the opposite. Neither sentence names tickets or
 * bookings — an app may have neither.
 */
export function detailsDeletedLines(t: Translate, linksStopped: boolean, held: { kept: number; giftsUnreached: boolean } = { kept: 0, giftsUnreached: false }): { heldLine: string; giftsLine: string; keptLine: string; stoppedLine: string } {
  // What was not deleted is said in so many words: a whole sentence each, or nothing, which drops its paragraph.
  const exceptions = {
    heldLine:
      held.kept > 0
        ? t('email:detailsDeleted.held', {
            count: held.kept,
            defaultValue: 'One exception: packs or gift cards that still have a balance keep your name and email until they are used up or expire, so you can still use them. Number kept: {count}.',
          })
        : '',
    giftsLine: held.giftsUnreached
      ? t('email:detailsDeleted.gifts', {
          defaultValue: 'If someone else bought you a gift card, it is not linked to your account, so it still shows the name and email they typed. Ask us if you want those removed.',
        })
      : '',
  };
  if (linksStopped) {
    return {
      ...exceptions,
      keptLine: '',
      stoppedLine: t('email:detailsDeleted.stopped', {
        defaultValue: 'The links in the emails you already have no longer work. You won’t hear from us again unless you come back.',
      }),
    };
  }
  return {
    ...exceptions,
    keptLine: t('email:detailsDeleted.kept', {
      defaultValue: 'What you already have with us stays valid, and the emails you already have still open it. You won’t hear from us again unless you come back.',
    }),
    stoppedLine: '',
  };
}

function detailsDeletedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'details-deleted',
    name: t('email:detailsDeleted.name', { defaultValue: 'Details deleted' }),
    subject: t('email:detailsDeleted.subject', { appName: VAR.appName, defaultValue: 'Your details at {appName} were deleted' }),
    category: 'transactional',
    blocks: [
      heading(t('email:detailsDeleted.heading', { defaultValue: 'Your details were deleted' })),
      paragraph(
        'intro',
        t('email:detailsDeleted.intro', {
          name: VAR.name,
          appName: VAR.appName,
          defaultValue: 'Hi {name}, as you asked, the details {appName} kept about you are deleted, and you are signed out everywhere.',
        }),
      ),
      // What was not deleted, right after the sentence that says the rest was.
      paragraph('held', VAR.heldLine),
      paragraph('gifts', VAR.giftsLine),
      // One of the two, never both: see `detailsDeletedLines`.
      paragraph('kept', VAR.keptLine),
      paragraph('stopped', VAR.stoppedLine),
    ],
    footer: t('email:detailsDeleted.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * A sign-in link: the button is the whole point, the code is for the person
 * reading on one device and signing in on another. The link opens a page
 * that asks them to continue — a mail scanner that follows it signs nobody in.
 */
function signInLinkTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'sign-in-link',
    name: t('email:signInLink.name', { defaultValue: 'Sign-in link' }),
    subject: t('email:signInLink.subject', { appName: VAR.appName, defaultValue: 'Your sign-in link for {appName}' }),
    preheader: t('email:signInLink.preheader', { minutes: VAR.minutes, defaultValue: 'It works once, for {minutes} minutes.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:signInLink.heading', { appName: VAR.appName, defaultValue: 'Sign in to {appName}' })),
      paragraph(
        'intro',
        t('email:signInLink.intro', {
          minutes: VAR.minutes,
          defaultValue: 'Press the button to sign in. The link works once, for {minutes} minutes.',
        }),
      ),
      button(t('email:signInLink.action', { defaultValue: 'Sign in' }), VAR.link),
      paragraph('other-device', t('email:signInLink.codeIntro', { defaultValue: 'Signing in on another device? Type this code there instead.' })),
      { block: 'email.box', id: 'code', data: { label: t('email:signInLink.codeLabel', { defaultValue: 'Code' }), value: VAR.code } },
      paragraph(
        'notice',
        t('email:signInLink.notice', {
          defaultValue: 'If you didn’t ask for it, you can ignore this email: nobody can sign in without it.',
        }),
      ),
    ],
    footer: t('email:signInLink.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * An invitation to a customer surface open to a group: the button signs the
 * person in on that surface's own domain, as a sign-in link does, and makes
 * their customer record there when the shop has none yet.
 */
function surfaceInviteTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'surface-invite',
    name: t('email:surfaceInvite.name', { defaultValue: 'Invitation to a shop' }),
    subject: t('email:surfaceInvite.subject', { surfaceName: VAR.surfaceName, defaultValue: 'You’re invited to {surfaceName}' }),
    preheader: t('email:surfaceInvite.preheader', { days: VAR.days, defaultValue: 'The link works once, for {days} days.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:surfaceInvite.heading', { surfaceName: VAR.surfaceName, defaultValue: 'You’re invited to {surfaceName}' })),
      paragraph(
        'intro',
        t('email:surfaceInvite.intro', {
          appName: VAR.appName,
          days: VAR.days,
          defaultValue: '{appName} has opened this shop to you. Press the button to sign in. The link works once, for {days} days.',
        }),
      ),
      button(t('email:surfaceInvite.action', { defaultValue: 'Open the shop' }), VAR.link),
      paragraph('notice', t('email:surfaceInvite.notice', { defaultValue: 'If you weren’t expecting this, you can ignore this email.' })),
    ],
    footer: t('email:surfaceInvite.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/** A child's own sign-in: who asked for it, and what stays the guardian's. */
export function childLoginLines(t: Translate, input: { by: string | null; child: string | null }): { askedLine: string; keepsLine: string } {
  const { by, child } = input;
  return {
    askedLine:
      child !== null
        ? by === null
          ? t('email:childLogin.askedForNoName', { child, defaultValue: 'A parent or guardian would like {child} to have their own sign-in.' })
          : t('email:childLogin.askedFor', { by, child, defaultValue: '{by} would like {child} to have their own sign-in.' })
        : by === null
        ? t('email:childLogin.askedNoName', { defaultValue: 'Your parent or guardian would like you to have your own sign-in.' })
        : t('email:childLogin.asked', { by, defaultValue: '{by} would like you to have your own sign-in.' }),
    keepsLine: t('email:childLogin.keeps', { defaultValue: 'Your parent or guardian still sees what is yours there, and pays for it.' }),
  };
}

/** What the guardians of a child are told of a sign-in asked for: whose, and which address, half hidden. */
export function childLoginAskedLines(t: Translate, input: { child: string | null; address: string }): { whatLine: string } {
  return {
    whatLine:
      input.child === null
        ? t('email:childLoginAsked.whatNoName', { address: input.address, defaultValue: 'Somebody signed in as a parent or guardian asked for a sign-in for your child, with the address {address}.' })
        : t('email:childLoginAsked.what', { child: input.child, address: input.address, defaultValue: 'Somebody signed in as a parent or guardian asked for a sign-in for {child}, with the address {address}.' }),
  };
}

/** The block of `child-login-again` that lists them. */
export const CHILD_LOGINS_BLOCK = 'waiting';

/** Every invitation that waits, a row each: who asks for whom, and where there are several the asker's address, half hidden, since anybody may take a name. */
export function childLoginAgainLines(t: Translate, waiting: readonly { by: string | null; child: string | null; from: string | null; link: string }[]): { severalLine: string; rows: Record<string, string>[] } {
  const several = waiting.length > 1;
  return {
    severalLine: several ? t('email:childLoginAgain.several', { defaultValue: 'More than one person asked for a sign-in for this address. Say yes only to the one you know. Not sure? Ask your parent or guardian first.' }) : '',
    rows: waiting.map((one) => ({
      'row.asked': childLoginLines(t, one).askedLine,
      'row.from': several ? (one.from ?? '') : '',
      '@link': one.link,
      '@action': t('email:childLogin.action', { defaultValue: 'Yes, sign me in' }),
    })),
  };
}

function childLoginAgainTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'child-login-again',
    name: t('email:childLoginAgain.name', { defaultValue: 'A child’s own sign-in, sent again' }),
    subject: t('email:childLoginAgain.subject', { appName: VAR.appName, defaultValue: 'Signing in at {appName}' }),
    preheader: t('email:childLoginAgain.preheader', { defaultValue: 'A sign-in is waiting for you.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:childLoginAgain.heading', { defaultValue: 'A sign-in is waiting for you' })),
      paragraph('why', t('email:childLoginAgain.why', { appName: VAR.appName, defaultValue: 'Somebody asked to sign in at {appName} with this email address.' })),
      paragraph('several', VAR.severalLine),
      { block: 'email.rows', id: CHILD_LOGINS_BLOCK, data: { row: { title: '{{row.asked}}', meta: '{{row.from}}' } } },
      paragraph('own', t('email:childLoginAgain.own', { defaultValue: 'You don’t know them, or want an account of your own? Then make one. What is waiting ends with it.' })),
      buttonAs('own-action', t('email:childLoginAgain.ownAction', { defaultValue: 'Make my own account' }), VAR.ownLink),
      paragraph('notice', t('email:childLoginAgain.notice', { defaultValue: 'Each link works once. Wasn’t it you who asked? Ignore this email, and nothing changes.' })),
    ],
    footer: t('email:childLoginAgain.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function childLoginAskedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'child-login-asked',
    name: t('email:childLoginAsked.name', { defaultValue: 'A sign-in asked for a child, to the guardians' }),
    subject: t('email:childLoginAsked.subject', { appName: VAR.appName, defaultValue: 'A sign-in was asked for your child at {appName}' }),
    preheader: t('email:childLoginAsked.preheader', { defaultValue: 'You can take it back until it is used.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:childLoginAsked.heading', { defaultValue: 'A sign-in was asked for your child' })),
      paragraph('what', VAR.whatLine),
      paragraph('means', t('email:childLoginAsked.means', { defaultValue: 'Whoever reads mail there can sign in as your child, and sees what is theirs. If you know about it, there is nothing to do.' })),
      paragraph('back', t('email:childLoginAsked.back', { days: VAR.days, defaultValue: 'If not, sign in and take it back on your family page. You can until it is used, for {days} days at most.' })),
      paragraph('none', t('email:childLoginAsked.none', { defaultValue: 'No email has come to that address? It may have been used here before. Then get in touch with us, and we will put it right.' })),
      button(t('email:childLoginAsked.action', { appName: VAR.appName, defaultValue: 'Open {appName}' }), VAR.link),
      paragraph('used', t('email:childLoginAsked.used', { defaultValue: 'Used already? Then get in touch with us, and we will put it right.' })),
    ],
    footer: t('email:childLoginAsked.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function childLoginTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'child-login',
    name: t('email:childLogin.name', { defaultValue: 'A child’s own sign-in' }),
    subject: t('email:childLogin.subject', { appName: VAR.appName, defaultValue: 'Your own sign-in at {appName}' }),
    preheader: t('email:childLogin.preheader', { days: VAR.days, defaultValue: 'The link works once, for {days} days.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:childLogin.heading', { appName: VAR.appName, defaultValue: 'Your own sign-in at {appName}' })),
      paragraph('asked', VAR.askedLine),
      paragraph('how', t('email:childLogin.how', { defaultValue: 'Press the button to say yes. From then on you sign in with this email address.' })),
      paragraph('keeps', VAR.keepsLine),
      button(t('email:childLogin.action', { defaultValue: 'Yes, sign me in' }), VAR.link),
      paragraph('own', t('email:childLoginAgain.own', { defaultValue: 'You don’t know them, or want an account of your own? Then make one. What is waiting ends with it.' })),
      buttonAs('own-action', t('email:childLoginAgain.ownAction', { defaultValue: 'Make my own account' }), VAR.ownLink),
      paragraph('notice', t('email:childLogin.notice', { days: VAR.days, defaultValue: 'The link works once, for {days} days. Don’t know what this is? Ignore this email, and nothing changes.' })),
    ],
    footer: t('email:childLogin.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * The sentences the two payment emails fill per send, in the recipient's
 * language: each is a whole sentence or nothing, and the renderer drops a
 * paragraph that fills to nothing. `due` and `left` arrive already written
 * out (a date, an amount); `contact` is the shop's address and/or phone.
 */
export function paymentEmailLines(
  t: Translate,
  input: { due?: string | null; left?: string | null; number: string; contact: string | null },
): { dueLine: string; balanceLine: string; contactLine: string } {
  return {
    dueLine: input.due === null || input.due === undefined || input.due === '' ? '' : t('email:paymentLink.due', { date: input.due, defaultValue: 'It is due on {date}.' }),
    balanceLine:
      input.left === null || input.left === undefined || input.left === ''
        ? ''
        : t('email:paymentReceipt.balance', { amount: input.left, number: input.number, defaultValue: '{amount} is still due on {number}.' }),
    contactLine: input.contact === null || input.contact === '' ? '' : t('email:paymentLink.contact', { contact: input.contact, defaultValue: 'Questions? Write to {contact}.' }),
  };
}

/**
 * A pay link on its way to a shop's customer. The shop's name heads it (the
 * brand), the number and the amount due say what it is for, and the button
 * opens the pay page. Nothing about the customer is in it but the address it
 * goes to: the same link may be forwarded.
 */
function paymentLinkTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'payment-link',
    name: t('email:paymentLink.name', { defaultValue: 'Pay link' }),
    subject: t('email:paymentLink.subject', { number: VAR.number, shop: VAR.shop, defaultValue: 'Your pay link for {number} from {shop}' }),
    preheader: t('email:paymentLink.preheader', { amount: VAR.amount, defaultValue: '{amount} to pay online.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:paymentLink.heading', { number: VAR.number, defaultValue: 'Pay {number} online' })),
      paragraph('intro', t('email:paymentLink.intro', { shop: VAR.shop, number: VAR.number, defaultValue: '{shop} sent you a link to pay {number} online.' })),
      { block: 'email.box', id: 'amount', data: { label: t('email:paymentLink.amountLabel', { defaultValue: 'Amount due' }), value: VAR.amount } },
      // Only when the record says when it is due: see `paymentEmailLines`.
      paragraph('due', VAR.dueLine),
      button(t('email:paymentLink.action', { defaultValue: 'Open the pay page' }), VAR.payUrl),
      paragraph(
        'notice',
        t('email:paymentLink.notice', {
          shop: VAR.shop,
          expiresOn: VAR.expiresOn,
          defaultValue: 'You pay on a secure page; {shop} never sees your card. The link works until {expiresOn}.',
        }),
      ),
      paragraph('contact', VAR.contactLine),
    ],
    footer: linkFallback(t, VAR.payUrl),
  };
}

/**
 * The receipt for a payment the pay page took: sent once, when the payment
 * is written down. Transactional, like the booking confirmation: the shop's
 * name in the footer, never an unsubscribe line.
 */
function paymentReceiptTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'payment-receipt',
    name: t('email:paymentReceipt.name', { defaultValue: 'Payment receipt' }),
    subject: t('email:paymentReceipt.subject', { number: VAR.number, shop: VAR.shop, defaultValue: 'Receipt for {number} from {shop}' }),
    preheader: t('email:paymentReceipt.preheader', { amount: VAR.amount, paidOn: VAR.paidOn, defaultValue: '{amount} paid on {paidOn}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:paymentReceipt.heading', { defaultValue: 'Thank you for your payment' })),
      paragraph('intro', t('email:paymentReceipt.intro', { shop: VAR.shop, number: VAR.number, defaultValue: '{shop} received your payment for {number}.' })),
      { block: 'email.box', id: 'amount', data: { label: t('email:paymentReceipt.amountLabel', { defaultValue: 'Amount paid' }), value: VAR.amount } },
      {
        block: 'email.list',
        id: 'details',
        data: {
          items: [
            t('email:paymentReceipt.paidOn', { paidOn: VAR.paidOn, defaultValue: 'Paid on: {paidOn}' }),
            t('email:paymentReceipt.method', { method: VAR.method, defaultValue: 'Paid with: {method}' }),
          ],
        },
      },
      // Only when part is still due: see `paymentEmailLines`.
      paragraph('balance', VAR.balanceLine),
      paragraph('notice', t('email:paymentReceipt.notice', { defaultValue: 'Keep this email for your records.' })),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:paymentReceipt.footer', { shop: VAR.shop, defaultValue: '{shop}' }),
  };
}

/**
 * The two sentences a cancellation's receipt fills per send: when the
 * membership ends and how to keep it (`final`: that it cannot be kept, ended
 * at its payment service already; `over`: it has ended, and neither), or, for a form that matched no
 * membership by itself, that someone will look at it (and no second line).
 */
export function cancelReceivedLines(
  t: Translate,
  input: { endsOn: string | null; final?: boolean; over?: boolean; refund?: string | null; owed?: string | null; bank?: string | null; kind?: 'ordinary' | 'extraordinary'; reason?: string | null; name?: string; plan?: string | null; wished?: string | null },
): { endsLine: string; undoLine: string; kindLine: string; reasonLine: string; planLine: string; wishLine: string; nameLine: string; proofLine: string } {
  const serious = input.kind === 'extraordinary';
  const declared = {
    kindLine: serious
      ? t('email:membershipCancelReceived.kindExtraordinary', { defaultValue: 'Type: extraordinary cancellation for a serious reason' })
      : t('email:membershipCancelReceived.kindOrdinary', { defaultValue: 'Type: ordinary cancellation' }),
    reasonLine: serious && input.reason != null && input.reason !== '' ? t('email:membershipCancelReceived.reason', { reason: input.reason, defaultValue: 'Reason: {reason}' }) : '',
    planLine: input.plan == null || input.plan === '' ? '' : t('email:membershipCancelReceived.plan', { plan: input.plan, defaultValue: 'Membership: {plan}' }),
    wishLine:
      input.wished == null
        ? t('email:membershipCancelReceived.wishEarliest', { defaultValue: 'End asked for: the earliest possible date' })
        : t('email:membershipCancelReceived.wishOn', { day: input.wished, defaultValue: 'End asked for: {day}' }),
    nameLine: input.name === undefined || input.name === '' ? '' : t('email:membershipCancelReceived.nameLine', { name: input.name, defaultValue: 'Name: {name}' }),
    // No certificate by e-mail: a doctor's note in a mailbox is health data outside any deletion.
    proofLine: !serious
      ? ''
      : t('email:membershipCancelReceived.proof', { defaultValue: 'We decide on the serious reason and write to you. Please do not send a doctor’s note or name an illness by e-mail: if we need proof, we tell you how to send it.' }),
  };
  if (input.endsOn === null) {
    return { ...declared, endsLine: t('email:membershipCancelReceived.look', { defaultValue: 'We could not match it to a membership at once. Someone will look at it and write to you.' }), undoLine: '' };
  }
  // What is paid for after an end by notice goes back on that day: said with the end, in the notice's own words.
  // (A serious reason may end it sooner: the owner's decision names the sum then.)
  const back = refundLineOf(t, input.refund ?? null, input.owed ?? null, input.bank ?? null).replace(/^(?=.)/, ' ');
  return {
    ...declared,
    endsLine: serious
      ? t('email:membershipCancelReceived.endsLatest', { endsOn: input.endsOn, defaultValue: 'Your membership ends on {endsOn} at the latest. Until then it stays as it is.' })
      : `${t('email:membershipCancelReceived.ends', { endsOn: input.endsOn, defaultValue: 'Your membership ends on {endsOn}. Until then it stays as it is.' })}${back}`,
    undoLine: input.over === true
      ? ''
      : input.final === true
      ? t('email:membershipCancelReceived.undoNot', { defaultValue: 'It has ended at the payment service and cannot be taken back. Did you not send this, or have you changed your mind? Write to us, or join again once it has ended.' })
      : t('email:membershipCancelReceived.undo', { defaultValue: 'Did you not send this, or have you changed your mind? Sign in before then and keep your membership.' }),
  };
}

/** What an ended membership gives back: a refund on its way, one the payment service did not make, which is owed, and one that waits for the bank to decide a dispute, whose day nobody knows. */
function refundLineOf(t: Translate, refund: string | null, owed: string | null, bank: string | null): string {
  return [
    refund === null ? '' : t('email:membershipEnding.refund', { refund, defaultValue: 'We refund {refund} to you, to the way you paid.' }),
    owed === null ? '' : t('email:membershipEnding.refundOwed', { refund: owed, defaultValue: 'We owe you a refund of {refund}. It could not be paid out yet: we make sure that you get it.' }),
    bank === null ? '' : t('email:membershipEnding.refundBank', { refund: bank, defaultValue: 'Your payment is disputed at your bank. Your refund of {refund} waits for the bank’s decision: if the bank does not give you the money back, we do.' }),
  ]
    .filter((line) => line !== '')
    .join(' ');
}

/** The end-of-contract notice's sentences (s.261 DMCCA): the end, and a refund when there is one. */
export function ukEndingLines(t: Translate, input: { endsOn: string; refund: string | null; owed: string | null; bank?: string | null; nothing?: boolean; withdrew?: boolean }): { endsOn: string; endsLine: string; refundLine: string } {
  return {
    endsOn: input.endsOn,
    endsLine:
      input.withdrew === true
        ? t('email:membershipEnding.withdrew', { endsOn: input.endsOn, defaultValue: 'We have received your withdrawal. Your membership had already ended, on {endsOn}.' })
        : t('email:membershipEnding.ends', { endsOn: input.endsOn, defaultValue: 'Your membership has been cancelled. It ends on {endsOn}, and nothing more is charged after that.' }),
    refundLine: input.nothing === true ? t('email:membershipEnding.refundNothing', { defaultValue: 'Nothing more is refunded to you.' }) : refundLineOf(t, input.refund, input.owed, input.bank ?? null),
  };
}

/** The ending mail sent again, for a sum that changed: what is given back now, or that nothing is left to give. */
export function noticeSumLines(t: Translate, input: { endsOn: string; refund: string | null }): { endsOn: string; endsLine: string; refundLine: string } {
  return {
    ...ukEndingLines(t, { endsOn: input.endsOn, refund: null, owed: null }),
    refundLine:
      input.refund === null
        ? t('email:membershipEnding.refundNone', { defaultValue: 'The refund we told you about has changed: your payment was refunded in the meantime, so nothing more is refunded on that day.' })
        : t('email:membershipEnding.refundChanged', { refund: input.refund, defaultValue: 'The refund we told you about has changed, because part of your payment was refunded in the meantime. On that day we refund {refund} to you, to the way you paid.' }),
  };
}

/** A plan's period said as "every …", in the member's language. */
function everyText(t: Translate, period: string, count: number): string {
  const n = String(count);
  switch (period) {
    case 'day':
      return count === 1 ? t('email:membershipTrialReminder.everyDay', { defaultValue: 'every day' }) : t('email:membershipTrialReminder.everyDays', { n, defaultValue: 'every {n} days' });
    case 'week':
      return count === 1 ? t('email:membershipTrialReminder.everyWeek', { defaultValue: 'every week' }) : t('email:membershipTrialReminder.everyWeeks', { n, defaultValue: 'every {n} weeks' });
    case 'year':
      return count === 1 ? t('email:membershipTrialReminder.everyYear', { defaultValue: 'every year' }) : t('email:membershipTrialReminder.everyYears', { n, defaultValue: 'every {n} years' });
    default:
      return count === 1 ? t('email:membershipTrialReminder.everyMonth', { defaultValue: 'every month' }) : t('email:membershipTrialReminder.everyMonths', { n, defaultValue: 'every {n} months' });
  }
}

/**
 * The reminder before a trial's first charge (s.258(3) and Sch 23
 * Pt 3 DMCCA): that it continues unless ended; the date and amount of the
 * first payment; the previous amount (nothing) and so the increase; what is
 * paid after it and how often; the minimum paid by doing nothing; the next
 * payment's date; how to end it and by when.
 */
export function ukTrialReminderLines(
  t: Translate,
  input: { chargeOn: string; amount: string; each: string; period: string; periods: number; minimum: string; nextOn: string | null; cancelBy: string; page: string; reply: boolean; phone: string | null },
): Record<'chargeOn' | 'amount' | 'cancelBy' | 'page' | 'continuesLine' | 'chargeLine' | 'previousLine' | 'afterLine' | 'minimumLine' | 'nextLine' | 'howLine' | 'contactLine', string> {
  return {
    chargeOn: input.chargeOn,
    amount: input.amount,
    cancelBy: input.cancelBy,
    page: input.page,
    continuesLine: t('email:membershipTrialReminder.continues', { defaultValue: 'Your free trial is ending. Your membership continues as a paid membership unless you end it.' }),
    chargeLine: t('email:membershipTrialReminder.charge', { chargeOn: input.chargeOn, amount: input.amount, defaultValue: 'On {chargeOn} you will be charged {amount}.' }),
    previousLine: t('email:membershipTrialReminder.previous', { amount: input.amount, defaultValue: 'You have paid nothing so far: this is {amount} more than before.' }),
    afterLine: t('email:membershipTrialReminder.after', { each: input.each, every: everyText(t, input.period, input.periods), defaultValue: 'After that you pay {each} {every} until you end it.' }),
    minimumLine: t('email:membershipTrialReminder.minimum', { minimum: input.minimum, defaultValue: 'If you do nothing, you will pay at least {minimum}.' }),
    nextLine: input.nextOn === null ? '' : t('email:membershipTrialReminder.next', { nextOn: input.nextOn, defaultValue: 'The payment after that is on {nextOn}.' }),
    howLine:
      input.page === ''
        ? t('email:membershipTrialReminder.howReply', { cancelBy: input.cancelBy, defaultValue: 'To end it, cancel by {cancelBy} in your account with us.' })
        : t('email:membershipTrialReminder.how', { cancelBy: input.cancelBy, page: input.page, defaultValue: 'To end it, cancel by {cancelBy} on {page}.' }),
    // The business's contact details (Sch 23 para 39): where a reply goes, else its phone.
    contactLine: input.reply
      ? t('email:membershipTrialReminder.contactReply', { defaultValue: 'You can also reply to this email to end it.' })
      : input.phone === null
        ? ''
        : t('email:membershipTrialReminder.contactPhone', { phone: input.phone, defaultValue: 'You can also call us on {phone} to end it.' }),
  };
}

/** How a member ends it, and the business's contact details (Sch 23 para 39): the lines every UK notice ends with. */
function endItLines(t: Translate, input: { cancelBy: string; page: string; reply: boolean; phone: string | null }): { howLine: string; contactLine: string } {
  return {
    howLine:
      input.page === ''
        ? t('email:membershipTrialReminder.howReply', { cancelBy: input.cancelBy, defaultValue: 'To end it, cancel by {cancelBy} in your account with us.' })
        : t('email:membershipTrialReminder.how', { cancelBy: input.cancelBy, page: input.page, defaultValue: 'To end it, cancel by {cancelBy} on {page}.' }),
    contactLine: input.reply
      ? t('email:membershipTrialReminder.contactReply', { defaultValue: 'You can also reply to this email to end it.' })
      : input.phone === null
        ? ''
        : t('email:membershipTrialReminder.contactPhone', { phone: input.phone, defaultValue: 'You can also call us on {phone} to end it.' }),
  };
}

/**
 * The reminder before a renewal the UK rules name (s.258 and Sch 23 Pt 3
 * DMCCA): that it renews unless ended; the renewal's date and amount; the
 * previous amount and any increase; what is paid after it and how often; the
 * minimum paid by doing nothing; the next payment's date; how to end it and
 * by when.
 */
export function ukRenewalReminderLines(
  t: Translate,
  input: { renewOn: string; amount: string; previous: string; difference: string | null; lower: boolean; each: string; period: string; periods: number; minimum: string; nextOn: string | null; cancelBy: string; page: string; reply: boolean; phone: string | null },
): Record<'renewOn' | 'amount' | 'cancelBy' | 'page' | 'continuesLine' | 'chargeLine' | 'previousLine' | 'afterLine' | 'minimumLine' | 'nextLine' | 'howLine' | 'contactLine', string> {
  return {
    renewOn: input.renewOn,
    amount: input.amount,
    cancelBy: input.cancelBy,
    page: input.page,
    continuesLine: t('email:membershipRenewalReminder.continues', { defaultValue: 'Your membership renews automatically unless you end it.' }),
    chargeLine: t('email:membershipRenewalReminder.charge', { renewOn: input.renewOn, amount: input.amount, defaultValue: 'On {renewOn} you will be charged {amount}.' }),
    previousLine:
      input.difference !== null
        ? t('email:membershipRenewalReminder.previousMore', { previous: input.previous, difference: input.difference, defaultValue: 'Your last payment was {previous}: this one is {difference} more.' })
        : input.lower
          ? t('email:membershipRenewalReminder.previousLess', { previous: input.previous, defaultValue: 'Your last payment was {previous}.' })
          : t('email:membershipRenewalReminder.previousSame', { previous: input.previous, defaultValue: 'Your last payment was {previous}, the same as this one.' }),
    afterLine: t('email:membershipTrialReminder.after', { each: input.each, every: everyText(t, input.period, input.periods), defaultValue: 'After that you pay {each} {every} until you end it.' }),
    minimumLine: t('email:membershipRenewalReminder.minimum', { minimum: input.minimum, defaultValue: 'If you do nothing, you will pay at least {minimum} from this renewal on.' }),
    nextLine: input.nextOn === null ? '' : t('email:membershipTrialReminder.next', { nextOn: input.nextOn, defaultValue: 'The payment after that is on {nextOn}.' }),
    ...endItLines(t, input),
  };
}

/**
 * The renewal cooling-off notice (s.265 and reg 36 DMCCA): on the first day
 * after a yearly renewal or a trial's first charge, apart from anything else:
 * the right to cancel for 14 days, until when, and what comes back.
 */
export function ukCoolingOffLines(
  t: Translate,
  input: { startedOn: string; until: string; afterTrial: boolean; page: string; reply: boolean; phone: string | null },
): Record<'until' | 'page' | 'startLine' | 'rightLine' | 'refundLine' | 'howLine' | 'contactLine', string> {
  return {
    until: input.until,
    page: input.page,
    startLine: input.afterTrial
      ? t('email:membershipCoolingOff.startTrial', { startedOn: input.startedOn, defaultValue: 'Your free trial ended and your paid membership started on {startedOn}.' })
      : t('email:membershipCoolingOff.startRenewal', { startedOn: input.startedOn, defaultValue: 'Your membership renewed on {startedOn}.' }),
    rightLine: t('email:membershipCoolingOff.right', { until: input.until, defaultValue: 'You have 14 days to change your mind and cancel it: until {until}.' }),
    refundLine: t('email:membershipCoolingOff.refund', { defaultValue: 'If you do, we give back what you paid for the days after you cancel.' }),
    howLine:
      input.page === ''
        ? t('email:membershipCoolingOff.howAccount', { until: input.until, defaultValue: 'To cancel, choose Withdraw in your account with us by {until}.' })
        : t('email:membershipCoolingOff.how', { until: input.until, page: input.page, defaultValue: 'To cancel, choose Withdraw on {page} by {until}.' }),
    contactLine: endItLines(t, { cancelBy: input.until, page: input.page, reply: input.reply, phone: input.phone }).contactLine,
  };
}

/** The owner's decision on a cancellation for a serious reason: accepted with its end and any refund, or refused with why and the ordinary end. */
export function cancelDecisionLines(
  t: Translate,
  input: { accepted: boolean; receivedAt: string; endsOn: string | null; endedNow: boolean; refund: string | null; owed: string | null; bank?: string | null; then?: string | null; note: string | null },
): Record<'receivedAt' | 'decisionLine' | 'endsLine' | 'refundLine' | 'noteLine', string> {
  if (input.accepted) {
    return {
      receivedAt: input.receivedAt,
      decisionLine: t('email:membershipCancelDecision.accepted', { receivedAt: input.receivedAt, defaultValue: 'We accept the serious reason you gave when you cancelled on {receivedAt}.' }),
      endsLine:
        input.endsOn === null
          ? ''
          : input.endedNow
            ? t('email:membershipCancelDecision.endedNow', { endsOn: input.endsOn, defaultValue: 'Your membership has ended today, {endsOn}. Nothing more is charged.' })
            : t('email:membershipCancelDecision.endsOn', { endsOn: input.endsOn, defaultValue: 'Your membership ends on {endsOn}. Nothing more is charged after that.' }),
      // For a later day it is given on that day, and what it comes to then is not known yet.
      refundLine:
        input.then == null
          ? refundLineOf(t, input.refund, input.owed, input.bank ?? null)
          : t('email:membershipCancelDecision.refundThen', { refund: input.then, defaultValue: 'On that day we refund {refund} to you, to the way you paid.' }),
      noteLine: '',
    };
  }
  return {
    receivedAt: input.receivedAt,
    decisionLine: t('email:membershipCancelDecision.refused', { receivedAt: input.receivedAt, defaultValue: 'We could not accept the serious reason you gave when you cancelled on {receivedAt}.' }),
    endsLine:
      input.endsOn === null
        ? ''
        : t('email:membershipCancelDecision.ordinary', { endsOn: input.endsOn, defaultValue: 'Your cancellation stands as an ordinary one: your membership ends on {endsOn}.' }),
    refundLine: '',
    noteLine: input.note === null || input.note === '' ? '' : t('email:membershipCancelDecision.note', { note: input.note, defaultValue: 'Why: {note}' }),
  };
}

/** Three days before a membership cancelled through the cancel page ends: when, why, and that signing in keeps it. */
export function formEndingLines(t: Translate, input: { endsOn: string; receivedAt: string; page: string; final?: boolean }): Record<'endsOn' | 'receivedAt' | 'page' | 'endsLine' | 'keepLine', string> {
  return {
    endsOn: input.endsOn,
    receivedAt: input.receivedAt,
    page: input.page,
    endsLine: t('email:membershipFormEnding.ends', { endsOn: input.endsOn, receivedAt: input.receivedAt, defaultValue: 'Your membership ends on {endsOn} because of a cancellation we received on {receivedAt}.' }),
    keepLine: input.final === true
      ? t('email:membershipFormEnding.keepNot', { defaultValue: 'Not you? It has ended at the payment service and cannot be taken back. Write to us, or join again once it has ended.' })
      : input.page === ''
        ? t('email:membershipFormEnding.keepAccount', { defaultValue: 'Not you? Sign in to your account with us before then to keep it.' })
        : t('email:membershipFormEnding.keep', { page: input.page, defaultValue: 'Not you? Sign in on {page} before then to keep it.' }),
  };
}

/** A dearer price offered, which changes only with the member's yes. */
export function priceOfferLines(
  t: Translate,
  input: { amount: string; previous: string; from: string; page: string; reply: boolean; phone: string | null },
): Record<'amount' | 'previous' | 'from' | 'page' | 'offerLine' | 'acceptLine' | 'keepLine' | 'contactLine', string> {
  return {
    amount: input.amount,
    previous: input.previous,
    from: input.from,
    page: input.page,
    offerLine: t('email:membershipPriceOffer.offer', { previous: input.previous, amount: input.amount, from: input.from, defaultValue: 'We would like to change the price of your membership from {previous} to {amount}, charged from {from}.' }),
    acceptLine:
      input.page === ''
        ? t('email:membershipPriceOffer.acceptAccount', { defaultValue: 'The price changes only if you agree. To agree, sign in to your account with us and accept the new price.' })
        : t('email:membershipPriceOffer.accept', { page: input.page, defaultValue: 'The price changes only if you agree. To agree, sign in on {page} and accept the new price.' }),
    keepLine: t('email:membershipPriceOffer.keep', { previous: input.previous, defaultValue: 'If you do not agree, you go on paying {previous}.' }),
    contactLine: input.reply ? t('email:membershipPriceOffer.contactReply', { defaultValue: 'Questions? Reply to this email.' }) : '',
  };
}

/** The second notice of a new price, 7 to 30 days before it is charged, with how to cancel first. */
export function priceNoticeLines(
  t: Translate,
  input: { amount: string; previous: string; from: string; cancelBy: string; page: string; reply: boolean; phone: string | null },
): Record<'amount' | 'previous' | 'from' | 'page' | 'changeLine' | 'howLine' | 'contactLine', string> {
  return {
    amount: input.amount,
    previous: input.previous,
    from: input.from,
    page: input.page,
    changeLine: t('email:membershipPriceNotice.change', { previous: input.previous, amount: input.amount, from: input.from, defaultValue: 'The price of your membership changes from {previous} to {amount}, charged from {from}.' }),
    ...endItLines(t, { cancelBy: input.cancelBy, page: input.page, reply: input.reply, phone: input.phone }),
  };
}

function membershipRenewalReminderTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-renewal-reminder',
    name: t('email:membershipRenewalReminder.name', { defaultValue: 'Renewal reminder' }),
    subject: t('email:membershipRenewalReminder.subject', { renewOn: VAR.renewOn, appName: VAR.appName, defaultValue: 'Reminder: your membership renews on {renewOn} — {appName}' }),
    preheader: t('email:membershipRenewalReminder.preheader', { amount: VAR.amount, renewOn: VAR.renewOn, defaultValue: '{amount} on {renewOn} unless you cancel.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipRenewalReminder.heading', { amount: VAR.amount, renewOn: VAR.renewOn, cancelBy: VAR.cancelBy, defaultValue: 'You pay {amount} on {renewOn} unless you cancel by {cancelBy}' })),
      paragraph('continues', VAR.continuesLine),
      paragraph('charge', VAR.chargeLine),
      paragraph('previous', VAR.previousLine),
      paragraph('after', VAR.afterLine),
      paragraph('minimum', VAR.minimumLine),
      paragraph('next', VAR.nextLine),
      paragraph('how', VAR.howLine),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:membershipRenewalReminder.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function stillRightTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'still-right',
    name: t('email:stillRight.name', { defaultValue: 'Details to confirm' }),
    subject: t('email:stillRight.subject', { appName: VAR.appName, defaultValue: 'Is this still right? — {appName}' }),
    preheader: t('email:stillRight.preheader', { defaultValue: 'A short look at your own page is enough.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:stillRight.heading', { defaultValue: 'Is what you told us still right?' })),
      paragraph('intro', t('email:stillRight.intro', { appName: VAR.appName, defaultValue: 'You told {appName} something for your own page, about yourself or about a child you look after. We keep it only while you say that it is still right.' })),
      paragraph('until', t('email:stillRight.until', { until: VAR.until, defaultValue: 'If we hear nothing from you, we delete it on {until}. Nothing else changes for you.' })),
      button(t('email:stillRight.action', { defaultValue: 'Open my page' }), VAR.page),
      paragraph('notice', t('email:stillRight.notice', { defaultValue: 'To keep it, sign in and tell us that it is still right. You can also change it there, or delete it now. To protect your privacy, this e-mail does not say what it is about.' })),
    ],
    footer: t('email:stillRight.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function membershipCoolingOffTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-cooling-off',
    name: t('email:membershipCoolingOff.name', { defaultValue: 'Cooling-off after a renewal' }),
    subject: t('email:membershipCoolingOff.subject', { until: VAR.until, appName: VAR.appName, defaultValue: 'You can still cancel until {until} — {appName}' }),
    preheader: t('email:membershipCoolingOff.preheader', { until: VAR.until, defaultValue: 'Your right to cancel runs until {until}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipCoolingOff.heading', { until: VAR.until, defaultValue: 'You may cancel until {until}' })),
      paragraph('start', VAR.startLine),
      paragraph('right', VAR.rightLine),
      paragraph('refund', VAR.refundLine),
      paragraph('how', VAR.howLine),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:membershipCoolingOff.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function membershipCancelDecisionTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-cancel-decision',
    name: t('email:membershipCancelDecision.name', { defaultValue: 'Decision on a cancellation' }),
    subject: t('email:membershipCancelDecision.subject', { appName: VAR.appName, defaultValue: 'Our decision on your cancellation — {appName}' }),
    preheader: t('email:membershipCancelDecision.preheader', { receivedAt: VAR.receivedAt, defaultValue: 'About your cancellation of {receivedAt}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipCancelDecision.heading', { defaultValue: 'Our decision on your cancellation' })),
      paragraph('decision', VAR.decisionLine),
      paragraph('note', VAR.noteLine),
      paragraph('ends', VAR.endsLine),
      paragraph('refund', VAR.refundLine),
      paragraph('notice', t('email:membershipEnding.notice', { defaultValue: 'Keep this email for your records.' })),
    ],
    footer: t('email:membershipCancelDecision.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function membershipFormEndingTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-form-ending',
    name: t('email:membershipFormEnding.name', { defaultValue: 'Membership ends soon' }),
    subject: t('email:membershipFormEnding.subject', { endsOn: VAR.endsOn, appName: VAR.appName, defaultValue: 'Your membership ends on {endsOn} — {appName}' }),
    preheader: t('email:membershipFormEnding.preheader', { defaultValue: 'Because of a cancellation we received.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipFormEnding.heading', { endsOn: VAR.endsOn, defaultValue: 'Your membership ends on {endsOn}' })),
      paragraph('ends', VAR.endsLine),
      paragraph('keep', VAR.keepLine),
    ],
    footer: t('email:membershipFormEnding.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function membershipPriceOfferTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-price-offer',
    name: t('email:membershipPriceOffer.name', { defaultValue: 'New price to accept' }),
    subject: t('email:membershipPriceOffer.subject', { appName: VAR.appName, defaultValue: 'A new price for your membership: do you agree? — {appName}' }),
    preheader: t('email:membershipPriceOffer.preheader', { amount: VAR.amount, from: VAR.from, defaultValue: '{amount} from {from}, only if you agree.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipPriceOffer.heading', { amount: VAR.amount, from: VAR.from, defaultValue: 'Do you agree to pay {amount} from {from}?' })),
      paragraph('offer', VAR.offerLine),
      paragraph('accept', VAR.acceptLine),
      paragraph('keep', VAR.keepLine),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:membershipPriceOffer.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

function membershipPriceNoticeTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-price-notice',
    name: t('email:membershipPriceNotice.name', { defaultValue: 'New price reminder' }),
    subject: t('email:membershipPriceNotice.subject', { from: VAR.from, appName: VAR.appName, defaultValue: 'Your membership price changes on {from} — {appName}' }),
    preheader: t('email:membershipPriceNotice.preheader', { amount: VAR.amount, from: VAR.from, defaultValue: '{amount} from {from}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipPriceNotice.heading', { amount: VAR.amount, from: VAR.from, defaultValue: 'From {from} you pay {amount}' })),
      paragraph('change', VAR.changeLine),
      paragraph('how', VAR.howLine),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:membershipPriceNotice.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/** The UK end-of-contract notice: the end first and largest, then any refund. Service mail. */
function membershipEndingTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-ending',
    name: t('email:membershipEnding.name', { defaultValue: 'Membership cancelled' }),
    subject: t('email:membershipEnding.subject', { endsOn: VAR.endsOn, appName: VAR.appName, defaultValue: 'Your membership ends on {endsOn} — {appName}' }),
    preheader: t('email:membershipEnding.preheader', { endsOn: VAR.endsOn, defaultValue: 'Cancelled: it ends on {endsOn}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipEnding.heading', { endsOn: VAR.endsOn, defaultValue: 'Your membership ends on {endsOn}' })),
      paragraph('ends', VAR.endsLine),
      paragraph('refund', VAR.refundLine),
      paragraph('notice', t('email:membershipEnding.notice', { defaultValue: 'Keep this email for your records.' })),
    ],
    footer: t('email:membershipEnding.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/** The UK reminder before a trial's first charge: what it costs and by when to end it, first and largest. Service mail. */
function membershipTrialReminderTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-trial-reminder',
    name: t('email:membershipTrialReminder.name', { defaultValue: 'Trial ending reminder' }),
    subject: t('email:membershipTrialReminder.subject', { chargeOn: VAR.chargeOn, appName: VAR.appName, defaultValue: 'Reminder: your paid membership starts on {chargeOn} — {appName}' }),
    preheader: t('email:membershipTrialReminder.preheader', { amount: VAR.amount, chargeOn: VAR.chargeOn, defaultValue: '{amount} on {chargeOn} unless you cancel.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipTrialReminder.heading', { amount: VAR.amount, chargeOn: VAR.chargeOn, cancelBy: VAR.cancelBy, defaultValue: 'You pay {amount} on {chargeOn} unless you cancel by {cancelBy}' })),
      paragraph('continues', VAR.continuesLine),
      paragraph('charge', VAR.chargeLine),
      paragraph('previous', VAR.previousLine),
      paragraph('after', VAR.afterLine),
      paragraph('minimum', VAR.minimumLine),
      paragraph('next', VAR.nextLine),
      paragraph('how', VAR.howLine),
      paragraph('contact', VAR.contactLine),
    ],
    footer: t('email:membershipTrialReminder.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * A cancellation through the public cancel form, confirmed at once: when it
 * reached the business, and what happens now. Service mail.
 */
function membershipCancelReceivedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'membership-cancel-received',
    name: t('email:membershipCancelReceived.name', { defaultValue: 'Cancellation received' }),
    subject: t('email:membershipCancelReceived.subject', { appName: VAR.appName, defaultValue: 'We received your cancellation — {appName}' }),
    preheader: t('email:membershipCancelReceived.preheader', { receivedAt: VAR.receivedAt, defaultValue: 'Received on {receivedAt}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:membershipCancelReceived.heading', { defaultValue: 'Your cancellation reached us' })),
      paragraph('received', t('email:membershipCancelReceived.received', { appName: VAR.appName, receivedAt: VAR.receivedAt, defaultValue: '{appName} received your cancellation on {receivedAt}.' })),
      paragraph('ends', VAR.endsLine),
      paragraph('declared', t('email:membershipCancelReceived.declared', { defaultValue: 'What you sent:' })),
      paragraph('kind', VAR.kindLine),
      paragraph('reason', VAR.reasonLine),
      paragraph('plan', VAR.planLine),
      paragraph('wish', VAR.wishLine),
      paragraph('name', VAR.nameLine),
      paragraph('proof', VAR.proofLine),
      paragraph('undo', VAR.undoLine),
      paragraph('notice', t('email:membershipCancelReceived.notice', { defaultValue: 'Keep this email for your records.' })),
    ],
    footer: t('email:membershipCancelReceived.footer', { appName: VAR.appName, defaultValue: '{appName}' }),
  };
}

/**
 * Every built-in, rendered through one recipient-locale translator. Exported
 * for the seed and for tests that need the exact bytes without a database.
 */
/**
 * The two sentences a sign-up confirmation fills per send, in the stranger's
 * language: the greeting (with the first name, when one passed the name rule)
 * and what the click confirms.
 */
export function signUpConfirmLines(t: Translate, input: { firstName: string | null; purpose: 'newsletter' | 'surveys'; business: string }): { greeting: string; purposeLine: string } {
  const greeting =
    input.firstName === null
      ? t('email:signUpConfirm.greetingPlain', { defaultValue: 'Hello,' })
      : t('email:signUpConfirm.greeting', { name: input.firstName, defaultValue: 'Hello {name},' });
  const purposeLine =
    input.purpose === 'newsletter'
      ? t('email:signUpConfirm.newsletter', { business: input.business, defaultValue: 'Press Confirm to get {business}’s newsletter.' })
      : t('email:signUpConfirm.surveys', { business: input.business, defaultValue: 'Press Confirm to get {business}’s surveys.' });
  return { greeting, purposeLine };
}

/**
 * A sign-up waiting for its click: the stranger ticked a form's agreement,
 * and nothing counts as a yes until they press Confirm on the page this
 * mail's button opens. Service mail: no unsubscribe line, the postal address
 * in the footer.
 */
function signUpConfirmTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'sign-up-confirm',
    name: t('email:signUpConfirm.name', { defaultValue: 'Sign-up confirmation' }),
    subject: t('email:signUpConfirm.subject', { business: VAR.business, defaultValue: 'Confirm your sign-up to {business}' }),
    preheader: t('email:signUpConfirm.preheader', { defaultValue: 'One click and you’re signed up.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:signUpConfirm.heading', { defaultValue: 'Please confirm your sign-up' })),
      paragraph('greeting', VAR.greeting),
      paragraph('purpose', VAR.purposeLine),
      button(t('email:signUpConfirm.action', { defaultValue: 'Confirm' }), VAR.link),
      paragraph(
        'notice',
        t('email:signUpConfirm.notice', {
          days: VAR.days,
          defaultValue: 'The link works for {days} days. If you didn’t ask for this, ignore this e-mail: nothing happens unless you press Confirm.',
        }),
      ),
    ],
    footer: VAR.postal,
  };
}

/**
 * A reply in a website chat, mailed because the visitor left the page (or
 * left a question outside hours) and gave an address. It carries the
 * business's name and the staff member's reply only: no quote of the
 * visitor, no transcript, no link back, since anyone could have typed the
 * address. Service mail: no unsubscribe line, the postal address in the footer.
 */
function chatReplyTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'chat-reply',
    name: t('email:chat.replyName', { defaultValue: 'Chat reply' }),
    subject: t('email:chat.replySubject', { business: VAR.business, defaultValue: 'A reply from {business}' }),
    preheader: t('email:chat.replyPreheader', { business: VAR.business, defaultValue: '{business} answered your chat.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:chat.replyHeading', { business: VAR.business, defaultValue: '{business} answered your chat' })),
      paragraph('reply', VAR.reply),
      paragraph(
        'notice',
        t('email:chat.replyNotice', {
          business: VAR.business,
          defaultValue: 'You get this e-mail because this address was left in a chat on {business}’s website. If that wasn’t you, you can ignore it.',
        }),
      ),
    ],
    footer: VAR.postal,
  };
}

/*
 * ─── A HELP DESK'S MAIL ─────────────────────────────────────────────────────
 *
 * To a ticket's customer: the confirm before a guest's request starts, the
 * confirm a person asks for, a new personal link, the receipt, a reply, a
 * solved request, the one question after it, a follow-up opened, and the copy
 * a Cc gets. To the staff: the week's note. (Assigned and at risk are notices,
 * in the `notification` mail.) Words of the customer never appear in any of
 * them; an agent's reply is the agent's own words.
 *
 * Each says why it came in its footer, under the sender's postal address. A
 * mail that carries the personal link says it is personal; one a reply to
 * goes to the request says so above the card's words. A block tied to `link`
 * is left out when the mail carries none (an address not proved yet, a link
 * an erase stopped, a desk with no customer side).
 */

/** A text block tied to a value: left out when the value is not there. */
function shownWith(name: string, block: EmailTemplateBlock): EmailTemplateBlock {
  return { ...block, showWhen: { var: name } };
}

function fine(id: string, text: string): EmailTemplateBlock {
  return { block: 'email.legal', id, data: { text } };
}

function buttonAs(id: string, label: string, url: string): EmailTemplateBlock {
  return { block: 'email.button', id, data: { label, url } };
}

function deskFooter(t: Translate, why: string): string {
  return t('email:deskMails.common.footer', { postal: VAR.postal, why, defaultValue: '{postal}\nWhy you got this: {why}' });
}

/** The line a reply goes above, and that a reply goes to the request: what tops every mail a customer may answer. */
function deskTop(t: Translate): EmailTemplateBlock[] {
  return [paragraph('above', VAR.above), fine('reply-hint', t('email:deskMails.common.replyHint', { defaultValue: 'Reply to this email and it goes straight to your request.' }))];
}

/** The personal link, and that it is personal: both left out of a mail that carries none. */
function deskLink(t: Translate): EmailTemplateBlock[] {
  return [
    shownWith('link', buttonAs('link', t('email:deskMails.common.see', { defaultValue: 'See this request' }), VAR.link)),
    shownWith('link', fine('personal', t('email:deskMails.common.personal', { defaultValue: 'This is your personal link. Anyone who has this email can open it, so please don’t forward it.' }))),
  ];
}

/** A guest's request from the web form, held until its address is confirmed: its code, and the one button. */
function deskConfirmTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-confirm',
    name: t('email:deskMails.confirm.name', { defaultValue: 'Help desk: confirm a request' }),
    subject: t('email:deskMails.confirm.subject', { code: VAR.code, defaultValue: 'Confirm your address for request {code}' }),
    preheader: t('email:deskMails.confirm.preheader', { business: VAR.business, defaultValue: 'Confirm your address, and your request reaches {business}.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:deskMails.confirm.heading', { defaultValue: 'Confirm your address' })),
      paragraph('sent', t('email:deskMails.confirm.sent', { business: VAR.business, defaultValue: 'A request was sent to {business} from our website with this address.' })),
      paragraph('held', t('email:deskMails.confirm.held', { code: VAR.code, defaultValue: 'We hold request {code} until you confirm it’s you. Nobody works on it before then.' })),
      buttonAs('confirm', t('email:deskMails.confirm.button', { defaultValue: 'Confirm and send my request' }), VAR.link),
      fine('again', t('email:deskMails.confirm.again', { defaultValue: 'This opens a page on our site, where you press “Confirm my request”. The link works once, for 24 hours.' })),
      { block: 'email.divider', id: 'rule', data: {} },
      fine('ignore', t('email:deskMails.confirm.ignore', { defaultValue: 'If this wasn’t you, ignore this email. The request won’t be sent.' })),
    ],
    footer: deskFooter(t, t('email:deskMails.confirm.why', { business: VAR.business, defaultValue: 'Someone entered this address on the help site of {business}.' })),
  };
}

/**
 * A person on the staff asks a ticket's customer to confirm an address that
 * nothing proved: a chat's typed address, a mail's sender. No code and no
 * word of the ticket: the address is still anybody's typing. `chat` or
 * `wrote` says which (one of the two holds a word).
 */
function deskConfirmAskTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-confirm-ask',
    name: t('email:deskMails.ask.name', { defaultValue: 'Help desk: please confirm your address' }),
    subject: t('email:deskMails.ask.subject', { business: VAR.business, defaultValue: '{business}: please confirm your address' }),
    preheader: t('email:deskMails.ask.preheader', { business: VAR.business, defaultValue: 'Confirm it so {business} can email you.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:deskMails.ask.heading', { defaultValue: 'Please confirm your address' })),
      shownWith('chat', paragraph('chat', t('email:deskMails.ask.chat', { business: VAR.business, defaultValue: 'You chatted with {business} and gave us this address. Confirm it, and we can email you about your request.' }))),
      shownWith('wrote', paragraph('wrote', t('email:deskMails.ask.wrote', { business: VAR.business, defaultValue: 'You wrote to {business} from this address. Confirm it’s yours, and we can email you about your request.' }))),
      buttonAs('confirm', t('email:deskMails.ask.button', { defaultValue: 'Confirm my address' }), VAR.link),
      fine('again', t('email:deskMails.ask.again', { defaultValue: 'This opens a page on our site, where you press Confirm once more. The link works once, for 24 hours.' })),
      { block: 'email.divider', id: 'rule', data: {} },
      shownWith('chat', fine('ignore-chat', t('email:deskMails.ask.ignoreChat', { defaultValue: 'If you didn’t chat with us, ignore this email.' }))),
      shownWith('wrote', fine('ignore-wrote', t('email:deskMails.ask.ignoreWrote', { defaultValue: 'If you didn’t write to us, ignore this email.' }))),
    ],
    footer: deskFooter(t, t('email:deskMails.ask.why', { business: VAR.business, defaultValue: 'Someone gave this address to {business}, and we ask before we email it.' })),
  };
}

/** A new personal link to a request, asked for on the customer side: the old ones stay shut. */
function deskLinkTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-link',
    name: t('email:deskMails.link.name', { defaultValue: 'Help desk: a new link to a request' }),
    subject: t('email:deskMails.link.subject', { code: VAR.code, defaultValue: 'A new link to your request {code}' }),
    preheader: t('email:deskMails.link.preheader', { defaultValue: 'It works for 30 days.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:deskMails.link.heading', { defaultValue: 'A new link to your request' })),
      paragraph('body', t('email:deskMails.link.body', { code: VAR.code, business: VAR.business, defaultValue: 'Here is a new link to your request {code} with {business}. It works for 30 days. Links we sent you before no longer open it.' })),
      ...deskLink(t),
      { block: 'email.divider', id: 'rule', data: {} },
      fine('ignore', t('email:deskMails.link.ignore', { defaultValue: 'If you didn’t ask for a new link, you can ignore this email.' })),
    ],
    footer: deskFooter(t, t('email:deskMails.link.why', { defaultValue: 'Someone asked for a new link to this request.' })),
  };
}

/** A new request acknowledged: its code, the hours the desk answers in, and that a reply adds to it. */
function deskReceivedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-received',
    name: t('email:deskMails.received.name', { defaultValue: 'Help desk: request received' }),
    subject: t('email:deskMails.received.subject', { business: VAR.business, code: VAR.code, defaultValue: '{business}: we got your request {code}' }),
    preheader: t('email:deskMails.received.preheader', { defaultValue: 'Your request has a code. Keep it for later.' }),
    category: 'transactional',
    blocks: [
      ...deskTop(t),
      heading(t('email:deskMails.received.heading', { defaultValue: 'We got your request' })),
      paragraph('body', t('email:deskMails.received.body', { business: VAR.business, code: VAR.code, defaultValue: 'Your request is {code}. {business} will reply as soon as we can.' })),
      // The hours, as the desk's calendar has them, or nothing when it has none.
      fine('hours', VAR.hours),
      ...deskLink(t),
    ],
    footer: deskFooter(t, t('email:deskMails.received.why', { business: VAR.business, defaultValue: 'You sent a request to {business}.' })),
  };
}

/** An agent's reply: their first name, then their words as they wrote them, and nothing else of the ticket. */
function deskReplyTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-reply',
    name: t('email:deskMails.reply.name', { defaultValue: 'Help desk reply' }),
    subject: t('email:deskMails.reply.subject', { subject: VAR.subject, code: VAR.code, defaultValue: 'Re: {subject} [{code}]' }),
    preheader: t('email:deskMails.reply.preheader', { business: VAR.business, code: VAR.code, defaultValue: '{business} answered your request {code}.' }),
    category: 'transactional',
    blocks: [
      ...deskTop(t),
      // Who answered: their first name and the business, never a surname or their own address.
      { block: 'email.heading', id: 'author', showWhen: { var: 'agent' }, otherwise: VAR.business, data: { text: t('email:deskMails.reply.author', { agent: VAR.agent, business: VAR.business, defaultValue: '{agent}, {business}' }), level: 2 } },
      paragraph('reply', VAR.reply),
      { block: 'email.divider', id: 'rule', data: {} },
      ...deskLink(t),
    ],
    footer: deskFooter(t, t('email:deskMails.reply.why', { business: VAR.business, defaultValue: 'You have an open request with {business}.' })),
  };
}

/** A request marked solved: that a reply opens it again, and for how long. */
function deskSolvedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-solved',
    name: t('email:deskMails.solved.name', { defaultValue: 'Help desk: request solved' }),
    subject: t('email:deskMails.solved.subject', { business: VAR.business, code: VAR.code, defaultValue: '{business}: your request {code} is solved' }),
    preheader: t('email:deskMails.solved.preheader', { defaultValue: 'Reply if it isn’t, and we’ll pick it up again.' }),
    category: 'transactional',
    blocks: [
      ...deskTop(t),
      heading(t('email:deskMails.solved.heading', { defaultValue: 'Your request is solved' })),
      paragraph('body', t('email:deskMails.solved.body', { code: VAR.code, defaultValue: 'We’ve marked request {code} as solved.' })),
      paragraph('again', t('email:deskMails.solved.again', { defaultValue: 'Reply if it isn’t, and we’ll pick it up again.' })),
      fine('days', t('email:deskMails.solved.days', { days: VAR.days, defaultValue: 'If you write to us after {days} days, we’ll open a new request and link it to this one.' })),
      ...deskLink(t),
    ],
    footer: deskFooter(t, t('email:deskMails.solved.why', { business: VAR.business, defaultValue: 'You have a request with {business}.' })),
  };
}

/** The one question, a day after a request was solved: each answer opens a page, and only its button saves. */
function deskSurveyTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-survey',
    name: t('email:deskMails.survey.name', { defaultValue: 'Help desk: did we help?' }),
    subject: t('email:deskMails.survey.subject', { business: VAR.business, code: VAR.code, defaultValue: '{business}: did we help with {code}?' }),
    preheader: t('email:deskMails.survey.preheader', { defaultValue: 'One question about your request.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:deskMails.survey.heading', { defaultValue: 'Did we help?' })),
      paragraph('question', t('email:deskMails.survey.question', { code: VAR.code, defaultValue: 'Did we solve your request {code}?' })),
      buttonAs('yes', t('email:deskMails.survey.yes', { defaultValue: 'Yes' }), VAR.yes),
      buttonAs('no', t('email:deskMails.survey.no', { defaultValue: 'No' }), VAR.no),
      fine('page', t('email:deskMails.survey.page', { defaultValue: 'Each answer opens a page on our site. Nothing is saved until you press the button there.' })),
    ],
    footer: deskFooter(t, t('email:deskMails.survey.why', { defaultValue: 'We ask once, 24 hours after a request is solved.' })),
  };
}

/** A customer wrote about a closed request: their message is in a new one, which names the old. */
function deskFollowUpTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-follow-up',
    name: t('email:deskMails.followUp.name', { defaultValue: 'Help desk: follow-up opened' }),
    subject: t('email:deskMails.followUp.subject', { business: VAR.business, code: VAR.code, defaultValue: '{business}: we’ve opened follow-up request {code}' }),
    preheader: t('email:deskMails.followUp.preheader', { earlier: VAR.earlier, defaultValue: 'Your earlier request {earlier} was closed.' }),
    category: 'transactional',
    blocks: [
      ...deskTop(t),
      heading(t('email:deskMails.followUp.heading', { defaultValue: 'We’ve opened a follow-up' })),
      paragraph('body', t('email:deskMails.followUp.body', { earlier: VAR.earlier, code: VAR.code, defaultValue: 'Your earlier request {earlier} was already closed, so we’ve put your new message in request {code}.' })),
      paragraph('there', t('email:deskMails.followUp.there', { business: VAR.business, defaultValue: '{business} will reply there. The team can see your earlier request too.' })),
      ...deskLink(t),
    ],
    footer: deskFooter(t, t('email:deskMails.followUp.why', { business: VAR.business, defaultValue: 'You wrote to {business} about a request that was closed.' })),
  };
}

/**
 * What a Cc gets: the newest message alone, to them alone. No link, no
 * earlier message, no other person's address, and a reply from them waits for
 * a person. `added` holds a word when the staff added them, else they were
 * copied on the customer's own mail.
 */
function deskCcTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-cc',
    name: t('email:deskMails.cc.name', { defaultValue: 'Help desk: a copy to a Cc' }),
    subject: t('email:deskMails.cc.subject', { business: VAR.business, code: VAR.code, defaultValue: 'A message from {business} ({code})' }),
    preheader: t('email:deskMails.cc.preheader', { business: VAR.business, defaultValue: 'You’re copied on a request with {business}.' }),
    category: 'transactional',
    blocks: [
      {
        block: 'email.text',
        id: 'copied',
        showWhen: { var: 'added' },
        otherwise: t('email:deskMails.cc.copied', { defaultValue: 'You were copied on this request. You get new messages on it from here on. Earlier messages are not shared.' }),
        data: { text: t('email:deskMails.cc.added', { business: VAR.business, defaultValue: '{business} copied you in on this request. You get new messages on it from here on. Earlier messages are not shared.' }) },
      },
      { block: 'email.divider', id: 'rule-top', data: {} },
      { block: 'email.heading', id: 'author', showWhen: { var: 'agent' }, otherwise: VAR.business, data: { text: t('email:deskMails.reply.author', { agent: VAR.agent, business: VAR.business, defaultValue: '{agent}, {business}' }), level: 2 } },
      paragraph('reply', VAR.reply),
      { block: 'email.divider', id: 'rule', data: {} },
      fine('held', t('email:deskMails.cc.held', { business: VAR.business, defaultValue: 'If you reply, a person at {business} reads it before it’s added. To stop getting these, reply and tell us.' })),
    ],
    footer: deskFooter(t, t('email:deskMails.cc.why', { business: VAR.business, defaultValue: 'This address is a copy on one request with {business}.' })),
  };
}

/**
 * The week's note, the same to everyone on the desk's teams: what came in,
 * what was solved, and the targets met, never a figure of one person. A split
 * by team only when every team is big enough that its row is not a person's.
 */
function deskWeekTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-week',
    name: t('email:deskMails.week.name', { defaultValue: 'Help desk: the team’s week' }),
    subject: t('email:deskMails.week.subject', { business: VAR.business, from: VAR.from, to: VAR.to, defaultValue: '{business}: your team’s week, {from} to {to}' }),
    preheader: t('email:deskMails.week.preheader', { created: VAR.created, solved: VAR.solved, defaultValue: '{created} created, {solved} solved.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:deskMails.week.heading', { defaultValue: 'Your team’s week' })),
      fine('span', t('email:deskMails.week.span', { from: VAR.fromLong, to: VAR.toLong, defaultValue: '{from} to {to}' })),
      {
        block: 'email.stats',
        id: 'figures',
        data: {
          stats: [
            { value: VAR.created, label: t('email:deskMails.week.created', { defaultValue: 'Created' }) },
            { value: VAR.solved, label: t('email:deskMails.week.solved', { defaultValue: 'Solved' }) },
            { value: VAR.met, label: t('email:deskMails.week.met', { defaultValue: 'Targets met' }) },
          ],
        },
      },
      paragraph('met', VAR.metLine),
      shownWith('teams', { block: 'email.text', id: 'teams', data: { text: VAR.teams } }),
      shownWith('ratings', fine('ratings', VAR.ratings)),
      fine('same', t('email:deskMails.week.same', { defaultValue: 'This note is the same for everyone on the team. It has no figures about individual people.' })),
    ],
    footer: deskFooter(t, t('email:deskMails.week.why', { business: VAR.business, defaultValue: 'You’re on a team at the help desk of {business}. You can turn this note off in your notification settings.' })),
  };
}

/**
 * A person's one-time link to connect their own account. It says who asks and
 * that nothing happens until they sign in, because a link like this is what a
 * phishing mail would imitate.
 */
function connectLinkTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'connect-link',
    name: t('email:connectLink.name', { defaultValue: 'Connect your account' }),
    subject: t('email:connectLink.subject', { business: VAR.business, defaultValue: '{business} asks you to connect your account' }),
    preheader: t('email:connectLink.preheader', { days: VAR.days, defaultValue: 'The link works for {days} days.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:connectLink.heading', { defaultValue: 'Connect your account' })),
      paragraph('intro', t('email:connectLink.intro', { name: VAR.name, business: VAR.business, defaultValue: 'Hi {name}, {business} asks you to connect your own account. Please use the account that is yours.' })),
      button(t('email:connectLink.action', { defaultValue: 'Connect my account' }), VAR.link),
      paragraph('notice', t('email:connectLink.notice', { days: VAR.days, defaultValue: 'The link works once, for {days} days. If you weren’t expecting it, you can ignore this email: nothing is connected until you sign in.' })),
    ],
    footer: VAR.business,
  };
}

/**
 * A marketing yes to texts waiting for its click (double opt-in): nothing
 * counts as a confirmed yes until the person presses Confirm on the page this
 * mail's button opens. Service mail: no unsubscribe line, the postal address in
 * the footer. It never asks the person to reply to a text.
 */
function textMarketingConfirmTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'text-marketing-confirm',
    name: t('email:textMarketingConfirm.name', { defaultValue: 'Confirm marketing texts' }),
    subject: t('email:textMarketingConfirm.subject', { business: VAR.business, defaultValue: 'Confirm offers by text from {business}' }),
    preheader: t('email:textMarketingConfirm.preheader', { defaultValue: 'One click, and nothing happens without it.' }),
    category: 'transactional',
    blocks: [
      heading(t('email:textMarketingConfirm.heading', { defaultValue: 'Please confirm you want offers by text' })),
      paragraph('greeting', VAR.greeting),
      paragraph('purpose', t('email:textMarketingConfirm.purpose', { business: VAR.business, phone: VAR.phone, defaultValue: 'Press Confirm to get offers from {business} by text at {phone}.' })),
      button(t('email:textMarketingConfirm.action', { defaultValue: 'Confirm' }), VAR.link),
      paragraph(
        'notice',
        t('email:textMarketingConfirm.notice', {
          days: VAR.days,
          defaultValue: 'The link works for {days} days. If you didn’t ask for this, ignore this e-mail: you get no offers by text unless you press Confirm.',
        }),
      ),
    ],
    footer: VAR.postal,
  };
}

/** Told at the address on file, so a connection made by someone else does not go unnoticed. */
/**
 * A board's figures, for one staff member: one line a figure as THEY may read
 * it (`figures`, written per send in their way of writing numbers), and one
 * line naming the ones they may not (`leftOutLine`, empty when none). The
 * sender set it up; the footer says who, so the reader knows whom to ask.
 */
function boardEmailTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'board-email',
    name: t('email:boardEmail.name', { defaultValue: 'Board email' }),
    subject: t('email:boardEmail.subject', { board: VAR.board, defaultValue: '{board}: the figures' }),
    preheader: t('email:boardEmail.preheader', { board: VAR.board, appName: VAR.appName, defaultValue: 'The figures of {board} in {appName}, as you may see them' }),
    category: 'transactional',
    blocks: [
      heading(VAR.board),
      paragraph('intro', t('email:boardEmail.intro', { name: VAR.name, board: VAR.board, defaultValue: 'Hi {name}, here are the figures of {board}.' })),
      paragraph('figures', VAR.figures),
      paragraph('leftOut', VAR.leftOutLine),
      button(t('email:boardEmail.button', { defaultValue: 'Open the board' }), VAR.boardUrl),
    ],
    footer: t('email:boardEmail.footer', {
      sender: VAR.sender,
      appName: VAR.appName,
      defaultValue: 'You are receiving this because {sender} set {appName} to email you this board. Ask them to stop it.',
    }),
  };
}

function accountConnectedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'account-connected',
    name: t('email:accountConnected.name', { defaultValue: 'Account connected' }),
    subject: t('email:accountConnected.subject', { business: VAR.business, defaultValue: 'Your account was connected at {business}' }),
    category: 'transactional',
    blocks: [
      heading(t('email:accountConnected.heading', { defaultValue: 'Your account was connected' })),
      paragraph('intro', t('email:accountConnected.intro', { name: VAR.name, provider: VAR.provider, business: VAR.business, account: VAR.account, defaultValue: 'Hi {name}, {provider} is now connected for you at {business} as {account}.' })),
      paragraph('notice', t('email:accountConnected.notice', { business: VAR.business, defaultValue: 'If this wasn’t you, tell {business} straight away.' })),
    ],
    footer: VAR.business,
  };
}

export function builtinEmailTemplates(t: Translate): BuiltinEmailTemplate[] {
  return [
    passwordResetTemplate(t),
    userInviteTemplate(t),
    notificationTemplate(t),
    documentReadyTemplate(t),
    bookingConfirmationTemplate(t),
    signInCodeTemplate(t),
    emailChangedTemplate(t),
    emailChangeConfirmTemplate(t),
    personLinkConfirmTemplate(t),
    signInLinkTemplate(t),
    surfaceInviteTemplate(t),
    childLoginTemplate(t),
    childLoginAskedTemplate(t),
    childLoginAgainTemplate(t),
    detailsDeletedTemplate(t),
    paymentLinkTemplate(t),
    paymentReceiptTemplate(t),
    signUpConfirmTemplate(t),
    membershipCancelReceivedTemplate(t),
    membershipEndingTemplate(t),
    membershipTrialReminderTemplate(t),
    membershipRenewalReminderTemplate(t),
    stillRightTemplate(t),
    membershipCoolingOffTemplate(t),
    membershipCancelDecisionTemplate(t),
    membershipFormEndingTemplate(t),
    membershipPriceOfferTemplate(t),
    membershipPriceNoticeTemplate(t),
    chatReplyTemplate(t),
    connectLinkTemplate(t),
    accountConnectedTemplate(t),
    boardEmailTemplate(t),
    textMarketingConfirmTemplate(t),
    deskReplyTemplate(t),
    deskReceivedTemplate(t),
    deskConfirmTemplate(t),
    deskConfirmAskTemplate(t),
    deskLinkTemplate(t),
    deskSolvedTemplate(t),
    deskSurveyTemplate(t),
    deskFollowUpTemplate(t),
    deskCcTemplate(t),
    deskWeekTemplate(t),
  ];
}

/** A translator for one locale (no user involved — the row IS the locale). */
export async function translatorForLocale(meta: MetaDb, locale: string): Promise<I18nInstance> {
  return createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
}

function sameContent(row: EmailTemplate, def: BuiltinEmailTemplate): boolean {
  return (
    row.name === def.name &&
    row.subject === def.subject &&
    row.preheader === (def.preheader ?? '') &&
    row.footer === def.footer &&
    row.category === def.category &&
    JSON.stringify(row.blocks) === JSON.stringify(def.blocks) &&
    // Without this a built-in that GAINED an attachment would never refresh on
    // an existing install: the row is pristine, the content matches, and the
    // document would be emailed with nothing attached.
    JSON.stringify(row.attachments) === JSON.stringify(def.attachments ?? [])
  );
}

/** The one namespace {@link builtinEmailTemplates} reads. Each other one would stay in memory for nothing. */
async function templateWords(meta: MetaDb, locale: string): Promise<I18nInstance> {
  return createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale), namespaces: ['email'] });
}

/** A row as the seed writes it. */
function builtinRow(def: BuiltinEmailTemplate, enabled: boolean): UpsertEmailTemplateInput {
  return {
    name: def.name,
    subject: def.subject,
    ...(def.preheader === undefined ? {} : { preheader: def.preheader }),
    blocks: def.blocks,
    footer: def.footer,
    category: def.category,
    // Not optional the way `preheader` and `brand` are: an omitted
    // attachment list is an empty one, and a built-in whose whole point
    // is the file it carries would seed with nothing attached.
    attachments: def.attachments ?? [],
    enabled,
    isBuiltinCopy: true,
    updatedBy: null,
  };
}

function isLive(row: Pick<EmailTemplate, 'enabled' | 'archivedAt'>): boolean {
  return row.enabled && row.archivedAt === null;
}

/**
 * A new language of a built-in: on, unless the family is switched off in every
 * language it has, and listed in the workspaces its family is.
 */
async function addBuiltinRow(meta: MetaDb, def: BuiltinEmailTemplate, locale: string, at: number): Promise<EmailTemplate> {
  const repo = emailTemplatesRepo(meta);
  const family = await repo.siblings(def.key);
  const row = await repo.upsert(def.key, locale, builtinRow(def, family.length === 0 || family.some(isLive)), at);
  const like = family.find((one) => one.shownIn === 'chosen');
  if (like === undefined) return row;
  const workspaces = workspacesRepo(meta);
  const shown = await workspaces.shownIn('email-template', like.id);
  if (shown === null || shown.mode === 'all') return row;
  await workspaces.setShownIn('email-template', row.id, shown.workspaceIds);
  return (await repo.findById(row.id)) ?? row;
}

/**
 * Seed (and keep current) the built-in templates in `locales`: the template
 * languages at a start, every compiled one when none is given. A row in
 * another language is kept current and never added. Never overwrites a row an
 * admin has edited or archived.
 */
export async function seedBuiltinEmailTemplates(meta: MetaDb, at: number = Date.now(), locales: readonly string[] = BUILTIN_LOCALE_IDS): Promise<void> {
  const repo = emailTemplatesRepo(meta);
  const refresh = await pristineLocales(meta);

  for (const locale of BUILTIN_LOCALE_IDS) {
    const wanted = locales.includes(locale);
    if (!wanted && !refresh.has(locale)) continue;
    // i18next binds `t` to its translator during init, so destructuring is safe.
    const { t } = await templateWords(meta, locale);
    for (const def of builtinEmailTemplates(t)) {
      const existing = await repo.findByKeyLocale(def.key, locale);
      if (existing === null) {
        if (wanted) await addBuiltinRow(meta, def, locale, at);
        continue;
      }
      // Human-owned — edited or archived. Their decision wins, forever.
      if (!existing.isBuiltinCopy || existing.archivedAt !== null) continue;
      // Unchanged built-in copy: skip the write so `updatedAt` does not churn
      // on every restart (the templates list sorts and displays it).
      if (sameContent(existing, def)) continue;
      await repo.upsert(def.key, locale, builtinRow(def, existing.enabled), at);
    }
  }
}

/** The compiled languages that hold a built-in row nobody has edited. */
async function pristineLocales(meta: MetaDb): Promise<Set<string>> {
  const rows = await meta.db
    .selectFrom('adminium_email_templates')
    .select('locale')
    .distinct()
    .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
    .where('isBuiltinCopy', '=', writeBool(meta, true))
    .execute();
  return new Set(rows.map((row) => row.locale));
}

// ─── The languages the templates are kept in ─────────────────────────────────

/** The compiled languages of `locales`, in the picker's order, each once. */
function compiledOf(locales: readonly string[]): BuiltinLocaleId[] {
  return BUILTIN_LOCALE_IDS.filter((id) => locales.includes(id));
}

/**
 * The languages this install keeps its e-mail templates in
 * (`email.templateLanguages`). Decided once when unset: the languages an older
 * install's built-in rows are in, so an update takes nothing away; else the
 * workspace's default language. Empty while the first account is still to be
 * made: its language is chosen there, and until then the shipped text is sent.
 */
export async function emailTemplateLanguages(meta: MetaDb, at: number = Date.now()): Promise<string[]> {
  const settings = settingsRepo(meta);
  const held = await settings.get('email.templateLanguages');
  if (held !== null) return held;
  const rows = await meta.db
    .selectFrom('adminium_email_templates')
    .select('locale')
    .distinct()
    .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
    .execute();
  const inRows = compiledOf(rows.map((row) => row.locale));
  if (inRows.length === 0 && (await isBootstrapRequired(meta))) return [];
  const own = await settings.get('locale.default');
  const languages = inRows.length > 0 ? inRows : [isBuiltinLocale(own) ? own : 'en_US'];
  await settings.set('email.templateLanguages', languages, { at });
  return languages;
}

/**
 * Keep the templates in exactly these languages. A language that is new gets
 * the shipped text of every built-in. One that is gone loses the built-in rows
 * nobody touched (the shipped text is still sent to a person who reads it);
 * a row somebody edited, archived, switched off or gave a sender stays.
 */
export async function setEmailTemplateLanguages(meta: MetaDb, locales: readonly string[], opts: { at?: number; updatedBy?: string | null } = {}): Promise<string[]> {
  const at = opts.at ?? Date.now();
  const languages = compiledOf(locales);
  if (languages.length === 0) throw new RangeError('at least one language Adminium ships is needed');
  // The new rows first: a family is never without a row, and one takes its workspaces from another.
  await seedBuiltinEmailTemplates(meta, at, languages);
  await meta.db
    .deleteFrom('adminium_email_templates')
    .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
    .where('locale', 'in', [...BUILTIN_LOCALE_IDS])
    .where('locale', 'not in', languages)
    .where('isBuiltinCopy', '=', writeBool(meta, true))
    .where('enabled', '=', writeBool(meta, true))
    .where('archivedAt', 'is', null)
    .where('sendAs', 'is', null)
    .where('shownIn', '=', 'all')
    .execute();
  await settingsRepo(meta).set('email.templateLanguages', languages, { at, updatedBy: opts.updatedBy ?? null });
  return languages;
}

/** One built-in in one language, added from the shipped text when it has no row; null for a key or a language Adminium does not ship. */
export async function ensureBuiltinEmailTemplate(meta: MetaDb, key: string, locale: string, at: number = Date.now()): Promise<EmailTemplate | null> {
  if (!(BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key) || !isBuiltinLocale(locale)) return null;
  const existing = await emailTemplatesRepo(meta).findByKeyLocale(key, locale);
  if (existing !== null) return existing;
  const def = builtinEmailTemplates((await templateWords(meta, locale)).t).find((d) => d.key === key);
  return def === undefined ? null : await addBuiltinRow(meta, def, locale, at);
}

/** The shipped text as a template with no row behind it: what a language nobody keeps a template in is sent. */
export async function shippedEmailTemplate(meta: MetaDb, key: string, locale: string): Promise<EmailTemplate | null> {
  if (!isBuiltinLocale(locale)) return null;
  const def = builtinEmailTemplates((await templateWords(meta, locale)).t).find((d) => d.key === key);
  if (def === undefined) return null;
  return {
    id: `shipped:${key}/${locale}`,
    key,
    locale,
    name: def.name,
    subject: def.subject,
    blocks: def.blocks,
    enabled: true,
    isBuiltinCopy: true,
    updatedBy: null,
    createdAt: 0,
    updatedAt: 0,
    kind: 'template',
    category: def.category,
    starter: null,
    needsTranslation: false,
    assistantWroteAt: null,
    archivedAt: null,
    preheader: def.preheader ?? '',
    footer: def.footer,
    brand: null,
    attachments: def.attachments ?? [],
    createdBy: null,
    managedBy: null,
    installId: null,
    shownIn: 'all',
    contentHash: null,
    sendAs: null,
  };
}

/**
 * The seed, skipped when nothing it reads has changed since it last ran.
 *
 * The seed builds a translator for every template language, and the words it
 * loads stay in memory for the life of the process: up to 20 MB and half a
 * second on every start, for rows that are already there. So a seed that ran
 * to the end records what it ran from: `build` (the release) and the
 * translation stamp, which every change to an override or a locale moves. A
 * start with the same stamp and every built-in row present seeds nothing.
 *
 * `build` null seeds every time: a checkout's words change without a new
 * version.
 *
 * Returns whether it seeded.
 */
export async function seedBuiltinEmailTemplatesIfChanged(meta: MetaDb, build: string | null, at: number = Date.now()): Promise<boolean> {
  const languages = await emailTemplateLanguages(meta, at);
  // Nobody has chosen a language yet: no row is written, and no language's words are loaded.
  if (languages.length === 0) return false;
  if (build === null) {
    await seedBuiltinEmailTemplates(meta, at, languages);
    return true;
  }
  const settings = settingsRepo(meta);
  const stamp = `${build}+${String(await readI18nVersion(meta.db))}`;
  if ((await settings.get('email.builtinsSeededFor')) === stamp && (await builtinRowCount(meta, languages)) === BUILTIN_EMAIL_TEMPLATE_KEYS.length * languages.length) {
    return false;
  }
  await seedBuiltinEmailTemplates(meta, at, languages);
  await settings.set('email.builtinsSeededFor', stamp, { at });
  return true;
}

/**
 * The built-in e-mails drawn again a while after their words were edited.
 *
 * The seed runs at start, stamped by the release and the words' version, so an
 * edit to a word an e-mail uses reached the e-mail only on the next restart.
 * Each `request()` (one per write to the `email` words) pushes the run back by
 * `delayMs`, so a batch or an import seeds once, after it. A run that fails is
 * reported and dropped: the next start seeds anyway, its stamp having moved.
 */
export function builtinEmailReseeder(
  meta: MetaDb,
  build: string | null,
  opts: { delayMs?: number; onError?: (error: unknown) => void; seed?: () => Promise<unknown> } = {},
): { request(): void; flush(): Promise<void>; stop(): void } {
  const delayMs = opts.delayMs ?? 10_000;
  const seed = opts.seed ?? (() => seedBuiltinEmailTemplatesIfChanged(meta, build));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();
  const run = (): Promise<void> => {
    timer = null;
    running = running.then(() => seed().then(() => undefined)).catch((error: unknown) => opts.onError?.(error));
    return running;
  };
  return {
    request(): void {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => void run(), delayMs);
      timer.unref?.();
    },
    async flush(): Promise<void> {
      if (timer !== null) {
        clearTimeout(timer);
        await run();
        return;
      }
      await running;
    },
    stop(): void {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

/** How many built-in rows exist in `locales`, archived or edited ones included. */
async function builtinRowCount(meta: MetaDb, locales: readonly string[]): Promise<number> {
  const row = await meta.db
    .selectFrom('adminium_email_templates')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
    .where('locale', 'in', [...locales])
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/**
 * "Reset to built-in": re-seed ONE `(key, locale)` from the built-in
 * definition, in the same request that would otherwise have deleted it. A
 * built-in key can never be absent — a deleted `password-reset/en_US` would be
 * a forgot-password that 202s into the void — so the archived row's "Delete
 * for good" is this instead. Everything human about the row goes: the wording,
 * the brand, the attachments, the archive mark; `enabled` comes back on,
 * because a reset is a request for the shipped behaviour.
 *
 * Returns null when `key` is not a built-in.
 */
export async function resetBuiltinEmailTemplate(
  meta: MetaDb,
  key: string,
  locale: string,
  at: number = Date.now(),
): Promise<EmailTemplate | null> {
  if (!(BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key)) return null;
  const { t } = await templateWords(meta, isBuiltinLocale(locale) ? locale : 'en_US');
  const def = builtinEmailTemplates(t).find((d) => d.key === key);
  if (def === undefined) return null;
  const repo = emailTemplatesRepo(meta);
  const row = await repo.upsert(
    key,
    locale,
    {
      name: def.name,
      subject: def.subject,
      blocks: def.blocks,
      footer: def.footer,
      category: def.category,
      preheader: def.preheader ?? '',
      brand: null,
      attachments: def.attachments ?? [],
      starter: null,
      needsTranslation: false,
      enabled: true,
      isBuiltinCopy: true,
      updatedBy: null,
    },
    at,
  );
  return row.archivedAt === null ? row : await repo.restore(row.id, at);
}

function isBuiltinLocale(locale: string): locale is BuiltinLocaleId {
  return (BUILTIN_LOCALE_IDS as readonly string[]).includes(locale);
}

/**
 * The template a message to a `locale` recipient should render from.
 *
 * The row in their language, when there is one. A row that EXISTS but is
 * disabled returns null with no fallback: disabling `password-reset/de_DE` is
 * an explicit choice, and quietly sending another one instead would override
 * it. An archived row counts as disabled: it left the manager, so it left the
 * sender too.
 *
 * With no row, a built-in is sent in the text Adminium ships for that
 * language: the templates are kept only in the languages the workspace chose
 * (`email.templateLanguages`), and a person who reads another still gets their
 * own. Unless the mail is switched off in every language it is kept in: the
 * manager shows those rows and no other, so that is what "off" says.
 *
 * Everything else (an operator's or an app's template, a language Adminium
 * does not ship) falls back to `en_US`, then to the workspace's own language.
 */
export async function resolveEmailTemplate(
  meta: MetaDb,
  key: string,
  locale: string,
): Promise<EmailTemplate | null> {
  const repo = emailTemplatesRepo(meta);
  const row = await repo.findByKeyLocale(key, locale);
  if (row !== null) return isLive(row) && !(await offWhereShown(meta, row)) ? row : null;
  const builtin = (BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key);
  if (builtin) {
    const family = await repo.siblings(key);
    if (family.length > 0 && !family.some(isLive)) return null;
    if (isBuiltinLocale(locale)) return await shippedEmailTemplate(meta, key, locale);
  }
  const own = await settingsRepo(meta).get('locale.default');
  for (const other of new Set(['en_US', own])) {
    if (other === locale) continue;
    const fallback = await repo.findByKeyLocale(key, other);
    if (fallback !== null) return isLive(fallback) ? fallback : null;
  }
  return builtin ? await shippedEmailTemplate(meta, key, 'en_US') : null;
}

/**
 * An app's row in a language the manager does not list
 * ({@link listedInLanguages}), whose listed rows are all switched off: the
 * person switched the mail off where they could see it.
 */
async function offWhereShown(meta: MetaDb, row: EmailTemplate): Promise<boolean> {
  if (row.managedBy === null) return false;
  const listed = await listedRows(meta, await emailTemplatesRepo(meta).siblings(row.key));
  return !listed.some((one) => one.id === row.id) && !listed.some(isLive);
}

/** {@link listedInLanguages}, for the languages this install keeps; every row while none is decided. */
export async function listedRows(meta: MetaDb, rows: readonly EmailTemplate[]): Promise<EmailTemplate[]> {
  const languages = await settingsRepo(meta).get('email.templateLanguages');
  return languages === null ? [...rows] : listedInLanguages(rows, languages);
}

/** Whether a mail is switched off in every language the manager lists it in. A built-in with no row is on: its shipped text is sent. */
export async function emailSwitchedOff(meta: MetaDb, key: string): Promise<boolean> {
  const rows = await listedRows(meta, await emailTemplatesRepo(meta).siblings(key));
  if (rows.length === 0) return !(BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key);
  return !rows.some(isLive);
}

/** Every template key a mail can be sent from now: the ones with a row that is on, and the built-ins nobody has a row of yet. */
export async function sendableTemplateKeys(meta: MetaDb): Promise<Set<string>> {
  const rows = await emailTemplatesRepo(meta).list({ kind: 'template' });
  // Archived ones too: a built-in somebody archived everywhere is off, not missing.
  const kept = new Set((await meta.db.selectFrom('adminium_email_templates').select('key').distinct().execute()).map((row) => row.key));
  return new Set([...rows.filter(isLive).map((row) => row.key), ...BUILTIN_EMAIL_TEMPLATE_KEYS.filter((key) => !kept.has(key))]);
}

/**
 * The rows the manager lists: an app brings its mails in every language it
 * speaks, and the ones nobody edited are left out in a language the templates
 * are not kept in, while the mail has a row in one that they are. `families`
 * is every row of the same mails, where `rows` are only some (an archived row
 * still says that its mail is kept in that language).
 */
export function listedInLanguages(rows: readonly EmailTemplate[], languages: readonly string[], families: readonly EmailTemplate[] = rows): EmailTemplate[] {
  const kept = new Set(families.filter((row) => languages.includes(row.locale)).map((row) => row.key));
  return rows.filter((row) => row.managedBy === null || languages.includes(row.locale) || !kept.has(row.key) || row.contentHash !== contentHashOf(row));
}
