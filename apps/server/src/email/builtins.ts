// SPDX-License-Identifier: AGPL-3.0-only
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
 * LOCALE. Rows are keyed `(key, locale)`, so the seed writes one row per
 * COMPILED locale and the copy comes from `createServerI18n` — this module is
 * that function's first consumer. Send-time lookup falls back to `en_US`
 * (see {@link resolveEmailTemplate}).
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
  readI18nVersion,
  settingsRepo,
  type EmailAttachment,
  type EmailCategory,
  type EmailTemplate,
  type MetaDb,
} from '@adminium/meta';

import { loadOverrideMap } from '../i18n/server-i18n.js';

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
  'desk-reply': ['business', 'reply', 'above', 'code', 'subject', 'postal', 'link'],
  'desk-received': ['business', 'above', 'code', 'subject', 'postal', 'link'],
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

/** A help desk's reply: the line to answer above, then the agent's words, and nothing else of the ticket. */
function deskReplyTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-reply',
    name: t('email:desk.replyName', { defaultValue: 'Help desk reply' }),
    subject: t('email:desk.replySubject', { subject: VAR.subject, code: VAR.code, defaultValue: 'Re: {subject} [{code}]' }),
    preheader: t('email:desk.replyPreheader', { business: VAR.business, code: VAR.code, defaultValue: '{business} answered your request {code}.' }),
    category: 'transactional',
    // The personal link: an empty one (an address not proved yet, a Cc copy) leaves the button out.
    blocks: [paragraph('above', VAR.above), paragraph('reply', VAR.reply), button(t('email:desk.linkLabel', { defaultValue: 'See your request' }), VAR.link)],
    footer: VAR.postal,
  };
}

/** A new request acknowledged: its number, and that a reply to this mail adds to it. */
function deskReceivedTemplate(t: Translate): BuiltinEmailTemplate {
  return {
    key: 'desk-received',
    name: t('email:desk.receivedName', { defaultValue: 'Help desk: request received' }),
    subject: t('email:desk.receivedSubject', { code: VAR.code, defaultValue: 'We received your request [{code}]' }),
    preheader: t('email:desk.receivedPreheader', { business: VAR.business, code: VAR.code, defaultValue: '{business} received your request {code}.' }),
    category: 'transactional',
    blocks: [
      paragraph('above', VAR.above),
      heading(t('email:desk.receivedHeading', { defaultValue: 'We received your request' })),
      paragraph(
        'body',
        t('email:desk.receivedBody', {
          business: VAR.business,
          code: VAR.code,
          defaultValue: 'Thank you for writing to {business}. Your request has the number {code}, and we will answer it as soon as we can. To add something, reply to this e-mail.',
        }),
      ),
      button(t('email:desk.linkLabel', { defaultValue: 'See your request' }), VAR.link),
    ],
    footer: VAR.postal,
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
    detailsDeletedTemplate(t),
    paymentLinkTemplate(t),
    paymentReceiptTemplate(t),
    signUpConfirmTemplate(t),
    chatReplyTemplate(t),
    connectLinkTemplate(t),
    accountConnectedTemplate(t),
    boardEmailTemplate(t),
    textMarketingConfirmTemplate(t),
    deskReplyTemplate(t),
    deskReceivedTemplate(t),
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

/**
 * Seed (and keep current) the built-in templates for every compiled locale.
 * Safe at every boot; never overwrites a row an admin has edited or archived.
 */
export async function seedBuiltinEmailTemplates(meta: MetaDb, at: number = Date.now()): Promise<void> {
  const repo = emailTemplatesRepo(meta);

  for (const locale of BUILTIN_LOCALE_IDS) {
    // i18next binds `t` to its translator during init, so destructuring is safe.
    const { t } = await translatorForLocale(meta, locale);
    for (const def of builtinEmailTemplates(t)) {
      const existing = await repo.findByKeyLocale(def.key, locale);

      // Human-owned — edited or archived. Their decision wins, forever.
      if (existing !== null && (!existing.isBuiltinCopy || existing.archivedAt !== null)) continue;
      // Unchanged built-in copy: skip the write so `updatedAt` does not churn
      // on every restart (the templates list sorts and displays it).
      if (existing !== null && sameContent(existing, def)) continue;

      await repo.upsert(
        def.key,
        locale,
        {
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
          enabled: existing?.enabled ?? true,
          isBuiltinCopy: true,
          updatedBy: null,
        },
        at,
      );
    }
  }
}

/**
 * The seed, skipped when nothing it reads has changed since it last ran.
 *
 * The seed builds a translator for every compiled locale, and the words it
 * loads stay in memory for the life of the process: about 20 MB and half a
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
  if (build === null) {
    await seedBuiltinEmailTemplates(meta, at);
    return true;
  }
  const settings = settingsRepo(meta);
  const stamp = `${build}+${String(await readI18nVersion(meta.db))}`;
  if ((await settings.get('email.builtinsSeededFor')) === stamp && (await builtinRowCount(meta)) === BUILTIN_EMAIL_TEMPLATE_KEYS.length * BUILTIN_LOCALE_IDS.length) {
    return false;
  }
  await seedBuiltinEmailTemplates(meta, at);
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

/** How many `(built-in key, compiled locale)` rows exist, archived or edited ones included. */
async function builtinRowCount(meta: MetaDb): Promise<number> {
  const row = await meta.db
    .selectFrom('adminium_email_templates')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
    .where('locale', 'in', [...BUILTIN_LOCALE_IDS])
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
  const { t } = await translatorForLocale(meta, isBuiltinLocale(locale) ? locale : 'en_US');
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
 * Falls back to `en_US` when the locale has no row — a partially seeded
 * install still sends a complete email rather than none. A row that EXISTS but
 * is disabled returns null with no fallback: disabling `password-reset/de_DE`
 * is an explicit choice, and quietly sending the English one instead would
 * override it. An archived row is treated as absent for the fallback and as
 * disabled otherwise — it left the manager, so it left the sender too.
 */
export async function resolveEmailTemplate(
  meta: MetaDb,
  key: string,
  locale: string,
): Promise<EmailTemplate | null> {
  const repo = emailTemplatesRepo(meta);
  const row = await repo.findByKeyLocale(key, locale);
  if (row !== null) return row.enabled && row.archivedAt === null ? row : null;
  if (locale === 'en_US') return null;
  const fallback = await repo.findByKeyLocale(key, 'en_US');
  return fallback !== null && fallback.enabled && fallback.archivedAt === null ? fallback : null;
}
