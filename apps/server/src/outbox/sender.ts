// SPDX-License-Identifier: MIT
/**
 * THE SENDER — what turns an app's queued outbox rows into email.
 *
 * A row the producers (or the desk's "Send now") left `queued` is rendered
 * with the template its kind names, in the row's language and the venue's
 * clock — the nearest of Adminium's languages for the words, the row's own
 * tag for its dates, times and money (`en-GB` reads "09:30") — and handed to
 * the mail queue; the row then reads `sent`, `failed`
 * or `skipped`, with a sentence saying why. It runs as a job right after a
 * row is queued and as a sweep once a minute, so a row queued by hand, or
 * left behind by a restart, goes too.
 *
 * ── WHAT A TEMPLATE READS ──────────────────────────────────────────────────
 * Every link of the outbox by its name (`appointment.*`, `patient.*`), and
 * what each linked row points at, under the link (`recall.clinician.*`) and
 * on its own when nothing else has that name (`clinician.*`, `visit_type.*`
 * through the appointment). The settings row as `practice.*`. `recipient.name`
 * and `recipient.first_name` (a first visit has no `patient.*`). A time in
 * five forms (`x`, `x.date`, `x.time`, `x.day_month`, `x.relative_day`) and a
 * row's `time_range`; money in the connection's currency; `manage_url` and
 * `booking_url` on the app's guest side — its own host when it has one, else
 * the server's public address, else no link at all: a job has no request to
 * guess an address from.
 *
 * A column that holds nothing reads as an empty value, not an unknown one: a
 * paragraph (or a list item) holding only a visit's optional reason is then
 * left out of the email, where it would otherwise print `{{…}}` to a patient.
 * A name nothing fills — no row has it, the row has no such link, or the
 * column is kept from emails — is never sent as `{{…}}`: the row is `failed`,
 * with a sentence naming the variable. It is a mistake in the template (or a
 * row missing what it needs), and a message that says so gets fixed; a mail
 * that says "open the handover: …#{{project.share_token}}" has already gone.
 * What every message may read is always filled, empty when there is nothing:
 * the recipient's name (a client with none on file is greeted "Hello ,"
 * rather than not greeted at all), the practice's columns without a settings
 * row, a visit's time range without an end.
 *
 * ── A CODE ─────────────────────────────────────────────────────────────────
 * The code a shared link opens a row with (a project's `share_token`: a
 * `claim: { by: 'token' }`, `public-api/share-codes.ts`) opens a page to
 * whoever holds it, so an email carries one only to the person it belongs
 * to: the message goes to the address the recipient's own row keeps (as the
 * sign-in link does), and the row the code is on is that person's — it is
 * their row, or it links to it by the link the recipient is named by
 * (`project.client_id`). A message a person addressed by hand to another
 * address, one that links one client and another client's project, or one
 * sent to a setting's address carries no such code: it fails, with a
 * sentence naming the variable, and never hands a link to someone it does not
 * belong to. The practice's settings row is nobody's, and its links' codes
 * never go. A code no link opens anything with — a booking's reference, which
 * a receipt prints for whoever the desk sends it to — is printed like any
 * other value.
 *
 * ── WHERE IT GOES ─────────────────────────────────────────────────────────
 * The row's own address. A row that names none — one a desk queued by hand,
 * linking the patient whose email it may not read — goes where its
 * recipient link says, as the producers would have addressed it, and the
 * address is written into the row when it is sent. Still none: `skipped`,
 * "No email on file".
 *
 * ── WHAT IS NEVER SENT ─────────────────────────────────────────────────────
 * An address that is not one (`skipped`); an address on a reserved domain —
 * `example.*`, `.test`, `.invalid`, `.localhost`, `.example` — which is what
 * every sample address uses (`skipped`); a row the app's sample ledger lists,
 * whatever its address (`skipped`); a template with an HTML block, whose
 * values would go out unescaped with what a stranger typed in them
 * (`failed`); anything of an app that is switched off (left `queued` until
 * it is switched on).
 *
 * ── WHEN ───────────────────────────────────────────────────────────────────
 * A `queued` row goes once its due moment has come (a row with none goes at
 * once): a batched message waits for its window to close, and a message a
 * producer queued for later waits for its day. A `held` row never goes until
 * a person approves it — and approving one whose day is still ahead, or was
 * never worked out, sends it now. A row an import or an undo brings in is
 * never `queued` (`moves.ts`): it waits for a person like a held one. Just
 * before a row goes it is judged again, as the minute scan judges
 * it: skipped when the row it is about no longer needs it (paid, void),
 * skipped as overtaken when a later message of its group has come due, and
 * kept back when its due has moved ahead.
 *
 * ── THE WORDING ────────────────────────────────────────────────────────────
 * A person approving a held message may rewrite it: `body_override` is sent
 * in place of the template's blocks as plain paragraphs (never an HTML block),
 * `subject_override` in place of its subject, on one line.
 *
 * ── A SIGN-IN LINK ─────────────────────────────────────────────────────────
 * `{{signInLink}}` is minted here, at send time, for the person the outbox's
 * recipient names — and only when the address the message goes to is that
 * person's own address as it is now. Otherwise it is empty
 * (`sign-in-link.ts`).
 *
 * ── ONCE ───────────────────────────────────────────────────────────────────
 * One app's rows are sent under the producers' lock, re-read inside it and
 * changed only while still `queued`, so two instances never send a row
 * twice. `sent` means handed to the mail queue; a message that then fails
 * for good turns the row `failed` (`markUndelivered`), with the reason. So a
 * queued row that says when it was sent and records no failure was sent
 * already — queued again by a door that skipped the moves' check — and is
 * put back to `sent`, never sent twice.
 *
 * ── A DOCUMENT IT CARRIES ──────────────────────────────────────────────────
 * A template that says `attach: { kind, link }` carries a document of the row
 * that link names: the app's profile of that kind draws it (or hands back the
 * one already drawn while the row is unchanged), right after the row is
 * claimed and before its email is queued. The PDF where the add-on made one,
 * else the HTML print copy (text a PDF cannot set: Arabic, Chinese). No
 * document — the add-on detached, its feature off, the add-on refusing, the
 * file too large — and the message is `failed`, saying why: it never goes
 * without what it was meant to carry.
 *
 * ── AFTER IT IS SENT ───────────────────────────────────────────────────────
 * A producer's `onSent` change (the third reminder pauses the project) is made
 * AFTER the message's status is committed, through the ordinary write, and
 * announced like any write — never inside the send: a refusal there would
 * roll the status back and the next sweep would send the reminder again. It
 * is recorded on the message (`effect_at`, or `effect_error` with the
 * refusal), and the sweep tries again a change that failed for another
 * reason, for a day after the send.
 */
import { grantKeyOf, installOnConnection, installsOf } from '../installs/resolve.js';
import { recordIsTable } from '../installs/table-id.js';
import { guestBase as guestBaseOf, staffBase as staffBaseOf } from '../public-api/guest-base.js';
import { shareCodesOn, type ShareCodes } from '../public-api/share-codes.js';
import { linkedRowsOf, withheldColumns, withholdRulesOf, type TableWithholds, type WithholdReader } from '../public-api/withhold.js';
import { withholdsOn } from '../public-api/withholds-on.js';
import { forgetsOn, type TableForgets } from '../public-api/forgets-on.js';
import { toForgotten } from './forgotten.js';
import {
  GROUPED_FORM,
  ONLY_WITH,
  ONLY_WITHOUT,
  WITH_ATTACHMENT,
  blocksShownFor,
  groupedCode,
  placeholderNames,
  placeholderPattern,
  requiredPlaceholderNames,
  showWhenNames,
  statusLinkNeeded,
  textNeedsStatusLink,
  codeNamesIn,
  isCodeColumn,
  isTextKind,
  isWaitingKind,
  mailClassOf,
  mailPurposeOf,
  printsSurveyLink,
  STATUS_LINK_VARIABLE,
  SURVEY_LINK_VARIABLE,
  REVIEW_LINK_VARIABLE,
  STOP_LINK_VARIABLE,
  RECORDS_EXPIRING_KIND,
  storedReaderRowsSchema,
  publicDocumentsOf,
  readerRowsOf,
  type AppManifest,
  type Outbox,
  type OutboxProducer,
} from '@adminium/manifest';
import { CUSTOMER_KEY_PURPOSE, MAIN_SURFACE, addOnSettingsRepo, rowSurfacesRepo, appOutboxesRepo, appTablesRepo, connectionTenantConfig, filesRepo, jobsRepo, overridesRepo, settingsRepo, textTemplatesRepo, usersRepo, type MetaDb, type RecordRef } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { resolveColumnOptions, resolveEnumLabels, type EffectiveColumn } from '../connections/effective-schema.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { slotInstant } from '../crud/capacity-guard.js';
import { pkLabel } from '../crud/records.js';
import { settingsRow } from '../crud/settings-row.js';
import { storedIdentityOf } from '../legal/identity.js';
import { installLegalVars, rowLegalVars } from '../legal/mail-vars.js';
import { legalInstallOf, legalWordOf } from '../legal/store.js';
import { shippedTemplateOf, withMustCarry } from './must-carry.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { rowPictures, type ReadRow } from './row-pictures.js';
import type { Row } from '../crud/mask.js';
import type { RecordWriteService, UpdateRecordInput } from '../crud/write-service.js';
import { bindWriteValue, normalizeWriteValue } from '../crud/write-values.js';
import { resolveEmailTemplate } from '../email/builtins.js';
import { addOnAvailability, appDocumentDetached, appDocumentOff, appProfileFor } from '../documents/app-documents.js';
import { appUrlsFor } from './app-url.js';
import { addOnTablesFor } from '../apps/add-on-tables.js';
import { listedReductions, type ListedColumns } from '../crud/adjust/listed.js';
import { storedTableRef, tableRefIndex } from '../apps/table-ref.js';
import { anyOwed, settleOwed } from '../documents/dues.js';
import { mailedFilesOf } from '../documents/files.js';
import { isOfIssue, type Paper } from '../documents/holders.js';
import { whyNot } from '../documents/originals.js';
import { renderDocument, type DocumentWithhold, type RenderDeps } from '../documents/render.js';
import { EMAIL_SEND_JOB_KIND, enqueueEmail, emailRuntimeSecret, fromOf, replyToOf, withOverride, type EmailSendReport, type EnqueueEmailInput } from '../email/send.js';
import type { MailDoorReachFacts } from '../email/door-reach.js';
import { resolveMailSender } from '../email/workspace-sender.js';
import {
  createMarketingMail,
  DEFAULT_MARKETING_PURPOSE,
  marketingRefusalSentence,
  marketingSkipSentence,
  saidNoSentence,
  HARD_BOUNCED_SENTENCE,
  STOP_LINK_UNREACHABLE_SENTENCE,
  STOPPED_FOR_PURPOSE_SENTENCE,
  type MarketingMail,
} from '../email/marketing.js';
import { PLAIN_RECIPIENT } from '../email/plain-address.js';
import { existingCustomer, invitedPerson, recipientPerson } from './marketing.js';
import { bareAddress } from '../email/document.js';
import type { EmailCalendarPart, EmailSendAttachmentRef } from '../email/types.js';
import { AppError } from '../errors.js';
import { bcp47, formatTag, proseNumber } from '../i18n/bcp47.js';
import { recipientLocale, translatorIn } from '../i18n/server-i18n.js';
import type { JobRegistry } from '../jobs/registry.js';
import { negotiateLocale } from '../plugins/surfaces.js';
import { QR_MAX_BYTES, qrCarries } from '../qr/index.js';
import type { EffectsAnnouncement } from '../states/effects.js';
import { outboxContext, outboxEffectContext } from './context.js';
import { usableLanguage } from './language.js';
import { rehearsalRowOwner, TEST_MARK } from '../payments/rehearsal-state.js';
import { holds, isSampleRow, verdictsFor, type LiveOutbox, type OutboxLogger } from './producers.js';
import { addressFor, numberOnFile, plausibleAddress, referenced, rowOf, type Addressed } from './recipient.js';
import type { TextDelivery, TextPrepared, TextSendPath, TextSendReport } from '../sms/send/index.js';
import { textBusinessName } from '../sms/text-name.js';
import { TEXT_EARLIER_OPEN, TEXT_NO_NUMBER, TEXT_NO_WORDS, TEXT_NOT_CHECKED, TEXT_NOT_CONNECTED, TEXT_NOT_PREPARED, TEXT_NOT_QUEUED, TEXT_REHEARSAL, TEXT_SAMPLE, textLineCode, textReasonCode, textReasonSentence, textRowMark, textWaitingSentence } from './text-words.js';
import { columnRecipientOf } from './column-recipient.js';
import { mailReaders, ReaderEntryGone, type MailReaders } from './as-reader.js';
import { leftOut } from './except.js';
import { staffReplyTo } from './staff-reply-to.js';
import { CALENDAR_GOOGLE_VARIABLE, CALENDAR_OUTLOOK_VARIABLE, calendarPartFor } from './calendar-part.js';
import { reviewLinkFor } from './review-link.js';
import { statusLinkFor, statusLinkKind, statusLinkShut, statusLinkWithout, wentWithoutLink } from './status-link.js';
import { invitationOf, invitationPerson, keepSurveyToken, SURVEY_LINK_SKIPS, surveyLinkFor, type SurveyLink } from './survey-link.js';
import { peopleNames } from '../widget-data/people-names.js';
import type { SignInLinkMinter } from './sign-in-link.js';
import { dropReason, producerOf, settingReader, skipSentence, sourceOf } from './timing.js';
import { PAYMENT_HOLD_RETRY_MS, createPaymentHolds, paymentHoldSentence } from '../payments/reminder-hold.js';
import { createMemoryHolds } from './memory-holds.js';
import { OBJECT_LINK_VARIABLE } from '../leads/object-token.js';
import { isDemoPersonAddress } from '../lead-sources/demo-seam.js';
import { ERASED_DOMAIN } from '../privacy/erase-values.js';
import { UNTOLD_UNJUDGED_SENTENCE, UntoldUnjudgedError, untoldSentence } from '../leads/people.js';
import type { TellMail } from '../leads/tell.js';
import type { ResolvedKey } from '../public-api/resolve.js';
import { yesNo } from '../automations/yes-no.js';

/** The job that sends one app's queued rows now. */
export const OUTBOX_SEND_JOB_KIND = 'app-outbox-send';
/** The retry of the change a sent message makes (`onSent`), when making it failed for a passing reason. */
export const OUTBOX_EFFECT_JOB_KIND = 'app-outbox-effect';
/** The look at a pass that began and never said that it ended: the server stopped in the middle. */
export const OUTBOX_UNFINISHED_JOB_KIND = 'app-outbox-unfinished';
/** So long after a pass began it is looked at. */
export const OUTBOX_UNFINISHED_AFTER_MS = 15 * 60_000;
/** The once-a-minute sweep over every app's queued rows. */
export const OUTBOX_SWEEP_SCHEDULE_NAME = 'app-outbox-sweep';
/** Rows sent per app per pass; the next pass takes the rest. */
export const OUTBOX_BATCH = 50;

const DAY_MS = 86_400_000;
/** How long an app's manifest facts are trusted: an update shows up within it. */
const FACTS_TTL_MS = 5_000;

/** What a template needs of the installed app's manifest. */
interface AppFacts {
  /** The add-ons it requires. */
  requires: string[];
  /** Its client side's routes, by name: where a sign-in link may lead. */
  routes: Record<string, string>;
  /** The document each of its templates carries, by template key; `optional`: sent without it when no add-on draws its kind. */
  attach: Record<string, { kind: string; link: string; optional?: true }>;
  /** The outbox link naming the booking each template's calendar entry is of, by template key. */
  calendar: Record<string, string>;
  /** The manifest as installed, for whether a document is switched on. */
  manifest: AppManifest | null;
}
/** The longest `error` sentence written, so a narrow column still takes it. */
const ERROR_MAX = 120;

/** Of a server nobody says anything about: no link of a page strangers open goes out. */
const UNREACHED: MailDoorReachFacts = { networkFeatures: false, desktop: false, trustProxy: false };

export interface OutboxSenderDeps {
  /** A public demo keeps every mail instead of sending it, so one to an address for examples is written too: its people have no other. */
  keepsMail?: boolean | undefined;
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  writes: RecordWriteService;
  live: () => Promise<LiveOutbox[]>;
  /** Waited for before a box's messages are read: the times they go by are put right first. */
  timesRight?: ((box: LiveOutbox, now: number) => Promise<void>) | undefined;
  logger?: OutboxLogger | undefined;
  /** The host an app's guest side is served on, when the operator mapped one. */
  hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
  /**
   * A record's live pay link (`{{pay_url}}`): an invoice's reminder carries the
   * link to pay it. Null when the record cannot be paid online now.
   */
  payLinkFor?: ((entity: RecordRef) => Promise<string | null>) | undefined;
  /**
   * A rehearsal mail's test pay link (`{{pay_url}}`) for a row of that very
   * rehearsal, made for the person rehearsing (`by`) on the app's own payable
   * (`appKey`). A rehearsal mail never carries a live link, and no other mail
   * a test one. Null when the row cannot be paid.
   */
  rehearsalPayLinkFor?: ((entity: RecordRef, appKey: string, by: string) => Promise<string | null>) | undefined;
  /** The host an app's staff side is served on, when the operator mapped one (`{{staff_url}}`). */
  staffHostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
  /** Tell the screens watching the log that a row changed. */
  announce?: ((connectionId: string, table: ResolvedTable, row: Row) => void) | undefined;
  /**
   * A row an `onSent` change wrote, as every write is announced: the rules,
   * the other producers (a paused project's notice) and the screens hear it.
   */
  emit?: ((event: RecordWriteEvent) => Promise<void>) | undefined;
  /**
   * The rows an `onSent` change's move moved too (`states.effects`), told as
   * changes of their own — audited as the outbox's, heard by the rules and
   * the screens — as every write's effects are (`states/effects.ts`).
   */
  announceEffects?: ((input: EffectsAnnouncement) => Promise<void>) | undefined;
  /**
   * The document pipeline, for an email that carries a document (a
   * template's `attach`); with none, such an email fails and says so.
   */
  documents?: (() => RenderDeps | undefined) | undefined;
  /** The app's customer key as it stands, which a mail judged for its reader (`readsAs`, `from.entry`) is read through; none: such a mail never goes. */
  customerKeyOf?: ((appKey: string, connectionId: string) => Promise<ResolvedKey | null>) | undefined;
  /** Mints `{{signInLink}}`; with none, the variable is empty. */
  signInLinks?: SignInLinkMinter | undefined;
  /** The mail layer's secret; the composition's own when absent. */
  secret?: string | undefined;
  /**
   * Marketing mail's checks and carry (`email/marketing.ts`): a kind the app
   * classes `marketing` skips the do-not-email list and those with no basis,
   * is refused while the sender is not ready, and carries the unsubscribe
   * link and the locked footer. Made from `meta` and the secret when absent.
   */
  marketing?: MarketingMail | undefined;
  /** What the page behind a private link is opened by (`email/door-reach.ts`). Absent: nobody knows, and no status link goes out. */
  reach?: MailDoorReachFacts | undefined;
  /** Whether user mail goes out now (false once a trial has ended): while not, queued rows stay queued. */
  userMail?: (() => boolean) | undefined;
  /**
   * A found person's tell mail (`leads/tell.ts`): its template, its Object
   * link, and their found person's row marked told or not. Absent: an add-on's
   * `tell` kind is sent as any other.
   */
  tell?: TellMail | undefined;
  /**
   * The name of the add-on that found the person an address is, while they
   * have not been told yet (`leads/people.ts` `untoldBy`), else null: every
   * message to them but their tell mail is skipped. Asked with the outbox's
   * database: when that database's found people cannot be read it throws
   * `UntoldUnjudgedError`, and the message waits. Absent: none is skipped.
   */
  untold?: ((address: string, connectionId: string) => Promise<string | null>) | undefined;
  /**
   * The text send path (`sms/send`), for a kind `outbox.channels` names `sms`.
   * Read when a text goes, as it is composed after the sender. Null or absent:
   * no provider call is made and the row says so; email kinds never reach it.
   */
  texts?: (() => Pick<TextSendPath, 'prepare' | 'queue'> | null) | undefined;
}

export interface OutboxSender {
  /** Send one app's queued rows. Returns how many rows it settled. */
  sendApp(appKey: string, now?: number): Promise<number>;
  /** Every live app's queued rows. */
  sweep(now?: number): Promise<number>;
  /** A message sent for a row could not be delivered after every try. */
  markUndelivered(report: EmailSendReport, error: unknown): Promise<void>;
  /** The relay accepted this message: stamp its row. Only that message's, and only once. */
  markRelayAccepted(report: EmailSendReport, at: number): Promise<void>;
  /** How a text ended, or a later change: written to its row. Safe to call twice. */
  markText(report: TextSendReport, delivery: TextDelivery): Promise<void>;
  /** Whether a text waiting in the queue is still wanted by its row, and still for this number. */
  textStillWanted(report: TextSendReport, e164: string): Promise<boolean>;
  /** The retry job of a sent message's change. */
  retryEffect(input: { app: string; pk: string | number; sentAt: number }): Promise<void>;
  /** The look at the pass of `since` that never ended: a row it marked sent whose email was never queued did not go. */
  unfinished(input: { app: string; connectionId: string; since: number }): Promise<number>;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Sends an installed app's queued emails; decorated by compose. */
    outboxSender: OutboxSender;
  }
}

/**
 * What became of a row. `to` and `language` are what the sender looked up for
 * a row that named no address — written back with a `sent`, so the log says
 * where it went.
 */
type Outcome = { status: 'failed' | 'skipped'; error: string | null };
/** A row that stays queued for a later pass, saying why. */
type Waiting = { wait: string };

/** A message its reader may not read (any more): a membership ended, a row hidden or removed, somebody they hid. */
export const NOT_THEIRS = 'They may no longer read this';
/** What only a membership made in test mode opens: news of it is for members who paid. */
export const ONLY_IN_TEST = 'Only a test membership opens this, and those get no news';
/** Who may read it could not be asked: it waits, and never goes unjudged. */
export const READER_UNASKED = 'Waiting: who may read this could not be asked';
/** A mail made of its reader's own rows, with none of them. */
export const NOTHING_TO_TELL = 'Nothing to tell them';

/** What a mail judged for its reader is made of: the row it is about as they read it, and their lists by block. */
interface Judged {
  about?: { table: ResolvedTable; pk: Row; row: Row } | undefined;
  lists: Map<string, { table: ResolvedTable | null; rows: Row[] }>;
}

/** How long a message waits when whether its person has been told yet could not be checked. */
const UNTOLD_WAIT_MS = 60_000;
/** How long a message waits for the original of the row it is about, and how often that is looked at. */
const ORIGINAL_WAIT_MS = 5 * 60_000;
const ORIGINAL_AGAIN_MS = 5_000;

/** A row made ready to go: its email, and what the claim writes back (the address and language looked up). */
/** Whose codes an email may carry: one row of the recipient's table. */
interface CodeHolder {
  table: string;
  id: unknown;
}

