// SPDX-License-Identifier: MIT
/**
 * The public namespace.
 *
 * Registered as a SIBLING of the `/api/v1` block, with its own prefix, its own
 * CORS posture and its own limiter. It must not move inside that block:
 * the admin CORS list is credentialed and this one must never be, and the
 * limiter here keys on things `principalKey` cannot see.
 *
 * ── THREE INDEPENDENT SWITCHES, ALL OF WHICH MUST BE ON ────────────────────
 *  1. `ADMINIUM_PUBLIC_API_ORIGINS` unset ⇒ `compose.ts` never calls this
 *     function. No door to probe, rather than a door that refuses.
 *  2. `ADMINIUM_TRUST_PROXY` off AND a non-loopback bind ⇒ refuses to register,
 *     loudly. See `publicApiRegistrationBlocked`.
 *  3. `publicApi.enabled` false ⇒ every route 503s, at runtime, reversibly.
 *
 * ── WHAT THIS FILE DOES NOT HAVE TO DO ─────────────────────────────────────
 * There is no check anywhere that a publishable key is being used on the right
 * route, because it CANNOT be used on a wrong one: `parseBearerApiKey` gates on
 * `adm_sk_`, so an `adm_pub_` token never becomes an rbac principal and
 * `request.can()` is false for it everywhere in the server. That property
 * is asserted by `public-api-isolation.test.ts` rather than restated here as a
 * runtime guard that could rot.
 */
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { DocumentRow, MetaDb, PublicSession, RecordRef } from '@adminium/meta';
import {
  auditEntityKeyPart,
  isId,
  CUSTOMER_KEY_PURPOSE,
  keyStaffBinding,
  MAIL_FILE_KIND,
  SHIPPING_LABEL_FILE_KIND,
  filesRepo,
  auditRepo,
  publicKeysRepo,
  publicChallengesRepo,
  publicProofsRepo,
  publicSessionsRepo,
  publicDevicesRepo,
  settingsRepo,
  surfaceMembersRepo,
  rowSurfacesRepo,
  MAIN_SURFACE,
  readLogRepo,
  READ_LOG_BATCH_MAX,
  type ReadLogOpen,
} from '@adminium/meta';

import { SELF_ORIGIN_SENTINEL, type Env } from '../../config/env.js';
import { AppError, ConnectionDisabledError, TOO_MUCH_WORDS, ValidationFailedError } from '../../errors.js';
import { csrfHeaderMatches, csrfSigningKey, isSameOriginRequest, normalizeHost } from '../../security/csrf.js';
import { NulInRequest } from '../../security/nul-bytes.js';
import { availabilityOf } from '../../surfaces/settings.js';
import { ACCOUNT_SESSION_IDLE_MS, ACCOUNT_SESSION_MAX_MS, audienceRefusal, customerSurfaceOf, type CustomerSurface } from '../../surfaces/customer-surfaces.js';
import { addressOfKey, ALWAYS_OPEN_DOORS, AUDIENCE_REFUSALS, SIGN_IN_DOORS, everySurfaceConfig, everySurfaceDoor, requestSurfaceOf, type RequestSurface } from '../../public-api/surface-audience.js';
import { identityOf } from '../../legal/identity.js';
import { installsOf } from '../../installs/resolve.js';
import { legalInstallOf, legalWordOf } from '../../legal/store.js';
import { legalForRefs, servedLegal, serverLanguageOf } from '../../legal/served.js';
import { LegalVersionRefused } from '../../legal/order-version.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { scrubAuditImages, scrubRemovedRows, type ImageTarget } from '../../privacy/erase-meta.js';
import { withTold } from '../../privacy/erase-rows.js';
import { forgetChoice, ForgetStepGone, type ForgetChoice, type ForgottenRow } from '../../privacy/forget-choice.js';
import { filesOf, LET_GO_JOB, letGoOf, noteLetGo, registerLetGoJob, type LetGoDeps } from '../../privacy/let-go.js';
import { askedToForget, holdsOver, type TouchedRow } from '../../privacy/forget-later.js';
import { blankOwnCopies, clearHandedOver, handedOverRows, keptOn, ownCopyRows, ownCopyTables, rowsWithFiles } from '../../privacy/forget-copies.js';
import { parcelRowsOfPerson } from '../../privacy/forget-labels.js';
import { eraseLabelsOfRows } from '../../shipping/labels.js';
import type { PinErasure } from '../../pin/gone.js';
import type { StatusErasure } from '../../status/erased.js';
import { forgetHeld, heldIndex, holderTablesOn, moveHeldToAddress, reachesGiftsOnlyBySale } from '../../privacy/held-values.js';
import { erasedNameOf } from '../../privacy/sources.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Dialect } from '@adminium/engine';
import { sql, type Expression, type Kysely, type SqlBool } from 'kysely';
import { gives, leftOutChoices } from '../../crud/left-out.js';
import { runList } from '../../crud/list.js';
import { keepReadsWhileSaving } from '../../crud/one-save.js';
import { renewedBy } from '../../crud/code-renew.js';
import { opensByLongOwnCode, SELF_UNLOCK_PERSONAL_LENGTH } from '../../crud/code-lookup.js';
import { registerPictures } from './pictures.js';
import { registerUploads } from './uploads.js';
import { registerDeskPublic } from './desk.js';
import { DeskRatingRefused } from '../../desk/rating-guard.js';
import type { DeskCustomerDoor } from '../../desk/customer.js';
import type { DeskHelp } from '../../desk/help.js';
import type { DeskTarget } from '../../desk/mail/rows.js';
import type { PublicUploads } from '../../public-uploads/store.js';
import type { ColumnUploads, HeldUploads, UploadRow } from '../../public-uploads/columns.js';
import { ruledBlocksOf } from '../../files/column-blocks.js';
import type { FileReconciler } from '../../files/reconcile.js';
import { registerAssets } from './assets.js';
import { cardInputs, CODE_HEADER, GuessesSpent, guessRung, treeRung, writeRung, type WriteRung, rungOf, treeTypesCode, typedCodeOf, typesCode, unlockedByRow, unlockedKeys } from './code-guesses.js';
import { collectFilterColumns, compileFilter, parseWhereParam, type RecordFilter } from '../../crud/filters.js';
import { shopperAsks, throughCondition } from '../../public-api/shopper.js';
import { hostReviewOf } from '../../reviews/host.js';
import { reviewsReadable, takeModeration } from '../../reviews/publish.js';
import { forgetReviews } from '../../reviews/erase.js';
import { followPath, lostToAnother, reviewOpen, reviewProved, shownNameFor, takeReview } from '../../reviews/take.js';
import { addressDigest, personOfLink, readReviewToken } from '../../reviews/link.js';
import { forgetOf, forgetsOn, isForgotten } from '../../public-api/forgets-on.js';
import { bookingEntry, calendarRuleOf } from '../../calendar/entry.js';
import { downloadFile, googleCalendarLink, outlookCalendarLink } from '../../calendar/ics.js';
import { mailLinkKeys } from '../../email/link-keys.js';
import { settingReader } from '../../outbox/timing.js';
import { pkOfRowKey, rowKeyOf } from '../../payments/payables.js';
import { peopleTablesOf } from '../../people/tables-of.js';
import { textStandingOf } from '../../sms/consent/standing-view.js';
import type { TextConsentService } from '../../sms/consent/types.js';
import { reviewText } from '../../public-api/plain-text.js';
import type { AddOnInstalls } from '../../apps/table-ref.js';
import type { PublicKeyResolver, ResolvedKey } from '../../public-api/resolve.js';
import {
  createPublicResolver,
  createPublicViews,
  createTouchThrottle,
  type PublicViews,
} from '../../public-api/runtime.js';
import { publicConfigOf, type CompiledResource, type CompiledScope, type PublicAction, type ScopeChild } from '../../public-api/scope.js';
import { appDoor, type ViewCounter } from '../../views/counter.js';
import { foreignKeyOf, judgeAgrees, judgeCounts, judgeReadable, judgeSumMax, TreeCheckRefused } from '../../public-api/tree-checks.js';
import { isStatementCutOff, isWriteConflict, ranOutOfTime, readDbRefusal, writeConflict, writeOutOfTime } from '../../crud/db-errors.js';
import type { TreeNode, TreeOutcome, TreePath, TreeReplay, TreeWritten } from '../../crud/write-tree.js';
import { priceAnswer, type AppliedReply, type PriceAnswer } from '../../crud/adjust/replies.js';
import { DesignRefused } from '../../crud/check/step.js';
import type { AdjustedOrder } from '../../crud/adjust/step.js';
import { paymentOf } from '../../ledgers/payment.js';
import { GUARDIAN_FOR_HEADER, pathOf, ratioText, REVIEW_BODY_MAX, REVIEW_TITLE_MAX, sameDecimal, SHOPPER_COUNT_MOST, SHOPPER_OFFSET_MOST, SHOPPER_SEARCH_MIN, SHOPPER_SEARCHES_A_MINUTE, toRatio } from '@adminium/manifest';
import { CLIENT_KEY_FORMAT, childValues, clientKeyHash, clientKeySecret, hiddenInQuote, placeOf, placeheldTexts, placesOfColumn, quotePlaceholders, treeShape } from './tree.js';
import { afterNow, aheadWithin, beforeToday, fromToday, isMomentWindow, isTimeWindow, mandatoryAt } from '../../public-api/relative-filters.js';
import { publicWindows, withPublicWindows } from '../../public-api/moment-windows.js';
import { timedRefusal } from '../../public-api/timed-refusals.js';
import { announceEffects, effectsOf } from '../../states/effects.js';
import { tellPostings } from '../../ledgers/announce.js';
import { forgetNotesOf } from '../../ledgers/shared-notes.js';
import { publicLedgerRefusal, publicPostings, cardMiss, SWITCHED_OFF_WORDS } from './ledger-refusals.js';
import { askedFor, prepareValues } from '../../public-api/values.js';
import { publishPublicWrite } from '../../public-api/publish.js';
import { createPublicRow } from '../../public-api/create-row.js';
import { customerHostIn, guestBaseOfKey, guestBaseOn } from '../../public-api/guest-base.js';
import { registerFamilyPublic, type FamilyPlace } from './family.js';
import { registerPassesPublic } from './passes.js';
import { registerMembershipsPublic, type MembershipsPublicDeps } from './memberships.js';
import { registerQuizPublic } from './quiz.js';
import { registerHealthPublic, type HealthPublicDeps } from './health.js';
import { registerProofsPublic, type ProofPublicDeps } from './proofs.js';
import { admitted } from '../../memberships/admitted.js';
import { CANCEL_FORM_JOB_KIND, cancelFormPayload, registerCancelFormJob, runCancelForm, type CancelFormDeps } from '../../memberships/cancel-form.js';
import { customerFeedNonces, customerFeedOf, makeCustomerFeedToken } from '../../calendar/customer-feed.js';
import { feedUrl } from '../../calendar/feed.js';
import { storedPublicOrigin } from '../../email/door-reach.js';
import { staffRowsTest } from '../../passes/staff-rows.js';
import { familyAsk, readersFor } from '../../public-api/readers.js';
import { agreedBy, guardiansOf, keptForGuardian, linkedStudent } from '../../public-api/guardians.js';
import { agedBy, buyerRefusal, minorNow, type BuyerRefusal } from '../../public-api/minors.js';
import { measureChange } from '../../public-api/measured.js';
import { sessionCodeAnswer } from '../../public-api/session-code.js';
import { inviteRefusal, moveRefusal, openPurchase, overfull, type SeatPlace, type SeatRefusal } from '../../public-api/seats.js';
import { registerBookPublic } from './book.js';
import type { HeldSale } from '../../book/held-sale.js';
import { conditionFilter, currentMemberships, ENROL_REFUSALS, holdsAll, MEMBERSHIP_REFUSALS, periodOf, rowsOf } from '../../public-api/enrol.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import { readInstant } from '../../crud/moments.js';
import { askedChildLogin, childLoginOf, childLoginsFor, endChildLoginsFor, keepStandIn, sendChildLogin, sendChildLoginAgain, standInOf, takeBackChildLogin, tellGuardians, type ChildLogin, type WaitingLogin } from '../../public-api/child-login.js';
import { countFamilyMail, familyMailSubject } from '../../public-api/family-mail.js';
import { invitationExpired } from '../../crud/guardian-links.js';
import { gatedReadOf } from '../../public-api/gated-read.js';
import { firstAccessOf, gatedColumns, holdingNames, holdingOf, holdingRow, type HoldsAnswer } from '../../public-api/holds.js';
import { addressesOf, hashToken, normaliseToken, stillOpen, tokenClaimOf, tokenSessionOpen, type TokenClaim, type TokenGrant } from '../../public-api/token-claim.js';
import { addOnSettingsParams, addOnSettingsReply, publicAddOnSettings } from '../../public-api/add-on-settings.js';
import { createClassroomIndex, seatsFor, type ClassroomIndex } from '../../public-api/classrooms.js';
import { readFileList } from '../../files/column-values.js';
import { fileIdsIn } from '../../files/column-values.js';
import { fileIdAsked, fileIdOf, privateFileHeaders, privateFileParams, privateFileQuery } from '../../public-api/private-file.js';
import { carriesMadeMark, madeMarkTag, readMarked } from '../../files/made-mark.js';
import { mediaKey } from '../../public-api/media-token.js';
import { createDurationCache } from '../../files/media-duration.js';
import { registerMemberPictures, type MemberPictureDeps } from './member-pictures.js';
import { mediaPersonOf, registerMedia, type MediaFileOf, type MediaRouteDeps, type MediaVideoOf } from './media.js';
import type { VideoService } from '../../video/service.js';
import {
  LINK_CODE_FAILURES_DAY,
  LINK_SESSION_IDLE_MS,
  LINK_SESSION_MAX_MS,
  SIGN_IN_LINK_JOB_KIND,
  declaredNameColumn,
  firstNameOf,
  hashLinkToken,
  linkIdentityOf,
  linkSubject,
  liveLinkChallenge,
  openLink,
  OWN_ACCOUNT_PURPOSE,
  personByAddress,
  personByKey,
  personOfChallenge,
  registerSignInLinkJob,
  runSignInLinkJob,
  startPayload,
  tryLinkCode,
  type LinkIdentity,
  type SignInLinkDeps,
  type SignInLinkJob,
} from '../../public-api/sign-in-link.js';
import { tellLinkAway } from '../../public-api/link-away-notice.js';
import { gatedOnTheWay, gatesNamedBy, opensWithoutSession, parentOf, readerFor, referencesAllowed, visibilityOf, visibleCondition, type HoldsOf, type Visibility } from '../../public-api/visible-with.js';
import {
  CLAIM_SESSION_TTL_MS,
  KIOSK_SESSION_TTL_MS,
  claimPredicateFor,
  combinePredicates,
  findClaim,
  parseGrant,
  resolveClaim,
  typedDigest,
  type PublicSessionContext,
} from '../../public-api/claim.js';
import { rememberLimits, deviceLabel, DEVICE_ROTATION_GRACE_MS, type RememberLimits } from '../../public-api/remember.js';
import { generatePublicDeviceToken, generatePublicSessionToken, hashPublishableKey, parsePublicDeviceToken, hasVisitorReach, isPhoneAppKey, keyKindOf, openPublishableKey, refusesBrowserHeaders, servedToPages } from '../../public-api/keys.js';
import type { RequestStats } from '../../public-api/stats.js';
import { fetchByPk, keyFits, parseRecordId, pkLabel } from '../../crud/records.js';
import { sendsMisfit, tableRulesFor, unstorableText } from '../../crud/column-rules.js';
import { quoteNights } from '../../crud/per-night.js';
import { loadAppParts, partsOfOwner, withOpenDoors } from '../../rbac/app-parts.js';
import { heldRoles } from '../../rbac/held-roles.js';
import { appOutboxesRepo, connectionTenantConfig, legalTextsRepo, payableProfilesRepo } from '@adminium/meta';
import { needsStored } from '../../crud/decide.js';
import { keptRow, type Row } from '../../crud/mask.js';
import { reasonEntry } from '../../crud/removals.js';
import { wallTimesAsInstants } from '../../crud/instants.js';
import { slotAvailability, slotInstant } from '../../crud/capacity-guard.js';
import { answerCapacity, beyondReleasedSlot } from './capacity-availability.js';
import { answerWords, createWordsCache } from './words-availability.js';
import type { LedgerRuntime } from '../../ledgers/registry.js';
import { bookingDays, bookingSlots, kindMinutes } from '../../crud/booking-guard.js';
import { sendConfirmation } from '../../public-api/confirm.js';
import {
  CODE_LOCK_MS,
  CODE_RESEND_MS,
  CODE_TRIES,
  CODE_TTL_MS,
  CODES_PER_SESSION,
  DAY_MS,
  EMAIL_CHANGES_DAY,
  PERSON_CODES_15M,
  PERSON_CODES_DAY,
  PERSON_FAILURES_DAY,
  STEP_UP_MS,
  VERIFIED_TTL_MS,
  addressKey,
  codeBinding,
  codeKey,
  hashAddress,
  hashCode,
  maskAddress,
  newCode,
  normaliseAddress,
  plausibleAddress,
  subjectOf,
  tryCode,
} from '../../public-api/claim-code.js';
import { capsOn, chargePeople, type PersonCharge } from '../../public-api/person-caps.js';
import { capKey, chargeAnonymous, linkFreeText, notPlain, PLAIN_TEXT_REFUSED, plainColumn, plainRule } from '../../public-api/anonymous-caps.js';
import { notPlainOn, recentPlainTextOn } from '../../public-api/plain-text-on.js';
import { appContact } from '../../outbox/sender.js';
import { installedCustomerKey } from '../../public-api/customer-key.js';
import { provedAddressOf } from '../../public-api/proved-address.js';
import { countsOf, personZip } from '../../privacy/export.js';
import { aboutMyData, myDataOf } from '../../privacy/my-data.js';
import { givenByVisitor, withFiles } from '../../privacy/person-files.js';
import type { PrivacyFindDeps } from '../../privacy/sources.js';
import { createSwitches, type Switches } from '../../public-api/switches.js';
import { dsnCryptoFromSecret } from '../../connections/crypto.js';
import { checkProof, issueChallenge, proofKey, type ProofPurpose } from '../../public-api/proof.js';
import type { PublicPay } from '../../payments/public-pay.js';
import { startAddressOf, type CardTesting } from '../../payments/card-testing.js';
import { isSampleRow, rehearsingPerson, stampRehearsalRow, type RehearsalTarget } from '../../payments/rehearsal.js';
import { detailsDeletedLines, emailChangedLines, translatorForLocale } from '../../email/builtins.js';
import { DETAILS_DELETED_TEMPLATE_KEY, EMAIL_CHANGED_TEMPLATE_KEY, SIGN_IN_CODE_TEMPLATE_KEY, enqueueEmail, isEmailConfigured } from '../../email/send.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { negotiateLocale } from '../../plugins/surfaces.js';
import { publicConfirmSchema, sourceTable } from '../../public-api/endpoint.js';
import { entryColumnOf, fillOf, personTableOf, signedInValues, type PersonTable } from '../../public-api/person-entry.js';
import { heldToReplace, holdBuyer, holdsOf, letGo, replaceHolds } from '../../public-api/hold-replace.js';
import type { JudgedRow } from '../../crud/capacity/types.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { blankWithheld, linkedRowsOf, sessionReader, withholdFor, withholding, withholdRulesOf, type TableWithholds } from '../../public-api/withhold.js';
import { recentWithholdsOn, withholdsOn } from '../../public-api/withholds-on.js';
import { chargeChange, notPlainChange } from '../../public-api/change-limits.js';
import { PersonRaced, PersonRefused, PersonTableUnusable, checkPerson, personLocks, resolvePerson, type ResolvedPerson } from '../../crud/person.js';
import { sameValue } from '../../crud/write-values.js';
import { privilegesOf } from '../../connections/privileges.js';
import { emitRecordEvent, invalidateWidgetData } from '../../crud/after-record-write.js';
import { expectWithdrawal, newerFigures, purchaseRef, startWithdrawalRefund } from '../../payments/withdrawals.js';
import { WITHDRAW_MADE, WITHDRAW_MOVED, withdrawalBegunHere } from '../../payments/withdrawal-begun.js';
import {
  GuardedBatchError,
  HookRejectedError,
  bindValue,
  createWriteService,
  insertRow,
  updateRows,
  type PlannedRow,
  type RecordWriteService,
  type WriteContext,
  type WriteTarget,
} from '../../crud/write-service.js';
import { writeStores } from '../../crud/write-stores.js';
import { auditExempt, audited } from '../../audit/coverage.js';
import { OutboxMoveRefused } from '../../outbox/moves.js';
import type { OutboxProducers } from '../../outbox/producers.js';
import { quoteChildren } from '../../public-api/change-quote.js';
import { judgeCreateWindows } from '../../public-api/create-windows.js';
import { renewOwnLink } from '../../public-api/own-links.js';
import { newLinkMailboxSubject, NewLinkUnsent, newLinkStillHolds, newLinkWhenHolds } from '../../public-api/new-link-when.js';
import { emailDocument } from '../../documents/deliver.js';
import { originalView } from '../../documents/originals.js';
import { renderDocument, renderIntent, type RenderDeps } from '../../documents/render.js';
import {
  ClaimTooWideError,
  DOCUMENT_RENDER_LIMITS,
  DOCUMENT_RENDER_REF,
  createDocumentAccess,
  decodeDocumentCursor,
  publicDocumentRenderRequest,
  recordKeyOf,
  publicDocumentsListQuery,
} from './documents.js';
import type { FileStore } from '../../files/store.js';
import {
  PUBLIC_ERROR_CODES,
  publicClaimBody,
  publicClaimReply,
  publicChallengeQuery,
  publicChallengeReply,
  publicCodeBody,
  publicCodeReply,
  publicVerifyBody,
  publicVerifyReply,
  publicConfigReply,
  publicLegalReply,
  publicLegalVersionParams,
  publicErrorReply,
  publicForgetBody,
  publicSessionReply,
  publicTextStandingReply,
  publicTextsReply,
  linkPeekReply,
  linkResendReply,
  linkStartBody,
  linkStartReply,
  linkTokenBody,
  rowConfirmPeekReply,
  rowConfirmTakeReply,
  rowLinkRenewBody,
  linkVerifyBody,
  linkVerifyReply,
  sessionAliveReply,
  sessionDeviceParams,
  sessionDevicesReply,
  sessionRenewBody,
  sessionRenewReply,
  tokenClaimBody,
  publicAvailabilityQuery,
  publicAvailabilityReply,
  publicListQuery,
  publicListShapes,
  publicRecordParams,
  publicPayAvailableReply,
  publicPayStartBody,
  publicPayStartReply,
  publicPayStateQuery,
  publicPayStateReply,
  publicBatchBody,
  PUBLIC_BATCH_MAX,
  publicRecordReply,
  publicRefParams,
  publicWriteBody,
  publicCreateBody,
  publicCreateReply,
  publicDryRunBody,
  publicDryRunReply,
  publicChangeQuoteReply,
  publicUpdateBody,
  type PublicTreeChildren,
  publicDocumentContentQuery,
  publicDocumentParams,
  publicDocumentReply,
  publicDocumentsReply,
  publicCalendarReply,
  publicReviewBody,
  publicReviewLinkBody,
  publicReviewLinkReply,
  publicReviewLinkTakeBody,
  publicReviewStateReply,
  publicReviewTakenReply,
} from './schema.js';
import { parseDeskReaderKey } from '../../desk/mail/inbound.js';
import type { DeskLinkRoutes } from '../../desk/mail/links.js';
import type { PublicErrorCode } from './schema.js';
import { briefMemory } from '../../public-api/brief-memory.js';
import { pictureFileFits } from '../../public-api/picture-serve.js';
import { pictureLinkKey } from '../../public-api/picture-token.js';
import {
  createPublicRateLimiter,
  type KeyTicket,
  type PublicKeySide,
  type PublicLimit,
  type PublicRateLimiter,
  type RateDecision,
  readRateFor,
} from '../../public-api/limiter.js';
import { rateLimitScale } from '../../config/rate-limit-scale.js';
import { parseBearerPublishableKey, parsePublicSessionToken } from '../../public-api/keys.js';
import { createConsentTicks } from '../../public-api/consent-tick.js';
import type { PeopleConsent } from '../../people/consent-writes.js';
import { tagRoutes } from '../../security/route-audience.js';
import { scrubUrlForLog } from '../../log-scrub.js';

export interface PublicRoutesDeps {
  /** A public demo: reading leaves no trace, so a key's last use is not written down. */
  demo?: boolean | undefined;
  env: Env;
  /** The streaming video service (`ADMINIUM_VIDEO_*`): a media column's `vid_` films play through it. */
  video?: VideoService | undefined;
  meta: MetaDb;
  manager: ConnectionManager;
  /** Reads `publicApi.enabled` through a short-TTL cache — see `enabled.ts`. */
  isEnabled: () => Promise<boolean>;
  /** The settings switches, shared with the writes that change them (compose); the routes' own otherwise. */
  switches?: Switches | undefined;
  /** Injectable for tests; a fresh limiter otherwise. */
  limiter?: PublicRateLimiter | undefined;
  /** Injectable for tests; read from the live keys otherwise (`classrooms.ts`). */
  classrooms?: ClassroomIndex | undefined;
  /**
   * The document pipeline. Absent = this build cannot draw documents, and
   * every `/public/documents*` route says so with the same refusal a key
   * without the flag gets — a deployment's capabilities are not a stranger's
   * business.
   */
  documents?: RenderDeps | undefined;
  /** Where a document's bytes are read from, for the content route. */
  storage?: FileStore | undefined;
  /**
   * How a file that came with a received mail is served: `preview` (a
   * checked picture), `download` (anything else), or null while no row has
   * made it its own. Absent: such files are not served.
   */
  mailFileServed?: ((fileId: string) => Promise<'preview' | 'download' | null>) | undefined;
  /**
   * A support desk's links: the press of a confirm link, and a new personal
   * link asked for. Absent: the routes answer as for a link that has ended.
   */
  deskLinks?: DeskLinkRoutes | undefined;
  /**
   * A support desk's customer side (`desk.ts`): a customer's requests, the web
   * form and the help centre's search. Absent, those routes are not there.
   */
  desk?: { door: DeskCustomerDoor; help: DeskHelp } | undefined;
  /** Where every write goes, with the project's hooks. A service with no hooks otherwise. */
  writes?: RecordWriteService | undefined;
  /**
   * Consent on the write side (`people/consent-writes.ts`): "delete my
   * details" that empties a declared consent column first appends the
   * person's withdrawal. Without it the column is emptied with no log row.
   */
  peopleConsent?: Pick<PeopleConsent, 'withdrawOnForget'> | undefined;
  /**
   * What a signed-in person's own data download finds with (`GET /public/account/data`, plan 92 LA25): the consent
   * log and the server's secret, as the privacy download has them. Absent, that door answers 403.
   */
  download?: Pick<PrivacyFindDeps, 'consent' | 'secret'> | undefined;
  /** The add-ons a stock-words entry is answered by. Absent = nothing answers, and such an entry says every row is in. */
  ledgers?: LedgerRuntime | undefined;
  /**
   * The text consent log, for a verified person's own standing on the app's
   * texts (`GET /public/texts/standing`). Absent, that read answers 404.
   */
  texts?: { consent: Pick<TextConsentService, 'standing' | 'stop'>; country: () => Promise<string | null>; ready: () => Promise<boolean> } | undefined;
  /**
   * What is installed, for a customer's review of a row (`reviews/`): the app's word and its keeping add-on. Absent: no review is taken.
   * `installs` is asked before a review is taken or forgotten; `readInstalls` by the gate on every public read (a held answer of a second, so
   * a read of a table that keeps no reviews costs no meta read). Absent `readInstalls`: `installs`.
   */
  reviews?: { installs: () => Promise<AddOnInstalls>; readInstalls?: (() => Promise<AddOnInstalls>) | undefined } | undefined;
  /** The quiz door (plan 92, LA4): what is installed, for a host's quiz word. Absent = no quiz door. */
  quizzes?: { installs: () => Promise<AddOnInstalls> } | undefined;
  /** Health questions, and proofs handed in for a row (`health.ts`, `proofs.ts`). Absent = neither door. */
  special?: (Pick<HealthPublicDeps, 'installs' | 'vouched' | 'noticeReady'> & Pick<ProofPublicDeps, 'storage' | 'uploads' | 'columns' | 'log'> & { /** Takes what is kept apart about a person who deletes their details (`special/person.ts`). */ forget: (rows: readonly { connectionId: string; table: string; key: string }[]) => Promise<number> }) | undefined;
  /** The private links of status pages (`status/erased.ts`): those about a person who deletes their details end with them. */
  statusLinks?: Pick<StatusErasure, 'end'> | undefined;
  /** Their PINs at a shared tablet (`pin/gone.ts`): gone with them. */
  pins?: Pick<PinErasure, 'end'> | undefined;
  /** The calendar sync: rows a forgetting blanked put a name in staff calendars, and are written again without it. */
  calendars?: { onErased(input: { address: string; rows: readonly { connectionId: string; table: string; key: string }[] }): Promise<unknown> } | undefined;
  /** Paying from an app's own screens (`payments/public-pay.ts`). Absent = this server takes no payments from the public API. */
  pay?: PublicPay | undefined;
  /** The card-testing breakers: what a public start may still start (`payments/card-testing.ts`). */
  cardTesting?: Pick<CardTesting, 'countStart' | 'pausedUntil'> | undefined;
  /** Memberships from an app's page (`routes/public/memberships.ts`). Absent = no memberships here. */
  memberships?:
    | (Pick<MembershipsPublicDeps, 'signup' | 'service' | 'refund' | 'refundPause' | 'staff' | 'currencyOf' | 'settingOf'> & {
        /* `staff` hears of a cancel form that matched no membership by itself, too. */
        /** Why a person may not delete their details yet: a membership they pay for that goes on (`memberships/privacy.ts`). */
        stillPaying?: ((row: { connectionId: string; table: string; key: string }) => Promise<{ reason: 'running' | 'ends-later' | 'starting'; until: number | null } | null>) | undefined;
        /** Ends, with what was paid, the memberships somebody else pays for a person who deletes their details (`memberships/privacy.ts`). */
        endPaidByOthers?: ((rows: readonly { connectionId: string; table: string; key: string }[]) => Promise<{ away: number }>) | undefined;
      })
    | undefined;
  /** A rehearsal's rows, entered in their app's list of sample rows (`payments/rehearsal.ts`). */
  rehearsal?: { ledgerFor(appKey: string, connectionId: string): Promise<string | null> } | undefined;
  /**
   * The key resolver. `compose.ts` passes the one it also hands the admin
   * routes, so a revoke there empties THIS cache. A plugin mounted
   * alone builds its own.
   */
  resolver?: PublicKeyResolver | undefined;
  /** The schema-view cache the resolver reads through; built alongside it. */
  views?: PublicViews | undefined;
  /** "Requests · 24h". Absent = nothing is counted. */
  stats?: RequestStats | undefined;
  /**
   * Guests' files for an app's file columns: the store that takes them
   * (`POST /public/uploads`) and what holds and adopts them for the write that
   * names them. Absent = no upload route, and a write names no guest's file.
   */
  uploads?: { store: PublicUploads; columns: ColumnUploads } | undefined;
  /** The bin a removed row's files go to, as a staff delete sends them; absent, only the row goes. */
  files?: Pick<FileReconciler, 'trashForRecord'> | undefined;
  /** Looks at the rows of an entry marked `counted` are counted (`views/counter.ts`); absent, nothing is counted. */
  counter?: ViewCounter | undefined;
}

/**
 * A failed statement on this surface; answered without naming the
 * constraint. A booking refusal names its column and why (`closed`,
 * `out-of-hours`, …) — nothing the day's availability does not already say.
 */
class PublicWriteRefused extends Error {
  constructor(
    readonly params?: Record<string, unknown>,
    /** What refused it, for the operator's log alone (`logRefused`): the caller is told no more than `params`. */
    readonly why?: unknown,
  ) {
    // One the caller can mend by sending less, and the shop's own choice, are said in words; a page may show them as they are.
    super(params?.['reason'] === 'too-much' ? TOO_MUCH_WORDS : (SWITCHED_OFF_WORDS[String(params?.['reason'])] ?? 'That write was refused.'));
  }
}

/**
 * A refusal the caller is told nothing of, said in the server's log: the
 * column and the reason's code, never a value. A stranger is not told that
 * a column the entry never writes cannot be empty, nor what the database
 * said (`crud/db-errors.ts`, rule 4) — but the person building the app reads
 * this log, and "That write was refused." with nothing beside it there sent
 * them guessing at every column.
 */
function logRefused(request: FastifyRequest, ref: string, error: PublicWriteRefused, tables: readonly ResolvedTable[]): void {
  if (error.params !== undefined || error.why === undefined) return;
  const why = error.why;
  let told: Record<string, unknown> | null = null;
  if (why instanceof ValidationFailedError) {
    const fields = ((why.details as { fields?: unknown } | undefined)?.fields ?? {}) as Record<string, { code?: unknown } | undefined>;
    told = { fields: Object.fromEntries(Object.entries(fields).map(([column, issue]) => [column, typeof issue?.code === 'string' ? issue.code : 'invalid'])) };
  } else {
    for (const table of tables) {
      const read = readDbRefusal(why, table);
      if (read !== null) {
        told = { table: table.name, ...(read.column === null ? {} : { column: read.column }), code: read.code };
        break;
      }
    }
    if (told === null && why instanceof AppError) {
      // A posting's or a rule's no: its code, and the column and reason it gives (a code typed with no add-on to read it).
      const details = (why.details ?? {}) as { reason?: unknown; column?: unknown };
      told = { code: why.code, ...(typeof details.reason === 'string' ? { reason: details.reason } : {}), ...(typeof details.column === 'string' ? { column: details.column } : {}) };
    }
  }
  if (told !== null) request.log.info({ ref, ...told }, 'a public write was refused, and its caller is told no more than "That write was refused."');
}

/**
 * The one refusal a guest is told apart: the time they picked has no room
 * (or is held by another writer this instant). It says no more than the
 * availability of that time already does.
 */
/** What a buyer is told when a seat is refused, by reason (`params.reason`). */
const SEAT_REFUSALS: Record<SeatRefusal, string> = {
  closed: 'These seats are not open yet.',
  full: 'Every seat is taken.',
  invites: 'That is as many invitations as can go today.',
  taken: 'That address holds a seat already.',
  moved: 'A taken seat moves once a period: this one cannot move again yet.',
};

/** How often a withdrawal that met somebody else's save is made again before the person is asked to. */
const WITHDRAW_ROUNDS = 4;
/** …and how long after it began a withdrawal is begun again: a wait for a lock that ran out has used it up. */
const WITHDRAW_ROUNDS_MS = 5_000;

/** A seats entry's purchase and holders, as the scope and the snapshot have them; null when either is gone. */
function seatPlaceOf(scope: CompiledScope, view: SnapshotView, resource: CompiledResource): SeatPlace | null {
  const spec = resource.seats;
  const parent = resource.visibleWith ?? null;
  if (spec === undefined || parent === null) return null;
  const purchaseRef = scope.byRef.get(parent.ref)?.table;
  if (purchaseRef === undefined) return null;
  try {
    return { spec, purchase: view.table(purchaseRef), holders: view.table(resource.table), via: { local: parent.localColumn, foreign: parent.foreignColumn } };
  } catch {
    return null;
  }
}

class PublicSlotRefused extends Error {
  constructor(
    readonly code: 'PUBLIC_SLOT_FULL' | 'PUBLIC_SLOT_BUSY' | 'PUBLIC_TOO_LATE' | 'PUBLIC_SOLD_OUT' | 'PUBLIC_NO_ROOM' | 'PUBLIC_TOO_EARLY' | 'PUBLIC_OUT_OF_STOCK' | 'PUBLIC_CARD_REFUSED',
    /** Which row of a create with child rows: its list, index and path. */
    readonly params?: Record<string, unknown>,
  ) {
    super(
      code === 'PUBLIC_SLOT_BUSY'
        ? 'That time is busy. Try again in a moment.'
        : code === 'PUBLIC_TOO_LATE'
          ? 'It is too late to make this change online.'
          : code === 'PUBLIC_SOLD_OUT'
            ? 'That is sold out.'
            : code === 'PUBLIC_NO_ROOM'
              ? 'There is no room on those nights.'
              : code === 'PUBLIC_TOO_EARLY'
                ? 'Too early for this change; `at` is the time it waits for.'
                : code === 'PUBLIC_OUT_OF_STOCK'
                  ? 'There is not enough left.'
                  : code === 'PUBLIC_CARD_REFUSED'
                    ? 'That card or code was not accepted.'
                    : 'That time is full.',
    );
  }
}

/**
 * A write that came to another price than the one the guest was shown: what
 * it would have saved, and its rows' figures. Nothing was written.
 */
class PublicPriceChanged extends Error {
  constructor(
    readonly params: { total: string | null; lines?: Record<string, unknown>; applied?: unknown; told?: unknown },
    /** A code typed stood when the price was shown and does not now: a guess, spent. */
    readonly missed = false,
  ) {
    super('The price changed. Nothing was saved.');
  }
}

/**
 * The refusals of a guest's own value in a create with child rows that are
 * named: those a create names, and a number outside its bounds (a quantity of
 * minus three) — what the form already says.
 */
/*
 * `needs-minimum`, `not-for-these-items` and `needs-sign-in` are what a guest is told of a typed discount
 * code beside `unknown` and `used-up`: each says what to do next and gives nothing away about the code.
 */
/**
 * A file column's refusals, as an upload's own are told (`public-uploads/columns.ts`): a file that is not here
 * (another person's, another column's, gone — said alike, so it tells nothing of whose), of a kind the column does
 * not take, too large, too many.
 */
const FILE_NAMED = ['file-not-here', 'file-type', 'file-too-large', 'too-many-files'] as const;
const TREE_NAMED: ReadonlySet<string> = new Set(['newcomers-only', 'refused-range', 'too-long', 'format', 'required', 'invalid-character', 'too-short', 'too-small', 'too-large', 'unknown', 'used-up', 'needs-minimum', 'not-for-these-items', 'needs-sign-in', 'not-found', ...FILE_NAMED]);

/**
 * The state a row must be in for an update to touch it (`writable_when`), as
 * conditions for the UPDATE's own WHERE — never a read's — or null. `without`
 * leaves the time window out: only the question "was it the window that
 * refused this row?" asks that.
 */
function updatableState(
  resource: CompiledResource,
  table: ResolvedTable,
  timezone: string,
  now: Date = new Date(),
  windows: 'with' | 'without' = 'with',
): RecordFilter | null {
  const conditions: RecordFilter[] = Object.entries(resource.writableWhen).flatMap(([column, when]): RecordFilter[] => {
    if (when === 'from-now') return [afterNow(table, column, now)];
    if (when === 'from-today') return [fromToday(table, column, timezone, now)];
    if (when === 'before-today') return [beforeToday(table, column, timezone, now)];
    if (isTimeWindow(when)) return windows === 'with' ? [aheadWithin(table, column, when.within, now)] : [];
    // A window read from moments is judged inside the write, never in its WHERE; nothing here judges it yet.
    if (isMomentWindow(when)) return [];
    // `null` is "still empty": a value never equals null, so it is asked apart.
    const values = when.filter((value): value is string | number | boolean => value !== null);
    const empty = when.length !== values.length;
    const among: RecordFilter[] = values.length === 0 ? [] : [{ column, op: 'in', value: values }];
    const either: RecordFilter[] = [...among, ...(empty ? [{ column, op: 'is_null' } as RecordFilter] : [])];
    return either.length === 1 ? [either[0] as RecordFilter] : [{ or: either }];
  });
  return conditions.length === 0 ? null : conditions.length === 1 ? (conditions[0] as RecordFilter) : { and: conditions };
}

/**
 * Whether a proved create's writer is excused the proof: a session claimed
 * through the resource's own identity, on a resource that caps what one
 * person may hold. Any other session — or none — still proves.
 */
function proofExcused(resource: CompiledResource, session: PublicSessionContext | null): boolean {
  return session !== null && resource.claim?.ref !== undefined && session.grant.ref === resource.claim.ref && resource.maxOpen !== null;
}

/**
 * The proof a request owes, or null: a create on a resource that asks one
 * (unless excused), a claim through an identity that asks one. A server key
 * is one backend, never asked; nor is anything else.
 */
function proofOwed(
  key: ResolvedKey,
  session: PublicSessionContext | null,
  kind: 'create' | 'claim' | 'pay-start' | undefined,
  ref: unknown,
): ProofPurpose | null {
  // A staff-bound key is a signed-in staff member's screen: no proof asked.
  if (kind === undefined || !hasVisitorReach(key.kind) || key.requiresStaff !== null) return null;
  // Starting a payment always costs a stranger a proof: a card tester gets no cheap way to a checkout.
  if (kind === 'pay-start') return 'pay-start';
  if (kind === 'claim') return key.scope.claim?.humanCheck === true ? 'claim' : null;
  const resource = typeof ref === 'string' ? key.scope.byRef.get(ref) : undefined;
  return resource?.humanCheck === true && !proofExcused(resource, session) ? 'write' : null;
}

/**
 * Whether a read may show PII-masked columns: only a person's own rows (a
 * claim-gated resource), only at the `verified` level — they proved the
 * mailbox — and only to a verified session. Or the person's own row itself
 * ("my details"), read by the session its sign-in opened: where signing in
 * proved the mailbox (an emailed link, or the emailed code a found session
 * confirmed), or where every masked column it shows is one the person typed
 * to be found (their own address, as they gave it) and the row still holds
 * what they typed: the gate ends a found session whose row no longer does
 * (`foundSessionStillTheirs`), and a session that kept no record of it
 * unmasks nothing. Every other public read
 * keeps the mask: a found session that has not confirmed the code, a row's
 * own or shared link, and a caller with no session.
 */
/** Whether every column a link opens a row by is a code Adminium makes of 16 characters or more. */
function opensByLongCode(table: ResolvedTable, columns: readonly string[]): boolean {
  return columns.length > 0 && columns.every((name) => (table.table.columns.find((column) => column.name === name)?.code?.length ?? 0) >= SELF_UNLOCK_PERSONAL_LENGTH);
}

/**
 * Whether the link a token session was opened by is a long code: read on the
 * identity's own table, the row the link opens, whichever row is being read.
 * The rows shown with it are held to the same rule, so a short code unmasks
 * neither. False when that table is not known here.
 */
function linkOpensByLongCode(scope: CompiledScope, identity: NonNullable<CompiledScope['claim']>, view: SnapshotView | undefined): boolean {
  const opener = scope.byRef.get(identity.ref);
  if (opener === undefined || view === undefined) return false;
  try {
    return opensByLongCode(view.table(opener.table), identity.match);
  } catch {
    return false;
  }
}

function readsOwnPii(scope: CompiledScope, resource: CompiledResource, session: PublicSessionContext | null, table?: ResolvedTable, view?: SnapshotView): boolean {
  if (session === null) return false;
  // A guardian reads a student's rows, never the personal columns on them: those are the student's alone.
  if (session.guardian !== undefined) return false;
  // A child's rows are theirs only through a parent they reach: the same rule, one step removed.
  const own = (resource.claim !== null && resource.claim.optional !== true) || parentOf(resource) !== null;
  if (own && resource.level === 'verified' && session.level === 'verified') return true;
  // One row opened by its own long code, by a session the app signed in: whoever holds the code holds the row.
  if (opensByLongOwnCode(resource.unlockBy)) return true;
  const identity = scope.claim ?? null;
  // A row opened by its own link (a code of 16 characters or more), and the rows shown with it: the link's holder holds that row.
  // A shorter code keeps the mask on the row and on every row shown with it alike.
  if (session.kind === 'token' && identity !== null && identity.strategy === 'token' && session.grant.ref === identity.ref) {
    if (resource.ref === identity.ref) return table !== undefined ? opensByLongCode(table, identity.match) : linkOpensByLongCode(scope, identity, view);
    if (parentOf(resource)?.ref === identity.ref) return linkOpensByLongCode(scope, identity, view);
  }
  // The identity's own row: its claim reads it by the session's own value (`claimPredicateFor`), never another's.
  const itself =
    identity !== null &&
    identity.ref === resource.ref &&
    session.grant.ref === resource.ref &&
    identity.strategy !== 'token' &&
    resource.claim?.column !== undefined &&
    resource.claim.optional !== true;
  if (!itself) return false;
  if (session.level === 'verified' && identity.verify !== undefined) return true;
  // Nothing masked but what the person typed to be found: they read back what they gave, and nothing the desk wrote there since.
  if (session.level !== 'lookup' || typeof session.grant.typed !== 'string') return false;
  return table !== undefined && resource.expose.every((column) => table.columns.get(column)?.masked !== true || identity.match.includes(column));
}

/**
 * Of the columns a reply shows, those masked as personal data that this
 * reader does not unmask: a reply to a write shows them empty, as a read of
 * the same row would never show them — a change never answers more than a
 * read (`readsOwnPii`).
 */
function maskedFrom(table: ResolvedTable, columns: readonly string[], unmasked: boolean): ReadonlySet<string> {
  if (unmasked) return new Set();
  return new Set(columns.filter((column) => table.columns.get(column)?.masked === true));
}

/**
 * The first column a resource's `requires` names that a write left empty,
 * or null. Accepting a proposal carries the name typed as a signature; a
 * write without it is refused, never stored half.
 */
function unfilled(resource: CompiledResource, values: Readonly<Record<string, unknown>>): string | null {
  for (const column of resource.requires ?? []) {
    const value = values[column];
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return column;
  }
  // Asked for by what this write sets another column to (`requiresWhen`): the name typed with an accept.
  for (const column of Object.keys(resource.requiresWhen ?? {})) {
    const value = values[column];
    if (askedFor(resource, column, values) && (value === null || value === undefined || (typeof value === 'string' && value.trim() === ''))) return column;
  }
  return null;
}

/** What a create is refused with when it leaves out a column whose values the entry limits, and whose default is none of them. */
const CHOICE_NEEDED = 'This needs a choice: left out, the column would take a value that may not be written here.';

/** The limited columns a new row leaves out although their default is none of the values the entry takes. `values`: the whole row, the entry's defaults and the claim in it. */
function choicesLeft(resource: { writableValues?: Readonly<Record<string, readonly (string | number | boolean)[]>> | undefined }, table: ResolvedTable, values: Readonly<Record<string, unknown>>): string[] {
  return leftOutChoices(resource.writableValues, table, gives(values)).map((one) => one.column);
}

/**
 * Whether a create through this entry goes the tree's way: it declares child
 * rows, a dry run, a price check, a retry key, a person found by address, a
 * row's own link answered once, an agreement its row is held to, or a pay
 * link answered with the new row (`pay`) — whether or not a request sends rows
 * below it. A row visible with a parent keeps its own path.
 */
function treeEntry(resource: CompiledResource): boolean {
  if (parentOf(resource) !== null) return false;
  return (
    (resource.children?.size ?? 0) > 0 ||
    resource.dryRun === true ||
    (resource.expect ?? null) !== null ||
    (resource.clientKey ?? null) !== null ||
    (resource.findOrCreate ?? null) !== null ||
    (resource.shareLink ?? null) !== null ||
    (resource.agrees?.length ?? 0) > 0 ||
    resource.pay === true
  );
}

/**
 * The session columns a typed code guards on a table: an entry of the scope
 * takes a mark there only with the open code of the session it names. Any
 * other write that names one of them (a change, a batch, a tree's row, a
 * create through another entry) would mark a person present without a code.
 * An install made before the app's check refused those paths may still have
 * them; this keeps them shut.
 */
function codedSessionNamed(scope: CompiledScope, table: string, values: Readonly<Record<string, unknown>>): boolean {
  for (const resource of scope.byRef.values()) {
    if (resource.table === table && resource.sessionCode !== undefined && Object.prototype.hasOwnProperty.call(values, resource.sessionCode.link)) return true;
  }
  return false;
}

/** The rows of a resource one proved address holds (`heldBy`): a row dated for a later day (a gift card kept for a birthday) is not shown before it. */
function rowsOfAddress(resource: CompiledResource, table: ResolvedTable, address: string, zone: string): RecordFilter {
  const held: RecordFilter = { column: resource.heldBy as string, op: 'eq', value: address, exact: true };
  if (resource.heldFrom === undefined) return held;
  const day = mandatoryAt({ fixed: null, relative: [{ column: resource.heldFrom, op: 'today' }] }, table, zone);
  return { and: [held, { or: [{ column: resource.heldFrom, op: 'is_null' }, beforeToday(table, resource.heldFrom, zone), ...(day === null ? [] : [day])] }] };
}

/**
 * Of the columns a caller sent, those naming a row that this entry holds to what its caller may see (`namesShown`):
 * none on an entry that does not ask, or one that goes a way of its own (with a parent, or a create with rows below
 * it). Of a new row, `gate` leaves out what the entry's own gate answered for this person: which rows it may name.
 */
function namesToShow(view: SnapshotView, table: ResolvedTable, resource: CompiledResource, sent: Readonly<Record<string, unknown>>, values: Row, gate: HoldsAnswer | null): string[] {
  if (resource.namesShown !== true || parentOf(resource) !== null) return [];
  return Object.keys(sent).filter((column) => (values[column] ?? null) !== null && !holdingNames(gate, column) && foreignKeyOf(view, table.id, column) !== null);
}

/**
 * An entry's agreements (`agrees`), judged on its row as a create or a change
 * leaves it, inside the write: a miss is the guest's own value, told by
 * column and why, as a create with child rows tells it.
 */
async function judgeEntryAgrees(db: Kysely<SourceDatabase>, view: SnapshotView, table: ResolvedTable, resource: CompiledResource, row: Row): Promise<void> {
  const agrees = resource.agrees ?? [];
  if (agrees.length === 0) return;
  try {
    await judgeAgrees(db, view, table, agrees, row, null);
  } catch (error) {
    if (error instanceof TreeCheckRefused) throw new PublicWriteRefused({ ...(error.refused.column === undefined ? {} : { column: error.refused.column }), reason: error.refused.reason });
    throw error;
  }
}

/** The columns of a table that point at another row. */
function references(view: SnapshotView, table: ResolvedTable): string[] {
  return view.model.relations.filter((relation) => relation.through === null && relation.from.tableId === table.id).flatMap((relation) => relation.from.columns);
}

/** A written row's column as a read answers it: a list of files is an array on every database (SQLite keeps it as text). */
function answered(table: ResolvedTable, column: string, value: unknown): unknown {
  return table.columns.get(column)?.file?.maxCount !== undefined ? readFileList(value) : value;
}

/** The header a device is told its session was ended by (`elsewhere`, `forgotten`). */
export const SESSION_ENDED_HEADER = 'x-adminium-session-ended';

/** What "Make a new link" charges, and how many new links one row may have made online a day. */
const NEW_LINK_PURPOSE = 'new-link';
/** A customer's tries at a review: so many an hour from one session, refused ones counted too. */
const REVIEW_PURPOSE = 'review';
const REVIEW_TRIES = 10;
const REVIEW_TRIES_WINDOW_MS = 3_600_000;
const NEW_LINKS_PER_DAY = 5;
/** How many of a forgotten person's rows are read at a time when their own links are stopped. */
const OWN_LINKS_PAGE = 500;
/** A new link made this recently is the new link: a second press or a retry makes no other. */
const NEW_LINK_QUIET_MS = 60_000;

/** The whole-key rung each class also counts on, for a browser key. */
const KEY_RUNGS: Partial<Record<PublicLimit, PublicKeySide>> = {
  'public-read': 'read',
  'public-claim': 'claim',
  'public-write': 'write',
  'public-link': 'link',
  'public-link-verify': 'linkVerify',
  'public-token': 'token',
};

/** The booking guard's refusals a guest is told, by the code they are told. */
const SLOT_REFUSALS: Readonly<Record<string, PublicSlotRefused['code']>> = {
  CAPACITY_FULL: 'PUBLIC_SLOT_FULL',
  CAPACITY_BUSY: 'PUBLIC_SLOT_BUSY',
  CAPACITY_TOO_LATE: 'PUBLIC_TOO_LATE',
  // Booking people: the time went while the guest was typing (the page offers the nearest).
  BOOKING_TAKEN: 'PUBLIC_SLOT_FULL',
  BOOKING_BUSY: 'PUBLIC_SLOT_BUSY',
  BOOKING_TOO_LATE: 'PUBLIC_TOO_LATE',
  // Another write is taking the next number of the same series this instant.
  NUMBER_BUSY: 'PUBLIC_SLOT_BUSY',
  // Two writers at once, or a row that moved while it was judged: the same write a moment later goes through.
  WRITE_CONFLICT: 'PUBLIC_SLOT_BUSY',
};

/**
 * A full limit, told by what it counts: a slot is full (a released rule's
 * refusal says nothing more, as it never did), a line's tickets or portions
 * are sold out, a room type has no room on a night. The column, and nothing
 * about anybody else's rows.
 */
function limitRefusal(details: unknown): void {
  const { kind, column, pool } = (details ?? {}) as { kind?: unknown; column?: unknown; pool?: { at?: unknown } };
  if (kind === undefined) return;
  // A night that has no room: which one, of the guest's own (never how full it is, nor whose).
  const night = kind === 'night' && typeof pool?.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pool.at) ? { night: pool.at } : {};
  const params = typeof column === 'string' ? { column, ...night } : Object.keys(night).length > 0 ? night : undefined;
  throw new PublicSlotRefused(kind === 'parent' ? 'PUBLIC_SOLD_OUT' : kind === 'night' ? 'PUBLIC_NO_ROOM' : 'PUBLIC_SLOT_FULL', params);
}

/** The booking refusals a guest is told as a refused write, by why. */
const BOOKING_REASONS: Readonly<Record<string, string>> = {
  BOOKING_CLOSED: 'closed',
  BOOKING_OUT_OF_HOURS: 'out-of-hours',
  BOOKING_OUT_OF_RANGE: 'out-of-range',
  BOOKING_NOT_OFFERED: 'not-offered',
  // A limit's place the venue does not offer (a released slot rule's refusal carries no reason, and stays bare).
  CAPACITY_OUT_OF_RANGE: 'out-of-range',
  CAPACITY_OUT_OF_HOURS: 'out-of-hours',
  CAPACITY_CLOSED: 'closed',
  CAPACITY_PAUSED: 'paused',
  CAPACITY_NOT_ON_SALE: 'not-on-sale',
  CAPACITY_TOO_MANY: 'too-many',
  // A number past the top of its band (`column.band` with `over: refuse`): an order too heavy for any delivery band.
  BAND_OUT_OF_RANGE: 'out-of-range',
};

/**
 * The refusals a column's own rules make that a caller is told with the
 * column: each is about the value sent and nothing else — too long, not an
 * address, left empty, or holding a character no engine keeps alike — so the
 * column says no more than the form the caller is filling in already does.
 * Unique and foreign-key refusals, and a value outside a list, stay unnamed:
 * those would say what other rows hold, or which values exist.
 *
 * An update is told `required` by nothing: whether a column is needed can
 * turn on what the stored row holds in another one (`requiredWhen`), which a
 * caller who may change a row need not be able to read.
 */
const CREATE_NAMED: ReadonlySet<string> = new Set(['newcomers-only', 'refused-range', 'too-long', 'format', 'required', 'invalid-character', 'unknown', 'used-up', 'needs-minimum', 'not-for-these-items', 'needs-sign-in', 'not-found', ...FILE_NAMED]);
const UPDATE_NAMED: ReadonlySet<string> = new Set(['refused-range', 'too-long', 'format', 'invalid-character', 'unknown', 'used-up', 'needs-minimum', 'not-for-these-items', 'needs-sign-in', 'not-found', ...FILE_NAMED]);

/** What a caller may be told of a refused value: the entry's writable columns, and the reasons above. */
interface Told {
  writable: ReadonlySet<string>;
  reasons: ReadonlySet<string>;
  /** The columns a card's code is typed into (`cardInputs`): a miss there is answered as a refused card. */
  cards?: ReadonlySet<string> | undefined;
}

/** A code that named no card, thrown as a card that is not valid is (`cardMiss`). */
function asCard(named: { column?: string | undefined; reason: string } | null, cards: ReadonlySet<string> | undefined): void {
  const card = cardMiss(named, cards);
  if (card !== null) throw new PublicSlotRefused(card.code, card.params);
}

/** The first refused field of a check the caller may be told of, or null. */
function namedIn(fields: unknown, told: Told): { column: string; reason: string; amount?: string; words?: Record<string, string> } | null {
  if (typeof fields !== 'object' || fields === null) return null;
  for (const [column, issue] of Object.entries(fields as Record<string, unknown>)) {
    const code = typeof issue === 'object' && issue !== null ? (issue as { code?: unknown }).code : undefined;
    // Only a column this caller could have sent: one the entry fills itself is not theirs to hear of.
    if (typeof code !== 'string' || !told.reasons.has(code) || !told.writable.has(column)) continue;
    // A code under its minimum says the minimum: the one figure a refused code tells.
    const amount = code === 'needs-minimum' ? (issue as { amount?: unknown }).amount : undefined;
    // …and a number the app refuses brings the app's own words, in every language it has them.
    const words = code === 'refused-range' ? (issue as { words?: Record<string, string> }).words : undefined;
    return { column, reason: code, ...(typeof amount === 'string' ? { amount } : {}), ...(words === undefined ? {} : { words }) };
  }
  return null;
}

const refuseWrite = (error?: unknown, told?: Told): never => {
  // The engine giving a writer up in a lock race (a deadlock, a lock wait run out) or out of time: a moment's wait, never a refusal.
  if (isWriteConflict(error) || isStatementCutOff(error)) throw Object.assign(new PublicSlotRefused('PUBLIC_SLOT_BUSY'), { cause: error });
  // A code's uses all taken: told on the column the guest typed it into.
  const usedUp = error instanceof AppError && error.code === 'CAPACITY_FULL' && told !== undefined ? namedIn((error.details as { fields?: unknown } | undefined)?.fields, told) : null;
  asCard(usedUp, told?.cards);
  if (usedUp !== null) throw new PublicWriteRefused(usedUp);
  if (error instanceof AppError && error.code === 'CAPACITY_FULL') limitRefusal(error.details);
  // A rating of a request not done, or one already rated: told by its reason.
  if (error instanceof DeskRatingRefused) throw new PublicWriteRefused({ reason: error.reason });
  // A design the add-on refused, or whose features are not the ones its line pays for: the guest's own design, told by name.
  if (error instanceof DesignRefused) throw new PublicWriteRefused({ ...error.refused });
  // A ledger's own no: out of stock, or a refused card — and nothing else of it. Any other refusal of a posting has no name here.
  const ledger = publicLedgerRefusal(error);
  if (ledger?.code === 'PUBLIC_WRITE_REFUSED') throw new PublicWriteRefused(ledger.params, error);
  if (ledger?.code === 'PUBLIC_SLOT_BUSY') throw Object.assign(new PublicSlotRefused(ledger.code), { cause: error });
  if (ledger !== null) throw ledger.code === null ? new PublicWriteRefused(ledger.params, error) : new PublicSlotRefused(ledger.code, ledger.params);
  const slot = error instanceof AppError ? SLOT_REFUSALS[error.code] : undefined;
  if (slot !== undefined) throw new PublicSlotRefused(slot);
  // A move or a change judged against the clock: told when it opens, or that it has closed.
  const timed = timedRefusal(error);
  if (timed !== null) throw new PublicSlotRefused(timed.code, timed.params);
  if (error instanceof AppError && error.code === 'STATE_UNCHANGED') {
    throw new PublicWriteRefused({ column: String((error.details as { column?: unknown } | undefined)?.column ?? ''), reason: 'unchanged' });
  }
  // A payment of the guest's own on its way: told so, on the state column, so the page waits for it rather than offering the move again.
  if (error instanceof AppError && error.code === 'PAYMENT_IN_FLIGHT') {
    throw new PublicWriteRefused({ column: String((error.details as { column?: unknown } | undefined)?.column ?? ''), reason: 'payment-in-flight' });
  }
  if (error instanceof AppError) {
    const details = (error.details ?? {}) as { reason?: unknown; column?: unknown; fields?: Record<string, unknown> };
    const code = error.code === 'BOOKING_CLOSED' ? 'BOOKING_CLOSED' : typeof details.reason === 'string' ? details.reason : '';
    const reason = BOOKING_REASONS[code];
    const column = typeof details.column === 'string' ? details.column : Object.keys(details.fields ?? {})[0];
    if (reason !== undefined && column !== undefined) throw new PublicWriteRefused({ column, reason });
  }
  // A column of the table held to plain text (a name, a note): told by its column alone, as an entry's own plain-text list is.
  if (told !== undefined && error instanceof ValidationFailedError) {
    const fields = ((error.details as { fields?: unknown } | undefined)?.fields ?? {}) as Record<string, { code?: unknown } | undefined>;
    const plain = Object.keys(fields).find((column) => fields[column]?.code === 'plain-text' && told.writable.has(column));
    if (plain !== undefined) throw new PublicWriteRefused({ column: plain });
  }
  const named = told === undefined || !(error instanceof ValidationFailedError) ? null : namedIn((error.details as { fields?: unknown } | undefined)?.fields, told);
  asCard(named, told?.cards);
  throw named === null ? new PublicWriteRefused(undefined, error) : new PublicWriteRefused(named);
};

/** A write the engine gave up in a lock race, or one that met a row moving under it: the same write a moment later goes through. */
/** A value left out, or sent empty: a quote may come before it is typed. */
const blankValue = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

const lostRace = (error: unknown): boolean => isWriteConflict(error) || isStatementCutOff(error) || (error instanceof AppError && error.code === 'WRITE_CONFLICT');

/** A named lock another writer held past the wait (the outbox's, a new link's own). */
const heldBusy = (error: unknown): boolean => error instanceof AppError && error.code === 'CAPACITY_BUSY';

/** `refuseWrite` for a create or a change through an entry: a refused value of a column it writes is named. */
const refuseWriteThrough =
  (resource: CompiledResource, action: 'create' | 'update', table?: ResolvedTable) =>
  (error?: unknown): never =>
    refuseWrite(error, { writable: resource.writable, reasons: action === 'create' ? CREATE_NAMED : UPDATE_NAMED, cards: table === undefined ? undefined : cardInputs(table) });

/**
 * Is a bind address loopback-only?
 *
 * Loopback binds are exempt from the `ADMINIUM_TRUST_PROXY` hard requirement.
 * On loopback there is no proxy in front, so `remoteAddress` is already the true
 * peer and the requirement would be protecting nothing while blocking local
 * development of this very surface. `0.0.0.0`/`::` are NOT loopback — that is
 * the shipped Docker default and exactly the case this guards against.
 */
/**
 * The anonymous namespace's path prefix — the ONE definition of it.
 *
 * ── A NAMING HAZARD, FOUND THE HARD WAY ────────────────────────────────────
 * The admin routes that MANAGE this surface live at `/api/v1/public-api`,
 * `/api/v1/public-scopes` and `/api/v1/public-keys`, and every one of those
 * strings starts with `/api/v1/public`. So a naive
 * `url.startsWith('/api/v1/public')` matches them too.
 *
 * That is not cosmetic. The isolation test skips this namespace when sweeping
 * the route tree, and with a loose prefix it would have skipped the management
 * routes as well — silently stopping the check that a publishable key cannot
 * mint ANOTHER publishable key. The trailing slash is what separates them, and
 * it is load-bearing enough to deserve a named export rather than a literal
 * repeated at each call site.
 */
export const PUBLIC_NAMESPACE_PREFIX = '/api/v1/public/';

/** Is `url` inside the anonymous public namespace (and not merely near it)? */
export function isPublicNamespacePath(url: string): boolean {
  return url.startsWith(PUBLIC_NAMESPACE_PREFIX);
}

export { isLoopbackHost, publicApiRegistrationBlocked } from '../../public-api/serving.js';

/** `days` after a `YYYY-MM-DD` day. */
function addCalendarDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The key of a row the session reaches in `table`, when `id` names one — the
 * asker's own visit — or null. Looked up through each claimed resource on the
 * same table, with that resource's claim predicate, so an id outside the
 * session answers the same as one that does not exist.
 */
async function claimedRowKey(
  ok: { key: ResolvedKey; session: PublicSessionContext | null },
  db: Kysely<SourceDatabase>,
  table: ResolvedTable,
  id: string,
): Promise<string | null> {
  const [keyColumn, ...rest] = table.primaryKey;
  if (keyColumn === undefined || rest.length > 0 || ok.session === null) return null;
  for (const resource of ok.key.scope.byRef.values()) {
    if (resource.table !== table.id || resource.claim === null) continue;
    const claim = claimPredicateFor(resource, ok.session);
    if (!claim.reachable || claim.predicate === null || !('column' in claim.predicate)) continue;
    const predicate = claim.predicate as { column: string; value: unknown };
    const row = await db
      .selectFrom(table.id)
      .select(sql<unknown>`${sql.ref(keyColumn)}`.as('key'))
      .where((eb) => eb(db.dynamic.ref(keyColumn), '=', id as never))
      .where((eb) => eb(db.dynamic.ref(predicate.column), '=', predicate.value as never))
      .executeTakeFirst();
    if (row !== undefined) return String((row as { key: unknown }).key);
  }
  return null;
}

/** The app's own customer host, from the surfaces' cached domain map, when this server has one. */
function hostForOf(app: FastifyInstance): ((appKey: string) => Promise<string | undefined>) | undefined {
  const cache = app.surfaceSettings;
  if (cache === null || cache === undefined) return undefined;
  return async (appKey) => customerHostIn((await cache.read()).domains, appKey);
}

/*
 * What a refused list is told. A refusal names the parameter the caller sent
 * (never a column of the table, nor which columns would have been taken) and
 * what works instead: a page whose every try is answered "not permitted
 * here" is rewritten five times and still refused (plan 65, R4).
 */
const REFUSED_WHERE =
  'That filter is not permitted here. This endpoint does not take that `where` from a caller: list with limit, offset or cursor and narrow the rows in the page. What is listed is decided by the app (filters in its public access), and a person reaches their own row by a claim.';
const REFUSED_ORDER =
  'That sort is not permitted here. This endpoint does not take that `order` from a caller: rows come in the order the endpoint itself gives, so sort them in the page.';
const REFUSED_SEARCH = 'Search is not enabled for this resource. It takes no `q` from a caller: narrow the rows in the page.';

/** What a person who may not delete their details yet is told, by why (`memberships/privacy.ts`). */
const STILL_PAYING = {
  running: 'You still pay for a membership. Cancel it first, then delete your details.',
  'ends-later': 'You still pay for a membership that ends later. You can delete your details once it has ended.',
  starting: 'A membership you started to pay for is still open. Finish paying, or wait until it has run out, then delete your details.',
} as const;

function fail(
  reply: FastifyReply,
  status: number,
  code: PublicErrorCode,
  message: string,
  params?: Record<string, unknown>,
): FastifyReply {
  return reply.code(status).send({ error: params === undefined ? { code, message } : { code, params, message } });
}

/** 409 for the legal texts version a write named (`legal/order-version.ts`): the page reads the texts again. */
function legalRefused(reply: FastifyReply, error: LegalVersionRefused): FastifyReply {
  return fail(reply, 409, error.code === 'LEGAL_VERSION_FIXED' ? 'LEGAL_VERSION_FIXED' : 'LEGAL_VERSION_MOVED', error.message, error.details as Record<string, unknown> | undefined);
}

/** 409 `PUBLIC_SLOT_BUSY`: a write that lost a race, told as a moment's wait. */
function busy(reply: FastifyReply): FastifyReply {
  const refused = new PublicSlotRefused('PUBLIC_SLOT_BUSY');
  return fail(reply, 409, refused.code, refused.message);
}

export function publicRoutes(deps: PublicRoutesDeps): FastifyPluginAsyncZod {
  const { env, meta, manager, isEnabled } = deps;
  const limiter = deps.limiter ?? createPublicRateLimiter(Date.now, rateLimitScale(env).scale);
  /** Requests that got as far as a resolved key and a ref: what `stats` counts. */
  const chargeable = new WeakMap<FastifyRequest, { keyId: string; ref: string }>();
  /** A read's or a write's place on the whole key, handed back once the request is answered as refused. */
  const keyHolds = new WeakMap<FastifyRequest, KeyTicket>();
  /** Requests made with a session, or with a code that unlocks rows: their replies are never kept (`Cache-Control: no-store`). */
  const personal = new WeakSet<FastifyRequest>();
  const configured = env.ADMINIUM_PUBLIC_API_ORIGINS ?? [];
  /*
   * The sentinel is NOT in this set. It is not an origin, nothing is ever
   * compared against it, and leaving it in would mean a caller sending the
   * literal header `Origin: self` matched the allow-list.
   */
  const allowed = new Set(configured.filter((origin) => origin !== SELF_ORIGIN_SENTINEL));
  /** Does `self` appear in the list? — whether same-origin callers are allowed. */
  const sameOriginAllowed = configured.includes(SELF_ORIGIN_SENTINEL);
  // What an add-on said of a row, trusted for five seconds.
  const wordsCache = createWordsCache();
  const keys = publicKeysRepo(meta);
  const sessions = publicSessionsRepo(meta);
  const devices = publicDevicesRepo(meta);
  const challenges = publicChallengesRepo(meta);
  /**
   * Proved moments ago: an emailed link pressed, or a code typed, within the step-up window. A session a remembered
   * device minted was opened just now, yet proves nothing about the mailbox now: a stolen device token would otherwise
   * pass every step-up for ten minutes after a renew. So it, like a claim, asks a new code.
   */
  const freshlyProved = async (session: PublicSessionContext, now: number): Promise<boolean> =>
    session.kind === 'link' && session.deviceId == null
      ? session.openedAt !== undefined && now - session.openedAt <= STEP_UP_MS
      : await challenges.markedSince(session.id, 'verified', now - STEP_UP_MS);
  const surfaceMembers = surfaceMembersRepo(meta);
  /** The customer surface each request on an app's key is on, as the gate found it. */
  const requestSurfaces = new WeakMap<FastifyRequest, RequestSurface>();
  /**
   * A look at one row of an entry marked `counted` (kind `row-view`), once the row was found: only from
   * the app's own customer side (`Sec-Fetch-Site: same-origin`) on a host one of its surfaces answers, at the app's
   * door, with the row's table as its place and the row's key as the thing (one past 64 characters is not counted).
   * The counter decides the rest: what Tracking counts at the app, bots, prefetches, a repeat within 30 minutes.
   */
  const countRowView = (request: FastifyRequest, id: string, resource: CompiledResource, tableId: string, ok?: { key: ResolvedKey; session: PublicSessionContext | null }): void => {
    if (deps.counter === undefined || resource.counted === null || resource.counted === undefined) return;
    if (request.headers['sec-fetch-site'] !== 'same-origin') return;
    const onSurface = requestSurfaces.get(request);
    if (onSurface === undefined || onSurface.surface === null || onSurface.installId === null) return;
    const appKey = onSurface.address.split('~')[0] ?? onSurface.address;
    // A customer signed in: their own row is found at the flush, and only where the counter keeps the look.
    const customer = ok?.session == null ? undefined : { entry: resource.ref, claimed: () => claimedKeyOf(ok) };
    deps.counter.count({ installId: onSurface.installId, kind: 'row-view', thing: id, place: tableId, door: appDoor(appKey), request, customer });
  };

  /** The customer's own row (the one their session was claimed on): its table and its key as text, or null. */
  const claimedKeyOf = async (ok: { key: ResolvedKey; session: PublicSessionContext | null }): Promise<{ table: string; row: string } | null> => {
    const session = ok.session;
    if (session === null) return null;
    const identity = ok.key.scope.byRef.get(session.grant.ref);
    if (identity === undefined) return null;
    const view = await viewFor(ok.key.connectionId);
    if (view === null) return null;
    const table = view.table(identity.table);
    const [keyColumn, ...rest] = table.primaryKey;
    if (keyColumn === undefined || rest.length > 0) return null;
    const row = await claimedRowOf(ok);
    const key = row?.[keyColumn];
    return key === undefined || key === null ? null : { table: table.id, row: String(key) };
  };
  /**
   * A request the gate let through a surface that keeps this visitor out of
   * its ordinary entries: `closed` (switched off, or gone: only a door kept
   * for the entries open everywhere, `everySurfaceDoor`), or `gated` (open to
   * signed-in or invited customers, and this visitor is neither).
   */
  const shutOut = new WeakMap<FastifyRequest, 'closed' | 'gated'>();
  /** Whether an install's app has legal texts (`legal`): a closed surface then still answers its config. */
  const keepsLegalOpen = async (installId: string | null): Promise<boolean> => {
    if (installId === null) return false;
    const found = await installsOf(meta).findById(installId).catch(() => null);
    return found !== null && legalWordOf(found.document) !== null;
  };
  /**
   * The install a key's legal read answers for: the key's own install, else
   * its app's install on the key's own database. Never a bare install of the
   * app found elsewhere, never a server-wide one: partners stay apart.
   */
  const legalInstallOfKey = async (key: ResolvedKey): Promise<string | null> => {
    if (key.managedBy === null) return null;
    const manifests = installsOf(meta);
    const own = key.installId === null || key.installId === undefined ? null : await manifests.findById(key.installId);
    const found = own ?? (await manifests.findInScope(key.managedBy, key.connectionId));
    return found === null || found.row.kind !== 'app' || found.row.status !== 'installed' || found.row.manifestKey !== key.managedBy ? null : found.row.id;
  };
  const rowSurfaces = rowSurfacesRepo(meta);
  /**
   * A row a guest made on a surface other than surface one, recorded by its
   * table and key (`adminium_row_surfaces`): the outbox reads it to link the
   * mail about the row to that surface's own domain. A row of a composite key
   * is not recorded, and its links go to surface one.
   */
  const stampRowSurface = async (request: FastifyRequest, connectionId: string, table: ResolvedTable, row: Row): Promise<void> => {
    const surface = surfaceOfRequest(request);
    const [key, ...more] = table.primaryKey;
    const value = key === undefined ? undefined : row[key];
    if (surface === undefined || more.length > 0 || (typeof value !== 'string' && typeof value !== 'number')) return;
    await rowSurfaces.stamp({ connectionId, tableRef: table.id, rowKey: String(value) }, surface);
  };
  /** The surface a session opened by this request is on: what it is a session on, and only there. */
  const surfaceOfRequest = (request: FastifyRequest): string | undefined => {
    const id = requestSurfaces.get(request)?.id;
    return id === undefined || id === MAIN_SURFACE ? undefined : id;
  };
  const proofs = publicProofsRepo(meta);
  const proofSecret = proofKey(env.ADMINIUM_SECRET);
  // The emailed code's keys, each derived for its own use from the server's secret.
  const codeSecret = codeKey(env.ADMINIUM_SECRET);
  const addressSecret = addressKey(env.ADMINIUM_SECRET);
  const capSecret = capKey(env.ADMINIUM_SECRET);
  // A retry key is kept only as a hash under this key.
  const clientKeySecretBytes = clientKeySecret(env.ADMINIUM_SECRET);
  // An app's settings switches, trusted for fifteen seconds.
  const switches = deps.switches ?? createSwitches(async (connectionId) => (await manager.data(connectionId)).db);
  const csrfKey = csrfSigningKey(env.ADMINIUM_SECRET);
  const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
  /**
   * Whether this request comes from a staff member the key is bound to: a
   * live staff sign-in whose person holds the app role the key names (that
   * app's own role — never a super-admin, never another app's role of the same
   * slug); from this origin, with the CSRF token on a write (the cookie is the
   * credential here, so it is held to what the dashboard holds it to); and on
   * the app's own staff host when the operator mapped one.
   */
  const staffPresent = async (request: FastifyRequest, key: ResolvedKey): Promise<boolean> => {
    const binding = key.requiresStaff;
    const user = request.user;
    if (binding === null || user === null || request.session === null) return false;
    if (binding.appKey === '' || binding.appKey !== key.managedBy) return false;
    if (!isSameOriginRequest(request)) return false;
    if (!SAFE_METHODS.has(request.method) && !csrfHeaderMatches(request, csrfKey)) return false;
    if (request.server.surfaceSettings != null) {
      const settings = await request.server.surfaceSettings.read();
      const hosts = Object.entries(settings.domains)
        .filter(([, target]) => target.appKey === binding.appKey && target.side === 'staff')
        .map(([host]) => host.toLowerCase());
      if (hosts.length > 0 && !hosts.includes(request.hostname.toLowerCase())) return false;
    }
    // A role whose part of the app is off, or one waiting on a second factor the person has not set up, opens no kiosk.
    const roles = await heldRoles(meta, user.id);
    return roles.some((role) => role.slug === binding.roleSlug && role.appKey === binding.appKey);
  };
  /**
   * Who a person's code emails come from: through an app's own key, the app's
   * name and phone from its settings row; else the workspace's name and no
   * phone (the notices then say "contact us", as they always did).
   */
  const senderOf = async (key: { managedBy: string | null; connectionId: string }): Promise<{ appName: string; phone: string | null }> => {
    const contact = key.managedBy === null ? null : await appContact(meta, manager, key.managedBy, key.connectionId);
    return {
      appName: contact?.name ?? String((await settingsRepo(meta).get('branding.appName')) ?? 'Adminium'),
      phone: contact?.phone ?? null,
    };
  };
  const addressCrypto = dsnCryptoFromSecret(env.ADMINIUM_SECRET);
  const audit = auditRepo(meta);
  const writes = deps.writes ?? createWriteService(writeStores(meta));

  /**
   * A public write is anonymous: the key is the only name it has. Made in a
   * session, it carries the signed-in person's own row as well — what a
   * `claim` stamp writes from (the name they sign with, their address) —
   * read through the identity the session was claimed on, and nothing when
   * that row cannot be read as exactly one.
   */
  const publicWriteContext = async (
    request: FastifyRequest,
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    /** The entry written through, and its table: a verified session whose grant is the entry's own claim proves that customer for this save. */
    entry?: { table: string; claim?: { ref?: string | undefined; column?: string | undefined } | null | undefined },
  ): Promise<WriteContext> => {
    const claimed = await claimedRowOf(ok);
    // A consent tick the entry declares: what the write path keeps of it, and whose it is.
    const view = await viewFor(ok.key.connectionId);
    const consentTick = view === null ? undefined : await consentTicks.tickFor({ request, key: ok.key, view });
    // A session that proved the person (a mailed link, or a mailed code that raised it to verified): their own boxes for texts may replace their own earlier no.
    const proved = ok.session !== null && ok.session.kind !== 'token' && (ok.session.level === 'verified' || ok.session.kind === 'link');
    const textConsentTicks = view === null ? undefined : (await consentTicks.textTicksFor({ request, key: ok.key, view }))?.map((tick) => ({ ...tick, verified: proved && claimed !== null }));
    const rehearsedBy = ok.key.managedBy === null ? null : await rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) });
    return {
    origin: 'public',
    hops: 0,
    actor: { kind: 'public', id: null, label: `public:${ok.key.keyId}` },
    ...(rehearsedBy === null ? {} : { rehearsedBy }),
    // Through a key: the stranger's own write, never Adminium's (a table only Adminium writes refuses it).
    publicKey: ok.key.keyId,
    request,
    claimed,
    ...(consentTick === undefined ? {} : { consentTick }),
    ...(textConsentTicks === undefined ? {} : { textConsentTicks }),
    provedAddress: provedAddressOf(ok.key.scope, ok.session, claimed, addressSecret),
    adjust: {
      ...(negotiateLocale(request.headers['accept-language']) === null ? {} : { locale: negotiateLocale(request.headers['accept-language'])! }),
      ...(entry === undefined || ok.session === null || ok.session.level !== 'verified' || entry.claim?.column === undefined || entry.claim.ref !== ok.session.grant.ref
        ? {}
        : { proved: { table: entry.table, column: entry.claim.column, link: ok.session.grant.value } }),
    },
    };
  };
  const consentTicks = createConsentTicks(meta);

  /** What a write holds when it names no guest's upload, or the server takes none. */
  const NO_UPLOADS: HeldUploads = { files: new Map(), any: false, release: async () => undefined, adopt: async () => undefined };
  /**
   * The guests' uploads a public write names, held for it before anything is
   * written (`public-uploads/columns.ts`), each id swapped in the values for
   * the file it is; the write's context then lets it name them. Null once
   * refused (answered `400 PUBLIC_WRITE_REFUSED` on the column, and where in
   * the tree). A quote holds nothing, and is judged alike.
   */
  const holdUploads = async (reply: FastifyReply, context: WriteContext, connectionId: string, rows: readonly UploadRow[], quote = false): Promise<HeldUploads | null> => {
    const columns = deps.uploads?.columns;
    if (columns === undefined || rows.every((row) => row.uploads.size === 0)) return NO_UPLOADS;
    const result = await columns.hold(connectionId, rows, { peek: quote });
    if (!result.ok) {
      fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', { ...placeOf([...result.refused.at]), column: result.refused.column, reason: result.refused.reason });
      return null;
    }
    if (result.held.any) context.held = result.held.files;
    return result.held;
  };


  /** What a reply says of a price that was asked: the reductions, named in the reader's language; nothing when none was asked. */
  /**
   * A customer is told of the order their own write made or changed, and of
   * no other: a line changed on an order somebody else may read answers
   * nothing of that order's reductions. A line is named by its place in what
   * they sent, or not at all; what staff took off by hand has no name here.
   */
  const pricedAs = async (
    request: FastifyRequest,
    adjusted: readonly AdjustedOrder[] | undefined,
    own: { tree: readonly TreeWritten[] } | { table: ResolvedTable; pk: Row },
  ): Promise<PriceAnswer> => {
    const mine = (adjusted ?? []).filter((one) =>
      'tree' in own
        ? own.tree.some((row) => row.node.target.table.id === one.table && row.node.target.table.primaryKey.length === 1 && String(row.record[row.node.target.table.primaryKey[0]!]) === String(one.key))
        : own.table.id === one.table && own.table.primaryKey.length === 1 && String(own.pk[own.table.primaryKey[0]!]) === String(one.key),
    );
    if (mine.length === 0) return {};
    const locale = negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));
    return priceAnswer(mine, { locale, nameOf: () => null, guest: true, ...('tree' in own ? { tree: own.tree } : {}) });
  };

  /**
   * Which reductions a stored row's order took, for a caller who was just
   * shown that row: nothing for a table whose price no rule lowers (or whose
   * rule is not live), and never an id, a reason or a whole code.
   */
  /** Whether an entry's rows are read only by somebody who showed they are theirs: a claim, a code that opens them, or a row above them that does. */
  const ownedRead = (resource: { claim?: unknown; unlockBy?: unknown; visibleWith?: unknown; claimedBy?: unknown; ofStaff?: unknown; family?: unknown }): boolean =>
    [resource.claim, resource.unlockBy, resource.visibleWith, resource.claimedBy, resource.ofStaff, resource.family].some((one) => one !== undefined && one !== null);
  const storedAs = async (
    request: FastifyRequest,
    found: { view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Dialect; resource?: { claim?: unknown; unlockBy?: unknown; visibleWith?: unknown; claimedBy?: unknown; expose: readonly string[] } },
    row: Row,
    tree?: readonly TreeWritten[],
  ): Promise<{ applied?: AppliedReply[] }> => {
    const adjust = found.table.table?.adjust;
    if (adjust === undefined || found.table.primaryKey.length !== 1) return {};
    const key = row[found.table.primaryKey[0]!];
    if (key === null || key === undefined) return {};
    // A read tells them only through an entry a person proves an order is theirs by, and that shows what the order was reduced by:
    // an entry that shows anybody an order's status says nothing of its offers. (A create sent again is its maker's own.)
    if (tree === undefined && (found.resource === undefined || !ownedRead(found.resource) || !found.resource.expose.includes(adjust.order.discount))) return {};
    try {
      const locale = negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));
      const applied = await writes.storedReductions({ connectionId: found.view.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect }, key, { locale, guest: true, tree });
      return applied === null ? {} : { applied };
    } catch (error) {
      // What the add-on keeps could not be read: the order is still the guest's to read, and a create sent again still answers.
      request.log.warn({ err: error, table: found.table.id }, 'the reductions of a stored order could not be read');
      return {};
    }
  };

  /** What a payment whose amount Adminium decided took, and what is still to pay: nothing else of the card ever leaves a public door. */
  const paidAs = async (found: { db: Kysely<SourceDatabase> }, view: SnapshotView, outcome: TreeOutcome): Promise<{ payment?: { amount: string; due: string } }> => {
    if (outcome.postings === undefined || !outcome.postings.some((one) => one.decided.length > 0)) return {};
    const paid = await paymentOf({
      view,
      rows: outcome.rows.map((made) => ({ table: made.node.target.table, row: made.record })),
      outcomes: outcome.postings,
      parentOf: async (table, key) => (await fetchByPk(found.db, table, { [table.primaryKey[0]!]: key })) ?? null,
    });
    return paid === undefined ? {} : { payment: paid.payment };
  };

  /** The signed-in person's row, or null. */
  const claimedRowOf = async (ok: { key: ResolvedKey; session: PublicSessionContext | null }): Promise<Row | null> => {
    const session = ok.session;
    if (session === null) return null;
    const identity = ok.key.scope.byRef.get(session.grant.ref);
    if (identity === undefined) return null;
    try {
      const view = await viewFor(ok.key.connectionId);
      if (view === null) return null;
      const table = view.table(identity.table);
      if (!table.columns.has(session.grant.column)) return null;
      const { db } = await manager.data(ok.key.connectionId);
      const rows = (await db
        .selectFrom(table.id)
        .selectAll()
        .where(db.dynamic.ref(session.grant.column), '=', session.grant.value as never)
        .limit(2)
        .execute()) as Row[];
      return rows.length === 1 ? (rows[0] as Row) : null;
    } catch {
      return null;
    }
  };

  const views = deps.views ?? createPublicViews(meta);
  const viewFor = views.viewFor;
  const resolver = deps.resolver ?? createPublicResolver(meta, views);
  // The largest classroom any live key names at each address: what the flood guard goes by before a key is read.
  // Signed media links (`media.ts`): their own key, and the films' lengths read once each.
  const mediaSecret = mediaKey(env.ADMINIUM_SECRET);
  const pictureSecret = pictureLinkKey(env.ADMINIUM_SECRET);
  const mediaDurations = createDurationCache();
  const classroomsUnread: { log: (error: unknown) => void } = { log: () => undefined };
  const classrooms = deps.classrooms ?? createClassroomIndex({ list: () => publicKeysRepo(meta).listWithClassrooms(), onError: (error) => classroomsUnread.log(error) });
  /** What the sign-in link's job and routes share. */
  const linkDeps: SignInLinkDeps = { meta, manager, views, crypto: addressCrypto, addressSecret, codeSecret };
  /**
   * Whether a child's own sign-in waits for this address (`child-login.ts`): then no public write makes a person for it.
   * Asked of every address alike, by one statement, on a key whose families give one; the write that follows is the one
   * an address on file gets.
   */
  const childWaitsFor = async (ok: { key: ResolvedKey }, identityRef: string, tableId: string, address: unknown): Promise<boolean> => {
    if (ok.key.scope.byRef.get(identityRef)?.guardians?.adds?.login === undefined || typeof address !== 'string') return false;
    return (await childLoginsFor({ meta, addressSecret }, { connectionId: ok.key.connectionId, tableId }, address, Date.now())).length > 0;
  };

  /** The child a sign-in was asked for, while all that let it be asked still holds: followed by that guardian, old enough, and with no address yet. */
  const childOfLogin = async (connectionId: string, identity: LinkIdentity, found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string }, login: ChildLogin, now: number): Promise<Row | null> => {
    const spec = identity.resource.guardians;
    const rule = spec?.adds?.login;
    if (spec === undefined || rule === undefined || typeof spec.minor !== 'object') return null;
    const value = await linkedStudent({ db: found.db as never, view: found.view, dialect: found.dialect }, spec, login.guardian, login.child);
    const person = typeof value === 'string' || typeof value === 'number' ? await personByKey({ ...found, identity, value }) : null;
    if (person === null || (person[identity.email] ?? null) !== null) return null;
    const aged = await agedBy({ ...rule, born: spec.minor.born }, (table, column) => switches.value(connectionId, table, column));
    return minorNow(aged, person, { now, timezone: found.timezone }) === 'of-age' ? person : null;
  };

  const keyTouches = createTouchThrottle();
  const sessionTouches = createTouchThrottle();
  /** `last_used_at`, at most once a minute per key. */
  const touchKey = async (keyId: string): Promise<void> => {
    // Not in a public demo: somebody with no copy of their own reads what everybody sees, and nothing is written there.
    if (deps.demo === true) return;
    if (keyTouches.due(keyId)) await keys.touchLastUsed(keyId);
  };

  /**
   * Echo the caller's origin when it is allow-listed, and NEVER emit
   * `Access-Control-Allow-Credentials`. A browser therefore strips cookies
   * from anything sent here, which is what keeps an admin session from riding
   * along on a storefront's request.
   *
   * Returns whether CORS headers were emitted — i.e. whether this is an
   * allow-listed CROSS-ORIGIN caller. Same-origin callers are decided
   * separately in {@link originVerdict} and get no headers at all.
   */
  const applyCors = (request: FastifyRequest, reply: FastifyReply): boolean => {
    const origin = request.headers.origin;
    reply.header('Vary', 'Origin');
    if (typeof origin !== 'string' || !allowed.has(origin)) return false;
    reply.header('Access-Control-Allow-Origin', origin);
    return true;
  };

  /**
   * May this caller reach the namespace at all? — level 1, both halves.
   *
   * Emits CORS headers as a side effect for the cross-origin half, which is why
   * it takes the reply and why the gate calls it BEFORE any refusal (see the
   * ordering note there).
   *
   * The same-origin half is what makes a surface Adminium hosts itself able to
   * call this API — see {@link isSameOriginRequest}. It emits nothing:
   * a same-origin response needs no `Access-Control-Allow-Origin`, and adding
   * one would mean echoing a header the request never sent.
   */
  const originVerdict = (request: FastifyRequest, reply: FastifyReply): boolean => {
    if (applyCors(request, reply)) {
      /*
       * `Retry-After` is not a CORS-safelisted response header, so without
       * this a cross-origin page reads the 429 but `headers.get('retry-after')`
       * answers null, and the client's `retryAfterSeconds` is always null
       * there. Not on a preflight: a preflight response has nothing to
       * expose.
       */
      reply.header('Access-Control-Expose-Headers', `Retry-After, X-Next-Cursor, ${SESSION_ENDED_HEADER}`);
      return true;
    }
    return sameOriginAllowed && isSameOriginRequest(request);
  };

  const preflight = async (request: FastifyRequest, reply: FastifyReply): Promise<null> => {
    if (!applyCors(request, reply)) return reply.code(403).send();
    // DELETE is `signOut()`'s method (`DELETE /public/session`) and a record
    // delete's; PUT replaces a record. A browser refuses to send
    // any method this list does not name.
    reply.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    reply.header('Access-Control-Allow-Headers', `authorization, content-type, x-adminium-public-session, x-adminium-proof, x-adminium-framed, ${CODE_HEADER}, ${GUARDIAN_FOR_HEADER}`);
    reply.header('Access-Control-Max-Age', '600');
    return reply.code(204).send();
  };

  /** Answers a refused count, and says whether the request may go on. */
  const admit = (reply: FastifyReply, decision: RateDecision): boolean => {
    if (decision.allowed) return true;
    reply.header('Retry-After', String(decision.retryAfterSeconds));
    fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
    return false;
  };

  /**
   * The gate every public route runs first: off switch, origin, flood guard,
   * key, session, class limit.
   *
   * Ordered cheapest-refusal-first, and deliberately so that the OFF SWITCH is
   * checked before anything touches a key: a disabled instance must not spend a
   * meta-store read to say no.
   */
  const gate = async (
    request: FastifyRequest,
    reply: FastifyReply,
    limit: PublicLimit,
    /** What this request spends of an endpoint's own limit: a batch spends its rows. */
    opts: {
      cost?: number;
      /**
       * The human check this request may owe: a create on a proved resource,
       * or a claim through a proved identity. Checked after the visitor's own
       * limit and before the whole key's, so bad proofs cost the key nothing.
       */
      proof?: 'create' | 'claim' | 'pay-start';
      /** Counted per visitor only: a challenge costs nothing to hand out. */
      keyWide?: false;
      /**
       * The endpoint bucket this request spends, where the endpoint has its
       * own rate: a dry run counts in its own (`<ref>#dry-run`), so quoting
       * never spends what a save needs.
       */
      bucket?: string;
      /**
       * A search (`q=`): on a shopper's list it is counted in its own bucket
       * (`<ref>#search`), at its own rate — thirty a minute — so typing never
       * spends what browsing needs, and searching costs the database no more
       * than that.
       */
      search?: boolean;
    } = {},
  ): Promise<{ key: ResolvedKey; session: PublicSessionContext | null } | null> => {
    /*
     * CORS HEADERS FIRST, REFUSALS AFTER — and the order is load-bearing.
     *
     * The off-switch check used to run before this, so a `503
     * PUBLIC_API_DISABLED` went out with no `Access-Control-Allow-Origin` and
     * the BROWSER blocked it. The page never saw the code; it saw a CORS error
     * and a red console — which is exactly what acceptance criterion 16.4
     * forbids, and what the criterion-3 amendment promised would not happen.
     * Found by running the acceptance test in a real browser, not by any unit
     * test: `inject` has no same-origin policy to violate.
     *
     * Applying the headers first costs nothing — an allow-list Set lookup, no
     * I/O — so the "a disabled instance must not spend a meta-store read to say
     * no" property below is untouched.
     */
    const originAllowed = originVerdict(request, reply);
    /*
     * WHICH KIND OF KEY decides whether an Origin is needed at all, and it is
     * read from the token's PREFIX, before anything is looked up:
     * a server key is valid with no Origin, a browser key is not. The resolver
     * then insists the stored row is the same kind.
     */
    const token = parseBearerPublishableKey(request.headers.authorization);
    const tokenKind = token === null ? null : keyKindOf(token);

    if (!(await isEnabled())) {
      fail(reply, 503, 'PUBLIC_API_DISABLED', 'The public API is turned off for this instance.');
      return null;
    }
    if (tokenKind !== null && refusesBrowserHeaders(tokenKind)) {
      /*
       * A server key presented with ANY browser provenance is refused, even
       * from a listed origin. A server key in a page bundle is a server key
       * published; refusing it from a browser is what keeps one from being
       * shipped there by mistake. Every browser sends `Sec-Fetch-*` (the same
       * signal `plugins/csrf.ts` reads) or an `Origin` on a cross-origin call.
       */
      const h = request.headers;
      if (h.origin !== undefined || h['sec-fetch-site'] !== undefined || h['sec-fetch-mode'] !== undefined || h['sec-fetch-dest'] !== undefined) {
        fail(reply, 403, 'PUBLIC_ORIGIN_REFUSED', isPhoneAppKey(tokenKind) ? 'An app key cannot be used from a browser.' : 'A server key cannot be used from a browser.');
        return null;
      }
    } else if (!originAllowed) {
      fail(reply, 403, 'PUBLIC_ORIGIN_REFUSED', 'This origin is not allowed to call the public API.');
      return null;
    }
    if (token === null) {
      fail(reply, 401, 'PUBLIC_KEY_INVALID', 'A publishable key is required.');
      return null;
    }
    const sessionToken = parsePublicSessionToken(
      request.headers['x-adminium-public-session'] as string | undefined,
    );

    /*
     * Counted before the key is resolved. Counting only verified keys would
     * make an invalid-key flood free, which is the cheapest possible attack on
     * a surface whose whole job is to answer strangers.
     *
     * On the ADDRESS, and on nothing else in the request: the token and the
     * session header are both the caller's to vary, and a bucket keyed on
     * either was a fresh bucket per random value. The class
     * limits come after resolution, below.
     */
    // A classroom a live key names at this address (`classrooms.ts`) raises the ceiling: the address, never the token, says so.
    if (!admit(reply, limiter.hitUnverified(request.ip, classrooms.seatsAt(request.ip)))) return null;

    /*
     * Resolution comes AFTER the flood guard, so an invalid-key flood buys at
     * most the guard's ceiling in meta-store round trips per address, not one
     * per request it can send.
     */
    // An address that keeps presenting keys that resolve to nothing is
    // refused before the lookup it would cost.
    const blocked = limiter.resolutionBlocked(request.ip);
    if (blocked !== null && !admit(reply, blocked)) return null;
    const key = await resolver.resolve(token);
    if (key === null) {
      limiter.failedResolution(request.ip);
      // One code for unknown, wrong, revoked, expired and uncompilable.
      fail(reply, 401, 'PUBLIC_KEY_INVALID', 'A publishable key is required.');
      return null;
    }

    /*
     * Per-key origin narrowing, applied on top of the instance allow-list. An
     * empty list means "not narrowed further" — never "any origin", because the
     * env list is always the outer bound and was already checked above.
     *
     * NOT sentinel-aware, and deliberately: a key narrowed to origins refuses a
     * same-origin call, because a same-origin GET carries no `Origin` header to
     * match. A key bound to a surface Adminium hosts
     * itself is minted with NO origins — the instance-level `self` is its
     * bound — which is what mint flow does. Teaching this list the sentinel
     * would mean teaching the mint schema and Studio to accept a non-URL, and
     * that belongs with the binding work, not here.
     */
    if (servedToPages(key.kind) && key.origins.length > 0) {
      const origin = request.headers.origin;
      if (typeof origin !== 'string' || !key.origins.includes(origin)) {
        fail(reply, 403, 'PUBLIC_ORIGIN_REFUSED', 'This origin is not allowed to use this key.');
        return null;
      }
    }

    /*
     * AN APP'S OWN KEY STOPS WITH THE APP. A key an app made at install
     * answers only while that app is on and its customer side is not switched
     * off. Checked per request against the placement cache, not in the key
     * cache: switching the app off takes effect in seconds, not at the key's
     * TTL. An operator's own key is never touched by this.
     */
    const keyRefused = await keyRefusal(request, key);
    if (keyRefused !== null) {
      fail(reply, keyRefused.status, keyRefused.code, keyRefused.message);
      return null;
    }

    /*
     * The session, if one was presented. A bad or expired token is simply NO
     * session — never an error. Saying "your session expired" to an anonymous
     * caller distinguishes "this token was once real" from "this token is
     * nonsense", and the practical effect is identical: claim-gated resources
     * 404 either way.
     */
    let session: PublicSessionContext | null = null;
    /** When a sign-in link's session began: it lasts while used, up to a cap. */
    let slidesFrom: number | null = null;
    if (sessionToken !== null) {
      const row = await sessions.findByTokenHash(hashPublishableKey(sessionToken));
      const live = row !== null && Number(row.expiresAt) > Date.now();
      // A session is bound to the key that minted it. Presenting one alongside
      // a DIFFERENT key must not carry its grants across.
      if (row !== null && live && row.keyId === key.keyId && row.endedAt === null) {
        session = sessionOfRow(row);
        if (session !== null) slidesFrom = slidesFromOf(session);
      } else if (row !== null && live && row.keyId === key.keyId && typeof row.endedReason === 'string') {
        /*
         * A session its person ended from another device (or ended by
         * deleting their details): no session, and the page is told why, so
         * it can say so rather than seem to forget them. Only to the holder of
         * the session's own token, on its own key, and once: the session goes
         * as it is told. A lapsed or unknown token is told nothing.
         */
        if (await sessions.takeEnded(row.id)) reply.header(SESSION_ENDED_HEADER, row.endedReason);
      }
    }
    // Asked again on every request (`sessionStillHeld`): a shared row stopped, or a found session's row changed, ends it.
    if (session !== null && !(await sessionStillHeld(key, session))) {
      if (sessionToken !== null) await sessions.remove(hashPublishableKey(sessionToken));
      session = null;
    }

    /*
     * THE SURFACE AND ITS AUDIENCE, on every request. A session is a session
     * only on the surface it was opened on: one from the open shop opens
     * nothing on the trade shop's host. Then the surface's audience is held
     * against this session, its group read now, so leaving it bites at once.
     */
    // The shop's own key only: a row's link is its own pass, a kiosk's key its staff member's, a phone app's no web shop's.
    const onSurface = await requestSurfaceFor(request, key);
    if (onSurface !== null) {
      requestSurfaces.set(request, onSurface);
      if (session !== null && (session.surface ?? MAIN_SURFACE) !== onSurface.id) {
        session = null;
        slidesFrom = null;
      }
      const named = (request.params as { ref?: unknown } | undefined)?.ref;
      // The route as registered, without the API's own prefix (`/api/v1`).
      const route = (request.routeOptions.url ?? '').replace(/^\/api\/v\d+(?=\/public\/)/, '');
      // An entry the app keeps open everywhere, or a door every surface keeps open (the legal texts).
      const everySurface = (typeof named === 'string' && key.scope.byRef.get(named)?.everySurface === true) || ALWAYS_OPEN_DOORS.has(route);
      // Coming soon: nothing of the address answers but its legal texts, unless this is its owner's preview.
      if (!ALWAYS_OPEN_DOORS.has(route) && (await comingSoonShuts(request, onSurface))) {
        fail(reply, 404, 'SURFACE_COMING_SOON', 'This address is not open yet.', { surface: onSurface.id });
        return null;
      }
      const audienceOf = (surface: CustomerSurface, asked: { everySurface: boolean; signInDoor: boolean }) =>
        audienceRefusal({
          surface,
          ...asked,
          session: session === null ? null : { level: session.level, addr: typeof session.grant.addr === 'string' ? session.grant.addr : null },
          isMember: async (addressHash) => onSurface.installId !== null && (await surfaceMembers.isMember(onSurface.installId, onSurface.id, addressHash)),
        });
      const refusal =
        onSurface.surface === null ? (everySurface ? null : 'closed') : await audienceOf(onSurface.surface, { everySurface, signInDoor: SIGN_IN_DOORS.has(route) });
      // A closed surface keeps its config and its human check for an app that keeps entries open everywhere ("Cancel a contract").
      const kept = refusal === 'closed' && everySurfaceDoor(route, key.scope, { legal: route === '/public/config' && (await keepsLegalOpen(onSurface.installId)) }) !== null;
      if (refusal !== null && !kept) {
        const said = AUDIENCE_REFUSALS[refusal];
        fail(reply, said.status, said.code, said.message, { surface: onSurface.id });
        return null;
      }
      if (kept) {
        shutOut.set(request, 'closed');
      } else if (route === '/public/challenge' && onSurface.surface !== null && onSurface.surface.audience !== 'open') {
        // A sign-in door: would this visitor be let in to an ordinary entry here?
        if ((await audienceOf(onSurface.surface, { everySurface: false, signInDoor: false })) !== null) shutOut.set(request, 'gated');
      }
    }

    /*
     * The class limit, on the ladder in `limiter.ts`. Only NOW, with the key
     * resolved and the session verified, and keyed by their row ids: a
     * session header that verified nothing counts where an anonymous caller
     * counts. `public-claim` ignores the session whatever it is.
     */
    const counted = {
      keyId: key.keyId,
      ip: request.ip,
      sessionId: session?.id,
      // A kiosk counts per staff sign-in: every waiting patient shares its address.
      ...(key.requiresStaff !== null && request.session !== null ? { staffSessionId: request.session.id } : {}),
      // A class behind one address the owner named on this key: its per-address counts go by the seats (`classrooms.ts`).
      seats: seatsFor(key.classrooms, request.ip),
    };
    const counts: PublicLimit = key.requiresStaff !== null && limit === 'public-claim' ? 'public-staff-claim' : limit;
    const ref = (request.params as { ref?: unknown } | undefined)?.ref;
    // Charged to the resolved key and the ref it named, whatever it answers
    // from here on; a 401 above has no key to charge.
    if (typeof ref === 'string') chargeable.set(request, { keyId: key.keyId, ref });
    /*
     * A resource with its own `rate` is limited by it instead; one
     * without — every scope written before endpoints existed — by its class, as always.
     * The claim bucket is never replaced: it is the brute-force guard.
     */
    const named = typeof ref === 'string' && limit !== 'public-claim' ? key.scope.byRef.get(ref) : undefined;
    const searching = opts.search === true && named?.shopper !== null && named?.shopper !== undefined;
    const listRate = readRateFor(named?.rate ?? null, { limit, app: key.managedBy !== null, verified: session?.level === 'verified' });
    const rated = searching ? { max: SHOPPER_SEARCHES_A_MINUTE, windowMs: 60_000 } : listRate;
    const bucket = searching && typeof ref === 'string' ? `${ref}#search` : opts.bucket;
    if (rated !== null && typeof ref === 'string') {
      const cost = opts.cost ?? 1;
      // A request that could never fit is a refusal, not a wait: answered
      // 429 it would be retried forever.
      if (cost > rated.max) {
        fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'This request is larger than the endpoint allows in one window.', {
          max: rated.max,
        });
        return null;
      }
      // A search spends the list's own counter as well as its own: never more reads of the list than the list allows.
      if (searching && listRate !== null && !admit(reply, limiter.hitEndpoint({ ...counted, ref, kind: key.kind }, listRate, cost))) return null;
      // Searches are counted by the person, however many browsers they are signed in on: each may read the whole table.
      const byPerson = searching && session !== null && session !== undefined ? { ...counted, sessionId: `${session.grant.ref}:${session.guardian ?? String(session.grant.value)}` } : counted;
      if (!admit(reply, limiter.hitEndpoint({ ...byPerson, ref: bucket ?? ref, kind: key.kind }, rated, cost))) return null;
    } else if (!admit(reply, limiter.hit(counts, counted))) {
      return null;
    }
    // Every visitor together, on a key anyone can copy out of a page. By
    // request: a batch's rows are the endpoint's own limit to count.
    // The human check, before the whole key is charged: a flood of bad proofs spends nobody's allowance.
    const owed = proofOwed(key, session, opts.proof, ref);
    // A proof handed out on a surface shut to its visitor holds only on an entry kept open everywhere.
    const everySurfaceEntry = typeof ref === 'string' && key.scope.byRef.get(ref)?.everySurface === true;
    const proved =
      owed === null ? null : checkProof(proofSecret, request.headers['x-adminium-proof'], { keyId: key.keyId, purpose: owed, now: Date.now(), everySurface: everySurfaceEntry });
    if (proved !== null && !proved.ok) {
      fail(reply, 403, 'PUBLIC_PROOF_REQUIRED', 'Prove this is a person first.');
      return null;
    }
    const rung = opts.keyWide === false ? null : KEY_RUNGS[limit] ?? null;
    if (hasVisitorReach(key.kind) && (rung === 'read' || rung === 'write')) {
      // Reads and writes: within the visitor's share of the key (a signed-in person's own, behind any address), and handed back when the request is refused (`keyHolds`).
      const held = limiter.holdKey(
        key.keyId,
        rung,
        {
          ip: request.ip,
          ...(counted.staffSessionId === undefined ? {} : { staffSessionId: counted.staffSessionId }),
          ...(session === null ? {} : { sessionId: session.id }),
          seats: counted.seats,
        },
        key.peak === null ? undefined : rung === 'read' ? key.peak.reads : key.peak.writes,
      );
      if ('refused' in held) {
        admit(reply, held.refused);
        return null;
      }
      keyHolds.set(request, held.ticket);
    } else if (hasVisitorReach(key.kind) && rung !== null && !admit(reply, limiter.hitKey(key.keyId, rung))) {
      return null;
    }
    // Replies with a session carry that person's rows: never kept by a browser or a cache.
    if (session !== null) personal.add(request);
    // Spent once, on every instance: a replay finds the row already there.
    if (proved?.ok === true && !(await proofs.spend({ id: proved.spendId, keyId: key.keyId, purpose: owed!, expiresAt: proved.expiresAt }))) {
      fail(reply, 403, 'PUBLIC_PROOF_REQUIRED', 'Prove this is a person first.');
      return null;
    }
    if (session !== null && sessionTouches.due(session.id) && !(await keepSession(key, session, slidesFrom, Date.now()))) {
      if (sessionToken !== null) await sessions.remove(hashPublishableKey(sessionToken));
      session = null;
    }

    // The key as it stands now: without the entries of a part of its app that is switched off, for every door behind this gate.
    return { key: await withOpenDoors(meta, key), session };
  };

  /**
   * "Keep me signed in" (LA13): the limits a key's identity holds its
   * devices to now, the school's settings read as switches are (15 s). Null:
   * the key keeps nobody signed in.
   */
  const rememberOf = async (key: ResolvedKey): Promise<RememberLimits | null> => {
    const remember = linkIdentityOf(key.scope)?.remember;
    if (remember === undefined) return null;
    return rememberLimits(remember, (table, column) => switches.value(key.connectionId, table, column));
  };

  /**
   * Why a key keeps nobody signed in (LA13), or null when it may: a key a
   * staff member must also be signed in on (a kiosk, a shared screen), a key
   * whose identity is a row's link, a phone app's key, or one that is not
   * the app's own customer key.
   */
  const rememberRefusal = (key: ResolvedKey): string | null => {
    if (key.requiresStaff !== null) return 'shared-screen';
    if (tokenClaimOf(key.scope) !== null) return 'shared-link';
    if (!servedToPages(key.kind)) return 'not-a-page';
    if (key.managedBy !== null && key.purpose !== CUSTOMER_KEY_PURPOSE) return 'not-customer';
    return linkIdentityOf(key.scope)?.remember === undefined ? 'not-offered' : null;
  };

  /**
   * A device's session was used: the device slides by the limits as they are
   * now. The device's cap, or null when it is ended, lapsed, of another key,
   * or the key keeps nobody signed in any more.
   */
  const slideDevice = async (key: ResolvedKey, deviceId: string, at: number): Promise<number | null> => {
    const limits = await rememberOf(key);
    const device = await devices.findById(deviceId);
    if (limits === null || device === null || device.keyId !== key.keyId || device.endedAt !== null || device.expiresAt <= at) return null;
    // A school that shortened its limit holds this device to it from now: the cap moves in, never out.
    const cap = Math.min(device.capAt, device.createdAt + limits.maxMs);
    if (cap <= at) return null;
    if (cap < device.capAt) await devices.lowerCap(device.id, cap);
    return (await devices.slide(device.id, limits.idleMs, at)) ? cap : null;
  };

  /**
   * What the gate asks of a key itself, before any session or limit, on every request through it, and a media link
   * of the key it was made on, on every piece it plays: null when it may go on, else the refusal to answer.
   *  - An app's own key stops with the app: it answers only while that app is on and the side it serves is not
   *    switched off. Checked against the placement cache, not the key cache, so switching off bites in seconds.
   *  - A staff-bound key (a kiosk's) opens nothing alone: every request also comes from a staff member signed in on
   *    this server, holding the app role the key names, from the page itself; checked before any limit is spent, so a
   *    token copied out of the page cannot even drain a bucket.
   *  - A key the app switches in its settings row (the kiosk switch), read at most every 15 s.
   */
  const keyRefusal = async (request: FastifyRequest, key: ResolvedKey): Promise<{ status: number; code: PublicErrorCode; message: string } | null> => {
    if (key.managedBy !== null && request.server.surfaceSettings != null) {
      const settings = await request.server.surfaceSettings.read();
      // The public side's key stops with the public side; another (a kiosk's) with the staff side its screen is served
      // from. A shared link's key is the public side's too: it stops with the pages it serves.
      const side = key.purpose === CUSTOMER_KEY_PURPOSE || key.requiresStaff === null ? 'customer' : 'staff';
      const availability = availabilityOf(settings, key.managedBy, side);
      if (availability !== 'ok') return { status: 503, code: availability === 'app-disabled' ? 'APP_DISABLED' : 'SURFACE_OFF', message: 'This app is switched off right now.' };
    }
    if (key.requiresStaff !== null && !(await staffPresent(request, key))) return { status: 403, code: 'PUBLIC_STAFF_REQUIRED', message: 'Sign in on this screen to use it.' };
    if (key.enabledBy !== null && !(await switches.isOn(key.connectionId, key.enabledBy.table, key.enabledBy.column))) {
      return { status: 503, code: 'PUBLIC_KEY_OFF', message: 'This is switched off right now.' };
    }
    return null;
  };

  /** The customer surface a request on the shop's own key is on, by its host; null for any other key. */
  const requestSurfaceFor = async (request: FastifyRequest, key: ResolvedKey): Promise<RequestSurface | null> =>
    !isShopKey(key) || request.server.surfaceSettings == null ? null : requestSurfaceOf(await request.server.surfaceSettings.read(), key, request.host, normalizeHost);

  /**
   * Whether COMING SOON (`surfaces/coming-soon.ts`) shuts a request out of its surface. Asked from anywhere but the
   * address's own host (that host's gate answered already), unless it carries the owner's preview of that address
   * and surface. The gate asks it of every door but the legal texts; a media link of every piece it plays.
   */
  const comingSoonShuts = async (request: FastifyRequest, onSurface: RequestSurface): Promise<boolean> =>
    onSurface.surface?.soon != null && !(request.server.hasDecorator('comingSoon') && (await request.server.comingSoon.previewHolds(request, onSurface.address, onSurface.id)));

  /** A live session row as the request path sees it; null when its grant cannot be read. */
  const sessionOfRow = (row: PublicSession): PublicSessionContext | null => {
    const grant = parseGrant(row.grants);
    if (grant === null) return null;
    return { id: row.id, keyId: row.keyId, grant, level: row.level === 'verified' ? 'verified' : 'lookup', kind: row.kind, openedAt: Number(row.createdAt), surface: row.surface ?? null, expiresAt: Number(row.expiresAt), deviceId: row.deviceId ?? null };
  };

  /** When a session that slides began (a sign-in link's, an account's): it lasts while used, up to a cap. Null: it does not slide. */
  const slidesFromOf = (session: PublicSessionContext): number | null => (session.kind === 'link' || session.kind === 'account' ? (session.openedAt ?? null) : null);

  /** The shop's own key only: a row's link is its own pass, a kiosk's key its staff member's, a phone app's no web shop's. */
  const isShopKey = (key: ResolvedKey): boolean => key.managedBy !== null && key.purpose === CUSTOMER_KEY_PURPOSE && key.requiresStaff === null && servedToPages(key.kind);

  /**
   * Whether a session is still its person's, asked of it on every use: by the gate on every request, and by a
   * signed media link on every piece it plays, which never brings the session's own token back to the gate.
   *  - A row shared by link: stopped, expired or given a new code, and the session reaches nothing from this moment.
   *  - A session found by what its person typed: its row still holds what they typed (before a code) or the address
   *    the code went to (after one). The desk changing either ends it, as a changed address ends a link's.
   */
  const sessionStillHeld = async (key: ResolvedKey, session: PublicSessionContext): Promise<boolean> => {
    const shared = tokenClaimOf(key.scope);
    if (shared !== null && !(await sharedRowOpen(key, session, shared))) return false;
    if (session.kind === 'claim' && !(await foundSessionStillTheirs(key, session))) return false;
    return true;
  };

  /**
   * A session used, at most once a minute (`sessionTouches`): false when it is no longer its person's, and the caller
   * ends it. Otherwise it is touched, or slid on when it slides.
   */
  const keepSession = async (key: ResolvedKey, session: PublicSessionContext, slidesFrom: number | null, at: number): Promise<boolean> => {
    // A link's session is its person's while their address is the one the link went to: asked again here, since an
    // import or a direct change announces nothing that could end it sooner.
    if (slidesFrom !== null && !(await linkSessionStillTheirs(key, session))) return false;
    // A link's session lasts half an hour from the last request, and never past its cap; an account's, two weeks and sixty days.
    const [idle, most] = session.kind === 'account' ? [ACCOUNT_SESSION_IDLE_MS, ACCOUNT_SESSION_MAX_MS] : [LINK_SESSION_IDLE_MS, LINK_SESSION_MAX_MS];
    // Kept from failing the request: a slide that did not land is tried again at the next due touch.
    const quietly = (done: Promise<unknown>): void => void done.catch(() => undefined);
    if (session.deviceId != null && slidesFrom !== null) {
      // A session a remembered device minted: used, so its device is too, by the limits as they are now; never past
      // the device's own cap. A device ended or lapsed ends the session at once.
      const cap = await slideDevice(key, session.deviceId, at);
      if (cap === null) return false;
      quietly(sessions.slide(session.id, Math.min(at + idle, slidesFrom + most, cap), at));
    } else {
      quietly(slidesFrom === null ? sessions.touch(session.id, at) : sessions.slide(session.id, Math.min(at + idle, slidesFrom + most), at));
    }
    return true;
  };

  /**
   * Whether the audience of the surface a session was opened on still lets it read an entry: the gate asks it of the
   * request's host; a media link, played from wherever, asks it of the session's own surface. Leaving a surface's
   * group stops the films its links name, as it stops every other read.
   */
  const audienceHolds = async (request: FastifyRequest, key: ResolvedKey, session: PublicSessionContext, resource: CompiledResource): Promise<boolean> => {
    if (!isShopKey(key) || key.managedBy === null || request.server.surfaceSettings == null) return true;
    const settings = await request.server.surfaceSettings.read();
    const address = addressOfKey(settings, { ...key, managedBy: key.managedBy });
    const everySurface = resource.everySurface === true;
    const surface = customerSurfaceOf(settings, address, session.surface);
    if (surface === null) return everySurface;
    const installId = settings.installs?.[address]?.id ?? key.installId ?? null;
    const refusal = await audienceRefusal({
      surface,
      everySurface,
      signInDoor: false,
      session: { level: session.level, addr: typeof session.grant.addr === 'string' ? session.grant.addr : null },
      isMember: async (addressHash) => installId !== null && (await surfaceMembers.isMember(installId, surface.id, addressHash)),
    });
    return refusal === null;
  };

  /** Whether a link's session still belongs to its person: their address still the one it went to. */
  const linkSessionStillTheirs = async (key: ResolvedKey, session: PublicSessionContext): Promise<boolean> => {
    const addr = (session.grant as { addr?: unknown }).addr;
    const identity = linkIdentityOf(key.scope);
    // A session from before the address was kept in it: nothing to compare, and it lapses in half an hour.
    if (typeof addr !== 'string' || identity === null) return typeof addr !== 'string';
    try {
      const view = await viewFor(key.connectionId);
      if (view === null) return false;
      const { db, dialect } = await manager.data(key.connectionId);
      const value = session.grant.value;
      if (typeof value !== 'string' && typeof value !== 'number') return false;
      const person = await personByKey({ db, view, table: view.table(identity.resource.table), identity, timezone: key.scope.timezone, dialect, value });
      const email = person?.[identity.email];
      return typeof email === 'string' && hashAddress(addressSecret, email) === addr;
    } catch {
      return false;
    }
  };

  /**
   * Whether a found session's row still holds what found it: the details its
   * person typed (a keyed hash of them, `typedDigest`) while it is at `lookup`,
   * the address its code went to once it is `verified`. A session from before
   * either was kept has nothing to compare (its typed columns stay masked,
   * `readsOwnPii`); anything unreadable, or a row gone, ends it.
   */
  const foundSessionStillTheirs = async (key: ResolvedKey, session: PublicSessionContext): Promise<boolean> => {
    const { typed, addr } = session.grant;
    const askTyped = session.level === 'lookup' && typeof typed === 'string';
    const askAddr = session.level === 'verified' && typeof addr === 'string';
    if (!askTyped && !askAddr) return true;
    const claim = key.scope.claim;
    if (claim === null || claim === undefined || claim.ref !== session.grant.ref) return false;
    try {
      const view = await viewFor(key.connectionId);
      const resource = key.scope.byRef.get(claim.ref);
      if (view === null || resource === undefined) return false;
      const table = view.table(resource.table);
      const { db } = await manager.data(key.connectionId);
      const rows = (await db
        .selectFrom(table.id)
        .selectAll()
        .where(db.dynamic.ref(session.grant.column), '=', session.grant.value as never)
        .limit(2)
        .execute()) as Row[];
      if (rows.length !== 1) return false;
      const row = rows[0] as Row;
      if (askTyped && typedDigest(addressSecret, table, claim.match, row) !== typed) return false;
      if (askAddr) {
        const email = claim.email === undefined ? undefined : row[claim.email];
        if (typeof email !== 'string' || hashAddress(addressSecret, email) !== addr) return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  /** What the connection withholds, for an entry that declares no `withhold` of its own: every rule on its table holds on every read of it. */
  const declaredWithholds = async (connectionId: string, resource: CompiledResource): Promise<TableWithholds | undefined> =>
    (resource.withhold ?? null) === null ? await recentWithholdsOn(meta, connectionId) : undefined;

  /** An address as an own link's session keeps it: a keyed hash. */
  const grantAddress = (address: string): string => hashAddress(addressSecret, address);

  /** Whether a shared link's session still opens its row; anything unreadable is closed. */
  const sharedRowOpen = async (key: ResolvedKey, session: PublicSessionContext, claim: TokenClaim): Promise<boolean> => {
    try {
      const view = await viewFor(key.connectionId);
      const identity = key.scope.byRef.get(claim.ref);
      if (view === null || identity === undefined) return false;
      const { db } = await manager.data(key.connectionId);
      return await tokenSessionOpen({ db, table: view.table(identity.table), claim, grant: session.grant, timezone: key.scope.timezone, hashAddress: grantAddress });
    } catch {
      return false;
    }
  };

  /**
   * Everything a record route needs, or a `FastifyReply` that has already
   * answered. One function so the read and the two write paths cannot drift on
   * which check they skip.
   */
  /** How many rows match a filter, read as the server (never shown as rows). */
  const countOf = async (found: { db: Kysely<SourceDatabase>; view: SnapshotView; table: ResolvedTable; dialect: Dialect }, filter: RecordFilter): Promise<number> => {
    const ctx = { view: found.view, table: found.table, canReadPii: true, dynamic: found.db.dynamic, dialect: found.dialect };
    const row = (await found.db
      .selectFrom(found.table.id)
      .select(sql<number>`count(*)`.as('n'))
      .where((eb) => compileFilter(eb as never, ctx, filter))
      .executeTakeFirst()) as { n: unknown } | undefined;
    return Number(row?.n ?? 0);
  };

  /**
   * Why an update touched nothing, when the answer is "too early": the row,
   * by its key, is the caller's own — inside the resource's read predicate
   * and its claim — every other state the update asks of it holds, and its
   * time is beyond the window. Then that time, and the moment the window
   * opens, as instants. Otherwise null: every other miss keeps the one "no
   * such record", so the time is never said about a row the caller could
   * not change later. Asked with the update's own `now`, so the two agree.
   */
  const tooEarlyFor = async (
    found: {
      resource: CompiledResource;
      db: Kysely<SourceDatabase>;
      view: SnapshotView;
      table: ResolvedTable;
      dialect: Dialect;
      predicate: RecordFilter | null;
      visibility: Visibility & { reachable: true };
    },
    pk: Record<string, unknown>,
    now: Date,
    timezone: string,
  ): Promise<{ at: string; from: string } | null> => {
    const [window, ...more] = Object.entries(found.resource.writableWhen).flatMap(([column, when]) =>
      isTimeWindow(when) ? [{ column, within: when.within }] : [],
    );
    if (window === undefined || more.length > 0) return null;
    const conditions: RecordFilter[] = [
      ...Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter),
      ...[found.predicate, updatableState(found.resource, found.table, timezone, now, 'without')].filter((c): c is RecordFilter => c !== null),
      aheadWithin(found.table, window.column, window.within, now, 'beyond'),
    ];
    const ctx = { view: found.view, table: found.table, canReadPii: false, dynamic: found.db.dynamic, dialect: found.dialect };
    // A child's row is the caller's only through its parent, here as in the UPDATE.
    const row = (await readerFor(found, found.table, found.visibility)
      .selectFrom(found.table.id)
      .select(sql<unknown>`${sql.ref(window.column)}`.as('at'))
      .where((eb) => compileFilter(eb as never, ctx, { and: conditions }))
      .limit(1)
      .executeTakeFirst()) as { at?: unknown } | undefined;
    if (row === undefined) return null;
    // As a read of the row would show it: SQLite keeps a wall time, the others an instant.
    const at = slotInstant(wallTimesAsInstants({ [window.column]: row.at }, found.table.columns, found.dialect)[window.column]);
    if (at === null) return null;
    return { at: at.toISOString(), from: new Date(at.getTime() - window.within * 60_000).toISOString() };
  };

  /**
   * The student's session for a guardian's request: the guardian's own,
   * verified, session with the student's key in its grant — or null, answered.
   * Only through an entry that lets a guardian in, for what it lets them do,
   * and only while an active link with both proofs joins them, read now.
   */
  const actingForStudent = async (
    request: FastifyRequest,
    reply: FastifyReply,
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    resource: CompiledResource | undefined,
    action: PublicAction,
    student: string,
    door: boolean,
  ): Promise<PublicSessionContext | null> => {
    const unknown = (): null => {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    };
    // Rows for families are a guardian's own to read: naming the child they read them for changes nothing of what is shown.
    const reach = resource?.family === true && action === 'read' ? true : resource?.guardian;
    if (!door || resource === undefined || reach === undefined) return unknown();
    const allowed = action === 'read' || (reach !== true && ((action === 'create' && reach.writes.includes('POST')) || (action === 'update' && reach.writes.includes('PATCH'))));
    if (!allowed) return unknown();
    const session = ok.session;
    // A guardian is a person who proved their own mailbox; a row's own link is nobody's guardian.
    if (session === null || session.kind === 'token' || session.guardian !== undefined) return unknown();
    if (session.level !== 'verified') {
      fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
      return null;
    }
    const spec = ok.key.scope.byRef.get(session.grant.ref)?.guardians;
    if (spec === undefined || (resource.claim?.ref !== undefined && resource.claim.ref !== session.grant.ref)) return unknown();
    const view = await viewFor(ok.key.connectionId);
    if (view === null) {
      fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The connection has no schema snapshot.');
      return null;
    }
    let handle;
    try {
      handle = await manager.data(ok.key.connectionId);
    } catch (error) {
      if (!(error instanceof ConnectionDisabledError)) throw error;
      fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
      return null;
    }
    const value = await linkedStudent({ db: handle.db as never, view, dialect: handle.dialect }, spec, String(session.grant.value), student.trim());
    if (value === null) {
      fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this student.');
      return null;
    }
    // What a guardian reads of a student is theirs alone: never kept by a browser or a cache.
    personal.add(request);
    return { ...session, grant: { ...session.grant, value: value as never }, guardian: String(session.grant.value) };
  };

  /**
   * Who a create is counted for, a table at a time, where an entry of the key limits what one signed-in person makes of
   * it (`perPerson`): the row itself, and the rows made below it. Empty when none does, or nobody signed in.
   */
  const personChargesOf = (
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    found: { resource: CompiledResource; table: ResolvedTable; view: SnapshotView },
    ref: string,
    below: readonly { table: string; rows: number }[] = [],
  ): PersonCharge[] => {
    const session = ok.session;
    if (session === null) return [];
    const limited = [...ok.key.scope.byRef.values()].filter((entry) => entry.perPerson !== undefined);
    if (limited.length === 0) return [];
    const entries = limited.flatMap((entry) => {
      try {
        return [{ entry, table: found.view.table(entry.table).id }];
      } catch {
        return [];
      }
    });
    const people = ok.key.scope.byRef.get(session.grant.ref)?.table ?? session.grant.ref;
    const makes = new Map([[found.table.id, 1]]);
    for (const { table, rows } of below) if (rows > 0) makes.set(table, (makes.get(table) ?? 0) + rows);
    return [...makes].flatMap(([table, times]) => {
      const caps = capsOn(entries, table, table === found.table.id ? found.resource.perPerson : undefined);
      return caps === undefined ? [] : [{ caps, key: capSecret, keyId: ok.key.keyId, connectionId: ok.key.connectionId, table, ref, session, people, times }];
    });
  };
  const personLimit = (reply: FastifyReply, per: 'hour' | 'day') =>
    fail(reply, 409, 'PUBLIC_LIMIT_REACHED', per === 'hour' ? 'You have made as many of these as one person can in an hour. Please try again later.' : 'You have made as many of these as one person can in a day. Please try again tomorrow.', { per });

  /**
   * What the person of this request holds, for any resource of the key open
   * only to holders: worked out once each, as that resource's own read asks it.
   */
  const holdsOfRequest = (
    request: FastifyRequest,
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    on: { view: SnapshotView; db: Kysely<SourceDatabase>; dialect: Dialect },
  ): HoldsOf => {
    const { view, db, dialect } = on;
    const answers = new Map<string, Promise<HoldsAnswer>>();
    const ask = async (resource: CompiledResource): Promise<HoldsAnswer> => {
      if (resource.holds === undefined) return { kind: 'none' };
      const claimed = ok.session === null || ok.session.kind === 'token' ? null : await claimedRowOf(ok);
      const identity = ok.session === null ? undefined : ok.key.scope.byRef.get(ok.session.grant.ref);
      const customerKey = claimed === null || identity === undefined ? null : rowKeyOf(view.table(identity.table), claimed);
      const rehearsal = (await rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) })) !== null;
      const zone = ok.key.scope.timezone;
      const now = Date.now();
      return holdingOf(resource.holds, { meta, db: db as never, view, dialect, connectionId: ok.key.connectionId, appKey: ok.key.managedBy, customerKey, rehearsing: rehearsal, now, timezone: zone, target: gatedReadOf(ok.key.scope, view, now) });
    };
    const addresses = new Map<string, Promise<RecordFilter | null>>();
    const byAddress = async (resource: CompiledResource): Promise<RecordFilter | null> => {
      const address = provedAddressOf(ok.key.scope, ok.session, ok.session === null ? null : await claimedRowOf(ok), addressSecret);
      return address === null ? null : rowsOfAddress(resource, view.table(resource.table), address, ok.key.scope.timezone);
    };
    const once = <T>(known: Map<string, Promise<T>>, resource: CompiledResource, work: (one: CompiledResource) => Promise<T>): Promise<T> => {
      const answer = known.get(resource.ref) ?? work(resource);
      known.set(resource.ref, answer);
      return answer;
    };
    return Object.assign((resource: CompiledResource) => once(answers, resource, ask), { byAddress: (resource: CompiledResource) => once(addresses, resource, byAddress) });
  };

  /**
   * The refusal of a row that names one its caller may not see, in these columns, or null: hidden and absent answer
   * alike, so it is asked before the database, or a rule that reads through the reference, would tell them apart. The
   * code the row itself carries unlocks what it names.
   */
  const unseenName = async (
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    found: { db: Kysely<SourceDatabase>; view: SnapshotView; dialect: Dialect; table: ResolvedTable; holdsOf: HoldsOf },
    row: Row,
    columns: readonly string[],
  ): Promise<PublicWriteRefused | null> => {
    if (columns.length === 0) return null;
    const { db, view, dialect, table, holdsOf } = found;
    const zone = ok.key.scope.timezone;
    // No name of a row at all (a list, an object): never handed to the database.
    const shapeless = columns.find((column) => !['string', 'number', 'bigint', 'boolean'].includes(typeof row[column]));
    if (shapeless !== undefined) return new PublicWriteRefused({ column: shapeless, reason: 'not-offered' });
    try {
      await judgeReadable({ db, dialect, view, scope: ok.key.scope, session: ok.session, holdsOf, table, values: row, columns: new Set(columns), share: false, unlocked: (reader) => unlockedByRow(db, view, reader, table, row, new Date(), zone) });
      return null;
    } catch (error) {
      if (error instanceof TreeCheckRefused) return new PublicWriteRefused({ ...(error.refused.column === undefined ? {} : { column: error.refused.column }), reason: error.refused.reason });
      // Postgres will not compare a value that cannot be a key of that table (SQLSTATE class 22): it names no row.
      if (/^22/.test(String((error as { code?: unknown } | null)?.code ?? ''))) return new PublicWriteRefused();
      throw error;
    }
  };

  /**
   * Whether a signed-in person already holds as many open rows as the
   * endpoint's `maxOpen` allows: rows of theirs whose column is one of the
   * values (and, with `upcoming`, still ahead). Not asked without a session.
   */
  const openRowsFull = async (
    found: { resource: CompiledResource; db: Kysely<SourceDatabase>; view: SnapshotView; table: ResolvedTable; dialect: Dialect },
    session: PublicSessionContext | null,
    /** Rows this write lets go (a buyer's old hold): not open any more once it is made. */
    replaced: readonly Row[] = [],
  ): Promise<boolean> => {
    const max = found.resource.maxOpen;
    const column = found.resource.claim?.column;
    if (max === null || session === null || column === undefined) return false;
    const key = found.table.primaryKey.length === 1 ? found.table.primaryKey[0] : undefined;
    const conditions: RecordFilter[] = [
      { column, op: 'eq', value: session.grant.value },
      { column: max.column, op: 'in', value: [...max.values] },
      ...(max.upcoming === undefined ? [] : [afterNow(found.table, max.upcoming)]),
      ...(key === undefined ? [] : replaced.map((row): RecordFilter => ({ column: key, op: 'neq', value: row[key] }))),
    ];
    return (await countOf(found, { and: conditions })) >= max.n;
  };

  /**
   * Where a new row stands among the matching rows, by the endpoint's `rank`;
   * null when it does not rank. The new row's own order value is read in SQL,
   * as the database keeps it: Postgres keeps microseconds a JavaScript date
   * does not, and a comparison with the date would leave the row out of its
   * own count.
   */
  const rankOf = async (
    found: { resource: CompiledResource; db: Kysely<SourceDatabase>; table: ResolvedTable; dialect: Dialect },
    row: Row,
  ): Promise<number | null> => {
    const rank = found.resource.rank;
    const key = found.table.primaryKey[0];
    if (rank === null || key === undefined || row[key] === null || row[key] === undefined) return null;
    const table = sql.table(found.table.id);
    const order = sql.ref(rank.orderBy);
    const own = sql`(select ${order} from ${table} where ${sql.ref(key)} = ${row[key]})`;
    const matching =
      rank.where === undefined ? sql`` : sql`${sql.ref(rank.where.column)} = ${bindValue(found.dialect, rank.where.eq)} and `;
    // Rows ordered before it, and those at the same moment made no later than it.
    const counted = await sql<{ n: unknown }>`select count(*) as n from ${table} where ${matching}(${order} < ${own} or (${order} = ${own} and ${sql.ref(key)} <= ${row[key]}))`.execute(found.db);
    return Number(counted.rows[0]?.n ?? 0);
  };

  /**
   * Whether the key's app takes payments online for one of its tables now,
   * as `GET /public/payments/available` would answer for it: an entry open
   * only while payments are on (or off) asks this. Someone who manages
   * payments rehearsing the app's checkout sees it on, for them alone, as
   * they see "Pay now" in test mode.
   */
  const paymentsOnFor = async (request: FastifyRequest, key: ResolvedKey, table: string): Promise<boolean> => {
    if (deps.pay === undefined || key.managedBy === null) return false;
    if (await deps.pay.takesPaymentsFor(key.connectionId, key.managedBy, table)) return true;
    if (!(await deps.pay.hasPayableOn(key.connectionId, key.managedBy, table))) return false;
    return (await rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) })) !== null;
  };

  /**
   * Why the person signed in may not buy here now, on a key whose app tells its minors by their birth date
   * (`guardians.minor`): a minor sends for their guardian, one whose age nobody knows gives it first. A guardian acting
   * for a child is judged themself, never the child. Null: they may, or nobody is signed in, or the app judges no ages.
   */
  const buyerRefused = async (ok: { key: ResolvedKey; session: PublicSessionContext | null }): Promise<BuyerRefusal | null> => {
    const session = ok.session;
    const spec = session === null || session.kind === 'token' ? undefined : ok.key.scope.byRef.get(session.grant.ref)?.guardians?.minor;
    if (session === null || spec === undefined || typeof spec === 'string') return null;
    const caller = session.guardian === undefined ? session : { ...session, grant: { ...session.grant, value: session.guardian as never } };
    // A person not found is one whose age nobody knows.
    const row = await claimedRowOf({ key: ok.key, session: caller });
    return buyerRefusal(minorNow(await agedBy(spec, (table, column) => switches.value(ok.key.connectionId, table, column)), row, { now: Date.now(), timezone: ok.key.scope.timezone }));
  };

  /** Whether a row made through this entry is one somebody pays for: a record the app takes payments for, an order an add-on prices, or a line of one. */
  const sellsRows = async (key: ResolvedKey, resource: CompiledResource, tables: readonly ResolvedTable[]): Promise<boolean> => {
    if (resource.pay === true || tables.some((table) => table.table.adjust !== undefined)) return true;
    if (deps.pay === undefined || key.managedBy === null) return false;
    for (const table of tables) if (await deps.pay.hasPayableOn(key.connectionId, key.managedBy, table.id)) return true;
    return false;
  };

  const resolveResource = async (
    request: FastifyRequest,
    reply: FastifyReply,
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    ref: string,
    action: PublicAction,
    /*
     * The CLAIM endpoint sets this. It has to read the claim resource in order
     * to mint the session that would make that resource reachable — without the
     * bypass the two conditions are circular and `POST /claim` can only ever
     * 404, which is exactly what a live probe showed before this existed.
     *
     * It is not a hole: the caller gets no rows back either way. `resolveClaim`
     * runs its own equality-only query against exactly the declared columns and
     * returns a grant or null, never a row.
     */
    opts: {
      bypassClaimGate?: boolean;
      kind?: 'records' | 'availability';
      /**
       * A create that may be a retry: the switch is read but not yet answered
       * (`switchedOff`), so an order that exists replays even when online
       * orders were switched off since. Its caller refuses anything new.
       */
      deferSwitch?: boolean;
      /**
       * A door a guardian may act through for a linked student (`x-adminium-public-for`): a read, a create or a
       * change of one row. Any other door asked with the header answers as for an unknown ref.
       */
      guardian?: true;
      /** Read as whoever signed in, the child they act for set aside (`accountOf`): the door asks for the child itself. */
      themself?: true;
      /** A list or one row: the reads that hold a screen's entry to its staff member's rows (`ofStaff`). Any other door answers as for an unknown ref. */
      ofStaff?: true;
      /** A signed link in use: the code that unlocked its row was typed when it was handed out, and a player sends none. */
      unlocked?: true;
    } = {},
  ) => {
    const resource = ok.key.scope.byRef.get(ref);
    if (resource?.ofStaff === true && (opts.ofStaff !== true || action !== 'read' || ok.key.requiresStaff === null || request.user === null)) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    // One address, another answer for whoever signs the screen in next: never kept.
    if (resource?.ofStaff === true) personal.add(request);
    /*
     * A GUARDIAN ACTING FOR A STUDENT. Checked first, and the session handed
     * on is the student's for this one request: `ok` is the request's own, so
     * every step after this (the claim, the parent, the write's own values)
     * reads the student's key, and the guardian's own goes in `guardian`.
     */
    const forHeader = request.headers[GUARDIAN_FOR_HEADER];
    if (forHeader !== undefined && opts.themself !== true) {
      const acting = await actingForStudent(request, reply, ok, resource, action, typeof forHeader === 'string' ? forHeader : '', opts.guardian === true);
      if (acting === null) return null;
      ok.session = acting;
    }
    // A write the entry keeps for the guardian is nobody else's, the student's own least of all: as a method it lacks.
    if (keptForGuardian(resource?.guardian, action) && ok.session?.guardian === undefined) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    /*
     * ONE answer for: no such ref, a ref this scope has but not for this
     * action, and a claim-gated ref with no session. `routes/data`
     * distinguishes its equivalents — 404 for an unknown connection, 403 for a
     * real one — which together are a status-code oracle this surface must not
     * inherit.
     */
    // An availability endpoint answers free or full at its own route and is
    // no resource of rows anywhere else — its table's bookings stay put.
    if (resource === undefined || !resource.actions.has(action) || resource.kind !== (opts.kind ?? 'records')) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    const claim = claimPredicateFor(resource, ok.session);
    if (!claim.reachable && opts.bypassClaimGate !== true) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    // A read for a session's holder alone (the bank details a signed-in guest may see): none without one.
    if (resource.sessionOnly === true && ok.session === null) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    // A child is a signed-in person's rows through its parent: none without a
    // session, and it never replaces or removes a row (the scope compiler says so too).
    // A child of a list anyone reads (LA24) is read with no session: `visibilityOf` holds it to reading.
    if (parentOf(resource) !== null && ((ok.session === null && !(action === 'read' && opensWithoutSession(ok.key.scope, resource))) || (action !== 'read' && action !== 'create' && action !== 'batch' && action !== 'update'))) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    /*
     * A session that found the person but has not confirmed the emailed code
     * is told so, and only once it holds a session this resource would take:
     * the page then starts the code step. Nothing about any row is said.
     */
    if (resource.level === 'verified' && ok.session !== null && ok.session.level !== 'verified' && opts.bypassClaimGate !== true) {
      // A create for a proved address says nothing to anybody who proved none, not even that it is there.
      if (resource.heldBy !== undefined && action !== 'read') {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
      return null;
    }
    /*
     * The rows a person holds, by the one address they proved. No proved
     * address (a row's own link, a session that only found them) is the one
     * answer an unknown ref gets, and never every row.
     */
    let provedAddress: string | null = null;
    // Or the rows that hang on one of them: the parent is read by that address, and so are they.
    const heldParent = parentOf(resource) === null ? undefined : ok.key.scope.byRef.get(parentOf(resource)!.ref);
    if (resource.heldBy !== undefined || heldParent?.heldBy !== undefined) {
      const address = provedAddressOf(ok.key.scope, ok.session, await claimedRowOf(ok), addressSecret);
      if (address === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      provedAddress = address;
    }

    const view = await viewFor(ok.key.connectionId);
    if (view === null) {
      fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The connection has no schema snapshot.');
      return null;
    }
    let table;
    try {
      table = view.table(resource.table);
    } catch {
      fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
      return null;
    }
    const held = provedAddress === null || resource.heldBy === undefined ? null : rowsOfAddress(resource, table, provedAddress, ok.key.scope.timezone);
    let addressed: RecordFilter | null = null;
    if (provedAddress !== null && heldParent?.heldBy !== undefined) {
      try {
        addressed = rowsOfAddress(heldParent, view.table(heldParent.table), provedAddress, ok.key.scope.timezone);
      } catch {
        // The parent's table is gone: nothing is reached below, and the answer is the one 404.
      }
    }
    /*
     * Rows visible with a parent: reachable only while every parent up the
     * chain is, for this session — else the one 404, the same answer as an
     * unknown ref.
     */
    // Whether the parent's own gate lets the person in is asked below, once the database answers: until then, only the way there.
    const parentGate = parentOf(resource)?.holds === true ? ok.key.scope.byRef.get(parentOf(resource)!.ref) : undefined;
    let visibility = visibilityOf({ scope: ok.key.scope, resource, session: ok.session, view, addressed, ...(parentGate === undefined ? {} : { held: { kind: 'full' } }) });
    if (!visibility.reachable) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    /*
     * A paused connection answers this surface the same way an unreachable one
     * does. The refusal `manager.data` throws is written for an OPERATOR
     * ("resume it in Studio"), and this surface's callers are the tenant's own
     * customers — they cannot resume anything, and telling them the source was
     * switched off deliberately hands them a fact about the operator's
     * infrastructure that no other failure here leaks.
     */
    let handle;
    try {
      handle = await manager.data(ok.key.connectionId);
    } catch (error) {
      if (!(error instanceof ConnectionDisabledError)) throw error;
      fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
      return null;
    }
    /*
     * A write the app switched off in its settings row (online booking off;
     * new patients online off, for a create nobody signed in for). Said
     * plainly: the page shows it and offers the phone.
     */
    let switchedOff = false;
    if (action !== 'read') {
      const unsigned = ok.session === null || (resource.claim === null && resource.heldBy === undefined);
      for (const setting of resource.requireSetting) {
        if (setting.when === 'anonymous' && !(unsigned && (action === 'create' || action === 'batch'))) continue;
        if (!(await switches.isOn(ok.key.connectionId, setting.table, setting.column, setting.in))) {
          switchedOff = true;
          break;
        }
      }
      // An entry open only while the app takes payments online for this table (or only while it does not): a rehearsal counts as on, for the person rehearsing.
      if (!switchedOff && resource.requirePayments !== undefined) {
        if ((await paymentsOnFor(request, ok.key, table.id)) !== (resource.requirePayments === 'on')) switchedOff = true;
      }
      if (switchedOff && opts.deferSwitch !== true) {
        fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
        return null;
      }
    }
    // Rows for families: a person a link joins to somebody now, as guardian or as child. A guardian naming the child has been asked already.
    if (resource.family === true) {
      if ((await readersFor([resource], familyAsk({ db: handle.db as never, view, dialect: handle.dialect }, ok.key.scope, ok.session))).length === 0) {
        fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'This is shown to parents and their children.');
        return null;
      }
      personal.add(request);
    }
    // A door that sells: a minor buys nothing, and one whose age nobody knows is asked for it first.
    if (action === 'create' || action === 'batch') {
      const refusal = await buyerRefused(ok);
      if (refusal !== null && (await sellsRows(ok.key, resource, [table, ...visibility.steps.map((step) => step.table)]))) {
        fail(reply, 403, 'PUBLIC_BUYER_REFUSED', refusal.message, { reason: refusal.reason });
        return null;
      }
    }
    const { db, dialect } = handle;
    // A reviews add-on's reviews and totals, read through an app's key while that app's site shows no reviews: none.
    if (action === 'read' && deps.reviews !== undefined && ok.key.managedBy !== null && !(await reviewsReadable(meta, await (deps.reviews.readInstalls ?? deps.reviews.installs)(), view, db, ok.key.managedBy, table.id))) {
      fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
      return null;
    }
    // Rows read only with the code that unlocks them: none without one, and a code that misses is a guess spent.
    const unlocked = resource.unlockBy === null || resource.unlockBy === undefined || opts.unlocked === true ? null : await unlockedOnly(request, reply, ok, resource, view, table, db);
    if (unlocked === false) return null;
    /*
     * Open only to a person who holds something: a current membership, or a
     * row of the app's own naming them (`public-api/holds.ts`). Read from meta
     * and the app's rows, so it answers while payments are off; a row's own
     * link is no person. A read sees only the rows their plans cover.
     */
    const holdsOf = holdsOfRequest(request, ok, { view, db, dialect });
    let holding: HoldsAnswer | null = null;
    // With `changes`, an update, a replace and a delete are gated as well: only a held row is changed.
    const gatedAction = action === 'read' || action === 'create' || action === 'batch' || (resource.holds?.changes === true && (action === 'update' || action === 'replace' || action === 'delete'));
    if (resource.holds !== undefined && gatedAction && opts.bypassClaimGate !== true) {
      holding = await holdsOf(resource);
      if (holding.kind === 'none') {
        fail(reply, 403, 'PUBLIC_NOT_HOLDING', 'This is open to members only.');
        return null;
      }
      // What a person holds is theirs alone: never kept by a browser or a cache.
      personal.add(request);
    }
    // Rows seen only with a parent open to holders: both gates hold, on every door and every action.
    let parentHolding: HoldsAnswer | null = null;
    if (parentGate !== undefined) {
      parentHolding = await holdsOf(parentGate);
      if (parentHolding.kind === 'none') {
        fail(reply, 403, 'PUBLIC_NOT_HOLDING', 'This is open to members only.');
        return null;
      }
      visibility = visibilityOf({ scope: ok.key.scope, resource, session: ok.session, view, addressed, held: parentHolding });
      if (!visibility.reachable) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      personal.add(request);
    }
    // What a new row may name: asked now, before its write holds the connection, and only where the write itself asks.
    if ((action === 'create' || action === 'batch') && (treeEntry(resource) || parentOf(resource) !== null || resource.seats !== undefined)) {
      for (const gated of gatesNamedBy(ok.key.scope, view, resource)) {
        if (gated.holds !== undefined) await holdsOf(gated);
        if (gated.heldBy !== undefined) await holdsOf.byAddress?.(gated);
      }
    }
    return {
      resource,
      view,
      table,
      db,
      dialect,
      /** What the person holds, on an entry open only to holders: a create's row must be one of it. */
      holding,
      /** The address this session proved, on an entry read by it or that adds rows for it (`heldBy`). */
      provedAddress,
      /** What gave the person these rows: a membership's first access is told by it. */
      gave: holding ?? parentHolding,
      holdsOf,
      visibility: (resource.ofStaff === true ? { ...visibility, rows: await staffRowsTest(meta, ok.key.connectionId, view, table.id, request.user!.id) } : visibility) as Visibility & { reachable: true },
      /** Switched off in the app's settings, told only to a caller that deferred it: a retry may still replay. */
      switchedOff,
      // A calendar filter (`today`) is worked out now, on the venue's clock.
      // A read sees, and a gated change reaches, only the rows the person holds; a create is judged on its values.
      predicate: combinePredicates(
        combinePredicates(combinePredicates(combinePredicates(mandatoryAt(resource.where, table, ok.key.scope.timezone), claim.reachable ? claim.predicate : null), unlocked), held),
        holding?.kind === 'only' && action !== 'create' && action !== 'batch' ? holding.filter : null,
      ),
    };
  };

  /**
   * The rows a person holds are chosen by an address column no reader of this
   * door may see: the server decides them, and the reply still shows only the
   * entry's own columns.
   */
  const heldAs = (resource: { heldBy?: string | undefined }, guardian?: string) => (resource.heldBy === undefined && guardian === undefined ? {} : { mandatoryAs: { canReadPii: true } });

  /** Codes typed: a guess reserved before the lookup, kept for a miss, handed back when the reply has gone (`code-guesses.ts`). */
  const guesses = guessRung(limiter, admit);
  /** Whether a visitor may try the codes typed: a guess held (else answered 429). */
  const admitGuess = (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey }, typed: readonly string[], rung: WriteRung = 'code'): boolean =>
    guesses.admit(request, reply, ok.key.keyId, typed, rung);

  /** A write whose typed code missed (`unknown`, `used-up`): its guess spent. */
  const spendMiss = (request: FastifyRequest, _ok: { key: ResolvedKey }, error: unknown): void => {
    guesses.spendMiss(request, error);
  };

  /**
   * The rows a code sent with a read unlocks, as a mandatory filter: none
   * without a code (a page with no code sees nothing, never "not allowed"),
   * none for a code that misses — one spent guess — and the rows its codes
   * row links to for one that works. False when the visitor's guesses are
   * spent (answered 429).
   */
  const unlockedOnly = async (
    request: FastifyRequest,
    reply: FastifyReply,
    ok: { key: ResolvedKey },
    resource: CompiledResource,
    view: SnapshotView,
    table: ResolvedTable,
    db: Kysely<SourceDatabase>,
  ): Promise<RecordFilter | false> => {
    const none: RecordFilter = { column: table.primaryKey[0]!, op: 'is_null' };
    const typed = typedCodeOf(request);
    if (typed === null) return none;
    // What a typed code unlocks is its holder's, not everyone's: never kept by a browser or a cache (`personal`).
    personal.add(request);
    // A row opened by its own code is held against the cards' count, never the discount codes'.
    if (!guesses.admit(request, reply, ok.key.keyId, [typed], rungOf(resource))) return false;
    const keys = await unlockedKeys(db, view, resource, typed, new Date(), ok.key.scope.timezone);
    if (keys.length === 0) {
      guesses.missed(request);
      return none;
    }
    return { column: table.primaryKey[0]!, op: 'in', value: keys };
  };


  /**
   * Audit a public write.
   *
   * There is no principal to stamp — that is the whole point of this surface — so the
   * actor is the KEY, by prefix. `actorKind: 'api-key'` is the closest true
   * member of a closed vocabulary; widening that enum is a migration and this
   * wave does not need one. `routes/bridge` set the precedent of auditing an
   * actor that is not a user.
   */
  const auditWrite = async (
    request: FastifyRequest,
    ok: { key: ResolvedKey; session: PublicSessionContext | null },
    action: string,
    changes: Record<string, unknown>,
    /**
     * WHICH ROW, when there is one. Without it a public write left an audit
     * entry naming the table and nothing else, so the per-record history a
     * record page shows (WS-A) had a hole exactly where an anonymous
     * caller had been — the writes an operator most wants to trace.
     */
    entity: RecordRef | null = null,
    /** Adminium's own write on the caller's asking (a row's own link made again): the system's, not the key's. */
    system = false,
  ): Promise<void> => {
    const userAgent = request.headers['user-agent'];
    await audit.append({
      actorKind: system ? 'system' : 'api-key',
      actorId: null,
      actorLabel: system ? 'system' : `public:${ok.key.keyId}`,
      category: 'data',
      action,
      connectionId: ok.key.connectionId,
      entity,
      changes: { after: { ...changes, claimed: ok.session !== null } },
      ip: request.ip,
      userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : null,
      requestId: request.id,
    });
  };

  return async (app) => {
    keepReadsWhileSaving(app);
    // Read as the routes register (an injected index too: a test's, or compose's shared with the key admin).
    classroomsUnread.log = (error) => app.log.warn({ err: error }, 'could not read the classrooms of the public keys');
    await classrooms.reload().catch(classroomsUnread.log);
    if (deps.classrooms === undefined) app.addHook('onClose', async () => classrooms.close());
    // The core backstop of the public bucket reads the same index (`plugins/core.ts`).
    if (!app.hasDecorator('classroomSeatsAt')) app.decorate('classroomSeatsAt', (ip: string) => classrooms.seatsAt(ip));
    // Doors anybody may open: hidden with the other public pages (`security/route-audience.ts`).
    tagRoutes(app, 'public');
    /*
     * The whole key is charged for work done: a request refused before it (an
     * unknown ref, a missing row, a filter or a write the scope refuses) hands
     * its place back. A 409 is a write that reached the database. Settled as
     * the reply is sent, by the status it carries: a client that has gone by
     * then is settled the same (a refusal hands back, a write that happened
     * stays charged), where `onResponse` never runs for it at all.
     */
    const settleHold = (request: FastifyRequest, status: number): void => {
      const held = keyHolds.get(request);
      if (held === undefined) return;
      keyHolds.delete(request);
      if (status >= 400 && status < 500 && status !== 409) held.giveBack();
    };
    // A guess held for a typed code is handed back once the reply has gone, unless it missed.
    app.addHook('onResponse', async (request, reply) => {
      guesses.settle(request, reply);
      // A backstop: a hold that no reply settled (`settleHold` has already run for every one that was sent).
      settleHold(request, reply.statusCode);
    });
    /*
     * A reply to a request made with a session — a signed-in person's, a
     * row's own link, a shared link — may carry that person's rows (a name,
     * an address, a phone), and so may any write's: never kept by a browser's
     * cache, a disk cache or a service worker on a shared machine. A reply
     * that says how it is kept already (a file, a picture) is left as it is;
     * an anonymous read of what everyone sees keeps its caching.
     */
    app.addHook('onSend', async (request, reply, payload) => {
      settleHold(request, reply.statusCode);
      if (!reply.hasHeader('cache-control') && (personal.has(request) || !SAFE_METHODS.has(request.method))) reply.header('cache-control', 'no-store');
      return payload;
    });
    /**
     * Somebody asked to sign in with an address nobody has, and children's sign-ins wait for it: all that still hold are
     * sent again, one for each child, the first asked first. Those that no longer hold end here, so the next asking makes
     * a person as for any address.
     */
    const sendWaiting: NonNullable<SignInLinkDeps['waiting']> = async ({ keyed, identity, view, table, address, locale, surface, now }) => {
      if (identity.resource.guardians?.adds?.login === undefined) return;
      const at = { connectionId: keyed.connectionId, tableId: table.id };
      const { db, dialect } = await manager.data(keyed.connectionId);
      const found = { db, dialect, view, table, timezone: keyed.scope.timezone };
      const name = await greetingColumn(keyed, table, identity.email);
      const nameOf = (row: Row | null) => (name === null || typeof row?.[name] !== 'string' ? null : (row[name] as string));
      const waiting = new Map<string, WaitingLogin>();
      for (const challenge of await childLoginsFor({ meta, addressSecret }, at, address, now)) {
        const login = childLoginOf({ crypto: addressCrypto, addressSecret }, challenge);
        // A copy of one read already.
        if (login !== null && waiting.has(login.child)) continue;
        const child = login === null ? null : await childOfLogin(keyed.connectionId, identity, found, login, now);
        if (login === null || child === null) {
          await challenges.consume(challenge.id, now);
          continue;
        }
        const guardian = await personByKey({ ...found, identity, value: login.guardian });
        const from = guardian?.[identity.email];
        waiting.set(login.child, { challenge, login, by: nameOf(guardian), from: typeof from === 'string' ? from : null, child: nameOf(child) });
      }
      const base = waiting.size === 0 ? null : await guestBaseOfKey({ meta, hostFor: hostForOf(app) }, keyed, surface);
      if (base === null) return;
      const inOrder = [...waiting.values()].sort((a, b) => Number(a.challenge.expiresAt) - Number(b.challenge.expiresAt));
      await sendChildLoginAgain({ meta, manager, crypto: addressCrypto, addressSecret }, { keyId: keyed.keyId, appKey: keyed.managedBy, ref: identity.ref, ...at, address, waiting: inOrder, base, surface, locale, now });
    };
    // A link's job on the shared queue, and the watch on a signed-in person's address.
    /** What a forgotten person's rows let go of (`privacy/let-go.ts`), for the delete and for the job that makes sure. */
    const letGoDeps: LetGoDeps = { meta, manager, storage: deps.storage, calendars: deps.calendars, changed: (connectionId, table) => invalidateWidgetData(app, connectionId, table) };
    if (app.hasDecorator('jobs') && !app.jobs.registry.has(LET_GO_JOB)) registerLetGoJob(app.jobs.registry, letGoDeps);
    if (app.hasDecorator('jobs')) registerSignInLinkJob(app.jobs.registry, { ...linkDeps, waiting: sendWaiting, logger: app.log, hostFor: hostForOf(app), ownAddress: deps.deskLinks?.ownAddress });
    if (deps.stats !== undefined) {
      const stats = deps.stats;
      app.addHook('onResponse', async (request, reply) => {
        const charged = chargeable.get(request);
        if (charged !== undefined) stats.record(charged.keyId, charged.ref, reply.statusCode >= 400);
      });
    }
    /*
     * A SCOPED ERROR HANDLER, and it is not optional.
     *
     * Without it any Zod rejection — `limit=500` against the 200 ceiling is the
     * easy one — falls through to the global handler in `plugins/core.ts` and
     * answers with the DASHBOARD's envelope: `VALIDATION_FAILED`, a
     * `requestId`, and a `details.issues` list naming the offending field. That
     * breaks both of this surface's contracts at once. It is prose and internal
     * structure on a wire that is supposed to carry only codes, and it is a
     * distinguishable shape, which is exactly the oracle refuses — "this field
     * exists but you sent the wrong value" is information.
     *
     * Found by probing a live instance, not by a test: every unit test built a
     * request that was already valid.
     *
     * Encapsulated to this plugin, so the dashboard's envelope is untouched.
     */
    app.setErrorHandler(async (error, request, reply) => {
      const status = typeof (error as { statusCode?: number }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
      /*
       * The CORS headers, again, because most of what lands here never reached
       * the gate: a Zod rejection fails validation before the handler runs,
       * and the core `public` bucket refuses in `onRequest`. Without them a
       * cross-origin page saw a CORS error in place of the code. The verdict
       * itself is not needed: whoever this caller is, the answer is a code.
       */
      originVerdict(request, reply);
      /*
       * A 429 here is the core `public` bucket (600 a minute per address,
       * `plugins/core.ts`) refusing in `onRequest`. It gets the gate's own
       * answer, word for word, so a caller cannot tell the two limits apart.
       * It used to fall to the 503 below, which told a caller the server was
       * down, not to slow down. `@fastify/rate-limit` has already set
       * `Retry-After` on the reply.
       *
       * Not logged, as the gate's own 429s are not: it is the limit working,
       * not a failure, and a flood would write one warn per refused request.
       * Fastify's `request completed` line still records each one at info.
       */
      if (status === 429) return fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
      // U+0000 in the path or the query: the parameter the caller sent, named back to them.
      if (error instanceof NulInRequest) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'That request is not permitted here.', { parameter: error.parameter });
      // A rating of a request not done, or one already rated, refused inside whichever write path it took: told by its reason.
      if (error instanceof DeskRatingRefused) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', { reason: error.reason });
      // Logged in full server-side; the caller gets a code and nothing else.
      request.log.warn({ err: error, url: scrubUrlForLog(request.url) }, 'public API request failed');
      const code: PublicErrorCode =
        status === 400 || status === 422 ? 'PUBLIC_QUERY_REFUSED' : 'PUBLIC_UPSTREAM_UNAVAILABLE';
      const outward = status === 400 || status === 422 ? 400 : 503;
      return reply.code(outward).send({
        error: {
          code,
          message:
            code === 'PUBLIC_QUERY_REFUSED'
              ? 'That request is not permitted here.'
              : 'The resource is unavailable.',
        },
      });
    });

    app.options('/public/config', { schema: { hide: true } }, preflight);
    app.options('/public/records/:ref', { schema: { hide: true } }, preflight);

    app.get(
      '/public/config',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          response: {
            200: publicConfigReply,
            401: publicErrorReply,
            // A staff-bound key without its staff member on this screen.
            403: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        /*
         * `publicConfigOf` is what strips the scope down to what a browser may
         * know: no physical table names, no mandatory predicate, no claim
         * column, no `sensitive` flag. The predicate in particular is an
         * authorization rule — publishing it would tell a caller exactly which
         * rows they are being kept away from.
         */
        // On a closed surface: only the entries it keeps open everywhere, and no way in (`everySurfaceConfig`).
        const config = shutOut.get(request) === 'closed' ? everySurfaceConfig(publicConfigOf(ok.key.scope)) : publicConfigOf(ok.key.scope);
        // Where this key's pictures are asked for: by the key's id, never its token (an `<img>` carries no key).
        const pictured = Object.values(config.refs).some((r) => (r.pictures ?? []).length > 0);
        // …and its product assets, the same way.
        const assets = Object.values(config.refs).some((r) => (r.assets ?? []).length > 0) ? { assets: `/api/v1/public/assets/${ok.key.keyId}` } : {};
        // The server's clock when this was answered, so a page on a device with a wrong clock asks for the venue's today — never kept.
        const now = new Date().toISOString();
        // What this key's own install takes of the legal texts: a build serving several installs sends a version only where this says so.
        const kept = await servedLegal(meta, await legalInstallOfKey(ok.key));
        const legal = kept === null ? {} : { legal: legalForRefs(kept, [...ok.key.scope.byRef.values()].filter((resource) => config.refs[resource.ref] !== undefined)) };
        // Where the app's customer side is counted: only on one of its customer surfaces, and never behind a closed one.
        const onSurface = requestSurfaces.get(request);
        const counted = onSurface !== undefined && onSurface.surface !== null && onSurface.installId !== null && shutOut.get(request) !== 'closed';
        const door = counted ? { door: appDoor(onSurface.address.split('~')[0] ?? onSurface.address) } : {};
        // The app's modules that are on, by id (plan 92 LA29): a connected build picks its menus by the install's shape.
        const parts = ok.key.managedBy === null ? undefined : partsOfOwner(await loadAppParts(meta, [ok.key.managedBy]), ok.key.managedBy, { installId: ok.key.installId ?? null, connectionId: ok.key.connectionId });
        const modules = parts?.modules === null || parts?.modules === undefined ? {} : { modules: parts.modules.defs.map((def) => def.id).filter((id) => !parts.off.has(id)) };
        /*
         * The owner's preview (LA31): a read made through the preview of a surface not open to customers yet (or of a
         * look not live yet), so the build can tell the owner apart, with where Studio keeps the legal texts. Never on a
         * customer's read: the console's address is the staff's.
         */
        const previewed = onSurface !== undefined && request.server.hasDecorator('comingSoon') && (await request.server.comingSoon.previewHolds(request, onSurface.address, onSurface.id));
        const preview = previewed ? { preview: true as const, console: { legal: `${(await storedPublicOrigin(meta)) ?? ''}/studio/legal?scope=${encodeURIComponent(onSurface.address)}` } } : {};
        void reply.header('cache-control', 'no-store');
        return reply.send({ data: pictured ? { ...config, now, pictures: `/api/v1/public/pictures/${ok.key.keyId}`, ...assets, ...legal, ...door, ...modules, ...preview } : { ...config, now, ...assets, ...legal, ...door, ...modules, ...preview } });
      },
    );

    app.get(
      '/public/records/:ref',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: publicRefParams,
          querystring: publicListQuery,
          response: {
            200: publicListShapes,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        // A search on a shopper's list is counted in its own bucket, at its own rate.
        const ok = await gate(request, reply, 'public-read', { search: typeof request.query.q === 'string' && request.query.q.length > 0 });
        if (ok === null) return reply;

        const found = await resolveResource(request, reply, ok, request.params.ref, 'read', { guardian: true, ofStaff: true });
        if (found === null) return reply;
        const { resource, view, table, db, dialect, predicate } = found;
        const single = resource.response.shape === 'single';
        // A shopper's list: its operators, its filter through another list, its count (null: an endpoint's lists as before).
        const shopper = resource.shopper ?? null;

        const q = request.query;
        // A code travels in a header: a URL is kept by every log and proxy on the way.
        if (q.code !== undefined) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', `A code is sent in the ${CODE_HEADER} header.`);

        /*
         * `q=` and `where=` are checked against the scope BEFORE the query is
         * built, so a refusal costs nothing and names nothing. `runList` also
         * bounds both — this is the outer of two gates, and the point
         * of the pair is that neither is the only one.
         */
        // Columns a ticket's holder alone reads, left empty for anyone else: never filtered, searched or sorted by either.
        const withheld = withholding(resource, ok.key.scope, ok.session, view, table, await declaredWithholds(ok.key.connectionId, resource), ok.key.purpose);
        const searchable = resource.searchable.filter((column) => !withheld.columns.has(column));
        if (q.q !== undefined && q.q.length > 0 && searchable.length === 0) {
          return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_SEARCH, { parameter: 'q' });
        }
        // A shopper searches from two characters: one letter matches nearly every row, at a full scan's cost.
        if (shopper !== null && q.q !== undefined && q.q.length > 0 && [...q.q.trim()].length < SHOPPER_SEARCH_MIN) {
          return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', `A search is at least ${String(SHOPPER_SEARCH_MIN)} characters.`, { parameter: 'q' });
        }
        // Deep pages are read by cursor: an offset sorts and skips every row before it, on every request.
        if (shopper !== null && q.offset !== undefined && q.offset > SHOPPER_OFFSET_MOST) {
          return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', `An offset is at most ${String(SHOPPER_OFFSET_MOST)}: page further by cursor.`, { parameter: 'offset' });
        }
        let where: string | undefined;
        if (q.where !== undefined) {
          try {
            const parsed = parseWhereParam(q.where);
            const named = collectFilterColumns(parsed);
            const outside = named.filter((c) => !resource.filterable.has(c) || withheld.columns.has(c));
            // A shopper's filter asks each column only what it takes, ANDed: no `or`, no pattern, a short `in`.
            if (outside.length > 0 || (shopper !== null && !shopperAsks(parsed, shopper.ops))) {
              return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_WHERE, { parameter: 'where' });
            }
            where = q.where;
          } catch {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_WHERE, { parameter: 'where' });
          }
        }
        /*
         * A filter through another list's rows: ONE EXISTS on that list's
         * table, under its own fixed filters, asking only what the list names.
         */
        let through: ((outer: string) => Expression<SqlBool>) | undefined;
        if (q.via !== undefined) {
          const via = shopper?.via ?? null;
          const other = via === null ? undefined : ok.key.scope.byRef.get(via.ref);
          let asked: RecordFilter | null = null;
          try {
            asked = parseWhereParam(q.via);
          } catch {
            asked = null;
          }
          if (via === null || other === undefined || other.ofStaff === true || asked === null || !shopperAsks(asked, via.ops)) {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_WHERE, { parameter: 'via' });
          }
          let otherTable: ResolvedTable;
          try {
            otherTable = view.table(other.table);
          } catch {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_WHERE, { parameter: 'via' });
          }
          through = throughCondition({ db, dialect, view, table, through: otherTable, on: via.on, fixed: mandatoryAt(other.where, otherTable, ok.key.scope.timezone), asked });
        }
        if (q.order !== undefined) {
          const named = q.order
            .split(',')
            .map((part) => (part.split('.')[0] ?? '').trim())
            .filter((c) => c.length > 0);
          const outside = named.filter((c) => !resource.orderable.has(c) || withheld.columns.has(c));
          if (outside.length > 0) {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', REFUSED_ORDER, { parameter: 'order' });
          }
        }
        // The endpoint's own order by a withheld column is left for the key's: an order says what the column holds.
        const defaultOrder =
          resource.defaultOrder !== null && resource.defaultOrder.split(',').some((part) => withheld.columns.has((part.split('.')[0] ?? '').trim())) ? null : resource.defaultOrder;

        const result = await runList({
          // A child's rows through its parent chain; any other resource reads as it always has.
          db: readerFor({ db, dialect, view }, table, found.visibility),
          view,
          table,
          params: {
            ...(where === undefined ? {} : { where }),
            ...(q.q === undefined ? {} : { q: q.q }),
            // The caller's order, else the endpoint's. The default needs no
            // `orderable` entry: it is the server's choice, and the compiler
            // already refused one that sorts by a column the ref hides.
            ...(q.order !== undefined
              ? { order: q.order }
              : defaultOrder === null
                ? {}
                : { order: defaultOrder }),
            // `defaultLimit` is `limit` for a scope that states none, so a
            // scope written before 54 pages exactly as it did. A `single`
            // endpoint reads two rows: one is the answer, two is a refusal.
            limit: single ? 2 : Math.min(q.limit ?? resource.defaultLimit, resource.limit),
            ...(q.offset === undefined ? {} : { offset: q.offset }),
            ...(q.cursor === undefined ? {} : { cursor: q.cursor }),
            count: 'none',
          },
          ...(through === undefined ? {} : { through }),
          // A shopper's list that counts: its first page says how many rows it holds, to a thousand.
          ...(shopper?.count === true && !single ? { countCap: SHOPPER_COUNT_MOST } : {}),
          // Anonymous callers never see PII-masked columns, whatever the scope
          // says: masking is a second line and the allow-list is the boundary.
          // A person who proved their mailbox reads their OWN row as it is.
          canReadPii: readsOwnPii(ok.key.scope, resource, ok.session, table, view),
          dialect,
          // Scope predicate AND session predicate, both mandatory, neither
          // removable by any combination of query parameters.
          ...(predicate === null ? {} : { mandatory: predicate }),
          // A guardian's rows are the student's own: decided as the student's are, shown without the personal columns (`withholding`).
          ...heldAs(resource, ok.session?.guardian),
          exposeColumns: withheld.expose,
          searchColumns: searchable,
        });

        await touchKey(ok.key.keyId);
        // Rows a membership opened, read: its first access (a recorded plan's withdrawal ends there, with consent).
        await firstAccessOf(meta, found.gave, result.data.length, Date.now());
        // The rows a rule's linked conditions read (a ticket's order), for this page.
        await withheld.prepare(db, result.data);
        // Instants a caller elsewhere can read (SQLite keeps the server's wall clock).
        result.data = result.data.map((row) => wallTimesAsInstants(withheld.apply(row), table.columns, dialect));
        /*
         * THE RESPONSE SHAPE — the list route only. `wrapped`
         * is what every published client reads. `array` is the bare rows, the
         * next cursor moved to a header. `single` is exactly one row: none is
         * the ref's one 404, and more than one is a refusal rather than the
         * first of several — a "single" endpoint whose filter matches two rows
         * is a definition the operator must fix, not a coin toss.
         */
        if (single) {
          if (result.data.length === 0) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
          if (result.data.length > 1) {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'This endpoint answers one row, and more than one matched.');
          }
          return reply.send(result.data[0] as Row);
        }
        if (resource.response.shape === 'array') {
          const next = result.cursor?.next ?? null;
          if (next !== null) reply.header('X-Next-Cursor', next);
          return reply.send(result.data);
        }
        return reply.send(result);
      },
    );

    app.options('/public/records/:ref/:id', { schema: { hide: true } }, preflight);
    app.options('/public/availability/:ref', { schema: { hide: true } }, preflight);

    /*
     * ONE ROW BY KEY. `GET` grants it together with the list, and it
     * is built ON the list rather than beside it: `runList` with the key as one
     * more mandatory condition and a page of one. So the projection, the PII
     * masking, the scope predicate and the claim are the list's by
     * construction — a second projection written here would be the one that
     * drifts, and the PK of a resource that does not expose it would be the
     * first thing it leaked.
     *
     * Unknown ref, no `read`, an unparseable id, a row outside the predicate or
     * the claim, and no such row are one 404 — indistinguishable, so a caller
     * fishing for what exists learns nothing from the difference.
     */
    /*
     * Free or full, per slot of a day, for a party — the booking page's one
     * question. Computed from the table's booking limit, with the same sum
     * the write path adds up; no row, name or count is in the answer. A
     * claimed guest's own booking is not counted against them.
     */
    app.get(
      '/public/availability/:ref',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: publicRefParams,
          querystring: publicAvailabilityQuery,
          response: {
            200: publicAvailabilityReply,
            400: publicErrorReply,
            401: publicErrorReply,
            // A staff-bound key without its staff member, a switched-off side.
            403: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read', { kind: 'availability' });
        if (found === null) return reply;
        const query = request.query;
        const target = {
          connectionId: ok.key.connectionId,
          table: found.table,
          db: found.db,
          dialect: found.dialect,
          timezone: ok.key.scope.timezone,
          origin: 'public' as const,
        };
        // An entry an add-on answers in its own stock words: asked before any limit of the table.
        if (found.resource.words !== undefined) {
          const answer = await answerWords({
            query,
            connectionId: ok.key.connectionId,
            words: found.resource.words,
            app: ok.key.managedBy,
            signedIn: ok.session !== null,
            family: familyAsk({ db: found.db as never, view: found.view, dialect: found.dialect }, ok.key.scope, ok.session),
            byRef: ok.key.scope.byRef,
            timezone: ok.key.scope.timezone,
            view: found.view,
            table: found.table,
            db: found.db,
            dialect: found.dialect,
            now: new Date(),
            ledgers: deps.ledgers,
            cache: wordsCache,
            rollupsOf: (table) => tableRulesFor({ view: found.view, table })?.rollupsInto ?? [],
            log: request.log,
          });
          if (!answer.ok) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', answer.message);
          return reply.send({ data: answer.data });
        }
        const rule = found.table.table.capacity;
        if (rule !== undefined) {
          if (beyondReleasedSlot(query)) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'That request is not permitted here.');
          if (query.date === undefined || query.party === undefined || query.kind !== undefined || query.from !== undefined) {
            return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'Ask for one date and the party.');
          }
          // The booking this guest has claimed, when it is in the same table.
          let own: Row | null = null;
          const grant = ok.session?.grant;
          if (grant !== undefined && ok.key.scope.byRef.get(grant.ref)?.table === found.table.id) {
            own =
              ((await found.db
                .selectFrom(found.table.id)
                .selectAll()
                .where((eb) => eb(found.db.dynamic.ref(grant.column), '=', grant.value))
                .executeTakeFirst()) as Row | undefined) ?? null;
          }
          const slots = await slotAvailability(rule, target, query.date, query.party, own);
          return reply.send({ data: slots });
        }

        // A limit of any other kind (or shape): each asked as its kind asks it.
        if (found.table.table.capacityRules !== undefined) {
          // A code goes in a header. A row it unlocks is listed with it; a code that unlocks nothing is a guess spent.
          if (query.code !== undefined) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', `A code is sent in the ${CODE_HEADER} header.`);
          const typed = typedCodeOf(request);
          let tried = false;
          let unlockedAny = false;
          // A guess is held only when a read shown with a code is asked: plain availability costs none.
          const held: { spent: RateDecision | null } = { spent: null };
          const unlocked =
            typed === null
              ? undefined
              : async (reader: CompiledResource): Promise<unknown[]> => {
                  held.spent ??= guesses.reserve(request, ok.key.keyId, [typed], rungOf(reader));
                  if (held.spent !== null) throw new GuessesSpent();
                  tried = true;
                  const keys = await unlockedKeys(found.db, found.view, reader, typed, new Date(), ok.key.scope.timezone);
                  if (keys.length > 0) unlockedAny = true;
                  return keys;
                };
          const asked = answerCapacity({
            ...(unlocked === undefined ? {} : { unlocked }),
            query,
            resource: found.resource,
            byRef: ok.key.scope.byRef,
            timezone: ok.key.scope.timezone,
            view: found.view,
            table: found.table,
            db: found.db,
            dialect: found.dialect,
            target: { ...target, view: found.view },
            own: (table, id) => claimedRowKey(ok, found.db, table, id),
            now: new Date(),
            signedIn: ok.session !== null,
            family: familyAsk({ db: found.db as never, view: found.view, dialect: found.dialect }, ok.key.scope, ok.session),
          });
          const answer = await asked.catch((error: unknown) => {
            if (error instanceof GuessesSpent) return null;
            throw error;
          });
          if (answer === null) {
            admit(reply, held.spent!);
            return reply;
          }
          if (tried && !unlockedAny) guesses.missed(request);
          if (!answer.ok) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', answer.message);
          return reply.send(answer.body as never);
        }

        /*
         * BOOKING PEOPLE: a kind of visit, one person or anyone, one day or a
         * strip. The asker's own visit, when they are moving it, is left out
         * — but only a row their session can read: `exclude` is looked up
         * through the claim, so it cannot be used to probe another's visit.
         */
        const booking = found.table.table.booking;
        if (booking === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const oneDay = query.date !== undefined;
        if (
          query.party !== undefined ||
          query.kind === undefined ||
          oneDay === (query.from !== undefined) ||
          (query.from !== undefined) !== (query.days !== undefined)
        ) {
          return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'Ask for a kind, and one date or a from date with a number of days.');
        }
        const input = {
          kind: query.kind,
          resource: query.resource ?? 'any',
          isPublic: true,
          excludePk: query.exclude === undefined ? null : await claimedRowKey(ok, found.db, found.table, query.exclude),
          now: new Date(),
        };
        const minutes = await kindMinutes(booking, target, query.kind);
        if (oneDay) {
          const slots = minutes === null ? [] : (await bookingSlots(booking, target, query.date!, minutes, input)).slots;
          return reply.send({ data: slots });
        }
        const days =
          minutes === null
            ? Array.from({ length: query.days! }, (_, i) => ({ date: addCalendarDays(query.from!, i), open: 0, state: 'closed' as const }))
            : await bookingDays(booking, target, query.from!, query.days!, minutes, input);
        return reply.send({ data: days });
      },
    );

    app.get(
      '/public/records/:ref/:id',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: publicRecordParams,
          response: {
            200: publicRecordReply,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read', { guardian: true, ofStaff: true });
        if (found === null) return reply;

        let pk;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }
        const byKey: RecordFilter[] = Object.entries(pk).map(
          ([column, value]) => ({ column, op: 'eq', value }) as RecordFilter,
        );
        const keyFilter: RecordFilter = byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey };
        const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);

        const result = await runList({
          db: readerFor(found, found.table, found.visibility),
          view: found.view,
          table: found.table,
          params: { limit: 1, count: 'none' },
          canReadPii: readsOwnPii(ok.key.scope, found.resource, ok.session, found.table, found.view),
          dialect: found.dialect,
          // Never null: the key condition is always there.
          mandatory: combinePredicates(found.predicate, keyFilter) ?? keyFilter,
          ...heldAs(found.resource, ok.session?.guardian),
          exposeColumns: withheld.expose,
          searchColumns: found.resource.searchable,
        });
        const row = result.data[0];
        if (row === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');

        await touchKey(ok.key.keyId);
        await firstAccessOf(meta, found.gave, 1, Date.now());
        countRowView(request, request.params.id, found.resource, found.table.id, ok);
        await withheld.prepare(found.db, [row]);
        // An order whose price an add-on lowers says which reductions it took, as its save said: read off the rows kept for it.
        return reply.send({ data: wallTimesAsInstants(withheld.apply(row), found.table.columns, found.dialect), ...(await storedAs(request, found, pk)) });
      },
    );

    /* ------------------------------------------------------------ payments */

    /*
     * Whether the key's app takes payments online right now: switched on by
     * someone who manages payments, a service live, the pay address reachable.
     * Nothing else is told: the app shows "Pay now" only when it is true, and
     * reads exactly as before when it is not.
     */
    // A browser on another origin asks first, as for every public path.
    app.options('/public/payments/available', { schema: { hide: true } }, preflight);
    app.options('/public/payments/start', { schema: { hide: true } }, preflight);
    app.options('/public/payments/state', { schema: { hide: true } }, preflight);
    app.get(
      '/public/payments/available',
      { config: { rateLimitBucket: 'public' }, schema: { response: { 200: publicPayAvailableReply, 401: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        // A signed-in person's answer may be a rehearsal's, theirs alone: never kept by a browser or a cache.
        if (request.session != null) personal.add(request);
        const online = deps.pay !== undefined && ok.key.managedBy !== null ? (await deps.pay.available(ok.key.connectionId, ok.key.managedBy)).online : false;
        await touchKey(ok.key.keyId);
        if (online || deps.pay === undefined || ok.key.managedBy === null) return reply.send({ data: { online } });
        // Someone who manages payments rehearsing the app's checkout: "Pay now" in test mode, for them alone.
        if ((await rehearsing(request)) !== null && (await deps.pay.hasPayables(ok.key.connectionId, ok.key.managedBy))) return reply.send({ data: { online: true, test: true } });
        return reply.send({ data: { online } });
      },
    );

    /*
     * The pay link of one record the caller can already read: read first
     * through the record's own entry, with the same check and the same 404 as a
     * public read of it, so "not yours" and "not payable" look alike. A proof is
     * owed. The amount is the record's, read again; the record's current live
     * link is reused while it opens.
     */
    app.post(
      '/public/payments/start',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          body: publicPayStartBody,
          response: { 200: publicPayStartReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write', { proof: 'pay-start' });
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.body.ref, 'read');
        if (found === null) return reply;
        let pk;
        try {
          pk = parseRecordId(found.table, request.body.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }
        const byKey: RecordFilter[] = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
        const keyFilter: RecordFilter = byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey };
        const result = await runList({
          db: readerFor(found, found.table, found.visibility),
          view: found.view,
          table: found.table,
          params: { limit: 1, count: 'none' },
          canReadPii: false,
          dialect: found.dialect,
          mandatory: combinePredicates(found.predicate, keyFilter) ?? keyFilter,
          ...heldAs(found.resource),
          // Whether the row is there for this caller, and nothing of it: its key alone.
          exposeColumns: [...found.table.primaryKey],
          searchColumns: found.resource.searchable,
        });
        if (result.data[0] === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        const buyer = await buyerRefused(ok);
        if (buyer !== null) return fail(reply, 403, 'PUBLIC_BUYER_REFUSED', buyer.message, { reason: buyer.reason });
        if (deps.pay === undefined || ok.key.managedBy === null) return fail(reply, 409, 'PUBLIC_PAY_REFUSED', 'This record cannot be paid online now.', { reason: 'off' });
        const entity = { connectionId: ok.key.connectionId, table: found.table.id, pk, label: request.body.id };
        // A rehearsal's order: a test link on this address. A real order is never paid in test mode.
        const by = await rehearsing(request);
        const sample = by !== null && (await isSampleRow(meta, { connectionId: ok.key.connectionId, db: found.db, dialect: found.dialect, table: found.table }, pk));
        // A real start is counted by its address and for the install (`card-testing.ts`): one too many waits.
        if (!sample && deps.cardTesting !== undefined && !(await deps.cardTesting.countStart(startAddressOf(deps.env.ADMINIUM_SECRET, request.ip)))) {
          return fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
        }
        const started = sample ? await deps.pay.startTest(entity, ok.key.managedBy, originOf(request), by!, framedStart(request)) : await deps.pay.start(entity, ok.key.managedBy, framedStart(request));
        await touchKey(ok.key.keyId);
        if (!started.ok) return fail(reply, 409, 'PUBLIC_PAY_REFUSED', 'This record cannot be paid online now.', { reason: started.reason });
        return reply.send({ data: { payUrl: started.payUrl } });
      },
    );

    /*
     * How the newest online payment of one record the caller can already read
     * stands, for the customer who comes back from the pay page: read through
     * the record's own entry first, as a start is, with the same 404 for a row
     * that is not the caller's. One word and nothing else: no amount, no
     * service, no id, nothing of the customer. Never kept by a browser or a
     * cache: it changes as the bank answers.
     */
    app.get(
      '/public/payments/state',
      {
        config: { rateLimitBucket: 'public' },
        schema: { querystring: publicPayStateQuery, response: { 200: publicPayStateReply, 401: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        personal.add(request);
        const found = await resolveResource(request, reply, ok, request.query.ref, 'read');
        if (found === null) return reply;
        let pk;
        try {
          pk = parseRecordId(found.table, request.query.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }
        const byKey: RecordFilter[] = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
        const keyFilter: RecordFilter = byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey };
        const result = await runList({
          db: readerFor(found, found.table, found.visibility),
          view: found.view,
          table: found.table,
          params: { limit: 1, count: 'none' },
          canReadPii: false,
          dialect: found.dialect,
          mandatory: combinePredicates(found.predicate, keyFilter) ?? keyFilter,
          ...heldAs(found.resource),
          // Whether the row is there for this caller, and nothing of it: its key alone.
          exposeColumns: [...found.table.primaryKey],
          searchColumns: found.resource.searchable,
        });
        const row = result.data[0];
        if (row === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        await touchKey(ok.key.keyId);
        if (deps.pay === undefined || ok.key.managedBy === null) return reply.send({ data: { state: 'none' as const } });
        // The row's own spelling of its key, as its payments are counted under.
        const own = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column] ?? pk[column]]));
        const answer = await deps.pay.state({ connectionId: ok.key.connectionId, table: found.table.id, pk: own, label: request.query.id }, ok.key.managedBy);
        return reply.send({ data: answer });
      },
    );

    /* --------------------------------------------------------------- writes */

    /** A person a public create made by address, heard of as any public create is (after its write committed). */
    const announcePerson = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      of: ResolvedTable,
      row: Row,
      identityRef: string,
    ): Promise<void> => {
      const pk = Object.fromEntries(of.primaryKey.map((c) => [c, row[c]]));
      const entity: RecordRef = { connectionId: ok.key.connectionId, table: of.id, pk, label: pkLabel(of, pk) };
      await auditWrite(request, ok, 'public.record.create', { ref: identityRef, table: of.id, person: true }, entity);
      invalidateWidgetData(app, ok.key.connectionId, of.id);
      publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, { connectionId: ok.key.connectionId, table: of, action: 'create', pk, row });
      await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: of, action: 'create', entity, before: null, after: row, origin: 'public' });
    };

    /**
     * The key that opens a row by its own link (`shareLink.key`), resolved: what
     * a session on it carries. The app's own key of that purpose — or, for an
     * add-on's entry riding the app's key (`shareLink.addOn`), the add-on's
     * own link key on this database.
     */
    const ownLinkKeyOf = async (
      ok: { key: ResolvedKey },
      view: SnapshotView,
      table: ResolvedTable,
      shareLink: { column: string; key: string; addOn?: string | undefined },
    ): Promise<{ keyId: string; ref: string; column: string; own: boolean; address?: readonly string[] | undefined } | null> => {
      if (ok.key.managedBy === null) return null;
      const owner = shareLink.addOn ?? ok.key.managedBy;
      const stored = await keys.newestLiveByAppAndConnection(owner, 'customer', ok.key.connectionId, Date.now(), shareLink.key);
      if (stored === null || stored.managedBy !== owner || stored.tokenEncrypted === null || keyStaffBinding(stored) !== null) return null;
      const linkKey = await resolver.resolve(openPublishableKey(addressCrypto, stored.tokenEncrypted));
      const claim = linkKey === null ? null : tokenClaimOf(linkKey.scope);
      const opener = claim === null ? undefined : linkKey!.scope.byRef.get(claim.ref);
      if (linkKey === null || claim === null || opener?.claim?.column === undefined || claim.column !== shareLink.column) return null;
      if (sourceTable(view, opener.table)?.id !== table.id) return null;
      return { keyId: linkKey.keyId, ref: claim.ref, column: opener.claim.column, own: linkKey.scope.claim?.own === true, ...(claim.address === undefined ? {} : { address: claim.address }) };
    };

    /** What a session opened on a row by its own link carries: the row's key, and the hash of the code it opens by. */
    const ownLinkSession = (linkKey: { ref: string; column: string; address?: readonly string[] | undefined }, ok: { key: ResolvedKey }, table: ResolvedTable, row: Row, codeColumn: string) => ({
      grants: JSON.stringify({
        ref: linkKey.ref,
        column: linkKey.column,
        value: row[linkKey.column],
        token: hashToken(normaliseToken(table, codeColumn, String(row[codeColumn]))),
        ...(linkKey.address === undefined ? {} : { addresses: addressesOf(row, linkKey.address, grantAddress) }),
      }),
      subject: subjectOf(ok.key.connectionId, table.id, linkKey.column, row[linkKey.column]),
    });

    /** The person rehearsing their app's checkout on this request (`payments/rehearsal.ts`), or null. */
    const rehearsing = (request: FastifyRequest): Promise<string | null> =>
      rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) });
    const originOf = (request: FastifyRequest): string => `${request.protocol}://${request.host}`;
    /** Whether this start came from a frame on the owner's website: its pay tab then ends with "you can close this tab". */
    const framedStart = (request: FastifyRequest): boolean => request.headers['x-adminium-framed'] === '1';

    /**
     * A row a rehearsal made through a public door, entered as sample data from the start: "Remove sample data" takes it
     * with the rest, and being a sample row it is entered before anything hears of it. Whether it could be.
     */
    const enterRehearsed = async (request: FastifyRequest, ok: { key: ResolvedKey }, target: RehearsalTarget, pk: Row, rehearsedBy: string | null): Promise<boolean> => {
      if (rehearsedBy === null || deps.rehearsal === undefined || ok.key.managedBy === null) return false;
      return stampRehearsalRow({ meta, ledgerFor: deps.rehearsal.ledgerFor }, target, pk, ok.key.managedBy, Date.now(), rehearsedBy).catch((error: unknown) => {
        request.log.warn({ err: error }, 'rehearsal: a row could not be entered as sample data');
        return false;
      });
    };

    /**
     * The new row's pay link, on an entry that says `pay`, when its app takes
     * payments online now (`payments/public-pay.ts`); null otherwise, and the
     * app shows its other ways. Never fails the create: the row is made.
     */
    const payUrlOf = async (request: FastifyRequest, ok: { key: ResolvedKey }, table: ResolvedTable, row: Row, wanted: boolean, rehearsedBy: string | null): Promise<string | null> => {
      if (!wanted || deps.pay === undefined || ok.key.managedBy === null || table.primaryKey.length !== 1) return null;
      const pk = { [table.primaryKey[0]!]: row[table.primaryKey[0]!] };
      const entity = { connectionId: ok.key.connectionId, table: table.id, pk, label: String(row[table.primaryKey[0]!]) };
      // A real start is counted as the start call is: one too many answers no link (the row is made all the same).
      if (rehearsedBy === null && deps.cardTesting !== undefined && !(await deps.cardTesting.countStart(startAddressOf(deps.env.ADMINIUM_SECRET, request.ip)))) return null;
      // A rehearsal's order (a sample row from the start): a test link on the address the person is on.
      const started = await (rehearsedBy !== null ? deps.pay.startTest(entity, ok.key.managedBy, originOf(request), rehearsedBy, framedStart(request)) : deps.pay.start(entity, ok.key.managedBy, framedStart(request))).catch((error: unknown) => {
        request.log.warn({ err: error, table: table.id }, 'public create: the pay link could not be made');
        return null;
      });
      return started?.ok === true ? started.payUrl : null;
    };

    /**
     * The new row's own link: its code, the key that opens it, and a session
     * already open on it through that key — the same credential the code is,
     * handed to the page that made the row so its confirmation needs no
     * claim. A page that sent its session along (`replaces`) gets that same
     * session back, now on the new row. Null when the row has no code.
     */
    const ownLinkOf = async (
      ok: { key: ResolvedKey },
      view: SnapshotView,
      table: ResolvedTable,
      row: Row,
      shareLink: { column: string; key: string; addOn?: string | undefined },
      carried: { token: string; expiresAt: number } | null,
      surface: string | undefined,
    ): Promise<{ key: string; token: string; session?: string; expiresAt?: number } | null> => {
      const token = row[shareLink.column];
      if (typeof token !== 'string' || token === '') return null;
      const answer = { key: shareLink.key, token };
      if (carried !== null) return { ...answer, session: carried.token, expiresAt: carried.expiresAt };
      const linkKey = await ownLinkKeyOf(ok, view, table, shareLink);
      if (linkKey === null) return answer;
      const now = Date.now();
      const minted = generatePublicSessionToken();
      const expiresAt = now + CLAIM_SESSION_TTL_MS;
      await sessions.create(
        { keyId: linkKey.keyId, tokenHash: minted.tokenHash, expiresAt, kind: 'token', ...(linkKey.own ? { level: 'verified' } : {}), ...ownLinkSession(linkKey, ok, table, row, shareLink.column), surface },
        now,
      );
      return { ...answer, session: minted.token, expiresAt };
    };

    /**
     * A CREATE WITH ITS CHILD ROWS — or a quote of one (`dry`). Every entry
     * that declares child rows, a dry run, a price check or a retry key comes
     * through here, with rows below it or none: one path, so a quote and a
     * save work out the same figures and refuse alike. The write is the write
     * service's (`writes.createTree`); what is checked inside it that a single
     * create does not check is `public-api/tree-checks.ts`.
     */
    const treeWrite = async (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      found: NonNullable<Awaited<ReturnType<typeof resolveResource>>>,
      mode: 'save' | 'dry',
      body: { values: Record<string, unknown>; children?: PublicTreeChildren | undefined; expect?: { total: string } | undefined; replaces?: string | undefined },
    ): Promise<FastifyReply> => {
      const { resource, view, table, dialect } = found;
      const ref = (request.params as { ref: string }).ref;
      const dry = mode === 'dry';
      /*
       * Switched off since the page opened: a retry of a create that went
       * through replays it (below); anything else — a quote, a write with no
       * retry key — is refused before anything is read.
       */
      const switchedOff = () => fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
      if (found.switchedOff && (dry || (resource.clientKey ?? null) === null || blankValue(body.values[resource.clientKey!]))) return switchedOff();
      // A key no create was made under: nothing to replay, so the switch answers before anything else is judged.
      if (found.switchedOff) {
        const sent = body.values[resource.clientKey!];
        if (typeof sent !== 'string' || !CLIENT_KEY_FORMAT.test(sent)) return switchedOff();
        const made = await found.db
          .selectFrom(found.table.id)
          .select(sql<number>`1`.as('one'))
          .where(found.db.dynamic.ref(resource.clientKey!), '=', clientKeyHash(clientKeySecretBytes, ok.key.connectionId, found.table.id, sent) as never)
          .limit(1)
          .executeTakeFirst();
        if (made === undefined) return switchedOff();
      }
      // When this write began: a hold it lets go ends here, before anything of it is counted.
      const begun = new Date();
      const lists = resource.children ?? new Map<string, ScopeChild>();
      const refused = (params?: Record<string, unknown>) => fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', params);
      // The request's lists against the entry's, before anything is read.
      const shape = treeShape(lists, body.children);
      if (shape !== null) return refused({ ...shape });
      // A price check goes with a save: a quote shows the figures and checks none, refused as a change's quote is.
      if (body.expect !== undefined && ((resource.expect ?? null) === null || mode === 'dry')) return refused();

      /** A child list's entry by its place (`['order_items', 3]` or deeper); undefined for the root. */
      const entryAt = (at: TreePath): Omit<ScopeChild, 'children'> & { children?: ScopeChild['children'] } | undefined => {
        const first = typeof at[0] === 'string' ? lists.get(at[0]) : undefined;
        if (at.length <= 2 || first === undefined) return first;
        return typeof at[2] === 'string' ? first.children?.[at[2]] : undefined;
      };
      const tableOf = (name: string): ResolvedTable | null => {
        try {
          return view.table(name);
        } catch {
          return null;
        }
      };
      const target = (of: ResolvedTable): WriteTarget => ({
        connectionId: ok.key.connectionId,
        view,
        table: of,
        db: found.db,
        dialect,
        // The venue's clock is the key's scope's, as for every public date.
        timezone: ok.key.scope.timezone,
      });
      /** What the guest wrote of each row (its references are theirs to answer for), and what a quote filled in. */
      const sent = new Map<string, ReadonlySet<string>>();
      const filledIn = new Map<string, ReadonlySet<string>>();
      const place = (at: TreePath) => at.join('\u0000');

      // The root: the columns the guest may write, the entry's defaults, the claim.
      const values = prepareValues(resource, body.values, ok.session, 'create', dialect, table.columns, found.provedAddress);
      if (values === null) return refused();
      // On an entry open only to holders, the row made is one of theirs (a class their plan covers).
      if (found.holding !== null && !holdingRow(found.holding, values)) return fail(reply, 403, 'PUBLIC_NOT_HOLDING', 'This is open to members only.');
      sent.set('', new Set(Object.keys(body.values)));
      /*
       * A person found by the address typed: that address first, the same for
       * every address, before anything is read. A guest already signed in is
       * their own person (linked by the claim, as always), and the row carries
       * the address and details their account keeps.
       */
      const finder = resource.findOrCreate ?? null;
      let people: PersonTable | null = null;
      let signedInPerson = false;
      if (finder !== null) {
        people = await personTableOf(meta, view, ok.key.scope, ok.key.connectionId, finder.identityRef);
        if (people === null) {
          request.log.warn({ ref, identity: finder.identityRef }, 'a create finds its person through an identity that does not sign in by link');
          return refused();
        }
        signedInPerson = ok.session !== null && resource.claim?.ref === ok.session.grant.ref && values[finder.link] !== undefined && values[finder.link] !== null;
        if (signedInPerson) {
          const own = await claimedRowOf(ok);
          if (own !== null) signedInValues(finder, people, values, own);
        } else if (!plausibleAddress(values[finder.email]) && (!dry || !blankValue(values[finder.email]))) {
          // A quote may come before the address is typed; one that sends it is held to its form as the save is.
          return refused({ column: finder.email, reason: 'format' });
        }
      }
      if (dry) {
        const shown = quotePlaceholders(view, table, resource.writable, resource.requires ?? [], values, resource.writableValues);
        Object.assign(values, shown);
        filledIn.set('', new Set([...Object.keys(shown), ...placeheldTexts(view, table, Object.keys(shown))]));
      }
      const missing = unfilled(resource, values);
      if (missing !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A value this write needs is missing.', { column: missing });
      // (Not of a quote: a page asks a price before every choice is made, and a quote keeps nothing.)
      const choice = dry ? undefined : choicesLeft(resource, table, values)[0];
      if (choice !== undefined) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', CHOICE_NEEDED, { column: choice, reason: 'choice-needed' });
      // The retry key: kept only as a keyed hash; a quote carries none (an uncommitted one would hold the real save back).
      const keyColumn = resource.clientKey ?? null;
      let retryKey: string | null = null;
      if (keyColumn !== null && values[keyColumn] !== undefined && values[keyColumn] !== null) {
        const key = values[keyColumn];
        if (dry) delete values[keyColumn];
        else {
          if (typeof key !== 'string' || !CLIENT_KEY_FORMAT.test(key)) return refused({ column: keyColumn, reason: 'format' });
          retryKey = clientKeyHash(clientKeySecretBytes, ok.key.connectionId, table.id, key);
          values[keyColumn] = retryKey;
        }
      }

      // The rows below it, level by level, as their entries let a guest write them.
      const childCounts: Record<string, number> = {};
      const nodesOf = (
        declared: Readonly<Record<string, Omit<ScopeChild, 'children'> & { children?: ScopeChild['children'] }>>,
        sentLists: PublicTreeChildren | Record<string, { values: Record<string, unknown> }[]>,
        parentTable: ResolvedTable,
        prefix: TreePath,
      ): TreeNode[] | Record<string, unknown> => {
        const nodes: TreeNode[] = [];
        for (const [name, rows] of Object.entries(sentLists)) {
          const child = declared[name]!;
          const childTable = tableOf(child.table);
          if (childTable === null) return { child: name };
          const link = foreignKeyOf(view, childTable.id, child.via);
          for (const [index, row] of rows.entries()) {
            const at = [...prefix, name, index];
            const where = { child: name, index, path: at };
            const own = childValues(child, row.values, dialect, childTable.columns);
            if (own === null || codedSessionNamed(ok.key.scope, child.table, own)) return where;
            sent.set(place(at), new Set(Object.keys(row.values)));
            if (dry) {
              const shown = quotePlaceholders(view, childTable, child.writable, child.requires ?? [], own, child.writableValues);
              Object.assign(own, shown);
              filledIn.set(place(at), new Set([...Object.keys(shown), ...placeheldTexts(view, childTable, Object.keys(shown))]));
            }
            const need = (child.requires ?? []).find((column) => own[column] === null || own[column] === undefined || (typeof own[column] === 'string' && own[column].trim() === ''));
            if (need !== undefined) return { ...where, column: need, reason: 'required' };
            const choice = dry ? undefined : choicesLeft(child, childTable, own)[0];
            if (choice !== undefined) return { ...where, column: choice, reason: 'choice-needed' };
            // Text a guest types that reaches a kitchen screen or someone's inbox: plain, no links.
            const unplain = (child.plainText ?? []).find((entry) => !linkFreeText(own[plainColumn(entry)], plainRule(entry)));
            if (unplain !== undefined) return { ...where, column: plainColumn(unplain) };
            const grandchildren = (row as { children?: Record<string, { values: Record<string, unknown> }[]> }).children;
            const below = grandchildren === undefined ? [] : nodesOf(child.children ?? {}, grandchildren, childTable, at);
            if (!Array.isArray(below)) return below;
            childCounts[name] = (childCounts[name] ?? 0) + 1;
            nodes.push({
              name,
              target: target(childTable),
              values: own,
              via: { column: child.via, parentKey: link?.key ?? parentTable.primaryKey[0]! },
              position: child.position,
              at,
              children: below,
              lists: Object.keys(child.children ?? {}),
            });
          }
        }
        return nodes;
      };
      const level1 = nodesOf(Object.fromEntries(lists), body.children ?? {}, table, []);
      if (!Array.isArray(level1)) return refused(level1);
      const root: TreeNode = { name: ref, target: target(table), values, at: [], children: level1, lists: [...lists.keys()] };
      // A code typed anywhere in it is a guess, a quote's too: a visitor whose guesses are spent is told so first.
      const typedCodes = treeTypesCode(root);
      const guessing = typedCodes.length > 0;
      if (guessing && !admitGuess(request, reply, ok, typedCodes, treeRung(root))) return reply;

      // A name that is only a name, signed in or not: one an account fills in is printed as the typed one would be.
      const caps = resource.anonymous;
      if (caps !== null) {
        const column = notPlain(caps, values);
        if (column !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { column });
      }

      // Whether this caller's read of the row would show its personal data (a reply never shows more).
      const unmasked = readsOwnPii(ok.key.scope, resource, ok.session, table, view);
      /** Each row as a reply shows it: the entry's columns — a quote's without keys, numbers, codes or what it filled in. */
      const project = (at: TreePath, of: ResolvedTable, record: Row): Record<string, unknown> => {
        const entry = entryAt(at);
        const columns = at.length === 0 ? resource.expose : (entry?.select ?? of.primaryKey);
        const hidden = dry ? hiddenInQuote(view, of, at.length === 0 ? [keyColumn] : []) : new Set<string>();
        const blank = filledIn.get(place(at)) ?? new Set<string>();
        // Personal data this caller's read would never show: empty here too.
        const masked = maskedFrom(of, columns, unmasked);
        const out: Record<string, unknown> = {};
        for (const column of columns) {
          if (hidden.has(column)) continue;
          out[column] = blank.has(column) || masked.has(column) ? null : answered(of, column, record[column]);
        }
        return wallTimesAsInstants(out, of.columns, dialect);
      };
      /** The rows below the root, nested as the request sent them. */
      const projectChildren = (rows: readonly TreeWritten[]): Record<string, { data: Record<string, unknown>; children?: Record<string, { data: Record<string, unknown> }[]> }[]> => {
        const out: Record<string, { data: Record<string, unknown>; children?: Record<string, { data: Record<string, unknown> }[]> }[]> = {};
        const byPlace = new Map<string, { data: Record<string, unknown>; children?: Record<string, { data: Record<string, unknown> }[]> }>();
        const ordered = [...rows].sort((a, b) => a.node.at.length - b.node.at.length);
        for (const row of ordered) {
          const at = row.node.at;
          if (at.length === 0) continue;
          const shown = { data: project(at, row.node.target.table, row.record) };
          if (at.length === 2) {
            (out[String(at[0])] ??= [])[Number(at[1])] = shown;
            byPlace.set(place(at), shown);
            continue;
          }
          const parent = byPlace.get(place(at.slice(0, 2)));
          if (parent !== undefined) ((parent.children ??= {})[String(at[2])] ??= [])[Number(at[3])] = { data: shown.data };
        }
        return out;
      };
      /** The rows a create under the same retry key stored, read on `db`, or null. */
      const replay = async (db: Kysely<SourceDatabase>): Promise<TreeReplay | null> => {
        if (retryKey === null || keyColumn === null) return null;
        const made = (await db.selectFrom(table.id).selectAll().where(db.dynamic.ref(keyColumn), '=', retryKey as never).limit(1).executeTakeFirst()) as Row | undefined;
        if (made === undefined) return null;
        // A row added for a proved address replays to that address alone: another person's key finds nothing of theirs.
        if (resource.heldBy !== undefined && made[resource.heldBy] !== found.provedAddress) return null;
        const rows: TreeWritten[] = [{ node: { ...root, children: [] }, record: made }];
        const below = async (declared: Readonly<Record<string, Omit<ScopeChild, 'children'> & { children?: ScopeChild['children'] }>>, parent: Row, parentTable: ResolvedTable, prefix: TreePath) => {
          for (const [name, child] of Object.entries(declared)) {
            const childTable = tableOf(child.table);
            if (childTable === null) continue;
            const key = parent[foreignKeyOf(view, childTable.id, child.via)?.key ?? parentTable.primaryKey[0]!];
            if (key === null || key === undefined) continue;
            let query = db.selectFrom(childTable.id).selectAll().where(db.dynamic.ref(child.via), '=', key as never);
            for (const column of [...(child.position === undefined ? [] : [child.position]), ...childTable.primaryKey]) query = query.orderBy(column as never);
            const found = (await query.limit(200).execute()) as Row[];
            for (const [index, record] of found.entries()) {
              const at = [...prefix, name, index];
              rows.push({ node: { name, target: target(childTable), values: {}, at, children: [] }, record });
              if (prefix.length === 0 && child.children !== undefined) await below(child.children, record, childTable, at);
            }
          }
        };
        await below(Object.fromEntries(lists), made, table, []);
        return { root: made, rows };
      };

      /**
       * A retry answers the rows as they stand now, and a row may have changed
       * hands since (a ticket sent to a friend, who took it): read as the person
       * who made the create, never as whoever holds it now.
       */
      const asMade = async (rows: readonly TreeWritten[], madeRoot: Row): Promise<TreeWritten[]> => {
        const withholds = await withholdsOn(meta, ok.key.connectionId);
        if (withholds.size === 0) return [...rows];
        const personColumn = finder?.link ?? resource.claim?.column;
        const personTable = personColumn === undefined ? undefined : (people?.table.id ?? foreignKeyOf(view, table.id, personColumn)?.table.id);
        const reader = personColumn === undefined || personTable === undefined ? null : { table: personTable, value: madeRoot[personColumn] };
        const out: TreeWritten[] = [];
        for (const row of rows) {
          const rules = withholdRulesOf(withholds, row.node.target.table.id);
          if (rules.length === 0) {
            out.push(row);
            continue;
          }
          const linked = await linkedRowsOf(found.db, view, row.node.target.table, rules, [row.record]);
          out.push({ ...row, record: blankWithheld(view, row.node.target.table, rules, row.record, reader, { readerKey: ok.key.purpose, linked }) });
        }
        return out;
      };

      // Charged only for a save that gets this far; handed back only when the guest's own value was refused.
      let release: (() => Promise<void>) | null = null;
      let releaseAllButVisitor: (() => Promise<void>) | null = null;
      let releasePerson: (() => Promise<void>) | null = null;
      if (!dry && retryKey !== null) {
        const before = await replay(found.db);
        if (before !== null) {
          // No code was looked up: the guess is handed back, and the codes sent are not remembered as codes that worked.
          guesses.forget(request);
          const shown = await asMade(before.rows, before.root);
          return reply.code(200).send({ data: project([], table, shown.find((row) => row.node.at.length === 0)?.record ?? before.root), children: projectChildren(shown), replayed: true as const, ...(await storedAs(request, found, before.root, before.rows)) });
        }
      }
      // Nothing to replay: a new create, and online creates are switched off.
      if (found.switchedOff) return switchedOff();

      /** What the guest may be told of a refused row: where it is, and — for their own value — the column and why. */
      const writableAt = (at: TreePath): ReadonlySet<string> => (at.length === 0 ? resource.writable : new Set(entryAt(at)?.writable ?? []));
      /** The columns a card's code is typed into, in the table of the row at a place. */
      const cardsAt = (at: TreePath): ReadonlySet<string> => {
        const of = at.length === 0 ? table : tableOf(entryAt(at)?.table ?? '');
        return of === null ? new Set() : cardInputs(of);
      };
      const refuseTree = (error: unknown, at: TreePath): never => {
        // A hook's own refusal keeps its words; the engine giving up a writer in a lock race is a moment's wait, not a refusal.
        if (error instanceof PublicWriteRefused || error instanceof PublicSlotRefused || error instanceof PublicPriceChanged || error instanceof HookRejectedError || error instanceof LegalVersionRefused) throw error;
        // Another writer made the same new person first: the whole write runs again, once.
        if (error instanceof PersonRaced) throw error;
        // The person the address makes, refused as the entry's own column — the same for a known address as for a new one.
        if (error instanceof PersonRefused && finder !== null && people !== null) {
          throw new PublicWriteRefused(TREE_NAMED.has(error.reason) ? { column: entryColumnOf(finder, people, error.column), reason: error.reason } : undefined);
        }
        if (error instanceof PersonTableUnusable) {
          request.log.warn({ ref, why: error.why }, 'a create finds its person in a table that cannot be used for it');
          throw new PublicWriteRefused();
        }
        if (isWriteConflict(error)) error = writeConflict();
        else if (isStatementCutOff(error)) error = writeOutOfTime();
        const where = placeOf(at);
        if (error instanceof TreeCheckRefused) {
          const r = error.refused;
          asCard(r, cardsAt(at));
          throw new PublicWriteRefused(
            r.child !== undefined
              ? { child: r.child, ...(where.path === undefined ? {} : { path: where.path }), ...(r.column === undefined ? {} : { column: r.column }), reason: r.reason }
              : { ...where, ...(r.column === undefined ? {} : { column: r.column }), reason: r.reason, ...(r.group === undefined ? {} : { group: r.group }) },
          );
        }
        // A child table a before hook runs for: the app's own make-up, never a guest's business.
        if (error instanceof ValidationFailedError && (error.details as { reason?: unknown } | undefined)?.reason === 'hooked') {
          request.log.warn({ ref, child: where.child }, 'a create with child rows met a child table a before hook runs for');
          throw new PublicWriteRefused();
        }
        const slot = error instanceof AppError && error.code !== 'CAPACITY_FULL' ? SLOT_REFUSALS[error.code] : undefined;
        if (slot !== undefined) throw new PublicSlotRefused(slot, Object.keys(where).length === 0 ? undefined : where);
        try {
          refuseWrite(error, { writable: writableAt(at), reasons: TREE_NAMED, cards: cardsAt(at) });
        } catch (refusal) {
          // A row's places gone (sold out, no room): which row, beside the column the limit counts by.
          // A refused card says nothing of where: a code that named no card and a card that is not valid answer alike.
          if (refusal instanceof PublicSlotRefused && refusal.code === 'PUBLIC_CARD_REFUSED') throw refusal;
          if (refusal instanceof PublicSlotRefused) throw new PublicSlotRefused(refusal.code, Object.keys(where).length === 0 ? refusal.params : { ...where, ...(refusal.params ?? {}) });
          if (refusal instanceof PublicWriteRefused && refusal.params !== undefined) throw new PublicWriteRefused({ ...where, ...refusal.params });
          throw refusal;
        }
        throw new PublicWriteRefused();
      };
      // A rehearsal's rows are sample rows from the start: "Remove sample data" takes them all, and being sample rows they
      // are entered before anything hears of them — the app's mail and rules never take a rehearsal for a real order.
      const rehearsedBy = deps.rehearsal !== undefined && ok.key.managedBy !== null ? await rehearsing(request) : null;
      let rootRehearsed = false;
      const announce = async (row: TreeWritten): Promise<void> => {
        const of = row.node.target.table;
        const pk = Object.fromEntries(of.primaryKey.map((c) => [c, row.record[c]]));
        const entity: RecordRef = { connectionId: ok.key.connectionId, table: of.id, pk, label: pkLabel(of, pk) };
        if (rehearsedBy !== null) {
          // On the connection itself: the write's own transaction is over (rows are announced after the commit).
          const stamped = await enterRehearsed(request, ok, { connectionId: row.node.target.connectionId, db: found.db, dialect: found.dialect, table: of }, pk, rehearsedBy);
          if (row.node.at.length === 0) rootRehearsed = stamped;
        }
        if (row.node.at.length === 0) {
          await auditWrite(request, ok, 'public.record.create', { ref, table: resource.table, ...(Object.keys(childCounts).length === 0 ? {} : { children: childCounts }) }, entity);
          await touchKey(ok.key.keyId);
        }
        invalidateWidgetData(app, ok.key.connectionId, of.id);
        publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, { connectionId: ok.key.connectionId, table: of, action: 'create', pk, row: row.record });
        await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: of, action: 'create', entity, before: null, after: row.record, origin: 'public' });
      };
      const expected = body.expect;
      const expectColumn = resource.expect ?? null;
      const context = await publicWriteContext(request, ok, { table: table.id, claim: resource.claim });
      /** The person this write made (announced once it has committed), when the address was nobody's. */
      let madePerson: Row | null = null;
      /*
       * One live hold per buyer: the hold this page replaces (by its own link),
       * or a signed-in person's other holds, let go in the same write. A quote
       * reads the session and the holds as they are, lets nothing go, and
       * judges its places as if they were.
       */
      const holds = holdsOf(view, table);
      const shareLink = resource.shareLink ?? null;
      /** The page's own-link session, when it sent one: moved to the new hold inside the write, and moved back if the write fails. */
      let pageSession: { id: string; token: string; before: { grants: string; subject: string | null; expiresAt: number }; linkKey: { ref: string; column: string; address?: readonly string[] | undefined }; initial: unknown } | null = null;
      if (holds.length > 0 && body.replaces !== undefined && shareLink !== null) {
        const presented = parsePublicSessionToken(body.replaces);
        const stored = presented === null ? null : await sessions.findByTokenHash(hashPublishableKey(presented));
        const linkKey = stored === null ? null : await ownLinkKeyOf(ok, view, table, shareLink);
        // Only a live session of the app's own-link key, opened on a row: anything else lets nothing go, and says nothing.
        if (stored !== null && linkKey !== null && stored.keyId === linkKey.keyId && stored.kind === 'token' && stored.endedAt === null && Number(stored.expiresAt) > begun.getTime()) {
          pageSession = { id: stored.id, token: presented!, before: { grants: stored.grants, subject: stored.subject, expiresAt: Number(stored.expiresAt) }, linkKey, initial: parseGrant(stored.grants)?.value ?? null };
        }
      }
      const page = pageSession;
      const replacing =
        page === null
          ? undefined
          : {
              initial: page.initial,
              rowKey: async (): Promise<unknown> => {
                const now = await sessions.findById(page.id);
                return now === null ? null : (parseGrant(now.grants)?.value ?? null);
              },
            };
      /** The session moved to the new hold (inside its write); moved back when the write does not go through — and only then if it still points there. */
      let carried: { token: string; expiresAt: number; subject: string } | null = null;
      const carry =
        page === null || dry
          ? undefined
          : async (_trx: Kysely<SourceDatabase>, made: Row): Promise<void> => {
              const expiresAt = Date.now() + CLAIM_SESSION_TTL_MS;
              const moved = ownLinkSession(page.linkKey, ok, table, made, shareLink!.column);
              if (await sessions.rebind(page.id, { ...moved, expiresAt })) carried = { token: page.token, expiresAt, subject: moved.subject };
            };
      const buyer =
        holds.length === 0 || ok.session === null || ok.session.level !== 'verified' || resource.claim?.column === undefined || resource.claim.ref !== ok.session.grant.ref
          ? undefined
          : { column: resource.claim.column, value: ok.session.grant.value };
      /** What this write would let go, read as it is: left out of the buyer's open rows, and judged let go by a quote. */
      const replaced = replacing === undefined && buyer === undefined ? [] : await heldToReplace({ db: found.db, dialect, connectionId: ok.key.connectionId, table, holds, begun, person: buyer, page: page === null ? undefined : { key: await replacing!.rowKey() } });

      // Counted after the retry key is looked up: a retry of the order that filled the last place answers that order.
      // The holds this write lets go are not the buyer's any more: a buyer limited to one open hold may replace it.
      if ((await openRowsFull(found, ok.session, replaced)) === true) {
        return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'You already have as many of these as can be made online.');
      }
      // A quote is never charged, nor told a cap is spent: a cap counts what was made, a quote makes nothing, and its
      // save is told (the plain-text rule, which judges the values, is the quote's as the save's).
      const below = (nodes: readonly TreeNode[]): { table: string; rows: number }[] => nodes.flatMap((node) => [{ table: node.target.table.id, rows: 1 }, ...below(node.children)]);
      const mine = dry ? [] : personChargesOf(ok, found, ref, below(level1));
      if (mine.length > 0) {
        const charge = await chargePeople(challenges, mine, Date.now());
        if (!charge.ok) return personLimit(reply, charge.per);
        releasePerson = charge.release;
      }
      if (!dry && caps !== null && (ok.session === null || resource.claim === null)) {
        const charge = await chargeAnonymous(challenges, { caps, key: capSecret, keyId: ok.key.keyId, connectionId: ok.key.connectionId, table: found.table.id, ref, values, now: Date.now(), ip: request.ip });
        if (!charge.ok) {
          await releasePerson?.();
          return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'As many of these as can be made online have been made. Please get in touch instead.');
        }
        release = charge.release;
        releaseAllButVisitor = charge.releaseAllButVisitor ?? charge.release;
      }
      /** The person found or made by the address typed (never for a quote, never for a guest signed in), then the buyer's other holds let go. */
      const finds = !dry && finder !== null && people !== null && !signedInPerson;
      const waits = finds && (await childWaitsFor(ok, finder!.identityRef, people!.table.id, values[finder!.email]));
      const identity =
        !finds && replacing === undefined && buyer === undefined
          ? undefined
          : async (trx: Kysely<SourceDatabase>): Promise<Row> => {
              let linked: Row = {};
              if (finds) {
                const tableRights = privilegesOf(await manager.tablePrivilegesById(ok.key.connectionId), people!.table.id);
                const person = await resolvePerson({
                  writes,
                  identity: { ...target(people!.table), db: trx, rights: tableRights },
                  email: people!.email,
                  address: String(values[finder!.email]),
                  fill: fillOf(finder!, values),
                  context,
                  waits,
                });
                madePerson = person.made;
                linked = { [finder!.link]: person.link };
              }
              // One person's creates one at a time, beside the person's lock; their old holds are let go in the own rows' place.
              if (buyer !== undefined) await holdBuyer({ db: trx, dialect, connectionId: ok.key.connectionId, table, holds, person: buyer });
              return linked;
            };
      const ownRows =
        replacing === undefined && buyer === undefined
          ? undefined
          : async (trx: Kysely<SourceDatabase>, as: 'save' | 'dry'): Promise<JudgedRow[]> => {
              if (as === 'save') {
                await replaceHolds({ db: trx, dialect, connectionId: ok.key.connectionId, table, holds, begun, person: buyer, page: replacing, moved: (row, column, at) => writes.holdEndMoved({ target: { ...target(table), db: trx }, row, column, at }) });
                return [];
              }
              // A quote: the same holds, as they are now, judged as let go — nothing written, nothing held.
              const key = table.primaryKey[0]!;
              const now = await heldToReplace({ db: trx, dialect, connectionId: ok.key.connectionId, table, holds, begun, person: buyer, page: page === null ? undefined : { key: await replacing!.rowKey() } });
              return now.map((row) => ({ target: { ...target(table), db: trx }, pk: { [key]: row[key] }, row: letGo(holds, row, begun), before: row }));
            };
      /*
       * The guest's files its rows name (an order line's artwork): held for
       * them now, every row's own once the whole write commits. A quote holds
       * none and is judged alike. A refused one is the guest's own value: the
       * charge is handed back.
       */
      const uploadRows: UploadRow[] = [{ table, uploads: new Set(resource.uploads ?? []), values }];
      const collect = (nodes: readonly TreeNode[]): void => {
        for (const node of nodes) {
          uploadRows.push({ table: node.target.table, uploads: new Set(entryAt(node.at)?.uploads ?? []), values: node.values, at: node.at });
          collect(node.children);
        }
      };
      collect(level1);
      const held = await holdUploads(reply, context, ok.key.connectionId, uploadRows, dry);
      if (held === null) {
        await release?.();
        await releasePerson?.();
        return reply;
      }
      let rootRow: Row | null = null;
      let outcome: TreeOutcome;
      /** The rows are there: an error after this (the audit row, a rule's event) takes nothing back of what was counted for them. */
      let stands = false;
      try {
        // A quote finds and makes nobody, and holds nothing: it asks of the person what the save would refuse first.
        if (dry && finder !== null && people !== null && !signedInPerson && plausibleAddress(values[finder.email])) {
          try {
            const tableRights = privilegesOf(await manager.tablePrivilegesById(ok.key.connectionId), people.table.id);
            await checkPerson({ writes, identity: { ...target(people.table), rights: tableRights }, email: people.email, address: String(values[finder.email]), fill: fillOf(finder, values), context });
          } catch (error) {
            refuseTree(error, []);
          }
        }
        const save = () =>
          writes.createTree({
          root,
          context,
          mode,
          // A booking through a door that finds a person, keeps a retry key, answers a link or a quote, or carries rows.
          placeRoot: 'with-rows',
          checks: async (db, node, row, parent) => {
            const of = node.target.table;
            // The order as prepared: the code it carries unlocks what its rows may name.
            if (node.at.length === 0) rootRow = row;
            const unlocked = (reader: CompiledResource) => unlockedByRow(db, view, reader, table, rootRow, new Date(), ok.key.scope.timezone);
            // Every row a guest's value points at is one a read of this key shows them.
            await judgeReadable({ db, dialect, view, scope: ok.key.scope, session: ok.session, holdsOf: found.holdsOf, table: of, values: row, columns: new Set([...(sent.get(place(node.at)) ?? [])].filter((c) => writableAt(node.at).has(c))), share: !dry, unlocked });
            const agrees = node.at.length === 0 ? (resource.agrees ?? []) : (entryAt(node.at)?.agrees ?? []);
            if (agrees.length === 0) return;
            const parentTable = node.at.length === 0 ? null : node.at.length === 2 ? table : tableOf(entryAt(node.at.slice(0, 2))!.table);
            await judgeAgrees(db, view, of, agrees, row, parent === null || parentTable === null ? null : { table: parentTable, row: parent });
          },
          siblings: async (db, parent, name, rows) => {
            const entry = entryAt([...parent.node.at, name, 0]);
            const childTable = entry === undefined ? null : tableOf(entry.table);
            if (entry === undefined || childTable === null) return;
            if (entry.counts !== undefined) await judgeCounts(db, view, { counts: entry.counts, table: childTable }, rows.map((row) => row.record), parent.record);
            if (entry.sumMax !== undefined) await judgeSumMax(db, name, entry.sumMax, rows.map((row) => row.record));
          },
          ...(dry || expected === undefined || expectColumn === null
            ? {}
            : {
                expect: async (_db, saved, rows, adjusted) => {
                  const places = placesOfColumn(view, table, expectColumn);
                  if (sameDecimal(saved[expectColumn], expected.total, places)) return;
                  const total = toRatio(saved[expectColumn]);
                  throw new PublicPriceChanged(
                    { total: total === null ? null : ratioText(total, places), lines: projectChildren(rows), ...(await pricedAs(request, adjusted, { tree: rows })) },
                    adjusted?.some((one) => one.heldBack !== undefined) === true,
                  );
                },
              }),
          ...(retryKey === null ? {} : { replay }),
          ...(identity === undefined ? {} : { identity }),
          ...(ownRows === undefined ? {} : { ownRows }),
          ...(finds && people !== null ? { locks: personLocks(target(people.table), people.table.id, values[finder!.email]) } : {}),
          ...(carry === undefined ? {} : { inside: carry }),
          announce: async (row) => {
            stands = true;
            await announce(row);
          },
          mapError: refuseTree,
        });
        try {
          outcome = await save();
        } catch (error) {
          // A new address two writers made at once: run again, and find the person the other made.
          if (!(error instanceof PersonRaced)) throw error;
          madePerson = null;
          carried = null;
          try {
            outcome = await save();
          } catch (again) {
            if (again instanceof PersonRaced) throw new PublicSlotRefused('PUBLIC_SLOT_BUSY');
            throw again;
          }
        }
      } catch (error) {
        if (stands) throw error;
        // Nothing was made: the guest's files wait for the next try, and a signed-in person's count is as it was.
        await held.release();
        await releasePerson?.();
        // The page's session goes back to the hold it came from: that one was not let go after all — unless
        // another write with the same session has moved it on since (then it is that write's to keep).
        const took = carried as { subject: string } | null;
        if (took !== null && page !== null) await sessions.rebindFrom(page.id, took.subject, page.before);
        if (guessing) spendMiss(request, ok, error);
        // A code that stood when the price was shown and does not now: the price check answers, and the guess is spent all the same.
        if (error instanceof PublicPriceChanged && error.missed) guesses.missed(request);
        // A guest's own value refused: nothing ran that a bad value could have bought, so the charge is handed back.
        const own = error instanceof PublicWriteRefused && typeof error.params?.['reason'] === 'string' && error.params['column'] !== undefined && TREE_NAMED.has(error.params['reason']) && error.params['reason'] !== 'used-up';
        if (own) await release?.();
        // A time someone else holds made nothing: only the visitor's own hour stays counted, so one visitor cannot knock on it uncounted.
        else if (error instanceof PublicSlotRefused) await (error.code === 'PUBLIC_SLOT_BUSY' ? release : releaseAllButVisitor)?.();
        if (error instanceof PublicPriceChanged) return fail(reply, 409, 'PUBLIC_PRICE_CHANGED', error.message, error.params);
        if (error instanceof PublicWriteRefused) {
          logRefused(request, ref, error, [table, ...[...lists.values()].flatMap((child) => [child.table, ...Object.values(child.children ?? {}).map((grandchild) => grandchild.table)]).flatMap((name) => tableOf(name) ?? [])]);
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', error.message, error.params);
        }
        if (error instanceof PublicSlotRefused) return fail(reply, 409, error.code, error.message, error.params);
        if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
        if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
        // A move an app's outbox refuses: named for the desk, never for a public caller.
        if (error instanceof OutboxMoveRefused) return refused();
        throw error;
      }

      // Made: each row's files are its own now. A retry made nothing new, and a quote nothing at all: their holds go.
      if (outcome.replayed || dry) await held.release();
      else await held.adopt(outcome.rows.map((row) => ({ table: row.node.target.table, record: row.record })));
      if (outcome.replayed) {
        await releasePerson?.();
        guesses.forget(request);
        const shown = await asMade(outcome.rows, outcome.root);
        return reply.code(200).send({ data: project([], table, shown.find((row) => row.node.at.length === 0)?.record ?? outcome.root), children: projectChildren(shown), replayed: true as const, ...(await storedAs(request, found, outcome.root, outcome.rows)) });
      }
      // The first answer shows what a read of the same rows would: a withhold (an unpaid order's codes) holds here too.
      const shown = await asMade(outcome.rows, outcome.root);
      const data = project([], table, shown.find((row) => row.node.at.length === 0)?.record ?? outcome.root);
      const children = projectChildren(shown);
      if (dry) {
        // A table a before hook runs for: the save runs it, the quote does not — its figures may differ.
        let exact = true;
        for (const of of new Set(outcome.rows.map((row) => row.node.target.table))) {
          if (await writes.wants('before', 'create', target(of), context)) exact = false;
        }
        const capacity = outcome.capacity.map((pool) => ({ pool: pool.key, state: pool.fits ? ('available' as const) : ('full' as const), ...(pool.at === undefined ? {} : { at: pool.at }) }));
        // A price by the night: the nights it is made of, each with its rate and what was added.
        const nights = await quoteNights(found.db, tableRulesFor({ view, table }), outcome.root, async () => (await connectionTenantConfig(meta, ok.key.connectionId))?.currency ?? null, (column) => data[column] !== null && data[column] !== undefined);
        // What each ledger would say — and a card not valid is a guess spent, quote or not.
        const told = publicPostings(outcome.postings);
        if (told?.some((one) => one.reason === 'not-valid') === true) guesses.missed(request);
        return reply.code(200).send({ data, children, capacity, exact, ...(nights === undefined ? {} : { nights }), ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, outcome.adjusted, { tree: outcome.rows })), ...(await paidAs(found, view, outcome)) });
      }
      // Made through a surface other than surface one: the mail about it links to that surface's own domain.
      await stampRowSurface(request, ok.key.connectionId, table, outcome.root);
      // The person the address made, heard of once the whole write has committed.
      const made = madePerson as Row | null;
      if (made !== null && people !== null) await announcePerson(request, ok, people.table, made, finder!.identityRef);
      // A parent outside the tree its rows moved (`moveOnCreate`): a change of its own, heard of once the write committed.
      await announceEffects(app, { connectionId: ok.key.connectionId, view, effects: outcome.effects, origin: 'public', actor: { id: null, label: 'Public', kind: 'system' } });
      // The guest's confirmation, when the endpoint sends one. Queued, never awaited on SMTP.
      const confirm = resource.confirm === null ? null : publicConfirmSchema.safeParse(resource.confirm);
      if (confirm?.success === true) {
        await sendConfirmation({ meta, request, confirm: confirm.data, row: outcome.root, db: found.db, table, timezone: ok.key.scope.timezone, appKey: ok.key.managedBy, connectionId: ok.key.connectionId });
      }
      const rank = await rankOf(found, outcome.root);
      // The new row's own link, answered this once (a retry answers the rows, never the link).
      const link = shareLink === null ? null : await ownLinkOf(ok, view, table, outcome.root, shareLink, carried, surfaceOfRequest(request));
      // An entry that answers the pay link: the new row's, when its app takes payments online now; else none, and the app shows its other ways.
      // A rehearsal's order that could not be entered as a sample row gets no link at all: never a live one, and a test one only on a sample row.
      const payUrl = rehearsedBy !== null && !rootRehearsed ? null : await payUrlOf(request, ok, table, outcome.root, resource.pay === true, rehearsedBy);
      return reply.code(201).send({
        data,
        children,
        ...(rank === null ? {} : { rank }),
        ...(link === null ? {} : { link }),
        ...(payUrl === null ? {} : { payUrl }),
        ...(await pricedAs(request, outcome.adjusted, { tree: outcome.rows })),
        ...(await paidAs(found, view, outcome)),
      });
    };

    app.options('/public/claim', { schema: { hide: true } }, preflight);

    app.post(
      '/public/records/:ref',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRefParams,
          body: publicCreateBody,
          response: {
            200: publicCreateReply,
            201: publicCreateReply,
            400: publicErrorReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write', { proof: 'create' });
        if (ok === null) return reply;
        // A retry of a create that went through replays even once creates are switched off: the tree path says which.
        const found = await resolveResource(request, reply, ok, request.params.ref, 'create', { deferSwitch: true, guardian: true });
        if (found === null) return reply;
        // The session's code is checked on the plain create alone: any other create naming a coded session is refused.
        if ((found.resource.sessionCode === undefined || treeEntry(found.resource)) && codedSessionNamed(ok.key.scope, found.resource.table, request.body.values)) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That column is not writable here.');
        }
        // An entry with child rows, a dry run, a price check, a retry key or a person found by address: the one tree path, rows below or none.
        if (treeEntry(found.resource)) return treeWrite(request, reply, ok, found, 'save', request.body);
        if (found.switchedOff) return fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
        if (request.body.children !== undefined || request.body.expect !== undefined || request.body.replaces !== undefined) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        }

        const values = prepareValues(
          found.resource,
          request.body.values,
          ok.session,
          'create',
          found.dialect,
          found.table.columns,
          found.provedAddress,
        );
        if (values === null) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That column is not writable here.');
        }
        // A code typed is a guess: a visitor whose guesses are spent is told so before anything is looked up.
        const typedCodes = typesCode(found.table, values, found.view);
        const guessing = typedCodes.length > 0;
        if (guessing && !admitGuess(request, reply, ok, typedCodes, writeRung(found.table, values, found.view))) return reply;
        const missing = unfilled(found.resource, values);
        if (missing !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A value this write needs is missing.', { column: missing });
        const [choice] = choicesLeft(found.resource, found.table, values);
        if (choice !== undefined) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', CHOICE_NEEDED, { column: choice, reason: 'choice-needed' });
        // On an entry open only to holders, the row made is one of theirs (a class their plan covers).
        if (found.holding !== null && !holdingRow(found.holding, values)) return fail(reply, 403, 'PUBLIC_NOT_HOLDING', 'This is open to members only.');
        // A mark taken only with the open code of the session it names (an attendance by the code on the board): a miss is a guess spent.
        if (found.resource.sessionCode !== undefined) {
          const typed = typedCodeOf(request);
          if (typed === null) return fail(reply, 403, 'PUBLIC_CODE_WRONG', 'Type the code shown in the session.');
          if (!admitGuess(request, reply, ok, [typed])) return reply;
          const answer = await sessionCodeAnswer({ db: found.db as never, view: found.view, dialect: found.dialect, spec: found.resource.sessionCode, session: values[found.resource.sessionCode.link], typed, now: Date.now() });
          if (answer === 'wrong') {
            guesses.missed(request);
            return fail(reply, 403, 'PUBLIC_CODE_WRONG', 'That is not the code shown in the session.');
          }
          if (answer === 'closed') return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code is not open now.');
        }
        // Seats a buyer hands out: their purchase open, a seat free, today's invites left, the address not holding one already.
        const seatPlace = found.resource.seats === undefined ? null : seatPlaceOf(ok.key.scope, found.view, found.resource);
        if (found.resource.seats !== undefined) {
          const purchase = seatPlace === null ? undefined : values[seatPlace.via.local];
          const email = seatPlace === null ? undefined : values[seatPlace.spec.email];
          if (seatPlace === null || purchase === undefined || purchase === null || typeof email !== 'string' || !plausibleAddress(email)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          /*
           * The purchase is the buyer's before anything is said of it: why a
           * seat is refused (taken, full, closed) describes the purchase, and
           * told to anyone it says who holds a seat in another company's. The
           * write checks the reference again, inside its own transaction.
           */
          const theirs = await referencesAllowed({ db: found.db as never, dialect: found.dialect, view: found.view, scope: ok.key.scope, session: ok.session, holdsOf: found.holdsOf, resource: found.resource, table: found.table, values, supplied: new Set(Object.keys(request.body.values)) });
          if (!theirs) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          const refusal = await inviteRefusal({ db: found.db as never, view: found.view, dialect: found.dialect }, seatPlace, purchase, email, Date.now());
          if (refusal !== null) return fail(reply, 409, 'PUBLIC_SEATS_REFUSED', SEAT_REFUSALS[refusal], { reason: refusal });
          // Adminium's own moment: when the invite went.
          values[seatPlace.spec.invited] = new Date().toISOString();
        }
        // What the row names is a row its writer may see, asked before anything is read through it.
        const unseen = await unseenName(ok, found, values, namesToShow(found.view, found.table, found.resource, request.body.values, values, found.holding));
        if (unseen !== null) {
          if (guessing) spendMiss(request, ok, unseen);
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', unseen.params);
        }
        // A signed-in person may hold only so many open rows: a found session
        // cannot fill someone's diary in their name.
        if ((await openRowsFull(found, ok.session)) === true) {
          return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'You already have as many of these as can be made online.');
        }
        const target: WriteTarget = {
          connectionId: ok.key.connectionId,
          view: found.view,
          table: found.table,
          db: found.db,
          dialect: found.dialect,
          // The venue's clock is the key's scope's, as for every public date.
          timezone: ok.key.scope.timezone,
        };
        const context = await publicWriteContext(request, ok, { table: found.table.id, claim: found.resource.claim });
        // The guest's files the row names: held for it now, the row's own once it is made.
        const held = await holdUploads(reply, context, ok.key.connectionId, [{ table: found.table, uploads: new Set(found.resource.uploads ?? []), values }]);
        if (held === null) return reply;
        /*
         * The row, made as every stranger's row is (`public-api/create-row.ts`):
         * a name that is only a name, so many a day per phone number or address
         * and an hour per key for a create nobody signed in for, the write, and
         * everyone who must hear of it.
         */
        let made: Awaited<ReturnType<typeof createPublicRow>>;
        try {
          made = await createPublicRow({
            app,
            writes,
            challenges,
            capKey: capSecret,
            target,
            values,
            context,
            caps: found.resource.anonymous,
            person: personChargesOf(ok, found, request.params.ref),
            charge: found.resource.anonymous !== null && (ok.session === null || found.resource.claim === null) ? { keyId: ok.key.keyId, ref: request.params.ref, ip: request.ip } : null,
            mapError: refuseWriteThrough(found.resource, 'create', found.table),
            recorded: async (_row, createdRef) => {
              await enterRehearsed(request, ok, target, createdRef.pk, context.rehearsedBy ?? null);
              await auditWrite(request, ok, 'public.record.create', { ref: request.params.ref, table: found.resource.table }, createdRef);
              await touchKey(ok.key.keyId);
            },
            // A full slot refused at the limit keeps the visitor's own hour counted: one visitor cannot knock on it uncounted.
            keepsVisitor: (error) => error instanceof PublicSlotRefused && error.code !== 'PUBLIC_SLOT_BUSY',
            refused: (error) => {
              if (guessing) spendMiss(request, ok, error);
            },
            ...(parentOf(found.resource) === null
              ? {}
              : {
                  run: async ({ create, announce, moved }) => {
                    /*
                     * A child's create: every reference it makes is checked on the
                     * write's own transaction — before the INSERT, and again after any
                     * before hook changed the values — and the write joins it. Heard
                     * of only once it has committed.
                     */
                    const supplied = new Set(Object.keys(request.body.values));
                    const allowed = (db: Kysely<SourceDatabase>, row: Row) =>
                      referencesAllowed({ db, dialect: found.dialect, view: found.view, scope: ok.key.scope, session: ok.session, holdsOf: found.holdsOf, resource: found.resource, table: found.table, values: row, supplied });
                    let child = null as Row | null;
                    /*
                     * A child on a table with a limit (a parking space by the night):
                     * made as a create of one row, so the limit's named locks are taken
                     * before its transaction opens (MySQL holds none inside another's)
                     * and the row is judged under them — its references checked, and
                     * its agreements and window judged, inside that transaction.
                     */
                    const limited = found.table.table.capacity !== undefined || found.table.table.capacityRules !== undefined || found.table.table.booking !== undefined;
                    if (limited) {
                      const outcome = await writes.createTree({
                        root: { name: request.params.ref, target, values, at: [], children: [], lists: [] },
                        context,
                        mode: 'save',
                        placeRoot: true,
                        tellsMoved: true,
                        checks: async (db, _node, row) => {
                          if (!(await allowed(db, row))) throw new PublicWriteRefused();
                        },
                        inside: async (db, row) => {
                          await judgeEntryAgrees(db, found.view, found.table, found.resource, row);
                          await judgeCreateWindows({ db, view: found.view, table: found.table, writableWhen: found.resource.writableWhen, row, zone: ok.key.scope.timezone });
                        },
                        announce: async (row) => {
                          child = row.record;
                        },
                        mapError: (error) => {
                          if (error instanceof PublicWriteRefused || error instanceof PublicSlotRefused || error instanceof HookRejectedError || error instanceof LegalVersionRefused) throw error;
                          return refuseWriteThrough(found.resource, 'create', found.table)(error);
                        },
                      });
                      moved.push(...(outcome.effects ?? []));
                      if (child !== null) await announce(child);
                      await tellPostings(app, { connectionId: ok.key.connectionId, view: found.view, postings: outcome.postings, origin: 'public', actor: { id: null, label: 'Public', kind: 'system' } });
                      await outcome.tellMoved?.();
                      return outcome.root;
                    }
                    // The write service's own transaction: it holds a series without gaps before it opens.
                    const row = await writes.transaction(target, [values], async (tdb) => {
                      if (!(await allowed(tdb, values))) throw new PublicWriteRefused();
                      const written = await create(
                        { ...target, db: tdb },
                        async (one) => {
                          child = one;
                        },
                        async (changed) => {
                          if (!(await allowed(tdb, changed))) throw new PublicWriteRefused();
                        },
                      );
                      // What the entry agrees its row must be, on the row as written, before anything commits.
                      await judgeEntryAgrees(tdb, found.view, found.table, found.resource, written);
                      // Inside the window its entry reads from the parent it names (an extra added until check-in time).
                      try {
                        await judgeCreateWindows({ db: tdb, view: found.view, table: found.table, writableWhen: found.resource.writableWhen, row: written, zone: ok.key.scope.timezone });
                      } catch (error) {
                        refuseWrite(error);
                      }
                      return written;
                    });
                    if (child !== null) await announce(child);
                    return row;
                  },
                }),
          });
        } catch (error) {
          // Nothing was made: the guest's files wait for the next try.
          await held.release();
          if (error instanceof PublicWriteRefused) {
            logRefused(request, request.params.ref, error, [found.table]);
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', error.message, error.params);
          }
          if (error instanceof PublicSlotRefused) return fail(reply, 409, error.code, error.message, error.params);
          // A lock race lost where no mapping watched (the commit of a child's create): a moment's wait.
          if (lostRace(error)) return busy(reply);
          if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
          if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
          // A move an app's outbox refuses: named for the desk, never for a public caller.
          if (error instanceof OutboxMoveRefused) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          throw error;
        }
        if (!made.ok) await held.release();
        if (!made.ok && made.why === 'plain-text') return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { column: made.column });
        if (!made.ok && made.why === 'person-limit') return personLimit(reply, made.per);
        if (!made.ok) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'As many of these as can be made online have been made. Please get in touch instead.');
        const inserted = made.row;
        /*
         * Two invites that raced past the count together: the purchase holds more seats than it has, so this one is
         * taken back at once (both may be, and the buyer asks again). Read after the commit, where each race shows.
         */
        if (seatPlace !== null && (await overfull({ db: found.db as never, view: found.view, dialect: found.dialect }, seatPlace, inserted[seatPlace.via.local]))) {
          // Taken back through the write service, so hooks, rules and live screens hear the seat go as they heard it come.
          const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, inserted[column]]));
          await writes.delete({
            target: { connectionId: ok.key.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone },
            pk,
            before: inserted,
            skipIfNone: true,
            context: await publicWriteContext(request, ok),
            mapError: refuseWrite,
            announce: async () => {
              await auditWrite(request, ok, 'public.seat.full', {}, { connectionId: ok.key.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) });
              invalidateWidgetData(app, ok.key.connectionId, found.table.id);
            },
          });
          await held.release();
          return fail(reply, 409, 'PUBLIC_SEATS_REFUSED', SEAT_REFUSALS.full, { reason: 'full' });
        }
        // Made: the guest's files are the row's own now.
        await held.adopt([{ table: found.table, record: inserted }]);
        // Made through a surface other than surface one: the mail about it links to that surface's own domain.
        await stampRowSurface(request, ok.key.connectionId, found.table, inserted);

        // The guest's confirmation, when the endpoint sends one. Queued, never
        // awaited on SMTP, and never a reason to fail the booking just made.
        const confirm = found.resource.confirm === null ? null : publicConfirmSchema.safeParse(found.resource.confirm);
        if (confirm?.success === true) {
          await sendConfirmation({
            meta,
            request,
            confirm: confirm.data,
            row: inserted,
            db: found.db,
            table: found.table,
            timezone: ok.key.scope.timezone,
            appKey: ok.key.managedBy,
            connectionId: ok.key.connectionId,
          });
        }

        // Only the exposed columns come back — a create must not return more
        // than a read of the same row would.
        // What a read of the same row withholds (while a condition holds, or from anyone but its holder), this answer withholds too.
        const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);
        await withheld.prepare(found.db, [inserted]);
        const shownRow = withheld.apply({ ...inserted });
        // Personal data this caller's read would never show: empty here too.
        const masked = maskedFrom(found.table, found.resource.expose, readsOwnPii(ok.key.scope, found.resource, ok.session, found.table, found.view));
        const projected: Record<string, unknown> = {};
        for (const column of found.resource.expose) projected[column] = masked.has(column) ? null : answered(found.table, column, shownRow[column]);
        const rank = await rankOf(found, inserted);
        return reply
          .status(201)
          .send({ data: wallTimesAsInstants(projected, found.table.columns, found.dialect), ...(rank === null ? {} : { rank }) });
      },
    );

    /*
     * PATCH (update) and PUT (replace) are one write: the same service call,
     * the same predicate in the UPDATE's own WHERE, the same audit verb. PUT
     * only adds that the body must be complete.
     */
    const updateHandler =
      (mode: 'update' | 'replace', quote: 'save' | 'dry' = 'save') =>
      async (
        request: FastifyRequest<{ Params: { ref: string; id: string }; Body: { values: Record<string, unknown>; expect?: { total: string } | undefined } }>,
        reply: FastifyReply,
      ) => {
        // A quote of a change costs a read, in its own bucket where the endpoint has its own rate.
        const ok = quote === 'dry' ? await gate(request, reply, 'public-read', { bucket: `${request.params.ref}#dry-run` }) : await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, mode, mode === 'update' && quote === 'save' ? { guardian: true } : {});
        if (found === null) return reply;
        if (quote === 'dry' && found.resource.dryRun !== true) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        // The price a guest was shown for the change: only where the entry checks one.
        const expected = request.body.expect;
        const expectColumn = found.resource.expect ?? null;
        if (expected !== undefined && (expectColumn === null || quote === 'dry')) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');

        const values = prepareValues(
          found.resource,
          request.body.values,
          ok.session,
          'update',
          found.dialect,
        );
        // A mark moved to another session would be at a session whose code nobody typed.
        if (values === null || codedSessionNamed(ok.key.scope, found.resource.table, values)) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That column is not writable here.');
        }
        // A gated change never moves a row out from under what holds it: the columns the gate reads stay as they are.
        if (found.resource.holds?.changes === true && gatedColumns(found.resource.holds).some((column) => Object.prototype.hasOwnProperty.call(values, column))) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That column is not writable here.');
        }
        // A code typed is a guess: a visitor whose guesses are spent is told so before anything is looked up.
        const typedCodes = typesCode(found.table, values, found.view);
        const guessing = typedCodes.length > 0;
        if (guessing && !admitGuess(request, reply, ok, typedCodes, writeRung(found.table, values, found.view))) return reply;
        const missing = unfilled(found.resource, values);
        if (missing !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A value this change needs is missing.', { column: missing });
        // A child's references are fixed when it is made: a change never moves it under another parent.
        const link = parentOf(found.resource);
        if (link !== null && [...references(found.view, found.table), link.localColumn].some((column) => Object.prototype.hasOwnProperty.call(values, column))) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        }
        /*
         * PUT REPLACES THE WRITABLE SET: the body names every column
         * this caller may write — a nullable one may be null — and a missing
         * one is refused before anything runs. "Full" means what the caller
         * may write; the key, the scope's columns and server defaults are
         * never the caller's to replace.
         */
        if (mode === 'replace') {
          const sent = request.body.values;
          const missing = [...found.resource.writable].filter((c) => !Object.prototype.hasOwnProperty.call(sent, c));
          if (missing.length > 0) {
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A replace names every writable column.');
          }
        }

        let pk;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }

        /*
         * THE PREDICATE APPLIES TO THE UPDATE ITSELF, not to a lookup before it.
         * Checking first and then updating is a TOCTOU window, and worse, an
         * update whose WHERE lacks the predicate can move a row the caller was
         * never allowed to touch. So both go into one statement — and so does
         * the state the row must be in (`writable_when`): a visit already seen
         * matches nothing, and is not changed.
         */
        const now = new Date();
        const predicate = combinePredicates(found.predicate, updatableState(found.resource, found.table, ok.key.scope.timezone, now));
        const scoped = <Q extends { where: (...args: never[]) => Q }>(query: Q): Q =>
          predicate === null
            ? query
            : (query.where as (factory: (eb: never) => unknown) => Q)((eb) =>
                compileFilter(
                  eb,
                  {
                    view: found.view,
                    table: found.table,
                    canReadPii: false,
                    dynamic: found.db.dynamic,
                    dialect: found.dialect,
                  },
                  predicate,
                ),
              );
        // A child's row changes only while its parent chain is the caller's: the EXISTS rides in the UPDATE.
        const steps = found.visibility.steps;
        const inScope = <Q extends { where: (...args: never[]) => Q }>(query: Q): Q =>
          steps.length === 0
            ? scoped(query)
            : (scoped(query).where as (expression: unknown) => Q)(visibleCondition(found, found.table.name, steps));
        const target: WriteTarget = {
          connectionId: ok.key.connectionId,
          view: found.view,
          table: found.table,
          db: found.db,
          dialect: found.dialect,
          // The venue's clock is the key's scope's, as for every public date.
          timezone: ok.key.scope.timezone,
        };
        const updatedRef: RecordRef = {
          connectionId: ok.key.connectionId,
          table: found.table.id,
          pk,
          label: pkLabel(found.table, pk),
        };
        let outcome;
        const context = await publicWriteContext(request, ok, { table: found.table.id, claim: found.resource.claim });
        /*
         * A change a guest sends on (a ticket offered to a friend): a name that
         * is only a name, and so many a day to one address. A quote refuses
         * the name the save refuses, and is charged nothing and never told a
         * day's sends are spent: it sends nothing, and its save is told.
         */
        const limits = found.resource.limits ?? null;
        let releaseLimits: (() => Promise<void>) | null = null;
        if (limits !== null) {
          const column = notPlainChange(limits, values);
          if (column !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { column });
        }
        // A column a create on this table holds to plain text (a buyer's name) is held to it on every change that writes it.
        const unplain = notPlainOn(await recentPlainTextOn(meta, ok.key.connectionId), found.table.id, values);
        if (unplain !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { column: unplain });
        /*
         * What the change names anew is a row its caller may see: asked before anything is read through it, counted or
         * written, so a row that does not exist and one they may not see answer alike. What the row names already may
         * stay, and a row that is not theirs is told as such below.
         */
        const naming = namesToShow(found.view, found.table, found.resource, request.body.values, values, null);
        if (naming.length > 0) {
          let query = found.db.selectFrom(found.table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) query = query.where(found.db.dynamic.ref(column), '=', value as never);
          const stored = ((await inScope(query).executeTakeFirst()) as Row | undefined) ?? null;
          const unseen = stored === null ? null : await unseenName(ok, found, { ...stored, ...values }, naming.filter((column) => !sameValue(stored[column], values[column])));
          if (unseen !== null) {
            if (guessing) spendMiss(request, ok, unseen);
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', unseen.params);
          }
        }
        if (limits !== null && quote === 'save') {
          const charge = await chargeChange(challenges, { limits, key: capSecret, keyId: ok.key.keyId, connectionId: ok.key.connectionId, ref: request.params.ref, values, now: Date.now() });
          if (!charge.ok) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'As many of these as can be sent online today have been sent.');
          releaseLimits = charge.release;
        }
        /*
         * A person found by address on a change through the row's own link (a
         * friend accepting a ticket sent to them): the address the link was
         * emailed to, or the one written, finds or makes the person, and the
         * change links them — in its own values, so what the change sets off
         * (a new code, the holder's copies) sets off with it.
         */
        let madePerson: { table: ResolvedTable; row: Row; ref: string } | null = null;
        const finder = found.resource.findOrCreate ?? null;
        // A quote asks everything the save would refuse of the person — the link's address, the would-be row — and finds and makes nobody.
        if (finder !== null && ok.key.scope.claim?.own === true) {
          const people = await personTableOf(meta, found.view, ok.key.scope, ok.key.connectionId, finder.identityRef);
          if (people === null) {
            request.log.warn({ ref: request.params.ref, identity: finder.identityRef }, 'a change finds its person through an identity that does not sign in by link');
            await releaseLimits?.();
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
          let peek = found.db.selectFrom(found.table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) peek = peek.where(found.db.dynamic.ref(column), '=', value as never);
          const stored = ((await inScope(peek).executeTakeFirst()) as Row | undefined) ?? null;
          const addresses = ok.key.scope.claim.address ?? [];
          const address = Object.prototype.hasOwnProperty.call(values, finder.email) ? values[finder.email] : addresses.includes(finder.email) ? stored?.[finder.email] : undefined;
          const linked = stored?.[finder.link];
          /*
           * Only the address the link was opened for: a session that holds the
           * link while the row went on to another address (an offer that lapsed
           * and was sent to someone else) makes nobody, and links nobody.
           */
          const granted = (ok.session?.grant as Partial<TokenGrant> | undefined)?.addresses;
          /*
           * Found only on the save that makes the move it names (a ticket
           * accepted): any other save while the row has no person — a note, a
           * name — finds and makes nobody.
           */
          const moving = finder.on === undefined || (sameValue(finder.on.to, values[finder.on.column]) && !sameValue(finder.on.to, stored?.[finder.on.column]));
          if (stored !== null && (linked === null || linked === undefined) && addresses.length > 0 && plausibleAddress(address) && (ok.session?.kind !== 'token' || !Array.isArray(granted) || !granted.includes(grantAddress(address)))) {
            request.log.warn({ ref: request.params.ref }, 'a change through an own link names an address the link was not opened for');
            await releaseLimits?.();
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
          if (!moving) {
            // Nothing to find: the save goes on as any other change of the row.
          } else if (quote === 'dry' && stored !== null && (linked === null || linked === undefined) && plausibleAddress(address)) {
            try {
              const tableRights = privilegesOf(await manager.tablePrivilegesById(ok.key.connectionId), people.table.id);
              await checkPerson({ writes, identity: { ...target, table: people.table, rights: tableRights }, email: people.email, address, fill: fillOf(finder, { ...stored, ...values }), context });
            } catch (error) {
              if (error instanceof PersonRefused) {
                return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', UPDATE_NAMED.has(error.reason) ? { column: entryColumnOf(finder, people, error.column), reason: error.reason } : undefined);
              }
              return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
            }
          } else if (stored !== null && (linked === null || linked === undefined) && plausibleAddress(address)) {
            const tableRights = privilegesOf(await manager.tablePrivilegesById(ok.key.connectionId), people.table.id);
            const personTarget: WriteTarget = { ...target, table: people.table };
            // On MySQL the address's lock is taken before the transaction, as a create's is.
            const waits = await childWaitsFor(ok, finder.identityRef, people.table.id, address);
            const once = () =>
              withNamedLocks(personTarget, personLocks(personTarget, people.table.id, address), (tdb) =>
                resolvePerson({ writes, identity: { ...personTarget, db: tdb, rights: tableRights }, email: people.email, address, fill: fillOf(finder, { ...stored, ...values }), context, waits }),
              );
            let person;
            try {
              try {
                person = await once();
              } catch (error) {
                if (!(error instanceof PersonRaced)) throw error;
                person = await once();
              }
            } catch (error) {
              await releaseLimits?.();
              if (error instanceof PersonRefused) {
                return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.', UPDATE_NAMED.has(error.reason) ? { column: entryColumnOf(finder, people, error.column), reason: error.reason } : undefined);
              }
              if (error instanceof PersonTableUnusable) {
                request.log.warn({ ref: request.params.ref, why: error.why }, 'a change finds its person in a table that cannot be used for it');
                return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
              }
              if (error instanceof PersonRaced || lostRace(error)) return busy(reply);
              return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
            }
            if (person.link !== null) values[finder.link] = person.link;
            if (person.made !== null) madePerson = { table: people.table, row: person.made, ref: finder.identityRef };
          }
        }
        // A quote shows the rows below the row as the change moves them: the row as it stands, read plainly, to move them from.
        let quotedFrom: Row | null = null;
        if (quote === 'dry') {
          let peek = found.db.selectFrom(found.table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) peek = peek.where(found.db.dynamic.ref(column), '=', value as never);
          quotedFrom = ((await inScope(peek).executeTakeFirst()) as Row | undefined) ?? null;
        }
        // A number the server measures (time on a lesson): kept only as far as its clock since the last counted save allows.
        const measured = found.resource.measured;
        if (measured !== undefined && Object.prototype.hasOwnProperty.call(values, measured.column)) {
          let query = found.db.selectFrom(found.table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) query = query.where(found.db.dynamic.ref(column), '=', value as never);
          const stored = ((await inScope(query).executeTakeFirst()) as Row | undefined) ?? null;
          Object.assign(values, measureChange(measured, values, stored, new Date(), found.table.columns));
        }
        // The guest's files the change names: held for the row now, its own once the change is made. A quote holds none.
        const held = await holdUploads(reply, context, ok.key.connectionId, [{ table: found.table, uploads: new Set(found.resource.uploads ?? []), values, key: updatedRef.label }], quote === 'dry');
        if (held === null) {
          await releaseLimits?.();
          return reply;
        }
        try {
          outcome = await writes.update({
            target,
            pk,
            values,
            context,
            refine: inScope,
            // Only a hook reads the row first, and it reads it inside the
            // scope, so a hook never sees (and a refusal never reveals) a row
            // this caller could not update.
            load: async () => {
              let query = found.db.selectFrom(found.table.id).selectAll();
              for (const [column, value] of Object.entries(pk)) {
                query = query.where(found.db.dynamic.ref(column), '=', value as never);
              }
              return ((await inScope(query).executeTakeFirst()) as Row | undefined) ?? null;
            },
            skipIfNone: true,
            // A window read from moments is judged by the statement, holding the row.
            windows: publicWindows(found.resource.writableWhen, found.view, found.table, ok.key.scope.timezone),
            mapError: refuseWriteThrough(found.resource, 'update', found.table),
            mode: quote,
            // What the entry agrees its row must be (a stay's guests within what its room sleeps), on the row as changed.
            ...((found.resource.agrees?.length ?? 0) === 0 ? {} : { inside: (db: Kysely<SourceDatabase>, after: Row) => judgeEntryAgrees(db, found.view, found.table, found.resource, after) }),
            ...(expected === undefined || expectColumn === null
              ? {}
              : {
                  expect: async (_db: Kysely<SourceDatabase>, after: Row, adjusted?: readonly AdjustedOrder[]) => {
                    const places = placesOfColumn(found.view, found.table, expectColumn);
                    if (sameDecimal(after[expectColumn], expected.total, places)) return;
                    const total = toRatio(after[expectColumn]);
                    throw new PublicPriceChanged({ total: total === null ? null : ratioText(total, places), ...(await pricedAs(request, adjusted, { table: found.table, pk })) }, adjusted?.some((one) => one.heldBack !== undefined) === true);
                  },
                }),
            announce: async ({ before, after, effects, postings }) => {
              await auditWrite(
                request,
                ok,
                'public.record.update',
                {
                  ref: request.params.ref,
                  table: found.resource.table,
                  ...(mode === 'replace' ? { replace: true } : {}),
                },
                updatedRef,
              );
              await touchKey(ok.key.keyId);
              invalidateWidgetData(app, ok.key.connectionId, found.table.id);
              publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, {
                connectionId: ok.key.connectionId,
                table: found.table,
                action: 'update',
                pk,
                row: after,
              });
              await emitRecordEvent(app, {
                connectionId: ok.key.connectionId,
                table: found.table,
                action: 'update',
                entity: updatedRef,
                // As the save held the row and as it left it. A rule's `when`
                // evaluates on the after image, as for every other origin.
                before,
                after,
                origin: 'public',
              });
              // The rows a guest's move moved too (a stay's room), as changes of their own.
              await announceEffects(app, { connectionId: ok.key.connectionId, view: found.view, effects, origin: 'public', actor: { id: null, label: 'Public', kind: 'system' } });
              // And what the change handed to a ledger.
              await tellPostings(app, { connectionId: ok.key.connectionId, view: found.view, postings, origin: 'public', actor: { id: null, label: 'Public', kind: 'system' } });
            },
          });
        } catch (error) {
          // Nothing was sent on: what the limits counted for it is handed back, and the guest's files wait again.
          await releaseLimits?.();
          await held.release();
          if (guessing) spendMiss(request, ok, error);
          if (error instanceof PublicPriceChanged && error.missed) guesses.missed(request);
          if (error instanceof PublicPriceChanged) return fail(reply, 409, 'PUBLIC_PRICE_CHANGED', error.message, error.params);
          if (error instanceof PublicWriteRefused) {
            logRefused(request, request.params.ref, error, [found.table]);
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', error.message, error.params);
          }
          if (error instanceof PublicSlotRefused) return fail(reply, 409, error.code, error.message, error.params);
          if (lostRace(error)) return busy(reply);
          if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
          if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
          // A move an app's outbox refuses: named for the desk, never for a public caller.
          if (error instanceof OutboxMoveRefused) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          throw error;
        }

        // Zero rows means "no such record" whether it does not exist, is out of
        // scope, or belongs to somebody else. One answer for all three — and
        // for a row in any other state. The one exception is the caller's own
        // row that only its time window refused: that is told when it opens.
        // A person made for the change, heard of once it is done (they are the friend's, and real, even when nothing changed).
        if (madePerson !== null) await announcePerson(request, ok, madePerson.table, madePerson.row, madePerson.ref);
        // Changed: the guest's files are the row's own now. Nothing changed, or only a quote: they wait again.
        if (outcome.count === 0 || quote === 'dry' || outcome.after === null || outcome.after === undefined) await held.release();
        else await held.adopt([{ table: found.table, record: outcome.after }]);
        if (outcome.count === 0) {
          await releaseLimits?.();
          const early = await tooEarlyFor(found, pk, now, ok.key.scope.timezone);
          if (early !== null) return fail(reply, 409, 'PUBLIC_TOO_EARLY', 'Too early for this change; `at` is the time it waits for.', early);
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }

        const projected: Record<string, unknown> = {};
        // A quote shows figures only: no key, no running number, no code.
        const hidden = quote === 'dry' ? hiddenInQuote(found.view, found.table, [found.resource.clientKey]) : new Set<string>();
        // A code this change made (a ticket handed on) goes to the new holder, never back to the sender.
        for (const column of renewedBy(outcome, found.table.table.columns)) hidden.add(column);
        // Personal data this caller's read would never show: empty in the answer to a change too.
        const masked = maskedFrom(found.table, found.resource.expose, readsOwnPii(ok.key.scope, found.resource, ok.session, found.table, found.view));
        for (const column of found.resource.expose) if (!hidden.has(column)) projected[column] = masked.has(column) ? null : answered(found.table, column, outcome.after?.[column]);
        // What the row's holder alone reads stays theirs in the answer to a change too.
        const after = outcome.after ?? null;
        const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);
        const holders = withheld.expose.filter((column) => !found.resource.expose.includes(column) || !(column in projected));
        if (after !== null) await withheld.prepare(found.db, [after]);
        const shown = after === null ? projected : withheld.apply({ ...projected, ...Object.fromEntries(holders.map((column) => [column, after[column]])) });
        // A holder read only to decide is never answered.
        for (const column of [...holders, ...hidden]) if (!(column in projected)) delete shown[column];
        const data = wallTimesAsInstants(shown, found.table.columns, found.dialect);
        // A quote runs no before hook: said, as a quote of a create says it.
        if (quote === 'dry') {
          // A change of the dates of a row priced by the night: the nights it would then be made of.
          const nights = outcome.after === null ? undefined : await quoteNights(found.db, tableRulesFor({ view: found.view, table: found.table }), outcome.after, async () => (await connectionTenantConfig(meta, ok.key.connectionId))?.currency ?? null, (column) => projected[column] !== null && projected[column] !== undefined);
          // The rows below it the change moves (the extras that follow a stay's nights), as it would leave them.
          const children =
            outcome.after === null || quotedFrom === null
              ? undefined
              : await quoteChildren({
                  db: found.db,
                  dialect: found.dialect,
                  view: found.view,
                  scope: ok.key.scope,
                  session: ok.session,
                  readerKey: ok.key.purpose,
                  resource: found.resource,
                  table: found.table,
                  rules: tableRulesFor({ view: found.view, table: found.table }),
                  before: quotedFrom,
                  after: outcome.after,
                  currency: async () => (await connectionTenantConfig(meta, ok.key.connectionId))?.currency ?? null,
                  withholds: () => recentWithholdsOn(meta, ok.key.connectionId),
                  spell: (row, of) => wallTimesAsInstants(row, of.columns, found.dialect),
                  unmasked: (child) => readsOwnPii(ok.key.scope, child, ok.session, undefined, found.view),
                  // As the child's own list reads it: reachable through its parents, at its level, by its filters and its claim; never one read only with a code.
                  readable: (child, own) => {
                    if (child.unlockBy !== null && child.unlockBy !== undefined) return null;
                    if (child.level === 'verified' && ok.session?.level !== 'verified') return null;
                    if (!visibilityOf({ scope: ok.key.scope, resource: child, session: ok.session, view: found.view }).reachable) return null;
                    const claim = claimPredicateFor(child, ok.session);
                    if (!claim.reachable) return null;
                    return { predicate: combinePredicates(mandatoryAt(child.where, own, ok.key.scope.timezone), claim.predicate) };
                  },
                });
          const told = publicPostings(outcome.postings);
          if (told?.some((one) => one.reason === 'not-valid') === true) guesses.missed(request);
          return reply.send({ data, exact: !(await writes.wants('before', 'update', target, context)), ...(nights === undefined ? {} : { nights }), ...(children === undefined ? {} : { children }), ...(told === undefined ? {} : { postings: told }), ...(await pricedAs(request, outcome.adjusted, { table: found.table, pk })) });
        }
        return reply.send({ data, ...(await pricedAs(request, outcome.adjusted, { table: found.table, pk })) });
      };

    app.patch(
      '/public/records/:ref/:id',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          body: publicUpdateBody,
          response: {
            200: publicRecordReply,
            400: publicErrorReply,
            401: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      updateHandler('update'),
    );

    /*
     * A DRY RUN: the same write, tried and rolled back — every figure a save
     * would work out (a line's price, the tax, the total), and how the limits
     * it takes from stand; nothing kept, nothing held, no number, nothing
     * announced. Its own route (never a flag on the save's): no proof, the
     * read class, its own bucket, and no branch that could commit.
     */
    app.options('/public/records/:ref/dry-run', { schema: { hide: true } }, preflight);
    app.post(
      '/public/records/:ref/dry-run',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRefParams,
          body: publicDryRunBody,
          response: {
            200: publicDryRunReply,
            400: publicErrorReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read', { bucket: `${request.params.ref}#dry-run` });
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'create');
        if (found === null) return reply;
        if (found.resource.dryRun !== true || !treeEntry(found.resource)) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return treeWrite(request, reply, ok, found, 'dry', request.body);
      },
    );

    /** A dry run of a change: the guest's own row as the change would leave it — new dates, new nights, new total. */
    app.options('/public/records/:ref/:id/dry-run', { schema: { hide: true } }, preflight);
    app.post(
      '/public/records/:ref/:id/dry-run',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          // A price check is read so that it is refused: it goes with the save, never with a quote.
          body: publicUpdateBody,
          response: {
            200: publicChangeQuoteReply,
            400: publicErrorReply,
            401: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      updateHandler('update', 'dry'),
    );

    app.put(
      '/public/records/:ref/:id',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          body: publicWriteBody,
          response: {
            200: publicRecordReply,
            400: publicErrorReply,
            401: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      updateHandler('replace'),
    );

    /*
     * DELETE ONE ROW BY KEY.
     *
     * The scope goes into the DELETE's own WHERE — never a lookup first and a
     * bare delete after (the TOCTOU window 28 phase 2 closed for updates). The
     * row IS read first, but through the same scope, and only so a before hook
     * sees an in-scope row and the audit row can carry what was removed.
     * Nothing a caller could not read is ever handed to a hook, so a hook's
     * refusal cannot become an existence oracle.
     *
     * Zero rows — absent, outside the predicate, somebody else's — is the one
     * 404, with no audit row and nothing announced. A foreign key the database
     * enforces is the one opaque `PUBLIC_WRITE_REFUSED`, no constraint name.
     * The reply is `{ data: {} }`, as `DELETE /public/session` answers.
     *
     * A row removed only in the state its endpoint names (`writable_when`, a
     * draft) is held to it in the same WHERE, as a change is: an ordered
     * design is the same 404 as a design that is not there. A removal gives
     * no reason. The row's files go to the bin, as a staff delete sends them.
     */
    app.delete(
      '/public/records/:ref/:id',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          response: {
            200: publicRecordReply,
            400: publicErrorReply,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'delete');
        if (found === null) return reply;

        let pk;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }

        const predicate = combinePredicates(found.predicate, updatableState(found.resource, found.table, ok.key.scope.timezone));
        const inScope = <Q extends { where: (...args: never[]) => Q }>(query: Q): Q =>
          predicate === null
            ? query
            : (query.where as (factory: (eb: never) => unknown) => Q)((eb) =>
                compileFilter(
                  eb,
                  {
                    view: found.view,
                    table: found.table,
                    canReadPii: false,
                    dynamic: found.db.dynamic,
                    dialect: found.dialect,
                  },
                  predicate,
                ),
              );
        const target: WriteTarget = {
          connectionId: ok.key.connectionId,
          view: found.view,
          table: found.table,
          db: found.db,
          dialect: found.dialect,
          // The venue's clock is the key's scope's, as for every public date.
          timezone: ok.key.scope.timezone,
        };
        const deletedRef: RecordRef = {
          connectionId: ok.key.connectionId,
          table: found.table.id,
          pk,
          label: pkLabel(found.table, pk),
        };
        let count;
        try {
          count = await writes.delete({
            target,
            pk,
            context: await publicWriteContext(request, ok),
            refine: inScope,
            load: async () => {
              let query = found.db.selectFrom(found.table.id).selectAll();
              for (const [column, value] of Object.entries(pk)) {
                query = query.where(found.db.dynamic.ref(column), '=', value as never);
              }
              return ((await inScope(query).executeTakeFirst()) as Row | undefined) ?? null;
            },
            skipIfNone: true,
            mapError: refuseWrite,
            announce: async (_count, before) => {
              await auditWrite(
                request,
                ok,
                'public.record.delete',
                {
                  ref: request.params.ref,
                  table: found.resource.table,
                  // What was removed, masked as any staff reader without the
                  // PII grant would see it, and with no code in it.
                  before: before === null ? null : keptRow(before, found.table),
                  // A table that asks why a row goes: a public removal gives no reason.
                  ...reasonEntry(found.table, null),
                },
                deletedRef,
              );
              await touchKey(ok.key.keyId);
              invalidateWidgetData(app, ok.key.connectionId, found.table.id);
              publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, {
                connectionId: ok.key.connectionId,
                table: found.table,
                action: 'delete',
                pk,
                row: null,
              });
              await emitRecordEvent(app, {
                connectionId: ok.key.connectionId,
                table: found.table,
                action: 'delete',
                entity: deletedRef,
                before,
                after: null,
                origin: 'public',
                // Kept, where the table keeps its removed rows, as removed by the key, with no reason.
                reason: null,
                by: { kind: 'api-key', id: null, label: `public:${ok.key.keyId}` },
              });
              // What the row owned goes with it: its files to the bin, as a staff delete sends them.
              if (before !== null) await deps.files?.trashForRecord({ connectionId: ok.key.connectionId, table: found.table.id, entity: deletedRef, row: before, ruled: ruledBlocksOf(found.table.columns.values()) });
            },
          });
        } catch (error) {
          if (error instanceof PublicWriteRefused) {
            logRefused(request, request.params.ref, error, [found.table]);
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', error.message, error.params);
          }
          if (error instanceof PublicSlotRefused) return fail(reply, 409, error.code, error.message, error.params);
          if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
          if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
          // A move an app's outbox refuses: named for the desk, never for a public caller.
          if (error instanceof OutboxMoveRefused) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          throw error;
        }
        if (count === 0) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return reply.send({ data: {} });
      },
    );

    /*
     * BATCH: insert rows, and update rows by key, in
     * ONE transaction — all of them or none.
     *
     * - A row with no primary key is an INSERT, keyed by the server. A caller
     *   never inserts a key it chose, so there is no `ON CONFLICT` anywhere and
     *   no dialect gets a different answer.
     * - A row carrying its WHOLE primary key is an UPDATE of that row, with
     *   update-mode values and the scope predicate in the statement's own
     *   WHERE — PATCH by another door, so it needs `update` on the ref too.
     *   Unless every keyed row matches exactly one row, the whole batch rolls
     *   back with one opaque refusal: a row outside the scope and a row that
     *   does not exist must not be told apart (the membership oracle).
     *
     * A row refused BEFORE anything runs (a column it may not write, half a
     * key) is named by `params.index` — the caller's own data, no oracle. A
     * refusal from the database names nothing.
     */
    app.options('/public/records/:ref/batch', { schema: { hide: true } }, preflight);
    app.post(
      '/public/records/:ref/batch',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRefParams,
          body: publicBatchBody,
          response: {
            200: publicRecordReply,
            400: publicErrorReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const rows = request.body.rows;
        if (rows.length === 0 || rows.length > PUBLIC_BATCH_MAX) {
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', `A batch is 1 to ${String(PUBLIC_BATCH_MAX)} rows.`, {
            max: PUBLIC_BATCH_MAX,
          });
        }
        // A batch spends its row count against the endpoint's limit.
        const ok = await gate(request, reply, 'public-write', { cost: rows.length });
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'batch');
        if (found === null) return reply;
        const { resource, table } = found;
        // A code a guest types is tried one write at a time, where each miss is counted.
        if (rows.some((row) => typesCode(table, row as Row, found.view).length > 0)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'A code is applied one write at a time.');
        // A session's code is typed into one create at a time: no batch row names a coded session.
        const codedRow = rows.findIndex((row) => codedSessionNamed(ok.key.scope, resource.table, row as Row));
        if (codedRow !== -1) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That column is not writable here.', { index: codedRow });

        const refuseRow = (index: number, message: string, named: { column: string; reason: string } | null = null) =>
          fail(reply, 400, 'PUBLIC_WRITE_REFUSED', message, { index, ...(named ?? {}) });
        // A number the server measures is counted one save at a time, against its row.
        if (resource.measured !== undefined) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'Rows here are written one at a time.');
        // A proved resource takes its creates one at a time, each with its proof:
        // one proof must not buy a batch of rows.
        if (resource.humanCheck && hasVisitorReach(ok.key.kind) && !proofExcused(resource, ok.session) && rows.some((raw) => table.primaryKey.every((c) => !Object.prototype.hasOwnProperty.call(raw, c)))) {
          return fail(reply, 403, 'PUBLIC_PROOF_REQUIRED', 'Rows here are created one at a time.');
        }
        const keyColumns = table.primaryKey;
        const inserts: { index: number; values: Row }[] = [];
        const updates: { index: number; pk: Row; values: Row }[] = [];
        for (const [index, raw] of rows.entries()) {
          const named = keyColumns.filter((c) => Object.prototype.hasOwnProperty.call(raw, c));
          if (named.length === 0) {
            const values = prepareValues(resource, raw, ok.session, 'create', found.dialect, table.columns);
            if (values === null) return refuseRow(index, 'That column is not writable here.');
            if (unfilled(resource, values) !== null) return refuseRow(index, 'A value this write needs is missing.');
            const [choice] = choicesLeft(resource, table, values);
            if (choice !== undefined) return refuseRow(index, CHOICE_NEEDED, { column: choice, reason: 'choice-needed' });
            if (found.holding !== null && !holdingRow(found.holding, values)) return fail(reply, 403, 'PUBLIC_NOT_HOLDING', 'This is open to members only.', { index });
            // A name that is only a name, signed in or not, as for one create (a batch's creates pay no caps).
            const unplain = resource.anonymous === null ? null : notPlain(resource.anonymous, values);
            if (unplain !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { index, column: unplain });
            inserts.push({ index, values });
            continue;
          }
          if (named.length !== keyColumns.length || !resource.actions.has('update')) {
            return refuseRow(index, 'A row may carry its whole key only to update it.');
          }
          const pk: Row = {};
          const rest: Row = {};
          for (const [column, value] of Object.entries(raw)) {
            if (keyColumns.includes(column)) pk[column] = value;
            else rest[column] = value;
          }
          // A key is read with, before any write: U+0000 in it is refused here, named as a value would be.
          const badKey = Object.keys(unstorableText(pk) ?? {})[0];
          if (badKey !== undefined) return refuseRow(index, 'A value was refused.', { column: badKey, reason: 'invalid-character' });
          const values = prepareValues(resource, rest, ok.session, 'update', found.dialect);
          if (values === null) return refuseRow(index, 'That column is not writable here.');
          // A column a create on this table holds to plain text is held to it on every change that writes it.
          const unplainChange = notPlainOn(await recentPlainTextOn(meta, ok.key.connectionId), table.id, values);
          if (unplainChange !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { index, column: unplainChange });
          if (unfilled(resource, values) !== null) return refuseRow(index, 'A value this write needs is missing.');
          // Refused by the scope compiler already; stated here too, where the batch's rows are written.
          if (parentOf(resource) !== null) return refuseRow(index, 'A row may carry its whole key only to update it.');
          updates.push({ index, pk, values });
        }

        // Only updates are in this batch's WHERE: the state a row must be in joins the scope there.
        const predicate = combinePredicates(found.predicate, updatableState(resource, table, ok.key.scope.timezone));
        const inScope = <Q extends { where: (...args: never[]) => Q }>(query: Q): Q =>
          predicate === null
            ? query
            : (query.where as (factory: (eb: never) => unknown) => Q)((eb) =>
                compileFilter(
                  eb,
                  { view: found.view, table, canReadPii: false, dynamic: found.db.dynamic, dialect: found.dialect },
                  predicate,
                ),
              );
        const target: WriteTarget = {
          connectionId: ok.key.connectionId,
          view: found.view,
          table,
          db: found.db,
          dialect: found.dialect,
          timezone: ok.key.scope.timezone,
        };
        const context = await publicWriteContext(request, ok);

        /*
         * Fill, before hooks and column rules, per row, before the transaction.
         * A hook sees an update's row only as this caller's scope shows it; a
         * keyed row the scope cannot see refuses the batch like any other.
         */
        const loadInScope = async (pk: Row): Promise<Row | null> => {
          let query = found.db.selectFrom(table.id).selectAll();
          for (const [column, value] of Object.entries(pk)) {
            query = query.where(found.db.dynamic.ref(column), '=', value as never);
          }
          return ((await inScope(query).executeTakeFirst()) as Row | undefined) ?? null;
        };
        let preparedInserts;
        let preparedUpdates;
        // What each row names is a row its writer may see, as for one row: asked before anything is read through it.
        for (const { index, values } of inserts) {
          if ((await unseenName(ok, found, values, namesToShow(found.view, table, resource, rows[index] ?? {}, values, found.holding))) !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        }
        for (const { index, pk, values } of updates) {
          const naming = namesToShow(found.view, table, resource, rows[index] ?? {}, values, null);
          const stored = naming.length === 0 ? null : await loadInScope(pk);
          if (stored !== null && (await unseenName(ok, found, { ...stored, ...values }, naming.filter((column) => !sameValue(stored[column], values[column])))) !== null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        }
        try {
          preparedInserts = await writes.beforeEach('create', target, context, inserts.map((r) => ({ values: r.values })));
          const planned: PlannedRow[] = [];
          const hooked = await writes.wants('before', 'update', target, context);
          /*
           * A rule judged on the row as stored (a column required while another
           * holds a value, a stamp, a formula) reads it through the caller's
           * scope too: read without it, a refusal would tell a stranger what a
           * row they cannot see holds.
           */
          const rules = tableRulesFor({ view: found.view, table });
          const judged = hooked || needsStored(rules);
          for (const u of updates) {
            const record = judged || sendsMisfit(rules, u.values, found.dialect) ? await loadInScope(u.pk) : undefined;
            if (record === null) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
            planned.push({ match: u.pk, values: u.values, record });
          }
          preparedUpdates = await writes.beforeEach('update', target, context, planned);
        } catch (error) {
          if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
          if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
          // A move an app's outbox refuses: named for the desk, never for a public caller.
          if (error instanceof OutboxMoveRefused) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          // A table whose rows each hold a time slot takes them one at a time.
          if (error instanceof GuardedBatchError) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          // Any other refusal of a row (a balance kept at zero, too many rows following one, a column the role may not
          // write): the one opaque answer, never an unavailable server.
          if (error instanceof AppError && error.statusCode < 500) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          throw error;
        }
        // A value refused for itself, in a column this entry writes, is named as for one row.
        for (const [i, row] of preparedInserts.entries()) {
          if (row.issues !== null) return refuseRow((inserts[i] as { index: number }).index, 'A value was refused.', namedIn(row.issues, { writable: resource.writable, reasons: CREATE_NAMED }));
        }
        for (const [i, row] of preparedUpdates.entries()) {
          if (row.issues !== null) return refuseRow((updates[i] as { index: number }).index, 'A value was refused.', namedIn(row.issues, { writable: resource.writable, reasons: UPDATE_NAMED }));
        }

        // Each row a batch makes is counted for who makes it, where another entry limits what one person makes of the table.
        const mine = inserts.length === 0 ? [] : personChargesOf(ok, found, request.params.ref, [{ table: table.id, rows: inserts.length - 1 }]);
        const counted = mine.length === 0 ? null : await chargePeople(challenges, mine, Date.now());
        if (counted !== null && !counted.ok) return personLimit(reply, counted.per);

        interface Written {
          created: Row[];
          updated: { pk: Row; before: Row | null; after: Row | null }[];
        }
        let written: Written;
        try {
          const writeRows = async (tdb: Kysely<SourceDatabase>): Promise<Written> => {
            const created: Row[] = [];
            for (const [i, row] of preparedInserts.entries()) {
              // A child's rows: every reference each one makes, checked here, on this transaction.
              if (parentOf(resource) !== null) {
                const raw = rows[(inserts[i] as { index: number }).index] ?? {};
                const allowed = await referencesAllowed({
                  db: tdb,
                  dialect: found.dialect,
                  view: found.view,
                  scope: ok.key.scope,
                  session: ok.session,
                  holdsOf: found.holdsOf,
                  resource,
                  table,
                  values: row.values,
                  supplied: new Set(Object.keys(raw)),
                });
                if (!allowed) throw new PublicWriteRefused();
              }
              // A copy that follows its parent, read again from the parent as held.
              const inserted = await insertRow(tdb, found.dialect, table, await writes.followed({ ...target, db: tdb }, tdb, row.values));
              await writes.startsNew({ ...target, db: tdb }, [row.values], [inserted]);
              // Inside the window its entry reads from the parent it names, as for one create.
              if (parentOf(resource) !== null) await judgeCreateWindows({ db: tdb, view: found.view, table, writableWhen: resource.writableWhen, row: inserted, zone: ok.key.scope.timezone });
              created.push(inserted);
            }
            const updated: { pk: Row; before: Row | null; after: Row | null }[] = [];
            for (const [i, row] of preparedUpdates.entries()) {
              const pk = (updates[i] as { pk: Row }).pk;
              // A window read from moments is judged by the statement, holding the row, as for one change.
              const readied = withPublicWindows(row.values, resource.writableWhen, found.view, table, ok.key.scope.timezone);
              // The row as it stood, read holding it: what its followers and the rules that watch a change compare with, and what its own amounts are worked out from.
              const turn = await writes.heldRow({ ...target, db: tdb }, { action: 'update', pk, values: readied, context });
              const before = turn.before ?? null;
              const count = await updateRows(tdb, found.dialect, table, turn.values, pk, inScope);
              if (count !== 1) throw new PublicWriteRefused();
              updated.push({ pk, before, after: (await fetchByPk(tdb, table, pk)) ?? null });
            }
            return { created, updated };
          };
          // The write service's own transaction, holding every series without gaps the new rows number in first; the
          // totals the rows feed (what an order costs) and the rows that follow them are brought into step in it.
          written = await writes.inBatch(target, {
            rows: [...preparedInserts.map((row) => ({ values: row.values })), ...preparedUpdates.map((row, i) => ({ pk: (updates[i] as { pk: Row }).pk, values: row.values }))],
            context,
            series: true,
            run: writeRows,
            written: ({ created, updated }) => [
              { action: 'create', rows: created.map((record, i) => ({ record, before: null, left: (row) => void (created[i] = row) })) },
              { action: 'update', rows: updated.flatMap((u) => (u.after === null ? [] : [{ record: u.after, before: u.before, left: (row) => void (u.after = row) }])) },
            ],
          });
        } catch (error) {
          await counted?.release();
          // Two writers at once, the engine giving this one up: the same batch a moment later goes through.
          if (lostRace(error)) return busy(reply);
          // A keyed row that matched nothing, or a constraint the database
          // enforced: one opaque answer, no index, no name.
          return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        }

        const pkOf = (row: Row): Row => Object.fromEntries(keyColumns.map((c) => [c, row[c]]));
        await auditWrite(request, ok, 'public.record.batch', {
          ref: request.params.ref,
          table: resource.table,
          created: written.created.length,
          updated: written.updated.length,
          pks: [...written.created.map(pkOf), ...written.updated.map((u) => u.pk)],
        });
        await touchKey(ok.key.keyId);
        invalidateWidgetData(app, ok.key.connectionId, table.id);
        const hub = app.hasDecorator('realtime') ? app.realtime : null;
        const rehearsedBy = written.created.length === 0 ? null : await rehearsing(request);
        for (const row of written.created) {
          const pk = pkOf(row);
          await enterRehearsed(request, ok, { connectionId: ok.key.connectionId, db: found.db, dialect: found.dialect, table }, pk, rehearsedBy);
          publishPublicWrite(hub, { connectionId: ok.key.connectionId, table, action: 'create', pk, row });
          await emitRecordEvent(app, {
            connectionId: ok.key.connectionId,
            table,
            action: 'create',
            entity: { connectionId: ok.key.connectionId, table: table.id, pk, label: pkLabel(table, pk) },
            before: null,
            after: row,
            origin: 'public',
          });
        }
        for (const u of written.updated) {
          publishPublicWrite(hub, { connectionId: ok.key.connectionId, table, action: 'update', pk: u.pk, row: u.after });
          await emitRecordEvent(app, {
            connectionId: ok.key.connectionId,
            table,
            action: 'update',
            entity: { connectionId: ok.key.connectionId, table: table.id, pk: u.pk, label: pkLabel(table, u.pk) },
            before: u.before,
            after: u.after,
            origin: 'public',
          });
        }
        // The rows the batch's moves moved too (a stay's room), as changes of their own.
        // …and the parents its new rows moved (`moveOnCreate`).
        await announceEffects(app, { connectionId: ok.key.connectionId, view: found.view, effects: [...preparedInserts.flatMap((row) => effectsOf(row.values)), ...preparedUpdates.flatMap((row) => effectsOf(row.values))], origin: 'public', actor: { id: null, label: 'Public', kind: 'system' } });
        await writes.afterEach('create', target, context, written.created.map((record) => ({ record, before: null })), { settled: true });
        await writes.afterEach(
          'update',
          target,
          context,
          written.updated.filter((u) => u.after !== null).map((u) => ({ record: u.after as Row, before: u.before })),
          { settled: true },
        );
        return reply.send({
          data: { count: rows.length, created: written.created.length, updated: written.updated.length },
        });
      },
    );

    /* ---------------------------------------------------------------- claim */

    app.post(
      '/public/claim',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: publicClaimBody,
          response: {
            200: publicClaimReply,
            401: publicErrorReply,
            403: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-claim', { proof: 'claim' });
        if (ok === null) return reply;

        const claim = ok.key.scope.claim;
        if (claim === null || claim === undefined) {
          return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        }
        /*
         * Only `lookup` is implemented. `email-code` needs SMTP and `external`
         * is declared-and-unimplemented so the durable path is additive — both
         * answer the SAME code as an unsupported key rather than advertising
         * which tier the operator configured.
         */
        if (claim.strategy !== 'lookup') {
          return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        }

        const found = await resolveResource(request, reply, ok, claim.ref, 'read', {
          bypassClaimGate: true,
        });
        if (found === null) return reply;

        const claimed = await findClaim({
          db: found.db,
          table: found.table,
          resource: found.resource,
          scope: ok.key.scope,
          match: request.body.match,
          view: found.view,
          dialect: found.dialect,
        });
        // ONE code for no match, several matches, a missing factor and an extra
        // one. Anything finer turns a two-factor check into two one-factor ones.
        if (claimed === null) {
          return fail(reply, 403, 'PUBLIC_CLAIM_NO_MATCH', 'That did not match.');
        }
        // What it was found by, as a keyed hash: the session lasts while its row still holds it (`foundSessionStillTheirs`).
        const grant = { ...claimed.grant, typed: typedDigest(addressSecret, found.table, claim.match, claimed.row) };

        const minted = generatePublicSessionToken();
        // At a kiosk, one patient after another: a found session lasts minutes, not half an hour.
        const expiresAt = Date.now() + (ok.key.requiresStaff !== null ? KIOSK_SESSION_TTL_MS : CLAIM_SESSION_TTL_MS);
        await sessions.create({
          keyId: ok.key.keyId,
          tokenHash: minted.tokenHash,
          grants: JSON.stringify(grant),
          expiresAt,
          // The person, by their row: what ends every session of theirs when their address changes.
          subject: subjectOf(ok.key.connectionId, found.table.id, grant.column, grant.value),
          surface: surfaceOfRequest(request),
        });
        await auditWrite(request, ok, 'public.claim', { ref: claim.ref });
        return reply.send({ data: { session: minted.token, expiresAt } });
      },
    );

    /* ------------------------------------------------------ the emailed code */

    /**
     * The found person's own row, read through the identity: exactly one, or
     * a refusal already sent. Only for a key whose claim sends a code, and a
     * session claimed through that identity.
     */
    const claimedPerson = async (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
    ) => {
      const claim = ok.key.scope.claim;
      const session = ok.session;
      // The code that raises a FOUND session. A person signed in by link never had a found session.
      if (claim === null || claim === undefined || claim.verify !== 'email-code' || claim.email === undefined) {
        fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        return null;
      }
      if (session === null || session.grant.ref !== claim.ref) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      const found = await resolveResource(request, reply, ok, claim.ref, 'read', { bypassClaimGate: true });
      if (found === null) return null;
      // Two rows under one value would let one mailbox open another person's record.
      const rows = (await found.db
        .selectFrom(found.table.id)
        .selectAll()
        .where((eb) => eb(found.db.dynamic.ref(session.grant.column), '=', session.grant.value))
        .limit(2)
        .execute()) as Row[];
      const row = rows.length === 1 ? (rows[0] as Row) : null;
      return {
        found,
        session,
        claim: { ...claim, email: claim.email },
        row,
        subject: subjectOf(ok.key.connectionId, found.table.id, session.grant.column, session.grant.value),
      };
    };

    app.options('/public/claim/code', { schema: { hide: true } }, preflight);
    app.options('/public/claim/verify', { schema: { hide: true } }, preflight);

    app.post(
      '/public/claim/code',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: publicCodeBody,
          response: {
            200: publicCodeReply,
            400: publicErrorReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await claimedPerson(request, reply, ok);
        if (person === null) return reply;
        const { session, subject, row } = person;
        const now = Date.now();
        const body = request.body;
        const current = row === null ? null : row[person.claim.email];

        if (body.purpose === 'email-change') {
          if (session.level !== 'verified') return fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
          // A session lifted by someone else must not move the address: a code confirmed minutes ago, or none of this.
          if (!(await challenges.markedSince(session.id, 'verified', now - STEP_UP_MS))) {
            return fail(reply, 403, 'PUBLIC_CODE_STEP_UP', 'Confirm a new code first.');
          }
          if (!plausibleAddress(body.email) || (typeof current === 'string' && current.trim().toLowerCase() === body.email.trim().toLowerCase())) {
            return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That address cannot be used.');
          }
          if ((await challenges.sentSince(subject, now - DAY_MS, 'email-changed')) >= EMAIL_CHANGES_DAY) {
            return fail(reply, 429, 'PUBLIC_EMAIL_CHANGE_LIMIT', 'The address was changed today already.');
          }
        }
        const address = body.purpose === 'verify' ? current : body.email;
        if (row === null || !plausibleAddress(address)) return fail(reply, 409, 'PUBLIC_CLAIM_NO_EMAIL', 'There is no address to send a code to.');

        // The person's own lock first: too many wrong codes today.
        if ((await challenges.failuresSince(subject, now - DAY_MS)) >= PERSON_FAILURES_DAY) {
          return fail(reply, 403, 'PUBLIC_CLAIM_LOCKED', 'Too many tries today. Ring the desk.');
        }
        const newest = await challenges.newestFor(session.id, body.purpose);
        if (newest !== null && newest.attempts >= CODE_TRIES && now - (newest.consumedAt ?? newest.createdAt) < CODE_LOCK_MS) {
          const retryAfter = Math.ceil((CODE_LOCK_MS - (now - (newest.consumedAt ?? newest.createdAt))) / 1000);
          return fail(reply, 429, 'PUBLIC_CODE_LOCKED', 'Too many tries. Wait a little, or ring the desk.', { retryAfter });
        }
        if (newest !== null && now - newest.createdAt < CODE_RESEND_MS) {
          return fail(reply, 429, 'PUBLIC_CODE_TOO_SOON', 'A code was sent a moment ago.', {
            retryAfter: Math.ceil((CODE_RESEND_MS - (now - newest.createdAt)) / 1000),
          });
        }
        if ((await challenges.countForSession(session.id)) >= CODES_PER_SESSION) {
          return fail(reply, 429, 'PUBLIC_CODE_LIMIT', 'No more codes can be sent here. Ring the desk.');
        }
        const sessionRow = await sessions.findById(session.id);
        const expiresAt = Math.min(now + CODE_TTL_MS, sessionRow?.expiresAt ?? now + CODE_TTL_MS);
        const answer = { data: { sentTo: maskAddress(address), resendAfter: CODE_RESEND_MS / 1000, expiresAt } };

        // Per person, across every session and key: over the cap the answer is
        // the same and nothing is sent, so a stranger learns nothing from it.
        const sent = async (since: number) =>
          (await challenges.sentSince(subject, since, 'verify')) + (await challenges.sentSince(subject, since, 'email-change'));
        if ((await sent(now - 15 * 60_000)) >= PERSON_CODES_15M || (await sent(now - DAY_MS)) >= PERSON_CODES_DAY) {
          await auditWrite(request, ok, 'public.claim.code.held', { ref: person.claim.ref, purpose: body.purpose });
          return reply.send(answer);
        }

        const code = newCode();
        const created = await challenges.create(
          {
            keyId: ok.key.keyId,
            ref: person.claim.ref,
            destinationHash: hashAddress(addressSecret, address),
            codeHash: hashCode(codeSecret, codeBinding({ sessionId: session.id, purpose: body.purpose, createdAt: now }), code),
            expiresAt,
            sessionId: session.id,
            purpose: body.purpose,
            newDestinationEnc: body.purpose === 'email-change' ? addressCrypto.encrypt(body.email.trim()) : null,
            subject,
          },
          now,
        );
        const locale = negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));
        const queued = await enqueueEmail(
          { meta, logger: request.log },
          {
            to: address.trim(),
            templateKey: SIGN_IN_CODE_TEMPLATE_KEY,
            account: true,
            locale,
            vars: { appName: (await senderOf(ok.key)).appName, code },
            // The code stays in Latin digits: it is typed back. The minutes are said.
            counts: { minutes: CODE_TTL_MS / 60_000 },
          },
        );
        // Nothing can be sent (no mail set up, the template switched off): the
        // code dies here rather than leaving someone typing at nothing.
        if (queued === null) {
          await challenges.consume(created.id);
          return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'A code cannot be sent right now. Ring the desk.');
        }
        await auditWrite(request, ok, 'public.claim.code', { ref: person.claim.ref, purpose: body.purpose });
        return reply.send(answer);
      },
    );

    app.post(
      '/public/claim/verify',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: publicVerifyBody,
          response: {
            200: publicVerifyReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            410: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await claimedPerson(request, reply, ok);
        if (person === null) return reply;
        const { session, subject, row, found } = person;
        const now = Date.now();
        const purpose = request.body.purpose;
        if ((await challenges.failuresSince(subject, now - DAY_MS)) >= PERSON_FAILURES_DAY) {
          return fail(reply, 403, 'PUBLIC_CLAIM_LOCKED', 'Too many tries today. Ring the desk.');
        }
        const open = await challenges.findOpen(session.id, purpose, now);
        if (open === null) return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new one.');
        // Charged before it is compared (`tryCode`): guesses in flight together get five compares between them.
        const tried = await tryCode(challenges, open, request.body.code, codeSecret, now);
        if (tried.outcome === 'expired') return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new one.');
        if (tried.outcome === 'wrong') return fail(reply, 403, 'PUBLIC_CODE_WRONG', 'That code isn’t right.', { triesLeft: tried.triesLeft });

        if (purpose === 'verify') {
          const expiresAt = now + VERIFIED_TTL_MS;
          // The address the code went to rides in the session, and is asked again as it is used (`foundSessionStillTheirs`).
          const grants = JSON.stringify({ ...session.grant, addr: open.destinationHash });
          if (!(await sessions.raise(session.id, 'verified', expiresAt, now, grants))) {
            return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'This session has ended. Start again.');
          }
          await challenges.mark({ keyId: ok.key.keyId, ref: person.claim.ref, sessionId: session.id, subject, purpose: 'verified' }, now);
          await auditWrite(request, ok, 'public.claim.verified', { ref: person.claim.ref });
          return reply.send({ data: { level: 'verified' as const, expiresAt } });
        }

        // An address change: once a day, and the old address always hears of it.
        if (row === null || session.level !== 'verified' || open.newDestinationEnc === null) {
          return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new one.');
        }
        if ((await challenges.sentSince(subject, now - DAY_MS, 'email-changed')) >= EMAIL_CHANGES_DAY) {
          return fail(reply, 429, 'PUBLIC_EMAIL_CHANGE_LIMIT', 'The address was changed today already.');
        }
        if (!(await isEmailConfigured(meta, null))) {
          return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'The address cannot be changed right now. Ring the desk.');
        }
        const oldAddress = row[person.claim.email];
        const newAddress = addressCrypto.decrypt(open.newDestinationEnc);
        const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column]]));
        const target: WriteTarget = {
          connectionId: ok.key.connectionId,
          view: found.view,
          table: found.table,
          db: found.db,
          dialect: found.dialect,
          timezone: ok.key.scope.timezone,
        };
        await writes.update({
          target,
          pk,
          values: { [person.claim.email]: newAddress },
          context: await publicWriteContext(request, ok),
          mapError: refuseWrite,
          announce: async () => {
            // Named by the row, never by the address.
            await auditWrite(request, ok, 'public.claim.email-changed', { ref: person.claim.ref }, {
              connectionId: ok.key.connectionId,
              table: found.table.id,
              pk,
              label: pkLabel(found.table, pk),
            });
            invalidateWidgetData(app, ok.key.connectionId, found.table.id);
          },
        });
        // What they hold by their key goes with them: the old mailbox's next owner must not be able to spend it.
        if (typeof oldAddress === 'string') {
          await moveHeldToAddress({ meta, db: found.db, keyOf: installedCustomerKey, log: request.log }, ok.key.connectionId, found.view, oldAddress, newAddress).catch((error: unknown) => {
            request.log.warn({ err: error }, 'what a person holds could not follow their new address');
          });
        }
        await challenges.mark({ keyId: ok.key.keyId, ref: person.claim.ref, sessionId: session.id, subject, purpose: 'email-changed' }, now);
        const locale = negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));
        if (plausibleAddress(oldAddress)) {
          const from = await senderOf(ok.key);
          // The closing line in the recipient's language: the practice's number when it has one.
          const lines = emailChangedLines((await translatorForLocale(meta, locale)).t, from.phone);
          await enqueueEmail(
            { meta, logger: request.log },
            {
              to: oldAddress.trim(),
              templateKey: EMAIL_CHANGED_TEMPLATE_KEY,
              account: true,
              locale,
              always: true,
              vars: {
                appName: from.appName,
                // The identity shows its person by its first column (a name).
                name: String(row[found.resource.expose[0] ?? ''] ?? ''),
                newEmail: maskAddress(newAddress),
                ...lines,
              },
            },
          );
        }
        // Every session of theirs ends, this one too: whoever else held one
        // must find them again, and so does the page (the reply says it ended).
        await sessions.removeBySubject(subject);
        return reply.send({ data: { level: 'lookup' as const, expiresAt: now, email: maskAddress(newAddress) } });
      },
    );


    /* ------------------------------------------------------- a row shared by link */
    /*
     * The code from the link's fragment opens that one row and what the key
     * declares with it — read-only, while the row is not stopped or expired.
     * An unknown code is the one 404; one stopped or expired is 410. Guessing
     * is held by the visitor's own rung (ten a minute) against 80 bits.
     */
    app.options('/public/claim/token', { schema: { hide: true } }, preflight);
    app.post(
      '/public/claim/token',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: tokenClaimBody,
          response: { 200: publicClaimReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-token');
        if (ok === null) return reply;
        const claim = tokenClaimOf(ok.key.scope);
        if (claim === null) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const found = await resolveResource(request, reply, ok, claim.ref, 'read', { bypassClaimGate: true });
        if (found === null) return reply;
        const grant = await resolveClaim({
          db: found.db,
          table: found.table,
          resource: found.resource,
          scope: ok.key.scope,
          match: { [claim.column]: request.body.token },
          view: found.view,
          dialect: found.dialect,
        });
        if (grant === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such link.');
        const row = (await found.db
          .selectFrom(found.table.id)
          .selectAll()
          .where(found.db.dynamic.ref(grant.column), '=', grant.value as never)
          .executeTakeFirst()) as Row | undefined;
        const now = new Date();
        if (row === undefined || !stillOpen(row, claim, found.table, ok.key.scope.timezone, now)) {
          return fail(reply, 410, 'LINK_EXPIRED', 'This link has been stopped or has expired.');
        }
        const minted = generatePublicSessionToken();
        const expiresAt = now.getTime() + CLAIM_SESSION_TTL_MS;
        await sessions.create({
          keyId: ok.key.keyId,
          tokenHash: minted.tokenHash,
          // The code it was opened with, hashed: a new code on the row closes this session. An own link's: the addresses it went to, too.
          grants: JSON.stringify({ ...grant, token: hashToken(normaliseToken(found.table, claim.column, request.body.token)), ...(claim.address === undefined ? {} : { addresses: addressesOf(row, claim.address, grantAddress) }) }),
          expiresAt,
          kind: 'token',
          // The owner's own link (emailed only to the row's own address, or handed once to whoever made it): verified.
          ...(ok.key.scope.claim?.own === true ? { level: 'verified' } : {}),
          subject: subjectOf(ok.key.connectionId, found.table.id, grant.column, grant.value),
          surface: surfaceOfRequest(request),
        });
        await auditWrite(request, ok, 'public.claim.token', { ref: claim.ref });
        return reply.send({ data: { session: minted.token, expiresAt, ...(ok.key.scope.claim?.own === true ? { level: 'verified' as const } : {}) } });
      },
    );

    /* --------------------------------------------------- the emailed sign-in link */
    /*
     * Four routes, one rule: nothing a caller sees depends on whether the
     * address belongs to anyone. `/claim/link` and `/resend` answer 202 before
     * any of that is known — the job does the rest — and `/peek` and
     * `/verify` answer one 410 for every link that cannot open a session.
     */
    /*
     * A support desk's links. The confirm link proves the address a ticket's
     * mail went to, once, for a day; a page shows it before the press
     * (`peek`) so a mail app that opens links to look at them spends
     * nothing. Every link that cannot be used answers one 410. A new personal
     * link is asked for with the old one's code and always answered 202: it
     * goes only to the ticket's own address, and only when that is proved.
     */
    app.options('/public/claim/row-confirm/peek', { schema: { hide: true } }, preflight);
    app.options('/public/claim/row-confirm/take', { schema: { hide: true } }, preflight);
    app.options('/public/claim/row-link/renew', { schema: { hide: true } }, preflight);
    /**
     * A session on a desk request's own link, for the one who just proved its
     * address: on the app's key whose claim opens a ticket by its link code
     * (as `/public/claim/token` opens one), bound to that code, so a new link
     * or a stopped one closes it at once. Null when the app has no such key,
     * or the request is not one its customer reads.
     */
    const deskLinkSession = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey },
      opened: { target: DeskTarget; ticketId: string; linkCode: string },
    ): Promise<{ code: string; key: string; session: string; expiresAt: number } | null> => {
      if (ok.key.managedBy === null) return null;
      const { target } = opened;
      const purposes = [...new Set((await keys.listManagedBy(ok.key.managedBy)).map((one) => one.purpose))];
      let linkKey: Awaited<ReturnType<typeof ownLinkKeyOf>> = null;
      let purpose: string | null = null;
      for (const one of purposes) {
        linkKey = await ownLinkKeyOf(ok, target.view, target.tickets, { column: 'link_code', key: one });
        if (linkKey !== null) {
          purpose = one;
          break;
        }
      }
      if (linkKey === null || purpose === null) return null;
      let pk: Row;
      try {
        pk = parseRecordId(target.tickets, opened.ticketId);
      } catch {
        return null;
      }
      const key = target.tickets.primaryKey[0]!;
      const row = (await target.db.selectFrom(target.tickets.id as never).selectAll().where(target.db.dynamic.ref(key), '=', pk[key] as never).executeTakeFirst()) as Row | undefined;
      const code = row?.['code'];
      if (row === undefined || row['link_code'] !== opened.linkCode || typeof code !== 'string' || !(row['portal_open'] === true || row['portal_open'] === 1 || row['portal_open'] === '1')) return null;
      const now = Date.now();
      const minted = generatePublicSessionToken();
      const expiresAt = now + CLAIM_SESSION_TTL_MS;
      await sessions.create(
        { keyId: linkKey.keyId, tokenHash: minted.tokenHash, expiresAt, kind: 'token', ...(linkKey.own ? { level: 'verified' } : {}), ...ownLinkSession(linkKey, ok, target.tickets, row, 'link_code'), surface: surfaceOfRequest(request) },
        now,
      );
      return { code, key: purpose, session: minted.token, expiresAt };
    };
    const deskOfKey = (key: ResolvedKey) => async (deskKey: string) => (parseDeskReaderKey(deskKey)?.connectionId === key.connectionId ? ((await deps.deskLinks?.target(deskKey)) ?? null) : null);

    app.post(
      '/public/claim/row-confirm/peek',
      { config: { rateLimitBucket: 'public' }, schema: { body: linkTokenBody, response: { 200: rowConfirmPeekReply, 401: publicErrorReply, 403: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link-verify');
        if (ok === null) return reply;
        const live = deps.deskLinks !== undefined && (await deps.deskLinks.links.peekConfirm({ keyId: ok.key.keyId, token: request.body.token, at: Date.now() }));
        if (!live) return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
        return reply.send({ data: {} });
      },
    );

    app.post(
      '/public/claim/row-confirm/take',
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: linkTokenBody, response: { 200: rowConfirmTakeReply, 401: publicErrorReply, 403: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link-verify');
        if (ok === null) return reply;
        const pressed = deps.deskLinks === undefined ? null : await deps.deskLinks.links.takeConfirmOpening(deskOfKey(ok.key), { keyId: ok.key.keyId, token: request.body.token, at: Date.now() });
        if (pressed === null || pressed.outcome === 'expired') return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
        // The address is proved: the request opens for the one who pressed, by a short session on its own link's key (never the link's code).
        const opened = pressed.opened === null ? null : await deskLinkSession(request, ok, pressed.opened).catch((error: unknown) => {
          request.log.warn({ err: error, keyId: ok.key.keyId }, 'a confirmed request could not be opened for its customer');
          return null;
        });
        await auditWrite(request, ok, 'public.claim.row-confirm', { outcome: pressed.outcome, opened: opened !== null });
        return reply.send({ data: { confirmed: true, ...(opened === null ? {} : { request: opened }) } });
      },
    );

    app.post(
      '/public/claim/row-link/renew',
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: rowLinkRenewBody, response: { 202: linkResendReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link', { proof: 'claim' });
        if (ok === null) return reply;
        // Whatever the code names, or nothing: the same answer, and the work is the desk's.
        await deps.deskLinks?.renew({ connectionId: ok.key.connectionId, keyId: ok.key.keyId, code: request.body.code, at: Date.now() }).catch((error: unknown) => request.log.warn({ err: error, keyId: ok.key.keyId }, 'a new personal link could not be asked for'));
        return reply.code(202).send({ data: {} });
      },
    );

    app.options('/public/claim/link', { schema: { hide: true } }, preflight);
    app.options('/public/claim/link/peek', { schema: { hide: true } }, preflight);
    app.options('/public/claim/link/verify', { schema: { hide: true } }, preflight);
    app.options('/public/claim/link/resend', { schema: { hide: true } }, preflight);

    /**
     * The key's link identity, and whether a link could be sent at all — mail
     * set up, and a public address to point it at. Asked the same way for
     * every request, before anything about an address; `null` has answered.
     */
    const linkReady = async (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }): Promise<boolean> => {
      const identity = linkIdentityOf(ok.key.scope);
      // A sign-in link is opened by a web page with the page's own key: a phone app signs people in with a code.
      if (identity === null || isPhoneAppKey(ok.key.kind)) {
        fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', identity === null ? 'This key does not support claims.' : 'A sign-in link opens in a web page. A phone app signs people in with a code.');
        return false;
      }
      /*
       * What the installation lacks is asked before the address typed is
       * looked at, and answered alike for all of them: it says nothing of
       * whose it is, and nobody waits for a mail that cannot come. The key's
       * own install: a later install's link opens its own guest side, not the
       * bare install's; of this request's surface.
       */
      const lacks = !(await isEmailConfigured(meta, null))
        ? 'mail'
        : (await guestBaseOfKey({ meta, hostFor: hostForOf(app) }, ok.key, requestSurfaces.get(request)?.id)) === null
          ? 'address'
          : null;
      if (lacks === null) return true;
      request.log.warn({ keyId: ok.key.keyId, app: ok.key.managedBy }, lacks === 'mail' ? 'sign-in link not sent: no mail service is set up' : 'sign-in link not sent: the app has no public address (map a customer domain or set the public origin)');
      if (lacks === 'address') await auditWrite(request, ok, 'public.claim.link.no-address', { ref: identity.ref });
      await tellLinkAway({ meta, hub: app.hasDecorator('realtime') ? app.realtime : undefined }, lacks, (await senderOf(ok.key)).appName, ok.key.installId ?? ok.key.managedBy ?? '', Date.now());
      fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'A sign-in link cannot be sent right now. Get in touch instead.');
      return false;
    };

    /** The language a link's email is written in: the one asked for, else the browser's, else the server's. */
    const linkLocale = async (request: FastifyRequest, lang: string | undefined): Promise<string> =>
      (lang === undefined ? null : negotiateLocale(lang)) ?? negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));

    /** Queue what an address decides, after this request has answered. */
    const queueLinkWork = async (payload: SignInLinkJob): Promise<void> => {
      if (app.hasDecorator('jobs')) {
        await app.jobs.enqueue({ kind: SIGN_IN_LINK_JOB_KIND, payload: payload as unknown as Record<string, unknown> });
        return;
      }
      // A server with no queue (a route test) does it just after answering.
      setImmediate(() => {
        void runSignInLinkJob({ ...linkDeps, waiting: sendWaiting, logger: app.log, hostFor: hostForOf(app) }, payload).catch((error: unknown) => {
          app.log.warn({ err: error }, 'sign-in link work failed');
        });
      });
    };

    /** The identity's table, for reading a link's person. */
    const linkFound = async (reply: FastifyReply, ok: { key: ResolvedKey }, identity: LinkIdentity) => {
      const view = await viewFor(ok.key.connectionId);
      let table: ResolvedTable | null = null;
      try {
        table = view === null ? null : view.table(identity.resource.table);
      } catch {
        table = null;
      }
      if (view === null || table === null) {
        fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
        return null;
      }
      let handle;
      try {
        handle = await manager.data(ok.key.connectionId);
      } catch (error) {
        if (!(error instanceof ConnectionDisabledError)) throw error;
        fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
        return null;
      }
      return { db: handle.db, dialect: handle.dialect, view, table, timezone: ok.key.scope.timezone };
    };

    /** An invitation opens only while its address is on its surface's list; any other link always may. */
    const stillInvited = async (opened: { challenge: { keyId: string; purpose: string; surface?: string | null | undefined; destinationHash: string } } & ({ invited: string } | object)): Promise<boolean> => {
      if (!('invited' in opened) || opened.challenge.purpose === OWN_ACCOUNT_PURPOSE) return true;
      // The install the invitation's key was made for: its list, never another install's.
      const installId = (await publicKeysRepo(meta).findById(opened.challenge.keyId))?.installId ?? null;
      return installId !== null && (await surfaceMembers.isMember(installId, opened.challenge.surface ?? MAIN_SURFACE, opened.challenge.destinationHash));
    };

    /**
     * The customer record of an invited address the shop has none for: made
     * through the sign-in identity's table as a guest's first order makes one
     * (the same checks, the same lock on the address), or the one another
     * request made a moment before. Null has answered.
     */
    const personAt = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      identity: LinkIdentity,
      found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string },
      address: string,
      fill: Readonly<Row> = {},
      waits = false,
    ): Promise<ResolvedPerson | null> => {
      const target: WriteTarget = { connectionId: ok.key.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone };
      const context = await publicWriteContext(request, ok);
      const rights = privilegesOf(await manager.tablePrivilegesById(ok.key.connectionId), found.table.id);
      const once = () => withNamedLocks(target, personLocks(target, found.table.id, address), (tdb) => resolvePerson({ writes, identity: { ...target, db: tdb, rights }, email: identity.email, address, fill, context, waits }));
      let made: ResolvedPerson;
      try {
        try {
          made = await once();
        } catch (error) {
          if (!(error instanceof PersonRaced)) throw error;
          made = await once();
        }
      } catch (error) {
        request.log.warn({ err: error, keyId: ok.key.keyId }, 'an invited customer could not be made');
        return null;
      }
      if (made.made !== null) await announcePerson(request, ok, found.table, made.made, identity.ref);
      return made;
    };

    /** The customer record of an address a surface's owner invited. Null has answered. */
    const makeInvitedPerson = async (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      identity: LinkIdentity,
      found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string },
      address: string,
    ): Promise<Row | null> => {
      if ((await personAt(request, ok, identity, found, address)) === null) {
        fail(reply, 409, 'SURFACE_INVITE_REFUSED', 'Your customer record could not be made. Ask the shop.');
        return null;
      }
      const person = await personByAddress({ ...found, identity, address, addressSecret });
      if (person === null) {
        fail(reply, 409, 'SURFACE_INVITE_REFUSED', 'Your customer record could not be made. Ask the shop.');
        return null;
      }
      return person;
    };

    /** Whether anybody on file has this address, in whatever letters. */
    const holderOf = async (found: { db: Kysely<SourceDatabase>; table: ResolvedTable }, column: string, address: string): Promise<boolean> =>
      (await found.db.selectFrom(found.table.id).select(sql<number>`1`.as('one')).where(sql`lower(trim(${sql.ref(column)}))`, '=', address as never).limit(1).executeTakeFirst()) !== undefined;

    /** The child a mailed link makes an address the own of, while everything that let it be sent still holds (`child-login.ts`); null for any other token. */
    const childLoginAt = async (ok: { key: ResolvedKey }, identity: LinkIdentity, found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string }, token: string, now: number) => {
      const challenge = await liveLinkChallenge({ meta, keyId: ok.key.keyId, token, now });
      const login = challenge === null ? null : childLoginOf({ crypto: addressCrypto, addressSecret }, challenge);
      const person = login === null ? null : await childOfLogin(ok.key.connectionId, identity, found, login, now);
      // Somebody's by now: it opens nothing, and is not used up either, so whoever asked sees nothing change.
      if (login !== null && person !== null && (await holderOf(found, identity.email, login.address))) return null;
      return challenge === null || login === null || person === null ? null : { challenge, login, person };
    };

    /** Writes the address a child accepted, where they still have none; the child with it, or null when it was somebody else's by then. */
    const takeChildLogin = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      identity: LinkIdentity,
      found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string },
      own: { login: ChildLogin; person: Row },
    ): Promise<Row | null> => {
      const { table } = found;
      const pk = Object.fromEntries(table.primaryKey.map((column) => [column, own.person[column]]));
      const address = own.login.address;
      if (await holderOf(found, identity.email, address)) return null;
      const done = await writes
        .update({
          target: { connectionId: ok.key.connectionId, view: found.view, table, db: found.db, dialect: found.dialect, timezone: found.timezone },
          pk,
          values: { [identity.email]: address },
          before: own.person,
          refine: (query) => query.where(found.db.dynamic.ref(identity.email) as never, 'is', null as never),
          skipIfNone: true,
          context: await publicWriteContext(request, ok),
          announce: async () => {
            await auditWrite(request, ok, 'public.guardian.login-taken', {}, { connectionId: ok.key.connectionId, table: table.id, pk, label: pkLabel(table, pk) });
            invalidateWidgetData(app, ok.key.connectionId, table.id);
          },
        })
        .catch((error: unknown) => {
          // Somebody else's in the same moment: the unique address kept one.
          if (isUniqueViolation(error)) return null;
          throw error;
        });
      const value = own.person[identity.column];
      return done === null || done.count === 0 || (typeof value !== 'string' && typeof value !== 'number') ? null : await personByKey({ ...found, identity, value });
    };

    /** A session for the person a link opened: verified from the start, pinned to their row. */
    const openLinkSession = async (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      identity: LinkIdentity,
      found: { db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; table: ResolvedTable; timezone: string },
      person: Row,
      how: 'link' | 'code',
      linkSurface: string | null,
      remember: RememberLimits | null = null,
    ): Promise<FastifyReply> => {
      const table = found.table;
      const value = person[identity.column];
      const email = person[identity.email];
      if (value === null || value === undefined || typeof email !== 'string') return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
      /*
       * THE LINK'S SURFACE, not the host it was opened on: the session is a
       * session there. On a surface that is not open to everyone it is an
       * ACCOUNT, which lasts weeks rather than half an hour.
       */
      const surfaceId = linkSurface ?? MAIN_SURFACE;
      const on = requestSurfaces.get(request);
      const settings = request.server.surfaceSettings == null ? null : await request.server.surfaceSettings.read();
      const surface = on === undefined || settings === null ? null : customerSurfaceOf(settings, on.address, surfaceId);
      const account = surface !== null && surface.audience !== 'open';
      const minted = generatePublicSessionToken();
      const now = Date.now();
      const expiresAt = now + (account ? ACCOUNT_SESSION_IDLE_MS : LINK_SESSION_IDLE_MS);
      // The address it was opened for rides in the session, and is asked again as it is used.
      const addr = hashAddress(addressSecret, email);
      await sessions.create(
        {
          keyId: ok.key.keyId,
          tokenHash: minted.tokenHash,
          grants: JSON.stringify({ ref: identity.ref, column: identity.column, value, addr }),
          expiresAt,
          level: 'verified',
          kind: account ? 'account' : 'link',
          // The person, by their row: what ends every session of theirs when their address changes.
          subject: subjectOf(ok.key.connectionId, table.id, identity.column, value),
          ...(surfaceId === MAIN_SURFACE ? {} : { surface: surfaceId }),
        },
        now,
      );
      /*
       * Asked once more now the session exists: a change of address that
       * landed between the link's check and this moment ended every session
       * of theirs but this one, which it could not yet see.
       */
      const again = typeof value === 'string' || typeof value === 'number' ? await personByKey({ ...found, identity, value }) : null;
      const still = again?.[identity.email];
      if (typeof still !== 'string' || hashAddress(addressSecret, still) !== addr) {
        await sessions.remove(minted.tokenHash);
        return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
      }
      /*
       * "Keep me signed in" ticked (LA13): a device, whose token renews this
       * session when it lapses. The session stays as short as any link's.
       */
      let device: { token: string; expiresAt: number } | null = null;
      if (remember !== null) {
        const made = generatePublicDeviceToken();
        const stored = await devices.create(
          {
            keyId: ok.key.keyId,
            tokenHash: made.tokenHash,
            grants: JSON.stringify({ ref: identity.ref, column: identity.column, value, addr }),
            subject: subjectOf(ok.key.connectionId, table.id, identity.column, value),
            ...(surfaceId === MAIN_SURFACE ? {} : { surface: surfaceId }),
            label: deviceLabel(request.headers['user-agent']),
            idleMs: remember.idleMs,
            capAt: now + remember.maxMs,
          },
          now,
        );
        device = { token: made.token, expiresAt: stored.expiresAt };
      }
      await auditWrite(request, ok, 'public.claim.link.verified', { ref: identity.ref, how, ...(surfaceId === MAIN_SURFACE ? {} : { surface: surfaceId }), ...(device === null ? {} : { remembered: true }) });
      // Where the session is a session: a page that opened the link on another surface's host goes there.
      const home = on === undefined || on.id === surfaceId ? null : await guestBaseOfKey({ meta, hostFor: hostForOf(app) }, ok.key, surfaceId);
      return reply.send({ data: { session: minted.token, expiresAt, level: 'verified' as const, surface: surfaceId, ...(home === null ? {} : { home }), ...(device === null ? {} : { device }) } });
    };

    app.post(
      '/public/claim/link',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: linkStartBody,
          response: { 202: linkStartReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link', { proof: 'claim' });
        if (ok === null) return reply;
        if (!(await linkReady(request, reply, ok))) return reply;
        const address = request.body.email;
        // The shape of an address only: nothing about whose it is.
        if (!plausibleAddress(address)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That address cannot be used.');
        const answer = { data: { sentTo: maskAddress(address) } };
        await queueLinkWork(startPayload(addressCrypto, ok.key.keyId, address, await linkLocale(request, request.body.lang), surfaceOfRequest(request)));
        return reply.code(202).send(answer);
      },
    );

    app.post(
      '/public/claim/link/resend',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: linkTokenBody,
          response: { 202: linkResendReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        // "Email me a new link": a link asked for like any other, to that link's own address only.
        const ok = await gate(request, reply, 'public-link', { proof: 'claim' });
        if (ok === null) return reply;
        if (!(await linkReady(request, reply, ok))) return reply;
        await queueLinkWork({ mode: 'resend', keyId: ok.key.keyId, tokenHash: hashLinkToken(request.body.token), locale: await linkLocale(request, undefined) });
        return reply.code(202).send({ data: {} });
      },
    );

    app.post(
      '/public/claim/link/peek',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          body: linkTokenBody,
          response: { 200: linkPeekReply, 401: publicErrorReply, 403: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        // The Continue page's greeting: the first name, nothing spent, no one signed in.
        const ok = await gate(request, reply, 'public-link-verify');
        if (ok === null) return reply;
        const identity = linkIdentityOf(ok.key.scope);
        if (identity === null) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const found = await linkFound(reply, ok, identity);
        if (found === null) return reply;
        const own = await childLoginAt(ok, identity, found, request.body.token, Date.now());
        if (own !== null) return reply.send({ data: { firstName: firstNameOf(own.person, identity, found.table, await declaredNameColumn(meta, found.view, ok.key, found.table)), newLogin: true as const } });
        const opened = await openLink({ deps: linkDeps, keyId: ok.key.keyId, token: request.body.token, identity, found, now: Date.now() });
        if (opened === null || !(await stillInvited(opened))) return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
        // An invitation for someone the shop has no record of yet greets nobody by name.
        if (opened.person === null) return reply.send({ data: { firstName: '' } });
        const declared = await declaredNameColumn(meta, found.view, ok.key, found.table);
        return reply.send({ data: { firstName: firstNameOf(opened.person, identity, found.table, declared) } });
      },
    );

    app.post(
      '/public/claim/link/verify',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: linkVerifyBody,
          response: { 200: linkVerifyReply, 401: publicErrorReply, 403: publicErrorReply, 409: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link-verify');
        if (ok === null) return reply;
        const identity = linkIdentityOf(ok.key.scope);
        if (identity === null) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const found = await linkFound(reply, ok, identity);
        if (found === null) return reply;
        const now = Date.now();
        const body = request.body;
        // "Keep me signed in" (LA13): only where the app offers it, and never on a screen anyone walks up to. Asked before the link is spent.
        let remember: RememberLimits | null = null;
        if (body.remember === true) {
          remember = rememberRefusal(ok.key) === null ? await rememberOf(ok.key) : null;
          if (remember === null) return fail(reply, 403, 'PUBLIC_REMEMBER_REFUSED', 'This page cannot keep you signed in.');
        }

        /*
         * A link (or its code) for another of this install's surfaces, used
         * on this one's address: a session opened here would be no session
         * where it is one, and the link spent. So nothing is spent and nobody
         * signed in: the page is told where the link opens (`home`, that
         * surface's address) and takes the same link, or code, there.
         * Decided on the link's challenge alone, before its person is read,
         * so a decoy's link answers exactly as a client's does. Null: use it
         * here (the same surface, a key with no surfaces, or a surface with
         * no address to send anyone to, as before).
         */
        const elsewhereOf = async (challenge: { surface?: string | null | undefined }): Promise<{ surface: string; home: string } | null> => {
          const on = requestSurfaces.get(request);
          const linkSurface = challenge.surface ?? MAIN_SURFACE;
          if (on === undefined || linkSurface === on.id) return null;
          const home = await guestBaseOfKey({ meta, hostFor: hostForOf(app) }, ok.key, linkSurface);
          return home === null ? null : { surface: linkSurface, home };
        };
        const sendElsewhere = (to: { surface: string; home: string }) => fail(reply, 409, 'SURFACE_ELSEWHERE', 'This link opens on another address of this shop: open it there.', to);

        if ('token' in body) {
          const live = requestSurfaces.get(request) === undefined ? null : await liveLinkChallenge({ meta, keyId: ok.key.keyId, token: body.token, now });
          const elsewhere = live === null ? null : await elsewhereOf(live);
          if (elsewhere !== null) return sendElsewhere(elsewhere);
          // A child's own sign-in, accepted: the address becomes theirs, and they are signed in with it.
          const own = await childLoginAt(ok, identity, found, body.token, now);
          if (own !== null) {
            const child = (await challenges.consume(own.challenge.id, now)) ? await takeChildLogin(request, ok, identity, found, own) : null;
            if (child === null) return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
            return openLinkSession(request, reply, ok, identity, found, child, 'link', own.challenge.surface ?? null, remember);
          }
          const opened = await openLink({ deps: linkDeps, keyId: ok.key.keyId, token: body.token, identity, found, now });
          // Used once: a second press, or a second tab, finds it used. An invitation only while its address is still on the list.
          if (opened === null || !(await stillInvited(opened)) || !(await challenges.consume(opened.challenge.id, now))) {
            return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
          }
          let person = opened.person;
          // An account of their own, chosen over a child's sign-in that waits for the address: that ends first, or it would keep them from being made.
          if ('invited' in opened && opened.challenge.purpose === OWN_ACCOUNT_PURPOSE) await endChildLoginsFor({ meta, addressSecret }, { connectionId: ok.key.connectionId, tableId: found.table.id }, opened.invited, now);
          if (person === null && 'invited' in opened) {
            // Invited, and not on file yet: their customer record is made (or found, made a moment ago) through the app's own sign-in identity.
            const made = await makeInvitedPerson(request, reply, ok, identity, found, opened.invited);
            if (made === null) return reply;
            person = made;
          }
          if (person === null) return fail(reply, 410, 'LINK_EXPIRED', 'This link has expired. Ask for a new one.');
          return openLinkSession(request, reply, ok, identity, found, person, 'link', opened.challenge.surface ?? null, remember);
        }

        /*
         * The code, on another device. Counted by the address typed — a
         * client's and a stranger's alike, since a stranger's address holds
         * the same decoy links a client's holds real ones — and locked after
         * ten wrong codes a day. The lock is this path's only: the link in the
         * mailbox still works.
         */
        const subject = linkSubject(hashAddress(addressSecret, body.email));
        // Counted before anything is compared, by a conditional step: guesses in flight together count once each.
        if (!(await challenges.chargeDailyTry(subject, ok.key.keyId, LINK_CODE_FAILURES_DAY, now))) {
          return fail(reply, 403, 'PUBLIC_CLAIM_LOCKED', 'Too many tries today. Use the link in the email instead.');
        }
        const open = await challenges.openLinks(subject, ok.key.keyId, now);
        // The right code of a link for another surface is kept unused, and the page sent there (`elsewhereOf`).
        const held: { to: { surface: string; home: string } | null } = { to: null };
        const keep = async (matched: { surface?: string | null | undefined }) => {
          held.to = await elsewhereOf(matched);
          return held.to !== null;
        };
        const tried = open.length === 0 ? ({ outcome: 'expired' } as const) : await tryLinkCode({ meta, codeSecret, open, code: body.code, now, keep });
        // A right code is no wrong one: the day's count is given back.
        if (tried.outcome === 'right' || tried.outcome === 'kept') await challenges.refundDailyTry(subject, now);
        if (tried.outcome === 'kept') return held.to === null ? fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new link.') : sendElsewhere(held.to);
        if (tried.outcome === 'expired') return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new link.');
        if (tried.outcome === 'wrong') return fail(reply, 403, 'PUBLIC_CODE_WRONG', 'That code isn’t right.', { triesLeft: tried.triesLeft });
        const opened = await personOfChallenge({ deps: linkDeps, identity, found }, tried.challenge);
        if (opened === null) return fail(reply, 410, 'PUBLIC_CODE_EXPIRED', 'That code has expired. Ask for a new link.');
        return openLinkSession(request, reply, ok, identity, found, opened.person, 'code', tried.challenge.surface ?? null, remember);
      },
    );

    /* ----------------------------------------------------------- a private file */
    /*
     * The file a column of a row names, read through the resource's whole
     * scope (`private-file.ts`). Everything that is not the caller's — no such
     * ref, a column not offered, a row outside the scope, a column naming no
     * Adminium file, a file gone, of another connection or held by another
     * row — is the one 404.
     */
    app.options('/public/files/:ref/:rowId/:column', { schema: { hide: true } }, preflight);
    app.get(
      '/public/files/:ref/:rowId/:column',
      {
        config: { rateLimitBucket: 'public' },
        schema: { params: privateFileParams, querystring: privateFileQuery, response: { 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        const column = request.params.column;
        const none = () => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const storage = deps.storage;
        if (storage === undefined || !(found.resource.files ?? []).includes(column)) return none();
        let pk;
        try {
          pk = parseRecordId(found.table, request.params.rowId);
        } catch {
          return none();
        }
        const byKey: RecordFilter[] = Object.entries(pk).map(([name, value]) => ({ column: name, op: 'eq', value }) as RecordFilter);
        const keyFilter: RecordFilter = byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey };
        let value: unknown;
        // A file a rule keeps for the row's holder (a pass handed on) is served to the holder alone, as its column reads.
        const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);
        try {
          // The row as the list would read it: the scope, the claim, the parent chain, the key.
          const result = await runList({
            db: readerFor(found, found.table, found.visibility),
            view: found.view,
            table: found.table,
            params: { limit: 1, count: 'none' },
            canReadPii: readsOwnPii(ok.key.scope, found.resource, ok.session, found.table, found.view),
            dialect: found.dialect,
            mandatory: combinePredicates(found.predicate, keyFilter) ?? keyFilter,
          ...heldAs(found.resource),
            // The holder columns a rule reads beside it; only the file column leaves.
            exposeColumns: [...new Set([column, ...withheld.expose])],
          });
          const row = result.data[0];
          if (row !== undefined) await withheld.prepare(found.db, [row]);
          value = row === undefined ? undefined : withheld.apply(row)[column];
        } catch {
          return none();
        }
        // One file of a text column; of a list (a hand-in's files), the one the page names, among those the row holds.
        const fileId = fileIdAsked(value, request.query.file);
        if (fileId === null) return none();
        const file = await filesRepo(meta).findById(fileId);
        if (
          file === null ||
          file.kind === SHIPPING_LABEL_FILE_KIND ||
          file.deletedAt !== null ||
          file.entityConnectionId !== ok.key.connectionId ||
          // The row the file is attached to, and no other, compared as stored: a column made to name another row's file, or a library file, serves nothing.
          file.attachedAt === null ||
          file.entityTable !== auditEntityKeyPart(found.table.id) ||
          file.entityId !== auditEntityKeyPart(pkLabel(found.table, pk))
        ) {
          return none();
        }
        // A mail's file: served only once its row has it, and as bare bytes unless it is a checked picture.
        const mail = file.kind === MAIL_FILE_KIND ? ((await deps.mailFileServed?.(file.id)) ?? null) : undefined;
        if (mail === null) return none();
        let opened;
        try {
          // A picture AI made leaves with the "made with AI" mark written in (`files/made-mark.ts`).
          const marked = await readMarked(storage, file, request.log);
          opened = marked === null ? await storage.open(file) : { stream: Readable.from([marked]), sizeBytes: marked.length };
        } catch {
          return none();
        }
        await touchKey(ok.key.keyId);
        reply.headers({
          ...privateFileHeaders(file, { download: mail === 'download' }),
          ...(carriesMadeMark(file) ? { etag: madeMarkTag(file.sha256) } : {}),
          'content-length': String(opened.sizeBytes),
          // A person's own file (an ID, a form they sent), read with their session: kept by no browser, as their rows are not.
          ...(ok.session === null ? {} : { 'cache-control': 'no-store' }),
        });
        // The typed reply describes the error shapes only; the bytes leave through the raw send.
        return reply.send(opened.stream as unknown as never);
      },
    );

    /* ---------------------------------------------------------- gated media */
    /*
     * A film, a recording or captions played by a signed link (`media.ts`):
     * the link is handed out for the file a media column of a row names, the
     * row read as the private file route above reads it; the link itself is
     * served to a player that sends no header.
     */
    type FoundRows = NonNullable<Awaited<ReturnType<typeof resolveResource>>>;
    /** One column of one row, as its entry's list would show it to this reader; undefined for a row they may not read. */
    const columnOfRow = async (found: FoundRows, ok: { key: ResolvedKey; session: PublicSessionContext | null }, rowId: string, column: string): Promise<{ pk: ReturnType<typeof parseRecordId>; value: unknown } | undefined> => {
      try {
        const pk = parseRecordId(found.table, rowId);
        const byKey: RecordFilter[] = Object.entries(pk).map(([name, value]) => ({ column: name, op: 'eq', value }) as RecordFilter);
        const keyFilter: RecordFilter = byKey.length === 1 ? (byKey[0] as RecordFilter) : { and: byKey };
        const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);
        const result = await runList({
          db: readerFor(found, found.table, found.visibility),
          view: found.view,
          table: found.table,
          params: { limit: 1, count: 'none' },
          canReadPii: readsOwnPii(ok.key.scope, found.resource, ok.session, found.table, found.view),
          dialect: found.dialect,
          mandatory: combinePredicates(found.predicate, keyFilter) ?? keyFilter,
          ...heldAs(found.resource),
          exposeColumns: [...new Set([column, ...withheld.expose])],
        });
        const row = result.data[0];
        if (row === undefined) return undefined;
        await withheld.prepare(found.db, [row]);
        return { pk, value: withheld.apply(row)[column] };
      } catch {
        return undefined;
      }
    };

    /**
     * What a signed link asks each time it is used: does its session still read that row through the entry, and does
     * the row still name the file. The entry's gate (the claim, the membership, the parent) is asked once for
     * everything one page shows, and shared for two seconds; nothing a request itself says (a child to act for) is
     * read, or one asking could answer for another.
     */
    const linkGates = briefMemory<FoundRows | null>();
    const linkRows = briefMemory<readonly string[]>();
    const namedNow: MediaRouteDeps['namedNow'] = (request, ok, { ref, rowId, column }) => {
      const reader = JSON.stringify([ok.key.keyId, ok.session?.id ?? null, ref]);
      return linkRows.ask(JSON.stringify([reader, rowId, column]), async () => {
        const unread = { code: () => unread, send: () => unread, header: () => unread, status: () => unread } as unknown as FastifyReply;
        const found = await linkGates.ask(reader, () => resolveResource(request, unread, ok, ref, 'read', { unlocked: true, themself: true }));
        if (found === null) return [];
        const value = (await columnOfRow(found, ok, rowId, column))?.value;
        const one = fileIdOf(value);
        return one === null ? fileIdsIn(value) : [one];
      });
    };

    const mediaFileOf = async (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      ref: string,
      rowId: string,
      column: string,
    ): Promise<MediaFileOf | MediaVideoOf | null | 'replied'> => {
      const found = await resolveResource(request, reply, ok, ref, 'read');
      if (found === null) return 'replied';
      if (!(found.resource.media ?? []).includes(column)) return null;
      const read = await columnOfRow(found, ok, rowId, column);
      if (read === undefined) return null;
      const { pk, value } = read;
      const entityTable = auditEntityKeyPart(found.table.id);
      const entityId = auditEntityKeyPart(pkLabel(found.table, pk));
      // A film on the video service: played only for the record and column it was uploaded for.
      if (typeof value === 'string' && isId(value.trim(), 'vid')) {
        if (deps.video === undefined) return null;
        const video = await deps.video.find(value.trim());
        if (video === null || video.connectionId !== ok.key.connectionId || video.entityTable !== entityTable || video.entityId !== entityId || video.column !== column) return null;
        await touchKey(ok.key.keyId);
        await firstAccessOf(meta, found.gave, 1, Date.now());
        return { kind: 'video', video, resource: found.resource, entityTable, entityId };
      }
      const fileId = fileIdOf(value);
      if (fileId === null) return null;
      const file = await filesRepo(meta).findById(fileId);
      if (
        file === null ||
        file.kind === SHIPPING_LABEL_FILE_KIND ||
        file.deletedAt !== null ||
        file.entityConnectionId !== ok.key.connectionId ||
        file.attachedAt === null ||
        file.entityTable !== entityTable ||
        file.entityId !== entityId
      ) {
        return null;
      }
      const mail = file.kind === MAIL_FILE_KIND ? ((await deps.mailFileServed?.(file.id)) ?? null) : undefined;
      if (mail === null) return null;
      await touchKey(ok.key.keyId);
      // A film opened by its link is opened, whether or not its list was read first.
      await firstAccessOf(meta, found.gave, 1, Date.now());
      return { file, mail, resource: found.resource, entityTable, entityId };
    };
    /** The rows of a page whose pictures a signed-in reader asks for: those they may read, and the files each names. */
    const picturedRows: MemberPictureDeps['rowsOf'] = async (request, reply, ok, ref, column, ids) => {
      const found = await resolveResource(request, reply, ok, ref, 'read');
      if (found === null) return 'replied';
      const asked = new Map<string, string>();
      const keys: RecordFilter[] = [];
      for (const id of ids) {
        try {
          const pk = parseRecordId(found.table, id);
          const label = pkLabel(found.table, pk);
          // One id that is no key of this table must not cost the page its other pictures.
          if (asked.has(label) || !keyFits(found.table, pk)) continue;
          asked.set(label, id);
          const parts = Object.entries(pk).map(([name, value]) => ({ column: name, op: 'eq', value }) as RecordFilter);
          keys.push(parts.length === 1 ? parts[0]! : { and: parts });
        } catch {
          // No key of this table: a row like any other that is not there.
        }
      }
      if (keys.length === 0) return [];
      const withheld = withholding(found.resource, ok.key.scope, ok.session, found.view, found.table, await declaredWithholds(ok.key.connectionId, found.resource), ok.key.purpose);
      const these: RecordFilter = keys.length === 1 ? keys[0]! : { or: keys };
      const result = await runList({
        db: readerFor(found, found.table, found.visibility),
        view: found.view,
        table: found.table,
        params: { limit: keys.length, count: 'none' },
        canReadPii: false,
        dialect: found.dialect,
        mandatory: combinePredicates(found.predicate, these) ?? these,
        ...heldAs(found.resource),
        exposeColumns: [...new Set([...found.table.primaryKey, column, ...withheld.expose])],
      });
      await withheld.prepare(found.db, result.data);
      const read = new Map(result.data.map((row) => [pkLabel(found.table, row), withheld.apply(row)[column]]));
      const pictured = [...asked].flatMap(([label, id]) => {
        const value = read.get(label);
        const one = fileIdOf(value);
        const files = one === null ? fileIdsIn(value) : [one];
        return files.length === 0 ? [] : [{ asked: id, tableId: found.table.id, entityId: label, files }];
      });
      // Pictures asked for are rows opened, as a read of the list is.
      await firstAccessOf(meta, found.gave, pictured.length, Date.now());
      return pictured;
    };
    const linkDoor: Pick<MediaRouteDeps, 'keyById' | 'keyRefusal' | 'sessionAlive'> = {
      keyById: async (keyId) => {
        const key = (await resolver.resolveId?.(keyId)) ?? null;
        return key === null ? null : withOpenDoors(meta, key);
      },
      keyRefusal: async (request, key) => {
        const refused = await keyRefusal(request, key);
        if (refused !== null) return refused;
        const onSurface = await requestSurfaceFor(request, key);
        if (onSurface !== null && (await comingSoonShuts(request, onSurface))) {
          return { status: 404, code: 'SURFACE_COMING_SOON', message: 'This address is not open yet.', params: { surface: onSurface.id } };
        }
        return null;
      },
      sessionAlive: async (request, sessionId, key, resource) => {
        const row = await sessions.findById(sessionId);
        if (row === null || row.keyId !== key.keyId) return null;
        const session = sessionOfRow(row);
        if (session === null) return null;
        /*
         * The link is a bearer pass the session minted; the session's own token never comes back through the gate
         * while it plays. So each piece asks of the session what the gate asks of every request: still its person's
         * (a shared row stopped, a found session's row changed, a link's address changed, a device ended), and its
         * surface's audience still holding it. One that is not ends here, as the gate would end it.
         */
        if (!(await sessionStillHeld(key, session))) {
          await sessions.remove(row.tokenHash);
          return null;
        }
        if (!(await audienceHolds(request, key, session, resource))) return null;
        // A film that plays is a session in use: it slides as a request through the gate does.
        if (sessionTouches.due(session.id) && !(await keepSession(key, session, slidesFromOf(session), Date.now()))) {
          await sessions.remove(row.tokenHash);
          return null;
        }
        return session;
      },
    };
    registerMemberPictures(app as unknown as FastifyInstance, {
      meta,
      storage: deps.storage,
      signingKey: pictureSecret,
      limiter,
      gate: (request, reply, ref) => gate(request, reply, 'public-read', { bucket: `${ref}#pictures` }),
      rowsOf: picturedRows,
      namedNow,
      belongs: async (file, key, resource, rowId) => {
        const view = await viewFor(key.connectionId);
        if (view === null) return false;
        try {
          const table = view.table(resource.table);
          return pictureFileFits(file, { connectionId: key.connectionId, tableId: table.id, entityId: pkLabel(table, parseRecordId(table, rowId)) });
        } catch {
          return false;
        }
      },
      pageAllowed: (origin) => allowed.has(origin),
      ...linkDoor,
      isEnabled,
      admit,
      fail,
      preflight,
      personal: (request) => personal.add(request),
    });
    registerMedia(app as unknown as FastifyInstance, {
      meta,
      storage: deps.storage,
      signingKey: mediaSecret,
      durations: mediaDurations,
      limiter,
      gate: (request, reply, limit) => gate(request, reply, limit),
      fileOf: mediaFileOf,
      namedNow,
      video: deps.video,
      ...linkDoor,
      mailFileServed: deps.mailFileServed,
      seatsAt: (ip) => classrooms.seatsAt(ip),
      applyCors,
      isEnabled,
      admit,
      fail,
      preflight,
      personal: (request) => personal.add(request),
    });

    /* ------------------------------------------------- a guest's file for a column */
    // One file a guest uploads for an app's file column, for their next write to name (`uploads.ts`).
    if (deps.uploads !== undefined) {
      await registerUploads(app as unknown as FastifyInstance, {
        meta,
        uploads: deps.uploads.store,
        proofKey: proofSecret,
        gate: (request, reply) => gate(request, reply, 'public-write'),
        resolve: async (request, reply, ok, ref) => {
          // The entry as a create through it reaches it, or a change where it makes none.
          const action = ok.key.scope.byRef.get(ref)?.actions.has('create') === true ? 'create' : 'update';
          const found = await resolveResource(request, reply, ok, ref, action);
          return found === null ? null : { resource: found.resource, table: found.table, view: found.view };
        },
        fail,
        preflight,
      });
    }

    /* ------------------------------------------------- a support desk's customer side */
    if (deps.desk !== undefined && deps.deskLinks !== undefined) {
      const deskTarget = deps.deskLinks.target;
      registerDeskPublic(app as unknown as FastifyInstance, {
        meta,
        door: deps.desk.door,
        help: deps.desk.help,
        target: (readerKey) => deskTarget(readerKey),
        viewFor,
        gate: (request, reply, limit) => gate(request, reply, limit),
        fail,
        preflight,
        auditWrite: (request, ok, action, changes) => auditWrite(request, ok, action, changes),
        proofKey: proofSecret,
        surfaceOf: (request) => requestSurfaces.get(request),
        counting: async () => deps.counter !== undefined && (await deps.counter.levelNow()) !== 'off',
        uploads: deps.uploads?.store,
        storage: deps.storage,
        mailFileServed: deps.mailFileServed,
      });
    }

    // Pictures anyone may see: an `<img>` sends no key or session (`pictures.ts`).
    registerPictures(app as unknown as FastifyInstance, { meta, manager, storage: deps.storage, isEnabled, limiter, resolver, crypto: addressCrypto, switches, viewFor, fail, preflight });
    // Product assets anyone's browser may load: a viewer's fetch or a font load sends no key or session (`assets.ts`).
    registerAssets(app as unknown as FastifyInstance, { meta, manager, storage: deps.storage, isEnabled, limiter, resolver, crypto: addressCrypto, switches, viewFor, fail, preflight });

    /* ------------------------------------------------ an add-on's public settings */
    /*
     * What a signed-in client may read of an add-on the app needs: the settings
     * its author marked for a browser (payment instructions). Never before a
     * verified sign-in on the app's own key — the customer config, public,
     * says only that the add-on is there.
     */
    app.options('/public/add-ons/:key/settings', { schema: { hide: true } }, preflight);
    app.get(
      '/public/add-ons/:key/settings',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: addOnSettingsParams,
          response: { 200: addOnSettingsReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        if (ok.session === null || ok.key.managedBy === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        if (ok.session.level !== 'verified') return fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
        const settings = await publicAddOnSettings(meta, ok.key.managedBy, request.params.key, ok.key.connectionId);
        if (settings === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        await touchKey(ok.key.keyId);
        return reply.send({ data: { settings } });
      },
    );

    /* ------------------------------------------------------------ human check */

    app.options('/public/challenge', { schema: { hide: true } }, preflight);

    app.get(
      '/public/challenge',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          querystring: publicChallengeQuery,
          response: { 200: publicChallengeReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        // Handed out for nothing: counted per visitor, never against the whole key.
        const ok = await gate(request, reply, 'public-read', { keyWide: false });
        if (ok === null) return reply;
        const purpose = request.query.purpose;
        const shut = shutOut.get(request);
        // A closed surface hands out the check for a write to an entry kept open everywhere, and nothing else.
        if (shut === 'closed' && purpose !== 'write') {
          const said = AUDIENCE_REFUSALS.closed;
          return fail(reply, said.status, said.code, said.message, { surface: requestSurfaces.get(request)?.id ?? MAIN_SURFACE });
        }
        // Solved on a surface shut to its visitor, it is spent only on an entry kept open everywhere (`proof.ts`).
        const everySurfaceOnly = shut !== undefined && purpose === 'write';
        return reply.send({ data: issueChallenge(proofSecret, ok.key.keyId, purpose, Date.now(), undefined, { everySurfaceOnly }) });
      },
    );

    /* ------------------------------------------------------------ documents */
    /*
     * Five routes, and every one of them names a gate — the route-table test
     * asserts exactly that, because this server has no ambient auth hook and a
     * `/public/*` route without a gate serves the operator's data to anybody who
     * asks.
     *
     * ─── WHAT A CLAIM REACHES ─────────────────────────────────────────────
     *
     * Two ways a document is the caller's: its own `claim` matches the session
     * (an intent they asked for), or its ENTITY is a row their claim reaches (an
     * invoice the operator drew for their order). Both are checked against the
     * session, never against anything in the request — and a document that is
     * neither answers 404, the same answer as one that does not exist.
     */
    app.options('/public/documents', { schema: { hide: true } }, preflight);
    app.options('/public/documents/render', { schema: { hide: true } }, preflight);
    app.options('/public/documents/:id', { schema: { hide: true } }, preflight);
    app.options('/public/documents/:id/content', { schema: { hide: true } }, preflight);
    app.options('/public/documents/:id/email', { schema: { hide: true } }, preflight);

    /*
     * Who sees which document, and which profile a render may use, live in
     * `./documents.ts`: the same connection, the key's own profiles, and a
     * resource that declares the kind and reaches the row.
     */
    const documentAccess = createDocumentAccess({
      meta,
      manager,
      viewFor,
      runtime: deps.documents?.runtime,
      unmasks: async (key, resource, session) => readsOwnPii(key.scope, resource, session, undefined, (await viewFor(key.connectionId)) ?? undefined),
      // A guardian acts on their own address, never on the student's whose row is read for them.
      provedAddress: async (asker) => (asker.session.guardian !== undefined ? null : provedAddressOf(asker.key.scope, asker.session, await claimedRowOf(asker), addressSecret)),
    });
    const visibleDocument = documentAccess.visibleDocument;

    /**
     * A render's own rungs, after the gate. A render is counted apart from
     * the key's writes: one client asking for statements in a loop spends
     * their own render allowance and the key's render allowance, never the
     * write allowance every other client's accept and approval share.
     */
    const renderAdmitted = (
      request: FastifyRequest,
      reply: FastifyReply,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
    ): boolean => {
      const visitor = { keyId: ok.key.keyId, ip: request.ip, sessionId: ok.session?.id, ref: DOCUMENT_RENDER_REF, kind: ok.key.kind };
      if (!admit(reply, limiter.hitEndpoint(visitor, DOCUMENT_RENDER_LIMITS.visitor))) return false;
      if (!hasVisitorReach(ok.key.kind)) return true;
      return admit(reply, limiter.hitEndpoint({ keyId: ok.key.keyId, ip: request.ip, ref: DOCUMENT_RENDER_REF, kind: 'server' }, DOCUMENT_RENDER_LIMITS.key));
    };

    const documentView = (row: DocumentRow) => ({
      id: row.id,
      kind: row.kind,
      number: row.number,
      status: row.status,
      delivery: row.delivery,
      format: row.format,
      locale: row.locale,
      createdAt: row.createdAt,
      hasContent: row.fileId !== null || row.htmlFileId !== null,
      hasXml: row.xmlFileId !== null,
      original: originalView(row),
      copy: row.copy,
    });


    /**
     * The door. Two shapes: draw from a row this claim reaches, or draw
     * from values the caller sends.
     *
     * The flag is checked BEFORE the shape, and its refusal is the same
     * `PUBLIC_REF_NOT_FOUND` an unknown resource gets: whether a deployment
     * can draw documents at all is not something a stranger holding a
     * publishable key gets to enumerate.
     */
    app.post(
      '/public/documents/render',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: publicDocumentRenderRequest,
          response: {
            200: publicDocumentReply,
            201: publicDocumentReply,
            400: publicErrorReply,
            401: publicErrorReply,
            403: publicErrorReply,
            404: publicErrorReply,
            409: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const body = request.body;
        /*
         * Two doors, two limits. A document of a signed-in person's own row
         * gates as a read without the key-wide write rung, then spends the
         * render's own rungs. A document drawn from values — which anybody
         * holding the key may ask for, and which stores a file every time —
         * stays on the write class, per address and for the whole key.
         */
        const fromRow = 'ref' in body;
        const ok = fromRow ? await gate(request, reply, 'public-read', { keyWide: false }) : await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        if (deps.documents === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        if (fromRow && !renderAdmitted(request, reply, ok)) return reply;

        if ('ref' in body) {
          /*
           * The PERSISTED shape. The claim must reach the row before anything
           * is drawn — a caller who cannot read a row must not be able to make
           * a document out of it, which would be a read through a side door.
           * And a document is a signed-in person's own: a resource with no
           * claim and no parent draws nothing, whatever it reads.
           */
          const found = await resolveResource(request, reply, ok, body.ref, 'read');
          if (found === null) return reply;
          if (ok.session === null || !documentAccess.personal(found.resource, ok.session)) {
            return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          }
          const drawable = await documentAccess.profileForRender(ok.key, found.resource, body);
          if (drawable === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          const { profile, when } = drawable;
          // A document prints what its author mapped: one that prints a column this session's read masks waits for the code, as that read does.
          if (!(await documentAccess.clearFor(ok.key, found.resource, ok.session, profile))) {
            return fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
          }
          // A key its column cannot hold is an unknown row, on every engine.
          const recordId = recordKeyOf(found.table, body.id);
          if (recordId === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          /*
           * What the document reads beside its row — a statement's invoices
           * and payments, a linked client — only as far as this session reads
           * those tables: at their level, through their filters.
           */
          const access = await documentAccess.sourceAccess({ key: ok.key, session: ok.session }, profile);
          if (access.state !== 'ok') {
            return access.state === 'level'
              ? fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.')
              : fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          }
          const row = await runList({
            // A child's row only under a parent this session reaches, as its record read asks.
            db: readerFor(found, found.table, found.visibility),
            view: found.view,
            table: found.table,
            params: { limit: 1, offset: 0, count: 'none' },
            canReadPii: false,
            dialect: found.dialect,
            mandatory:
              // In another state than the app opens this kind in, the row has no such document: nothing is drawn or kept.
              combinePredicates(
                combinePredicates(found.predicate, when),
                found.table.primaryKey.length === 1
                  ? { column: found.table.primaryKey[0]!, op: 'eq', value: recordId[found.table.primaryKey[0]!] }
                  : { and: found.table.primaryKey.map((c) => ({ column: c, op: 'eq' as const, value: recordId[c] })) },
              ) ?? undefined,
            exposeColumns: [...found.table.primaryKey],
            searchColumns: [],
          });
          if (row.data.length === 0) {
            return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          }

          /*
           * NO DELAY. The 60-second window exists so a person can take back a
           * write they made in the dashboard; a public caller pressing "send me
           * a copy" is asking for the thing itself, and waiting a minute to
           * start would be inexplicable, and an e2e case holds that.
           *
           * REUSED while the row is unchanged: the same click twice is one
           * file and one register row, answered 200 the second time.
           */
          const asker = { key: ok.key, session: ok.session };
          const outcome = await renderDocument(deps.documents, {
            profileId: profile.id,
            pk: recordId,
            actorKind: 'api-key',
            // The row was found standing as the kind asks (`when`): only whose its original is, is left to ask.
            isTheirs: async (original) => await documentAccess.drawnForThem(asker, found.resource, null, profile, original),
            ...(ok.key.scope.claim?.strategy === 'token' ? { byLink: true as const } : {}),
            reuse: true,
            readFilters: access.filters,
            // A row the session's parent reaches but somebody else now holds (a ticket sent on): drawn without what is theirs.
            withhold: withholdFor(await withholdsOn(meta, ok.key.connectionId), sessionReader(ok.key.scope, ok.session, found.view), ok.key.purpose),
            ...(body.period === undefined ? {} : { period: body.period }),
            ...(body.locale === undefined ? {} : { locale: body.locale }),
            ...(body.copy === undefined ? {} : { copy: body.copy }),
          });
          if (outcome.status === 'failed' && outcome.waiting === true) {
            return fail(reply, 409, 'PUBLIC_DOCUMENT_BEING_MADE', 'The document is being prepared. Ask again in a moment.');
          }
          // Its original was issued to somebody else: the one 404, as for that document itself.
          if (outcome.status === 'skipped' && outcome.reason === 'not-theirs') return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          if (outcome.status !== 'rendered') {
            return fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The document could not be drawn.');
          }
          return reply.code(outcome.reused === true ? 200 : 201).send({ data: documentView(outcome.document) });
        }

        // Drawing from values is an operator's door, off unless their key says so.
        if (!ok.key.scope.documents.create) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');

        /*
         * The INLINE shape. Everything the caller sends is a value; everything
         * that makes the document the OPERATOR's — the letterhead, the clock,
         * the currency, the number — is stamped by `renderIntent`, and the row
         * comes out `pending-review` so nothing is emailed unattended.
         */
        // The key is part of the claim: another key's session with the same
        // value never reads this document.
        const claim =
          ok.session === null
            ? undefined
            : { column: ok.session.grant.column, value: String(ok.session.grant.value), keyId: ok.key.keyId, ref: ok.session.grant.ref };
        const outcome = await renderIntent(deps.documents, {
          kind: body.kind,
          ...(body.locale === undefined ? {} : { locale: body.locale }),
          fields: body.fields,
          collections: body.collections,
          connectionId: ok.key.connectionId,
          ...(claim === undefined ? {} : { claim }),
          actorKind: 'api-key',
        });
        if (outcome.status !== 'rendered') {
          return fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The document could not be drawn.');
        }
        return reply.code(201).send({ data: documentView(outcome.document) });
      },
    );

    app.get(
      '/public/documents',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          querystring: publicDocumentsListQuery,
          response: {
            200: publicDocumentsReply,
            400: publicErrorReply,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        if (ok.session === null) {
          // No session, no claim, nothing visible. Same answer as absence.
          return reply.send({ data: [] });
        }
        const q = request.query;
        const after = decodeDocumentCursor(q.cursor);
        if (after === null) return fail(reply, 400, 'PUBLIC_QUERY_REFUSED', 'That cursor is not one this list gave out.');
        /*
         * One row's documents: its key is read the way the record routes read
         * it, against the resource's own table. An unknown ref lists nothing.
         */
        let only: Record<string, unknown> | undefined;
        if (q.ref !== undefined && q.id !== undefined) {
          const resource = ok.key.scope.byRef.get(q.ref);
          const view = resource === undefined ? null : await viewFor(ok.key.connectionId);
          if (resource === undefined || view === null) return reply.send({ data: [] });
          let table;
          try {
            table = view.table(resource.table);
          } catch {
            return reply.send({ data: [] });
          }
          // A key its column cannot hold lists nothing, as an unknown row does.
          const key = recordKeyOf(table, q.id);
          if (key === null) return reply.send({ data: [] });
          only = key;
        }
        let page;
        try {
          page = await documentAccess.listVisible(ok, {
            ...(q.ref === undefined ? {} : { ref: q.ref }),
            ...(only === undefined ? {} : { id: only }),
            ...(q.kind === undefined ? {} : { kind: q.kind }),
            limit: q.limit ?? 50,
            ...(after === undefined ? {} : { after }),
          });
        } catch (error) {
          if (!(error instanceof ClaimTooWideError)) throw error;
          return fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'These documents cannot be listed here.');
        }
        if (page.next !== null) reply.header('X-Next-Cursor', page.next);
        return reply.send({ data: page.rows.map(documentView) });
      },
    );

    app.get(
      '/public/documents/:id',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: publicDocumentParams,
          response: {
            200: publicDocumentReply,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const row = await visibleDocument(ok, request.params.id);
        if (row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return reply.send({ data: documentView(row) });
      },
    );

    app.get(
      '/public/documents/:id/content',
      {
        config: { rateLimitBucket: 'public' },
        schema: {
          params: publicDocumentParams,
          querystring: publicDocumentContentQuery,
          response: {
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const row = await visibleDocument(ok, request.params.id);
        const fileId = row === null ? null : request.query.format === 'xml' ? row.xmlFileId : (row.fileId ?? row.htmlFileId);
        if (row === null || fileId === null || deps.storage === undefined) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const file = await filesRepo(meta).findById(fileId);
        if (file === null || file.deletedAt !== null) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const stream = await deps.storage.read(file);
        /*
         * ATTACHMENT and nosniff, always. The bytes are HTML an add-on drew; a
         * browser that rendered them inline on this origin would be running a
         * third party's markup with the operator's cookies in scope.
         */
        reply.header('Content-Type', file.mime);
        reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(file.filename)}"`);
        reply.header('X-Content-Type-Options', 'nosniff');
        // The typed reply describes the ERROR shapes only; bytes leave through
        // the raw send, the way the staff content route does it.
        return reply.send(stream as unknown as never);
      },
    );

    app.post(
      '/public/documents/:id/email',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicDocumentParams,
          response: {
            200: publicDocumentReply,
            401: publicErrorReply,
            404: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        if (!ok.key.scope.documents.create) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const row = await visibleDocument(ok, request.params.id);
        if (row === null || row.status !== 'rendered') {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        /*
         * TO THE CLAIM'S OWN ADDRESS, never to one in the request. This route
         * is a caller asking for their own copy — the ONLY thing it can decide
         * is whether, and the address is whatever the session was bound to
         * when it was claimed.
         */
        const to = String(ok.session!.grant.value);
        if (!to.includes('@')) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const delivery = await emailDocument(
          { meta, runtime: deps.documents?.runtime ?? (() => null), logger: request.log, untold: deps.documents?.untold },
          { document: row, profile: null, to },
        );
        return reply.send({ data: { ...documentView(row), delivery } });
      },
    );

    /* ------------------------------------------- sign out everywhere, forget me */

    /**
     * The person a signed-in guest is, for the two account routes: a session
     * that proved the mailbox (`verified`), through the key's sign-in by link
     * or by emailed code — never a row's own link (a link opens a row, not a
     * person), never a session that only found them by their details.
     */
    const accountOf = async (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }, opts: { /** The person who signed in, whoever they act for: a door that takes the child's key itself. */ themself?: true } = {}) => {
      const claim = ok.key.scope.claim;
      const signsIn = claim !== null && claim !== undefined && claim.email !== undefined && (claim.strategy === 'email-link' || claim.verify === 'email-code');
      if (!signsIn || ok.session?.kind === 'token') {
        fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        return null;
      }
      const session = ok.session;
      if (session === null || session.grant.ref !== claim.ref) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      // A session that only found the person must not sign a verified one out, or delete them.
      if (session.level !== 'verified') {
        fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
        return null;
      }
      const found = await resolveResource(request, reply, ok, claim.ref, 'read', { bypassClaimGate: true, ...(opts.themself === true ? { themself: true as const } : {}) });
      if (found === null) return null;
      const rows = (await found.db
        .selectFrom(found.table.id)
        .selectAll()
        .where((eb) => eb(found.db.dynamic.ref(session.grant.column), '=', session.grant.value as never))
        .limit(2)
        .execute()) as Row[];
      return {
        found,
        session,
        claim: { ...claim, email: claim.email! },
        row: rows.length === 1 ? (rows[0] as Row) : null,
        subject: subjectOf(ok.key.connectionId, found.table.id, session.grant.column, session.grant.value),
      };
    };

    /** The key of a child the person of this session follows now, as their guardian; null once it has replied. */
    const followedChild = async (reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }, child: string): Promise<string | null> => {
      // The guardian's own proved session (`person` has checked it), and a link of theirs that reaches the child now.
      const session = ok.session;
      const identity = session === null || session.guardian !== undefined || session.level !== 'verified' ? undefined : ok.key.scope.byRef.get(session.grant.ref);
      const view = await viewFor(ok.key.connectionId);
      if (session === null || identity?.guardians === undefined || view === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      const { db, dialect } = await manager.data(ok.key.connectionId);
      const value = await linkedStudent({ db: db as never, view, dialect }, identity.guardians, String(session.grant.value), child.trim());
      const table = view.table(identity.table);
      const rows = value === null ? [] : ((await db.selectFrom(table.id).selectAll().where((eb) => eb(db.dynamic.ref(session.grant.column), '=', value as never)).limit(2).execute()) as Row[]);
      if (rows.length !== 1) {
        fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this person.');
        return null;
      }
      return rowKeyOf(table, rows[0]!);
    };

    /* ---------------------------------------------------------------- quizzes */

    // A student's goes at the quiz a host row holds, through their own signed-in session (plan 92, LA4; `quiz.ts`).
    if (deps.quizzes !== undefined) {
      const quizzes = deps.quizzes;
      registerQuizPublic(app as unknown as FastifyInstance, {
        meta,
        writes,
        installs: quizzes.installs,
        gate: (request, reply, limit) => gate(request, reply, limit),
        fail,
        preflight,
        hostRow: async (request, reply, ok, ref, id) => {
          const found = await resolveResource(request, reply, ok, ref, 'read');
          if (found === null) return null;
          /*
           * A quiz is reached through the host table's gate. When the table is
           * read both through a gate (the enrolled learners) and openly (a
           * catalogue), the open entry shows the row but opens no quiz:
           * otherwise anyone starts, reads and hands in any course's quiz.
           */
          const scope = ok.key.scope;
          if (!gatedOnTheWay(scope, found.resource) && [...scope.byRef.values()].some((other) => other.table === found.resource.table && other.actions.has('read') && gatedOnTheWay(scope, other))) {
            fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
            return null;
          }
          let pk: Row;
          try {
            pk = parseRecordId(found.table, id);
          } catch {
            fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
            return null;
          }
          // Read as `GET /public/records/:ref/:id` reads it: the entry's own filters, the session's claim, a parent the session reaches.
          const byKey: RecordFilter[] = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
          const only = combinePredicates(found.predicate, byKey.length === 1 ? byKey[0]! : { and: byKey })!;
          const reader = readerFor(found, found.table, found.visibility);
          let row: Row | null;
          try {
            row =
              ((await reader
                .selectFrom(found.table.id)
                .selectAll()
                .where((eb) => compileFilter(eb as never, { view: found.view, table: found.table, canReadPii: true, dynamic: reader.dynamic, dialect: found.dialect }, only))
                .executeTakeFirst()) as Row | undefined) ?? null;
          } catch {
            row = null;
          }
          if (row === null) {
            fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
            return null;
          }
          return { row, table: found.table, view: found.view, db: found.db, dialect: found.dialect };
        },
        person: async (request, reply, ok) => {
          const account = await accountOf(request, reply, ok);
          if (account === null) return null;
          if (account.row === null) {
            fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
            return null;
          }
          const session = account.session;
          // A link's or an account's session slides while used, up to its cap; any other ends when it says.
          const cap = session.kind === 'link' ? LINK_SESSION_MAX_MS : session.kind === 'account' ? ACCOUNT_SESSION_MAX_MS : null;
          const sessionEnds = cap !== null && session.openedAt !== undefined ? session.openedAt + cap : (session.expiresAt ?? null);
          return { table: account.found.table, row: account.row, sessionEnds };
        },
      });
    }

    /* ------------------------------------------------ health questions, and proofs */

    // An app's pass (`passes.ts`): its code for its person, and the screen by the door that lets them in.
    registerPassesPublic(app as unknown as FastifyInstance, {
      meta,
      manager,
      writes,
      app: app as unknown as FastifyInstance,
      viewFor,
      gate: (request, reply, limit) => gate(request, reply, limit),
      fail,
      preflight,
      person: async (request, reply, ok) => {
        const account = await accountOf(request, reply, ok);
        return account === null ? null : { table: account.found.table.id, column: account.session.grant.column, value: account.session.grant.value };
      },
      childOf: (reply, ok, child) => followedChild(reply, ok, child),
      guess: (request, reply, ok, typed) => admitGuess(request, reply, ok, [typed]),
      missed: (request) => guesses.missed(request),
      personal: (request) => void personal.add(request),
    });

    if (deps.special !== undefined) {
      /** The signed-in person, as the people's table holds them; null once it has replied. */
      const person: HealthPublicDeps['person'] = async (request, reply, ok) => {
        const account = await accountOf(request, reply, ok);
        if (account === null) return null;
        if (account.row !== null && account.found.table.primaryKey.length === 1) return { table: account.found.table, row: account.row };
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      };
      const about: HealthPublicDeps['audit'] = (request, ok, action, changes, at) =>
        auditWrite(request, ok, action, changes, { connectionId: ok.key.connectionId, table: at.table, pk: { person: at.personKey }, label: at.personKey });
      const shared = { ...deps.special, meta, manager, gate: (request: FastifyRequest, reply: FastifyReply, limit: PublicLimit) => gate(request, reply, limit), fail, preflight, person, audit: about };
      registerHealthPublic(app as unknown as FastifyInstance, { ...shared, childOf: (_request, reply, ok, child) => followedChild(reply, ok, child) });
      await registerProofsPublic(app as unknown as FastifyInstance, shared);
    }

    /* -------------------------------------------------------------- guardians */

    /**
     * GUARDIAN LINKS, from either side, for a verified session of the
     * key's sign-in identity whose entry names `guardians`:
     *
     *   GET  /public/guardians              the links naming me: whom I follow, and who follows me
     *   POST /public/guardians/:id/prove    as the guardian: I proved my mailbox (this session did)
     *   POST /public/guardians/:id/accept   as an adult student: I accept
     *   POST /public/guardians/:id/end      as either: it ends now (a minor student asks the office)
     *
     * A link becomes active by these doors once both proofs are there; staff
     * confirm a minor's by hand. Each move is audited, and a proof is fresh:
     * the mailbox proved within the step-up window, as for deleting an account.
     */
    const guardianLinksOf = async (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }) => {
      const person = await accountOf(request, reply, ok);
      if (person === null) return null;
      const spec = ok.key.scope.byRef.get(person.claim.ref)?.guardians;
      if (spec === undefined) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      let links: ResolvedTable;
      try {
        links = person.found.view.table(spec.table);
      } catch {
        fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
        return null;
      }
      return { ...person, spec, links, me: String(person.session.grant.value), connectionId: ok.key.connectionId, timezone: ok.key.scope.timezone };
    };
    type GuardianPlace = NonNullable<Awaited<ReturnType<typeof guardianLinksOf>>>;
    const guardianLinkShape = z.object({
      id: z.string(),
      state: z.string(),
      person: z.object({ key: z.string(), name: z.string().nullable() }),
      guardianProved: z.boolean(),
      studentAccepted: z.boolean(),
      officeConfirmed: z.boolean(),
      reaches: z.boolean(),
      ended: z.boolean(),
      /** When an invitation ends, on a link table that keeps one (`guardians.expires`); whether it has. */
      invitationEndsAt: z.string().nullable().optional(),
      invitationEnded: z.boolean().optional(),
      /** A sign-in asked for the child and not used yet: the address, half hidden, and until when. Any guardian takes it back. */
      loginAsked: z.object({ to: z.string(), until: z.string() }).optional(),
      /** A guardian added this child themself (`guardians.adds`). */
      added: z.boolean().optional(),
      /** The child came of age: their own yes is asked for, and without it the link ends then (`guardians.comesOfAge`). */
      endsUnlessAgreed: z.string().optional(),
    });
    const guardianLinksReply = z.object({ data: z.object({ following: z.array(guardianLinkShape), followedBy: z.array(guardianLinkShape) }) });
    const guardianLinkReply = z.object({ data: guardianLinkShape });
    const guardianDoorParams = z.object({ id: z.string().min(1).max(200) });

    /** One link as either side reads it: the other person's key and name, and where its proofs stand. Never an address. */
    const linkView = (place: GuardianPlace, row: Row, names: ReadonlyMap<string, string | null>) => {
      const { spec } = place;
      const other = String(row[spec.guardian]) === place.me ? String(row[spec.student]) : String(row[spec.guardian]);
      const has = (column: string) => row[column] !== null && row[column] !== undefined && row[column] !== '';
      const ended = row[spec.state.column] === spec.state.ended || (spec.ended !== undefined && has(spec.ended));
      const agreed = agreedBy(spec).some(has);
      const proved = has(spec.proofs.guardian) && agreed;
      // Where families invite by address, nobody is named who has not acted: a typed address must not answer with a name.
      const known = spec.adds === undefined || (String(row[spec.guardian]) === place.me ? agreed : has(spec.proofs.guardian) || has(spec.proofs.office));
      const asked = spec.comesOfAge === undefined ? null : readInstant(row[spec.comesOfAge.asked]);
      const answered = asked === null ? null : readInstant(row[spec.proofs.student]);
      return {
        id: String(row[place.links.primaryKey[0]!]),
        state: String(row[spec.state.column] ?? ''),
        person: { key: known ? other : '', name: known ? (names.get(other) ?? null) : null },
        ...(spec.proofs.made === undefined ? {} : { added: has(spec.proofs.made) }),
        // The child is of age and was asked: without their yes by then, the link ends.
        ...(asked === null || spec.comesOfAge === undefined || ended || (answered !== null && answered.getTime() >= asked.getTime()) ? {} : { endsUnlessAgreed: new Date(asked.getTime() + spec.comesOfAge.days * 86_400_000).toISOString() }),
        guardianProved: has(spec.proofs.guardian),
        studentAccepted: has(spec.proofs.student),
        officeConfirmed: has(spec.proofs.office),
        reaches: !ended && proved && row[spec.state.column] === spec.state.active,
        ended,
        ...(spec.expires === undefined
          ? {}
          : (() => {
              const value = wallTimesAsInstants({ [spec.expires]: row[spec.expires] }, place.links.columns, place.found.dialect)[spec.expires];
              return { invitationEndsAt: value === null || value === undefined ? null : value instanceof Date ? value.toISOString() : String(value), invitationEnded: invitationExpired(spec, row, Date.now()) };
            })()),
      };
    };

    /** The names of the people a set of links names, by key: the column the app's mails greet them by. */
    const namesOf = async (place: GuardianPlace, ok: { key: ResolvedKey }, keys: readonly string[]): Promise<Map<string, string | null>> => {
      const out = new Map<string, string | null>();
      if (keys.length === 0) return out;
      const column = await greetingColumn(ok.key, place.found.table, place.claim.email);
      const keyColumn = place.session.grant.column;
      if (column === null) return out;
      const rows = (await place.found.db
        .selectFrom(place.found.table.id)
        .select([sql.ref(keyColumn).as('k'), sql.ref(column).as('n')] as never)
        .where((eb) => eb(place.found.db.dynamic.ref(keyColumn), 'in', keys as never))
        .limit(keys.length)
        .execute()) as { k: unknown; n: unknown }[];
      for (const row of rows) out.set(String(row.k), typeof row.n === 'string' ? row.n : null);
      return out;
    };

    /** The link `id` naming me on `side`, as stored; null when there is none (the same answer as no link at all). */
    const myLink = async (place: GuardianPlace, id: string, side: 'guardian' | 'student' | 'either'): Promise<Row | null> => {
      let pk: Row;
      try {
        pk = parseRecordId(place.links, id);
      } catch {
        return null;
      }
      const row = (await fetchByPk(place.found.db, place.links, pk)) as Row | undefined;
      if (row === undefined) return null;
      const isGuardian = String(row[place.spec.guardian]) === place.me;
      const isStudent = String(row[place.spec.student]) === place.me;
      if (side === 'guardian' ? !isGuardian : side === 'student' ? !isStudent : !isGuardian && !isStudent) return null;
      return row;
    };

    /** Whether the student named on a link may not decide alone: a minor, or one whose age nobody knows (nothing named: no). */
    const minorOf = async (place: GuardianPlace, row: Row): Promise<boolean> => {
      const spec = place.spec.minor;
      if (spec === undefined) return false;
      const column = typeof spec === 'string' ? spec : spec.born;
      const student = (await place.found.db
        .selectFrom(place.found.table.id)
        .select(sql.ref(column).as(column) as never)
        .where((eb) => eb(place.found.db.dynamic.ref(place.session.grant.column), '=', row[place.spec.student] as never))
        .limit(1)
        .executeTakeFirst()) as Row | undefined;
      return minorNow(await agedBy(spec, (table, name) => switches.value(place.connectionId, table, name)), student, { now: Date.now(), timezone: place.timezone }) !== 'of-age';
    };

    /** Writes a link's move through the ordinary write, as Adminium's guardian door, and audits it. */
    const moveLink = async (request: FastifyRequest, ok: { key: ResolvedKey; session: PublicSessionContext | null }, place: GuardianPlace, row: Row, values: Row, verb: string) => {
      const pk = Object.fromEntries(place.links.primaryKey.map((column) => [column, row[column]]));
      const written = await writes.update({
        target: { connectionId: ok.key.connectionId, view: place.found.view, table: place.links, db: place.found.db, dialect: place.found.dialect, timezone: ok.key.scope.timezone },
        pk,
        values,
        before: row,
        context: { ...(await publicWriteContext(request, ok)), guardianDoor: true },
        mapError: refuseWrite,
        announce: async () => {
          await auditWrite(request, ok, `public.guardian.${verb}`, {}, { connectionId: ok.key.connectionId, table: place.links.id, pk, label: pkLabel(place.links, pk) });
          invalidateWidgetData(app, ok.key.connectionId, place.links.id);
        },
      });
      return { ...row, ...values, ...((written as { record?: Row } | undefined)?.record ?? {}) };
    };

    app.options('/public/guardians', { schema: { hide: true } }, preflight);
    app.get(
      '/public/guardians',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: guardianLinksReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const place = await guardianLinksOf(request, reply, ok);
        if (place === null) return reply;
        const { spec } = place;
        const rows = (await place.found.db
          .selectFrom(spec.table)
          .selectAll()
          .where((eb) => eb.or([eb(place.found.db.dynamic.ref(spec.guardian), '=', place.session.grant.value as never), eb(place.found.db.dynamic.ref(spec.student), '=', place.session.grant.value as never)]))
          .orderBy(place.found.db.dynamic.ref(place.links.primaryKey[0]!))
          .limit(200)
          .execute()) as Row[];
        const others = [...new Set(rows.map((row) => (String(row[spec.guardian]) === place.me ? String(row[spec.student]) : String(row[spec.guardian]))))];
        const names = await namesOf(place, ok, others);
        personal.add(request);
        return reply.send({
          data: {
            following: await Promise.all(rows.filter((row) => String(row[spec.guardian]) === place.me).map(async (row) => {
              const line = linkView(place, row, names);
              // A sign-in asked for the child, by any guardian: shown until it is used, so any of them can take it back.
              const asked = !line.reaches || spec.adds?.login === undefined ? null : await askedChildLogin({ meta, crypto: addressCrypto, addressSecret }, { connectionId: place.connectionId, tableId: place.found.table.id, child: String(row[spec.student]) }, Date.now());
              return asked === null ? line : { ...line, loginAsked: { to: asked.to, until: new Date(asked.until).toISOString() } };
            })),
            followedBy: rows.filter((row) => String(row[spec.student]) === place.me).map((row) => linkView(place, row, names)),
          },
        });
      },
    );

    const guardianMove = (side: 'guardian' | 'student' | 'either', verb: 'prove' | 'accept' | 'end') => async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const ok = await gate(request, reply, 'public-code');
      if (ok === null) return reply;
      const place = await guardianLinksOf(request, reply, ok);
      if (place === null) return reply;
      const now = Date.now();
      if (!(await freshlyProved(place.session, now))) return fail(reply, 403, 'PUBLIC_CODE_STEP_UP', 'Confirm a new code first.');
      const row = await myLink(place, request.params.id, side);
      if (row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const { spec } = place;
      const has = (column: string) => row[column] !== null && row[column] !== undefined && row[column] !== '';
      const ended = row[spec.state.column] === spec.state.ended || (spec.ended !== undefined && has(spec.ended));
      if (ended) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'This link has ended.');
      // An invitation that ran out is proved and accepted by nobody (ending it stays open to either side).
      if (verb !== 'end' && invitationExpired(spec, row, now)) return fail(reply, 409, 'PUBLIC_GUARDIAN_INVITATION_ENDED', 'This invitation has ended. Ask the school for a new one.');
      // As text: every engine's write takes a moment so, and SQLite takes no date object.
      const stamp = new Date(now).toISOString();
      const values: Row = {};
      if (verb === 'end') {
        // A minor ends a link through the office; a guardian may always stop following.
        const asStudent = String(row[spec.guardian]) !== place.me;
        if (asStudent && (await minorOf(place, row))) return fail(reply, 403, 'PUBLIC_WRITE_REFUSED', 'Ask the school to end this link.');
        values[spec.state.column] = spec.state.ended;
        if (spec.ended !== undefined) values[spec.ended] = stamp;
        if (spec.endedBy !== undefined) values[spec.endedBy] = asStudent ? 'student' : 'guardian';
      } else {
        if (verb === 'accept' && (await minorOf(place, row))) return fail(reply, 403, 'PUBLIC_WRITE_REFUSED', 'The school confirms this link.');
        const proof = verb === 'prove' ? spec.proofs.guardian : spec.proofs.student;
        // Asked again on coming of age, a yes from before does not count: theirs now does.
        const asked = verb === 'accept' && spec.comesOfAge !== undefined ? readInstant(row[spec.comesOfAge.asked]) : null;
        const old = asked === null ? null : readInstant(row[proof]);
        if (!has(proof) || (asked !== null && old !== null && old.getTime() < asked.getTime())) values[proof] = stamp;
        const after = { ...row, ...values };
        const complete = (after[spec.proofs.guardian] ?? null) !== null && agreedBy(spec).some((column) => (after[column] ?? null) !== null && after[column] !== '');
        if (complete && row[spec.state.column] !== spec.state.active) values[spec.state.column] = spec.state.active;
        if (Object.keys(values).length === 0) return reply.send({ data: linkView(place, row, await namesOf(place, ok, [String(row[side === 'guardian' ? spec.student : spec.guardian])])) });
      }
      const moved = await moveLink(request, ok, place, row, values, verb);
      const other = String(moved[spec.guardian]) === place.me ? String(moved[spec.student]) : String(moved[spec.guardian]);
      personal.add(request);
      return reply.send({ data: linkView(place, moved, await namesOf(place, ok, [other])) });
    };
    for (const [verb, side] of [['prove', 'guardian'], ['accept', 'student'], ['end', 'either']] as const) {
      app.options(`/public/guardians/:id/${verb}`, { schema: { hide: true } }, preflight);
      app.post(
        `/public/guardians/:id/${verb}`,
        {
          config: { rateLimitBucket: 'public', audit: audited('rbac') },
          schema: { params: guardianDoorParams, response: { 200: guardianLinkReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
        },
        guardianMove(side, verb),
      );
    }

    /* ------------------------------------------------------------ a family */

    // A birth date given once, and what a family does for itself (`family.ts`).
    /**
     * An invitation to an address a child's sign-in waits for. The address is its owner's to decide on, so nobody is made
     * with it: the invitation is kept on a person with no address, one for the address however often it is invited, and
     * waits in its maker's list as any other does. Its own mail finds no address and is not sent.
     */
    const standInFor = async (request: FastifyRequest, ok: { key: ResolvedKey; session: PublicSessionContext | null }, identity: LinkIdentity, place: FamilyPlace, address: string, values: Readonly<Row>): Promise<unknown> => {
      const { found, keyColumn } = place;
      const at = { connectionId: ok.key.connectionId, tableId: found.table.id, keyId: ok.key.keyId };
      const known = await standInOf({ meta, addressSecret }, at, address, Date.now());
      const kept = known === null ? null : await personByKey({ ...found, timezone: place.timezone, identity, value: known });
      if (kept !== null) return kept[keyColumn];
      try {
        const made = await writes.create({
          target: { connectionId: at.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: place.timezone },
          values: { ...values },
          context: await publicWriteContext(request, ok),
          announce: async () => undefined,
        });
        await announcePerson(request, ok, found.table, made, identity.ref);
        await keepStandIn({ meta, addressSecret }, at, address, String(made[keyColumn]), Date.now());
        return made[keyColumn];
      } catch (error) {
        request.log.warn({ err: error, keyId: ok.key.keyId }, 'an invitation could not be kept');
        return null;
      }
    };

    registerFamilyPublic(app as unknown as FastifyInstance, {
      writes,
      gate: (request, reply, limit) => gate(request, reply, limit),
      fail,
      preflight,
      placeOf: async (request, reply, ok) => {
        const place = await guardianLinksOf(request, reply, ok);
        // A guardian's session acts for itself here: the child is named in the request.
        if (place === null) return null;
        return { spec: place.spec, links: place.links, me: place.me, row: place.row, email: place.claim.email, keyColumn: place.session.grant.column, found: place.found, connectionId: place.connectionId, timezone: place.timezone, session: place.session };
      },
      contextOf: (request, ok) => publicWriteContext(request, ok),
      wrote: async (request, ok, action, table, row) => {
        const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
        await auditWrite(request, ok, action, {}, { connectionId: ok.key.connectionId, table: table.id, pk, label: pkLabel(table, pk) });
        invalidateWidgetData(app, ok.key.connectionId, table.id);
      },
      mapError: refuseWrite,
      settingOf: (connectionId, table, column) => switches.value(connectionId, table, column),
      personFor: async (request, ok, place, address, values) => {
        const identity = linkIdentityOf(ok.key.scope);
        if (identity === null) return null;
        const waits = await childWaitsFor(ok, identity.ref, place.found.table.id, address);
        const made = await personAt(request, ok, identity, { ...place.found, timezone: place.timezone }, address, values, waits);
        if (made === null || (made.link !== null && made.link !== undefined)) return made?.link ?? null;
        // On file in other letters (`Cap.Case@…`): the same mailbox, as signing in finds it, so its line waits like any
        // other's and the list never tells it apart. A database's own look-alike (`adà@` for `ada@`) is somebody else.
        const alike = (await place.found.db
          .selectFrom(place.found.table.id)
          .selectAll()
          .where(sql`lower(trim(${sql.ref(identity.email)}))`, '=', address as never)
          .orderBy(place.found.db.dynamic.ref(place.session.grant.column) as never)
          .limit(20)
          .execute()) as Row[];
        const same = alike.find((one) => normaliseAddress(String(one[identity.email])) === address)?.[place.session.grant.column] ?? null;
        return same === null && waits && alike.length === 0 ? await standInFor(request, ok, identity, place, address, values) : same;
      },
      fresh: async (reply, ok) => {
        if (ok.session !== null && (await freshlyProved(ok.session, Date.now()))) return true;
        fail(reply, 403, 'PUBLIC_CODE_STEP_UP', 'Confirm a new code first.');
        return false;
      },
      countMail: (ok, place) => countFamilyMail(challenges, ok.key.keyId, familyMailSubject(ok.key.connectionId, place.found.table.id, String(place.row?.[place.email] ?? place.me)), Date.now()),
      takeBackLogin: (place, child) => takeBackChildLogin(meta, { connectionId: place.connectionId, tableId: place.found.table.id, child }, Date.now()),
      inviteLogin: async (request, ok, place, login) => {
        const identity = linkIdentityOf(ok.key.scope);
        if (identity === null || isPhoneAppKey(ok.key.kind)) return 'no-key';
        if (!(await isEmailConfigured(meta, null))) return 'no-mail';
        const surface = requestSurfaces.get(request)?.id;
        const base = await guestBaseOfKey({ meta, hostFor: hostForOf(app) }, ok.key, surface);
        if (base === null) return 'no-address';
        // Somebody signs in with it, or one of this install's own mailboxes: nothing is sent, and nothing said.
        const silent = (await holderOf(place.found, identity.email, login.address)) || (await deps.deskLinks?.ownAddress?.(login.address)) === true;
        const name = await greetingColumn(ok.key, place.found.table, identity.email);
        const locale = await linkLocale(request, undefined);
        const store = { db: place.found.db as never, view: place.found.view, dialect: place.found.dialect };
        const keyColumn = place.session.grant.column;
        const people = async (keys: readonly unknown[]): Promise<Row[]> =>
          keys.length === 0 ? [] : ((await place.found.db.selectFrom(place.found.table.id).selectAll().where((eb) => eb(place.found.db.dynamic.ref(keyColumn), 'in', keys as never)).execute()) as Row[]);
        const [child] = await people([login.child]);
        const childName = name === null || typeof child?.[name] !== 'string' ? null : (child[name] as string);
        const sent = await sendChildLogin(
          { meta, manager, crypto: addressCrypto, addressSecret },
          {
            keyId: ok.key.keyId,
            appKey: ok.key.managedBy,
            ref: identity.ref,
            connectionId: ok.key.connectionId,
            tableId: place.found.table.id,
            login: { ...login, guardian: place.me },
            by: name === null || place.row === null || typeof place.row[name] !== 'string' ? null : (place.row[name] as string),
            child: childName,
            base,
            surface: surface ?? null,
            locale,
            now: Date.now(),
            silent,
          },
        );
        // Every guardian of the child hears of it, the same whether anything was sent: the address alone decides that, and is told to nobody.
        const others = await recipientLocale(meta, null);
        const guardians = (await people(await guardiansOf(store, place.spec, login.child))).map((one) => ({ address: String(one[identity.email] ?? ''), locale: String(one[keyColumn]) === place.me ? locale : others }));
        await tellGuardians(
          { meta, manager, crypto: addressCrypto, addressSecret },
          { appKey: ok.key.managedBy, connectionId: ok.key.connectionId, guardians, child: childName, address: login.address, page: base },
        );
        return sent;
      },
      personal: (request) => void personal.add(request),
    });

    /* ------------------------------------------------------------------ seats */

    /**
     * SEATS, beside the holders' own entry:
     *
     *   POST /public/seats/:ref/:id/remove   the buyer frees a seat (a taken one moves at most once a period)
     *   POST /public/seats/:ref/:id/take     the holder takes the seat the invite named, signed in with its address
     *
     * The buyer reaches a holder only through their own purchase, as a read of the entry does; the holder reaches
     * the row by the address it went to, never by the purchase.
     */
    const seatDoorParams = z.object({ ref: z.string().min(1).max(64), id: z.string().min(1).max(200) });
    const seatReply = z.object({ data: z.object({ id: z.string(), invitedAt: z.string().nullable(), acceptedAt: z.string().nullable(), removedAt: z.string().nullable() }) });
    const seatView = (place: SeatPlace, row: Row, dialect: Dialect) => {
      const moment = (column: string) => {
        const value = wallTimesAsInstants({ [column]: row[column] }, place.holders.columns, dialect)[column];
        return value === null || value === undefined ? null : value instanceof Date ? value.toISOString() : String(value);
      };
      return { id: String(row[place.holders.primaryKey[0]!]), invitedAt: moment(place.spec.invited), acceptedAt: moment(place.spec.accepted), removedAt: moment(place.spec.removed) };
    };
    const seatWrite = async (request: FastifyRequest, ok: { key: ResolvedKey; session: PublicSessionContext | null }, found: { view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Dialect }, row: Row, values: Row, verb: string) => {
      const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column]]));
      await writes.update({
        target: { connectionId: ok.key.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone },
        pk,
        values,
        before: row,
        context: await publicWriteContext(request, ok),
        mapError: refuseWrite,
        announce: async () => {
          await auditWrite(request, ok, `public.seat.${verb}`, {}, { connectionId: ok.key.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) });
          invalidateWidgetData(app, ok.key.connectionId, found.table.id);
        },
      });
      return { ...row, ...values };
    };

    app.options('/public/seats/:ref/:id/remove', { schema: { hide: true } }, preflight);
    app.post(
      '/public/seats/:ref/:id/remove',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: { params: seatDoorParams, response: { 200: seatReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        // The holder as the buyer reads it: the write is Adminium's own, so the entry need not take a change.
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        const place = seatPlaceOf(ok.key.scope, found.view, found.resource);
        if (place === null || ok.session === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        let pk: Row;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        // The holder as the buyer reaches it: through their own purchase, as a read of the entry would find it.
        const conditions = [found.predicate, ...Object.entries(pk).map(([column, value]): RecordFilter => ({ column, op: 'eq', value }))].filter((one): one is RecordFilter => one !== null);
        const ctx = { view: found.view, table: found.table, canReadPii: true, dynamic: found.db.dynamic, dialect: found.dialect };
        const row = (await readerFor(found, found.table, found.visibility)
          .selectFrom(found.table.id)
          .selectAll()
          .where((eb) => compileFilter(eb as never, ctx, { and: conditions }))
          .limit(1)
          .executeTakeFirst()) as Row | undefined;
        if (row === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        if (row[place.spec.removed] !== null && row[place.spec.removed] !== undefined) return reply.send({ data: seatView(place, row, found.dialect) });
        const now = Date.now();
        // A seat somebody took moves at most once a period; an invite nobody took is withdrawn freely.
        if (row[place.spec.accepted] !== null && row[place.spec.accepted] !== undefined) {
          const refusal = await moveRefusal({ db: found.db as never, view: found.view, dialect: found.dialect }, place, row[place.via.local], now);
          if (refusal !== null) return fail(reply, 409, 'PUBLIC_SEATS_REFUSED', SEAT_REFUSALS[refusal], { reason: refusal });
        }
        const moved = await seatWrite(request, ok, found, row, { [place.spec.removed]: new Date(now).toISOString() }, 'removed');
        personal.add(request);
        return reply.send({ data: seatView(place, moved, found.dialect) });
      },
    );

    app.options('/public/seats/:ref/:id/take', { schema: { hide: true } }, preflight);
    app.post(
      '/public/seats/:ref/:id/take',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: { params: seatDoorParams, response: { 200: seatReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const resource = ok.key.scope.byRef.get(request.params.ref);
        const place = resource === undefined ? null : seatPlaceOf(ok.key.scope, person.found.view, resource);
        if (place === null || person.row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        let pk: Row;
        try {
          pk = parseRecordId(place.holders, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const row = (await fetchByPk(person.found.db, place.holders, pk)) as Row | undefined;
        // The seat is the address's it went to: a row for another address is not there, whoever asks.
        const mine = person.row[person.claim.email];
        const sentTo = row?.[place.spec.email];
        if (row === undefined || typeof mine !== 'string' || typeof sentTo !== 'string' || normaliseAddress(mine) !== normaliseAddress(sentTo) || (row[place.spec.removed] ?? null) !== null) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const found = { view: person.found.view, table: place.holders, db: person.found.db, dialect: person.found.dialect };
        const taken = row[place.spec.person];
        if (taken !== null && taken !== undefined) {
          if (String(taken) !== String(person.session.grant.value)) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          return reply.send({ data: seatView(place, row, found.dialect) });
        }
        const store = { db: person.found.db as never, view: person.found.view, dialect: person.found.dialect };
        // A purchase no longer open hands nothing out, whatever an invite said.
        if ((await openPurchase(store, place, row[place.via.local])) === null) {
          return fail(reply, 409, 'PUBLIC_SEATS_REFUSED', SEAT_REFUSALS.closed, { reason: 'closed' });
        }
        const moved = await seatWrite(request, ok, found, row, { [place.spec.person]: person.session.grant.value, [place.spec.accepted]: new Date().toISOString() }, 'taken');
        personal.add(request);
        return reply.send({ data: seatView(place, moved, found.dialect) });
      },
    );

    /* ---------------------------------------------------------- enrol door */

    /**
     * ENROL (`publicAccess.enrol`, `public-api/enrol.ts`): a signed-in person
     * enrols free, by a credit of their own current membership, or by a
     * current membership whose plan opens the course, on the
     * entry's own read of their enrolments. Adminium writes the credit and
     * the enrolment with its own values; a browser names the course and the
     * way, nothing else.
     *
     *   POST /public/enrol/:ref/:id   { way: "free" | "credit" | "membership", membership? }
     */
    const enrolBody = z.object({ way: z.enum(['free', 'credit', 'membership']), membership: z.string().min(1).max(64).optional() }).strict();
    const enrolReply = z.object({ data: z.object({ enrolment: z.record(z.string(), z.unknown()), way: z.enum(['free', 'credit', 'membership']), created: z.boolean() }) });
    app.options('/public/enrol/:ref/:id', { schema: { hide: true } }, preflight);
    app.post(
      '/public/enrol/:ref/:id',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: { params: seatDoorParams, body: enrolBody, response: { 200: enrolReply, 201: enrolReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        // A guardian's session enrols nobody: a student enrols themself, or the school does.
        if (person.session.guardian !== undefined || person.row === null || ok.key.managedBy === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        const spec = found.resource.enrol;
        const personColumn = found.resource.claim?.column;
        if (spec === undefined || personColumn === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const claim = { column: personColumn };
        // The entry's own switches hold for its door as for a create: a school that closed enrolling online enrols nobody here.
        for (const setting of found.resource.requireSetting) {
          if (setting.when === 'anonymous') continue;
          if (!(await switches.isOn(ok.key.connectionId, setting.table, setting.column, setting.in))) return fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
        }
        if (found.resource.requirePayments !== undefined && (await paymentsOnFor(request, ok.key, found.table.id)) !== (found.resource.requirePayments === 'on')) {
          return fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
        }
        const way = request.body.way;
        const wayRule = way === 'free' ? spec.free : way === 'credit' ? spec.credit : spec.membership;
        if (wayRule === undefined) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.way, { reason: 'way' });
        const { view, db, dialect, table } = found;
        const store = { db: db as never, view, dialect };
        // What is enrolled into: the row the link column points at, through the snapshot's own relation.
        const relation = view.model?.relations?.find((r) => r.through === null && r.from.tableId === table.id && r.from.columns.length === 1 && r.from.columns[0] === spec.target.column && r.to.columns.length === 1);
        let targetTable: ResolvedTable;
        let targetPk: Row;
        try {
          if (relation === undefined) throw new Error('no link');
          targetTable = view.table(relation.to.tableId);
          targetPk = parseRecordId(targetTable, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const targetKeyColumn = relation.to.columns[0] as string;
        const keyFilters = Object.entries(targetPk).map(([column, value]): RecordFilter => ({ column, op: 'eq', value }));
        // A course the door does not open at all (a draft) is not there; one it opens, but not this way, is refused.
        const [target] = await rowsOf(store, targetTable, [...keyFilters, ...(spec.target.where ?? []).map(conditionFilter)], 1);
        if (target === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        if (!holdsAll(target, wayRule.where)) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.way, { reason: 'way' });
        if (!holdsAll(person.row, spec.person)) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.person, { reason: 'person' });
        const targetKey = target[targetKeyColumn];
        const personKey = rowKeyOf(person.found.table, person.row);
        // What the entry's claim reads its rows by, as every claimed create fills it: the session's own grant.
        const personValue = person.session.grant.value;
        const mine: RecordFilter[] = [
          { column: claim.column, op: 'eq', value: personValue },
          { column: spec.target.column, op: 'eq', value: targetKey },
        ];
        const now = Date.now();
        const context = await publicWriteContext(request, ok);
        const targetOf = (one: ResolvedTable) => ({ connectionId: ok.key.connectionId, view, table: one, db, dialect, timezone: ok.key.scope.timezone });
        const shown = (row: Row) => {
          const projected: Record<string, unknown> = {};
          for (const column of found.resource.expose) projected[column] = row[column];
          return wallTimesAsInstants(projected, table.columns, dialect);
        };
        const answer = (row: Row, created: boolean) => {
          personal.add(request);
          return reply.status(created ? 201 : 200).send({ data: { enrolment: shown(row), way, created } });
        };
        /** A row made as the door's own: announced as any public create (rules, outbox, live screens, the audit). */
        const make = async (on: ResolvedTable, values: Row, verb: string): Promise<Row> => {
          const made = await createPublicRow({
            app,
            writes,
            challenges,
            capKey: capSecret,
            target: targetOf(on),
            values,
            context,
            caps: null,
            charge: null,
            mapError: (error?: unknown) => {
              throw error;
            },
            recorded: async (_row, createdRef) => {
              await auditWrite(request, ok, `public.enrol.${verb}`, { ref: request.params.ref, table: on.id }, createdRef);
            },
          });
          if (!made.ok) throw new Error('the enrol door wrote nothing');
          return made.row;
        };
        /** The enrolment there now, or a new one with the way's values; an earlier one is answered as it is. */
        const enrolment = async (wayValues: Readonly<Row> | undefined): Promise<{ row: Row; created: boolean }> => {
          const [had] = await rowsOf(store, table, mine, 1);
          if (had !== undefined) return { row: had, created: false };
          const values: Row = { ...(spec.values ?? {}), ...(wayValues ?? {}), [claim.column]: personValue, [spec.target.column]: targetKey, ...(spec.at === undefined ? {} : { [spec.at]: new Date(now).toISOString() }) };
          try {
            return { row: await make(table, values, way), created: true };
          } catch (error) {
            // Two asks at once: the unique pair keeps one, and the other answers it.
            const [raced] = await rowsOf(store, table, mine, 1);
            if (raced !== undefined) return { row: raced, created: false };
            throw error;
          }
        };

        if (way === 'free') {
          const [had] = await rowsOf(store, table, mine, 1);
          // An enrolment the school ended is not reopened by the learner.
          if (had !== undefined) return holdsAll(had, Object.entries(spec.values ?? {}).map(([column, value]) => ({ column, in: [value] }))) ? answer(had, false) : fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.exists, { reason: 'exists' });
          const made = await enrolment(spec.free!.values);
          return answer(made.row, made.created);
        }

        if (way === 'membership') {
          // ── by a membership whose plan opens the course ──
          const member = spec.membership!;
          const tie = member.membership.column;
          const [had] = await rowsOf(store, table, mine, 1);
          const active = (row: Row) => holdsAll(row, Object.entries(spec.values ?? {}).map(([column, value]) => ({ column, in: [value] })));
          const byMembership = (row: Row) => holdsAll(row, Object.entries(member.values ?? {}).map(([column, value]) => ({ column, in: [value] })));
          // An enrolment the school ended is not reopened by a membership, and one the learner holds another way is answered as it is.
          if (had !== undefined && !active(had)) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.exists, { reason: 'exists' });
          if (had !== undefined && !byMembership(had)) return answer(had, false);
          const rehearsing = (await rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) })) !== null;
          // The person's own memberships only: a key of somebody else's is none of these.
          const current = (await currentMemberships(meta, { connectionId: ok.key.connectionId, appKey: ok.key.managedBy, membersTable: member.membership.table, customerKey: personKey, rehearsing, now })).filter(
            (one) => request.body.membership === undefined || one.memberKey === request.body.membership,
          );
          if (current.length === 0) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', MEMBERSHIP_REFUSALS.membership, { reason: 'membership' });
          let plansTable: ResolvedTable;
          let coverTable: ResolvedTable | null;
          try {
            plansTable = view.table(member.plan.table);
            coverTable = member.cover === undefined ? null : view.table(member.cover.table);
          } catch {
            return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          }
          const plansKey = plansTable.primaryKey[0];
          let chosen: string | null = null;
          for (const membership of current) {
            if (plansKey === undefined) break;
            const [plan] = await rowsOf(store, plansTable, [{ column: plansKey, op: 'eq', value: membership.planKey }, ...(member.plan.where ?? []).map(conditionFilter)], 1);
            if (plan === undefined) continue;
            // Every course, by what the plan row holds; or the courses its link table names.
            const everything = member.everything !== undefined && holdsAll(plan, [{ column: member.everything.column, in: member.everything.in }]);
            const covered =
              everything ||
              (coverTable !== null && member.cover !== undefined && (await rowsOf(store, coverTable, [{ column: member.cover.plan, op: 'eq', value: membership.planKey }, { column: member.cover.column, op: 'eq', value: targetKey }], 1)).length > 0);
            if (covered) {
              chosen = membership.memberKey;
              break;
            }
          }
          if (chosen === null) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', MEMBERSHIP_REFUSALS.plan, { reason: 'plan' });
          if (had !== undefined) {
            // Held by a membership already: by this one, as it is; by one that ended, tied to this one, the progress kept.
            if (current.some((one) => String(had[tie]) === one.memberKey)) return answer(had, false);
            const pk = Object.fromEntries(table.primaryKey.map((column) => [column, had[column]]));
            const moved = await writes.update({
              target: targetOf(table),
              pk,
              values: { [tie]: chosen },
              context,
              mapError: refuseWrite,
              announce: async (outcome) => {
                await auditWrite(request, ok, 'public.enrol.membership', { ref: request.params.ref, table: table.id }, { connectionId: ok.key.connectionId, table: table.id, pk, label: pkLabel(table, pk) });
                invalidateWidgetData(app, ok.key.connectionId, table.id);
                void outcome;
              },
            });
            return answer((moved.after as Row | null | undefined) ?? { ...had, [tie]: chosen }, false);
          }
          const made = await enrolment({ ...(member.values ?? {}), [tie]: chosen });
          return answer(made.row, made.created);
        }

        // ── by a credit ──
        const credit = spec.credit!;
        const [had] = await rowsOf(store, table, mine, 1);
        const active = (row: Row) => holdsAll(row, Object.entries(spec.values ?? {}).map(([column, value]) => ({ column, in: [value] })));
        const byCredit = (row: Row) => holdsAll(row, Object.entries(credit.values ?? {}).map(([column, value]) => ({ column, in: [value] })));
        // An enrolment the school ended is not reopened by a credit, and one the learner holds another way spends none.
        if (had !== undefined && !active(had)) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.exists, { reason: 'exists' });
        if (had !== undefined && !byCredit(had)) return answer(had, false);
        const rehearsing = (await rehearsingPerson(request, meta, { sameOrigin: isSameOriginRequest, csrfOk: (one) => csrfHeaderMatches(one, csrfKey) })) !== null;
        const current = (await currentMemberships(meta, { connectionId: ok.key.connectionId, appKey: ok.key.managedBy, membersTable: credit.membership.table, customerKey: personKey, rehearsing, now })).filter(
          (one) => request.body.membership === undefined || one.memberKey === request.body.membership,
        );
        if (current.length === 0) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.membership, { reason: 'membership' });
        let unlocksTable: ResolvedTable;
        let plansTable: ResolvedTable;
        let coverTable: ResolvedTable | null;
        try {
          unlocksTable = view.table(credit.unlocks.table);
          plansTable = view.table(credit.plan.table);
          coverTable = credit.cover === undefined ? null : view.table(credit.cover.table);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const unlockWhere = (credit.unlocks.where ?? []).map(conditionFilter);
        // A credit of a current membership opens the course already (any month's): nothing more is spent.
        const opened = await rowsOf(store, unlocksTable, [{ column: credit.unlocks.by, op: 'eq', value: personValue }, { column: credit.unlocks.target, op: 'eq', value: targetKey }, ...unlockWhere], 50);
        if (opened.some((one) => current.some((membership) => String(one[credit.unlocks.membership]) === membership.memberKey))) {
          const made = await enrolment(credit.values);
          return answer(made.row, made.created);
        }
        const period = periodOf(now, ok.key.scope.timezone);
        const spentOf = (memberKey: string) => rowsOf(store, unlocksTable, [{ column: credit.unlocks.membership, op: 'eq', value: memberKey }, { column: credit.unlocks.period, op: 'eq', value: period }, ...unlockWhere], 1000);
        let chosen: { memberKey: string; credits: number } | null = null;
        let refusal: 'plan' | 'credits' = 'plan';
        for (const membership of current) {
          const plansKey = plansTable.primaryKey[0];
          if (plansKey === undefined) continue;
          const [plan] = await rowsOf(store, plansTable, [{ column: plansKey, op: 'eq', value: membership.planKey }, ...(credit.plan.where ?? []).map(conditionFilter)], 1);
          const credits = Number(plan?.[credit.plan.credits]);
          if (plan === undefined || !Number.isInteger(credits) || credits <= 0) continue;
          if (coverTable !== null && credit.cover !== undefined) {
            const covers = await rowsOf(store, coverTable, [{ column: credit.cover.plan, op: 'eq', value: membership.planKey }, { column: credit.cover.column, op: 'eq', value: targetKey }], 1);
            if (covers.length === 0) continue;
          }
          refusal = 'credits';
          if ((await spentOf(membership.memberKey)).length < credits) {
            chosen = { memberKey: membership.memberKey, credits };
            break;
          }
        }
        if (chosen === null) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS[refusal], { reason: refusal });
        let unlock: Row;
        try {
          unlock = await make(unlocksTable, { [credit.unlocks.by]: personValue, [credit.unlocks.target]: targetKey, [credit.unlocks.membership]: chosen.memberKey, [credit.unlocks.period]: period }, 'credit');
        } catch (error) {
          // A credit for this course this month already (taken back since, or written by a request that raced this one).
          if (isUniqueViolation(error)) return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.credits, { reason: 'credits' });
          throw error;
        }
        /*
         * A second look, after the commit, where every race shows: the month's earliest `credits` rows keep their
         * credit, and this one, past them, is taken back through the write service and refused.
         */
        const spent = await spentOf(chosen.memberKey);
        const unlockKey = unlocksTable.primaryKey[0]!;
        const place = spent.findIndex((one) => String(one[unlockKey]) === String(unlock[unlockKey]));
        if (place === -1 || place >= chosen.credits) {
          const pk = Object.fromEntries(unlocksTable.primaryKey.map((column) => [column, unlock[column]]));
          await writes.delete({
            target: targetOf(unlocksTable),
            pk,
            before: unlock,
            skipIfNone: true,
            context,
            mapError: refuseWrite,
            announce: async () => {
              await auditWrite(request, ok, 'public.enrol.over', {}, { connectionId: ok.key.connectionId, table: unlocksTable.id, pk, label: pkLabel(unlocksTable, pk) });
              invalidateWidgetData(app, ok.key.connectionId, unlocksTable.id);
            },
          });
          return fail(reply, 409, 'PUBLIC_ENROL_REFUSED', ENROL_REFUSALS.credits, { reason: 'credits' });
        }
        const made = await enrolment(credit.values);
        return answer(made.row, made.created);
      },
    );

    /* ----------------------------------------------------------- booking door */

    // A place booked by what a person holds, for themself or a child they follow (`routes/public/book.ts`).
    registerBookPublic(app as unknown as FastifyInstance, {
      meta,
      writes,
      gate: (request, reply, limit) => gate(request, reply, limit),
      fail,
      preflight,
      keySecret: clientKeySecretBytes,
      place: async (request, reply, ok, ref) => {
        const signedIn = { key: ok.key, session: ok.session };
        const account = await accountOf(request, reply, signedIn, { themself: true });
        if (account === null) return null;
        const missing = () => {
          fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
          return null;
        };
        const entry = ok.key.scope.byRef.get(ref);
        if (account.row === null || ok.key.managedBy === null || entry?.book === undefined) return missing();
        if (request.headers[GUARDIAN_FOR_HEADER] !== undefined && entry.book.guardian !== true) return missing();
        // The child's session for this one request, when the header names one: only through a link that reaches, read now.
        const acting = { key: ok.key, session: ok.session };
        const found = await resolveResource(request, reply, acting, ref, 'read', { guardian: true });
        if (found === null || acting.session === null) return null;
        // The entry's own switches hold for its door as for a create.
        for (const setting of found.resource.requireSetting) {
          if (setting.when !== 'anonymous' && request.method !== 'GET' && !(await switches.isOn(ok.key.connectionId, setting.table, setting.column, setting.in))) {
            fail(reply, 403, 'PUBLIC_SWITCHED_OFF', 'This is not open online right now.');
            return null;
          }
        }
        personal.add(request);
        const context = await publicWriteContext(request, signedIn);
        const appKey = ok.key.managedBy;
        const rehearsedBy = deps.rehearsal === undefined ? null : await rehearsing(request);
        const sampleAt = (table: ResolvedTable) => ({ connectionId: ok.key.connectionId, db: found.db, dialect: found.dialect, table });
        const keyOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
        const rehearsed = async (table: ResolvedTable, row: Row): Promise<void> => {
          await enterRehearsed(request, ok, sampleAt(table), keyOf(table, row), rehearsedBy);
        };
        return {
          found,
          person: String(acting.session.grant.value),
          caller: rowKeyOf(account.found.table, account.row),
          context,
          rehearsing: rehearsedBy !== null,
          paysOnline: () => paymentsOnFor(request, ok.key, found.table.id),
          /*
           * Where an entry shows some classes to families alone, a class is there for somebody in no family only when an
           * entry open to everybody shows it: else its number told what the list keeps.
           */
          shows: async (table, key) => {
            const readers = [...ok.key.scope.byRef.values()].filter((reader) => reader.kind === 'records' && reader.actions.has('read') && reader.table === table.id);
            if (!readers.some((reader) => reader.family === true)) return true;
            const open = await readersFor(readers, familyAsk({ db: found.db as never, view: found.view, dialect: found.dialect }, ok.key.scope, acting.session));
            if (open.some((reader) => reader.family === true)) return true;
            for (const reader of open.filter((one) => one.claim === null)) {
              const where = mandatoryAt(reader.where, table, ok.key.scope.timezone);
              let query = found.db.selectFrom(table.id).select(sql.lit(1).as('one')).where(found.db.dynamic.ref(table.primaryKey[0]!), '=', key as never).limit(1);
              if (where !== null) query = query.where((eb) => compileFilter(eb as never, { view: found.view, table, canReadPii: true, dynamic: found.db.dynamic, dialect: found.dialect }, where) as never);
              if ((await query.executeTakeFirst()) !== undefined) return true;
            }
            return false;
          },
          // What payments say to everybody, a rehearsal left out.
          paysLive: async () => deps.pay !== undefined && (await deps.pay.takesPaymentsFor(ok.key.connectionId, appKey, found.table.id)),
          // A rehearsal's booking gets a test link, and only once it is a sample row: never a live one.
          payUrl: async (row) => (rehearsedBy !== null && !(await isSampleRow(meta, sampleAt(found.table), keyOf(found.table, row))) ? null : payUrlOf(request, ok, found.table, row, true, rehearsedBy)),
          entered: async (rows) => {
            await stampRowSurface(request, ok.key.connectionId, found.table, rows[0]!.row);
            await touchKey(ok.key.keyId);
            for (const { table, row } of rows) await rehearsed(table, row);
          },
          rehearsed,
          shown: (row) => {
            const projected: Record<string, unknown> = {};
            for (const column of found.resource.expose) projected[column] = row[column];
            return wallTimesAsInstants(projected, found.table.columns, found.dialect);
          },
        };
      },
    });

    /* ---------------------------------------------------------- calendar feed */

    /**
     * A PERSON'S OWN CALENDAR FEED, for a signed-in person who proved
     * their mailbox, on a key whose sign-in entry names one (`calendar`):
     *
     *   GET    /public/calendar-feed          my link (made the first time it is asked for)
     *   POST   /public/calendar-feed/renew    a new link: the old one stops now
     *   DELETE /public/calendar-feed          no link: the old one stops now
     *
     * The link is on this server's public address and is the only gate the
     * feed has, so it is told to its own person alone and never kept by a cache.
     */
    const feedReply = z.object({ data: z.object({ link: z.string().nullable() }) });
    const customerFeedPlace = async (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }) => {
      const person = await accountOf(request, reply, ok);
      if (person === null) return null;
      // A guardian's own feed is their own: never a student's through the header.
      if (person.session.guardian !== undefined || ok.key.managedBy === null || person.row === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      const found = await customerFeedOf({ meta }, person.found.view, ok.key.connectionId, ok.key.managedBy, person.found.table.id);
      const address = person.row[found?.email ?? ''];
      if (found === null || typeof address !== 'string' || address.trim() === '') {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return null;
      }
      const row = rowKeyOf(person.found.table, person.row);
      return { place: { connection: ok.key.connectionId, app: ok.key.managedBy, table: person.found.table.id, row }, address: addressDigest(address) };
    };
    const feedLinkOf = async (place: { connection: string; app: string; table: string; row: string }, address: string, nonce: string | null): Promise<string | null> => {
      const origin = await storedPublicOrigin(meta);
      const install = await settingsRepo(meta).get('system.instanceId');
      if (origin === null || nonce === null || typeof install !== 'string' || install === '') return null;
      const token = makeCustomerFeedToken(await mailLinkKeys(meta, deps.env.ADMINIUM_SECRET).feed(), { install, ...place, address, nonce });
      return feedUrl(origin, token);
    };
    app.options('/public/calendar-feed', { schema: { hide: true } }, preflight);
    app.get(
      '/public/calendar-feed',
      { config: { rateLimitBucket: 'public' }, schema: { response: { 200: feedReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const found = await customerFeedPlace(request, reply, ok);
        if (found === null) return reply;
        personal.add(request);
        return reply.send({ data: { link: await feedLinkOf(found.place, found.address, await customerFeedNonces(meta).ensure(found.place, Date.now())) } });
      },
    );
    app.options('/public/calendar-feed/renew', { schema: { hide: true } }, preflight);
    app.post(
      '/public/calendar-feed/renew',
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { response: { 200: feedReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const found = await customerFeedPlace(request, reply, ok);
        if (found === null) return reply;
        const nonce = await customerFeedNonces(meta).renew(found.place, Date.now());
        await auditWrite(request, ok, 'public.calendar-feed.renewed', {});
        personal.add(request);
        return reply.send({ data: { link: await feedLinkOf(found.place, found.address, nonce) } });
      },
    );
    app.delete(
      '/public/calendar-feed',
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { response: { 200: feedReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const found = await customerFeedPlace(request, reply, ok);
        if (found === null) return reply;
        await customerFeedNonces(meta).stop(found.place);
        await auditWrite(request, ok, 'public.calendar-feed.stopped', {});
        return reply.send({ data: { link: null } });
      },
    );

    /* ------------------------------------------------------------ memberships */

    if (deps.memberships !== undefined) {
      const wired = deps.memberships;
      const cancelFormDeps = (): CancelFormDeps => ({
        meta,
        manager,
        views,
        crypto: addressCrypto,
        addressSecret,
        actions: wired.signup,
        ownAddress: deps.deskLinks?.ownAddress,
        hub: wired.staff?.hub,
        appName: wired.staff?.appName,
        logger: app.log,
      });
      if (app.hasDecorator('jobs')) registerCancelFormJob(app.jobs.registry, cancelFormDeps());
      // A reply nobody reads: a read of a table the key may not reach is "none", never a second answer.
      const unread = { code: () => unread, send: () => unread, header: () => unread, status: () => unread } as unknown as FastifyReply;
      registerMembershipsPublic(app as unknown as FastifyInstance, {
        meta,
        ...wired,
        gate: (request, reply, limit, opts) => gate(request, reply, limit, opts),
        fail,
        auditWrite: (request, ok, action, changes) => auditWrite(request, ok, action, changes),
        preflight,
        person: async (request, reply, ok) => {
          const account = await accountOf(request, reply, ok);
          if (account === null) return null;
          const email = account.row?.[account.claim.email];
          if (account.row === null || typeof email !== 'string' || !email.includes('@')) {
            fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
            return null;
          }
          return { customerKey: rowKeyOf(account.found.table, account.row), email };
        },
        buyerRefused,
        admitted: (entry, who) => admitted({ meta, sources: wired.signup.sources, ...(wired.signup.now === undefined ? {} : { now: wired.signup.now }) }, entry, who),
        quietPerson: async (_request, ok) => {
          const session = ok.session;
          const claim = ok.key.scope.claim;
          if (session === null || session.kind === 'token' || session.level !== 'verified' || claim === null || claim === undefined || session.grant.ref !== claim.ref) return null;
          const view = await viewFor(ok.key.connectionId);
          const identity = ok.key.scope.byRef.get(session.grant.ref);
          if (view === null || identity === undefined) return null;
          const { db } = await manager.data(ok.key.connectionId);
          const table = view.table(identity.table);
          const rows = (await db.selectFrom(table.id).selectAll().where((eb) => eb(db.dynamic.ref(session.grant.column), '=', session.grant.value as never)).limit(2).execute()) as Row[];
          return rows.length === 1 ? rowKeyOf(table, rows[0]!) : null;
        },
        childOf: (_request, reply, ok, child) => followedChild(reply, ok, child),
        readTable: async (request, ok, table) => {
          const resource = [...ok.key.scope.byRef.values()].find((one) => one.table === table && one.actions.has('read') && one.kind === 'records');
          const found = resource === undefined ? null : await resolveResource(request, unread, ok, resource.ref, 'read');
          if (found === null) return null;
          const result = await runList({
            db: readerFor(found, found.table, found.visibility),
            view: found.view,
            table: found.table,
            params: { limit: 200, count: 'none' },
            canReadPii: false,
            dialect: found.dialect,
            mandatory: found.predicate ?? undefined,
            ...heldAs(found.resource),
            exposeColumns: [...found.table.columns.keys()],
            searchColumns: found.resource.searchable,
          });
          return (result.data as Row[]).map((row) => ({ key: rowKeyOf(found.table, row), row }));
        },
        rehearsing,
        guestBase: (connectionId, appKey) => guestBaseOn({ meta }, appKey, connectionId).catch(() => null),
        appPaysOnline: async (connectionId, appKey, periodsTable) => {
          const view = await viewFor(connectionId);
          if (view === null) return false;
          let table;
          try {
            table = view.table(periodsTable);
          } catch {
            return false;
          }
          const profile = await payableProfilesRepo(meta).byTable(connectionId, table.id);
          return profile !== null && profile.ownerApp === appKey && profile.enabled;
        },
        payPeriod: async (request, { connectionId, appKey, periodsTable, periodKey, mode }) => {
          const view = await viewFor(connectionId);
          if (view === null || deps.pay === undefined) return null;
          let table;
          try {
            table = view.table(periodsTable);
          } catch {
            return null;
          }
          const pk = pkOfRowKey(table, periodKey);
          if (pk === null) return null;
          const entity = { connectionId, table: table.id, pk, label: periodKey };
          // A test membership's period: a test link on this address, for the person rehearsing alone. Never a live one.
          if (mode === 'test') {
            const by = await rehearsing(request);
            if (by === null) return null;
            const started = await deps.pay.startTest(entity, appKey, originOf(request), by, framedStart(request));
            return started.ok ? started.payUrl : null;
          }
          const started = await deps.pay.start(entity, appKey, framedStart(request));
          return started.ok ? started.payUrl : null;
        },
        mailLocale: (request, asked) => linkLocale(request, asked),
        cancelForm: async (input) => {
          const payload = cancelFormPayload(addressCrypto, input);
          if (app.hasDecorator('jobs')) {
            await app.jobs.enqueue({ kind: CANCEL_FORM_JOB_KIND, payload: payload as unknown as Record<string, unknown> });
            return;
          }
          // A server with no queue (a route test) does it just after answering.
          setImmediate(() => {
            void runCancelForm(cancelFormDeps(), payload).catch((error: unknown) => {
              app.log.warn({ err: error }, 'cancel form work failed');
            });
          });
        },
        ...(deps.cardTesting === undefined
          ? {}
          : {
              countStart: (request: FastifyRequest) => deps.cardTesting!.countStart(startAddressOf(deps.env.ADMINIUM_SECRET, request.ip)),
              startAddress: (request: FastifyRequest) => startAddressOf(deps.env.ADMINIUM_SECRET, request.ip),
              startsPaused: async () => (await deps.cardTesting!.pausedUntil()) !== null,
            }),
      });
    }

    /**
     * SIGN OUT EVERYWHERE. Every session of this person ends — this one too —
     * and every sign-in link still open to their address is taken back (the
     * usual reason to press it is that someone else had their mailbox). The
     * other devices are told why on their next request. A row's own link is
     * not a session of the person's and stays; "Make a new link" closes one.
     */

    /**
     * WHERE I STAND ON TEXTS. A verified person's own standing on the app's
     * texts, for their Prefs: per purpose `yes`, `no`, `not-asked`, `stopped`
     * (and who may lift a stop: `start`, they text START to the business's
     * number), or `no-phone`, for the number their own row holds
     * (`people.phone`). Only a session that proved them; never the number in
     * full, never who else asked (`sms/consent/standing-view.ts`).
     */
    app.options('/public/texts/standing', { schema: { hide: true } }, preflight);
    app.get(
      '/public/texts/standing',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: publicTextStandingReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        if (deps.texts === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const { found, row } = person;
        if (row === null || found.table.primaryKey.length === 0) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const declared = await peopleTablesOf(meta).of(ok.key.connectionId, found.view.model, found.table.id);
        const view = await textStandingOf(deps.texts.consent, {
          phone: declared?.phone === undefined ? null : row[declared.phone],
          country: await deps.texts.country(),
          person: { connectionId: ok.key.connectionId, table: found.table.id, key: rowKeyOf(found.table, row) },
          app: ok.key.managedBy,
        });
        return reply.send({ data: { ready: await deps.texts.ready(), ...view } });
      },
    );

    /**
     * WHETHER TEXTS CAN COME: a provider and a sender are set and the operator
     * has not switched texts off. A plain yes or no for any key, so a page
     * draws no box a text would never follow; it names nothing of the account.
     */
    app.options('/public/texts', { schema: { hide: true } }, preflight);
    app.get(
      '/public/texts',
      { config: { rateLimitBucket: 'public' }, schema: { response: { 200: publicTextsReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        return reply.send({ data: { ready: deps.texts === undefined ? false : await deps.texts.ready() } });
      },
    );

    app.options('/public/session/revoke-all', { schema: { hide: true } }, preflight);
    app.post(
      '/public/session/revoke-all',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: { response: { 200: publicRecordReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const now = Date.now();
        await sessions.endBySubject(person.subject, 'elsewhere', now);
        // A film's token outlives the session it was handed to: the video service refuses this person's from now on.
        if (deps.video !== undefined) {
          const video = deps.video;
          void video.revoke(mediaPersonOf(person.session)).catch((error: unknown) => request.log.warn({ err: error }, 'the video service did not hear "sign out everywhere"'));
        }
        const address = person.row?.[person.claim.email];
        if (typeof address === 'string' && address !== '') await challenges.revokeLinks(linkSubject(hashAddress(addressSecret, address)), [ok.key.keyId], now);
        await auditWrite(request, ok, 'public.session.revoked-all', { ref: person.claim.ref });
        return reply.send({ data: {} });
      },
    );

    /*
     * KEEP ME SIGNED IN (LA13, `public-api/remember.ts`). The page sends its
     * device token, once: a new short session and a new device token come
     * back, and the old token is spent. The old token presented again after
     * the grace ends the device (it was copied); within it, another tab
     * renewed first and the page takes the token that tab kept.
     */
    app.options('/public/session/renew', { schema: { hide: true } }, preflight);
    app.post(
      '/public/session/renew',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: sessionRenewBody,
          response: { 200: sessionRenewReply, 401: publicErrorReply, 403: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link-verify');
        if (ok === null) return reply;
        const identity = linkIdentityOf(ok.key.scope);
        if (identity === null) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const limits = rememberRefusal(ok.key) === null ? await rememberOf(ok.key) : null;
        if (limits === null) return fail(reply, 403, 'PUBLIC_REMEMBER_REFUSED', 'This page cannot keep you signed in.');
        const token = parsePublicDeviceToken(request.body.device);
        const signInAgain = () => fail(reply, 401, 'PUBLIC_DEVICE_SIGNED_OUT', 'Sign in again.');
        if (token === null) return signInAgain();
        const now = Date.now();
        const presented = await devices.present(hashPublishableKey(token), DEVICE_ROTATION_GRACE_MS, now);
        // Another key's device is no device here, whatever it is.
        if (presented.found !== 'none' && presented.device.keyId !== ok.key.keyId) return signInAgain();
        if (presented.found === 'none') return signInAgain();
        if (presented.found === 'raced') return fail(reply, 409, 'PUBLIC_DEVICE_RACED', 'Another tab renewed first: use the token it kept.');
        if (presented.found === 'reused') {
          // A copy: every session the device minted ends, and the holders are told why.
          await sessions.endByDevice(presented.device.id, 'reused', now);
          await auditWrite(request, ok, 'public.session.device-reused', { ref: identity.ref });
        }
        if (presented.found !== 'live') {
          const why = presented.device.endedReason;
          if (typeof why === 'string') reply.header(SESSION_ENDED_HEADER, why);
          return signInAgain();
        }
        const device = presented.device;
        // A device is a device only on the surface it was kept on, as a session is.
        const on = requestSurfaces.get(request);
        if (on !== undefined && (device.surface ?? MAIN_SURFACE) !== on.id) return signInAgain();
        // The limits as they are now: a school that shortened them is obeyed from this use.
        const cap = Math.min(device.capAt, device.createdAt + limits.maxMs);
        if (cap <= now) return signInAgain();
        if (cap < device.capAt) await devices.lowerCap(device.id, cap);
        const grant = parseGrant(device.grants);
        // Still their person's: the address the device was kept for is still the one on their row.
        const pseudo: PublicSessionContext | null = grant === null ? null : { id: device.id, keyId: device.keyId, grant, level: 'verified', kind: 'link' };
        if (pseudo === null || grant?.ref !== identity.ref || !(await linkSessionStillTheirs(ok.key, pseudo))) {
          await devices.end(device.id, 'ended', now);
          return signInAgain();
        }
        const next = generatePublicDeviceToken();
        const rotated = await devices.rotate(device.id, device.tokenHash, next.tokenHash, limits.idleMs, now);
        if (rotated === null) return fail(reply, 409, 'PUBLIC_DEVICE_RACED', 'Another tab renewed first: use the token it kept.');
        const minted = generatePublicSessionToken();
        const expiresAt = Math.min(now + LINK_SESSION_IDLE_MS, rotated.expiresAt);
        await sessions.create(
          {
            keyId: ok.key.keyId,
            tokenHash: minted.tokenHash,
            grants: device.grants,
            expiresAt,
            level: 'verified',
            kind: 'link',
            subject: device.subject,
            deviceId: device.id,
            ...(device.surface === null ? {} : { surface: device.surface }),
          },
          now,
        );
        await auditWrite(request, ok, 'public.session.renewed', { ref: identity.ref });
        return reply.send({
          data: { session: minted.token, expiresAt, level: 'verified' as const, surface: device.surface ?? MAIN_SURFACE, device: { token: next.token, expiresAt: rotated.expiresAt } },
        });
      },
    );

    /*
     * STILL HERE: a page that holds a session and sends nothing else for a
     * while (a video playing, a quiz being thought over) keeps it, and its
     * device, alive. Only a request with the session header slides anything:
     * a video's bytes and a feed's fetch never do.
     */
    app.options('/public/session/alive', { schema: { hide: true } }, preflight);
    app.post(
      '/public/session/alive',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: sessionAliveReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const row = ok.session === null ? null : await sessions.findById(ok.session.id);
        if (row === null) return fail(reply, 401, 'PUBLIC_SESSION_REQUIRED', 'Sign in first.');
        return reply.send({ data: { expiresAt: Number(row.expiresAt) } });
      },
    );

    /*
     * THE DEVICES a person is kept signed in on, each with a rough name and
     * when it was last used, and the one this request came from. Each can be
     * ended alone; "sign out everywhere" ends them all.
     */
    app.options('/public/session/devices', { schema: { hide: true } }, preflight);
    app.options('/public/session/devices/:id', { schema: { hide: true } }, preflight);
    app.get(
      '/public/session/devices',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: sessionDevicesReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const listed = await devices.listLive(ok.key.keyId, person.subject);
        return reply.send({
          data: listed.map((device) => ({
            id: device.id,
            label: device.label,
            signedInAt: device.createdAt,
            lastUsedAt: device.lastUsedAt,
            expiresAt: device.expiresAt,
            current: person.session.deviceId === device.id,
          })),
        });
      },
    );
    app.delete(
      '/public/session/devices/:id',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: sessionDeviceParams,
          response: { 200: publicRecordReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const device = await devices.findById(request.params.id);
        // Only their own, on this key: anything else is the one 404.
        if (device === null || device.keyId !== ok.key.keyId || device.subject !== person.subject || device.endedAt !== null) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const now = Date.now();
        await devices.end(device.id, 'ended', now);
        await sessions.endByDevice(device.id, 'ended', now);
        await auditWrite(request, ok, 'public.session.device-ended', { ref: person.claim.ref });
        return reply.send({ data: {} });
      },
    );

    /**
     * The column a person is greeted by: the one the app's emails name its
     * people by (its outbox's recipient name, on this table), else one the
     * schema reads as a person's name. Never the first column the entry
     * shows, which may be a key, a phone number or an address. None: no name.
     */
    const greetingColumn = async (key: Pick<ResolvedKey, 'managedBy' | 'connectionId'>, table: ResolvedTable, address: string): Promise<string | null> => {
      if (key.managedBy !== null) {
        const box = await appOutboxesRepo(meta).findOnConnection(key.managedBy, key.connectionId);
        try {
          const recipient = box === null ? undefined : (JSON.parse(box.definition) as { recipient?: { table?: unknown; name?: unknown } }).recipient;
          const named = recipient?.name;
          if (typeof named === 'string' && named !== address && table.columns.has(named) && (recipient?.table === table.id || recipient?.table === table.name)) return named;
        } catch {
          // An outbox that does not read: the schema's reading below.
        }
      }
      return table.table?.columns.find((column) => column.name !== address && column.semantics?.primary === 'person-name')?.name ?? null;
    };

    /*
     * MY DATA (plan 92 LA25): a person signed in by email downloads what the install keeps under their proved address,
     * as the privacy download finds it, within this key's install only. Opened by the identity entry's `download`;
     * proved moments ago, as "delete my details" is. Counts only in the audit; never kept by a browser or a cache.
     */
    app.options('/public/account/data', { schema: { hide: true } }, preflight);
    app.get(
      '/public/account/data',
      { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { response: { 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const { found, session, row } = person;
        if (found.resource.download !== true || deps.download === undefined) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const now = Date.now();
        if (!(await freshlyProved(session, now))) return fail(reply, 403, 'PUBLIC_CODE_STEP_UP', 'Confirm a new code first.');
        const installId = ok.key.installId ?? null;
        if (row === null || installId === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const address = provedAddressOf(ok.key.scope, session, row, addressSecret);
        if (address === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        const reach = { meta, manager: deps.manager, consent: deps.download.consent, secret: deps.download.secret };
        const install = new Set([installId]);
        // By the address they proved and their own row: never by one somebody typed for letters, on this row or another's
        // (`privacy/whose.ts`), and never what has somebody else's name on it (`privacy/my-data.ts`).
        const { found: mine, byAddressAlone } = await myDataOf(reach, { address, own: { connectionId: ok.key.connectionId, table: found.table.id, key: rowKeyOf(found.table, row) } }, install);
        // The pictures and papers they gave, on rows that are surely theirs: not what the business put there, nor what the address alone led to.
        const alone = (source: string, key: string) => byAddressAlone.some((one) => one.file === source && (one.keys.length === 0 || one.keys.includes(key)));
        const { found: kept, files } = deps.storage === undefined ? { found: mine, files: [] } : await withFiles(mine, { meta, storage: deps.storage, may: (file, source, key) => givenByVisitor(file) && !alone(source.id, key) });
        const { t } = await translatorForLocale(meta, negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null)));
        // Logged before the file is answered, as the privacy download logs it: the person themselves, by this key.
        if (kept.loggedRows.length > 0) {
          const opens: ReadLogOpen[] = kept.loggedRows.map((one) => ({ ...one, actorId: ok.key.keyId, actorLabel: 'The person, downloading their own data', door: 'privacy' as const }));
          for (let from = 0; from < opens.length; from += READ_LOG_BATCH_MAX) await readLogRepo(meta).record(opens.slice(from, from + READ_LOG_BATCH_MAX), now);
        }
        await auditWrite(request, ok, 'public.account.downloaded', { ref: person.claim.ref, counts: countsOf(kept.sources) });
        personal.add(request);
        void reply.header('cache-control', 'no-store');
        void reply.header('content-type', 'application/zip');
        void reply.header('content-disposition', `attachment; filename="my-data-${new Date(now).toISOString().slice(0, 10)}.zip"`);
        // Written as it is made: one file of theirs in memory at a time (`personZip`).
        return reply.send(Readable.from(personZip(kept, now, [], [aboutMyData(t, byAddressAlone), ...files]), { objectMode: false }) as unknown as never);
      },
    );

    /**
     * DELETE MY DETAILS. The person's own row keeps its key (the rows that
     * point at it stay theirs: a ticket still opens at the door, the desk
     * still finds a stay, a confirmation's link still opens its booking) and
     * loses every column the identity names — their address first, so no
     * link or code can sign them in again. Stamped, audited without values,
     * and told to the rules as a forgetting; every session ends (saying why),
     * every open sign-in link is taken back, and the old address gets one last
     * email saying so. Only a session that proved the mailbox moments ago may.
     *
     * Where the app lets them say what becomes of what they made
     * (`forget.choices`), the delete carries their answer: refused without
     * one, before anything is changed, and never answered for them.
     */
    app.options('/public/account', { schema: { hide: true } }, preflight);
    app.delete(
      '/public/account',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          body: publicForgetBody,
          response: { 200: publicRecordReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-code');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        const { found, session, row } = person;
        const forget = found.resource.forget ?? null;
        if (forget === null) return fail(reply, 403, 'PUBLIC_CLAIM_UNAVAILABLE', 'This key does not support claims.');
        const answers = Object.keys(forget.choices ?? {});
        const answer = (request.body as { choice?: string } | null | undefined)?.choice;
        if (answers.length > 0 ? answer === undefined || !answers.includes(answer) : answer !== undefined) {
          return fail(reply, 400, 'PUBLIC_FORGET_CHOICE', answers.length > 0 ? 'Say what becomes of what you made.' : 'There is nothing to choose here.', { choices: answers });
        }
        const now = Date.now();
        if (!(await freshlyProved(session, now))) return fail(reply, 403, 'PUBLIC_CODE_STEP_UP', 'Confirm a new code first.');
        if (row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        /*
         * What they pay for themselves is theirs to end first: they are signed
         * out for good after this, and a subscription would go on charging a
         * person who can no longer open the page that cancels it.
         */
        if (deps.memberships?.stillPaying !== undefined && found.table.primaryKey.length === 1) {
          const paying = await deps.memberships.stillPaying({ connectionId: ok.key.connectionId, table: found.table.id, key: rowKeyOf(found.table, row) });
          if (paying !== null) {
            return fail(reply, 409, 'PUBLIC_MEMBERSHIP_RUNNING', STILL_PAYING[paying.reason], { reason: paying.reason, ...(paying.until === null ? {} : { until: new Date(paying.until).toISOString() }) });
          }
        }
        // What they chose, held against the tables as they are now, before anything is changed.
        let chosen: ForgetChoice | null = null;
        if (answer !== undefined) {
          try {
            chosen = forgetChoice({
              view: found.view,
              dialect: found.dialect,
              person: found.table,
              personKey: row[found.table.primaryKey[0]!],
              steps: forget.choices![answer]!,
              kept: await keptOn(meta, ok.key.connectionId, found.view),
              currency: () => Promise.resolve(ok.key.scope.currency),
            });
          } catch (error) {
            if (!(error instanceof ForgetStepGone)) throw error;
            request.log.warn({ err: error }, 'what a person chose about what they made cannot be done');
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        const personKey = row[found.table.primaryKey[0]!];
        // Somebody on hold is not deleted, here as little as by staff (`privacy/forget-later.ts`): refused whole, and what they asked for waits.
        const inTheWay = await holdsOver(meta, found.view, ok.key.connectionId, async (): Promise<TouchedRow[]> => [
          { table: found.table, key: rowKeyOf(found.table, row) },
          ...(found.table.primaryKey.length === 1 ? await ownCopyRows(found.db, found.dialect, await ownCopyTables(meta, ok.key.connectionId, found.view, found.table, forget.copies === true), personKey, '') : []).map(({ table, key, before }) => ({ table, key, row: before })),
          ...(chosen === null ? [] : await chosen.rows(found.db)).map(({ table, key, before }) => ({ table, key, row: before })),
          ...(await parcelRowsOfPerson(meta, found.db, ok.key.connectionId, found.view, found.table, row)).map(({ table, key }) => ({ table: { id: table }, key })),
        ]);
        if (inTheWay.length > 0) {
          await askedToForget(
            { meta, hub: app.hasDecorator('realtime') ? app.realtime : undefined },
            inTheWay,
            { table: found.table.id, key: rowKeyOf(found.table, row), email: person.claim.email, choice: answer ?? null, at: now },
            (await senderOf(ok.key)).appName,
          );
          await auditWrite(request, ok, 'public.identity.forget-asked', { ref: person.claim.ref });
          return fail(reply, 409, 'PUBLIC_FORGET_LATER', "We can't delete this right now. Your request has reached the team.");
        }
        /*
         * What somebody else pays for them ends with what was paid, as when the
         * owner erases them: nobody goes on paying for a person with no name.
         * Before anything of theirs is changed, so a payment service that cannot be told leaves them as they were.
         */
        if (deps.memberships?.endPaidByOthers !== undefined && found.table.primaryKey.length === 1) {
          const ended = await deps.memberships.endPaidByOthers([{ connectionId: ok.key.connectionId, table: found.table.id, key: rowKeyOf(found.table, row) }]);
          if (ended.away > 0) return fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'This cannot be done right now. Try again later.');
        }
        const oldAddress = row[person.claim.email];
        const values: Row = {};
        for (const column of forget.columns) {
          const resolved = found.table.columns.get(column);
          // A yes/no goes to no: a boolean as false, one the database keeps as a number (a bool on SQLite) as 0.
          const flag = resolved?.logicalType === 'boolean' || forget.flags?.includes(column) === true;
          values[column] = flag && resolved?.nullable === false ? (resolved.logicalType === 'boolean' ? false : 0) : null;
        }
        if (forget.stamp !== undefined) values[forget.stamp] = new Date(now).toISOString();
        const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column]]));
        const entity: RecordRef = { connectionId: ok.key.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) };
        /*
         * The app stops the person's own links too (its choice): each of their
         * rows' links gets a new code — closing every session the old one
         * opened — and those sessions end, told why. First, so a link that
         * could not be stopped leaves the person as they were, to try again.
         */
        if ((forget.links ?? []).length > 0) {
          try {
            await stopOwnLinks(request, ok, found.view, found.db, found.dialect, forget.links!, session.grant.value, now);
          } catch (error) {
            request.log.warn({ err: error }, 'a forgotten person\'s own links could not all be stopped');
            if (lostRace(error)) return busy(reply);
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // What the law protects most goes before anything else, its files with it: refused as a whole while one will not go.
        if (deps.special !== undefined && found.table.primaryKey.length === 1) {
          try {
            await deps.special.forget([{ connectionId: ok.key.connectionId, table: found.table.id, key: String(row[found.table.primaryKey[0]!]) }]);
          } catch {
            request.log.warn({ table: found.table.id }, 'a forgotten person\'s special rows could not all be removed');
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // Their reviews keep their stars and words and lose their name (`reviews/erase.ts`): first, so a person told they are forgotten is.
        if (deps.reviews !== undefined && found.table.primaryKey.length === 1) {
          try {
            await forgetReviews({ meta, installs: await deps.reviews.installs(), view: found.view, db: found.db }, { table: found.table, key: String(row[found.table.primaryKey[0]!]), app: ok.key.managedBy });
          } catch (error) {
            request.log.warn({ err: error }, 'a forgotten person\'s reviews could not lose their name');
            if (lostRace(error)) return busy(reply);
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // The private links about them, while their rows still say which they are: whoever holds an old mail reads no more.
        const linked = { connectionId: ok.key.connectionId, table: found.table.id, key: rowKeyOf(found.table, row) };
        if (deps.statusLinks !== undefined) {
          try {
            await deps.statusLinks.end([linked]);
          } catch (error) {
            request.log.warn({ err: error }, 'a forgotten person\'s private links could not be ended');
            if (lostRace(error)) return busy(reply);
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // Their stored labels and customs invoices: first, so a person told they are forgotten is. A file that cannot be removed now is already out of reach, and the daily sweep tries it again.
        const labelStore = deps.storage;
        let parcelRows: Awaited<ReturnType<typeof parcelRowsOfPerson>> = [];
        if (labelStore !== undefined) {
          try {
            parcelRows = await parcelRowsOfPerson(meta, found.db, ok.key.connectionId, found.view, found.table, row);
            await eraseLabelsOfRows({ meta, storage: labelStore }, parcelRows, now);
          } catch (error) {
            request.log.warn({ err: error }, 'a forgotten person\'s labels could not be erased');
            if (lostRace(error)) return busy(reply);
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // What the rows a choice writes let go of: written down before the write stands, done once it does (`privacy/let-go.ts`).
        const letGone: LetGoDeps = {
          ...letGoDeps,
          failed: (error, what) => request.log.warn({ err: error, what }, 'what a forgotten person\'s rows let go of could not all be removed; tried again later'),
        };
        const letGo = async (rows: readonly ForgottenRow[]): Promise<void> => letGoOf(letGone, ok.key.connectionId, rows, await filesOf(meta, ok.key.connectionId, rows));
        const coming = async (rows: readonly ForgottenRow[]): Promise<void> => {
          if (app.hasDecorator('jobs')) await noteLetGo(meta, (job) => app.jobs.enqueue(job), ok.key.connectionId, rows);
        };
        // Somebody with a great many rows: most of them now, a part at a time, so the last transaction holds few.
        if (chosen !== null) {
          try {
            if (!(await chosen.before(found.db, letGo, coming))) return busy(reply);
          } catch (error) {
            request.log.warn({ err: error }, 'what a forgotten person made could not be changed');
            if (lostRace(error)) return busy(reply);
            return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          }
        }
        // A yes they gave is withdrawn, by them, before the column that held it is emptied: the log never says yes for a forgotten person.
        await deps.peopleConsent?.withdrawOnForget({ connectionId: ok.key.connectionId, view: found.view, table: found.table, row, columns: forget.columns });
        // The app's word: their copies on the rows linked to them go in the same transaction as their own row. Without it, only a copy marked to go in any case.
        const ownCopies = found.table.primaryKey.length === 1 ? await ownCopyTables(meta, ok.key.connectionId, found.view, found.table, forget.copies === true) : [];
        // …and what an add-on was handed of them, by the same word.
        const handing = forget.copies === true && found.table.primaryKey.length === 1;
        const erasedName = ownCopies.length === 0 && !handing ? '' : await erasedNameOf(meta);
        const handedOver = async (db: Kysely<SourceDatabase>) => (handing ? handedOverRows({ meta, connectionId: ok.key.connectionId, db, dialect: found.dialect, view: found.view, person: found.table, row, erasedName, currency: ok.key.scope.currency }) : []);
        // What they still hold on an add-on's table (a pack, a gift card): emptied if its value has ended, kept and marked if not (`privacy/held-values.ts`).
        const heldTables = found.table.primaryKey.length === 1 ? await holderTablesOn(meta, ok.key.connectionId, found.view) : [];
        const heldAddress = heldTables.length === 0 ? null : provedAddressOf(ok.key.scope, session, row, addressSecret);
        const heldNames = heldAddress === null ? null : await heldIndex(meta, ok.key.connectionId, found.view);
        let heldKept = 0;
        // Their files on those rows, and on their own: written down before the write stands, as a choice's are.
        const own: ForgottenRow = { table: found.table, key: rowKeyOf(found.table, row), before: row, emptied: [...forget.columns] };
        const noted = rowsWithFiles([own, ...(await ownCopyRows(found.db, found.dialect, ownCopies, personKey, erasedName)), ...(await handedOver(found.db))]);
        if (noted.length > 0) await coming(noted);
        let blanked: ForgottenRow[] = [];
        let left: ForgottenRow[] = [];
        let gone: { table: ResolvedTable; row: Row }[] = [];
        try {
          await writes.update({
            target: { connectionId: ok.key.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone },
            pk,
            values,
            ...(ownCopies.length === 0 && heldNames === null && chosen === null && !handing
              ? {}
              : {
                  inside: async (db: Kysely<SourceDatabase>) => {
                    // Read before their own copies are emptied, which say whose each row is.
                    const handed = await handedOver(db);
                    gone = handed.flatMap((one) => (one.whole ? [{ table: one.table, row: one.before }] : []));
                    blanked = [...(await blankOwnCopies(db, found.dialect, ownCopies, personKey, erasedName, ok.key.scope.currency)), ...(await clearHandedOver(db, handed))];
                    if (chosen !== null) left = await chosen.inside(db);
                    if (heldAddress !== null && heldNames !== null) {
                      const asker = { address: heldAddress, key: installedCustomerKey(ok.key.connectionId, heldAddress), person: { table: found.table, key: row[found.table.primaryKey[0]!] } };
                      heldKept = (await forgetHeld(db, found.dialect, found.view, heldNames, heldTables, asker, now)).kept;
                    }
                  },
                }),
            // The row as read: the rules hear what was forgotten, and the address watch leaves a forgetting to this route.
            before: row,
            context: await publicWriteContext(request, ok),
            mapError: refuseWrite,
            announce: async ({ before, after }) => {
              // Named by the row, never by what it held.
              await auditWrite(request, ok, 'public.identity.forgotten', { ref: person.claim.ref }, entity);
              invalidateWidgetData(app, ok.key.connectionId, found.table.id);
              publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, { connectionId: ok.key.connectionId, table: found.table, action: 'update', pk, row: after });
              await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: found.table, action: 'update', entity, before, after, origin: 'public', cause: 'forget' });
            },
          });
        } catch (error) {
          if (error instanceof PublicWriteRefused) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
          if (error instanceof PublicSlotRefused) return fail(reply, 409, error.code, error.message, error.params);
          if (lostRace(error)) return busy(reply);
          if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
          if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
          throw error;
        }
        /*
         * It stands. Signed out everywhere before anything else is seen to:
         * another browser of theirs may have been writing all along, and what
         * it wrote since the choice read their rows is chosen about too.
         */
        await sessions.endBySubject(person.subject, 'forgotten', now);
        await letGo(left);
        await forgetNotesOf(meta, ok.key.connectionId, gone, (fields, message) => request.log.warn(fields, message));
        // The files alone: the calendars and the log hear of these rows below.
        const filed = rowsWithFiles([own, ...blanked]);
        await letGoOf({ ...letGone, calendars: undefined }, ok.key.connectionId, filed, await filesOf(meta, ok.key.connectionId, filed));
        for (let tries = 1; chosen !== null; tries += 1) {
          try {
            await chosen.after(found.db, letGo, coming);
            break;
          } catch (error) {
            if (lostRace(error) && tries < 3) continue;
            request.log.warn({ err: error }, 'what a forgotten person wrote during the delete could not be changed');
            break;
          }
        }
        const blankedRows = blanked.map((one) => ({ connectionId: ok.key.connectionId, table: one.table.id, key: one.key }));
        // Those rows were written without an announcement, now committed: what they put in staff calendars is written again, nameless.
        if (blanked.length > 0) {
          await deps.calendars?.onErased({ address: '', rows: blankedRows }).catch((error: unknown) => {
            request.log.warn({ err: error }, 'a forgotten person\'s calendar events could not be queued');
          });
        }
        // …and the links of their copies' rows, with any made in the moment between: a message on its way, or somebody at the desk.
        await deps.statusLinks?.end([linked, ...blankedRows]).catch((error: unknown) => {
          request.log.warn({ err: error }, 'a forgotten person\'s private links could not all be ended');
        });
        await deps.pins?.end([linked, ...blankedRows]).catch((error: unknown) => {
          request.log.warn({ err: error }, 'a forgotten person\'s PINs could not all be forgotten');
        });
        // Once more, now the row is empty: for a label bought in the moment before it was.
        if (labelStore !== undefined) {
          await eraseLabelsOfRows({ meta, storage: labelStore }, parcelRows, Date.now()).catch((error: unknown) => {
            request.log.warn({ err: error }, 'a forgotten person\'s labels could not all be erased');
          });
        }
        // What the log and the removed-row history kept of these rows goes too, as in the staff erasure.
        try {
          const ownKey = rowKeyOf(found.table, row);
          const copied = new Map<string, Set<string>>();
          for (const copy of ownCopies) copied.set(copy.table.id, new Set([...(copied.get(copy.table.id) ?? []), ...copy.columns.keys()]));
          const byTable = new Map<string, Set<string>>();
          for (const one of blanked) byTable.set(one.table.id, (byTable.get(one.table.id) ?? new Set<string>()).add(one.key));
          const images: ImageTarget[] = [
            { connectionId: ok.key.connectionId, table: found.table.id, keys: [ownKey], columns: new Map([[ownKey, withTold(found.table, forget.columns)]]), own: true },
            ...[...byTable].map(([table, keys]): ImageTarget => ({ connectionId: ok.key.connectionId, table, keys: [...keys], columns: new Map([...keys].map((key) => [key, [...(copied.get(table) ?? [])]])), own: false })),
          ];
          const removedImages = await scrubRemovedRows(meta, images, []);
          await scrubAuditImages(meta, [...images, ...removedImages.copies]);
        } catch (error) {
          request.log.warn({ err: error }, 'what the log kept of a forgotten person could not all be emptied');
        }
        if (typeof oldAddress === 'string' && oldAddress !== '') {
          await challenges.revokeLinks(linkSubject(hashAddress(addressSecret, oldAddress)), [ok.key.keyId], now);
          if (plausibleAddress(oldAddress)) {
            const locale = negotiateLocale(request.headers['accept-language']) ?? (await recipientLocale(meta, null));
            // The name it greeted them by, as it stood: read before it went — by the column that names them, else none.
            const name = (await greetingColumn(ok.key, found.table, person.claim.email)) ?? undefined;
            await enqueueEmail(
              { meta, logger: request.log },
              {
                to: oldAddress.trim(),
                templateKey: DETAILS_DELETED_TEMPLATE_KEY,
                locale,
                always: true,
                vars: {
                  appName: (await senderOf(ok.key)).appName,
                  name: name === undefined ? '' : String(row[name] ?? ''),
                  // What became of the links they hold, as this app declared it.
                  ...detailsDeletedLines((await translatorForLocale(meta, locale)).t, (forget.links ?? []).length > 0, { kept: heldKept, giftsUnreached: reachesGiftsOnlyBySale(heldTables) }),
                },
              },
            );
          }
        }
        // A number and a yes/no, never a code or a value: what the page tells them stays.
        return reply.send({ data: { keptBalances: heldKept, giftsNotLinked: reachesGiftsOnlyBySale(heldTables) } });
      },
    );

    /** A row's own link, made again (its new code written as a server action), heard of as any public change is. */
    const renewed = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      target: WriteTarget,
      row: Row,
      column: string,
      refine?: (query: never) => never,
      /** `inside`: run in the renewal's transaction (it rolls back with it); `committed`: told once the new code is kept, before anything is announced. */
      also: { inside?: (db: Kysely<SourceDatabase>, after: Row) => Promise<void>; committed?: () => void } = {},
    ): Promise<Row | null> => {
      const pk = Object.fromEntries(target.table.primaryKey.map((c) => [c, row[c]]));
      const entity: RecordRef = { connectionId: ok.key.connectionId, table: target.table.id, pk, label: pkLabel(target.table, pk) };
      const context = await publicWriteContext(request, ok);
      return renewOwnLink({
        writes:
          refine === undefined && also.inside === undefined
            ? writes
            : { update: (input) => writes.update({ ...input, ...(refine === undefined ? {} : { refine: refine as never }), ...(also.inside === undefined ? {} : { inside: also.inside }) }) },
        target,
        row,
        column,
        context,
        announce: async ({ before, after }) => {
          also.committed?.();
          // Named by the row, never by the code.
          await auditWrite(request, ok, 'public.link.renewed', { table: target.table.id, column, key: `public:${ok.key.keyId}` }, entity, true);
          publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, { connectionId: ok.key.connectionId, table: target.table, action: 'update', pk, row: after });
          await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: target.table, action: 'update', entity, before, after, origin: 'public' });
        },
      });
    };

    /**
     * Every own link of a forgotten person's rows made again, and the sessions
     * those links opened ended ('forgotten'): each table the app named, its
     * rows whose person columns hold this person.
     */
    const stopOwnLinks = async (
      request: FastifyRequest,
      ok: { key: ResolvedKey; session: PublicSessionContext | null },
      view: SnapshotView,
      db: Kysely<SourceDatabase>,
      dialect: Dialect,
      links: readonly { table: string; column: string; people: readonly string[] }[],
      person: unknown,
      now: number,
    ): Promise<void> => {
      for (const link of links) {
        let table: ResolvedTable;
        try {
          table = view.table(link.table);
        } catch {
          continue;
        }
        const people = link.people.filter((column) => table.columns.has(column));
        if (people.length === 0 || !table.columns.has(link.column)) continue;
        const target: WriteTarget = { connectionId: ok.key.connectionId, view, table, db, dialect, timezone: ok.key.scope.timezone };
        // Every row of theirs, a page at a time in key order (a renewal changes no column a page is read by): none left out.
        for (let offset = 0; ; offset += OWN_LINKS_PAGE) {
          let page = db.selectFrom(table.id).selectAll().where((eb) => eb.or(people.map((column) => eb(db.dynamic.ref(column), '=', person as never))));
          for (const column of table.primaryKey) page = page.orderBy(column as never);
          const rows = (await page.limit(OWN_LINKS_PAGE).offset(offset).execute()) as Row[];
          for (const row of rows) {
            if (row[link.column] === null || row[link.column] === undefined) continue;
            await renewed(request, ok, target, row, link.column);
            const key = table.primaryKey[0];
            if (key !== undefined) await sessions.endBySubject(subjectOf(ok.key.connectionId, table.id, key, row[key]), 'forgotten', now);
          }
          if (rows.length < OWN_LINKS_PAGE) break;
        }
      }
    };

    /**
     * MAKE A NEW LINK. A person signed in by email makes their row's own link
     * again: a forwarded confirmation link stops opening the row — every
     * session it opened with it — and the new link is emailed as the app's
     * own message, to the row's person, once per new code. Never through a
     * row's own link (that session is the one being closed), never answered
     * with the code. Two asks at once make one new link: the second finds the
     * code already changed and changes nothing.
     */
    /* ---------------------------------------------------------- withdraw */

    /**
     * A BUYER WITHDRAWS FROM THEIR PURCHASE (`payments.payables[].withdraw`):
     * on their own (claimed) read of the purchases, signed in. Adminium writes
     * the withdrawal row with what the app's own formulas work out (the refund,
     * what is kept), moves the purchase (its gate closes), and starts a refund
     * of that amount on its online payment, as finance's own would be. The
     * browser names the purchase and its legal declaration's words, nothing
     * else: an amount it names is refused.
     *
     *   POST /public/records/:ref/:id/withdraw   { legal?: { name?, email?, language? } }
     */
    const withdrawLegal = z.object({ name: z.string().trim().min(1).max(200).optional(), email: z.string().trim().min(3).max(254).optional(), language: z.string().trim().min(2).max(16).optional() }).strict();
    const withdrawReply = z.object({ data: z.object({ withdrawal: z.record(z.string(), z.unknown()), refund: z.string().nullable() }) });
    const WITHDRAW_REFUSALS: Readonly<Record<string, string>> = {
      'not-paid': 'This purchase is not paid, so there is nothing to withdraw from.',
      window: 'The days to withdraw from this purchase have passed.',
      'no-right': 'This purchase has no right of withdrawal.',
      already: 'You withdrew from this purchase already.',
    };
    app.options('/public/records/:ref/:id/withdraw', { schema: { hide: true } }, preflight);
    app.post(
      '/public/records/:ref/:id/withdraw',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          body: z.record(z.string(), z.unknown()).optional(),
          response: { 201: withdrawReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 422: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const person = await accountOf(request, reply, ok);
        if (person === null) return reply;
        // A guardian withdraws nobody: the buyer does, or the school.
        if (person.session.guardian !== undefined || person.row === null || ok.key.managedBy === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        // What it is withdrawn from is the purchase, and what is given back the app's to work out: the browser names nothing more.
        const body = request.body ?? {};
        const extra = Object.keys(body).filter((key) => key !== 'legal');
        const legal = withdrawLegal.safeParse(body['legal'] ?? {});
        if (extra.length > 0 || !legal.success) return fail(reply, 422, 'PUBLIC_WRITE_REFUSED', 'A withdrawal names the purchase and nothing else.', { fields: extra.length > 0 ? extra : ['legal'] });
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        const profile = await payableProfilesRepo(meta).byTable(ok.key.connectionId, found.table.id);
        // The right to withdraw is the buyer's whether or not the app takes payments online now: a refund starts only where one was taken.
        const w = profile?.mapping?.withdraw;
        const status = profile?.mapping?.status ?? null;
        if (w === undefined || status === null || found.resource.claim === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        let pk: Row;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }
        const predicate = found.predicate;
        let read = found.db.selectFrom(found.table.id).selectAll();
        for (const [column, value] of Object.entries(pk)) read = read.where(found.db.dynamic.ref(column), '=', value as never);
        if (predicate !== null) read = read.where((eb) => compileFilter(eb as never, { view: found.view, table: found.table, canReadPii: false, dynamic: found.db.dynamic, dialect: found.dialect }, predicate) as never);
        let row: Row | null;
        try {
          row = ((await read.executeTakeFirst()) as Row | undefined) ?? null;
        } catch {
          row = null;
        }
        // Somebody else's purchase and one that is not there are one answer.
        if (row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        const refuse = (reason: string) => fail(reply, 409, 'PUBLIC_WITHDRAW_REFUSED', WITHDRAW_REFUSALS[reason] ?? 'That withdrawal was refused.', { reason });
        let withdrawals: ResolvedTable;
        try {
          withdrawals = found.view.table(w.table);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        const key = row[found.table.primaryKey[0]!];
        const store = { db: found.db as never, view: found.view, dialect: found.dialect };
        /** The purchase as it is now, with the withdrawal it has already; answers why it cannot be withdrawn from. */
        const judged = async (held: boolean): Promise<{ row: Row; earlier: Row | null; since: number } | string> => {
          const [now] = await rowsOf(store, found.table, [{ column: found.table.primaryKey[0]!, op: 'eq', value: key as never }], 1);
          const [earlier] = await rowsOf(store, withdrawals, [{ column: w.link, op: 'eq', value: key }], 1);
          if (now === undefined) return 'not-paid';
          const paid = String(now[status.column] ?? '') === status.paid;
          // Withdrawn once: a second ask is told so, whatever the purchase says since — but for one the buyer began here and whose move was lost, which goes on.
          if (earlier !== undefined) {
            const since = held && paid ? await withdrawalBegunHere(meta, { connectionId: ok.key.connectionId, withdrawals, withdrawal: earlier, purchases: found.table, purchase: now }) : null;
            return since === null ? 'already' : { row: now, earlier, since };
          }
          if (!paid) return 'not-paid';
          const given = w.noRight === undefined ? undefined : now[w.noRight.column];
          if (given !== undefined && given !== null && given !== '' && given !== false && given !== 0 && given !== '0') return 'no-right';
          const since = now[w.within.from];
          const at = since instanceof Date ? since.getTime() : typeof since === 'string' ? Date.parse(since.includes('T') || since.length <= 10 ? since : `${since.replace(' ', 'T')}Z`) : NaN;
          if (!Number.isFinite(at) || Date.now() > at + w.within.days * 86_400_000) return 'window';
          return { row: now, earlier: null, since: Date.now() };
        };
        let expected = false;
        const withdraw = async (sale: HeldSale | null) => {
          let look = await judged(sale !== null);
          // How much of it is used is worked out now, whatever the last minute's look wrote; refused for a reason, no booking is touched.
          // Then what is booked ahead with it goes, what is used is counted for good, and only then is what comes back read.
          for (const step of sale === null ? [] : [() => sale.settle(), async () => (await sale.clear(), sale.settle())]) {
            if (typeof look === 'string') break;
            await step();
            look = await judged(true);
          }
          if (typeof look === 'string') return refuse(look);
          const { row, earlier, since } = look;
          const context = await publicWriteContext(request, ok);
          const targetOf = (one: ResolvedTable) => ({ connectionId: ok.key.connectionId, view: found.view, table: one, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone });
          // The withdrawal row: the purchase, what is given back and kept as the app works them out, and the declaration's words.
          const has = (column: string) => withdrawals.columns.has(column);
          const words = legal.data;
          const own = person.row!;
          const values: Row = {
            [w.link]: key,
            ...(has(w.refund) ? { [w.refund]: row[w.refund] } : {}),
            ...(w.kept !== undefined && has(w.kept) ? { [w.kept]: row[w.kept] } : {}),
            ...(has('name') ? { name: words.name ?? own['name'] ?? '' } : {}),
            ...(has('email') ? { email: words.email ?? own['email'] ?? '' } : {}),
            ...(has('language') && words.language !== undefined ? { language: words.language } : {}),
            ...(has('order_ref') ? { order_ref: String(key) } : {}),
          };
          // Whatever becomes of this request, a withdrawal on record is finished: a look later is queued before it is written.
          if (!expected && app.hasDecorator('jobs')) {
            await expectWithdrawal((input) => app.jobs.enqueue(input), { connectionId: ok.key.connectionId, table: found.table, row, refund: row[w.refund], since });
            expected = true;
          }
          let made: Row;
          if (earlier !== null) {
            // Made by an ask whose next step was lost: the figures are those of now.
            const figures = newerFigures(w, withdrawals, earlier, row);
            made = Object.keys(figures).length === 0 ? earlier : ((await writes.update({ target: targetOf(withdrawals), pk: Object.fromEntries(withdrawals.primaryKey.map((column) => [column, earlier[column]])), values: figures, before: earlier, context, mapError: refuseWrite, announce: async () => undefined })).after ?? earlier);
          } else try {
            const created = await createPublicRow({
              app,
              writes,
              challenges,
              capKey: capSecret,
              target: targetOf(withdrawals),
              values,
              context,
              caps: null,
              charge: null,
              mapError: (error?: unknown) => {
                throw error;
              },
              recorded: async (_row, createdRef) => {
                await auditWrite(request, ok, WITHDRAW_MADE, { ref: request.params.ref, table: withdrawals.id }, createdRef);
              },
            });
            if (!created.ok) throw new Error('the withdraw door wrote nothing');
            made = created.row;
          } catch (error) {
            // Two at once: the second finds the first.
            if ((await rowsOf(store, withdrawals, [{ column: w.link, op: 'eq', value: key }], 1)).length > 0) return refuse('already');
            throw error;
          }
          // The purchase moves (its gate closes), audited with who and when, and told to the app's rules as any change.
          const entity: RecordRef = { connectionId: ok.key.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) };
          await writes.update({
            target: targetOf(found.table),
            pk,
            values: { [w.state.column]: w.state.to },
            before: row,
            context,
            mapError: refuseWrite,
            announce: async (outcome) => {
              await auditWrite(request, ok, WITHDRAW_MOVED, { ref: request.params.ref, to: w.state.to }, entity);
              invalidateWidgetData(app, ok.key.connectionId, found.table.id);
              await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: found.table, action: 'update', entity, before: outcome.before ?? row, after: (outcome.after as Row | null | undefined) ?? { ...row, [w.state.column]: w.state.to }, origin: 'public' });
            },
          });
          // The refund of what the app gives back, started on each online payment of the purchase, as far as each goes.
          const amount = row[w.refund];
          const refund = amount === null || amount === undefined ? null : String(amount);
          if (refund !== null && Number(refund) > 0 && app.hasDecorator('jobs')) {
            await startWithdrawalRefund({ meta, enqueue: (input) => app.jobs.enqueue(input) }, profile!, purchaseRef(profile!, ok.key.connectionId, found.table.id, rowKeyOf(found.table, row)), { refund, since });
          }
          const shown: Record<string, unknown> = {};
          for (const column of ['id', w.link, w.refund, ...(w.kept === undefined ? [] : [w.kept]), 'number', 'received_at']) if (has(column)) shown[column] = made[column];
          personal.add(request);
          return reply.status(201).send({ data: { withdrawal: wallTimesAsInstants(shown, withdrawals.columns, found.dialect), refund } });
        };
        if (!app.hasDecorator('bookKeep')) return withdraw(null);
        /** Somebody else wrote the same rows at that moment: nothing is wrong with the withdrawal itself. Never one the database cut off for its time: it would run as long again. */
        const passing = (error: unknown): boolean => !ranOutOfTime(error) && (isWriteConflict(error) || (error instanceof AppError && (error.code === 'CAPACITY_BUSY' || error.code === 'WRITE_CONFLICT')) || (error instanceof PublicSlotRefused && error.code === 'PUBLIC_SLOT_BUSY'));
        const started = Date.now();
        const held = async (sale: HeldSale | null) => {
          // Made again from the look at it, as often as it may take: what was done already is found done.
          for (let round = 1; sale !== null && round < WITHDRAW_ROUNDS; round += 1) {
            try {
              return await withdraw(sale);
            } catch (error) {
              // Whoever waits for this buyer's purchases waits all the while: no round begins late.
              if (!passing(error) || Date.now() - started > WITHDRAW_ROUNDS_MS) throw error;
              await new Promise((resolve) => setTimeout(resolve, 50 * round));
            }
          }
          return withdraw(sale);
        };
        try {
          return await app.bookKeep.holdSale({ connectionId: ok.key.connectionId, view: found.view, db: found.db, dialect: found.dialect, zone: ok.key.scope.timezone, table: found.table, key: String(key) }, held);
        } catch (error) {
          if (!passing(error) && !ranOutOfTime(error)) throw error;
          return fail(reply, 409, 'PUBLIC_SLOT_BUSY', 'This purchase is being used at this moment. Try again.');
        }
      },
    );

    app.options('/public/records/:ref/:id/new-link', { schema: { hide: true } }, preflight);
    app.post(
      '/public/records/:ref/:id/new-link',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          response: { 202: publicRecordReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-link');
        if (ok === null) return reply;
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        const newLink = found.resource.newLink ?? null;
        const session = ok.session;
        // Or "send it again" through a row's own link: another link of that row, mailed to the row's own address.
        const opener = ok.key.scope.claim;
        const ownLink = newLink !== null && session?.kind === 'token' && opener?.strategy === 'token' && opener.own === true && opener.ref === found.resource.ref && !opener.match.includes(newLink.column);
        // Only a person's own rows, read signed in by email at the verified level: the one 404 for anything else.
        if (newLink === null || session === null || (session.kind === 'token' && !ownLink) || session.level !== 'verified' || found.resource.claim === null) {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        }
        let pk;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        }
        const predicate = found.predicate;
        const inScope = <Q extends { where: (...args: never[]) => Q }>(query: Q): Q =>
          predicate === null
            ? query
            : (query.where as (factory: (eb: never) => unknown) => Q)((eb) =>
                compileFilter(eb, { view: found.view, table: found.table, canReadPii: false, dynamic: found.db.dynamic, dialect: found.dialect }, predicate),
              );
        let read = found.db.selectFrom(found.table.id).selectAll();
        for (const [column, value] of Object.entries(pk)) read = read.where(found.db.dynamic.ref(column), '=', value as never);
        let row: Row | null;
        try {
          row = ((await inScope(read).executeTakeFirst()) as Row | undefined) ?? null;
        } catch {
          // A key this table could never hold (text for a number): no such row, as any other.
          row = null;
        }
        // Another person's row and a row that is not there are one answer.
        if (row === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        // Only while the row holds what the entry names, and the link is not stopped: a bare refusal otherwise, nothing spent, nothing made.
        if (!newLinkWhenHolds(newLink.when?.where, row, newLink.stopped)) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        const code = row[newLink.column];
        if (code === null || code === undefined || code === '') return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        // Nothing is made that could not be sent: mail set up, and the app's message there to carry it.
        const producers = app.hasDecorator('outbox') ? (app.outbox as Partial<OutboxProducers>) : undefined;
        const box =
          ok.key.managedBy === null || producers?.live === undefined || producers.addressKind === undefined || producers.queueKindIn === undefined
            ? undefined
            : (await producers.live()).find((b) => b.appKey === ok.key.managedBy && b.connectionId === ok.key.connectionId);
        if (box === undefined || box.definition.kinds[newLink.kind] === undefined || !(await isEmailConfigured(meta, null))) {
          return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'A new link cannot be sent right now. Get in touch instead.');
        }
        /*
         * Signed in, the email goes to the person who asked — the session's
         * own, never a person the row happens to point at. Through a row's own
         * link nobody is named: it goes where the kind's own producer sends it,
         * from the row alone (`resend`). Either way it must be able to go (an
         * address on file, no sample row) before anything is counted or made.
         */
        const person = session.grant.value;
        const mail = { connectionId: ok.key.connectionId, appKey: ok.key.managedBy!, kind: newLink.kind, table: found.table, repeatBy: newLink.column, ...(ownLink ? { resend: true } : { person }) };
        const address = await producers!.addressKind!({ ...mail, row });
        if (address === null) return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'A new link cannot be sent right now. Get in touch instead.');
        /*
         * One ask at a time for one row, holding its name: an ask that finds a
         * new link made moments ago (a second press, a retry) changes nothing
         * — that one's email carries the link — and so many a day at most.
         * Through a row's own link, whoever holds it typed the address: so many
         * a day to one mailbox too, over every row of the table.
         */
        // Counted by the row's key as the row holds it, however the id was spelled in the address.
        const subject = `new-link:${subjectOf(ok.key.connectionId, found.table.id, newLink.column, JSON.stringify(found.table.primaryKey.map((column) => row![column])))}`;
        const mailbox = ownLink ? newLinkMailboxSubject(capSecret, ok.key.connectionId, found.table.id, address) : null;
        type Asked = { made: Row } | { recent: true } | { limit: true } | { gone: true } | { unsent: true };
        let asked: Asked;
        // The ask counted holding the row's name (and the mailbox's), nothing else: of asks at once, one finds none before it.
        let charged: Asked | { marks: string[] };
        try {
          const names = [subject, ...(mailbox === null ? [] : [mailbox])].map((name) => ({ name: `new-link|${name}`, busy: 'CAPACITY_BUSY' as const }));
          charged = await withNamedLocks({ db: found.db, dialect: found.dialect }, names, async (): Promise<Asked | { marks: string[] }> => {
            const now = Date.now();
            if ((await challenges.sentSince(subject, now - NEW_LINK_QUIET_MS, NEW_LINK_PURPOSE)) > 0) return { recent: true };
            const marks = [await challenges.mark({ keyId: ok.key.keyId, ref: request.params.ref, sessionId: session.id, subject, purpose: NEW_LINK_PURPOSE }, now)];
            if (mailbox !== null) marks.push(await challenges.mark({ keyId: ok.key.keyId, ref: request.params.ref, sessionId: session.id, subject: mailbox, purpose: NEW_LINK_PURPOSE }, now));
            const over = async (counted: string) => (await challenges.sentSince(counted, now - DAY_MS, NEW_LINK_PURPOSE)) > NEW_LINKS_PER_DAY;
            if ((await over(subject)) || (mailbox !== null && (await over(mailbox)))) {
              await challenges.unmark(marks);
              return { limit: true };
            }
            return { marks };
          });
        } catch (error) {
          if (lostRace(error) || heldBusy(error)) return busy(reply);
          throw error;
        }
        /** What the renewal's transaction queued, told once it commits. */
        let settle: (() => void) | null = null;
        if (!('marks' in charged)) asked = charged;
        else {
          const marks = charged.marks;
          const target: WriteTarget = { connectionId: ok.key.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: ok.key.scope.timezone };
          let committed = false;
          try {
            // Only while the code is still the one read, the row still this person's, and still holding what the entry names.
            const still = newLinkStillHolds({ view: found.view, table: found.table, canReadPii: true, dynamic: found.db.dynamic, dialect: found.dialect }, newLink.when?.where, newLink.stopped);
            const made = await renewed(
              request,
              ok,
              target,
              row,
              newLink.column,
              ((query: { where: (...args: unknown[]) => unknown }) => {
                const narrowed = (inScope(query as never) as { where: (...args: unknown[]) => unknown }).where(found.db.dynamic.ref(newLink.column), '=', code) as { where: (...args: unknown[]) => unknown };
                return still === null ? narrowed : narrowed.where(still);
              }) as never,
              {
                // The email is queued in the renewal's own transaction: the new code and its email are kept together, or neither is.
                inside: async (db, after) => {
                  settle = (await producers!.queueKindIn!(db, { ...mail, row: after }))?.settle ?? null;
                  if (settle === null) throw new NewLinkUnsent();
                },
                // Past this point the new code and its email are kept: what follows is told, never undone.
                committed: () => {
                  committed = true;
                },
              },
            );
            if (made === null) await challenges.unmark(marks);
            asked = made === null ? { gone: true } : { made };
          } catch (error) {
            if (committed) {
              // Made and queued, and only what tells of it failed: the ask stands, counted.
              request.log.warn({ err: error, ref: request.params.ref }, 'a new link was made and emailed, and telling of it failed');
              asked = { made: row };
            } else {
              await challenges.unmark(marks);
              if (error instanceof NewLinkUnsent) asked = { unsent: true };
              // Two writers at once, or the outbox held past the wait: nothing kept, and a moment later it goes.
              else if (lostRace(error) || heldBusy(error)) return busy(reply);
              else if (error instanceof HookRejectedError) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', error.message);
              else if (error instanceof LegalVersionRefused) return legalRefused(reply, error);
              else {
                request.log.warn({ err: error, ref: request.params.ref }, 'a new link could not be made');
                return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
              }
            }
          }
        }
        if ('limit' in asked) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'As many new links as can be made online today have been made. Please get in touch instead.');
        if ('gone' in asked) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        // Its address gone meanwhile: nothing was made, and the old link still opens the row.
        if ('unsent' in asked) return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'A new link cannot be sent right now. Get in touch instead.');
        (settle as (() => void) | null)?.();
        return reply.code(202).send({ data: {} });
      },
    );

    /*
     * A CUSTOMER'S REVIEW OF A ROW THEY READ (`reviews/`): what may be
     * reviewed, and the review taken. Only through a person's own rows —
     * a session that signed in, or a row's own link, at the verified level,
     * on an entry that is claimed or seen with a parent that is — of a table
     * the key's app gives a `review` word. Anything else is the one 404 an
     * unknown row gets; "not yet" and "done" are told only of a row the
     * session already reads.
     */
    /** The row a review is asked about, as the session reads it, with the app's word; null when answered (refused). */
    const reviewAt = async (request: FastifyRequest, params: { ref: string; id: string }, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }) => {
      const session = ok.session;
      if (ok.key.managedBy === null || ok.key.requiresStaff !== null || session === null || deps.reviews === undefined) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return null;
      }
      const found = await resolveResource(request, reply, ok, params.ref, 'read');
      if (found === null) return null;
      // A person's own rows: claimed, or seen with a parent that is. A list anyone reads takes no review.
      if (found.resource.claim === null && parentOf(found.resource) === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return null;
      }
      if (session.level !== 'verified') {
        fail(reply, 403, 'PUBLIC_CLAIM_LEVEL', 'Confirm the code we emailed you first.');
        return null;
      }
      let pk: Row;
      try {
        pk = parseRecordId(found.table, params.id);
      } catch {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return null;
      }
      // Read as `GET /public/records/:ref/:id` reads it: the entry's own filters, the session's claim, a parent the session reaches.
      const byKey: RecordFilter[] = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
      const only = combinePredicates(found.predicate, byKey.length === 1 ? byKey[0]! : { and: byKey })!;
      const reader = readerFor(found, found.table, found.visibility);
      let row: Row | null;
      try {
        row =
          ((await reader
            .selectFrom(found.table.id)
            .selectAll()
            .where((eb) => compileFilter(eb as never, { view: found.view, table: found.table, canReadPii: true, dynamic: reader.dynamic, dialect: found.dialect }, only))
            .executeTakeFirst()) as Row | undefined) ?? null;
      } catch {
        row = null;
      }
      if (row === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return null;
      }
      const installs = await deps.reviews.installs();
      const host = await hostReviewOf(meta, installs, found.view, ok.key.managedBy, found.table.id);
      if (host === null) {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        return null;
      }
      return { found, row, pk, host, installs, session };
    };
    app.options('/public/records/:ref/:id/review', { schema: { hide: true } }, preflight);
    app.get(
      '/public/records/:ref/:id/review',
      {
        config: { rateLimitBucket: 'public' },
        schema: { params: publicRecordParams, response: { 200: publicReviewStateReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const at = await reviewAt(request, request.params, reply, ok);
        if (at === null) return reply;
        const { found, row, host } = at;
        // Reviews off for the app: nothing to offer, and the page hides its reviews.
        if (host.keeper === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        // A row's own link, on a row whose person never proved who they are (a guest's typed address), is not told
        // that person's name, nor offered the review: it would be written in their name.
        const linkOnly = at.session.kind === 'token' && !(await reviewProved(found.db, found.view, found.table, row, host.word));
        const stamped = row[host.word.stamp];
        const reviewedAt = stamped === null || stamped === undefined || stamped === '' ? null : wallTimesAsInstants({ at: stamped }, new Map([['at', found.table.columns.get(host.word.stamp)!]]), found.dialect)['at'];
        return reply.send({
          data: {
            open: !linkOnly && (await reviewOpen(found.db, found.view, found.table, row, host.word)),
            reviewedAt: reviewedAt === null || reviewedAt === undefined ? null : String(reviewedAt instanceof Date ? reviewedAt.toISOString() : reviewedAt),
            shownName: linkOnly ? '' : ((await shownNameFor(found.db, found.view, found.table, row, host.word)) ?? ''),
          },
        });
      },
    );
    app.post(
      '/public/records/:ref/:id/review',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          params: publicRecordParams,
          body: publicReviewBody,
          response: { 201: publicReviewTakenReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const at = await reviewAt(request, request.params, reply, ok);
        if (at === null) return reply;
        const { found, pk, host, session } = at;
        // So many tries an hour from one session, refused ones counted too: no flood of guesses at which rows are reviewable.
        const now = Date.now();
        const subject = `review:${session.id}`;
        if ((await challenges.sentSince(subject, now - REVIEW_TRIES_WINDOW_MS, REVIEW_PURPOSE)) >= REVIEW_TRIES) return fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
        await challenges.mark({ keyId: ok.key.keyId, ref: request.params.ref, sessionId: session.id, subject, purpose: REVIEW_PURPOSE }, now);
        if (host.keeper === null) return fail(reply, 409, 'PUBLIC_SWITCHED_OFF', 'Reviews are not taken right now.');
        // Through a row's own link, only a row whose person proved who they are: never a review in a stranger's name.
        if (session.kind === 'token' && !(await reviewProved(found.db, found.view, found.table, at.row, host.word))) {
          return fail(reply, 409, 'PUBLIC_REVIEW_NOT_YET', 'This can be reviewed once you sign in.');
        }
        const reviews = found.view.linkTable(host.keeper.reviews);
        if (reviews === null) return fail(reply, 409, 'PUBLIC_SWITCHED_OFF', 'Reviews are not taken right now.');
        // What the filter and the app's publish settings read; the business's own address and phone are let through.
        const moderation = await takeModeration({ meta, db: found.db, connectionId: ok.key.connectionId, host, view: found.view, reviewed: found.table, pk, acceptLanguage: request.headers['accept-language'] });
        // The words: plain text, never an address; empty is none.
        const words = (value: string | null | undefined, max: number): string | null | false => {
          if (value === null || value === undefined || value.trim() === '') return null;
          const judged = reviewText(value, max, moderation.own);
          return judged === null ? false : judged === '' ? null : judged;
        };
        const title = words(request.body.title, REVIEW_TITLE_MAX);
        const body = words(request.body.body, REVIEW_BODY_MAX);
        if (title === false) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'A title is plain words, with no web or e-mail address.', { column: 'title' });
        if (body === false) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'A review is plain words, with no web or e-mail address.', { column: 'body' });
        // The person the session is, when it signed in on the people's table itself: the row's person must be them.
        const grantTable = ok.key.scope.byRef.get(session.grant.ref)?.table;
        const sessionPerson = session.kind === 'token' || grantTable === undefined ? null : { table: found.view.linkTable(grantTable)?.id ?? grantTable, column: session.grant.column, value: String(session.grant.value) };
        const forgottenStamp = [...ok.key.scope.byRef.values()].find((resource) => resource.claim !== null && resource.forget?.stamp !== undefined && resource.ref === session.grant.ref)?.forget?.stamp ?? null;

        let taken: Awaited<ReturnType<typeof takeReview>>;
        try {
          taken = await takeReview({
            db: found.db,
            dialect: found.dialect,
            view: found.view,
            table: found.table,
            pk,
            app: host.app,
            word: host.word,
            tableRef: host.tableRef,
            refOf: host.refOf,
            reviews,
            sessionPerson,
            forgottenStamp,
            sent: { stars: request.body.stars, title, body, mayShow: request.body.mayShow, showName: request.body.showName },
            now: new Date(now),
            moderation,
          });
        } catch (error) {
          if (lostToAnother(error) || lostRace(error) || heldBusy(error)) return busy(reply);
          throw error;
        }
        if (taken.kind === 'done') return fail(reply, 409, 'PUBLIC_REVIEW_DONE', 'This has been reviewed already.');
        if (taken.kind === 'not-yet') return fail(reply, 409, 'PUBLIC_REVIEW_NOT_YET', 'This cannot be reviewed yet.');
        if (taken.kind !== 'taken') return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        // Told by the row reviewed — never the words — and to the app's rules as a change of that row.
        const entity: RecordRef = { connectionId: ok.key.connectionId, table: found.table.id, pk, label: pkLabel(found.table, pk) };
        await auditWrite(request, ok, 'public.review.created', { ref: request.params.ref }, entity);
        invalidateWidgetData(app, ok.key.connectionId, found.table.id);
        await emitRecordEvent(app, { connectionId: ok.key.connectionId, table: found.table, action: 'update', entity, before: taken.before, after: taken.after, origin: 'public' });
        return reply.code(201).send({ data: { reviewedAt: taken.reviewedAt, state: taken.state } });
      },
    );

    /*
     * A REVIEW THROUGH A MAIL'S LINK (`reviews/link.ts`): the one row the link
     * names, reviewed by whoever holds the mailbox it went to. It opens no
     * session and reads nothing else. A link that is dead for any reason (made
     * up, out of time, another app's, its person's address changed or their
     * details deleted) gets the same 404.
     */
    const reviewLinkAt = async (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey }, token: string) => {
      const dead = () => {
        fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'This link does not work.');
        return null;
      };
      if (ok.key.managedBy === null || ok.key.requiresStaff !== null || deps.reviews === undefined) return dead();
      const install = await settingsRepo(meta).get('system.instanceId');
      const claim = readReviewToken(await mailLinkKeys(meta, deps.env.ADMINIUM_SECRET).reviewAll(), typeof install === 'string' ? install : '', token, Date.now());
      if (claim === null || claim.app !== ok.key.managedBy || claim.connection !== ok.key.connectionId) return dead();
      const view = await viewFor(ok.key.connectionId);
      if (view === null) return dead();
      let table: ResolvedTable;
      try {
        table = view.table(claim.table);
      } catch {
        return dead();
      }
      const pk = pkOfRowKey(table, claim.row);
      if (pk === null) return dead();
      const { db, dialect } = await manager.data(ok.key.connectionId);
      const row = (await fetchByPk(db, table, pk)) ?? null;
      if (row === null) return dead();
      const installs = await deps.reviews.installs();
      const host = await hostReviewOf(meta, installs, view, ok.key.managedBy, table.id);
      if (host === null || host.keeper === null) return dead();
      const person = await personOfLink(db, view, table, row, host.word, claim);
      if (person === null) return dead();
      // Declared on whichever key signs the person in, which need not be the key this page holds.
      const forget = forgetOf(await forgetsOn(meta, ok.key.connectionId), person.table.id);
      if (isForgotten(forget, person.row, claim.column)) return dead();
      const forgottenStamp = forget?.stamp ?? null;
      return { view, db, dialect, table, pk, row, host, keeper: host.keeper, forgottenStamp };
    };

    app.options('/public/review-link', { schema: { hide: true } }, preflight);
    app.post(
      '/public/review-link',
      {
        config: { rateLimitBucket: 'public', audit: auditExempt('reading what a review link is for changes nothing') },
        schema: { body: publicReviewLinkBody, response: { 200: publicReviewLinkReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const at = await reviewLinkAt(request, reply, ok, request.body.token);
        if (at === null) return reply;
        const { view, db, table, row, host } = at;
        const stamped = row[host.word.stamp];
        const reviewedAt = stamped === null || stamped === undefined || stamped === '' ? null : wallTimesAsInstants({ at: stamped }, new Map([['at', table.columns.get(host.word.stamp)!]]), at.dialect)['at'];
        const about = await followPath(db, view, table, row, pathOf(host.word.about.name), 'column');
        const detail = host.word.about.detail === undefined ? null : await followPath(db, view, table, row, pathOf(host.word.about.detail), 'column');
        return reply.send({
          data: {
            open: await reviewOpen(db, view, table, row, host.word),
            reviewedAt: reviewedAt === null || reviewedAt === undefined ? null : String(reviewedAt instanceof Date ? reviewedAt.toISOString() : reviewedAt),
            shownName: (await shownNameFor(db, view, table, row, host.word)) ?? '',
            about: about?.value === null || about?.value === undefined ? '' : String(about.value),
            detail: detail?.value === null || detail?.value === undefined ? null : String(detail.value),
          },
        });
      },
    );
    app.options('/public/review-link/take', { schema: { hide: true } }, preflight);
    app.post(
      '/public/review-link/take',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: { body: publicReviewLinkTakeBody, response: { 201: publicReviewTakenReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-write');
        if (ok === null) return reply;
        const at = await reviewLinkAt(request, reply, ok, request.body.token);
        if (at === null) return reply;
        const { view, db, dialect, table, pk, host, keeper, forgottenStamp } = at;
        const reviews = view.linkTable(keeper.reviews);
        if (reviews === null) return fail(reply, 409, 'PUBLIC_SWITCHED_OFF', 'Reviews are not taken right now.');
        const now = Date.now();
        // So many tries an hour on one link, refused ones counted too.
        const subject = `review-link:${createHash('sha256').update(request.body.token).digest('base64url')}`;
        if ((await challenges.sentSince(subject, now - REVIEW_TRIES_WINDOW_MS, REVIEW_PURPOSE)) >= REVIEW_TRIES) return fail(reply, 429, 'PUBLIC_RATE_LIMITED', 'Too many requests.');
        await challenges.mark({ keyId: ok.key.keyId, ref: 'review-link', sessionId: null, subject, purpose: REVIEW_PURPOSE }, now);
        const moderation = await takeModeration({ meta, db, connectionId: ok.key.connectionId, host, view, reviewed: table, pk, acceptLanguage: request.headers['accept-language'] });
        const words = (value: string | null | undefined, max: number): string | null | false => {
          if (value === null || value === undefined || value.trim() === '') return null;
          const judged = reviewText(value, max, moderation.own);
          return judged === null ? false : judged === '' ? null : judged;
        };
        const title = words(request.body.title, REVIEW_TITLE_MAX);
        const body = words(request.body.body, REVIEW_BODY_MAX);
        if (title === false) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'A title is plain words, with no web or e-mail address.', { column: 'title' });
        if (body === false) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'A review is plain words, with no web or e-mail address.', { column: 'body' });
        let taken: Awaited<ReturnType<typeof takeReview>>;
        try {
          taken = await takeReview({ db, dialect, view, table, pk, app: host.app, word: host.word, tableRef: host.tableRef, refOf: host.refOf, reviews, sessionPerson: null, forgottenStamp, sent: { stars: request.body.stars, title, body, mayShow: request.body.mayShow, showName: request.body.showName }, now: new Date(now), moderation });
        } catch (error) {
          if (lostToAnother(error) || lostRace(error) || heldBusy(error)) return busy(reply);
          throw error;
        }
        if (taken.kind === 'done') return fail(reply, 409, 'PUBLIC_REVIEW_DONE', 'This has been reviewed already.');
        if (taken.kind === 'not-yet') return fail(reply, 409, 'PUBLIC_REVIEW_NOT_YET', 'This cannot be reviewed yet.');
        if (taken.kind !== 'taken') return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'That write was refused.');
        const entity: RecordRef = { connectionId: ok.key.connectionId, table: table.id, pk, label: pkLabel(table, pk) };
        await auditWrite(request, ok, 'public.review.created', { ref: 'review-link' }, entity);
        invalidateWidgetData(app, ok.key.connectionId, table.id);
        await emitRecordEvent(app, { connectionId: ok.key.connectionId, table, action: 'update', entity, before: taken.before, after: taken.after, origin: 'public' });
        return reply.code(201).send({ data: { reviewedAt: taken.reviewedAt, state: taken.state } });
      },
    );

    /*
     * ONE BOOKING AS A CALENDAR ENTRY, for a page's "Add to calendar": a row the
     * session reads as its own, through its entry. The plain file (no METHOD, no
     * parties) and the two links, with the same fields as the invitation.
     */
    app.options('/public/records/:ref/:id/calendar', { schema: { hide: true } }, preflight);
    app.get(
      '/public/records/:ref/:id/calendar',
      {
        config: { rateLimitBucket: 'public' },
        schema: { params: publicRecordParams, response: { 200: publicCalendarReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const none = () => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
        if (ok.key.managedBy === null || ok.session === null) return none();
        const found = await resolveResource(request, reply, ok, request.params.ref, 'read');
        if (found === null) return reply;
        if (found.resource.claim === null && parentOf(found.resource) === null) return none();
        const rule = calendarRuleOf(found.table);
        if (rule === null) return none();
        let pk: Row;
        try {
          pk = parseRecordId(found.table, request.params.id);
        } catch {
          return none();
        }
        const byKey: RecordFilter[] = Object.entries(pk).map(([column, value]) => ({ column, op: 'eq', value }) as RecordFilter);
        const only = combinePredicates(found.predicate, byKey.length === 1 ? byKey[0]! : { and: byKey })!;
        const reader = readerFor(found, found.table, found.visibility);
        const row = ((await reader
          .selectFrom(found.table.id)
          .selectAll()
          .where((eb) => compileFilter(eb as never, { view: found.view, table: found.table, canReadPii: true, dynamic: reader.dynamic, dialect: found.dialect }, only))
          .executeTakeFirst()) as Row | undefined) ?? null;
        const install = await settingsRepo(meta).get('system.instanceId');
        if (row === null || typeof install !== 'string' || install === '') return none();
        const read = settingReader(meta, found.db, found.view, ok.key.connectionId);
        const language = (request.headers['accept-language'] ?? '').split(',')[0]?.split(';')[0]?.trim() || 'en-US';
        const entry = await bookingEntry({ db: found.db, view: found.view, table: found.table, rule, appKey: ok.key.managedBy, connectionId: ok.key.connectionId, install, locale: language, setting: (source) => read(source) }, row);
        if (entry === null || !entry.takesTime) return none();
        return reply.send({ data: { ics: downloadFile({ event: entry.event, stamp: new Date() }), google: googleCalendarLink(entry.event), outlook: outlookCalendarLink(entry.event) } });
      },
    );

    // A cross-origin `signOut()` is preflighted twice over: DELETE is not a
    // simple method, and it carries the session header.
    app.options('/public/session', { schema: { hide: true } }, preflight);

    /*
     * WHO IS SIGNED IN HERE: the session this page holds, or null. A sign-in
     * door, so it answers on a surface for invited customers to a session
     * whose address is not on the list (every other read there is
     * `SURFACE_NOT_MEMBER`): the page can say who is signed in and offer
     * another address. The address is the one the session proved, read from
     * the person's own row; a session that only found them by their details,
     * or a row's own link, names none.
     */
    app.get(
      '/public/session',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: publicSessionReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const session = ok.session;
        if (session === null) return reply.send({ data: null });
        const claim = ok.key.scope.claim;
        const signsIn = claim !== null && claim !== undefined && claim.email !== undefined && (claim.strategy === 'email-link' || claim.verify === 'email-code');
        let email: string | null = null;
        if (signsIn && session.kind !== 'token' && session.level === 'verified' && session.grant.ref === claim.ref) {
          const found = await resolveResource(request, reply, ok, claim.ref, 'read', { bypassClaimGate: true });
          if (found === null) return reply;
          const rows = (await found.db
            .selectFrom(found.table.id)
            .selectAll()
            .where((eb) => eb(found.db.dynamic.ref(session.grant.column), '=', session.grant.value as never))
            .limit(2)
            .execute()) as Row[];
          const one = rows.length === 1 ? rows[0]?.[claim.email!] : null;
          email = typeof one === 'string' && one !== '' ? one : null;
        }
        return reply.send({ data: { level: session.level, surface: session.surface ?? MAIN_SURFACE, email } });
      },
    );

    app.delete(
      '/public/session',
      {
        config: { rateLimitBucket: 'public', audit: audited('rbac') },
        schema: {
          response: {
            200: publicRecordReply,
            401: publicErrorReply,
            429: publicErrorReply,
            503: publicErrorReply,
          },
        },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        const token = parsePublicSessionToken(
          request.headers['x-adminium-public-session'] as string | undefined,
        );
        // Always `{}`. Whether a session existed is not the caller's business
        // and saying so would confirm a token was real.
        if (token !== null) await sessions.remove(hashPublishableKey(token));
        // Signed out on this device: the device kept signed in here ends too (LA13), when its token is sent along.
        const device = parsePublicDeviceToken((request.body as { device?: unknown } | undefined)?.device);
        if (device !== null) {
          const found = await devices.present(hashPublishableKey(device), DEVICE_ROTATION_GRACE_MS, Date.now());
          if ((found.found === 'live' || found.found === 'raced') && found.device.keyId === ok.key.keyId) {
            await devices.end(found.device.id, 'ended');
            await sessions.endByDevice(found.device.id, 'ended');
          }
        }
        return reply.send({ data: {} });
      },
    );

    /*
     * THE LEGAL TEXTS of the install this key serves: the newest published
     * version, its texts by kind, and the business the customers deal with.
     * Open on every surface (closed, for signed-in customers only, switched
     * off) whatever the app's entries say (`ALWAYS_OPEN_DOORS`). Never a
     * draft, never another install's, never one that was uninstalled; an
     * install with nothing published answers no version. Kept by nobody: a
     * shared cache in front never answers one install's texts for another.
     */
    app.options('/public/legal', { schema: { hide: true } }, preflight);
    app.options('/public/legal/versions/:number', { schema: { hide: true } }, preflight);
    const legalAnswer = async (installId: string | null, number: number | null) => {
      if (installId === null) return { version: null, publishedAt: null, texts: {}, identity: null };
      const found = await installsOf(meta).findById(installId);
      const install = found === null ? null : legalInstallOf(found);
      if (install === null) return { version: null, publishedAt: null, texts: {}, identity: null };
      const source = await legalTextsRepo(meta).sourceOfInstall(install.id);
      const set = source === null ? null : number === null ? await legalTextsRepo(meta).latest(source.scope) : await legalTextsRepo(meta).version(source.scope, number);
      if (number !== null && set === null) return null;
      const identity = await identityOf({ meta, dataFor: async (connectionId) => (await manager.data(connectionId)).db }, install);
      // Each text's language: the one it was published in, else the server's own (texts from before the owner could pick one).
      const fallback = (set?.texts ?? []).some((text) => text.language === null) ? serverLanguageOf(await settingsRepo(meta).get('locale.default')) : null;
      const texts: Record<string, { body: string; source: 'own' | 'server'; language: string }> = {};
      for (const text of set?.texts ?? []) texts[text.kind] = { body: text.body, source: text.fromServerNumber === null ? 'own' : 'server', language: text.language ?? fallback ?? 'en-US' };
      return { version: set?.number ?? null, publishedAt: set === null ? null : new Date(set.publishedAt).toISOString(), texts, identity: identity?.identity ?? null };
    };

    app.get(
      '/public/legal',
      {
        config: { rateLimitBucket: 'public' },
        schema: { response: { 200: publicLegalReply, 401: publicErrorReply, 403: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        void reply.header('cache-control', 'no-store');
        return reply.send({ data: (await legalAnswer(await legalInstallOfKey(ok.key), null))! });
      },
    );

    app.get(
      '/public/legal/versions/:number',
      {
        config: { rateLimitBucket: 'public' },
        schema: { params: publicLegalVersionParams, response: { 200: publicLegalReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
      },
      async (request, reply) => {
        const ok = await gate(request, reply, 'public-read');
        if (ok === null) return reply;
        void reply.header('cache-control', 'no-store');
        const answer = await legalAnswer(await legalInstallOfKey(ok.key), request.params.number);
        if (answer === null) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
        return reply.send({ data: answer });
      },
    );
  };
}

/** Re-exported so the isolation test and the client can share one list. */
export { PUBLIC_ERROR_CODES };