interface Prepared {
  to: string;
  /** The person the message goes to, as a document it carries is drawn for (null: nobody's, every held row's columns empty). */
  reader: WithholdReader | null;
  /** It goes to an address of the business itself, kept in a setting: whose a document is does not matter there. */
  toOffice: boolean;
  /** The key the message reads through: a person's sign-in key, the row's own link emailed to that address, or none. */
  readerKey?: string | undefined;
  email: Omit<EnqueueEmailInput, 'report' | 'dedupeKey'>;
  recordTo?: string;
  language?: string;
  /** What a named survey's invitation keeps of the link the email carries: written once the message is claimed. */
  survey?: NonNullable<SurveyLink['keep']>;
  /** What its row says beside `sent`: it went without its status link, and why. */
  note?: string;
}

type AnyUpdateQuery = Parameters<NonNullable<UpdateRecordInput['refine']>>[0];

/** Every `{{name}}` a template reads, wherever it is written in it: with a backup (`{{name|backup}}`) or without. */
export function placeholders(parts: readonly unknown[]): Set<string> {
  return new Set(placeholderNames(parts));
}

/** The names a template must be given: written somewhere with no backup of their own. */
export function requiredPlaceholders(parts: readonly unknown[]): Set<string> {
  return new Set(requiredPlaceholderNames(parts));
}

/**
 * A template with each block tied to a value (`showWhen`) settled for this
 * reader: left out, or saying its other words, when the value is not there —
 * missing, blank, or held back from this reader. The mark is taken off what
 * stays, so nothing later settles it a second time against other values.
 */
export function withConditionsSettled<T extends { blocks: readonly unknown[] }>(template: T, vars: Readonly<Record<string, string>>, withheld: ReadonlySet<string>): T {
  if (showWhenNames(template.blocks).length === 0) return template;
  const seen = Object.fromEntries(Object.entries(vars).filter(([name]) => !withheld.has(name)));
  const blocks = blocksShownFor(template.blocks, seen).map((block) => {
    if (typeof block !== 'object' || block === null) return block;
    const { showWhen: _when, otherwise: _otherwise, ...rest } = block as Record<string, unknown>;
    return rest;
  });
  return { ...template, blocks };
}

/**
 * Why an email that names a value nobody holds is not sent: a column hidden
 * from emails (a secret, a personal column of a linked row), a link the row
 * does not have, a name no row has. The variable is named, so the template —
 * or the row — is what gets fixed.
 */
export function unfilledSentence(names: readonly string[]): string {
  const listed = names.slice(0, 3).map((name) => `{{${name}}}`).join(', ');
  const more = names.length > 3 ? ` and ${String(names.length - 3)} more` : '';
  return sentence(`Not sent: nothing fills ${listed}${more}`);
}

/**
 * Why an email that would carry a code to someone it does not belong to is
 * not sent: the address is not the one on file of the person whose row holds
 * the code.
 */
export function codeWithheldSentence(names: readonly string[]): string {
  const listed = names.slice(0, 2).map((name) => `{{${name}}}`).join(', ');
  return sentence(`Not sent: ${listed} is a code, and goes only to the address on file of the person it belongs to`);
}

/** Why an email whose list of rows cannot be read is not sent: never without its list. */
export const LIST_UNREADABLE = 'Not sent: the email lists rows from a table or link that is not there';

/** Whether a value fills a QR code: empty (no code is drawn), or text a QR code carries. */
const fitsQr = (value: string | undefined): boolean => value === undefined || value === '' || qrCarries(value);

/** A whole `{{<name>.qr}}`: what an image draws as a QR code. */
const QR_WHOLE = /^\{\{\s*([A-Za-z0-9_.-]+\.qr)\s*\}\}$/;

/** The names a template's blocks draw as QR codes: an image's `qr`, a list's row image. */
function drawnQrCodes(blocks: readonly Record<string, unknown>[]): Set<string> {
  const out = new Set<string>();
  for (const block of blocks) {
    const data = (typeof block['data'] === 'object' && block['data'] !== null ? block['data'] : {}) as Record<string, unknown>;
    const row = (typeof data['row'] === 'object' && data['row'] !== null ? data['row'] : {}) as Record<string, unknown>;
    const source = block['block'] === 'email.image' ? data['qr'] : block['block'] === 'email.rows' ? row['image'] : undefined;
    const found = typeof source === 'string' ? QR_WHOLE.exec(source.trim()) : null;
    if (found !== null) out.add(found[1]!);
  }
  return out;
}

/** Why an email whose QR code would hold too much text is not sent. */
export function qrTooLongSentence(names: readonly string[]): string {
  const listed = names.slice(0, 2).map((name) => `{{${name}}}`).join(', ');
  return sentence(`Not sent: ${listed} holds more than a QR code carries (${String(QR_MAX_BYTES)} bytes)`);
}

/** The same address, as a sign-in link or a code is sent to it: the same characters, or the same ASCII letters in another case. */
function sameAddress(stored: string, to: string): boolean {
  const ascii = (text: string) => /^[\x21-\x7e]+$/.test(text);
  return stored === to || (ascii(stored) && ascii(to) && stored.toLowerCase() === to.toLowerCase());
}

/**
 * A person's wording with every placeholder the template does not read taken
 * out: written plainly or with a backup (`{{name|words}}`), the name is what
 * is judged. Read with the renderer's own pattern, so there is no spelling
 * this leaves in and the renderer then fills.
 */
export function onlyReads(text: string, reads: ReadonlySet<string>): string {
  return text.replaceAll(placeholderPattern(), (whole, name: string) => (reads.has(name) ? whole : ''));
}

/**
 * Whether an address is on a domain reserved for examples and tests (RFC 2606,
 * RFC 6761): `example.<anything>`, or a `.test`, `.invalid`, `.localhost` or
 * `.example` name.
 */
export function reservedAddress(address: string): boolean {
  const domain = address.trim().toLowerCase().split('@').pop()?.replace(/\.$/, '') ?? '';
  const labels = domain.split('.');
  const top = labels[labels.length - 1] ?? '';
  return labels[0] === 'example' || ['test', 'invalid', 'localhost', 'example'].includes(top);
}

const sentence = (text: string) => (text.length <= ERROR_MAX ? text : `${text.slice(0, ERROR_MAX - 1)}…`);

/** Whole days from one `YYYY-MM-DD` to another. */
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** `YYYY-MM-DD` of an instant on a clock. */
function dayOn(instant: Date, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone }).format(instant);
}

/** A date-only value as `YYYY-MM-DD`, whatever the driver handed back. */
function dateOnly(value: unknown): string | null {
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? ''));
  return match?.[1] ?? null;
}

/**
 * "Yes" and "No" in each language Adminium ships, by the language's tag
 * (`zh` reads the same in both scripts). A yes/no is a word a reader reads,
 * never `true` or `1`; a language not here reads English, as its template does.
 */
const YES_NO: Readonly<Record<string, readonly [yes: string, no: string]>> = {
  en: ['Yes', 'No'],
  de: ['Ja', 'Nein'],
  fr: ['Oui', 'Non'],
  da: ['Ja', 'Nej'],
  cs: ['Ano', 'Ne'],
  ar: ['نعم', 'لا'],
  zh: ['是', '否'],
};

/** How a row's values read in one language, on one clock, in one currency. */
export function valueForms(input: { locale: string; zone: string; currency: string | null; now: number }) {
  const tag = bcp47(input.locale);
  const [yes, no] = YES_NO[tag.split('-')[0]!.toLowerCase()] ?? YES_NO['en']!;
  const on = (opts: Intl.DateTimeFormatOptions, zone = input.zone) => new Intl.DateTimeFormat(tag, { ...opts, timeZone: zone });
  const full = on({ dateStyle: 'full', timeStyle: 'short' });
  const date = on({ dateStyle: 'full' });
  const time = on({ timeStyle: 'short' });
  const dayMonth = on({ day: 'numeric', month: 'long' });
  const weekday = on({ weekday: 'long' });
  const relative = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' });
  const today = dayOn(new Date(input.now), input.zone);

  /** Today, tomorrow, a weekday within the week, else the day and month. */
  const relativeDay = (instant: Date): string => {
    const days = Math.round((Date.parse(`${dayOn(instant, input.zone)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
    if (days === 0 || days === 1 || days === -1) return relative.format(days, 'day');
    if (days > 1 && days < 7) return weekday.format(instant);
    return dayMonth.format(instant);
  };

  return {
    /** The language these forms are in, as it was asked for. */
    locale: input.locale,
    /** A time: itself and its four other forms. */
    instant(prefix: string, value: unknown): Record<string, string> {
      const instant = slotInstant(value);
      if (instant === null) return {};
      return {
        [prefix]: full.format(instant),
        [`${prefix}.date`]: date.format(instant),
        [`${prefix}.time`]: time.format(instant),
        [`${prefix}.day_month`]: dayMonth.format(instant),
        [`${prefix}.relative_day`]: relativeDay(instant),
      };
    },
    /** A calendar day: no clock, so no zone moves it. */
    day(prefix: string, value: unknown): Record<string, string> {
      const day = dateOnly(value);
      if (day === null) return {};
      const noon = new Date(`${day}T12:00:00Z`);
      return {
        [prefix]: on({ dateStyle: 'full' }, 'UTC').format(noon),
        [`${prefix}.day_month`]: on({ day: 'numeric', month: 'long' }, 'UTC').format(noon),
        // Whole days from it to today on the venue's calendar: "47 days past due".
        [`${prefix}.days_since`]: proseNumber(daysBetween(day, today), tag),
      };
    },
    range(from: Date, to: Date): string {
      return time.formatRange(from, to);
    },
    /** A number as the language writes one, exactly as stored and no longer: "8.25", never "8.250". */
    number(value: unknown): string {
      const exact = decimalText(value);
      return exact === null ? String(value ?? '') : new Intl.NumberFormat(tag, { maximumFractionDigits: 20 }).format(exact as unknown as number);
    },
    /** A number of hundredths as a percentage: 8.25 → "8.25%" ("8,25 %" in German). */
    percent(value: unknown): string {
      const exact = decimalText(value);
      return exact === null ? String(value ?? '') : new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 20 }).format(`${exact}E-2` as unknown as number);
    },
    /** A time of day kept as text (`15:00`) in the reader's clock: "3:00 PM" in the US, "15:00" in Britain. */
    clock(value: unknown): string {
      const found = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(String(value ?? '').trim());
      if (found === null) return String(value ?? '');
      return on({ hour: 'numeric', minute: '2-digit' }, 'UTC').format(new Date(Date.UTC(2000, 0, 1, Number(found[1]), Number(found[2]))));
    },
    /** A yes/no as the reader says it: "Ja", "Non", "نعم"; anything that is neither, as it is. */
    yesNo(value: unknown): string {
      const answer = yesNo(value);
      return answer === null ? String(value ?? '') : answer ? yes : no;
    },
    /** An amount in the row's own currency when it names one, else the connection's. */
    money(value: unknown, own: string | null = null): string {
      const amount = Number(value);
      if (!Number.isFinite(amount)) return String(value ?? '');
      const currency = own ?? input.currency;
      return currency === null
        ? new Intl.NumberFormat(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
        : new Intl.NumberFormat(tag, { style: 'currency', currency }).format(amount);
    },
  };
}

/** A stored number as exact decimal text (a driver's `"8.250"`, SQLite's `8.25`), or null for one that is not a number. */
function decimalText(value: unknown): string | null {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(text) ? text : null;
}

/**
 * Where a sign-in link leads once the reader is in: the client-side route
 * named like the link the message is about (`invoice` → `/invoices/:id`,
 * filled with that row's id), else like any other link it names. Only a path
 * of the app's own manifest — starting with one `/`, with at most one
 * parameter — ever; never a URL. Undefined for none.
 */
export function routeFor(box: LiveOutbox, routes: Readonly<Record<string, string>>, row: Row, producer: OutboxProducer | undefined): string | undefined {
  const links = Object.entries(box.definition.links ?? {});
  const ordered = [...links.filter(([, column]) => column === producer?.link), ...links.filter(([, column]) => column !== producer?.link)];
  for (const [name, column] of ordered) {
    const path = routes[name];
    const id = row[column];
    if (path === undefined || id === null || id === undefined) continue;
    const params = path.match(/:[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    if (!/^\/(?!\/)/.test(path) || path.includes('://') || path.includes('\\') || params.length > 1) continue;
    return params.length === 0 ? path : path.replace(params[0]!, encodeURIComponent(String(id)));
  }
  return undefined;
}

/** A choice's label in the message's language (`card` → "Karte"), from the labels the app gave the column. */
type ChoiceLabels = (tableId: string, column: string, value: string) => string | undefined;

/**
 * The labels an app gave its choice columns on a connection, each read in
 * one language: the enum labels and a column's own listed values, in every
 * language the app shipped them.
 */
async function choiceLabels(meta: MetaDb, connectionId: string): Promise<(locale: string) => ChoiceLabels> {
  const rows = (await overridesRepo(meta).listForConnection(connectionId, { status: 'active' })).filter(
    (row) => (row.op === 'column.enumLabels' || row.op === 'column.options') && row.columnName !== null,
  );
  return (locale) => {
    const resolved = new Map<string, Record<string, string>>();
    for (const row of rows) {
      const key = `${row.tableName}\u0000${row.columnName!}`;
      const into = resolved.get(key) ?? {};
      if (row.op === 'column.enumLabels') Object.assign(into, resolveEnumLabels((row.value as { labels?: unknown }).labels, locale));
      else {
        const options = resolveColumnOptions(row.value, locale);
        if ('values' in options) for (const item of options.values) if (item.label !== undefined && item.label !== '') into[item.value] = item.label;
      }
      resolved.set(key, into);
    }
    return (tableId, column, value) => resolved.get(`${tableId}\u0000${column}`)?.[value];
  };
}

/** No column left empty for a holder. */
const NOTHING_BLANK: ReadonlySet<string> = new Set();

/** The columns of a row a message prints empty, because the row's holder is someone the message does not go to. */
type BlankOf = (table: ResolvedTable, record: Row) => Promise<ReadonlySet<string>>;

/**
 * A REHEARSAL'S MAIL (`payments/rehearsal.ts`): one about a row the person
 * rehearsing made, addressed to them alone and marked TEST. `rows` says
 * whether a row is one of that very rehearsal's — noted as theirs when it was
 * made, and still one of the app's sample rows — whose codes the mail may
 * carry to them, and which may get a test pay link. Every other row's codes
 * are held back as in any mail; a real customer's row is never one.
 */
interface RehearsalMail {
  userId: string;
  rows: (table: ResolvedTable, record: Row) => Promise<boolean>;
}


/** What a template reads, and the codes held back from it. */
interface WrittenValues {
  vars: Record<string, string>;
  withheld: Set<string>;
  /** Each row put, by the name the template reads it under: what a picture from a row's file column is checked against. */
  read?: Map<string, ReadRow>;
  /** `<name>.name` of each staff column put, by the id it holds: named by {@link namePeople}. */
  people?: Map<string, string>;
}

/**
 * THE PERSON A STAFF COLUMN NAMES, by name (`{{visit.rep_id.name}}`): the
 * display name the people list gives them, and nothing else of them — never
 * an address, a role or a status. Only somebody the people list names is
 * named (here already, or the sample's): a person suspended, only invited or
 * removed, and an id that is nobody's, read empty. The ids are only those of
 * columns the message already prints.
 */
async function namePeople(meta: MetaDb, out: WrittenValues): Promise<void> {
  const people = out.people;
  if (people === undefined || people.size === 0) return;
  const names = await peopleNames(meta, [...people.values()]);
  for (const [name, id] of people) out.vars[name] = names.get(id) ?? '';
  people.clear();
}

/**
 * Whether a row is the code holder's: their own, or one that links to them —
 * by the link the outbox names its recipient by (`client_id`) where the row
 * has one, else by every link it has to their table, all agreeing. A project
 * with an owner and a referrer is the owner's.
 */
function holdersOf(box: LiveOutbox, view: SnapshotView, holder: CodeHolder | null): (table: ResolvedTable, record: Row) => boolean {
  return (table, record) => {
    if (holder === null) return false;
    const key = table.primaryKey[0];
    if (table.id === holder.table && key !== undefined && String(record[key]) === String(holder.id)) return true;
    const links = [...table.columns.keys()].filter((column) => referenced(view, table.id, column) === holder.table);
    const via = box.definition.recipient.via;
    const deciding = links.includes(via) ? [via] : links;
    return deciding.length > 0 && deciding.every((column) => record[column] !== null && record[column] !== undefined && String(record[column]) === String(holder.id));
  };
}

/** Whose a row's codes are for this mail: the code holder's rows, and in a rehearsal's mail that rehearsal's own rows too. */
function holdersFor(box: LiveOutbox, view: SnapshotView, holder: CodeHolder | null, rehearsal: RehearsalMail | null): (table: ResolvedTable, record: Row) => Promise<boolean> {
  const holders = holdersOf(box, view, holder);
  return async (table, record) => holders(table, record) || (rehearsal !== null && (await rehearsal.rows(table, record)));
}

const NUMBER_TYPES: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);
/** A wall time of day kept as text: `15:00`, `09:30:00`. */
const CLOCK_TEXT = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

/**
 * The forms a column's value is read in besides itself, by what the column
 * holds: a number as a number, a percentage and an amount of money in the
 * message's language (`{{order.tax_rate.percent}}` is "8.25%" on every engine,
 * never "8.250"); a choice by its label (`{{order.paid_method.label}}` is
 * "Card", not "card"); a time of day kept as text in the reader's clock; and a
 * code as its QR code (`.qr`, drawn at delivery) and in groups of four
 * (`.grouped`). Every form is there, empty,
 * when the value is.
 */
function extraForms(
  column: { logicalType: string; name: string },
  effective: EffectiveColumn | undefined,
  value: unknown,
  forms: ReturnType<typeof valueForms>,
  currency: string | null,
  /** A choice's label in the message's language, when the app gave one. */
  labelled?: (value: string) => string | undefined,
): Record<string, string> {
  const empty = value === null || value === undefined;
  const out: Record<string, string> = {};
  if (NUMBER_TYPES.has(column.logicalType) || effective?.semantics?.primary === 'money') {
    out['number'] = empty ? '' : forms.number(value);
    out['percent'] = empty ? '' : forms.percent(value);
    out['money'] = empty ? '' : forms.money(value, currency);
  }
  const hasLabels = effective?.enumLabels !== undefined || (effective?.options !== undefined && 'values' in effective.options) || column.logicalType === 'enum';
  if (hasLabels) out['label'] = empty ? '' : (labelled?.(String(value)) ?? labelOf(effective, String(value)));
  // A time of day kept as text: its clock form; an empty text column reads empty in it too.
  if (column.logicalType === 'time' || (typeof value === 'string' && CLOCK_TEXT.test(value.trim()))) out['time'] = forms.clock(value);
  else if (empty && (column.logicalType === 'text' || column.logicalType === 'varchar')) out['time'] = '';
  if (effective?.code !== undefined) out['qr'] = empty ? '' : String(value);
  // A code in groups of four, as a person reads it out (`K7QX-M2PD`).
  if (effective?.code !== undefined) out[GROUPED_FORM] = empty ? '' : groupedCode(value, effective.code.prefix ?? '');
  return out;
}

/** A choice's label: the column's own label for the value, else the value itself. */
function labelOf(effective: EffectiveColumn | undefined, value: string): string {
  const own = effective?.enumLabels?.[value];
  if (own !== undefined && own !== '') return own;
  const options = effective?.options;
  const item = options !== undefined && 'values' in options ? options.values.find((candidate) => candidate.value === value) : undefined;
  return item?.label !== undefined && item.label !== '' ? item.label : value;
}

/**
 * One row's columns as a template reads them, under `prefix`: every column
 * but a secret one or (outside the settings row) a masked one, each in its
 * forms — and a share code only when the row is the code holder's, else held
 * back by name (with its QR code). A row that keeps its own currency prints
 * its money in it.
 */
function putValues(
  out: WrittenValues,
  ctx: { forms: ReturnType<typeof valueForms>; shareCodes: ShareCodes; labels?: ChoiceLabels | undefined },
  holders: (table: ResolvedTable, record: Row) => boolean,
  prefix: string,
  table: ResolvedTable,
  record: Row,
  settingsRow = false,
  /** Columns a `withhold` keeps for the row's holder, printed empty (every form of them). */
  blank: ReadonlySet<string> = NOTHING_BLANK,
): void {
  const { vars, withheld } = out;
  const { forms } = ctx;
  const own = table.columns.has('currency') ? record['currency'] : null;
  const currency = typeof own === 'string' && /^[A-Za-z]{3}$/.test(own.trim()) ? own.trim().toUpperCase() : null;
  // A shared link's code goes only to the person whose row it is on — never from the settings row, which is nobody's.
  // A reference a `code` rule makes that no link opens anything with (a booking's) goes to anyone the message goes to.
  const codes = settingsRow || !holders(table, record) ? (ctx.shareCodes.get(table.id.slice(table.id.lastIndexOf('.') + 1)) ?? new Set<string>()) : new Set<string>();
  if (table.columns.has('starts_at')) vars[`${prefix}.time_range`] = '';
  for (const column of table.columns.values()) {
    if (column.secret || (column.masked && !settingsRow)) continue;
    const name = `${prefix}.${column.name}`;
    if (codes.has(column.name)) {
      withheld.add(name);
      withheld.add(`${name}.qr`);
      withheld.add(`${name}.${GROUPED_FORM}`);
      continue;
    }
    const value = blank.has(column.name) ? null : record[column.name];
    const effective = table.table.columns.find((c) => c.name === column.name);
    const labelled = ctx.labels === undefined ? undefined : (choice: string) => ctx.labels!(table.id, column.name, choice);
    for (const [form, text] of Object.entries(extraForms(column, effective, value, forms, currency, labelled))) vars[`${name}.${form}`] = text;
    // A staff column: the person it names, by name (`namePeople` fills it); nobody, empty.
    if ((effective as { staff?: boolean } | undefined)?.staff === true) {
      vars[`${name}.name`] = '';
      if (value !== null && value !== undefined && String(value).trim() !== '') (out.people ??= new Map()).set(`${name}.name`, String(value).trim());
    }
    if (value === null || value === undefined) {
      vars[name] = '';
      const empty =
        column.logicalType === 'timestamp' || column.logicalType === 'timestamptz'
          ? ['date', 'time', 'day_month', 'relative_day']
          : column.logicalType === 'date'
            ? ['day_month', 'days_since']
            : [];
      for (const form of empty) vars[`${name}.${form}`] = '';
      continue;
    }
    if (column.logicalType === 'timestamp' || column.logicalType === 'timestamptz') Object.assign(vars, forms.instant(name, value));
    else if (column.logicalType === 'date') Object.assign(vars, forms.day(name, value));
    // A yes/no reads as its word, whatever its name says it might be (a `paid` is no amount).
    else if (column.logicalType === 'boolean') vars[name] = forms.yesNo(value);
    else if (effective?.semantics?.primary === 'money') vars[name] = forms.money(value, currency);
    else vars[name] = value instanceof Date ? value.toISOString() : String(value);
  }
  // A visit's time as a range: to its end, or for its minutes.
  const start = slotInstant(record['starts_at']);
  const end = slotInstant(record['ends_at']) ?? (start === null || !Number.isFinite(Number(record['minutes'])) ? null : new Date(start.getTime() + Number(record['minutes']) * 60_000));
  if (start !== null && end !== null && end > start) vars[`${prefix}.time_range`] = forms.range(start, end);
}

/** An email with one more line of ours at the end of what it says, before what every mail ends with — in a person's own wording too. */
export function withLine<T extends { template?: { blocks: readonly unknown[] } | undefined; override?: EnqueueEmailInput['override'] }>(email: T, line: string): T {
  const blocks = [...(email.template?.blocks ?? [])];
  const ends = new Set(['email.divider', 'email.footer', 'email.legal']);
  let at = blocks.length;
  while (at > 0 && ends.has(String((blocks[at - 1] as { block?: unknown } | null)?.block))) at -= 1;
  blocks.splice(at, 0, { block: 'email.text', id: 'original-note', data: { text: line } });
  const body = email.override?.body;
  return {
    ...email,
    ...(email.template === undefined ? {} : { template: { ...email.template, blocks } }),
    ...(typeof body === 'string' && body.trim() !== '' ? { override: { ...email.override, body: `${body}\n\n${line}` } } : {}),
  };
}

/** A template without the blocks marked to go only with its document (`data.withAttachment`). */
function withoutAttachmentBlocks<T extends { blocks: readonly unknown[] } | undefined>(template: T): T {
  if (template === undefined) return template;
  const marked = (block: unknown) => {
    const data = typeof block === 'object' && block !== null ? (block as { data?: unknown }).data : undefined;
    return typeof data === 'object' && data !== null && (data as Record<string, unknown>)[WITH_ATTACHMENT] === true;
  };
  return { ...template, blocks: template.blocks.filter((block) => !marked(block)) };
}

/**
 * A template without the blocks whose own condition is not met: a block sent
 * only WITH a value (`data.onlyWith`) goes when that variable is filled — not
 * missing, not blank, not held back from this reader — and a block sent only
 * WITHOUT one (`data.onlyWithout`) goes when it is not. Dropped before
 * anything else looks at the blocks, so a name only a dropped block prints is
 * never asked for, and the HTML and the text carry the same ones.
 */
export function withoutUnmetBlocks<T extends { blocks: readonly unknown[] }>(template: T, vars: Readonly<Record<string, string>>, withheld: ReadonlySet<string>): T {
  const filled = (name: string): boolean => Object.hasOwn(vars, name) && !withheld.has(name) && String(vars[name] ?? '').trim() !== '';
  const kept = template.blocks.filter((block) => {
    const data = typeof block === 'object' && block !== null ? (block as { data?: unknown }).data : undefined;
    if (typeof data !== 'object' || data === null) return true;
    const only = (data as Record<string, unknown>)[ONLY_WITH];
    const without = (data as Record<string, unknown>)[ONLY_WITHOUT];
    if (typeof only === 'string' && !filled(only)) return false;
    return !(typeof without === 'string' && filled(without));
  });
  return kept.length === template.blocks.length ? template : { ...template, blocks: kept };
}

/**
 * What a message keeps of its row as it was before the change that queued it,
 * or of a row that was removed, as it was when it went
 * (`producer.was`, in the outbox's `was` column): the row's table, the values
 * and the columns named — or null when its producer keeps none, or what is
 * kept cannot be read (the message then reads `{{was.*}}` as unfilled and
 * fails, rather than print a guess).
 */
function keptBefore(box: LiveOutbox, view: SnapshotView, row: Row): { table: ResolvedTable; record: Row; columns: readonly string[] } | null {
  const column = box.definition.columns.was;
  const producer = producerOf(box.definition, row[box.definition.columns.kind]);
  if (column === undefined || producer?.was === undefined) return null;
  let record: unknown;
  try {
    record = JSON.parse(String(row[column] ?? ''));
    return typeof record === 'object' && record !== null && !Array.isArray(record)
      ? { table: view.table(sourceOf(producer).table), record: record as Row, columns: producer.was }
      : null;
  } catch {
    return null;
  }
}

/**
 * What an expiry notice reads: `{{expiring.count}}`, `{{expiring.first}}` (and
 * its `.day_month` and `.days_since` forms), and `{{expiring.one}}` /
 * `{{expiring.many}}`, filled for one row or for more, for a block shown only
 * with one of them. Every name is there, empty when the figures cannot be
 * read, so the message fails on an unfilled placeholder rather than guess.
 */
export function expiringVars(box: LiveOutbox, forms: ReturnType<typeof valueForms>, row: Row): Record<string, string> {
  const out: Record<string, string> = { 'expiring.count': '', 'expiring.first': '', 'expiring.one': '', 'expiring.many': '' };
  const column = box.definition.columns.was;
  let kept: unknown;
  try {
    kept = column === undefined ? null : JSON.parse(String(row[column] ?? ''));
  } catch {
    return out;
  }
  const count = (kept as { count?: unknown } | null)?.count;
  const first = (kept as { first?: unknown } | null)?.first;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || typeof first !== 'string') return out;
  const day = forms.day('expiring.first', first);
  if (day['expiring.first'] === undefined) return out;
  return { ...day, 'expiring.count': forms.number(count), 'expiring.one': count === 1 ? '1' : '', 'expiring.many': count > 1 ? '1' : '' };
}

/**
 * The address a reply to the app's messages goes to: the settings row's
 * `replyTo` column, when the outbox names one and it holds one plain
 * address. Empty, missing or not an address: none, and no header.
 */
async function houseReplyTo(box: LiveOutbox, db: Kysely<SourceDatabase>): Promise<string | null> {
  const settings = box.definition.settings;
  if (settings?.replyTo === undefined) return null;
  const record = await settingsRow(db, settings.table, [settings.replyTo]);
  return replyToOf(record?.[settings.replyTo]);
}

export function createOutboxSender(deps: OutboxSenderDeps): OutboxSender {
  /** Held rows with no column to write their wait into: left out of each batch until it is up. */
  const heldInMemory = createMemoryHolds();
  /** The passes under way in this process. */
  const passes = new Set<string>();
  /** Marketing mail's kit: the composition's, else one of its own, made at the first marketing message. */
  let marketingKit = deps.marketing;
  const marketing = (): MarketingMail => {
    if (marketingKit !== undefined) return marketingKit;
    const secret = deps.secret ?? emailRuntimeSecret();
    if (secret === null || secret === '') throw new Error('the mail layer has no secret: marketing mail cannot be judged');
    marketingKit = createMarketingMail({ meta: deps.meta, secret });
    return marketingKit;
  };

  /** Where an install's guest side lives: its own host, else the server's public address, else nowhere; of one customer surface, its primary host. */
  async function guestBase(appKey: string, slug = '', surface: string = MAIN_SURFACE): Promise<string | null> {
    return guestBaseOf({ meta: deps.meta, hostFor: deps.hostFor }, appKey, slug, surface);
  }

  /**
   * The customer surface a message is about: the one the row its links name
   * was made through (`adminium_row_surfaces`), the producer's own link
   * first; surface one when none was recorded.
   */
  async function surfaceOfMessage(box: LiveOutbox, view: SnapshotView, outboxTable: string, row: Row, first?: string): Promise<string> {
    const links = Object.entries(box.definition.links ?? {});
    const ordered = [...links.filter(([, column]) => column === first), ...links.filter(([, column]) => column !== first)];
    for (const [, column] of ordered) {
      const value = row[column];
      const tableId = referenced(view, outboxTable, column);
      if (tableId === undefined || (typeof value !== 'string' && typeof value !== 'number')) continue;
      const surface = await rowSurfacesRepo(deps.meta).surfaceOf({ connectionId: box.connectionId, tableRef: tableId, rowKey: String(value) });
      if (surface !== null) return surface;
    }
    return MAIN_SURFACE;
  }

  /** The address slug of an outbox's install: `''` for the one with the bare addresses. */
  async function slugOfInstall(manifestId: string): Promise<string> {
    return (await deps.meta.db.selectFrom('adminium_manifests').select('instanceSlug').where('id', '=', manifestId).executeTakeFirst())?.instanceSlug ?? '';
  }

  /** Where an install's staff side lives, ending in `/` so a route follows: its own host, else the server's public address, else nowhere. */
  async function staffBase(appKey: string, slug = ''): Promise<string | null> {
    return staffBaseOf({ meta: deps.meta, staffHostFor: deps.staffHostFor }, appKey, slug);
  }

  /**
   * What the installed app's manifest says that a template needs: the
   * add-ons it requires, and the routes of its client side (where a sign-in
   * link may lead). Read from the stored manifest, a few seconds at a time.
   */
  const factsCache = new Map<string, { at: number; facts: AppFacts }>();
  async function appFacts(manifestId: string): Promise<AppFacts> {
    const hit = factsCache.get(manifestId);
    if (hit !== undefined && Date.now() - hit.at < FACTS_TTL_MS) return hit.facts;
    const parse = (value: unknown): Record<string, unknown> | null => {
      try {
        const parsed = typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
        return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    };
    const row = await deps.meta.db.selectFrom('adminium_manifests').select(['manifest']).where('id', '=', manifestId).executeTakeFirst();
    const manifest = parse(row?.manifest);
    const needs = (manifest?.['addOns'] as { requires?: { key?: unknown }[] } | undefined)?.requires ?? [];
    const customer = ((manifest?.['frontends'] as { side?: unknown; routes?: unknown }[] | undefined) ?? []).find((frontend) => frontend.side === 'customer');
    const routes = typeof customer?.routes === 'object' && customer.routes !== null ? (customer.routes as Record<string, unknown>) : {};
    const attach: AppFacts['attach'] = {};
    const calendar: AppFacts['calendar'] = {};
    for (const template of (manifest?.['emailTemplates'] as { key?: unknown; attach?: { kind?: unknown; link?: unknown; optional?: unknown }; calendar?: { link?: unknown } }[] | undefined) ?? []) {
      if (typeof template.key === 'string' && typeof template.calendar?.link === 'string') calendar[template.key] = template.calendar.link;
      const wanted = template.attach;
      if (typeof template.key === 'string' && typeof wanted?.kind === 'string' && typeof wanted.link === 'string') {
        attach[template.key] = { kind: wanted.kind, link: wanted.link, ...(wanted.optional === true ? { optional: true as const } : {}) };
      }
    }
    const facts: AppFacts = {
      requires: needs.flatMap((need) => (typeof need.key === 'string' ? [need.key] : [])),
      routes: Object.fromEntries(Object.entries(routes).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
      attach,
      calendar,
      // An app's, or an add-on's that sends its own mail: both say which documents their templates carry and who draws them.
      manifest: manifest?.['kind'] === 'app' || manifest?.['kind'] === 'add-on' ? (manifest as unknown as AppManifest) : null,
    };
    factsCache.set(manifestId, { at: Date.now(), facts });
    return facts;
  }

  /**
   * `addOn.<key>.<setting>`: the settings an add-on the app requires lists
   * as public (the invoice's "how to pay"), and nothing else of an add-on's
   * — never one it marks secret, never one of an add-on the app does not
   * require.
   */
  async function addOnVariables(requires: readonly string[], connectionId: string): Promise<Record<string, string>> {
    const vars: Record<string, string> = {};
    for (const key of requires) {
      // The add-on as the mail's database has it: Kiln's mail prints Kiln's payment instructions.
      const install = await installOnConnection(installsOf(deps.meta), key, connectionId);
      const row = install === null || install.row.kind !== 'add-on' || install.row.status !== 'installed' ? undefined : { manifest: install.document };
      type AddOnManifest = { addOn?: { publicSettings?: unknown }; settings?: { key?: unknown; secret?: unknown }[] };
      const manifest = ((): AddOnManifest | null => {
        try {
          return (typeof row?.manifest === 'string' ? JSON.parse(row.manifest) : (row?.manifest ?? null)) as AddOnManifest | null;
        } catch {
          return null;
        }
      })();
      const listed = Array.isArray(manifest?.addOn?.publicSettings) ? (manifest.addOn.publicSettings as unknown[]).filter((name): name is string => typeof name === 'string') : [];
      const secret = new Set((manifest?.settings ?? []).filter((setting) => setting.secret === true).map((setting) => setting.key));
      if (listed.length === 0) continue;
      const values = install === null ? {} : await addOnSettingsRepo(deps.meta).valuesForInstall(install.row.id);
      for (const name of listed) {
        if (secret.has(name)) continue;
        const value = values[name];
        vars[`addOn.${key}.${name}`] = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
      }
    }
    return vars;
  }

  /** Everything a template may read for one row, and the codes it held back (`{{project.share_token}}`). */
  async function variables(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; outbox: ResolvedTable; forms: ReturnType<typeof valueForms>; shareCodes: ShareCodes; labels?: ChoiceLabels | undefined; blankOf: BlankOf },
    row: Row,
    addressed: Addressed | null,
    /** Whose codes the email may carry: the recipient, when it goes to their own address on file; else nobody's. */
    holder: CodeHolder | null,
    /** A rehearsal's mail: its own rows' codes go to the person rehearsing too. */
    rehearsal: RehearsalMail | null = null,
    /** The row the mail is about as its reader reads it: in its place wherever the mail comes to it. */
    judged: Judged['about'] = undefined,
  ): Promise<{ vars: Record<string, string>; withheld: Set<string>; read: Map<string, ReadRow> }> {
    const { db, view } = ctx;
    const theirs = (table: ResolvedTable, record: Row): Row =>
      judged !== undefined && judged.table.id === table.id && table.primaryKey.every((column) => String(judged.pk[column]) === String(record[column])) ? judged.row : record;
    const out: WrittenValues = { vars: {}, withheld: new Set<string>() };
    const { vars, withheld } = out;
    const read = new Map<string, ReadRow>();
    const holders = holdersFor(box, view, holder, rehearsal);
    const put = async (prefix: string, table: ResolvedTable, record: Row, settingsRow = false) => {
      // A row of the message's own, under its name: never the settings row, which is nobody's.
      if (!settingsRow && !read.has(prefix)) read.set(prefix, { table, record });
      const mine = !settingsRow && (await holders(table, record));
      putValues(out, ctx, () => mine, prefix, table, record, settingsRow, settingsRow ? NOTHING_BLANK : await ctx.blankOf(table, record));
    };

    const links = Object.entries(box.definition.links ?? {});
    const linked: { name: string; table: ResolvedTable; record: Row }[] = [];
    for (const [name, column] of links) {
      const tableId = referenced(view, ctx.outbox.id, column);
      const found = await rowOf(db, view, tableId, row[column]);
      if (tableId === undefined || found === null) continue;
      const table = view.table(tableId);
      // Judged for its reader: the row they may read, and nothing of any other, which nobody asked about for them. A template that names one has no value for it, and the mail does not go.
      if (judged !== undefined && !(judged.table.id === table.id && table.primaryKey.every((column) => String(judged.pk[column]) === String(found[column])))) continue;
      const record = theirs(table, found);
      await put(name, table, record);
      linked.push({ name, table, record });
    }
    // One hop further: what a linked row points at, under it and — first come — on its own.
    const own = new Set(links.map(([name]) => name));
    for (const { name, table, record } of judged === undefined ? linked : []) {
      for (const column of table.columns.keys()) {
        if (!column.endsWith('_id') || record[column] === null || record[column] === undefined) continue;
        const targetId = referenced(view, table.id, column);
        const hop = await rowOf(db, view, targetId, record[column]);
        if (targetId === undefined || hop === null) continue;
        const target = theirs(view.table(targetId), hop);
        const base = column.slice(0, -'_id'.length);
        await put(`${name}.${base}`, view.table(targetId), target);
        if (!own.has(base)) {
          own.add(base);
          await put(base, view.table(targetId), target);
        }
      }
    }

    // The changed row as it was (a stay's old dates, its old total): `{{was.<column>}}`, in each of the column's forms.
    const kept = judged === undefined ? keptBefore(box, view, row) : null;
    if (kept !== null) {
      // A column marked secret or personal since it was kept prints empty, in every form: never what was kept.
      const blank = kept.columns.filter((column) => {
        const found = kept.table.columns.get(column);
        return found === undefined || found.secret || found.masked;
      });
      const record: Row = { ...kept.record };
      for (const column of blank) record[column] = null;
      const scratch: WrittenValues = { vars: {}, withheld: new Set<string>() };
      putValues(scratch, ctx, () => false, 'was', kept.table, record, true);
      for (const column of blank) scratch.vars[`was.${column}`] ??= '';
      await namePeople(deps.meta, scratch);
      for (const [name, text] of Object.entries(scratch.vars)) {
        if (kept.columns.some((column) => name === `was.${column}` || name.startsWith(`was.${column}.`))) vars[name] = text;
      }
    }

    // An expiry notice's two figures, kept on it when it was queued: a count and a day, never a row (`privacy/records-expiring.ts`).
    if (row[box.definition.columns.kind] === RECORDS_EXPIRING_KIND) Object.assign(vars, expiringVars(box, ctx.forms, row));

    // Who it is for: the person on file, else the name a first visit carries.
    // A notice sent to a setting's address is the studio's own: no person's name.
    // Always filled — empty with no name on file — so a greeting never stops a message.
    vars['recipient.name'] = '';
    vars['recipient.first_name'] = '';
    // Sent to an address the producing row holds: greeted by the name the row holds with it.
    const rowName = addressed?.byColumn?.name ?? null;
    // Sent to an address a removed row held: the name it held with it is not kept, and the person the message links may be somebody else.
    const sender = producerOf(box.definition, row[box.definition.columns.kind]);
    const toRemovedRow = sender !== undefined && 'onDelete' in sender && columnRecipientOf(sender) !== null;
    if (rowName !== null) {
      vars['recipient.name'] = rowName;
      vars['recipient.first_name'] = rowName.split(/\s+/)[0] ?? rowName;
    } else if (!toRemovedRow && addressed?.bySetting !== true && addressed?.byColumn === undefined) {
      const recipient = box.definition.recipient;
      const person = await rowOf(db, view, recipient.table, row[recipient.via]);
      let name: unknown = person !== null && recipient.name !== undefined ? person[recipient.name] : undefined;
      if (person === null && recipient.fallback?.name !== undefined) {
        const holder = await rowOf(db, view, referenced(view, ctx.outbox.id, recipient.fallback.via), row[recipient.fallback.via]);
        name = holder?.[recipient.fallback.name];
      }
      if (typeof name === 'string' && name.trim() !== '') {
        vars['recipient.name'] = name.trim();
        vars['recipient.first_name'] = name.trim().split(/\s+/)[0] ?? name.trim();
      }
    }

    const settings = box.definition.settings;
    let practiceName: unknown;
    if (settings !== undefined) {
      const record = await settingsRow(db, settings.table);
      // The app's own settings row: its phone is the practice's, not a person's. None yet: each is empty.
      await put('practice', view.table(settings.table), record ?? {}, true);
      if (record !== undefined && settings.name !== undefined) practiceName = record[settings.name];
    }
    // The install's own business as its owner wrote it in Studio › Legal texts, else its settings row's name.
    const studioName = (await storedIdentityOf(deps.meta, box.row.manifestId))?.name?.trim();
    vars['appName'] =
      studioName !== undefined && studioName !== ''
        ? studioName
        : typeof practiceName === 'string' && practiceName.trim() !== ''
          ? practiceName.trim()
          : String((await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium');

    // The legal texts each row it reads was placed under, and the install's own as published now (`legal/mail-vars.ts`).
    for (const [prefix, { table, record }] of read) Object.assign(vars, await rowLegalVars(deps.meta, box.row.manifestId, prefix, table, record, vars, vars['appName']));
    if (legalWordOf((await appFacts(box.row.manifestId)).manifest) !== null) {
      const installed = await installsOf(deps.meta).findById(box.row.manifestId);
      if (installed !== null) Object.assign(vars, await installLegalVars({ meta: deps.meta, dataFor: async () => db }, legalInstallOf(installed)));
    }

    // No address to link to leaves the link out, rather than printing its placeholder.
    // The install's own addresses: a later install's guests and staff are at its slug.
    const slug = await slugOfInstall(box.row.manifestId);
    // The surface the row was made through: its own domain's links, never surface one's.
    const base = await guestBase(box.appKey, slug, await surfaceOfMessage(box, view, ctx.outbox.id, row));
    const pages = box.definition.pages;
    vars['manage_url'] = base === null ? '' : `${base}${pages?.manage ?? '/'}`;
    vars['booking_url'] = base === null ? '' : `${base}${pages?.booking ?? '/'}`;
    // An add-on's mail links into a page of an app it serves: each name it declares, or empty when no app serves it.
    Object.assign(vars, await appUrlsFor({ meta: deps.meta, guestBase }, { connectionId: box.connectionId, addOnKey: box.appKey, links: pages?.app }));
    // The desk: a studio notice's button opens `{{staff_url}}proposals/42`.
    vars['staff_url'] = (await staffBase(box.appKey, slug)) ?? '';
    // The link to pay what the message is about (an invoice's reminder): the first linked record that can be
    // paid online now. Always filled, empty when none can: the pay button is then left out, never sent dead.
    // A rehearsal's mail carries a test link, and only for a row of that rehearsal: never a live one.
    vars['pay_url'] = '';
    for (const { table, record } of linked) {
      const key = table.primaryKey.length === 1 ? table.primaryKey[0]! : null;
      if (key === null || record[key] === null || record[key] === undefined) continue;
      const entity = { connectionId: box.connectionId, table: table.id, pk: { [key]: record[key] }, label: '' };
      let link: string | null = null;
      if (rehearsal === null) link = deps.payLinkFor === undefined ? null : await deps.payLinkFor(entity).catch(() => null);
      else if (deps.rehearsalPayLinkFor !== undefined && (await rehearsal.rows(table, record))) {
        link = await deps.rehearsalPayLinkFor(entity, box.appKey, rehearsal.userId).catch(() => null);
      }
      if (link !== null) {
        vars['pay_url'] = link;
        break;
      }
    }
    Object.assign(vars, await addOnVariables((await appFacts(box.row.manifestId)).requires, box.connectionId));
    await namePeople(deps.meta, out);
    // A name a row of the recipient's own fills too (`client.share_token` beside a project's) is not held back.
    for (const name of withheld) if (Object.hasOwn(vars, name)) withheld.delete(name);
    return { vars, withheld, read };
  }

  /**
   * The columns a message prints empty: those a `withhold` keeps for a row's
   * holder (a ticket sent to a friend, who took it: its new code) — unless the
   * message goes to that holder's own address as it is on file. A message to a
   * setting's address, or about a row whose holder is kept in a table this
   * outbox does not address people in, prints them empty. A row nobody holds
   * prints as it always did. Held once per holder for the message.
   */
  /**
   * The key a message to an address the producing row holds reads through:
   * the row's own link that is emailed to that column (an order's `email`,
   * a ticket's `pending_email`), which reads what that link reads. None when
   * no own link goes to it.
   */
  async function columnKeyOf(box: LiveOutbox, producer: OutboxProducer | undefined): Promise<string | undefined> {
    const column = columnRecipientOf(producer)?.column;
    if (column === undefined || producer === undefined) return undefined;
    const manifest = (await appFacts(box.row.manifestId)).manifest;
    const declared = (manifest?.outbox?.producers ?? []).find((candidate) => candidate.kind === producer.kind);
    // A removed row opens nothing: no key reads it.
    const source = declared === undefined || 'onDelete' in declared ? undefined : 'onCreate' in declared ? declared.onCreate : 'onChange' in declared ? declared.onChange : 'every' in declared ? declared.every : declared.before;
    if (source === undefined || ('via' in source && source.via !== undefined)) return undefined;
    const opener = (manifest?.publicAccess ?? []).find((entry) => {
      const claim = entry.claim;
      if (entry.table !== source.table || claim === undefined || !('by' in claim) || claim.own !== true || claim.address === undefined) return false;
      return (typeof claim.address === 'string' ? [claim.address] : claim.address).includes(column);
    });
    return opener === undefined ? undefined : (opener.key ?? CUSTOMER_KEY_PURPOSE);
  }

  function heldElsewhere(box: LiveOutbox, ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; withholds: TableWithholds }, to: string, addressed: Addressed | null, columnKey?: string): BlankOf {
    const people = new Map<string, Promise<Row | null>>();
    const recipient = box.definition.recipient;
    return async (table, record) => {
      const rules = withholdRulesOf(ctx.withholds, table.id);
      if (rules.length === 0) return NOTHING_BLANK;
      const out = new Set<string>();
      /*
       * A rule's `when` (a ticket of an order not paid yet): a person reads as
       * on the key they sign in on; a message to the row's own address as the
       * row's own link emailed there; any other address as nobody's key — every
       * rule said of the row's state, none said of whoever holds a link.
       */
      const person = addressed?.bySetting !== true && addressed?.byColumn === undefined;
      const linked = rules.some((rule) => (rule.when?.linked ?? []).length > 0) ? await linkedRowsOf(ctx.db, ctx.view, table, rules, [record]) : undefined;
      for (const column of withheldColumns(ctx.view, table, rules.flatMap((rule) => (rule.when === undefined ? [] : [{ columns: rule.columns, when: rule.when, key: rule.key, ownLink: rule.ownLink }])), record, null, { readerKey: person ? CUSTOMER_KEY_PURPOSE : addressed?.byColumn !== undefined ? columnKey : undefined, linked })) out.add(column);
      for (const rule of rules) {
        if (rule.unlessHolder === undefined) continue;
        const holder = record[rule.unlessHolder];
        if (holder === null || holder === undefined) continue;
        let theirs = false;
        const holderTable = referenced(ctx.view, table.id, rule.unlessHolder);
        if (addressed?.bySetting !== true && holderTable !== undefined && holderTable === ctx.view.table(recipient.table).id) {
          const cacheKey = `${holderTable}\u0000${String(holder)}`;
          if (!people.has(cacheKey)) people.set(cacheKey, rowOf(ctx.db, ctx.view, holderTable, holder));
          const stored = (await people.get(cacheKey))?.[recipient.email ?? ''];
          theirs = plausibleAddress(stored) && sameAddress(stored.trim(), to);
        }
        if (!theirs) for (const column of rule.columns) out.add(column);
      }
      return out;
    };
  }

  /**
   * The person a message goes to, as a document it carries is drawn for: the
   * recipient whose own address it is — or, for a message to an address the
   * producing row holds, the row's holder when the address is theirs on file.
   * Otherwise nobody.
   */
  async function messageReader(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; withholds: TableWithholds },
    holder: CodeHolder | null,
    addressed: Addressed | null,
    to: string,
  ): Promise<WithholdReader | null> {
    const people = ctx.view.table(box.definition.recipient.table).id;
    if (holder !== null && holder.table === people) return { table: people, value: holder.id };
    const onRow = addressed?.byColumn;
    if (onRow === undefined || holder === null) return null;
    const table = ctx.view.table(onRow.table);
    const record = await rowOf(ctx.db, ctx.view, table.id, onRow.id);
    for (const rule of withholdRulesOf(ctx.withholds, table.id)) {
      if (rule.unlessHolder === undefined) continue;
      const person = record?.[rule.unlessHolder];
      if (person === null || person === undefined || referenced(ctx.view, table.id, rule.unlessHolder) !== people) continue;
      const stored = (await rowOf(ctx.db, ctx.view, people, person))?.[box.definition.recipient.email ?? ''];
      if (plausibleAddress(stored) && sameAddress(stored.trim(), to)) return { table: people, value: person };
    }
    return null;
  }

  /**
   * A rehearsal's mail and its own rows. A row's codes, and a test pay link,
   * go to the person rehearsing only when ALL of these hold: the message is a
   * rehearsal's (noted as theirs when the app queued it), it goes to their own
   * address and nowhere else, its subject carries the TEST mark, and the row
   * itself was made in their rehearsal (noted as theirs when it was made) and
   * is one of the app's sample rows still. So a person who rehearses can never
   * have a real customer's code mailed to them: a real row is never noted, a
   * message they queue about one carries none of its codes, and a note that
   * outlived its row (its sample removed, the key used again) counts for nothing.
   */
  function rehearsalMail(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase> },
    userId: string,
    address: string | null,
    to: string,
    subject: string | undefined,
  ): RehearsalMail {
    const theirs = address !== null && plausibleAddress(address) && sameAddress(address.trim(), to) && subject !== undefined && subject.startsWith(TEST_MARK);
    const asked = new Map<string, Promise<boolean>>();
    return {
      userId,
      rows: async (table, record) => {
        if (!theirs || table.primaryKey.length === 0) return false;
        const key = JSON.stringify([table.id, table.primaryKey.map((column) => String(record[column]))]);
        let found = asked.get(key);
        if (found === undefined) {
          found = rehearsedBy(box, ctx, table, record, userId);
          asked.set(key, found);
        }
        return found;
      },
    };
  }

  /** Whether a row was made in this person's rehearsal (noted as theirs when it was made) and is one of its app's sample rows still. */
  async function rehearsedBy(box: LiveOutbox, ctx: { db: Kysely<SourceDatabase> }, table: ResolvedTable, record: Row, userId: string): Promise<boolean> {
    if (table.primaryKey.length === 0) return false;
    const pk = Object.fromEntries(table.primaryKey.map((column) => [column, record[column]]));
    if (Object.values(pk).some((value) => value === null || value === undefined)) return false;
    try {
      return (await rehearsalRowOwner(deps.meta, box.connectionId, table.id, pk)) === userId && (await isSampleRow(deps.meta, ctx.db, box, table, pk));
    } catch {
      return false;
    }
  }

  /**
   * Whose rehearsal a message noted as a rehearsing person's is, by the row
   * it is ABOUT (the one its producer's link names): only a row of their
   * rehearsal makes it theirs, marked TEST. One the app queued for that row
   * (never a sample row itself) stays theirs while its row is gone (a
   * removal's message) and is a real message once its row is somebody's real
   * one (the key used again). One they queued by hand while rehearsing (a
   * sample row) is theirs only about a row of their rehearsal: about a real
   * row it is that row's ordinary message, to its real recipient.
   */
  async function rehearsalOf(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; outbox: ResolvedTable },
    producer: OutboxProducer | undefined,
    row: Row,
    userId: string,
    queuedByHand: boolean,
  ): Promise<string | null> {
    const link = producer?.link;
    const value = link === undefined ? undefined : row[link];
    const tableId = link === undefined ? undefined : referenced(ctx.view, ctx.outbox.id, link);
    const about = value === null || value === undefined || tableId === undefined ? null : await rowOf(ctx.db, ctx.view, tableId, value);
    if (about === null) return queuedByHand ? null : userId;
    return (await rehearsedBy(box, ctx, ctx.view.table(tableId!), about, userId)) ? userId : null;
  }

  /**
   * Whose codes an email may carry: the recipient's, when it goes to the
   * address their own row keeps — the sign-in link's rule. A message to a
   * setting's address, to a person with no row, or to an address somebody
   * typed carries nobody's.
   */
  async function codeHolder(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView },
    row: Row,
    to: string,
    addressed: Addressed | null,
  ): Promise<CodeHolder | null> {
    if (addressed?.bySetting === true) return null;
    // Sent to an address the producing row holds: that row's own codes, only to that very address.
    const onRow = addressed?.byColumn;
    if (onRow !== undefined) return onRow.address !== null && sameAddress(onRow.address, to) ? { table: onRow.table, id: onRow.id } : null;
    const recipient = box.definition.recipient;
    const person = addressed?.person ?? (await rowOf(ctx.db, ctx.view, recipient.table, row[recipient.via]));
    // Nobody on file (a guest whose address looked like another's, a desk-made row): the row the fallback reads the
    // address from holds its own codes, when the message goes to that row's own address.
    if (person === null) return fallbackHolder(box, ctx, row, to);
    const stored = person[recipient.email ?? ''];
    if (!plausibleAddress(stored) || !sameAddress(stored.trim(), to)) return null;
    const key = ctx.view.table(recipient.table).primaryKey[0];
    const id = key === undefined ? undefined : person[key];
    return id === null || id === undefined ? null : { table: recipient.table, id };
  }

  /** The fallback's row (the order a first visit made), when a message with nobody on file goes to its own address. */
  async function fallbackHolder(box: LiveOutbox, ctx: { db: Kysely<SourceDatabase>; view: SnapshotView }, row: Row, to: string): Promise<CodeHolder | null> {
    const fallback = box.definition.recipient.fallback;
    if (fallback === undefined) return null;
    const tableId = referenced(ctx.view, box.definition.table, fallback.via);
    const holder = await rowOf(ctx.db, ctx.view, tableId, row[fallback.via]);
    const stored = holder?.[fallback.email ?? ''];
    if (tableId === undefined || holder === null || !plausibleAddress(stored) || !sameAddress(stored.trim(), to)) return null;
    const key = ctx.view.table(tableId).primaryKey[0];
    const id = key === undefined ? undefined : holder[key];
    return id === null || id === undefined ? null : { table: tableId, id };
  }

  /**
   * Where a row goes. A row a producer made that HOLDS, or one addressed to a
   * setting, is addressed again now — a held reminder may go weeks after it
   * was made, to a person who has changed their address since, and a studio
   * notice goes to the studio's address as it is today, never to the person
   * the row links. Any other row that names its own address keeps it; one
   * that names none is sent where its recipient link says, as the producers
   * would have addressed it — a desk that queues a row by hand may not read
   * a patient's email (personal columns are masked for an app's roles), so it
   * links the person and leaves the address to this. No opt-in is asked
   * here: that is a reminder's question, and the producers ask it; a row
   * somebody queued by hand was sent on purpose.
   */
  async function addressOf(
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; outbox: ResolvedTable },
    box: LiveOutbox,
    producer: OutboxProducer | undefined,
    row: Row,
  ): Promise<{ addressed: Addressed | null; to: unknown; lookedUp: boolean }> {
    const cols = box.definition.columns;
    const named = row[cols.to];
    const blank = named === null || named === undefined || (typeof named === 'string' && named.trim() === '');
    // An address a removed row held is read once, as the row goes: the message keeps it, and there is no row to read it from again.
    const ofRemovedRow = producer !== undefined && 'onDelete' in producer && columnRecipientOf(producer) !== null;
    // A dated mail waited too: it goes to the person as they are now, not to an address they have since left.
    const again = producer !== undefined && !ofRemovedRow && (producer.hold === true || producer.recipient !== undefined || producer.due !== undefined);
    if (!again && !blank) return { addressed: null, to: named, lookedUp: false };
    const addressed = await addressFor({ db: ctx.db, view: ctx.view, outboxId: ctx.outbox.id, read: settingReader(deps.meta, ctx.db, ctx.view, box.connectionId) }, box.definition, producer, row);
    return { addressed, to: addressed.address, lookedUp: true };
  }

  /**
   * `{{signInLink}}`: only for the person the outbox's recipient names, found
   * through the row's own recipient link, and only when the message goes to
   * that person's address AS STORED — the same characters, or the same ASCII
   * letters in another case (the link then goes to the stored spelling). An
   * address that differs in anything else — a look-alike letter that
   * lower-cases to the same text, an old address, one a person typed — gets an
   * empty link. Minted only when the email reads it, so no live link is made
   * for nothing.
   */
  async function signInLink(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; now: number; outbox: ResolvedTable },
    row: Row,
    to: string,
    addressed: Addressed | null,
    producer: OutboxProducer | undefined,
    /** An invitation's link (`{{inviteLink}}`): seven days, not twenty minutes. */
    invite = false,
  ): Promise<{ link: string; to: string }> {
    const none = { link: '', to };
    if (deps.signInLinks === undefined || addressed?.bySetting === true) return none;
    const recipient = box.definition.recipient;
    const identity = addressed?.identity ?? (await rowOf(ctx.db, ctx.view, recipient.table, row[recipient.via]));
    if (identity === null) return none;
    const stored = identity[recipient.email ?? ''];
    if (!plausibleAddress(stored)) return none;
    const exact = stored.trim();
    const ascii = (text: string) => /^[\x21-\x7e]+$/.test(text);
    if (!sameAddress(exact, to)) return none;
    const key = ctx.view.table(recipient.table).primaryKey[0];
    const id = key === undefined ? undefined : identity[key];
    if (key === undefined || (typeof id !== 'string' && typeof id !== 'number')) return none;
    // The surface the message's row was made through: the link signs in there, on its own domain.
    const surface = await surfaceOfMessage(box, ctx.view, ctx.outbox.id, row, producer?.link);
    const base = await guestBase(box.appKey, await slugOfInstall(box.row.manifestId), surface);
    if (base === null) return none;
    const target = routeFor(box, (await appFacts(box.row.manifestId)).routes, row, producer);
    try {
      const link = await deps.signInLinks.mint({
        appKey: box.appKey,
        connectionId: box.connectionId,
        table: recipient.table,
        pk: { [key]: id },
        email: ascii(exact) ? exact.toLowerCase() : exact,
        base,
        now: ctx.now,
        ...(target === undefined ? {} : { to: target }),
        ...(surface === MAIN_SURFACE ? {} : { surface }),
        ...(invite ? { invite: true as const } : {}),
      });
      return link === null ? none : { link, to: exact };
    } catch (error) {
      deps.logger?.warn({ err: error, appKey: box.appKey }, 'a sign-in link could not be made; the email goes without one');
      return none;
    }
  }

  /**
   * The rows an `email.rows` block lists for one message (an order's
   * tickets): the child rows of the row its link names, filtered, in order,
   * at most its limit — each read as a template reads a row (`row.*`, one hop
   * through its own links, `row.<join>` for each list one level down), its
   * share codes held back unless the row is the code holder's. Null when the
   * block's source cannot be read — a link the outbox does not have, a table
   * that is not there (renamed since), a column it names that the table lacks
   * — so the email is never sent without its list; a source that is there
   * and holds no rows is an empty list, and sends.
   */
  async function rowsFor(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; outbox: ResolvedTable; forms: ReturnType<typeof valueForms>; shareCodes: ShareCodes; labels?: ChoiceLabels | undefined; blankOf: BlankOf },
    message: Row,
    data: Record<string, unknown>,
    holder: CodeHolder | null,
    rehearsal: RehearsalMail | null = null,
  ): Promise<WrittenValues[] | null> {
    const { db, view } = ctx;
    const from = (typeof data['from'] === 'object' && data['from'] !== null ? data['from'] : {}) as {
      link?: string;
      table?: string;
      via?: string;
      /** The rows are an add-on's, found by the pair each stores: the stored name of the message's row's table, and its key. */
      addOn?: string;
      match?: { table: string; row: string };
      orderBy?: string;
      where?: { column: string; in: unknown[] };
      unless?: string;
      limit?: number;
    };
    const column = from.link === undefined ? undefined : box.definition.links?.[from.link];
    const paired = from.addOn !== undefined && from.match !== undefined;
    if (column === undefined || !ctx.outbox.columns.has(column) || from.table === undefined || (from.via === undefined && !paired)) return null;
    let child: ResolvedTable;
    /** What a row of the list is found by: its link to the message's row, or — an add-on's rows — the pair it stores. */
    let by: readonly (readonly [string, unknown])[] | null = null;
    /** Set when the list is what an add-on applied to the order: its rows are told as a screen tells them. */
    let applied: ListedColumns | undefined;
    if (paired) {
      // The add-on's table as it stands now: absent, detached from this app or switched off for it, the list is empty and the mail still goes.
      const found = (await addOnTablesFor(deps.meta, box.connectionId, view.model))(from.addOn!, from.table, ctx.outbox.id);
      if (found === null) return [];
      applied = found.applied;
      const parentTable = referenced(view, box.definition.table, column);
      if (parentTable === undefined) return null;
      try {
        child = view.table(found.tableId);
      } catch {
        return [];
      }
      // The row's table by its stored name (a rename keeps it), and its key as text on every engine.
      const stored = storedTableRef(await tableRefIndex(deps.meta, box.connectionId, view.model), parentTable);
      const parentKey = message[column];
      by = parentKey === null || parentKey === undefined ? null : [[from.match!.table, stored], [from.match!.row, String(parentKey)]];
    } else {
      try {
        child = view.table(from.table);
      } catch {
        return null;
      }
    }
    const named = [...(paired ? [from.match!.table, from.match!.row] : [from.via!]), ...(from.where === undefined ? [] : [from.where.column]), ...(from.unless === undefined ? [] : [from.unless])];
    if (named.some((name) => !child.columns.has(name))) return null;
    const joins = (typeof data['joins'] === 'object' && data['joins'] !== null ? data['joins'] : {}) as Record<string, { table: string; via: string; column: string; orderBy?: string; separator?: string }>;
    const joinTables = new Map<string, ResolvedTable>();
    for (const [name, join] of Object.entries(joins)) {
      try {
        joinTables.set(name, view.table(join.table));
      } catch {
        return null;
      }
      if (!joinTables.get(name)!.columns.has(join.via) || !joinTables.get(name)!.columns.has(join.column)) return null;
    }
    const parent = message[column];
    // The message names no row to list from: its list is empty.
    if (parent === null || parent === undefined) return [];
    let query = db.selectFrom(child.id as never).selectAll();
    for (const [name, value] of by ?? [[from.via!, parent] as const]) query = query.where(name as never, '=', value as never);
    if (from.where !== undefined && from.where.in.length > 0) {
      // A yes or no as a word every engine knows (SQLite binds none).
      query = query.where(from.where.column as never, 'in', from.where.in.map((value) => (typeof value === 'boolean' ? sql.lit(value) : value)) as never);
    }
    // A row whose bool is true is left out (a ticket handed on): kept while it is false or empty. `false` is a word all three engines know.
    if (from.unless !== undefined) query = query.where(sql<boolean>`(${sql.ref(from.unless)} is null or ${sql.ref(from.unless)} = ${sql.lit(false)})`);
    if (from.orderBy !== undefined && child.columns.has(from.orderBy)) query = query.orderBy(from.orderBy as never);
    for (const key of child.primaryKey) query = query.orderBy(key as never);
    const read = (await query.limit(Math.min(50, Math.max(1, from.limit ?? 50))).execute()) as Row[];
    if (read.length === 0) return [];
    // What was taken off an order is kept a row a line: listed, a code that took a little off five lines is one row, named in the reader's language.
    const records = applied === undefined ? read : listedReductions(read, applied, ctx.forms.locale);
    // Each list one level down, for every row at once: at most twenty names a row.
    const holders = holdersFor(box, view, holder, rehearsal);
    const joined = new Map<string, Map<string, string[]>>();
    const key = child.primaryKey[0];
    for (const [name, join] of Object.entries(joins)) {
      const byRow = new Map<string, string[]>();
      joined.set(name, byRow);
      if (key === undefined) continue;
      const table = joinTables.get(name)!;
      // A column no reader of an email may see is listed as nothing: a secret, personal data.
      const shown = table.columns.get(join.column)!;
      if (shown.secret || shown.masked) continue;
      let names = db.selectFrom(table.id as never).selectAll().where(join.via as never, 'in', records.map((record) => record[key]) as never);
      if (join.orderBy !== undefined && table.columns.has(join.orderBy)) names = names.orderBy(join.orderBy as never);
      for (const pk of table.primaryKey) names = names.orderBy(pk as never);
      const shareCodes = ctx.shareCodes.get(table.id.slice(table.id.lastIndexOf('.') + 1)) ?? new Set<string>();
      for (const found of (await names.execute()) as Row[]) {
        // Judged as a `{{row.*}}` is: a shared link's code only to its holder, a withheld column never to anyone else.
        if (shareCodes.has(join.column) && !(await holders(table, found))) continue;
        if ((await ctx.blankOf(table, found)).has(join.column)) continue;
        const value = found[join.column];
        if (value === null || value === undefined || String(value).trim() === '') continue;
        const owner = String(found[join.via]);
        const list = byRow.get(owner) ?? [];
        if (list.length < 20) list.push(String(value).trim());
        byRow.set(owner, list);
      }
    }
    const hops = new Map<string, Row | null>();
    const out: WrittenValues[] = [];
    for (const record of records) {
      const one: WrittenValues = { vars: {}, withheld: new Set<string>() };
      const mine = await holders(child, record);
      putValues(one, ctx, () => mine, 'row', child, record, false, await ctx.blankOf(child, record));
      // One hop through the row's own links: `{{row.ticket_type.name}}` through `ticket_type_id`.
      for (const link of child.columns.keys()) {
        if (!link.endsWith('_id') || record[link] === null || record[link] === undefined) continue;
        const targetId = referenced(view, child.id, link);
        if (targetId === undefined) continue;
        const cacheKey = `${targetId}\u0000${String(record[link])}`;
        if (!hops.has(cacheKey)) hops.set(cacheKey, await rowOf(db, view, targetId, record[link]));
        const target = hops.get(cacheKey) ?? null;
        if (target !== null) {
          const theirs = await holders(view.table(targetId), target);
          putValues(one, ctx, () => theirs, `row.${link.slice(0, -'_id'.length)}`, view.table(targetId), target, false, await ctx.blankOf(view.table(targetId), target));
        }
      }
      for (const [name, join] of Object.entries(joins)) {
        one.vars[`row.${name}`] = (joined.get(name)?.get(String(key === undefined ? '' : record[key])) ?? []).join(join.separator ?? ', ');
      }
      await namePeople(deps.meta, one);
      for (const name of one.withheld) if (Object.hasOwn(one.vars, name)) one.withheld.delete(name);
      out.push(one);
    }
    return out;
  }

  /** A reader's list as an `email.rows` block prints it: the entry's columns, and nothing a shared link opens. */
  async function listedAs(list: { table: ResolvedTable | null; rows: Row[] }, ctx: { forms: ReturnType<typeof valueForms>; shareCodes: ShareCodes; labels?: ChoiceLabels | undefined }): Promise<WrittenValues[]> {
    const out: WrittenValues[] = [];
    for (const record of list.table === null ? [] : list.rows) {
      const one: WrittenValues = { vars: {}, withheld: new Set<string>() };
      putValues(one, ctx, () => false, 'row', list.table!, record);
      await namePeople(deps.meta, one);
      out.push(one);
    }
    return out;
  }

  /**
   * What the message's reader may read of it, asked now (`as-reader.ts`): the row it is about through the entry
   * `readsAs` names, who `except` leaves out, and each list of the reader's own rows. A mail that names none of
   * these is judged by nothing here. Whoever cannot be judged gets no mail; what cannot be asked waits.
   */
  async function judgedFor(
    box: LiveOutbox,
    ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; outbox: ResolvedTable; readers: () => Promise<MailReaders> },
    input: { producer: OutboxProducer | undefined; row: Row; blocks: readonly Record<string, unknown>[]; holder: CodeHolder | null; addressed: Addressed | null; rehearsing: boolean },
  ): Promise<Judged | Outcome | Waiting> {
    const { producer, row, holder, addressed, rehearsing } = input;
    const lists = new Map<string, { table: ResolvedTable | null; rows: Row[] }>();
    const blocks = input.blocks.filter((block) => readerRowsOf(block as never) !== null);
    if (producer?.readsAs === undefined && producer?.except === undefined && blocks.length === 0) return { lists };
    const notTheirs: Outcome = { status: 'skipped', error: NOT_THEIRS };
    try {
      const recipient = box.definition.recipient;
      // The person whose own address it goes to; in a rehearsal the person on file, whose mail the rehearsing one reads.
      const person = rehearsing ? (addressed?.person ?? (await rowOf(ctx.db, ctx.view, recipient.table, row[recipient.via]))) : holder?.table === recipient.table ? await rowOf(ctx.db, ctx.view, recipient.table, holder.id) : null;
      const aboutId = producer === undefined ? undefined : referenced(ctx.view, ctx.outbox.id, producer.link);
      const record = producer === undefined ? null : await rowOf(ctx.db, ctx.view, aboutId, row[producer.link]);
      if (producer?.except !== undefined && record !== null && ctx.view.table(sourceOf(producer).table).id === aboutId && person !== null) {
        if (await leftOut(ctx.db, ctx.view, producer.except, record, person[ctx.view.table(recipient.table).primaryKey[0]!])) return notTheirs;
      }
      if (producer?.readsAs === undefined && blocks.length === 0) return { lists };
      const reader = person === null ? null : await (await ctx.readers()).readerOf(recipient.table, person, { rehearsing });
      if (reader === null) return notTheirs;
      let about: Judged['about'];
      if (producer?.readsAs !== undefined) {
        if (record === null || aboutId === undefined) return notTheirs;
        const table = ctx.view.table(aboutId);
        const shown = await reader.row(producer.readsAs, table, record);
        if (shown === null) {
          // Somebody trying the app out reads it on the page and would take the missing mail for a fault: the row says why.
          const trying = rehearsing ? null : await (await ctx.readers()).readerOf(recipient.table, person!, { rehearsing: true });
          return trying !== null && (await trying.row(producer.readsAs, table, record)) !== null ? { status: 'skipped', error: ONLY_IN_TEST } : notTheirs;
        }
        about = { table, pk: Object.fromEntries(table.primaryKey.map((column) => [column, record[column]])), row: shown };
      }
      for (const block of blocks) {
        const from = storedReaderRowsSchema.safeParse(readerRowsOf(block as never));
        if (!from.success || typeof block['id'] !== 'string') return { status: 'failed', error: LIST_UNREADABLE };
        const { entry, under, since, orderBy, limit, except } = from.data;
        const column = under === undefined ? undefined : box.definition.links?.[under.link];
        if (under !== undefined && column === undefined) return { status: 'failed', error: LIST_UNREADABLE };
        lists.set(block['id'], await reader.list({ entry, since, orderBy, limit, except, ...(under === undefined ? {} : { under: { column: under.via, value: row[column!] } }) }));
      }
      return { about, lists };
    } catch (error) {
      if (error instanceof ReaderEntryGone) return { status: 'failed', error: sentence(error.message) };
      deps.logger?.warn({ err: error, appKey: box.appKey }, 'who may read an app email could not be asked; it waits');
      return { wait: READER_UNASKED };
    }
  }

  /**
   * One row, made ready to go: where to, in which words — or the reason it
   * will not go (`skipped`, `failed`). Nothing is written and nothing queued
   * here: the row is claimed, and its message queued, only once this is done.
   */
  async function prepare(
    box: LiveOutbox,
    ctx: {
      db: Kysely<SourceDatabase>;
      view: SnapshotView;
      outbox: ResolvedTable;
      zone: string;
      currency: string | null;
      now: number;
      shareCodes: ShareCodes;
      /** Every `withhold` the app's public entries declare, by table. */
      withholds: TableWithholds;
      /** Every `forget` declared on the connection, by table: a forgotten person is written to no more. */
      forgets: TableForgets;
      /** The app's choice labels on the connection, read in a language. */
      labels?: ((locale: string) => ChoiceLabels) | undefined;
      /** The people a mail is judged for, worked out once for a pass. */
      readers: () => Promise<MailReaders>;
    },
    row: Row,
  ): Promise<Outcome | Prepared | Waiting> {
    const cols = box.definition.columns;
    const kind = String(row[cols.kind] ?? '');
    const producer = producerOf(box.definition, kind);
    // A message the app's sample brought in is sample data like the rest: never sent, whatever address it carries.
    const key = Object.fromEntries(ctx.outbox.primaryKey.map((column) => [column, row[column]]));
    // A message about a rehearsal's row goes to the rehearsing person alone, marked TEST; any other sample row's never goes.
    // One a rehearsing person queued by hand about a real row is that row's ordinary message.
    const noted = await rehearsalRowOwner(deps.meta, box.connectionId, ctx.outbox.id, key);
    const sample = await isSampleRow(deps.meta, ctx.db, box, ctx.outbox, key);
    const rehearser = noted === null ? null : await rehearsalOf(box, ctx, producer, row, noted, sample);
    if (noted === null && sample) return { status: 'skipped', error: 'Sample data (never sent)' };
    const rehearsing = rehearser === null ? null : ((await usersRepo(deps.meta).findById(rehearser))?.email ?? null);
    if (rehearser !== null && rehearsing === null) return { status: 'skipped', error: 'Sample data (never sent)' };
    const { addressed, to: addressedTo, lookedUp } = await addressOf(ctx, box, producer, row);
    const found = rehearsing ?? addressedTo;
    if (!plausibleAddress(found)) return { status: 'skipped', error: 'No email on file' };
    // A person who deleted their details since the message was queued: read as they are now, and written to no more.
    if (await toForgotten(ctx, box.definition, row, addressed, columnRecipientOf(producer)?.column)) return { status: 'skipped', error: 'No email on file' };
    // A test server's demo people are the one exception (`lead-sources/demo-seam.ts`, never in production).
    const held = deps.keepsMail === true && !found.trim().toLowerCase().endsWith(`@${ERASED_DOMAIN}`);
    if (reservedAddress(found) && !held && !(await isDemoPersonAddress(found))) return { status: 'skipped', error: 'A reserved address (for examples and tests)' };
    const templateKey = box.definition.kinds[kind];
    if (templateKey === undefined) return { status: 'failed', error: sentence(`No email is set for "${kind}"`) };
    // A found person's tell mail: its template made with the engine's sentences and its Object link (`leads/tell.ts`).
    const tell = deps.tell === undefined ? null : await deps.tell.prepare({ box, db: ctx.db, view: ctx.view, row, to: found.trim(), zone: ctx.zone, now: ctx.now });
    if (tell !== null && 'skip' in tell) return { status: 'failed', error: sentence(tell.skip) };
    // A found person not told yet gets no other mail. When this database's found people cannot be read, it waits.
    if (tell === null && deps.untold !== undefined) {
      let by: string | null;
      try {
        by = await deps.untold(found.trim(), box.connectionId);
      } catch (error) {
        if (error instanceof UntoldUnjudgedError) return { wait: UNTOLD_UNJUDGED_SENTENCE };
        throw error;
      }
      if (by !== null) return { status: 'skipped', error: untoldSentence(by) };
    }

    const own = cols.language === undefined ? undefined : row[cols.language];
    // The row's own language first, when a message can be written in it; for a row addressed now, the one looked up with the address.
    const language = tell !== null ? tell.locale : (usableLanguage(own) ?? addressed?.language ?? undefined);
    const locale =
      (typeof language === 'string' && language !== '' ? negotiateLocale(language.replace(/_/g, '-')) : null) ?? (await recipientLocale(deps.meta, null));
    // The tell mail goes while its template is switched off: it is locked on while people are kept.
    const stored = tell !== null ? tell.template : await resolveEmailTemplate(deps.meta, templateKey, locale);
    if (stored === null) return { status: 'failed', error: 'The email is switched off, or has no text' };
    // A copy an operator edited still carries the blocks the app says every copy carries (`must-carry.ts`).
    const template = tell !== null ? stored : withMustCarry(stored, shippedTemplateOf((await appFacts(box.row.manifestId)).manifest, templateKey, { key: box.appKey, slug: await slugOfInstall(box.row.manifestId) }), locale);

    // Marketing or service (the app's `outbox.classes`; an app built for an older Adminium says neither, and its mail is
    // service). Marketing mail skips the do-not-email list and those with no basis, and is refused while the sender is not
    // ready: recorded as skipped, never tried again in a loop, and the people who manage e-mail are told once.
    const manifest = (await appFacts(box.row.manifestId)).manifest ?? {};
    // The tell mail is service mail with no purpose, whatever the package says: it offers nothing, and it must reach them.
    const mailClass = tell !== null ? 'service' : mailClassOf(manifest, { outboxKind: kind });
    // The sender it goes as: the workspace of the outbox's database (the first by position), or the one the template names.
    const sender = await resolveMailSender(deps.meta, { connectionId: box.connectionId, templateKey });
    // The consent purpose the kind is sent for (`outbox.purposes`): a marketing kind is judged for it instead of the
    // newsletter; a service kind that names one skips a person whose latest answer for it is "no" (a survey
    // invitation sent as service mail never reaches a person who said no to surveys), and the do-not-email list too:
    // a purpose marks the mail as an offer the person may refuse, and a stranger can type anyone's address into a
    // public form. A service kind with no purpose (a receipt) is never stopped by the list.
    const purpose = tell !== null ? null : mailPurposeOf(manifest, kind);
    // A kind that prints a survey's link is about an invitation, whose person the consent log knows by their row too.
    const survey = printsSurveyLink(manifest, kind) ? await invitationOf(ctx, producer, row) : null;
    const surveyPerson = survey === null ? null : invitationPerson(box.connectionId, survey.row);
    let marketingBasis: 'consent' | 'existing-customers' | null = null;
    let marketingPerson: { connectionId: string; table: string; key: string } | null = null;
    let objection: { purpose: NonNullable<typeof purpose>; person: { connectionId: string; table: string; key: string } | null } | undefined;
    // A proven hard bounce (a signed notice, or the relay refusing the mailbox) stops service mail too, a receipt
    // included: nobody can put an address there by typing it in, and every mail more hurts the sender's name.
    if (mailClass === 'service' && (await marketing().consent.stop.hardBounced(found.trim()))) return { status: 'skipped', error: HARD_BOUNCED_SENTENCE };
    if (mailClass === 'service' && purpose !== null) {
      const person = surveyPerson ?? (await recipientPerson(ctx, box, row, found, addressed))?.ref ?? null;
      const standing = await marketing().consent.stateFor({ person, address: found.trim() }, purpose);
      if (standing.state === 'no') return { status: 'skipped', error: sentence(saidNoSentence(purpose)) };
      // The list is asked by the bare address: one that is not plain could be delivered past it, so it is not sent.
      if (!PLAIN_RECIPIENT.test(found.trim()) || (await marketing().consent.stop.has(found.trim()))) return { status: 'skipped', error: STOPPED_FOR_PURPOSE_SENTENCE };
      objection = { purpose, person };
    }
    if (mailClass === 'marketing') {
      // A survey's invitation is judged on the person it names, never on the invitation row: their own yes, their basis.
      const person = (surveyPerson === null ? null : await invitedPerson(ctx, surveyPerson)) ?? (await recipientPerson(ctx, box, row, found, addressed));
      marketingPerson = person?.ref ?? surveyPerson;
      const kit = marketing();
      const verdict = await kit.verdict({
        address: found.trim(),
        person: marketingPerson,
        purpose: purpose ?? DEFAULT_MARKETING_PURPOSE,
        existingCustomer: person === null ? false : await existingCustomer(deps.meta, kit, ctx.view, person),
      });
      if ('skip' in verdict) return { status: 'skipped', error: sentence(marketingSkipSentence(verdict.skip)) };
      const from = await fromOf(deps.meta, template.brand, sender);
      if (from === null) return { status: 'failed', error: 'Email is not set up on this server' };
      const refused = await kit.refusal(from, { postal: sender.postal });
      if (refused !== null) {
        await kit.tellRefused({ about: `outbox:${box.appKey}:${kind}`, source: `${box.appKey} · ${kind}`, refusal: refused }).catch(() => 0);
        return { status: 'skipped', error: sentence(marketingRefusalSentence(refused)) };
      }
      marketingBasis = verdict.send;
    }
    // A person's wording may read only what the template itself reads: never
    // another column of a linked row, however it is spelled.
    const reads = new Set([...placeholders([template.subject, template.preheader, template.blocks, template.footer]), ...showWhenNames(template.blocks)]);
    // Never a list's row, nor a QR code: those are drawn by the template's own blocks, which the wording replaces.
    const personal = new Set([...reads].filter((name) => !name.startsWith('row.') && !name.endsWith('.qr')));
    const text = (column: string | undefined) => {
      const value = column === undefined ? undefined : row[column];
      return typeof value === 'string' && value.trim() !== '' ? onlyReads(value, personal) : undefined;
    };
    // A tell mail is never sent in words a person typed over it: they could leave out what the law says it must hold.
    const asked: { subject?: string | undefined; body?: string | undefined } = tell !== null ? {} : { subject: text(cols.subjectOverride), body: text(cols.bodyOverride) };
    // A rehearsal's mail says it is a test in its subject, so it is never taken for a real customer's.
    const override = rehearser === null ? asked : { ...asked, subject: `${TEST_MARK}${asked.subject ?? String(template.subject ?? '')}` };
    // A person's wording replaces the blocks; the template's own are sent only without it.
    if (override.body === undefined && (template.blocks as { block?: unknown }[]).some((block) => block.block === 'email.html')) {
      return { status: 'failed', error: 'The email has an HTML block, which cannot carry what a person typed' };
    }

    // The template really sent writes the words — US English when the recipient's language has none —
    // and the recipient's own tag in THAT language the clock and the digits: never Arabic digits in an English email.
    const forms = valueForms({ locale: formatTag(typeof language === 'string' ? language : null, template.locale), zone: ctx.zone, currency: ctx.currency, now: ctx.now });
    let to = found.trim();
    const holder = await codeHolder(box, ctx, row, to, addressed);
    // A choice reads its label in the language the template is written in.
    const labels = ctx.labels?.(template.locale);
    const columnKey = await columnKeyOf(box, producer);
    const blankOf = heldElsewhere(box, ctx, to, addressed, columnKey);
    const rehearsal = rehearser === null ? null : rehearsalMail(box, ctx, rehearser, rehearsing, to, override.subject);
    // What its reader may read of it, before anything is written or a link is made.
    const judged = await judgedFor(box, ctx, { producer, row, blocks: template.blocks as readonly Record<string, unknown>[], holder, addressed, rehearsing: rehearser !== null });
    if ('status' in judged || 'wait' in judged) return judged;
    if (producer?.onlyWithRows === true && override.body === undefined && [...judged.lists.values()].every((list) => list.rows.length === 0)) return { status: 'skipped', error: NOTHING_TO_TELL };
    const { vars, withheld, read } = await variables(box, { ...ctx, forms, labels, blankOf }, row, addressed, holder, rehearsal, judged.about);
    // The Object link is the engine's alone, sealed: never a column's value of that name.
    delete vars[OBJECT_LINK_VARIABLE];
    if (tell !== null) Object.assign(vars, tell.vars);
    vars['signInLink'] = '';
    if (reads.has('signInLink')) {
      const minted = await signInLink(box, ctx, row, to, addressed, producer);
      vars['signInLink'] = minted.link;
      to = minted.to;
    }
    // An invitation's sign-in link: the same, for the person the message is to, lasting seven days.
    vars['inviteLink'] = '';
    if (reads.has('inviteLink')) {
      const minted = await signInLink(box, ctx, row, to, addressed, producer, true);
      vars['inviteLink'] = minted.link;
      to = minted.to;
    }
    // A survey's link, made now and only for a kind that prints one (`survey-link.ts`); never a column's value of that name.
    delete vars[SURVEY_LINK_VARIABLE];
    let surveyKeep: SurveyLink['keep'] = null;
    if (printsSurveyLink(manifest, kind) && reads.has(SURVEY_LINK_VARIABLE)) {
      const made = await surveyLinkFor({ meta: deps.meta, db: ctx.db, view: ctx.view, now: ctx.now }, survey, to);
      if ('skip' in made) return { status: 'skipped', error: sentence(made.skip) };
      vars[SURVEY_LINK_VARIABLE] = made.link;
      surveyKeep = made.keep;
    }
    // A service mail sent for a purpose carries that purpose's stop link and the two list headers: never a column's value of that name.
    // With no stop link (the mail door is not reachable) it is not sent, as a confirmation is not: every one carries a way to say no.
    delete vars[STOP_LINK_VARIABLE];
    let listHeaders: Record<string, string> | undefined;
    if (objection !== undefined) {
      const stop = await marketing()
        .serviceStop({ to, purpose: objection.purpose, locale: template.locale ?? locale })
        .catch((error: unknown) => {
          deps.logger?.warn({ err: error, appKey: box.appKey }, 'a service mail\'s stop link could not be made');
          return null;
        });
      if (stop === null) return { status: 'skipped', error: STOP_LINK_UNREACHABLE_SENTENCE };
      vars[STOP_LINK_VARIABLE] = stop.url;
      listHeaders = stop.headers;
    }
    // A review's link, made now and only for a kind that prints one (`review-link.ts`); never a column's value of that name.
    delete vars[REVIEW_LINK_VARIABLE];
    const reviewLinks = (manifest as { outbox?: { reviewLinks?: NonNullable<Outbox['reviewLinks']> } }).outbox?.reviewLinks;
    if (reviewLinks !== undefined && reviewLinks.kinds.includes(kind) && reads.has(REVIEW_LINK_VARIABLE)) {
      const base = await guestBase(box.appKey, await slugOfInstall(box.row.manifestId));
      const secret = deps.secret ?? emailRuntimeSecret();
      if (secret === null || secret === undefined || secret === '') return { status: 'failed', error: 'Email is not set up on this server' };
      const made = await reviewLinkFor({ meta: deps.meta, secret, db: ctx.db, view: ctx.view, now: ctx.now, base }, { appKey: box.appKey, connectionId: box.connectionId, block: reviewLinks, definition: box.definition, message: row, to });
      if ('skip' in made) return { status: 'skipped', error: sentence(made.skip) };
      vars[REVIEW_LINK_VARIABLE] = made.link;
    }
    // The status page's link of the row the mail is about (`status-link.ts`); never a column's value of that name.
    delete vars[STATUS_LINK_VARIABLE];
    let withoutLink: string | null = null;
    const status = statusLinkKind(manifest, kind);
    if (status !== undefined && reads.has(STATUS_LINK_VARIABLE)) {
      const secret = deps.secret ?? emailRuntimeSecret();
      if (secret === null || secret === undefined || secret === '') return { status: 'failed', error: 'Email is not set up on this server' };
      const made = await statusLinkFor({ meta: deps.meta, secret, db: ctx.db, view: ctx.view, now: ctx.now, reach: deps.reach ?? UNREACHED }, { installId: box.row.manifestId, manifest, entry: status, message: row, holders: holder === null ? [] : [holder], rehearsal: rehearser !== null });
      if ('skip' in made) return { status: 'skipped', error: sentence(made.skip) };
      vars[STATUS_LINK_VARIABLE] = 'link' in made ? made.link : '';
      if ('without' in made) withoutLink = made.without;
    }
    // A reply goes to the person the row's staff column names, when the producer says so and somebody who signs in is there;
    // else to the house's own address, when its settings name one that is an address; else to its sender's reply-to.
    const house = await houseReplyTo(box, ctx.db);
    const replyTo = (await staffReplyTo({ meta: deps.meta, db: ctx.db, view: ctx.view, outboxId: ctx.outbox.id }, producer, row)) ?? house ?? sender.replyTo;
    // The calendar entry the template carries, and the two links that add it: never a column's value of those names.
    delete vars[CALENDAR_GOOGLE_VARIABLE];
    delete vars[CALENDAR_OUTLOOK_VARIABLE];
    let calendarPart: EmailCalendarPart | undefined;
    const calendarLink = (await appFacts(box.row.manifestId)).calendar[templateKey];
    if (calendarLink !== undefined) {
      // The studio, on every mail of the visit: a calendar ties an update to its organiser, so never the staff member a reply may go to.
      const organizer = house ?? sender.replyTo ?? bareAddress((await fromOf(deps.meta, template.brand, sender)) ?? '');
      const made = await calendarPartFor({ meta: deps.meta, db: ctx.db, view: ctx.view, now: ctx.now }, { appKey: box.appKey, connectionId: box.connectionId, definition: box.definition, link: calendarLink, message: row, to, locale: template.locale ?? locale, organizer: { name: vars['appName'] ?? sender.name ?? '', email: organizer } }).catch((error: unknown) => {
        // The confirmation still goes: the entry is a convenience beside it.
        deps.logger?.warn({ err: error, appKey: box.appKey }, 'the calendar entry of an app email could not be made; it goes without one');
        return null;
      });
      calendarPart = made?.part;
      vars[CALENDAR_GOOGLE_VARIABLE] = made?.google ?? '';
      vars[CALENDAR_OUTLOOK_VARIABLE] = made?.outlook ?? '';
    }
    // Every name the email will print has its value — or it does not go, rather than go with `{{…}}` in it.
    // First, the blocks whose own condition is not met leave: nothing below asks for what only they print.
    const shown = withConditionsSettled(withoutUnmetBlocks(template, vars, withheld), vars, withheld);
    const sent = withOverride({ subject: shown.subject, blocks: shown.blocks as readonly Record<string, unknown>[] }, override);
    // Words that need the status link never go with a hole in its place.
    if (withoutLink !== null && statusLinkNeeded({ ...sent, preheader: template.preheader, footer: template.footer })) return { status: 'skipped', error: sentence(statusLinkShut(withoutLink)) };
    // The rows each list names (an order's tickets), each row judged the same way: every `{{row.*}}` filled, a code only to its holder.
    const rows: Record<string, Record<string, string>[]> = {};
    // The codes drawn as QR codes (the whole value of an image, a row's image); met in text, a code prints as itself.
    const drawn = drawnQrCodes(sent.blocks);
    for (const block of sent.blocks) {
      if (block['block'] !== 'email.rows' || typeof block['id'] !== 'string') continue;
      const data = typeof block['data'] === 'object' && block['data'] !== null ? (block['data'] as Record<string, unknown>) : {};
      // A reader's own rows; in a mail judged for its reader, no list is read past what they may see.
      const own = judged.lists.get(block['id']);
      const listed = own !== undefined ? await listedAs(own, { forms, shareCodes: ctx.shareCodes, labels }) : producer?.readsAs !== undefined || readerRowsOf(block as never) !== null ? null : await rowsFor(box, { ...ctx, forms, labels, blankOf }, row, data, holder, rehearsal);
      if (listed === null) return { status: 'failed', error: LIST_UNREADABLE };
      const names = [...requiredPlaceholders([data['row'], data['empty']])].filter((name) => name.startsWith('row.'));
      for (const one of listed) {
        const missing = names.filter((name) => !Object.hasOwn(one.vars, name));
        const held = missing.filter((name) => one.withheld.has(name));
        if (held.length > 0) return { status: 'failed', error: codeWithheldSentence(held) };
        if (missing.length > 0) return { status: 'failed', error: unfilledSentence(missing) };
        const long = [...drawn].filter((name) => name.startsWith('row.') && !fitsQr(one.vars[name]));
        if (long.length > 0) return { status: 'failed', error: qrTooLongSentence(long) };
      }
      rows[block['id']] = listed.map((one) => one.vars);
    }
    const unfilled = [...requiredPlaceholders([sent.subject, template.preheader, sent.blocks, template.footer])].filter((name) => !name.startsWith('row.') && !Object.hasOwn(vars, name));
    const codes = unfilled.filter((name) => withheld.has(name));
    if (codes.length > 0) return { status: 'failed', error: codeWithheldSentence(codes) };
    if (unfilled.length > 0) return { status: 'failed', error: unfilledSentence(unfilled) };
    // A QR code draws so many bytes of text at most: a longer code is never queued (it could only fail later, after the row reads sent).
    const long = [...drawn].filter((name) => !name.startsWith('row.') && !fitsQr(vars[name]));
    if (long.length > 0) return { status: 'failed', error: qrTooLongSentence(long) };
    // The pictures from rows' file columns, each checked against the row it is read through: only those go with the message.
    const shownPictures = await rowPictures({ meta: deps.meta, connectionId: box.connectionId, view: ctx.view, blocks: sent.blocks, vars, withheld, rows: read });
    if (shownPictures.refused !== null) return { status: 'failed', error: sentence(shownPictures.refused) };
    const written = typeof row[cols.to] === 'string' ? (row[cols.to] as string).trim() : null;
    // What a marketing mail carries: the unsubscribe link (a mail on the existing-customers basis has no purpose), its two
    // headers and the locked footer, in the template's language, naming the business as the mail's own banner does.
    const carry =
      marketingBasis === null
        ? undefined
        : await marketing().carry({
            to,
            purpose: marketingBasis === 'existing-customers' ? null : (purpose ?? DEFAULT_MARKETING_PURPOSE),
            locale: template.locale,
            business: vars['appName'] ?? sender.name ?? undefined,
            replyTo,
            // The postal address of the sender it goes as (a workspace's), else the server's.
            postal: sender.postal,
          });
    return {
      to,
      reader: await messageReader(box, ctx, holder, addressed, to),
      toOffice: addressed?.bySetting === true,
      readerKey: addressed?.bySetting !== true && addressed?.byColumn === undefined ? CUSTOMER_KEY_PURPOSE : addressed?.byColumn !== undefined ? columnKey : undefined,
      // The template checked above is the one sent: never resolved again, as it may have been edited meanwhile.
      email: {
        to,
        templateKey,
        locale,
        vars,
        // The banner names the business the mail is from, not Adminium.
        brandName: vars['appName'],
        template: shown,
        sender,
        ...(Object.keys(rows).length === 0 ? {} : { rows }),
        ...(shownPictures.pictures.size === 0 ? {} : { pictures: shownPictures.pictures }),
        ...(override.subject === undefined && override.body === undefined ? {} : { override }),
        // A marketing mail with no reply address of its own takes the marketing mail settings' one (the carry's).
        ...((carry?.replyTo ?? replyTo) === null ? {} : { replyTo: (carry?.replyTo ?? replyTo)! }),
        // Mail to a contact says its class (a refusal for good at send time then stop-lists the address); mail to the house has none.
        ...(mailClass === 'staff' ? {} : { mailClass }),
        ...(carry === undefined ? {} : { marketing: carry }),
        // What it was judged on, sealed with it: the hand-over asks the same again (`jobs/email-send.ts`).
        ...(marketingBasis === null ? {} : { standing: { purpose: purpose ?? DEFAULT_MARKETING_PURPOSE, basis: marketingBasis, person: marketingPerson } }),
        // A service mail's purpose, likewise asked again at the hand-over.
        ...(objection === undefined ? {} : { objection }),
        ...(listHeaders === undefined ? {} : { listHeaders }),
        ...(calendarPart === undefined ? {} : { calendar: calendarPart }),
      },
      ...(surveyKeep === null ? {} : { survey: surveyKeep }),
      ...(withoutLink === null ? {} : { note: sentence(statusLinkWithout(withoutLink)) }),
      ...(written === to ? {} : { recordTo: to }),
      ...(lookedUp && typeof language === 'string' && language !== '' && language !== own ? { language } : {}),
    };
  }

  /** A write of the outbox's own to one row, only while `still` holds; the row as written, or null. */
  async function settle(
    box: LiveOutbox,
    target: { view: SnapshotView; outbox: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Awaited<ReturnType<ConnectionManager['data']>>['dialect'] },
    pk: Row,
    values: Row,
    still: (query: Parameters<NonNullable<Parameters<RecordWriteService['update']>[0]['refine']>>[0]) => ReturnType<NonNullable<Parameters<RecordWriteService['update']>[0]['refine']>>,
  ): Promise<Row | null> {
    const result = await deps.writes.update({
      target: { connectionId: box.connectionId, view: target.view, table: target.outbox, db: target.db, dialect: target.dialect },
      pk,
      values,
      context: outboxContext(box.appKey, target.outbox.id),
      refine: still,
      skipIfNone: true,
      announce: async () => {},
    });
    return result.count > 0 ? result.after : null;
  }

  /**
   * One app's rows that have come due, each on its own: judged, made ready,
   * then CLAIMED — marked sent in a statement of its own, only while it is
   * still queued as it was read — and only then handed to the mail queue. So
   * a row a person skipped while its email was being made is not sent; two
   * senders never both send one row; and one row that fails (a bad column, a
   * refused write, a broken setting) takes nobody else's status back with it.
   * A crash between the claim and the mail queue loses that one email rather
   * than sending it twice: the row reads sent until the pass is looked at
   * (`unfinished`), and then says that it did not go.
   */
  async function sendBox(box: LiveOutbox, now: number): Promise<number> {
    const pass = { app: box.appKey, connectionId: box.connectionId, since: now };
    const name = `${pass.app}:${pass.connectionId}:${String(now)}`;
    let look: Promise<string | null> | undefined;
    passes.add(name);
    try {
      // Queued before the first claim, and taken back once every email of the pass is in the mail queue.
      return await sendRows(box, now, async () => {
        look ??= jobsRepo(deps.meta)
          .enqueue({ kind: OUTBOX_UNFINISHED_JOB_KIND, payload: pass, runAt: now + OUTBOX_UNFINISHED_AFTER_MS, dedupeKey: `${OUTBOX_UNFINISHED_JOB_KIND}:${name}` })
          .then((job) => job.id);
        const asked = look;
        // One that could not be queued costs the message at hand; the next one asks again.
        asked.catch(() => {
          if (look === asked) look = undefined;
        });
        await asked;
      });
    } finally {
      passes.delete(name);
      const id = await look?.catch(() => null);
      if (id != null) await jobsRepo(deps.meta).cancel(id).catch(() => false);
    }
  }

  async function unfinished({ app, connectionId, since }: { app: string; connectionId: string; since: number }): Promise<number> {
    if (passes.has(`${app}:${connectionId}:${String(since)}`)) throw new Error('this pass is still under way');
    const box = (await deps.live()).find((candidate) => candidate.appKey === app && candidate.connectionId === connectionId);
    const view = box === undefined ? null : await deps.viewFor(connectionId);
    if (box === undefined || view === null) return 0;
    const cols = box.definition.columns;
    const { db, dialect } = await deps.manager.data(connectionId);
    const outbox = view.table(box.definition.table);
    const key = outbox.primaryKey[0];
    const sentAt = cols.sentAt === undefined ? undefined : outbox.columns.get(cols.sentAt);
    // With no moment to tell the pass by, nothing says which rows are its own.
    if (key === undefined || sentAt === undefined) return 0;
    const spelled = (ms: number) => bindWriteValue(sentAt, new Date(ms).toISOString(), dialect);
    const ofPass = (query: AnyUpdateQuery) => query.where(sql.ref(cols.status), '=', 'sent').where(sql.ref(sentAt.name), '>', spelled(since - 1_000)).where(sql.ref(sentAt.name), '<', spelled(since + 1_000));
    const rows = (await db.selectFrom(outbox.id as never).selectAll().where(cols.status as never, '=', 'sent' as never).where(sql.ref(sentAt.name), '>', spelled(since - 1_000)).where(sql.ref(sentAt.name), '<', spelled(since + 1_000)).execute()) as Row[];
    const mails = rows.filter((row) => !isTextKind(box.definition, String(row[cols.kind] ?? '')) && (cols.relayAcceptedAt === undefined || row[cols.relayAcceptedAt] == null));
    if (mails.length === 0) return 0;
    const queued = new Set<string>();
    for (const { payload } of await deps.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', EMAIL_SEND_JOB_KIND).where('createdAt', '>=', since - 1_000).execute()) {
      const report = ((typeof payload === 'string' ? JSON.parse(payload) : payload) as { report?: EmailSendReport }).report;
      if (report !== undefined && report.app === app && report.connectionId === connectionId && report.table === outbox.id && report.sentAt !== undefined && Math.abs(report.sentAt - since) < 1_000) queued.add(String(report.pk[key]));
    }
    let settled = 0;
    for (const row of mails) {
      if (queued.has(String(row[key]))) continue;
      const values: Row = { [cols.status]: 'failed', [sentAt.name]: null };
      if (cols.error !== undefined) values[cols.error] = 'Not sent: the server stopped before the email was ready';
      const done = await settle(box, { view, outbox, db, dialect }, { [key]: row[key] }, values, ofPass);
      if (done === null) continue;
      settled += 1;
      deps.logger?.warn({ appKey: app, pk: row[key] }, 'the server stopped before an app email was queued; its row says that it did not go');
      await deps.tell?.notTold({ box, target: { db, dialect }, view, row }).catch(() => undefined);
      deps.announce?.(connectionId, outbox, done);
    }
    return settled;
  }

  async function sendRows(box: LiveOutbox, now: number, beforeClaim: () => Promise<void>): Promise<number> {
    await deps.timesRight?.(box, now);
    const view = await deps.viewFor(box.connectionId);
    if (view === null) return 0;
    const handle = await deps.manager.data(box.connectionId);
    const { db, dialect } = handle;
    const outbox = view.table(box.definition.table);
    const key = outbox.primaryKey[0];
    if (key === undefined) return 0;
    const cols = box.definition.columns;
    const tenant = await connectionTenantConfig(deps.meta, box.connectionId);
    const zone = tenant?.timezone ?? 'UTC';
    const due = cols.due === undefined ? undefined : outbox.columns.get(cols.due);
    const target = { view, outbox, db, dialect };
    const at = new Date(now).toISOString();
    /** The codes shared links open rows with here, read once a message is about to be made. */
    let shareCodes: ShareCodes | undefined;
    /** What the app's public entries withhold from a row's parent's reader, likewise. */
    let withholds: TableWithholds | undefined;
    /** What the connection's people may forget of themselves, likewise. */
    let forgets: TableForgets | undefined;
    /** The app's choice labels, likewise. */
    let labels: ((locale: string) => ChoiceLabels) | undefined;
    let asked: Promise<MailReaders> | undefined;
    /** Who a mail is judged for: the key and its entries once a pass, what each person holds each time. */
    const readers = (rules: TableWithholds): Promise<MailReaders> => {
      asked ??= (async () => {
        const [key, facts, names] = await Promise.all([deps.customerKeyOf?.(box.appKey, box.connectionId) ?? null, appFacts(box.row.manifestId), appTablesRepo(deps.meta).realNames(box.connectionId, box.appKey)]);
        return mailReaders({ meta: deps.meta, key, manifest: facts.manifest, names, db, view, dialect, withholds: rules, now });
      })();
      asked.catch(() => {
        asked = undefined;
      });
      return asked;
    };
    /**
     * Sent already: it says when it went and records no failure. (A message
     * that failed keeps when it was tried, with the reason, and a person may
     * queue it again.)
     */
    const sentBefore = (row: Row): boolean =>
      cols.sentAt !== undefined &&
      row[cols.sentAt] !== null &&
      row[cols.sentAt] !== undefined &&
      (cols.error === undefined || row[cols.error] === null || row[cols.error] === undefined || row[cols.error] === '' || wentWithoutLink(row[cols.error]));
    /** While the row is still queued as it was read: same address, same wording. */
    const unchanged = (row: Row) => (query: AnyUpdateQuery) => {
      let still = query.where(sql.ref(cols.status), '=', 'queued');
      for (const column of [cols.to, cols.subjectOverride, cols.bodyOverride]) {
        if (column === undefined) continue;
        const value = row[column];
        still = value === null || value === undefined ? still.where(sql.ref(column), 'is', null) : still.where(sql.ref(column), '=', value as string);
      }
      return still;
    };
    const sentAtWindow = (query: AnyUpdateQuery) => {
      let still = query.where(sql.ref(cols.status), '=', 'sent');
      const sentAt = cols.sentAt === undefined ? undefined : outbox.columns.get(cols.sentAt);
      if (sentAt === undefined) return still;
      const spelled = (ms: number) => bindWriteValue(sentAt, new Date(ms).toISOString(), dialect);
      still = still.where(sql.ref(sentAt.name), '>', spelled(now - 1_000)).where(sql.ref(sentAt.name), '<', spelled(now + 1_000));
      return still;
    };

    let query = db.selectFrom(outbox.id as never).selectAll().where(cols.status as never, '=', 'queued' as never);
    // Only what has come due: a batch whose window is open, a message for a later
    // day, wait — and so does one whose day cannot be worked out yet.
    // A reminder before a moment goes as soon as it is queued: the scan queues it
    // only once its lead has come, and its due column keeps the moment itself
    // (the visit's start, which makes a moved visit a new reminder, and which a
    // desk's "Send now" writes too, so the scan's own one does not follow).
    if (due !== undefined) {
      const spelled = bindWriteValue(due, at, dialect);
      const producers = box.definition.producers ?? [];
      const timed = [...new Set(producers.filter((p) => p.due !== undefined || p.batchMinutes !== undefined || p.holdSeconds !== undefined).map((p) => p.kind))];
      const ahead = [...new Set(producers.filter((p) => 'before' in p).map((p) => p.kind))].filter((kind) => !timed.includes(kind));
      query = query.where((eb) =>
        eb.or([
          eb(sql.ref(due.name), '<=', spelled),
          timed.length === 0 ? eb(sql.ref(due.name), 'is', null) : eb.and([eb(sql.ref(due.name), 'is', null), eb(sql.ref(cols.kind), 'not in', timed)]),
          ...(ahead.length === 0 ? [] : [eb(sql.ref(cols.kind), 'in', ahead)]),
        ]),
      );
    }
    const waiting = heldInMemory.waiting(box.row.id, now);
    if (waiting.length > 0) query = query.where(sql.ref(key), 'not in', waiting as never);
    const rows = (await query.orderBy(key as never).limit(OUTBOX_BATCH).execute()) as Row[];
    // Judged again, all together, just before they go.
    const verdicts = await verdictsFor(
      { db, view, outbox, definition: box.definition, zone, read: settingReader(deps.meta, db, view, box.connectionId), now, paymentHold: createPaymentHolds(deps.meta, box.connectionId, now, view.model.defaultSchema) },
      rows,
      'send',
    );
    const settled: Row[] = [];
    /** A found person's tell mail that did not go: their row says so (`leads/tell.ts`); nothing else is told. */
    const notTold = async (row: Row): Promise<void> => {
      if (deps.tell === undefined) return;
      await deps.tell.notTold({ box, target, view, row }).catch((error: unknown) => deps.logger?.warn({ err: error, appKey: box.appKey }, 'a found person could not be marked not told'));
    };
    /** The originals still owed of the rows a message links, made now if they can be: nothing is asked while nothing at all is owed. */
    let owes: Promise<boolean> | undefined;
    const owedTo = async (row: Row): Promise<Awaited<ReturnType<typeof settleOwed>>> => {
      const pipeline = deps.documents?.();
      owes ??= pipeline === undefined ? Promise.resolve(false) : anyOwed(deps.meta, box.connectionId);
      if (pipeline === undefined || !(await owes)) return { state: 'none' };
      let found: Awaited<ReturnType<typeof settleOwed>> = { state: 'none' };
      for (const column of new Set(Object.values(box.definition.links ?? {}))) {
        const id = row[column];
        const tableId = id === null || id === undefined ? undefined : referenced(view, box.definition.table, column);
        const only = tableId === undefined ? undefined : view.table(tableId).primaryKey[0];
        if (tableId === undefined || only === undefined) continue;
        const one = await settleOwed({ meta: deps.meta, pipeline }, box.connectionId, { table: tableId, pk: { [only]: id } });
        // One nobody can promise is told of at once; one on its way is waited for.
        if (one.state !== 'none' && found.state !== 'held') found = one;
      }
      return found;
    };
    for (const row of rows) {
      const pk = { [key]: row[key] };
      /** Marked sent, and its email not in the mail queue yet. */
      let onlyClaimed = false;
      try {
        const verdict = verdicts.get(row);
        if (sentBefore(row)) {
          // Sent already, and queued again by a door that skipped the moves' check.
          deps.logger?.warn({ appKey: box.appKey, pk: row[key] }, 'a sent app email was queued again; it is not sent twice');
          const back = await settle(box, target, pk, { [cols.status]: 'sent' }, (q) => q.where(sql.ref(cols.status), '=', 'queued'));
          if (back !== null) settled.push(back);
          continue;
        }
        if (verdict?.skip !== undefined) {
          const values: Row = { [cols.status]: 'skipped' };
          if (cols.skipReason !== undefined) values[cols.skipReason] = verdict.skip;
          else if (cols.error !== undefined) values[cols.error] = skipSentence(verdict.skip);
          const skipped = await settle(box, target, pk, values, (q) => q.where(sql.ref(cols.status), '=', 'queued'));
          if (skipped !== null) settled.push(skipped);
          continue;
        }
        if (verdict?.heldSince !== undefined) {
          // A request to pay while a payment for its row is on its way: it waits an hour, saying only that it is held.
          const values: Row = {};
          if (due !== undefined) values[due.name] = normalizeWriteValue(due, new Date(now + PAYMENT_HOLD_RETRY_MS).toISOString());
          if (cols.error !== undefined) values[cols.error] = paymentHoldSentence();
          if (Object.keys(values).length > 0) {
            const held = await settle(box, target, pk, values, (q) => q.where(sql.ref(cols.status), '=', 'queued'));
            if (held !== null) settled.push(held);
          } else {
            // Nowhere to write the wait: this process keeps it, so the row does not head every batch.
            heldInMemory.hold(box.row.id, row[key], now + PAYMENT_HOLD_RETRY_MS);
          }
          continue;
        }
        if (verdict?.due !== undefined && due !== undefined) {
          // Its day moved ahead, or can no longer be worked out: it waits.
          const values = { [due.name]: verdict.due === null ? null : normalizeWriteValue(due, new Date(verdict.due).toISOString()) };
          const moved = await settle(box, target, pk, values, (q) => q.where(sql.ref(cols.status), '=', 'queued'));
          if (moved !== null) settled.push(moved);
          continue;
        }
        shareCodes ??= await shareCodesOn(deps.meta, box.connectionId, { key: box.appKey, manifest: (await appFacts(box.row.manifestId)).manifest });
        withholds ??= await withholdsOn(deps.meta, box.connectionId, { key: box.appKey, manifest: (await appFacts(box.row.manifestId)).manifest });
        forgets ??= await forgetsOn(deps.meta, box.connectionId, { key: box.appKey, manifest: (await appFacts(box.row.manifestId)).manifest });
        labels ??= await choiceLabels(deps.meta, box.connectionId);
        // A text kind leaves here: it shares the claim's guards and nothing of the mail's making.
        if (isTextKind(box.definition, String(row[cols.kind] ?? ''))) {
          let written: Awaited<ReturnType<typeof sendText>>;
          try {
            written = await sendText(box, { db, view, outbox, zone, clock: tenant?.timezone ?? null, currency: tenant?.currency ?? null, now, shareCodes, withholds, forgets, labels }, row, {
              at,
              claim: (values) => settle(box, target, pk, values, unchanged(row)),
              afterClaim: (values) => settle(box, target, pk, values, sentAtWindow),
            });
          } catch {
            // Its own handling, and no error's words in the log: a database's message can quote the value it refused.
            deps.logger?.warn({ appKey: box.appKey, pk: row[key] }, 'an app text could not be written');
            const values: Row = { [cols.status]: 'failed' };
            if (cols.error !== undefined) values[cols.error] = TEXT_NOT_PREPARED;
            if (cols.textReason !== undefined) values[cols.textReason] = textLineCode(TEXT_NOT_PREPARED);
            const failed = await settle(box, target, pk, values, (q) => q.where(sql.ref(cols.status), '=', 'queued')).catch(() => null);
            if (failed !== null) settled.push(failed);
            continue;
          }
          if (written !== null) settled.push(written.row);
          if (written?.queued === true) await effectOf(box, view, written.row, now);
          continue;
        }
        // The original of a row it is about is being made: the message waits for it a moment, then goes and says so.
        const owed = await owedTo(row);
        if (owed.state === 'waiting' && now - owed.since < ORIGINAL_WAIT_MS) {
          heldInMemory.hold(box.row.id, row[key], now + ORIGINAL_AGAIN_MS);
          await jobsRepo(deps.meta)
            .enqueue({ kind: OUTBOX_SEND_JOB_KIND, payload: { app: box.appKey }, runAt: now + ORIGINAL_AGAIN_MS + 100, dedupeKey: `${OUTBOX_SEND_JOB_KIND}:${box.appKey}:original` })
            .catch((error: unknown) => deps.logger?.warn({ err: error, appKey: box.appKey }, 'an app email that waits for a document goes with the next look'));
          continue;
        }
        const ready = await prepare(box, { db, view, outbox, zone, currency: tenant?.currency ?? null, now, shareCodes, withholds, forgets, labels, readers: () => readers(withholds!) }, row);
        if ('wait' in ready) {
          // Still queued, for a later pass: this process keeps the wait, so the row does not head every batch.
          heldInMemory.hold(box.row.id, row[key], now + UNTOLD_WAIT_MS);
          if (cols.error !== undefined) {
            const held = await settle(box, target, pk, { [cols.error]: ready.wait }, (q) => q.where(sql.ref(cols.status), '=', 'queued'));
            if (held !== null) settled.push(held);
          }
          continue;
        }
        if ('status' in ready) {
          const values: Row = { [cols.status]: ready.status };
          if (cols.error !== undefined) values[cols.error] = ready.error;
          const done = await settle(box, target, pk, values, unchanged(row));
          if (done !== null) {
            settled.push(done);
            await notTold(row);
          }
          continue;
        }
        if (owed.state !== 'none') ready.email = withLine(ready.email, (await translatorIn(deps.meta, (ready.email.locale ?? 'en-US').replaceAll('-', '_'))).t('files:originals.mail', { defaultValue: 'The document is still being prepared. It will be behind the link shortly.' }));
        // The claim: sent, now, only while nobody changed it since it was read.
        const claim: Row = { [cols.status]: 'sent' };
        if (cols.sentAt !== undefined) claim[cols.sentAt] = at;
        if (cols.error !== undefined) claim[cols.error] = ready.note ?? null;
        if (ready.recordTo !== undefined) claim[cols.to] = ready.recordTo;
        if (ready.language !== undefined && cols.language !== undefined) claim[cols.language] = ready.language;
        await beforeClaim();
        const claimed = await settle(box, target, pk, claim, unchanged(row));
        if (claimed === null) continue;
        onlyClaimed = true;
        // A named survey's invitation keeps the hash of the link's token, now that the message is this sender's: while
        // it is still unanswered, else the message does not go.
        if (ready.survey !== undefined && !(await keepSurveyToken(target, ready.survey))) {
          const values: Row = { [cols.status]: 'skipped' };
          if (cols.error !== undefined) values[cols.error] = sentence(SURVEY_LINK_SKIPS.answered);
          if (cols.sentAt !== undefined) values[cols.sentAt] = null;
          settled.push((await settle(box, target, pk, values, sentAtWindow)) ?? claimed);
          continue;
        }
        // The document the email carries, drawn (or the one already drawn) now:
        // an email that should carry one never goes without it.
        const wanted = (await appFacts(box.row.manifestId)).attach[ready.email.templateKey];
        let attachments: EmailSendAttachmentRef[] = [];
        if (wanted !== undefined) {
          const drawn = await documentFor(box, view, claimed, wanted, ready.email.locale, { rules: withholds ?? new Map(), reader: ready.reader, ...(ready.readerKey === undefined ? {} : { readerKey: ready.readerKey }) }, ready.toOffice, ready.to).catch((error: unknown): { error: string; absent?: true; notForRow?: true } => {
            deps.logger?.warn({ err: error, appKey: box.appKey }, 'the document an app email carries could not be drawn');
            return { error: 'The document could not be drawn' };
          });
          // No add-on the app has draws the kind, and the template may go without it — or the row has no such
          // document (money given back has no receipt): sent without the part and its marked blocks.
          if ('error' in drawn && drawn.absent === true && (wanted.optional === true || drawn.notForRow === true)) {
            ready.email = { ...ready.email, template: withoutAttachmentBlocks(ready.email.template) };
          } else if ('error' in drawn) {
            const values: Row = { [cols.status]: 'failed' };
            if (cols.error !== undefined) values[cols.error] = sentence(drawn.error);
            if (cols.sentAt !== undefined) values[cols.sentAt] = null;
            settled.push((await settle(box, target, pk, values, sentAtWindow)) ?? claimed);
            continue;
          }
          else attachments = drawn.attachments;
        }
        let job: unknown = null;
        let why = 'Email is not set up on this server';
        try {
          job = await enqueueEmail(
            { meta: deps.meta, logger: deps.logger === undefined ? undefined : { info: () => undefined, warn: deps.logger.warn.bind(deps.logger) }, secret: deps.secret },
            {
              ...ready.email,
              ...(attachments.length === 0 ? {} : { attachments }),
              report: { app: box.appKey, connectionId: box.connectionId, table: outbox.id, pk: { [key]: row[key] as string | number }, sentAt: now },
              // One claim, one email: queued twice for it, the mail queue keeps one.
              dedupeKey: `app-outbox:${box.appKey}:${outbox.id}:${String(row[key])}:${String(now)}`,
            },
          );
        } catch (error) {
          deps.logger?.warn({ err: error, appKey: box.appKey }, 'an app email could not be queued');
          why = 'The email could not be queued';
        }
        if (job === null) {
          // Claimed and never queued: it did not go.
          const values: Row = { [cols.status]: 'failed' };
          if (cols.error !== undefined) values[cols.error] = why;
          if (cols.sentAt !== undefined) values[cols.sentAt] = null;
          settled.push((await settle(box, target, pk, values, sentAtWindow)) ?? claimed);
          await notTold(row);
          continue;
        }
        onlyClaimed = false;
        settled.push(claimed);
        // A found person's tell mail went: they are told, now.
        if (deps.tell !== undefined) await deps.tell.told({ box, target, view, row }, now).catch((error: unknown) => deps.logger?.warn({ err: error, appKey: box.appKey }, 'a found person could not be marked told'));
        // The status is committed and the email queued: now the change it makes.
        await effectOf(box, view, claimed, now);
      } catch (error) {
        // This row alone: it fails, with a reason, and the others go on.
        deps.logger?.warn({ err: error, appKey: box.appKey, pk: row[key] }, 'an app email could not be prepared');
        const values: Row = { [cols.status]: 'failed' };
        if (cols.error !== undefined) values[cols.error] = 'The email could not be prepared';
        if (onlyClaimed && cols.sentAt !== undefined) values[cols.sentAt] = null;
        const failed = await settle(box, target, pk, values, onlyClaimed ? sentAtWindow : (q) => q.where(sql.ref(cols.status), '=', 'queued')).catch(() => null);
        if (failed !== null) {
          settled.push(failed);
          await notTold(row);
        }
      }
    }
    for (const row of settled) deps.announce?.(box.connectionId, outbox, row);
    return settled.length;
  }

  /**
   * One text kind's row: judged by the send path, claimed as an email is, then
   * queued as a sealed job. Its due column is NEVER written: a shut window
   * holds the job, because the scan knows a reminder by its due column and a
   * new date would make it queue another reminder every minute. Nothing here
   * logs an error's own words, which could quote the number.
   */
  async function sendText(
    box: LiveOutbox,
    ctx: Parameters<typeof prepareText>[1],
    row: Row,
    write: { at: string; claim: (values: Row) => Promise<Row | null>; afterClaim: (values: Row) => Promise<Row | null> },
  ): Promise<{ row: Row; queued: boolean } | null> {
    const cols = box.definition.columns;
    const key = ctx.outbox.primaryKey[0]!;
    const refused = async (status: 'skipped' | 'failed', error: string) => {
      const values: Row = { [cols.status]: status };
      if (cols.error !== undefined) values[cols.error] = sentence(error);
      if (cols.textReason !== undefined) values[cols.textReason] = textLineCode(error);
      const done = await write.claim(values);
      return done === null ? null : { row: done, queued: false };
    };
    let ready: Awaited<ReturnType<typeof prepareText>>;
    try {
      ready = await prepareText(box, ctx, row);
    } catch {
      deps.logger?.warn({ appKey: box.appKey, pk: row[key] }, 'an app text could not be prepared');
      return refused('failed', TEXT_NOT_PREPARED);
    }
    if ('status' in ready) return refused(ready.status, ready.error ?? TEXT_NOT_PREPARED);

    const claim: Row = { [cols.status]: 'sent', [cols.to]: ready.text.text.to };
    if (cols.sentAt !== undefined) claim[cols.sentAt] = write.at;
    // Held for its sending hours: `sent` keeps it from being queued again, and the line says it has not gone yet.
    if (cols.error !== undefined) claim[cols.error] = ready.text.opensAt === null ? (ready.note ?? null) : textWaitingSentence(ready.text.opensAt);
    if (cols.textReason !== undefined) claim[cols.textReason] = ready.text.opensAt === null ? 'queued' : 'waiting';
    if (ready.language !== undefined && cols.language !== undefined) claim[cols.language] = ready.language;
    const claimed = await write.claim(claim);
    if (claimed === null) return null;

    let queued: Awaited<ReturnType<TextSendPath['queue']>>;
    try {
      queued = await ready.path.queue(ready.text, {
        // The message, stable across re-queues: what stops a second delivery opening while the first is unsettled.
        messageKey: `app-outbox:${box.appKey}:${ctx.outbox.id}:${String(row[key])}`,
        claimKey: String(ctx.now),
        report: { app: box.appKey, connectionId: box.connectionId, table: ctx.outbox.id, pk: { [key]: row[key] as string | number }, sentAt: ctx.now, ...(ready.note === undefined ? {} : { note: ready.note }) },
        // What the conversation with this number shows of it: never its words. Named by the install (`shop~b`), whose roles read it.
        about: { app: grantKeyOf({ manifestKey: box.appKey, instanceSlug: await slugOfInstall(box.row.manifestId) }), template: ready.template },
      });
    } catch {
      deps.logger?.warn({ appKey: box.appKey, pk: row[key] }, 'an app text could not be queued');
      queued = { queued: false, reason: 'could-not-queue' };
    }
    if (queued.queued) return { row: claimed, queued: true };
    if (queued.reason === 'earlier-send-open') {
      // It stays sent: the earlier try may have gone, and this row must not read as safe to queue again.
      const open: Row = {};
      if (cols.error !== undefined) open[cols.error] = TEXT_EARLIER_OPEN;
      if (cols.textReason !== undefined) open[cols.textReason] = textLineCode(TEXT_EARLIER_OPEN);
      if (Object.keys(open).length === 0) return { row: claimed, queued: false };
      return { row: (await write.afterClaim(open)) ?? claimed, queued: false };
    }
    const values: Row = { [cols.status]: 'failed' };
    if (cols.error !== undefined) values[cols.error] = TEXT_NOT_QUEUED;
    if (cols.textReason !== undefined) values[cols.textReason] = textReasonCode('could-not-queue');
    if (cols.sentAt !== undefined) values[cols.sentAt] = null;
    return { row: (await write.afterClaim(values)) ?? claimed, queued: false };
  }

  /** One text made ready: the send path's own checks, on the number and the words as they are now. Writes nothing. */
  async function prepareText(
    box: LiveOutbox,
    ctx: {
      db: Kysely<SourceDatabase>;
      view: SnapshotView;
      outbox: ResolvedTable;
      zone: string;
      /** The business's clock as set, or null: the send window then reads the destination country's zones. */
      clock: string | null;
      currency: string | null;
      now: number;
      shareCodes: ShareCodes;
      withholds: TableWithholds;
      forgets: TableForgets;
      labels?: ((locale: string) => ChoiceLabels) | undefined;
    },
    row: Row,
  ): Promise<Outcome | { path: Pick<TextSendPath, 'prepare' | 'queue'>; text: Extract<TextPrepared, { action: 'send' }>; template: string; note?: string; language?: string }> {
    const cols = box.definition.columns;
    const recipient = box.definition.recipient;
    const kind = String(row[cols.kind] ?? '');
    const producer = producerOf(box.definition, kind);
    // A preview is never a real text: staff have no phone field to send a rehearsal to.
    const key = Object.fromEntries(ctx.outbox.primaryKey.map((column) => [column, row[column]]));
    const noted = await rehearsalRowOwner(deps.meta, box.connectionId, ctx.outbox.id, key);
    const sample = await isSampleRow(deps.meta, ctx.db, box, ctx.outbox, key);
    if (noted === null && sample) return { status: 'skipped', error: TEXT_SAMPLE };
    if (noted !== null && (await rehearsalOf(box, ctx, producer, row, noted, sample)) !== null) return { status: 'skipped', error: TEXT_REHEARSAL };

    const path = deps.texts?.() ?? null;
    if (path === null) return { status: 'skipped', error: TEXT_NOT_CONNECTED };

    // The number as the person's row holds it now. Only a row that links nobody keeps the number typed on it.
    const addressed = await addressFor({ db: ctx.db, view: ctx.view, outboxId: ctx.outbox.id, read: settingReader(deps.meta, ctx.db, ctx.view, box.connectionId) }, box.definition, producer, row);
    const linksNobody = (row[recipient.via] === null || row[recipient.via] === undefined) && (recipient.fallback === undefined || row[recipient.fallback.via] === null || row[recipient.fallback.via] === undefined);
    const phone = addressed.address ?? (linksNobody ? numberOnFile(row[cols.to]) : null);
    if (phone === null) return { status: 'skipped', error: TEXT_NO_NUMBER };
    if (await toForgotten(ctx, box.definition, row, addressed, undefined)) return { status: 'skipped', error: TEXT_NO_NUMBER };

    const templateKey = box.definition.kinds[kind];
    if (templateKey === undefined) return { status: 'failed', error: sentence(`No text is set for "${kind}"`) };
    const own = cols.language === undefined ? undefined : row[cols.language];
    const language = usableLanguage(own) ?? addressed.language ?? undefined;
    const locale = (typeof language === 'string' && language !== '' ? negotiateLocale(language.replace(/_/g, '-')) : null) ?? (await recipientLocale(deps.meta, null));
    const stored = await textTemplatesRepo(deps.meta).findSendable(templateKey, locale);
    if (stored === null) return { status: 'failed', error: TEXT_NO_WORDS };

    const facts = await appFacts(box.row.manifestId);
    const manifest = facts.manifest ?? ({} as AppManifest);
    const codeColumns = new Set((manifest.requiredSchema?.tables ?? []).flatMap((table) => table.columns.filter((column) => isCodeColumn(column as never)).map((column) => column.ref)));
    // A person's wording goes through the same checks, and reads only what the template reads.
    const reads = new Set(placeholders([stored.body]));
    const typed = cols.bodyOverride === undefined ? undefined : row[cols.bodyOverride];
    const body = typeof typed === 'string' && typed.trim() !== '' ? onlyReads(typed, reads) : stored.body;

    const forms = valueForms({ locale: formatTag(typeof language === 'string' ? language : null, stored.locale), zone: ctx.zone, currency: ctx.currency, now: ctx.now });
    const labels = ctx.labels?.(stored.locale);
    // No holder: a text carries nobody's codes.
    const { vars } = await variables(box, { ...ctx, forms, labels, blankOf: heldElsewhere(box, ctx, '', addressed) }, row, addressed, null, null);

    // The status page's link, the one link a text may carry (`status-link.ts`); never a column's value of that name.
    delete vars[STATUS_LINK_VARIABLE];
    const status = statusLinkKind(manifest, kind);
    let statusLink: string | undefined;
    let note: string | undefined;
    if (status !== undefined && reads.has(STATUS_LINK_VARIABLE)) {
      const secret = deps.secret ?? emailRuntimeSecret();
      if (secret === null || secret === undefined || secret === '') return { status: 'failed', error: TEXT_NOT_CHECKED };
      const made = await statusLinkFor({ meta: deps.meta, secret, db: ctx.db, view: ctx.view, now: ctx.now, reach: deps.reach ?? UNREACHED }, { installId: box.row.manifestId, manifest, entry: status, message: row, holders: addressed.byColumn !== undefined ? [addressed.byColumn] : addressed.address === null ? [] : (addressed.numberOf ?? []), rehearsal: false });
      if ('skip' in made) return { status: 'skipped', error: sentence(made.skip) };
      if ('without' in made && textNeedsStatusLink(body)) return { status: 'skipped', error: sentence(statusLinkShut(made.without)) };
      statusLink = 'link' in made ? made.link : '';
      if ('without' in made) note = sentence(statusLinkWithout(made.without));
    }

    const settings = box.definition.settings;
    const house = settings === undefined ? undefined : await settingsRow(ctx.db, settings.table);
    const line = (column: string | undefined): string | null => {
      const value = column === undefined ? undefined : house?.[column];
      const text = typeof value === 'string' ? value.replaceAll(/\s+/g, ' ').trim() : '';
      return text === '' ? null : text;
    };
    const table = ctx.view.table(recipient.table);
    const personKey = table.primaryKey[0];
    const person = addressed.person === null || personKey === undefined || addressed.person[personKey] === null || addressed.person[personKey] === undefined
      ? null
      : { connectionId: box.connectionId, table: table.id, key: pkLabel(table, { [personKey]: addressed.person[personKey] }) };

    const prepared = await path.prepare({
      phone,
      textClass: mailClassOf(manifest as never, { outboxKind: kind }) === 'marketing' ? 'marketing' : 'service',
      waiting: isWaitingKind(box.definition, kind),
      template: body,
      language: stored.locale,
      values: vars,
      ...(statusLink === undefined ? {} : { statusLink }),
      codeNames: codeNamesIn(body, codeColumns),
      zone: ctx.clock,
      notAfter: producer !== undefined && 'before' in producer ? (slotInstant(cols.due === undefined ? null : row[cols.due])?.getTime() ?? null) : null,
      // Named by the name chosen for texts (`sms/text-name.ts`), never by the one the app's emails are signed with.
      business: { name: await textBusinessName(deps.meta, line(settings?.textName)), phone: line(settings?.phone), email: line(settings?.replyTo) },
      person,
    });
    if (prepared.action === 'skip') return { status: 'skipped', error: textReasonSentence(prepared.reason) };
    if (prepared.action === 'fail') return { status: 'failed', error: TEXT_NOT_CHECKED };
    return { path, text: prepared, template: templateKey, ...(note === undefined ? {} : { note }), ...(typeof language === 'string' && language !== '' && language !== own ? { language } : {}) };
  }

  /**
   * The `onSent` change of a message the sender itself just sent — never of
   * a row that arrived `sent` (an import, sample data, an undo): nothing was
   * sent for it. Made once (`effect_at`), or refused once (`effect_error`);
   * a failure that is not a refusal (the database, the network) is handed to
   * a job that tries again, a few times. Nothing here throws.
   */
  async function effectOf(box: LiveOutbox, view: SnapshotView, row: Row, sentAt: number): Promise<void> {
    const cols = box.definition.columns;
    const producer = (box.definition.producers ?? []).find((candidate) => candidate.kind === row[cols.kind] && candidate.onSent !== undefined);
    if (producer === undefined) return;
    const key = view.table(box.definition.table).primaryKey[0];
    if (key === undefined) return;
    try {
      await applyEffect(box, view, producer, row);
    } catch (error) {
      deps.logger?.warn({ err: error, appKey: box.appKey }, 'the change an app email makes once sent failed; it is tried again');
      if (cols.effectAt === undefined || cols.effectError === undefined) return;
      await jobsRepo(deps.meta)
        .enqueue({
          kind: OUTBOX_EFFECT_JOB_KIND,
          payload: { app: box.appKey, pk: row[key] as string | number, sentAt },
          runAt: Date.now() + 60_000,
          maxAttempts: 5,
          dedupeKey: `${OUTBOX_EFFECT_JOB_KIND}:${box.appKey}:${String(row[key])}:${String(sentAt)}`,
        })
        .catch((failure: unknown) => deps.logger?.warn({ err: failure, appKey: box.appKey }, 'the retry of an app email’s change could not be queued'));
    }
  }

  /**
   * The document a message carries: the app's own profile of that kind for
   * the row the message links, drawn — or, while the row is unchanged, the one
   * drawn before (the same reuse as the staff and public doors, so a second
   * email of an unchanged invoice carries the same document and takes no new
   * number). The PDF when the add-on made one (Latin text), else its HTML print
   * copy. Every reason there is none is said, and the email does not go.
   */
  async function documentFor(
    box: LiveOutbox,
    view: SnapshotView,
    row: Row,
    wanted: { kind: string; link: string },
    locale: string | undefined,
    /** Drawn for the person the message goes to: what a row's other holder keeps is left out. */
    withhold: DocumentWithhold,
    toOffice: boolean,
    /** The address the message goes to. */
    to: string,
  ): Promise<{ attachments: EmailSendAttachmentRef[] } | { error: string; absent?: true; notForRow?: true }> {
    const pipeline = deps.documents?.();
    // `absent`: no add-on that draws the kind is attached to the app and on — never an attached one that is late or failing.
    if (pipeline === undefined) return { error: 'Documents cannot be drawn on this server' };
    const column = box.definition.links?.[wanted.link];
    const id = column === undefined ? undefined : row[column];
    if (column === undefined || id === null || id === undefined) return { error: 'The message names no row to draw its document for' };
    const tableId = referenced(view, box.definition.table, column);
    if (tableId === undefined) return { error: 'The message names no row to draw its document for' };
    const table = view.table(tableId);
    const key = table.primaryKey[0];
    const facts = await appFacts(box.row.manifestId);
    const ref = (await appTablesRepo(deps.meta).forInstall(box.connectionId, box.appKey)).find((record) => recordIsTable(record, table, view.model.defaultSchema))?.ref;
    const profile = await appProfileFor(deps.meta, box.connectionId, box.appKey, tableId, wanted.kind);
    // Absent also when the add-on that draws it is here and does not draw the kind yet: the document waits for its update.
    const kindsOf = async () => (await addOnAvailability(deps.meta, box.appKey, pipeline.runtime, box.connectionId)).kindsOf;
    const detached = async (addOnKey?: string) => (facts.manifest === null ? false : await appDocumentDetached(deps.meta, facts.manifest, ref, wanted.kind, addOnKey, await kindsOf(), box.connectionId));
    const neverMade = async () => (facts.manifest === null ? false : await appDocumentDetached(deps.meta, facts.manifest, ref, wanted.kind, undefined, await kindsOf(), box.connectionId));
    if (profile === null || key === undefined || ref === undefined || facts.manifest === null) {
      return { error: `The ${wanted.kind} is not available: it was not made for the app, as its add-on was not there when it was installed`, ...((await neverMade()) ? { absent: true as const } : {}) };
    }
    if (!profile.enabled) return { error: `The ${wanted.kind} is not available: its profile is switched off` };
    const off = await appDocumentOff({ meta: deps.meta, manifest: facts.manifest, profile, table: ref, runtime: pipeline.runtime });
    if (off !== null) return { error: `The ${wanted.kind} is not available: ${off.reason}`, ...((await detached(profile.addOnKey)) ? { absent: true as const } : {}) };
    // A document the app's customers may open is theirs in an email as it is on their page: never another person's, nor a draft's.
    const { holders } = pipeline;
    const { reader } = withhold;
    const opened = (facts.manifest.publicAccess ?? []).some((entry) => entry.table === ref && publicDocumentsOf(entry).some((one) => one.kind === wanted.kind));
    // And the original of an issued row goes to nobody the row went to since, whether or not customers may open it.
    const isTheirs =
      holders === undefined || toOffice ? undefined : async (document: Paper): Promise<boolean> => ((opened && reader !== null) || isOfIssue(document) ? await holders.mayBeSentTo(profile, document, reader, to) : true);
    const outcome = await renderDocument(pipeline, {
      profileId: profile.id,
      pk: { [key]: id },
      requestedBy: null,
      actorKind: 'system',
      reuse: true,
      isTheirs,
      withhold,
      ...(locale === undefined ? {} : { locale: locale.replace(/_/g, '-') }),
    });
    if (outcome.status === 'skipped') {
      if (outcome.reason === 'row-gone') return { error: `The ${wanted.kind} could not be drawn: its row is gone` };
      if (outcome.reason === 'not-theirs') return { error: `The ${wanted.kind} was issued to somebody else, or to another address: void it and issue another to whom it is for` };
      if (outcome.reason === 'not-for-row') return { error: `This row has no ${wanted.kind}`, absent: true, notForRow: true };
      return { error: `The ${wanted.kind} is not available: its add-on draws nothing`, ...((await detached(profile.addOnKey)) ? { absent: true as const } : {}) };
    }
    if (outcome.status === 'failed') return { error: outcome.held === undefined ? `The ${wanted.kind} could not be drawn: ${outcome.error}` : await whyNot(deps.meta, outcome, null) };
    if ((await isTheirs?.(outcome.document)) === false) {
      return { error: `The ${wanted.kind} is not this person's: its row belongs to somebody else now, or is not shown to customers yet` };
    }
    const attachments: EmailSendAttachmentRef[] = [];
    let bytes = 0;
    for (const fileId of mailedFilesOf(outcome.document)) {
      const file = await filesRepo(deps.meta).findById(fileId);
      if (file === null || file.deletedAt !== null) return { error: `The ${wanted.kind} was drawn, but its file is gone` };
      attachments.push({ fileId: file.id, filename: file.filename });
      bytes += file.sizeBytes;
    }
    if (attachments.length === 0) return { error: `The ${wanted.kind} was drawn, but its file is gone` };
    const cap = await settingsRepo(deps.meta).get('email.maxAttachmentBytes');
    if (typeof cap === 'number' && bytes > cap) return { error: `The ${wanted.kind} is larger than an email may carry` };
    return { attachments };
  }

  /** Make one message's change and write what became of it; throws only when it should be tried again. */
  async function applyEffect(box: LiveOutbox, view: SnapshotView, producer: OutboxProducer, row: Row): Promise<void> {
    const cols = box.definition.columns;
    const outbox = view.table(box.definition.table);
    const key = outbox.primaryKey[0];
    if (key === undefined) return;
    const handle = await deps.manager.data(box.connectionId);
    const marks = cols.effectAt !== undefined && cols.effectError !== undefined;
    if (marks && (row[cols.effectAt!] !== null && row[cols.effectAt!] !== undefined || (row[cols.effectError!] !== null && row[cols.effectError!] !== undefined))) return;
    const refused = await effect(box, view, handle, producer, row);
    if (!marks) return;
    const mark: Row = refused === null ? { [cols.effectAt!]: new Date().toISOString() } : { [cols.effectError!]: sentence(refused) };
    const result = await deps.writes.update({
      target: { connectionId: box.connectionId, view, table: outbox, db: handle.db, dialect: handle.dialect },
      pk: { [key]: row[key] },
      values: mark,
      context: outboxContext(box.appKey, outbox.id),
      refine: (query) => query.where(sql.ref(cols.effectAt!), 'is', null).where(sql.ref(cols.effectError!), 'is', null),
      skipIfNone: true,
      announce: async () => {},
    });
    if (result.count > 0 && result.after !== null) deps.announce?.(box.connectionId, outbox, result.after);
  }

  /** The retry job: the change of a message the sender sent at `sentAt`, if still not made. */
  async function retryEffect(input: { app: string; pk: string | number; sentAt: number }): Promise<void> {
    const box = (await deps.live()).find((candidate) => candidate.appKey === input.app);
    if (box === undefined) return;
    const view = await deps.viewFor(box.connectionId);
    if (view === null) return;
    const cols = box.definition.columns;
    const outbox = view.table(box.definition.table);
    const { db } = await deps.manager.data(box.connectionId);
    const row = await rowOf(db, view, outbox.id, input.pk);
    // Still the message that was sent then.
    const sentAt = cols.sentAt === undefined ? null : slotInstant(row?.[cols.sentAt]);
    if (row === null || row[cols.status] !== 'sent' || sentAt === null || Math.abs(sentAt.getTime() - input.sentAt) >= 1_000) return;
    const producer = (box.definition.producers ?? []).find((candidate) => candidate.kind === row[cols.kind] && candidate.onSent !== undefined);
    if (producer === undefined) return;
    await applyEffect(box, view, producer, row);
  }

  /**
   * One `onSent` change, through the ordinary write: the row the message is
   * about, or the row its foreign key names. Null when made (or when there is
   * nothing to change: the invoice names no project); the refusal's own
   * words when the write path refused it (the project is already done).
   */
  async function effect(
    box: LiveOutbox,
    view: SnapshotView,
    handle: Awaited<ReturnType<ConnectionManager['data']>>,
    producer: OutboxProducer,
    row: Row,
  ): Promise<string | null> {
    const onSent = producer.onSent!;
    const aboutId = referenced(view, box.definition.table, producer.link);
    const about = await rowOf(handle.db, view, aboutId, row[producer.link]);
    if (aboutId === undefined || about === null) return 'The row this message is about is gone';
    const table = view.table(onSent.table);
    const key = table.primaryKey[0];
    if (key === undefined) return 'The row to change has no single key';
    const id = onSent.via === undefined ? about[view.table(aboutId).primaryKey[0] ?? ''] : about[onSent.via];
    // Nothing linked: nothing to change.
    if (id === null || id === undefined) return null;
    const before = await rowOf(handle.db, view, table.id, id);
    if (before === null) return 'The row to change is gone';
    const values = Object.fromEntries(
      Object.entries(onSent.set).map(([column, value]) => {
        const resolved = table.columns.get(column);
        return [column, resolved === undefined ? value : normalizeWriteValue(resolved, value)];
      }),
    );
    // Another table's row: judged like anyone's write, its change a move the table allows.
    const context = outboxEffectContext(box.appKey);
    let outcome;
    try {
      outcome = await deps.writes.update({
        target: { connectionId: box.connectionId, view, table, db: handle.db, dialect: handle.dialect },
        pk: { [key]: id },
        values,
        before,
        context,
        announce: async () => {},
      });
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) return error.message;
      throw error;
    }
    if (outcome.count === 0 || outcome.after === null) return 'The row to change is gone';
    // Announced like any write: the screens, the rules, the other producers.
    deps.announce?.(box.connectionId, table, outcome.after);
    await deps
      .emit?.({
        connectionId: box.connectionId,
        table,
        action: 'update',
        entity: { connectionId: box.connectionId, table: table.id, pk: { [key]: id }, label: String(id) },
        before,
        after: outcome.after,
        origin: 'automation',
        hops: context.hops,
      })
      .catch((error: unknown) => deps.logger?.warn({ err: error, appKey: box.appKey }, 'the change an app email made was not announced'));
    // The rows that change's move moved too (a project's room, an order's offer), each a change of its own.
    if ((outcome.effects?.length ?? 0) > 0) {
      await deps
        .announceEffects?.({ connectionId: box.connectionId, view, effects: outcome.effects, origin: 'automation', actor: { kind: 'system', id: null, label: context.actor?.label ?? `${box.appKey} outbox` }, hops: context.hops })
        .catch((error: unknown) => deps.logger?.warn({ err: error, appKey: box.appKey }, 'the rows an app email’s change moved too were not announced'));
    }
    return null;
  }

  async function sendApp(appKey: string, now: number = Date.now()): Promise<number> {
    if (deps.userMail?.() === false) return 0;
    const box = (await deps.live()).find((candidate) => candidate.appKey === appKey);
    return box === undefined ? 0 : sendBox(box, now);
  }

  async function sweep(now: number = Date.now()): Promise<number> {
    if (deps.userMail?.() === false) return 0;
    let total = 0;
    for (const box of await deps.live()) {
      try {
        total += await sendBox(box, now);
      } catch (error) {
        deps.logger?.warn({ err: error, appKey: box.appKey }, 'app outbox sweep failed');
      }
    }
    return total;
  }

  /** Stamps `recipient.bounced` on the person a bounced message was to, while their row holds that address. */
  async function markBounced(definition: LiveOutbox['definition'], view: SnapshotView, handle: { db: Kysely<SourceDatabase>; dialect: Parameters<typeof bindWriteValue>[2] }, report: EmailSendReport, message: Row): Promise<void> {
    const recipient = definition.recipient;
    const column = recipient.bounced;
    const person = message[recipient.via];
    const to = message[definition.columns.to];
    if (column === undefined || recipient.email === undefined || person === null || person === undefined || typeof to !== 'string') return;
    const table = view.table(recipient.table);
    const key = table.primaryKey[0];
    if (key === undefined || table.primaryKey.length !== 1) return;
    const stored = await rowOf(handle.db, view, recipient.table, person);
    if (stored === null || !sameAddress(String(stored[recipient.email] ?? ''), to)) return;
    const at = table.columns.get(column);
    await deps.writes.update({
      target: { connectionId: report.connectionId, view, table, db: handle.db, dialect: handle.dialect },
      pk: { [key]: stored[key] },
      values: { [column]: at === undefined ? new Date().toISOString() : normalizeWriteValue(at, new Date().toISOString()) },
      before: stored,
      context: outboxContext(report.app, table.id),
      announce: async () => {},
    });
  }

  async function markUndelivered(report: EmailSendReport, error: unknown): Promise<void> {
    const stored = await appOutboxesRepo(deps.meta).findOnConnection(report.app, report.connectionId);
    if (stored === null) return;
    const definition = JSON.parse(stored.definition) as LiveOutbox['definition'];
    if (definition.table !== report.table) return;
    const view = await deps.viewFor(report.connectionId);
    if (view === null) return;
    const handle = await deps.manager.data(report.connectionId);
    const outbox = view.table(definition.table);
    const cols = definition.columns;
    const detail = error instanceof Error ? error.message : String(error);
    const values: Row = { [cols.status]: 'failed' };
    if (cols.error !== undefined) values[cols.error] = sentence(`Not delivered: ${detail}`);
    // With no column to say it failed, it forgets when it went: a person may queue it again.
    else if (cols.sentAt !== undefined) values[cols.sentAt] = null;
    // A bounce takes back the proof that it left.
    if (cols.relayAcceptedAt !== undefined) values[cols.relayAcceptedAt] = null;
    const result = await deps.writes.update({
      target: { connectionId: report.connectionId, view, table: outbox, db: handle.db, dialect: handle.dialect },
      pk: report.pk,
      values,
      context: outboxContext(report.app, outbox.id),
      // A row the desk has since queued again is theirs, and one sent again since is another message's.
      refine: (query) => {
        let still = query.where(sql.ref(cols.status), '=', 'sent');
        const sentAt = cols.sentAt === undefined ? undefined : outbox.columns.get(cols.sentAt);
        if (sentAt !== undefined && report.sentAt !== undefined) {
          const spelled = (ms: number) => bindWriteValue(sentAt, new Date(ms).toISOString(), handle.dialect);
          still = still.where(sql.ref(sentAt.name), '>', spelled(report.sentAt - 1_000)).where(sql.ref(sentAt.name), '<', spelled(report.sentAt + 1_000));
        }
        return still;
      },
      skipIfNone: true,
      announce: async () => {},
    });
    if (result.count > 0 && result.after !== null) deps.announce?.(report.connectionId, outbox, result.after);
    // The person's row says their mail does not arrive (an invitation never read): only while it holds the address that bounced.
    if (result.count > 0 && result.after !== null) {
      await markBounced(definition, view, handle, report, result.after).catch((error: unknown) => deps.logger?.warn({ err: error, appKey: report.app }, 'a bounce could not be marked on the person'));
    }
    // A found person's tell mail refused for good after it went (a bounce): they were not told after all.
    if (result.count > 0 && result.after !== null && deps.tell !== undefined) {
      await deps.tell
        .notTold({ box: { appKey: report.app, connectionId: report.connectionId, definition }, target: handle, view, row: result.after })
        .catch((error: unknown) => deps.logger?.warn({ err: error, appKey: report.app }, 'a found person could not be marked not told'));
    }
  }

  /**
   * The relay accepted this message: the positive proof it left, on the row it
   * was sent for. Only that message: the row must still be `sent`, at the same
   * moment, so a late stamp never lands on a failed row or on a later resend.
   * Writes one column, once. Nothing to do for an outbox without the column.
   */
  async function markRelayAccepted(report: EmailSendReport, at: number): Promise<void> {
    const stored = await appOutboxesRepo(deps.meta).findOnConnection(report.app, report.connectionId);
    if (stored === null) return;
    const definition = JSON.parse(stored.definition) as LiveOutbox['definition'];
    const stamp = definition.columns.relayAcceptedAt;
    const sentColumn = definition.columns.sentAt;
    // With no moment to tell this message from a later resend, it proves nothing: no stamp.
    if (definition.table !== report.table || stamp === undefined || sentColumn === undefined || report.sentAt === undefined) return;
    const sentMs = report.sentAt;
    const view = await deps.viewFor(report.connectionId);
    if (view === null) return;
    const handle = await deps.manager.data(report.connectionId);
    const outbox = view.table(definition.table);
    const cols = definition.columns;
    await deps.writes.update({
      target: { connectionId: report.connectionId, view, table: outbox, db: handle.db, dialect: handle.dialect },
      pk: report.pk,
      values: { [stamp]: new Date(at).toISOString() },
      context: outboxContext(report.app, outbox.id),
      refine: (query) => {
        const sentAt = outbox.columns.get(sentColumn);
        if (sentAt === undefined) return query.where(sql.lit(1), '=', sql.lit(0));
        const spelled = (ms: number) => bindWriteValue(sentAt, new Date(ms).toISOString(), handle.dialect);
        return query
          .where(sql.ref(cols.status), '=', 'sent')
          .where(sql.ref(stamp), 'is', null)
          .where(sql.ref(sentAt.name), '>', spelled(sentMs - 1_000))
          .where(sql.ref(sentAt.name), '<', spelled(sentMs + 1_000));
      },
      skipIfNone: true,
      announce: async () => {},
    });
  }

  /** The stored outbox and the row a delivery reports to, or null when either is gone. */
  async function textRowOf(report: TextSendReport) {
    const stored = await appOutboxesRepo(deps.meta).findOnConnection(report.app, report.connectionId);
    if (stored === null) return null;
    const definition = JSON.parse(stored.definition) as LiveOutbox['definition'];
    if (definition.table !== report.table) return null;
    const view = await deps.viewFor(report.connectionId);
    if (view === null) return null;
    return { definition, view, handle: await deps.manager.data(report.connectionId), outbox: view.table(definition.table) };
  }

  async function markText(report: TextSendReport, delivery: TextDelivery): Promise<void> {
    const mark = textRowMark(delivery);
    if (mark === null) return;
    const found = await textRowOf(report);
    if (found === null) return;
    const { definition, view, handle, outbox } = found;
    const cols = definition.columns;
    const values: Row = {};
    let from: readonly string[] = ['sent'];
    const reason = cols.textReason;
    if (mark.mark === 'went') {
      // Clears what an earlier report wrote: a provider can move a message from failed to delivered.
      if (cols.error === undefined && reason === undefined) return;
      values[cols.status] = 'sent';
      if (cols.error !== undefined) values[cols.error] = report.note ?? null;
      if (reason !== undefined) values[reason] = 'sent';
      from = ['sent', 'failed'];
    } else if (mark.mark === 'unknown') {
      // Stays sent, so nobody reads it as safe to queue again.
      if (cols.error === undefined && reason === undefined) return;
      if (cols.error !== undefined) values[cols.error] = mark.error;
      if (reason !== undefined) values[reason] = textLineCode(mark.error);
    } else {
      if (reason !== undefined) values[reason] = delivery.reason === null ? textLineCode(mark.error) : textReasonCode(delivery.reason);
      values[cols.status] = mark.mark === 'dropped' ? 'skipped' : 'failed';
      if (cols.error !== undefined) values[cols.error] = sentence(mark.error);
      else if (mark.mark === 'failed' && cols.sentAt !== undefined) values[cols.sentAt] = null;
      if (mark.mark === 'dropped' && cols.skipReason !== undefined) {
        const skip = outbox.table.columns.find((column) => column.name === cols.skipReason);
        if (skip?.logicalType !== 'enum' || (view.model.enums ?? []).some((one) => one.id === skip.enumRef && one.values.includes('no-longer-needed'))) values[cols.skipReason] = 'no-longer-needed';
      }
    }
    const result = await deps.writes.update({
      target: { connectionId: report.connectionId, view, table: outbox, db: handle.db, dialect: handle.dialect },
      pk: report.pk,
      values,
      context: outboxContext(report.app, outbox.id),
      // A row queued again since is the desk's, and one sent again since is another message's.
      refine: (query) => {
        let still = query.where(sql.ref(cols.status), 'in', from as never);
        const sentAt = cols.sentAt === undefined ? undefined : outbox.columns.get(cols.sentAt);
        if (sentAt !== undefined && report.sentAt !== undefined) {
          const spelled = (ms: number) => bindWriteValue(sentAt, new Date(ms).toISOString(), handle.dialect);
          still = still.where(sql.ref(sentAt.name), '>', spelled(report.sentAt - 1_000)).where(sql.ref(sentAt.name), '<', spelled(report.sentAt + 1_000));
        }
        // Nothing to clear: a report that says what the row already says writes nothing, and audits nothing.
        if (mark.mark === 'went') {
          still = still.where((eb) =>
            eb.or([
              eb(sql.ref(cols.status), '=', 'failed'),
              ...(cols.error === undefined ? [] : report.note === undefined ? [eb(sql.ref(cols.error), 'is not', null)] : [eb(sql.ref(cols.error), 'is', null), eb(sql.ref(cols.error), '<>', report.note as never)]),
              ...(reason === undefined ? [] : [eb(sql.ref(reason), 'is', null), eb(sql.ref(reason), '<>', 'sent' as never)]),
            ]),
          );
        }
        return still;
      },
      skipIfNone: true,
      announce: async () => {},
    });
    if (result.count > 0 && result.after !== null) deps.announce?.(report.connectionId, outbox, result.after);
  }

  async function textStillWanted(report: TextSendReport, e164: string): Promise<boolean> {
    const found = await textRowOf(report);
    // The app or its table is gone: nothing wants this text.
    if (found === null) return false;
    const { definition, view, handle, outbox } = found;
    const cols = definition.columns;
    const key = outbox.primaryKey[0];
    if (key === undefined) return false;
    const row = await rowOf(handle.db, view, outbox.id, report.pk[key]);
    if (row === null || row[cols.status] !== 'sent') return false;
    // An erasure blanks `to`: this text is no longer for anybody.
    if (row[cols.to] !== e164) return false;
    if (cols.sentAt !== undefined && report.sentAt !== undefined) {
      const sentAt = slotInstant(row[cols.sentAt]);
      if (sentAt === null || Math.abs(sentAt.getTime() - report.sentAt) >= 1_000) return false;
    }
    const producer = producerOf(definition, row[cols.kind]);
    if (producer === undefined) return true;
    const aboutId = referenced(view, outbox.id, producer.link);
    const about = aboutId === undefined ? null : await rowOf(handle.db, view, aboutId, row[producer.link]);
    if (dropReason(producer.dropWhen, about) !== null) return false;
    if ('before' in producer) {
      // A reminder is about one moment: its visit gone, no longer matching, or moved (the scan queues the new one).
      if (about === null || !holds(producer.before.where, about)) return false;
      const moment = slotInstant(about[producer.before.at]);
      const due = slotInstant(cols.due === undefined ? null : row[cols.due]);
      if (moment === null || due === null || Math.abs(moment.getTime() - due.getTime()) >= 1_000) return false;
    }
    // A message by the clock: its row still there and still meeting its conditions.
    if ('every' in producer && (about === null || !holds(producer.every.where, about))) return false;
    return true;
  }

  return { sendApp, sweep, markUndelivered, markRelayAccepted, markText, textStillWanted, retryEffect, unfinished };
}

/**
 * How an app's own notices speak for it, from its settings row: `name` is what
 * its emails are signed with (a sign-in code sent through the app's own key
 * too), `phone` the number a person is told to ring (the notice to an old
 * address after a change of email), `replyTo` where a reply to the business
 * goes (one plain address). Each is null when the app's outbox
 * declares no such column, the row holds nothing there, or on any doubt —
 * and the caller then says what it said before.
 */
export async function appContact(
  meta: MetaDb,
  manager: ConnectionManager,
  appKey: string,
  connectionId: string,
): Promise<{ name: string | null; phone: string | null; replyTo: string | null }> {
  const none = { name: null, phone: null, replyTo: null };
  try {
    const stored = await appOutboxesRepo(meta).findOnConnection(appKey, connectionId);
    if (stored === null) return none;
    const settings = (JSON.parse(stored.definition) as LiveOutbox['definition']).settings;
    if (settings === undefined || (settings.name === undefined && settings.phone === undefined && settings.replyTo === undefined)) return none;
    const { db } = await manager.data(connectionId);
    const row = await settingsRow(db, settings.table);
    // One line of text each: a stray line break would split the sentence it sits in.
    const text = (column: string | undefined): string | null => {
      const value = column === undefined ? undefined : row?.[column];
      const line = typeof value === 'string' ? value.replaceAll(/\s+/g, ' ').trim() : '';
      return line === '' ? null : line;
    };
    // Where a reply to the business goes: one plain address, else none.
    return { name: text(settings.name), phone: text(settings.phone), replyTo: settings.replyTo === undefined ? null : replyToOf(row?.[settings.replyTo]) };
  } catch {
    return none;
  }
}

/**
 * The send job (one app's queued rows, now; queued by the producers) and the
 * retry of a sent message's change (queued by the sender). Both internal.
 */
export function registerOutboxSendHandler(registry: JobRegistry, sender: OutboxSender): void {
  registry.registerJobHandler(
    OUTBOX_SEND_JOB_KIND,
    z.object({ app: z.string().min(1).max(64) }).strict(),
    async (payload) => ({ settled: await sender.sendApp(payload.app) }),
    { internal: true },
  );
  registry.registerJobHandler(
    OUTBOX_EFFECT_JOB_KIND,
    z.object({ app: z.string().min(1).max(64), pk: z.union([z.string(), z.number()]), sentAt: z.number() }).strict(),
    async (payload) => {
      await sender.retryEffect(payload);
      return {};
    },
    { internal: true },
  );
  // Hidden: one waits beside every pass, and nearly all are taken back unrun.
  registry.registerJobHandler(
    OUTBOX_UNFINISHED_JOB_KIND,
    z.object({ app: z.string().min(1).max(64), connectionId: z.string().min(1).max(64), since: z.number().int() }).strict(),
    async (payload) => ({ settled: await sender.unfinished(payload) }),
    { internal: true, hidden: true },
  );
}
