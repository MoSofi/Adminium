// SPDX-License-Identifier: MIT
/**
 * THE COMPOSITION ROOT ("All four deployment modes run the identical
 * `@adminium/server` process; only the wrapper differs").
 *
 * `buildServer` is the Fastify *skeleton* — logger, error envelope, auth, static,
 * and the handful of resources that need no injected services (system/auth/me/
 * bootstrap/setup/about). Every other resource is a FACTORY over injected
 * services (`connectionsRoutes({ manager, meta })`, `llmRoutes({ … })`, …),
 * because forbids the route tree from reaching out and constructing a
 * `ConnectionManager` or importing `@adminium/widgets` on its own. Somebody has
 * to do that construction. This module is that somebody, and it is the ONLY one.
 *
 * WHY IT EXISTS. It used to be `scripts/demo-v01.mjs` — a demo script — which
 * meant `adminium start`, `adminium try`'s final boot and the Docker CMD all
 * served a hollow API: the SPA loaded, setup created the super admin, and then
 * the connect wizard's `POST /api/v1/connections` 404'd, because the plugin that
 * answers it was only ever registered by a script nobody runs in production. The
 * dashboard calls 17 `/api/v1` namespaces; the skeleton serves 6. This module
 * closes that gap so the M10 exit criterion — "`npx @adminiumjs/adminium` (or
 * `docker run`)
 * on a clean machine → first-run wizard → create super admin → connect any of the
 * 3 engines → generated app" — is met by the shipped artifact and not only by a
 * script in the repo.
 *
 * DEGRADATION. The LLM surface is the one optional part: `LLM_ALLOWED_TEMPLATES`
 * / `LLM_ALLOWED_WIDGETS` come from `@adminium/widgets` (the server tree may not
 * import it), loaded by file path at runtime. When that load fails the `/llm`
 * routes are skipped and everything else boots — the demo script's behavior,
 * kept, because a missing AI vocabulary must not cost you your CRUD.
 */

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { ASSISTANT_INPUT_TOKEN_LIMIT, llmKeyCryptoFromSecret, type AllowedVocabularies } from '@adminium/llm';
import { isAddOnManifest, validateManifest } from '@adminium/manifest';
import {
  documentProfilesRepo,
  addOnSettingsRepo,
  CHAT_AI_ADDRESS_KEEP_MS,
  chatAiTallyRepo,
  connectionTenantConfig,
  auditRepo,
  automationRunsRepo,
  DAY_MS,
  destinationsRepo,
  type S3DestinationConfig,
  exportsRepo,
  formMarksRepo,
  HOUR_MS,
  filesRepo,
  jobsRepo,
  manifestsRepo,
  notificationsRepo,
  operatorTalliesRepo,
  pagesRepo,
  publicKeysRepo,
  passwordResetsRepo,
  emailChangesRepo,
  publicApiStateRepo,
  publicRequestStatsRepo,
  publicChallengesRepo,
  publicProofsRepo,
  publicSessionsRepo,
  publicDevicesRepo,
  payableProfilesRepo,
  paymentCountersRepo,
  paymentEventsRepo,
  removedRowsRepo,
  sessionsRepo,
  settingsRepo,
  type EnqueueJobInput,
  type InstalledManifest,
  type RecordRef,
  snapshotsRepo,
  assistantSessionsRepo,
  type PayableRef,
  type PaymentAttempt,
  holdsRepo,
  isRowHeld,
  readLogRepo,
  sweepRunsRepo,
  STUDIO_RUN_KEEP_MS,
  studioRunsRepo,
  translationsRepo,
  type HeldKeys,
  statusLinksRepo,
  shippingBookingsRepo,
  shippingRepo,
  packageReviewsRepo,
  usersRepo,
} from '@adminium/meta';

import { z } from 'zod';
import { buildServer, type AdminiumServer, type BuildServerOptions } from './app.js';
import type { HostedSurface } from './cli/surfaces-root.js';
import type { Env } from './config/env.js';
import { holdOperatorSecrets, operatorSecret } from './config/operator-secrets.js';
import { buildOperatorEndpoint, hiddenPageLogoReader, OPERATOR_ACTOR_LABEL, operatorListener } from './operator/endpoint.js';
import { operatorPackages } from './operator/packages.js';
import { createHandOver } from './operator/hand-over.js';
import { addOnReinstallSide, appReinstallSide, createPackageReinstaller } from './operator/reinstall.js';
import { createOperatorEvents, registerOperatorEventsHandler, turnEndOf } from './operator/events.js';
import { buildPublicContent, packageFiles, PUBLIC_CONTENT_TEXT_MAX } from './operator/public-content.js';
import { skinBlockOf } from './skins/state.js';
import { operatorStatus } from './operator/status.js';
import { decryptSecret, deriveKey, encryptSecret } from './config/secrets.js';
import { seedStorageDestination } from './config/storage-seed.js';
import { dsnCryptoFromSecret } from './connections/crypto.js';
import { openPublishableKey, storedPhoneKey } from './public-api/keys.js';
import { createBridgeStore, createPairingCode } from './bridge/store.js';
import { registerIntrospectJob } from './connections/introspect.js';
import { readMisreadAgain } from './connections/misread.js';
import { createLocalDatabases, localDatabasesMode } from './connections/local-databases.js';
import type { ConnectionManager } from './connections/manager.js';
import { privilegesOf } from './connections/privileges.js';
import { addOnWriteJudges } from './crud/add-on-write-judges.js';
import { paidLabelJudge } from './shipping/order-guard.js';
import { UndoStore } from './crud/undo.js';
import { builtinEmailReseeder, seedBuiltinEmailTemplatesIfChanged } from './email/builtins.js';
import { installedFolderOf, settleUnusedWords } from './translations/packages.js';
import { checkSmtpHost, configureMailSignIn, configureSmtpNetwork, emailSecretKey } from './email/config.js';
import { configureEmailRuntime } from './email/send.js';
import { operatorMailSetupOf, trialMailSetupOf } from './email/trial-mail-setup.js';
import { configureTrialMail, onEmailCapReached } from './email/trial-relay.js';
import { CATALOG_ENABLED_SETTING, createCatalogClient } from './add-ons/catalog.js';
import { addOnCredentialCryptoFromSecret } from './add-ons/credential-crypto.js';
import { addOnVisibleCredential } from './add-ons/oauth.js';
import { addOnHttpClientFor } from './add-ons/egress.js';
import { createAddOnBuilds } from './add-ons/builds.js';
import { createLoadAgain } from './add-ons/load-again.js';
import {
  buildAddOnRuntime,
  deciderFor,
  isLoadable,
  importServerHalf,
  packageVouched,
  providersFor,
  type AddOnRuntimeState,
  type InstalledAddOn,
} from './add-ons/runtime.js';
import { createInboundWiring, inboundFilesOn } from './inbound/index.js';
import { createMailErasure, createMailFiles, createMailInboundChannel, createMailReader, mailInboundRoutes, mailScrubScope, MAIL_INBOUND_CHANNEL } from './email/inbound/index.js';
import { createMailboxWiring, type MailboxWiringDeps } from './email/mailbox/index.js';
import { createResendWiring, type ResendWiringDeps } from './email/resend/index.js';
import { createDeskCustomerDoor } from './desk/customer.js';
import { trustedDigestKey } from './desk/trusted.js';
import { createDeskCustomerMail } from './desk/mail/customer-mail.js';
import { createDeskErasure } from './desk/erase.js';
import { createDeskExport } from './desk/export.js';
import { createDeskEraseLinks } from './desk/erase-links.js';
import { createDeskHelp, DESK_HELP_MISSES_JOB } from './desk/help.js';
import { createDeskIntake, DESK_UNCONFIRMED_JOB, type DeskTicketChange } from './desk/intake.js';
import { createDeskHeld } from './desk/held.js';
import { createDeskMacros } from './desk/macros.js';
import { withDeskMacrosGuard } from './desk/macros-guard.js';
import { withDeskRatingGuard } from './desk/rating-guard.js';
import { createDeskConfirmAsk } from './desk/confirm-ask.js';
import { createDeskMerge, type DeskMergeChats } from './desk/merge.js';
import { createDeskCc } from './desk/cc.js';
import { createDeskSpam } from './desk/spam.js';
import { createDeskMailSend } from './desk/mail/send.js';
import { createDeskStaff, DESK_CLOSE_JOB, DESK_SEND_SWEEP_JOB, DESK_SURVEY_JOB, type DeskPlace, type DeskStaff } from './desk/staff.js';
import { createDeskNotices, DESK_AT_RISK_CRON, DESK_AT_RISK_JOB, DESK_WEEK_CRON, DESK_WEEK_JOB } from './desk/notices.js';
import { createDeskWebFiles } from './desk/web-files.js';
import { deskReaderKey } from './desk/mail/inbound.js';
import { createDeskMailWiring, deskDeliveryOfError } from './desk/mail/wiring.js';
import { addOnStateOn, installOfRecord, resolveInstall, splitInstallKey } from './installs/resolve.js';
import type { LooseTableIdModel } from './installs/table-id.js';
import { keepAddOnInstalls } from './apps/table-ref.js';
import { createAnswerDoor } from './forms/answer.js';
import { createFormCaps } from './forms/caps.js';
import { createFormsCatalog } from './forms/catalog.js';
import { formsMailBlocked } from './forms/mail.js';
import { createFormsConfirm } from './forms/confirm.js';
import { createFormsScopes } from './forms/scope.js';
import { formsPackageVouched } from './forms/vouched.js';
import { createFormsFiles, formsTablesOn } from './forms/files.js';
import { createSurveyInvitations } from './forms/invitation.js';
import { createPublicUploads } from './public-uploads/store.js';
import { createClamavScanner } from './files/clamav.js';
import { createFileRescan, FILE_RESCAN_CRON, FILE_RESCAN_NAME } from './files/rescan.js';
import { createColumnUploads } from './public-uploads/columns.js';
import { rowNamingFile } from './files/row-naming.js';
import { tellUploadsRefused } from './public-uploads/notices.js';
import { formsFilesRoutes } from './routes/forms-files/index.js';
import { listedWebsiteKeysOf, listedWebsitesOf } from './forms/websites.js';
import { framingWebsites } from './trial/operator-hosts.js';
import { formsDoorRoutes } from './routes/forms-door/index.js';
import { xConsentRoutes } from './routes/x-consent/index.js';
import { viewCountsRoutes } from './routes/view-counts/index.js';
import { startCountryTable } from './views/geo.js';
import { analyticsActivityRoutes } from './routes/analytics/activity.js';
import { analyticsNoticeRoutes } from './routes/analytics/notice.js';
import { analyticsTrackingCheckRoutes } from './routes/analytics/tracking-check.js';
import { analyticsAlertsRoutes } from './routes/analytics/alerts.js';
import { analyticsBoardsRoutes } from './routes/analytics/boards.js';
import { analyticsOverviewRoutes } from './routes/analytics/overview.js';
import { analyticsPlaceRoutes } from './routes/analytics/place.js';
import { analyticsTrackingRoutes } from './routes/analytics/tracking.js';
import { analyticsVisitorsRoutes } from './routes/analytics/visitors.js';
import { thingNameSources } from './views/thing-names.js';
import { landingClicks, siteClicks } from './views/site-clicks.js';
import type { NoteArrival } from './views/arrival.js';
import { createCounting, registerCountingSchedules } from './views/wiring.js';
import { addOnFrameRoutes } from './routes/add-on-frame/index.js';
import { chatDoorRoutes } from './routes/chat-door/index.js';
import { capKey } from './public-api/anonymous-caps.js';
import { createPictureCache } from './public-api/picture.js';
import { createPictureStore } from './public-api/picture-store.js';
import { chatAiFrom, type ChatAi } from './chat/ai.js';
import { chatAiOffHere, createChatAnswerer } from './chat/answerer.js';
import { answererAnswers, readAnswers, type ChatAnswerer } from './chat/answering.js';
import { chatBudgetPeople } from './chat/budget-alert.js';
import { chatLanguageOf } from './chat/settings.js';
import { chatAiRoutes } from './routes/chat-ai/index.js';
import { createChatCaps, type ChatCaps } from './chat/caps.js';
import { createChatCatalog, type ChatCatalog, type LiveChat } from './chat/catalog.js';
import { createChatDoor, type ChatDoor } from './chat/door.js';
import { createIdentityTally } from './chat/identity.js';
import { createChatPresence, type ChatPresence } from './chat/presence.js';
import { chatSettingsLink, tellChatPaused } from './chat/notices.js';
import { createChatStore, type ChatStore } from './chat/store.js';
import { createChatStaff, type ChatStaff } from './chat/staff.js';
import { createChatTickets, type ChatTickets } from './chat/tickets.js';
import { createDeskChat } from './desk/chat.js';
import { createChatWaiting, type ChatWaiting } from './chat/waiting.js';
import { storedChatAddOns, sweepChatTranscripts } from './chat/transcripts.js';
import { withLeadsGuard } from './leads/guard.js';
import { foundPersonBy, keepFoundPeople, untoldAddress, untoldBy, type KeepFoundPeopleDeps, type KeepFoundPeopleInput, type KeptPeople } from './leads/people.js';
import { sourceLanguages } from './leads/registers.js';
import type { CompanyFillDeps } from './automations/actions/company-fill.js';
import { leadDoorRoutes } from './routes/leads/index.js';
import { recordActionsFor } from './leads/record-actions.js';
import { createWebsiteReaderState, readerCallsOut } from './net/website-reader.js';
import { FOUND_PEOPLE_SWEEP_CRON, FOUND_PEOPLE_SWEEP_NAME, sweepFoundPeople, type SweepDone } from './leads/sweep.js';
import { createTellMail } from './leads/tell.js';
import { erasePerson, goOn, type EraseDeps, type EraseScope, type MembershipErasure, type SpecialErasure } from './privacy/erase.js';
import { registerEraseAgainJob } from './privacy/erase-again.js';
import { takeUpPlans } from './privacy/erase-plan.js';
import { privacyScopeOf } from './privacy/scope.js';
import { erasedNameOf, removedAtRequestOf } from './privacy/sources.js';
import { objectDoorRoutes } from './routes/mail-door/object.js';
import { landingPagesTable } from './landing/seal.js';
import { createLandingEndings } from './landing/ending.js';
import { createLandingCatalog } from './landing/catalog.js';
import { createShopPages } from './landing/shop-pages.js';
import { pagePictureOf } from './landing/pictures.js';
import { pagesDoorRoutes } from './routes/pages-door/index.js';
import { sitesDoorRoutes } from './routes/sites-door/index.js';
import { sitesStudioRoutes } from './routes/sites-studio/index.js';
import { landingStaffRoutes } from './routes/landing/index.js';
import { chatStaffRoutes } from './routes/chat/index.js';
import { landingDraftAndReadsRoutes } from './routes/landing/draft-and-reads.js';
import { landingVisitsRoutes } from './routes/landing/visits.js';
import { createLedgerRuntime, type LedgerRuntime } from './ledgers/registry.js';
import { CATCH_UP_JITTER_MS, CATCH_UP_SCHEDULE, createCatchUpWatch, registerCatchUpHandler, settleFirst, type CatchUpDeps, type CatchUpWatch } from './ledgers/catch-up.js';
import { tellRowsLeft, tellRuleStops } from './ledgers/notices.js';
import { announcePostings, tellPostings, type PostingsTold } from './ledgers/announce.js';
import { createDocumentPipeline } from './documents/compose.js';
import { ORIGINALS_SCHEDULE_NAME, createDuesWatch, enqueueDues, registerOriginalsHandler } from './documents/dues.js';
import { startBeats } from './documents/store-away.js';
import { onMappingRulesChanged, syncTriggersForAddOn } from './documents/trigger-sync.js';
import { documentRoutes } from './routes/documents/index.js';
import { adoptInvoicesAddOn } from './add-ons/adopt-invoices.js';
import { keepOperatorAddOns, operatorAddOnKeys, operatorAddOnsDir } from './add-ons/operator.js';
import {
  createAddOnStore,
  installedNotInStore,
  packageIsInStore,
  seedBundledPackages,
  type AddOnStore,
} from './add-ons/store.js';
import { bindDeciderGates, devTrustedKeys, installRejectionGuard } from './add-ons/decide.js';
import { keptCopyTrust, recordDeciderTrust, trustSources } from './add-ons/decider-trust.js';
import { DEV_TRUST_ENV, devTrustHonoured, devTrustIgnoredKeys } from './add-ons/dev-trust.js';
import { carryOverTrust, trustCarryOverCandidates } from './add-ons/trust-carry-over.js';
import { createPackageCopies } from './add-ons/package-copies.js';
import { createAppFiles } from './apps/app-files.js';
import { createInstalledApps } from './apps/installed.js';
import { createPackedFiles } from './apps/packed-files.js';
import { createForkBuilds, installedRefOf } from './apps/forks.js';
import { createAppSchemaTarget } from './apps/schema-target.js';
import { createAppCatalogClient, isCurrentAppCatalogFormat } from './apps/catalog.js';
import { bundledTemplatesDir, createBundledTemplates, type BundledTemplates } from './templates/bundled.js';
import { createTemplateCatalog } from './templates/catalog.js';
import { createTemplateListing } from './templates/listing.js';
import { createAppStore } from './apps/store.js';
import { createAppsBuildReader, folderAppsOf } from './project/apps/build-apps.js';
import { stopOwnBuilds } from './project/apps/own-build.js';
import { projectBundlerManifest, rebuildApps } from './project/build.js';
import { addOnLines, readAddOnManifest } from './designer/add-on-lines.js';
import { createAttachments } from './designer/attachments.js';
import { createAddOnGetter } from './designer/get-add-on.js';
import { appLines } from './designer/offer-app.js';
import { createRowLoader } from './designer/load-rows.js';
import { createSkills } from './designer/skills.js';
import { createPrompt } from './designer/prompt.js';
import { createVersions } from './designer/versions.js';
import { hostModels, type PictureKeyName } from './llm/host-models.js';
import { gitProgram } from './project/programs.js';
import { createPictureSites } from './designer/picture-sites.js';
import type { PictureSites } from './designer/tool-types.js';
import { createDesignerTools } from './designer/tools.js';
import { createSkinTools } from './designer/skin/tools.js';
import { createSkinSources } from './designer/skin/sources.js';
import { OFFER_SKIN, offerSkinTool, readOrigins } from './designer/skin/offer.js';
import { readSkinsCache } from './skins/catalog.js';
import { createNeedsAsker } from './designer/ask-needs.js';
import { figmaPicturesIn } from './designer/figma/tool.js';
import { createRegistry } from './designer/registry.js';
import { createPictureDialog, type PictureKeys } from './designer/picture-dialog.js';
import { createPictureJobs } from './designer/picture-jobs.js';
import { personLog } from './designer/events.js';
import { createPictureSearch, type PictureSearch } from './designer/picture-search.js';
import { designerCallsOut, policyOf } from './trial/refuse.js';
import { createPictureShelf, downloadPicture, openverse, pexels, pixabay, unsplash, type PictureSource } from './designer/pictures.js';
import { readDotEnv } from './project/dotenv.js';
import { exportedCopyOf } from './project/exported.js';
import { createDesigner, type Designer } from './designer/service.js';
import { createStarter } from './designer/start-with-app.js';
import { createLive } from './designer/live.js';
import { switchLiveOnFirstBoot } from './designer/live-first-boot.js';
import { createStartPromptRetry, type StartPromptRetry } from './designer/start-prompt.js';
import { designerLiveRoutes } from './routes/designer/live.js';
import { pickLocalized } from './add-ons/catalog.js';
import { designerRoutes } from './routes/designer/index.js';
import { templatesRoutes } from './routes/templates/index.js';
import { templatesListRoutes } from './routes/templates/list.js';
import { designSessionRoutes } from './routes/auth/design-session.js';
import { askedOnThisComputer, hostRole } from './designer/design-mode.js';
import { onPreviewHost } from './designer/live-preview.js';
import { registerPreview } from './designer/preview.js';
import { skinRenderedReports } from './designer/skin/rendered.js';
import { registerPhonePreview } from './plugins/phone-preview.js';
import { createPhoneDoor, type PhoneDoor } from './designer/phone-door.js';
import { createPhoneService } from './designer/phone-service.js';
import { architectureOf } from './designer/architecture.js';
import { designerChannel } from './realtime/hub.js';
import { createProjectApps, type ProjectApps } from './project/apps/project-apps.js';
import { createColumnBlockReader } from './files/column-blocks.js';
import { createFileColumnJudge, storedBytes } from './files/column-judge.js';
import { createProjectService, isConfigWrite, type ProjectServerOptions } from './project/service.js';
import { createActionRunner } from './project/code/actions.js';
import { createProjectDb, type ProjectDbScope } from './project/code/db.js';
import { createHookRunner, type ProjectLogFn } from './project/code/hooks.js';
import { createProjectCodeRuntime } from './project/code/runtime.js';
import type { CodeProblem } from './project/code/load.js';
import { hasCodePage, type ClientBuild } from './project/client-build.js';
import { PAGES_DIR } from './project/paths.js';
import { createProjectClientHost } from './project/client-host.js';
import { applyProjectPages } from './project/project-pages.js';
import { NO_RECORD_HOOKS, createWriteService, NO_CURRENCY, settleChain } from './crud/write-service.js';
import { createDestinationResolver } from './files/destinations.js';
import { storageRootPolicyFor } from './files/root-guard.js';
import { createNamedUploads } from './files/named-uploads.js';
import { createFileReconciler } from './files/reconcile.js';
import { FILES_DIR } from './files/drivers/local.js';
import { s3BucketUrl } from './files/drivers/s3.js';
import { storageCryptoFromSecret } from './files/crypto.js';
import { createSpool } from './files/spool.js';
import { createFileStore } from './files/store.js';
import { FOLDER_SOURCE, createAppInstallService, type AppRoutesDeps } from './apps/install-service.js';
import type { InstallCore } from './add-ons/install-core.js';
import type { AddOnInstallerDeps } from './add-ons/install.js';
import { createSampleDataService, findSampleApp, registerSampleDataHandler, registerSampleRemoveHandler, type SampleDataDeps } from './apps/sample-data.js';
import { ledgersListing, sampleKeyOf, sampleKeysOf } from './apps/sample-ledger.js';
import { enqueueLeaveDaily, LEAVE_DAILY_CRON, LEAVE_DAILY_SCHEDULE, registerLeaveDailyJob, type LeaveDailyDeps } from './leave/daily.js';
import { enqueueLeaveWeekly, LEAVE_WEEKLY_CRON, LEAVE_WEEKLY_SCHEDULE, registerLeaveWeeklyJob } from './leave/weekly.js';
import { enqueueRecordsExpiring, RECORDS_EXPIRING_CRON, RECORDS_EXPIRING_SCHEDULE, registerRecordsExpiringJob, type RecordsExpiringDeps } from './privacy/records-expiring.js';
import { sweepLeaveBundles, type LeaveBundleInput } from './leave/periods/bundle.js';
import { createLeaveFeed } from './leave/feed.js';
import { appKeyOfTable, createLeaveRuntime } from './leave/runtime.js';
import {
  enqueueCatalogRefresh,
  registerAddOnAcquireHandlers,
} from './jobs/add-on-acquire.js';
import { enqueueAppCatalogRefresh, registerAppAcquireHandlers } from './jobs/app-acquire.js';
import { importVouchedEventHalves, registerAddOnEventHandlers } from './jobs/add-on-events.js';
import { registerJobsAndRealtime, type JobsAndRealtime } from './jobs/register.js';
import { PEOPLE_ACCESS_END_CRON, PEOPLE_ACCESS_END_SCHEDULE, accessEndJob, registerAccessEndJob } from './people-accounts/end-access.js';
import { relinkPersonRows } from './leave/rows.js';
import { createLeavePeopleWatch } from './leave/watch.js';
import { endPersonLinks, settlePersonLinks } from './people-accounts/links.js';
import { leaverAccess } from './people-accounts/leaving.js';
import { createAccountRoleWatch, reconcileEach } from './people-accounts/reconcile.js';
import { stepLookupOf } from './automations/add-on-steps.js';
import { registerAutomationRunHandler } from './jobs/automation-run.js';
import { recountReviewsOf } from './reviews/recount.js';
import { moveLandingPages } from './landing/move-pages.js';
import { createOldPageReaders } from './landing/format-notes.js';
import { registerDigestSendHandler } from './automations/digest.js';
import { automationsRoutes } from './routes/automations/index.js';
import { automationRunsRoutes } from './routes/automations/runs.js';
import { sealStoredWebhookSecrets } from './automations/webhook-secrets.js';
import { createAutomations, decorateAutomations } from './automations/register.js';
import { OUTBOX_AGAIN_JOB_KIND, OUTBOX_SCAN_SCHEDULE_NAME, createOutboxProducers, registerOutboxAgainHandler } from './outbox/producers.js';
import { TIMED_MOVES_JITTER_MS, TIMED_MOVES_SCHEDULE_NAME, enqueueTimedMoves, registerTimedMovesHandler } from './states/timed-moves.js';
import { createPayableSources, resolvePayable } from './payments/payables.js';
import { consentTableSource, createConsentService } from './consent/index.js';
import { createIssueWatch, registerIssueHandler } from './issues/watch.js';
import { giveBackHeld } from './ledgers/give-back.js';
import { forgetNotesOnTables } from './ledgers/shared-notes.js';
import { createOldReceiptLooks, dropReceiptsOf } from './ledgers/old-receipts.js';
import { createAnswerChecks, createAnswerWatch, registerAnswerHandlers } from './answers/watch.js';
import { createLinkFillWatch, registerLinkFillHandler } from './link-fill/watch.js';
import { enqueueOfAge, OF_AGE_CRON, OF_AGE_SCHEDULE_NAME, registerOfAgeHandler } from './family/of-age.js';
import { TIMETABLE_JITTER_MS, TIMETABLE_SCHEDULE_NAME, createTimetableWatch, enqueueTimetables, registerTimetableHandler } from './timetable/run.js';
import { createPeopleConsent, type PeopleConsent } from './people/consent-writes.js';
import { createTickConfirm } from './people/confirm-tick.js';
import { publishPublicWrite } from './public-api/publish.js';
import { PAYMENTS_RECORD_PICKUP_CRON, PAYMENTS_RECORD_PICKUP_NAME, pickUpRecordings, registerPaymentsRecordHandler, type RecordDeps } from './payments/record.js';
import { OUTBOX_SEND_JOB_KIND, OUTBOX_SWEEP_SCHEDULE_NAME, appContact, createOutboxSender, registerOutboxSendHandler } from './outbox/sender.js';
import { createMarketingMail, type MarketingSeams } from './email/marketing.js';
import { tableAudienceSeams } from './email/audience-table.js';
import { announceEffects } from './states/effects.js';
import { afterRecordWrite, emitRecordEvent, invalidateWidgetData, publishChildWrite, publishTablesMoved, tellRulesOfCreated } from './crud/after-record-write.js';
import { createSignInLinkMinter } from './public-api/sign-in-link-minter.js';
import { addressKey } from './public-api/claim-code.js';
import { customerHostIn } from './public-api/guest-base.js';
import { sendSurfaceInvite } from './public-api/surface-invite.js';
import { createIdentityEmailWatch } from './public-api/identity-email-watch.js';
import { createSwitches } from './public-api/switches.js';
import { withOutboxMoves } from './outbox/moves.js';
import { withLegalVersions } from './legal/order-version.js';
import {
  AUTOMATION_POLL_CRON,
  AUTOMATION_SCHEDULE_JITTER_MS,
  AUTOMATION_SCHEDULE_SCAN_NAME,
  AUTOMATION_WATCH_JITTER_MS,
  AUTOMATION_WATCH_SCHEDULE_NAME,
} from './automations/kinds.js';
import { pollWatchedTables } from './automations/watch.js';
import { noteOldMatches } from './automations/old-matches.js';
import { createFirstStarts } from './automations/first-starts.js';
import { warnOfBinlogs } from './connections/binlog.js';
import { warnOfClocks } from './connections/clock.js';
import { createCopiesLeft } from './privacy/copies-left.js';
import { registerLetGoJob } from './privacy/let-go.js';
import { createWorkedOutAgain } from './privacy/worked-out-again.js';
import { scanDueSchedules } from './automations/schedule.js';
import { INSIGHTS_JOB_KIND, INSIGHTS_SCHEDULE_NAME, insightsCron, registerInsightsHandler } from './jobs/insights.js';
import { FIGURE_SCAN_JITTER_MS, FIGURE_SCAN_NAME, registerFigureCheckHandler, scanDueFigures } from './automations/figure-alerts.js';
import {
  SCHEDULED_REPORTS_POLL_CRON,
  SCHEDULED_REPORTS_POLL_NAME,
  enqueueDueReports,
} from './jobs/report-run.js';
import type { ApplyService } from './llm/apply-service.js';
import type { CollectRunStats } from './llm/prompt-service.js';
import { endInterruptedProposals } from './assistant/proposals.js';
import { sweepAssistantSessions } from './assistant/retention.js';
import { INTERRUPTED_ERROR } from './jobs/assistant-turn.js';
import type { AssistantAddOn } from './assistant/types.js';
import { AI_ENV_NAMES, createAiEnv } from './llm/ai-env.js';
import { DEMO_UPLOAD_MAX_BYTES } from './demo/copies.js';
import { demoFileDriver } from './demo/files.js';
import type { Demo } from './demo/index.js';
import { visitorOwn } from './demo/per-visitor.js';
import { trialPolicy } from './trial/policy.js';
import { projectDotEnvValue } from './trial/project-env.js';
import { createSizeCap, useStorageHold } from './trial/size-cap.js';
import { createAiConnections, ProviderNotConfiguredError, type AiConnections } from './llm/connections.js';
import { createOperatorAiMeter, operatorAiRules } from './llm/operator-ai.js';
import { createProviderResolver } from './llm/provider-resolver.js';
import { assistantRoutes } from './routes/assistant/index.js';
import type { RunService } from './llm/run-service.js';
import { rbacPlugin } from './plugins/rbac.js';
import { NO_SURFACE_SETTINGS } from './surfaces/settings.js';
import { ADD_ON_BUNDLE_ROUTE, ADD_ON_DOCUMENT_ROUTE, ADD_ON_LOOK_UP_ROUTE, ADD_ON_PAGE_FILES_ROUTE, ADD_ON_PANEL_BUNDLE_ROUTE, STAFF_WORDS_ROUTE, allowedForScreensOnly, appAddOns, appConnections, screensOnlyError } from './apps/screens-only.js';
import { isGranted, PERMISSIONS } from './rbac/permissions.js';
import { permissionSetAllows, resolvePermissionSet } from './rbac/resolver.js';
import { API_PREFIX } from './routes/index.js';
import { markOwnerRowLimits } from './apps/mark-owner-row-limits.js';
import { apiKeysRoutes } from './routes/api-keys/index.js';
import { createAddOnSchemaTarget } from './add-ons/schema-target.js';
import { addOnRoutes } from './routes/add-ons/index.js';
import { readReachedRow } from './crud/row-reached.js';
import { factsViewFor } from './routes/pages/column-facts.js';
import { secondFactorTables, syncSecondFactor } from './crud/second-factor.js';
import { tableRulesFor } from './crud/column-rules.js';
import { fetchByPk, parseRecordId, pkLabel } from './crud/records.js';
import { tellSettledMoves } from './crud/settled-told.js';
import { bothDoors, createGuardianLinkGuard } from './crud/guardian-links.js';
import { createGuardianAddressWatch } from './crud/guardian-address.js';
import { createHoldsSourceDoor } from './crud/holds-source-door.js';
import { rowLimitContextOf } from './crud/row-limit-context.js';
import { fetchVisible } from './crud/row-limit.js';
import { rowKeyOf } from './payments/payables.js';
import { tableIdOrNull } from './installs/table-id.js';
import { reachability } from './payments/reachability.js';
import { mailDoorReach, storedPublicOrigin, type MailDoorReachFacts } from './email/door-reach.js';
import { offlineRoutes } from './routes/offline/index.js';
import { addOnKitRoutes } from './routes/add-ons/kit.js';
import { formSummaryRoutes } from './routes/add-ons/form-summary.js';
import { addOnCodesRoutes } from './routes/add-ons/codes.js';
import { addOnLookUpRoutes } from './routes/add-ons/look-up.js';
import { passRoutes } from './routes/passes/index.js';
import { wordsRoutes } from './routes/words/index.js';
import { auditRoutes } from './routes/audit/index.js';
import { desktopSessionRoutes } from './routes/auth/desktop-session.js';
import { desktopRoutes } from './routes/desktop/index.js';
import { demoSeedScriptPath } from './desktop/demo-seed.js';
import { desktopDemoRoutes } from './routes/desktop-demo/index.js';
import { desktopLanRoutes } from './routes/desktop-lan/index.js';
import { desktopLocalDbRoutes } from './routes/desktop-local-db/index.js';
import { desktopCapabilityRoutes } from './routes/desktop-capabilities/index.js';
import { apiDocsRoutes } from './routes/api-docs/index.js';
import { brandingRoutes } from './routes/branding/index.js';
import { bridgeRoutes } from './routes/bridge/index.js';
import { metaRoutes } from './routes/meta/index.js';
import { setupStoreRoutes } from './routes/setup/store.js';
import { createSetupService } from './setup/service.js';
import { appRoleNames, needsPassword, ownerOnThisComputer, setLocalOwnerCredentials } from './auth/local-owner.js';
import { cacheOutlivesDeploys, createFigmaCache, machineFacts } from './designer/figma/cache.js';
import { createFigmaClient } from './designer/figma/client.js';
import { createFigmaImports } from './designer/figma/imports.js';
import { createFigmaReader } from './designer/figma/service.js';
import { createFigmaTokens } from './designer/figma/tokens.js';
import { safeFetch, type SafeFetchOptions } from './net/safe-fetch.js';
import { figmaRoutes } from './routes/designer/figma.js';
import { hashPassword } from './auth/passwords.js';
import { connectRoutes } from './routes/connect/index.js';
import { connectionsRoutes } from './routes/connections/index.js';
import { dataRoutes } from './routes/data/index.js';
import type { UnsavedRows } from './routes/data/unsaved.js';
import { emailTemplatesRoutes } from './routes/email-templates/index.js';
import type { ResolveCatalogTemplate } from './templates/remix.js';
import type { OfferedTemplate } from './designer/offer-template.js';
import { exportsRoutes } from './routes/exports/index.js';
import { filesRoutes } from './routes/files/index.js';
import { aiMakeRoutes } from './routes/ai-make/index.js';
import { aiStudioRoutes } from './routes/ai-studio/index.js';
import { studioConfig } from './ai-studio/config.js';
import { generateRoutes } from './routes/generate/index.js';
import { importsRoutes } from './routes/imports/index.js';
import { invoicesRoutes } from './routes/invoices/index.js';
import { reportDocumentsRoutes } from './routes/report-documents/index.js';
import { llmRoutes } from './routes/llm/index.js';
import { assistEndedReporter, createYoursAssist, hasOperatorBuildKey, YOURS_KEY } from './llm/yours-assist.js';
import { createPromptService } from './llm/prompt-service.js';
import { YOUR_DATABASE_STATUS } from './project/your-database-state.js';
import { meViewsRoutes } from './routes/me-views/index.js';
import { fileReadRule } from './files/read-rule.js';
import { columnReadCheck, fileHeldCheck, fileRecordCheck, hiddenFileCheck, loggedFileCheck, privateFileCheck, publicAssetColumn, publicPictureColumn, recordLabelsOf, ruledFileColumn, tableIdOf } from './files/read-limited.js';
import { notificationsRoutes } from './routes/notifications/index.js';
import { summariesRoutes } from './routes/summaries/index.js';
import { onboardingRoutes } from './routes/onboarding/index.js';
import { pagesRoutes } from './routes/pages/index.js';
import { projectRoutes } from './routes/project/index.js';
import { permissionsRoutes } from './routes/permissions/index.js';
import { rolesRoutes } from './routes/roles/index.js';
import { rowsNaming } from './crud/rows-naming.js';
import { handOverRows } from './rbac/hand-over.js';
import { handBackOf } from './rbac/stop-account.js';
import { teamsRoutes } from './routes/teams/index.js';
import { workspacesRoutes } from './routes/workspaces/index.js';
import { rowReachRoutes } from './routes/teams/reach.js';
import { scheduledReportsRoutes } from './routes/scheduled-reports/index.js';
import { boardChangesRoutes } from './routes/board-changes/index.js';
import { schemaDdlRoutes } from './routes/schema-ddl/index.js';
import { installCustomerKey } from './public-api/customer-key.js';
import { ledgerRoutes } from './routes/ledgers/index.js';
import { adjustRuleRoutes } from './routes/rules/adjust.js';
import { optionListsRoutes } from './routes/option-lists/index.js';
import { schemaRoutes } from './routes/schema/index.js';
import { schemaImportRoutes } from './routes/schema-import/index.js';
import { searchRoutes } from './routes/search/index.js';
import { geoRoutes } from './routes/geo/index.js';
import { shippingRoutes } from './routes/shipping/index.js';
import { shippingWebhookRoutes } from './routes/shipping/webhook.js';
import { carrierHttpFor } from './shipping/carriers.js';
import { registerShippingPolling } from './shipping/polling.js';
import { registerShippingTracking } from './shipping/tracking.js';
import { SHIPPING_APPLY_PICKUP_CRON, SHIPPING_APPLY_PICKUP_NAME, enqueueApply, pickUpApplies, registerShippingApplyHandler } from './shipping/apply.js';
import { paymentsRoutes } from './routes/payments/index.js';
import { textSubject } from './sms/consent/index.js';
import { SMS_STOP_EVENT_KINDS } from './sms/inbound/index.js';
import { createTextSendPath, registerSmsSendHandler, textPhoneKeys, TEXT_SETTLE_AFTER_MS, TEXT_SETTLE_CRON, TEXT_SETTLE_JOB, TEXT_SETTLE_SCHEDULE, type TextSendPath } from './sms/send/index.js';
import { recordPhoneReader, textConversationDeps } from './sms/threads/server-deps.js';
import { textAppGrants } from './sms/threads/permission.js';
import { appOfRow } from './sms/app-of-row.js';
import { createConsentTicks } from './public-api/consent-tick.js';
import { createSmsWiring } from './sms/wiring.js';
import { createTextMarketing } from './sms/marketing/index.js';
import { textConfirmDoorRoutes } from './routes/mail-door/text-confirm.js';
import { paymentPayablesRoutes } from './routes/payments/payables.js';
import { paymentWaysRoutes } from './routes/payments/ways.js';
import { createLinkRights, paymentLinksRoutes } from './routes/payments/links.js';
import { paymentLinkEmailRoutes } from './routes/payments/link-email.js';
import { paymentPanelRoutes } from './routes/payments/panel.js';
import { consentRoutes, emailColumnOf } from './routes/consent/index.js';
import { queuePaymentReceipt } from './payments/emails.js';
import { createReceiptMail, createReceiptSender, registerReceiptLookJob } from './payments/receipt-mail.js';
import { mailDoorRoutes } from './routes/mail-door/index.js';
import { calendarFeedDoor, calendarFeedRoutes } from './routes/calendar-feed/index.js';
import { leaveRoutes } from './routes/leave/index.js';
import { createDeskClockWatch, registerDeskClocksJob } from './desk/clocks.js';
import { deskRoutes } from './routes/desk/index.js';
import { deskVerbRoutes } from './routes/desk/verbs.js';
import { deskIntakeRoutes } from './routes/desk/intake.js';
import { leaveReportRoutes } from './routes/leave/report.js';
import { peopleAccountsRoutes } from './routes/people-accounts/index.js';
import { peopleImportRoutes } from './routes/people-accounts/import.js';
import { registerPeopleImportRunJob } from './people-accounts/import-run.js';
import { privacyRoutes } from './routes/privacy/index.js';
import { legalRoutes } from './routes/legal/index.js';
import { pointRoutes } from './routes/points/index.js';
import { LEFT_FILES_CRON, LEFT_FILES_SCHEDULE, askForLook, registerLeftFilesJobs } from './files/left/jobs.js';
import { recordKeepingRoutes } from './routes/privacy/records.js';
import { reviewRoutes } from './routes/reviews/index.js';
import { formsStaffRoutes } from './routes/forms/index.js';
import { quizAttemptRoutes } from './routes/quiz-attempts/index.js';
import { quizKeyRoutes } from './routes/quiz-keys/index.js';
import { quizFormsJudge } from './quizzes/keys.js';
import { mailSettingsRoutes } from './routes/mail-settings/index.js';
import { registerPrivacyExportHandler, sweepPrivacyExports } from './privacy/export.js';
import { sweepDocuments, type DocumentsSwept } from './retention/documents.js';
import { effectiveDays } from './retention/floors.js';
import { heldExportHashes, refreshHoldKeys } from './retention/holds.js';
import { sweepRecordClasses } from './retention/record-classes.js';
import { registerTotalLinksHandler, TOTAL_LINKS_CRON, TOTAL_LINKS_SCHEDULE, totalLinksJob } from './retention/total-links.js';
import { moveHeldToAddress, sweepKeptHolders } from './privacy/held-values.js';
import { installedCustomerKey } from './public-api/customer-key.js';
import { sweepFormAnswers } from './forms/answers.js';
import { sweepHealth } from './health/sweep.js';
import { eraseSpecialOf, specialHeldOf } from './special/person.js';
import { createProofRows } from './special/proofs.js';
import { anySpecial, emptyAbandoned, forgetOlderCopies } from './special/older.js';
import { createSpecialRemover } from './special/remove.js';
import { privacyNoticeReady } from './privacy/business.js';
import { retireDeletedRow, retireDroppedTables, SHIPPING_LABELS_SWEEP_CRON, SHIPPING_LABELS_SWEEP_NAME, sweepLabelFiles } from './shipping/labels.js';
import { ADD_ON_EXPIRE_SWEEP_CRON, ADD_ON_EXPIRE_SWEEP_NAME, sweepExpiredRows } from './add-ons/expire.js';
import { mailNoticeRoutes } from './routes/mail-door/notices.js';
import { createPayPageReader, payRoutes, type PayRoutesDeps } from './routes/pay/index.js';
import { payPageRoutes } from './routes/pay/page.js';
import { createCheckoutService } from './payments/checkout.js';
import { paymentProviderFor } from './payments/providers.js';
import { createPayLinkFor, createPayLinkWithExpiryFor, type PayLinkWithExpiry } from './payments/pay-link-for.js';
import { createAppRefundWatch, pickUpAppRefunds, registerAppRefundHandler } from './payments/app-refunds.js';
import { askOnceRecorded, createRefundMoveWatch, membershipRefund, refundHeld, registerAutoRefundHandler } from './payments/refund-moves.js';
import { eachOnItsOwn, pickUpRefundNotes, registerRecordedLateHandler } from './payments/refund-notes-sweep.js';
import { disputeMoved } from './payments/owed.js';
import { heardRefundFailed, registerWithdrawalHandlers } from './payments/withdrawals.js';
import type { HeldSale } from './book/held-sale.js';
import { BOOK_KEEP_JITTER_MS, BOOK_KEEP_SCHEDULE_NAME, createBookKeepWatch, enqueueBookKeep, holdSale, registerBookKeepHandler } from './book/keep.js';
import type { FastifyRequest } from 'fastify';
import { rehearsalUntil } from './payments/rehearsal-state.js';
import { pickUpReaderCharges, registerReaderPollHandler } from './payments/reader-charges.js';
import { cardTerminalFor } from './payments/terminals.js';
import { DEMO_READER_SERVICE, paymentTerminalRoutes } from './routes/payments/terminal.js';
import { createCardTesting } from './payments/card-testing.js';
import { createPublicPay, type PublicPay } from './payments/public-pay.js';
import { createRehearsalWatch, ledgerMaker } from './payments/rehearsal.js';
import { PAYMENTS_INTEGRITY_CRON, PAYMENTS_INTEGRITY_NAME, PAYMENTS_WATCH_CRON, PAYMENTS_WATCH_NAME, runPaymentIntegrity, runPaymentWatch } from './payments/watch.js';
import { gcNoticeClaims } from './payments/notices.js';
import type { RefundFailing } from './payments/record-deps.js';
import { endPaymentsForRows } from './payments/going-live.js';
import { pickUpRefunds, refundsSaid, registerPaymentsRefundHandler, type StillToGive } from './payments/refunds.js';
import { paymentRefundRoutes } from './routes/payments/refunds.js';
import { anyLiveOn, paymentAddOnKeys, readerOnlyAddOnKeys, readyInMode } from './payments/ready.js';
import { CARD_TERMINAL_CONTRACT, CARD_TERMINAL_VERSION, DEMO_PAYMENT_ORIGIN, PAYMENT_MODES, SUBSCRIPTION_PROVIDER_CONTRACT, SUBSCRIPTION_PROVIDER_VERSION, createDemoPaymentBackend, createDemoSubscriptionBackend, createDemoTerminalBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { createMembershipChanges } from './memberships/changes.js';
import { endRemovedTestMembers, recordSampleMembers, recordWaitingSampleMembers } from './memberships/sample.js';
import { claimMembershipEvent } from './memberships/events.js';
import { periodMoneyMoved } from './memberships/money.js';
import { membershipSweepReads, planMembershipSweeps, registerMembershipsSweepHandler } from './memberships/sweep.js';
import { MEMBERSHIPS_INTEGRITY_CRON, MEMBERSHIPS_INTEGRITY_NAME, MEMBERSHIPS_WATCH_NAME, runMembershipIntegrity, runMembershipWatch } from './memberships/watch.js';
import { registerMembershipsSettleHandler } from './memberships/settle.js';
import { registerMembershipsStrayHandler } from './memberships/stray.js';
import { enqueueMembershipsDaily, MEMBERSHIPS_DAILY_CRON, MEMBERSHIPS_DAILY_SCHEDULE, registerMembershipsDailyJob } from './memberships/daily.js';
import { movedByPeriodPaid, registerPeriodPaidJob } from './memberships/link.js';
import { periodPaidJob } from './memberships/settle-job.js';
import { giveBackNote, registerPauseFeeJob, withdrawnChargePaid } from './memberships/give-back.js';
import { pauseFeePaid } from './memberships/pauses.js';
import { membershipStaffRoutes } from './routes/payments/memberships.js';
import { plansInDatabase } from './memberships/staff.js';
import { mayPayRecord } from './memberships/admitted.js';
import { registerEndEveryJob } from './memberships/end-every.js';
import { endPaidByOthers, exportMemberships, forgetMemberships, liveMemberRowsOf, liveMembershipsOf, stillPaying, sweepForgottenMemberships } from './memberships/privacy.js';
import { subscriptionProviderFor } from './payments/subscription-providers.js';
import { registerPaymentsSettleHandler } from './payments/webhook.js';
import { PAYMENTS_SWEEP_PLAN_CRON, PAYMENTS_SWEEP_PLAN_NAME, planSweeps, registerPaymentsSweepHandler } from './payments/sweep.js';
import { createRowLeftWatch, endLeftPages, registerRowLeftHandler } from './payments/row-left.js';
import { paymentWebhookRoutes } from './routes/payments/webhook.js';
import { CONNECTED_ACCOUNTS_TICK_CRON, CONNECTED_ACCOUNTS_TICK_NAME, CONNECTED_ACCOUNT_END_JOB, registerConnectedAccountJobs, runConnectedAccountsTick } from './connected-accounts/jobs.js';
import { createConnectedAccounts } from './connected-accounts/service.js';
import { statusDoorRoutes } from './routes/status-door/index.js';
import { statusAnswerStaffRoutes } from './routes/status-answers/index.js';
import { statusLinkRoutes } from './routes/status-links/index.js';
import { registerAnswerToldHandler, type AnswerDeps } from './status/answer.js';
import { answerKey } from './status/cards.js';
import { createPinDoor } from './pin/door.js';
import { createPinGone } from './pin/gone.js';
import { createPinKeys } from './pin/keys.js';
import { PIN_TIDY_CRON, PIN_TIDY_NAME, tidyPinDoors } from './pin/tidy.js';
import { pinDoorRoutes } from './routes/pin-door/index.js';
import { pinStaffRoutes } from './routes/pin-door/staff.js';
import { createStatusErasure } from './status/erased.js';
import type { StatusReadDeps } from './status/live.js';
import type { LiveStatusPage } from './status/pages.js';
import { STATUS_LINKS_TIDY_CRON, STATUS_LINKS_TIDY_NAME, tidyStatusLinks } from './status/tidy.js';
import { connectCallbackRoutes, connectDoorRoutes } from './routes/connect-door/index.js';
import { connectedAccountRoutes } from './routes/connected-accounts/index.js';
import { calendarDeskRoutes, calendarHookRoutes } from './routes/calendar-sync/index.js';
import { booksRoutes } from './routes/books/index.js';
import type { BooksSources } from './books/sources.js';
import { createAppSources } from './books/takings/app-sources.js';
import { createWhoReads } from './books/who-reads.js';
import { createBooks, type Books } from './books/wiring.js';
import { OUTSIDE_SENDS_LOOK_CRON, OUTSIDE_SENDS_LOOK_NAME, OUTSIDE_SENDS_TICK_CRON, OUTSIDE_SENDS_TICK_NAME, registerOutsideSendsJobs } from './outside-sends/jobs.js';
import { demoCalendarFor } from './calendar-sync/provider.js';
import { createCalendarSync, type CalendarSync } from './calendar-sync/service.js';
import { CALENDAR_DAILY_CRON, CALENDAR_DAILY_NAME, CALENDAR_PLAN_CRON, CALENDAR_PLAN_NAME, CALENDAR_SWEEP_CRON, CALENDAR_SWEEP_NAME, registerCalendarSyncJobs } from './calendar-sync/jobs.js';
import { paymentActivityRoutes } from './routes/payments/activity.js';
import { keyAppRoutes } from './routes/payments/key-app.js';
import { testPaymentsRoutes } from './routes/payments/test-payments.js';
import { storageRoutes } from './routes/storage/index.js';
import { instanceLanguages } from './i18n/instance-languages.js';
import { offeredLanguages } from './i18n/public-words.js';
import { i18nRoutes } from './routes/i18n/index.js';
import { errorReportRoutes, pageErrorRoutes } from './routes/error-reports/index.js';
import { settingsRoutes } from './routes/settings/index.js';
import { localDatabasesRoutes } from './routes/settings/local-databases.js';
import { usersRoutes } from './routes/users/index.js';
import { viewsRoutes } from './routes/views/index.js';
import { widgetDataRoutes } from './routes/widget-data/index.js';
import { WidgetDataCache } from './widget-data/cache.js';
import { createTelemetryService } from './telemetry/service.js';
import { APP_VERSION } from './version.js';
import { SOURCE_ENGINES } from '@adminium/engine';
import { createSaveService } from './apps/save/service.js';
import { createWorkspaceSaveService } from './apps/save/workspace.js';
import type { SaveDialect } from './apps/save/types.js';
import { appSaveRoutes } from './routes/apps/save.js';
import { exportEverythingRoutes } from './routes/export/everything.js';
import { createExportEverything } from './export/everything.js';
import { archiveSigningKey } from './archive/mac.js';
import { appForkRoutes } from './routes/apps/forks.js';
import { ownSurfaceRoutes } from './routes/apps/own-surfaces.js';
import { publicRoutes } from './routes/public/index.js';
import { publicApiMissing, publicApiRegistrationBlocked } from './public-api/serving.js';
import type { PublicRateLimiter } from './public-api/limiter.js';
import { publicAdminRoutes } from './routes/public-admin/index.js';
import { appRoutes } from './routes/apps/index.js';
import { surfacesAdminRoutes } from './routes/surfaces-admin/index.js';
import { createApiCatalogue, metaCatalogueSource } from './public-api/catalogue.js';
import { createPublicApiGate } from './public-api/enabled.js';
import { createEndpointService } from './public-api/endpoint-service.js';
import { writeStores } from './crud/write-stores.js';
import { createPublicResolver, createPublicViews, createRevisionWatch } from './public-api/runtime.js';
import { createClassroomIndex } from './public-api/classrooms.js';
import { createMediaPolicy } from './public-api/media-players.js';
import { videoRepo } from '@adminium/meta';
import { videoProviderFrom } from './video/config.js';
import { createVideoService } from './video/service.js';
import { sweepUnusedFilms } from './video/unused.js';
import { videoRoutes, videoWebhookRoutes } from './routes/video/index.js';
import { createRequestStats } from './public-api/stats.js';
import { removeCleanedPicture } from './public-api/picture-store.js';
import type { OnMetaRelocated } from './meta/relocate.js';
import { sqlitePathFromUrl, type MetaStoreHandle } from './meta/store.js';
import { LEAD_SOURCE_DEMO_ENV, leadSourceDemoKeys } from './lead-sources/demo-seam.js';
import { forgetSources } from './lead-sources/state.js';
import { isSiteApp, publishedSite, useSites, workingSite } from './sites/document.js';
import { siteTools } from './designer/site/session.js';
import { createSiteTools } from './designer/site/tools.js';
import { createSiteStaffRows } from './sites/staff-rows.js';
import { createSiteReadCache } from './sites/read-cache.js';
import { createSiteScopes } from './sites/scope.js';

/**
 * Daily, at 04:00 UTC, with an hour of jitter (below). Telemetry is the least
 * urgent thing this process does; a daily ping is what the payload documents
 * (`telemetry/payload.ts`) and nothing downstream reads it sooner. Runs on the
 * existing croner scheduler rather than a `setInterval`, per BRIEF (no
 * external scheduler, and no second timing mechanism either).
 */
export const TELEMETRY_SCHEDULE_NAME = 'telemetry-ping';
export const TELEMETRY_CRON = '0 4 * * *';
/** De-synchronize a fleet so a self-host cohort does not ping in lockstep. */
export const TELEMETRY_JITTER_MS = 60 * 60 * 1000;

/**
 * Daily add-on catalog refresh, offset an hour from the telemetry ping so
 * the two dailies never contend.
 *
 * The tick is a NO-OP on the vast majority of installs: the handler asks the
 * catalog client whether it is enabled before anything else, and the answer is
 * false unless somebody turned the switch on — so what the schedule costs an
 * air-gapped deployment is one settings read a day. It is registered
 * unconditionally for the same reason the telemetry schedule is: registering a
 * schedule is not consent, and a schedule that only exists once you consent is
 * a schedule that silently does not exist when you revoke consent and grant it
 * again without a restart.
 *
 * The bundled set is what makes the Add-ons page useful in the meantime.
 */
export const CATALOG_REFRESH_SCHEDULE_NAME = 'add-on-catalog-refresh';
export const CATALOG_REFRESH_CRON = '0 5 * * *';
/** Same fleet-desynchronization reasoning as the telemetry ping. */
export const CATALOG_REFRESH_JITTER_MS = 60 * 60 * 1000;

/**
 * Daily app catalog refresh (b G8-D3), half an hour after the add-on one so the
 * two never contend. The same terms: a no-op unless `ADMINIUM_NETWORK_FEATURES`
 * and `apps.catalogEnabled` are both on, and registered unconditionally because
 * registering a schedule is not consent.
 */
/** A list older than this is asked for again when the server starts, and when its page opens. */
export const CATALOG_STALE_MS = 24 * 60 * 60 * 1000;
/** The app list written this recently came with the add-on list: its own tick, half an hour later, makes no request. */
export const CATALOG_BOTH_FRESH_MS = 2 * 60 * 60 * 1000;
export const APP_CATALOG_REFRESH_SCHEDULE_NAME = 'app-catalog-refresh';
export const APP_CATALOG_REFRESH_CRON = '30 5 * * *';

/**
 * Where the image and the desktop build park the bundled add-on tarballs.
 * Relative to the process CWD, which for the container is `/app`; absent on a
 * dev checkout, where {@link seedBundledPackages} is simply a no-op.
 */
export const BUNDLED_ADD_ONS_DIR = process.env['ADMINIUM_BUNDLED_ADD_ONS'] ?? './add-ons-bundle';
/**
 * Where the image and the desktop build park the launch site templates
 * (`ADMINIUM_BUNDLED_TEMPLATES`, `./templates-bundle` from the process CWD as
 * the add-ons'): listed and remixed while the templates list can't be read
 * (`templates/bundled.ts`). Absent on a dev checkout, where none is bundled.
 */
export const BUNDLED_TEMPLATES_DIR = bundledTemplatesDir(process.env);
/**
 * Apps shipped with the build.
 *
 * The same shape the add-on bundle takes — a directory of `<key>-<version>.tgz`
 * beside a `.tgz.integrity` — and it exists for the same reason: an instance
 * that can only ever use what came with the image is a SUPPORTED configuration,
 * not a degraded one. It is also what lets the browse surface show real apps
 * before anything is published to a registry.
 */
export const BUNDLED_APPS_DIR = process.env['ADMINIUM_BUNDLED_APPS'] ?? './apps-bundle';

/**
 * Daily export-retention sweep: flips `ready` → `expired` on
 * `adminium_exports` rows past `expires_at`, then GCs the expired artifacts'
 * BYTES (`filesRepo.markDeleted` + `storage.remove`) so a snapshot never
 * outlives the "kept for 30 days, then expire" promise on disk. Offset from
 * the telemetry ping so the two dailies never contend.
 */
export const EXPORTS_RETENTION_SCHEDULE_NAME = 'exports-retention-sweep';
export const EXPORTS_RETENTION_CRON = '30 4 * * *';

/**
 * Daily FILES sweep. Two halves, and they are different lifecycles that
 * happen to run on one tick:
 *
 *  1. UNATTACHED uploads older than `files.unattachedHours` are trashed. These
 *     are the create form that was abandoned and the tab that was closed — a
 *     file nobody ever pointed a record at. Without this half, every abandoned
 *     upload is stored forever with nothing to find it by.
 *  2. TRASHED files older than `retention.filesTrashDays` have their bytes
 *     removed and their rows purged — through each file's OWN destination, not
 *     the current default, because a file written before a bucket was
 *     configured still lives on this server's disk.
 *
 * With a video service set, a third: the films no row holds any more are taken
 * off it (`video/unused.ts`).
 *
 * Offset from the exports sweep so the two never contend for the same driver.
 */
export const FILES_RETENTION_SCHEDULE_NAME = 'files-retention-sweep';
export const FILES_RETENTION_CRON = '45 4 * * *';

/**
 * Daily META-STORE retention sweep — the one that keeps a self-host install
 * from growing forever.
 *
 * WHAT WAS WRONG. `sessionsRepo`, `passwordResetsRepo`, `jobsRepo` and
 * `auditRepo` each ship a `gc()` written against the BRIEF retention policy,
 * and NOTHING called any of them. Every login wrote a session row that outlived
 * its own expiry forever; every scheduled-report tick and every export left a
 * finished `adminium_jobs` row behind; the audit log grew one row per mutation
 * for the life of the instance. Meanwhile `retention.auditLogDays` and
 * `retention.jobsDays` were writable from Settings and read by nobody — a
 * control that adjusts nothing, which is worse than no control.
 *
 * ONE schedule for all four, not four schedules: they run in the same store,
 * take milliseconds, and a single `retention-gc` name is one thing to find in
 * `scheduler.names()` when an operator asks why a table shrank overnight.
 *
 * 03:00, NOT 04:00, and that hour is not free real estate: the telemetry ping
 * is `0 4 * * *` with up to 60 minutes of jitter, so it owns 04:00–05:00
 * entirely, and the exports sweep sits at 04:30 inside that window. A third
 * daily in there would contend with both on the same meta store.
 */
export const RETENTION_GC_SCHEDULE_NAME = 'retention-gc';

/** Daily: a person's downloaded data whose time is up is deleted (`privacy/export.ts`), after the meta sweep. */
export const PRIVACY_EXPORTS_SWEEP_NAME = 'privacy-exports-sweep';
/** Sign-ups left waiting past their link's days, and the forms' old counts. */
export const FORMS_SWEEP_NAME = 'forms-sweep';
export const FORMS_SWEEP_CRON = '40 3 * * *';
export const PRIVACY_EXPORTS_SWEEP_CRON = '30 3 * * *';

/** Daily: a forms add-on's answers older than its keeping time are deleted with their files (`forms/answers.ts`). */
export const FORM_ANSWERS_SWEEP_NAME = 'form-answers-sweep';
export const FORM_ANSWERS_SWEEP_CRON = '45 3 * * *';
/** Health answers and proofs past their time: every hour, so that nothing is kept a day longer than was said. */
export const SPECIAL_SWEEP_NAME = 'special.sweep';
export const SPECIAL_SWEEP_CRON = '20 * * * *';
/** How long a start waits for the first of them. */
const SPECIAL_SWEEP_AT_START_MS = 8_000;

/** Daily: a chat add-on's conversations whose last message is older than its keeping time, with their messages and choices (`chat/transcripts.ts`). */
export const CHAT_TRANSCRIPTS_SWEEP_NAME = 'chat-transcripts-sweep';
export const CHAT_TRANSCRIPTS_SWEEP_CRON = '50 3 * * *';

/** Hourly: the keyed hashes of visitors' network addresses a chat counted, once past their three hours (`chat/caps.ts`, the answerer's notes). */
export const CHAT_ADDRESS_SWEEP_NAME = 'chat-address-sweep';
export const CHAT_ADDRESS_SWEEP_CRON = '17 * * * *';

/** Every quarter hour: a stranger's unattached file is kept two hours, and gone within a quarter after. */
export const PUBLIC_UPLOADS_SWEEP_NAME = 'public-uploads-sweep';
export const PUBLIC_UPLOADS_SWEEP_CRON = '*/15 * * * *';

/** Minute flush of the public API's request counts. */
export const PUBLIC_STATS_FLUSH_NAME = 'public-request-stats-flush';
export const RETENTION_GC_CRON = '0 3 * * *';

export interface ComposeServerOptions {
  /** What the apps have for the books, for a test that brings its own. */
  booksSources?: BooksSources | undefined;
  /**
   * Ask adminium.dev for the lists when the server starts, where a list is on
   * and nothing was fetched in the last day. Set by the commands that start a
   * server for people; a server composed in a test never asks.
   */
  catalogBootRefresh?: boolean | undefined;
  env: Env;
  /**
   * Whether this server asks for the setup token, as its boot decided
   * (`setupTokenRequired`, `setup/token.ts`). Every CLI boot sets it; unset
   * (a test, an embedder) leaves the stored row to decide.
   */
  setupTokenRequired?: boolean | undefined;
  /** The opened meta store — `meta` for the services, `url` for checks. */
  metaStore: MetaStoreHandle;
  /** The shared source-database connection pool/registry. */
  manager: ConnectionManager;
  runService: RunService;
  applyService: ApplyService;
  /**
   * The `@adminium/widgets` allow-lists. `null` ⇒ the `/llm` resource is skipped
   * (see the module header) — everything else is registered regardless.
   */
  allowed: AllowedVocabularies | null;
  /** Statistics collector for the prompt builder. */
  collectStats?: CollectRunStats | undefined;
  /** A public demo's visitors: the store and the manager above were opened with its routing (`cli/runtime.ts`). */
  demo?: Demo | undefined;
  /** Dashboard build directory; omitted ⇒ API only. */
  staticRoot?: string | undefined;
  /** Hosted app surfaces (`plugins/surfaces.ts`); omitted ⇒ none mounted. */
  surfaces?: readonly HostedSurface[] | undefined;
  /**
   * Passed through to {@link buildServer}: tests silence it with `false`, or
   * hand in a pino instance to read what the boot logged.
   */
  logger?: BuildServerOptions['logger'];
  /**
   * Passed through to {@link buildServer}: collect an OpenAPI document for
   * `app.swagger()`. Only `scripts/openapi.mjs` sets it — the spec has to be
   * generated from the COMPLETE route tree, and this module is the only thing
   * that assembles one.
   */
  openapi?: boolean | undefined;
  /** Report telemetry on the scheduler. Default true; tests turn it off. */
  telemetry?: boolean | undefined;
  /**
   * The host that can restart this process against a moved meta store
   * (`cli/relocation-host.ts`). Its presence is what registers
   * `routes/meta` — see that module's header for why a topology unable to
   * restart must not offer the route at all.
   */
  onMetaRelocated?: OnMetaRelocated | undefined;
  /**
   * The project folder this server runs, when there is one (`adminium start`
   * inside a project, and `adminium dev`). Registers `/project` and keeps the
   * folder's page and schema files in step with this server.
   */
  project?: ProjectServerOptions | undefined;
  /**
   * Adminium Designer, when this server runs it (`adminium design`). Needs a
   * project folder; registers `/api/v1/designer` and nothing else changes.
   */
  designer?: { mode: 'local'; token: string | null; port: number; /** Started by a host on the person's own computer: the link signs the owner in with or without a password. */ thisComputer?: boolean; /** Names of the project's `.env` and config a host did not obey: said on the Designer's Home. */ ignoredEnv?: readonly string[] | undefined } | undefined;
  /**
   * A project the desktop app shares on the network (`startProject`, `serve`):
   * the server answers to this computer's own names and addresses only, and
   * `ownerToken` (this start's, never written anywhere and never in the
   * environment) lets the app's own window sign the project's owner in once,
   * from this computer only.
   */
  shared?: { port: number; ownerToken?: string } | undefined;
  /** Tests only: whether the project can build screens. Production asks the project for its esbuild. */
  designerBundler?: (() => boolean) | undefined;
  /** For tests: a hand save, a style change or going back calls this as it reaches a step, so one can be held open or made to fail there. */
  designerSeam?: ((step: 'held' | 'write', detail?: string) => void | Promise<void>) | undefined;
  /** For tests: how long such a piece of work may hold the project folder before it is told to stop. */
  designerHoldCapMs?: number | undefined;
  /** For tests: how long a removal of sample data waits for Adminium's own writes to hold still. */
  sampleRemovalWaits?: SampleDataDeps['removalWaits'];
  /**
   * Where a remix reads a site template the catalog lists (`templates/remix.ts`): the templates catalog, asked at that
   * moment, by key and version; null when it no longer lists it. Absent, the server's own templates list
   * (`templates/catalog.ts`): tests hand in a fake.
   */
  resolveCatalogTemplate?: ResolveCatalogTemplate | undefined;
  /**
   * The site templates that came with this build: those in {@link BUNDLED_TEMPLATES_DIR}, held to the compiled pins,
   * when omitted. Tests hand in their own folder and pins.
   */
  bundledTemplates?: BundledTemplates | undefined;
  /**
   * The site templates the templates catalog publishes now, each with its version and author: offered to a new app's
   * session before it is built (`designer/offer-template.ts`). Absent, the server's own templates list in its
   * language (`templates/listing.ts`): tests hand in a fake.
   */
  listCatalogTemplates?: (() => Promise<OfferedTemplate[]>) | undefined;
  /**
   * For tests only: how Figma's API is reached (the safe fetch's own `resolve` and `connect`), so a
   * fake answers in its place. There is no setting for this: a server always calls api.figma.com.
   */
  figmaSeams?: Pick<SafeFetchOptions, 'resolve' | 'connect'> | undefined;
  /**
   * For tests only: how the free-picture sources are reached (Openverse, Pexels, Unsplash, Pixabay, and the
   * pictures they name), so a fake answers in their place. There is no setting for this either.
   */
  /** Tests only: how many carrier quotes one person may ask for in a minute. */
  shippingQuotesPerMinute?: number;
  pictureSeams?: Pick<SafeFetchOptions, 'resolve' | 'connect'> | undefined;
  /** A test's own picture makers: given what the real one would be built with. */
  pictureMakerSeam?: import('./llm/connections.js').AiConnectionsDeps['createPictureMaker'] | undefined;
  /** Tests only: how long Adminium Studio is waited for (`routes/ai-studio`), so a slow fake times out quickly. */
  studioSeam?: Pick<import('./routes/ai-studio/index.js').AiStudioRoutesDeps, 'readTimeoutMs' | 'runTimeoutMs' | 'fetch'> | undefined;
  /**
   * For tests only: the certificate authority the operator's connect service is checked against (a fake one
   * serves a certificate of its own), and a shorter redeem timeout. There is no setting for this.
   */
  connectSeam?: { redeemCa?: string | undefined; redeemTimeoutMs?: number | undefined; now?: (() => number) | undefined } | undefined;
  /**
   * For tests only: marketing mail's DNS answers, the sender's postal address and the per-table "existing
   * customers" switch, given in place of the real ones (`email/marketing.ts`). There is no setting for this.
   */
  marketingSeams?: MarketingSeams | undefined;
  /** The clock the leave rules read today from: a test's fixed day. */
  leaveClock?: (() => number) | undefined;
  /** The public API's limiter; a fresh one otherwise. Tests pass one to watch what it holds. */
  publicLimiter?: PublicRateLimiter | undefined;
  /**
   * For tests only: the live chat's automatic answerer and its view of AI, given in place of the real ones
   * (`chat/door.ts`). There is no setting for this.
   */
  chatSeams?: { answerer?: ChatAnswerer | undefined; ai?: (() => Promise<ChatAi>) | undefined; drafts?: Pick<AiConnections, 'default' | 'refusal' | 'client'> | undefined } | undefined;
  /** For tests only: the AI connections a landing page's draft is written with (`routes/landing`). There is no setting for this. */
  landingSeams?: { drafts?: Pick<AiConnections, 'default' | 'refusal' | 'client'> | undefined } | undefined;
  /** Tests: the AI an add-on page's own-key words and pictures go through (`routes/ai-make`). */
  aiMakeSeams?: { connections?: import('./routes/ai-make/index.js').AiMakeRoutesDeps['connections'] | undefined } | undefined;
  /**
   * For tests only: how a mailbox is dialled (a local fake on its own port, with its own certificate authority), how its
   * host is checked, and the transport "Send a test" sends through (`email/mailbox`). There is no setting for this.
   */
  mailboxSeams?: Pick<MailboxWiringDeps, 'net' | 'hostCheck' | 'transport' | 'readers' | 'endpoints' | 'fetch'> | undefined;
  /** For tests only: how Resend is called (a fake of its API and of its raw-message links, `email/resend`). There is no setting for this. */
  resendSeams?: Pick<ResendWiringDeps, 'api'> | undefined;
}

export interface ComposedServer {
  /** The calendar sync (`calendar-sync/`): its demo calendar and its passes, for a contract or a sample. */
  calendarSync: CalendarSync;
  /** What goes to the bookkeeping service (`books/`): its sender, its desk and its demo company. */
  books: Books;
  app: AdminiumServer;
  /**
   * The live chat's engine: what finds a chat, the one writer of its
   * conversations and messages, its caps and its door (`chat/`). The staff
   * routes write through the same store, so a visitor's poll hears them.
   */
  chat: { catalog: ChatCatalog; store: ChatStore; caps: ChatCaps; door: ChatDoor; staff: ChatStaff; waiting: ChatWaiting; tickets: ChatTickets | null; presence: ChatPresence };
  /**
   * The people an add-on's sources found (`leads/people.ts`): keeping them
   * (what the lead door calls, with the staff member's request), what keeping
   * them needs, and the nightly keeping sweep (`leads/sweep.ts`).
   */
  leads: {
    deps: KeepFoundPeopleDeps;
    keep: (input: KeepFoundPeopleInput) => Promise<KeptPeople>;
    sweep: () => Promise<SweepDone>;
    /** What the rule step "fill in the company" reaches a lead source add-on with (`automations/actions/company-fill.ts`). */
    step: () => CompanyFillDeps;
  };
  /**
   * Settles once the apps and add-ons that came with this server are in their
   * stores. A caller that installs something straight after composing waits
   * for it, so "is this add-on here" has its final answer.
   */
  packagesSeeded: Promise<void>;
  /**
   * Settles once the installed add-ons' code has been loaded for the first
   * time (or could not be: it never rejects). Until then an add-on that
   * decides something answers "cannot be asked right now".
   */
  addOnsLoaded: Promise<void>;
  /** The jobs/realtime handle — hub, worker, scheduler (see `jobs/register.ts`). */
  jobs: JobsAndRealtime;
  /** True when the `/llm` resource was registered (i.e. `allowed` was present). */
  llmEnabled: boolean;
  /**
   * True when `POST /auth/desktop-session` was registered. Reported rather than
   * inferred: whether that route exists is the single most security-relevant
   * fact about a composed server, and a caller (or a test) asking "did the
   * boot-token door get opened?" should not have to re-derive the answer from
   * the same two env vars this module already read.
   */
  desktopSessionEnabled: boolean;
  /**
   * True when `GET /desktop/lan-share` was registered — i.e. this is the
   * Electron shell's child. Mirrors {@link ComposedServer.desktopSessionEnabled}
   * and is reported for the same reason: which desktop-only doors a composed
   * server opened is a fact a caller should read rather than re-derive.
   */
  desktopLanEnabled: boolean;
  /**
   * True when `POST /desktop/local-database` was registered (card 1).
   */
  desktopLocalDbEnabled: boolean;
  /**
   * True when `POST /desktop/demo-database` was registered (card 4) — i.e.
   * desktop runtime AND a seed script to run. The wizard hides the card when
   * this is false, which is why the two flags are reported separately rather
   * than as one "desktop extras" boolean.
   */
  desktopDemoEnabled: boolean;
  /**
   * True when `POST /desktop/backup` was registered. Reported for the same
   * reason as its siblings: the shell's BackupCoordinator drives the File menu
   * and the 03:00 scheduler off this route, so "does the door exist" is a fact a
   * caller reads rather than re-derives.
   */
  desktopBackupEnabled: boolean;
  /**
   * True when the capability grant routes were registered. Reported for the
   * same reason as its siblings: the dashboard's consent/revoke UI and the
   * main-process `CapabilityHost` both reach `adminium_settings` through this
   * door, so whether it exists is a fact a caller reads rather than re-derives.
   */
  desktopCapabilitiesEnabled: boolean;
  /**
   * The one-time pairing code `routes/bridge` requires, or null when the bridge
   * was not registered (`ADMINIUM_BRIDGE_ORIGINS` unset).
   *
   * Reported rather than logged: the code is the user's consent token for a
   * cross-origin hand-off, so exactly one thing should ever render it — the CLI
   * line that tells the person at the keyboard what to type. Putting it through
   * the logger would scatter it into log files and log shippers.
   */
  bridgePairingCode: string | null;
}

/**
 * Mirror `config.json`'s `singleUser` into the setting the route reads.
 *
 * "only while `config.singleUser` is true (mirrored into `adminium_settings` …
 * by the server at boot)". The desktop main process owns `config.json` and the
 * child cannot read it (different process, different lifetime, makes the main
 * process its only writer), so the env var IS the mirror channel — see
 * `config/env.ts`. Unset ⇒ this does nothing at all, deliberately: absent input
 * must not be read as `false` and quietly overwrite an answer the user gave.
 */
async function mirrorDesktopSingleUser(meta: MetaStoreHandle['meta'], value: boolean): Promise<void> {
  await settingsRepo(meta).set('desktop.singleUser', value, { updatedBy: null });
}

/**
 * Build the COMPLETE server: skeleton + RBAC + jobs/realtime + every resource
 * the dashboard calls. Does not listen — the caller decides that (`startServer`
 * for the CLI, a test's `inject` for the suites).
 */
export async function composeServer(opts: ComposeServerOptions): Promise<ComposedServer> {
  const { env, manager, runService, applyService, allowed } = opts;
  const meta = opts.metaStore.meta;
  // Read into `env` by whoever booted this; gone from `process.env` before a hook is imported or a child started.
  holdOperatorSecrets();

  /*
   * Installed apps, created BEFORE the server so the surfaces plugin can hold
   * the registry it will read per request.
   *
   * The first read is best-effort for the same reason the add-on store's prune
   * is: a meta store that cannot be queried yet is a real problem, but it is
   * not a reason to refuse to start a server whose other features do not need
   * one. An empty registry serves nothing extra and the next install refreshes
   * it.
   */
  // Sites exist unless the host turned them off: set before any app's surfaces are read.
  useSites(env.ADMINIUM_EXPERIMENTAL_SITES);
  const appStore = createAppStore({ dataDir: env.ADMINIUM_DATA_DIR });
  // The owners' own builds of an install's customer screens (`apps/forks.ts`).
  const forkBuilds = createForkBuilds({ dataDir: env.ADMINIUM_DATA_DIR });
  /*
   * A project folder can carry apps of its own. Their files are the folder's
   * and its build's, never a package in the store, so every reader of an
   * app's files asks this one object which of the two holds a key.
   */
  // The desktop app's classic server passes no project; a project it opens is served as a terminal serves it.
  const projectRoot = opts.project === undefined ? null : opts.project.root;
  const appsBuild = projectRoot === null ? null : createAppsBuildReader(projectRoot);
  // The public pages only answer whoever asks, so a demo, which calls nobody (`enforceProfile`), still opens them.
  const receives = env.ADMINIUM_NETWORK_FEATURES || env.ADMINIUM_DEMO_MODE;
  const appFiles = createAppFiles({
    store: appStore,
    ...(projectRoot === null || appsBuild === null ? {} : { folder: () => folderAppsOf(projectRoot, appsBuild()) }),
  });
  /*
   * ONE app catalog client for the routes and the acquisition jobs, so the gate
   * the page is told about and the gate a job obeys cannot disagree (48 G8-D3).
   * Constructing it makes no call: every method checks
   * `ADMINIUM_NETWORK_FEATURES` and `apps.catalogEnabled` before a URL exists,
   * pinned by `app-network-isolation.test.ts`.
   */
  const appCatalog = createAppCatalogClient({
    meta,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
  });
  const appManifests = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
  /** Forget which apps have an outbox; set once the producers exist below. */
  let outboxesChanged = (): void => {};
  /** A customer side strangers see may have changed; set once the signed instance events exist below. */
  let publicSidesChanged = (): void => {};
  /** The project folder's apps, kept in step with this server; set where the app routes are built. */
  let projectApps: ProjectApps | null = null;
  let designer: Designer | null = null;
  // The door a real phone comes through, while an app is designed on this computer: closed with the server.
  let phoneDoor: PhoneDoor | null = null;
  const packedFiles = createPackedFiles({ dataDir: env.ADMINIUM_DATA_DIR, warn: (fields, message) => app.log.warn(fields, message) });
  const installedApps = createInstalledApps({
    store: appStore,
    files: appFiles,
    served: (surfaces) => void packedFiles.prepare([...(opts.surfaces ?? []), ...surfaces].map((one) => one.root)),
    // Every install, update, switch and uninstall refreshes this list, so the
    // app emails' producers look again at which apps are live.
    list: async () => {
      outboxesChanged();
      publicSidesChanged();
      return (await appManifests.list('app')).map((installed) => installedRefOf(installed, forkBuilds));
    },
  });

  const app = await buildServer({
    env,
    metaDb: meta,
    ...(opts.setupTokenRequired === undefined ? {} : { setupTokenRequired: opts.setupTokenRequired }),
    installedApps,
    packedFiles,
    // Under `adminium dev` an open screen of a folder app asks whether it was rebuilt.
    ...(opts.project?.mode === 'dev' && projectRoot !== null ? { appDevBuild: (key: string) => projectApps?.buildOf(key) ?? null } : {}),
    ...(opts.staticRoot === undefined ? {} : { staticRoot: opts.staticRoot }),
    // The assistant on an app's own staff address: only where a model can be set up, and while the workspace leaves it on.
    ...(allowed === null ? {} : { surfaceAssistant: async () => (await settingsRepo(meta).get('assistant.staffAddresses')) === true }),
    ...(opts.surfaces === undefined ? {} : { surfaces: opts.surfaces }),
    ...(opts.logger === undefined ? {} : { logger: opts.logger }),
    ...(opts.openapi === undefined ? {} : { openapi: opts.openapi }),
    ...(opts.designer === undefined ? {} : { design: { port: opts.designer.port } }),
    ...(opts.shared === undefined ? {} : { sharedHosts: { port: opts.shared.port } }),
    ...(opts.demo === undefined ? {} : { demo: opts.demo }),
  });
  // A trial's size caps: each operator database's live data and the data folder, measured and held (`trial/size-cap.ts`).
  const caps = app.trialPolicy.limits;
  const sizeCap =
    caps === null
      ? null
      : createSizeCap({
          limits: caps,
          sources: manager,
          dataDir: env.ADMINIUM_DATA_DIR,
          // The project the Designer writes to counts with the data folder, wherever it is.
          folders: projectRoot === null ? [] : [projectRoot],
          // A MySQL table's peak rows, kept beyond a restart where only the server writes.
          tallies: operatorTalliesRepo(meta),
          log: app.log,
        });
  app.decorate('sizeCap', sizeCap);
  // The Designer's own files and attachments ask the data folder's hold too, wherever they are written.
  useStorageHold(sizeCap);
  if (sizeCap !== null) {
    manager.watchWrites(sizeCap);
    app.addHook('onReady', async () => {
      sizeCap.start();
    });
    app.addHook('onClose', async () => {
      sizeCap.stop();
    });
  }
  // A phone side's preview: a route of its own, in a project being designed or developed, and nowhere else.
  if (opts.project?.mode === 'dev' && projectRoot !== null) {
    registerPhonePreview(app, { root: projectRoot, appBuild: (key) => projectApps?.buildOf(key) ?? null });
  }
  // The live Designer: the operator allowed it, and this is not `adminium design` (which is local) nor the desktop app.
  const liveAllowed = opts.designer === undefined && env.ADMINIUM_DESIGNER === 'live' && env.ADMINIUM_RUNTIME !== 'desktop';
  if (!app.hasDecorator('designerMode')) app.decorate('designerMode', opts.designer !== undefined ? opts.designer.mode : liveAllowed ? 'live' : 'off');
  if (!app.hasDecorator('designerLink')) app.decorate('designerLink', opts.designer?.token != null);
  // The preview's own low session, spent on the preview's name (designer/preview.ts): `localhost` under `adminium design`,
  // the operator's preview address where the live Designer is allowed and has one (designer/live-preview.ts).
  const designPort = opts.designer?.port;
  const livePreview = liveAllowed && app.hasDecorator('livePreview') ? app.livePreview : null;
  // Asked each time: a hand-over gives the preview its address while the server runs (`operator/hand-over.ts`).
  const previewOrigin = (): string | null => (designPort !== undefined ? `http://localhost:${String(designPort)}` : (livePreview?.origin ?? null));
  const previewTickets =
    designPort !== undefined
      ? registerPreview(app, { meta, onPreview: (request) => hostRole(request.headers.host, designPort) === 'preview' })
      : livePreview !== null
        ? registerPreview(app, { meta, onPreview: (request) => onPreviewHost(livePreview, request) })
        : null;
  if (!app.hasDecorator('designerPreview')) app.decorate('designerPreview', previewTickets !== null);

  await app.register(rbacPlugin, { meta });

  /*
   * SCREENS-ONLY PEOPLE (a till's cashier) reach the API for what their app's
   * screens need and nothing else. Here, straight after the rbac plugin and
   * before any route scope below exists, so it reaches every one of them; the
   * bootstrap, registered earlier, refuses them itself.
   */
  app.addHook('preHandler', async (request) => {
    // The route matched, not the request line (`/%61pi/v1/roles` reaches `/api/v1/roles`).
    const route = request.routeOptions.url;
    if (route === undefined || !route.startsWith('/api/') || request.user == null || request.apiKeyPrincipal != null) return;
    const set = await app.rbac.resolve(request);
    if (set.screensOnly === null) return;
    const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
    const connections = await appConnections(meta, settings, set.screensOnly, set.screensOnlyInstalls);
    // Their apps' add-ons are read only for the routes that ask an add-on something.
    const asksAnAddOn = [STAFF_WORDS_ROUTE, ADD_ON_LOOK_UP_ROUTE, ADD_ON_DOCUMENT_ROUTE, ADD_ON_PANEL_BUNDLE_ROUTE, ADD_ON_PAGE_FILES_ROUTE, ADD_ON_BUNDLE_ROUTE];
    const addOns = asksAnAddOn.includes(route) ? await appAddOns(meta, set.screensOnly, connections) : undefined;
    // The assistant's routes, when their role was given the assistant (never by default, and no app's manifest can).
    const assistant = route.startsWith('/api/v1/assistant/') && isGranted(set.grants, 'system:assistant:use');
    // Their app's conversations, when their role was given its `texts:@:read` or `texts:@:reply`.
    const theirApps = set.screensOnly;
    const textThreads = route.startsWith('/api/v1/texts/threads') && [...textAppGrants(set.grants).keys()].some((key) => theirApps.includes(splitInstallKey(key).key));
    // Finding, exporting and erasing a desk's customer, when a role of their app carries `privacy:@:people`.
    const privacy = route.startsWith('/api/v1/privacy/') && (await privacyScopeOf(meta, request.user.id)) !== null;
    if (allowedForScreensOnly(request.method, route, request.params, connections, set.screensOnly, addOns, assistant, textThreads, privacy)) return;
    throw screensOnlyError(settings, set.screensOnly, request);
  });

  // EMAIL (v1 SMTP wave). Two boot-time facts, both cheap:
  //
  // 1. The master secret reaches the email layer here and nowhere else. It
  //    opens the sealed `email.send` job envelope AND `email.smtp.passEncrypted`;
  //    the notification writer is called from producers all over the server
  //    that have no `Env`, so threading it through each of them would scatter a
  //    credential to serve one optional side effect.
  // 2. A fresh install has ZERO rows in `adminium_email_templates` — nothing
  //    seeds them — so without this a password-reset mail would have no body to
  //    render. Idempotent natural-key upserts, one indexed read per built-in
  //    key once seeded, which is why it is safe on EVERY boot.
  //
  // Seeding is best-effort: a meta store that cannot take the seed (a partially
  // migrated relocation target, say) must still serve CRUD. Email degrades; the
  // product does not fail to boot over it.
  configureEmailRuntime({ secret: env.ADMINIUM_SECRET, userMail: () => app.trialPolicy.allows('userMail').allowed });
  // The user's own mail server under ADMINIUM_NETWORK_POLICY=strict: not this machine, nor the server's own network.
  configureSmtpNetwork({ off: !app.trialPolicy.allows('mailOut').allowed, keep: opts.demo?.outbox.transport, strict: env.ADMINIUM_NETWORK_POLICY === 'strict', lookup: manager.outboundPolicy.lookup });
  // A trial's mail: only through the operator's relay, shaped and capped (`email/trial-relay.ts`). Any other server:
  // the operator's mail server (`ADMINIUM_OPERATOR_SMTP_URL`) while it has none of its own, else nothing.
  // A public demo has none of these rules: its mail goes nowhere, and all of it is shown to its visitor.
  configureTrialMail(opts.demo !== undefined ? null : (trialMailSetupOf(env, app.trialPolicy) ?? operatorMailSetupOf(env)));
  // The demo source seam answers lead sources with made-up companies: said once, loudly, so it is never a surprise.
  const demoSources = leadSourceDemoKeys();
  if (demoSources.length > 0) app.log.warn({ addOns: demoSources }, `${LEAD_SOURCE_DEMO_ENV} is on: these add-ons' sources answer with made-up companies and people, for tests only`);
  // The developer's add-on list: said when it is read, and when production leaves it unread (a copy left in an env file).
  const devTrusted = devTrustedKeys(process.env[DEV_TRUST_ENV], process.env['NODE_ENV']);
  if (devTrusted.length > 0) app.log.warn({ addOns: devTrusted }, `${DEV_TRUST_ENV} is on: these add-ons' server code runs whatever its bytes, for test and development servers only`);
  const devTrustIgnored = devTrustIgnoredKeys();
  if (devTrustIgnored.length > 0) app.log.warn({ addOns: devTrustIgnored }, `${DEV_TRUST_ENV} is ignored: NODE_ENV is production, so these add-ons' code runs only from a package this server vouches for. Remove it.`);
  // Sites are on by default; an operator who turns them off is told what that costs, once, at boot.
  if (!env.ADMINIUM_EXPERIMENTAL_SITES) {
    app.log.warn(
      'ADMINIUM_EXPERIMENTAL_SITES is off: no site, canvas or template, and Landing pages are read and written in version 1 only. Pages already moved to the site format are neither shown nor published while it is off.',
    );
  }
  try {
    // Once per release and translation change, not on every start (see the function).
    await seedBuiltinEmailTemplatesIfChanged(meta, process.env['NODE_ENV'] === 'production' ? APP_VERSION : null, Date.now());
  } catch (error) {
    app.log.warn(
      { err: error },
      'could not seed the built-in email templates — email bodies may be missing',
    );
  }

  // A webhook step's header value is sealed when its rule is saved; one stored
  // in plain text before that was is sealed here, once. Best-effort like the
  // seed above: the sender still reads a plain value, so a failure costs only
  // the sealing.
  try {
    const sealed = await sealStoredWebhookSecrets(meta, env.ADMINIUM_SECRET);
    if (sealed > 0) app.log.info({ rules: sealed }, 'sealed webhook header values stored in plain text');
  } catch (error) {
    app.log.warn({ err: error }, 'could not seal the stored webhook header values');
  }

  // LLM assist. Only the vocabulary is optional;
  // the key crypto and the resolver are cheap and pure.
  /*
   * The models this instance can call: the one saved in Settings → AI and the
   * ones the environment names. Built whether or not the widget vocabulary is
   * there, because the Designer needs a model and no vocabulary. A project's
   * `.env` is read by this and by nothing else; the operator's own variables
   * arrive through `env`.
   */
  const llmKeyCrypto = llmKeyCryptoFromSecret(env.ADMINIUM_SECRET, { deriveKey, encryptSecret, decryptSecret });
  const aiEnv = createAiEnv({
    // In trial and hosted mode the project's `.env` is not read: a key lives in Settings → AI.
    root: trialPolicy(env).allows('projectDotEnv').allowed ? projectRoot : null,
    fromEnvironment: Object.fromEntries(AI_ENV_NAMES.map((name) => [name, env[name]])),
  });
  // The operator's own AI, counted at the one place every call passes (`llm/operator-ai.ts`).
  const operatorAi = createOperatorAiMeter(meta, operatorAiRules(env));
  await operatorAi.open();
  const aiConnections = createAiConnections({
    settings: settingsRepo(meta),
    keyCrypto: llmKeyCrypto,
    aiEnv,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    production: process.env.NODE_ENV === 'production',
    // On a live server a signed-in person names the model's address: loopback and private ranges are refused.
    ...(liveAllowed ? { blockPrivate: true } : {}),
    // Under ADMINIUM_NETWORK_POLICY=strict, an address the person gives reaches nothing on this server's network.
    strictNetwork: manager.networkPolicy === 'strict',
    ...(opts.pictureMakerSeam === undefined ? {} : { createPictureMaker: opts.pictureMakerSeam }),
    // Trial mode: no AI address of the person's own, saved or typed into a test.
    policy: app.trialPolicy,
    operatorAi,
    // Designer runs and the schema assistant on the operator's gateway: its build key, when the operator set one.
    buildApiKey: env.ADMINIUM_AI_BUILD_API_KEY,
  });
  if (!app.hasDecorator('aiConnections')) app.decorate('aiConnections', aiConnections);

  const llm =
    allowed === null
      ? null
      : (() => {
          const keyCrypto = llmKeyCrypto;
          return {
            keyCrypto,
            resolve: createProviderResolver({
              meta,
              keyCrypto,
              connections: aiConnections,
              allowedTemplates: allowed.templates,
              allowedWidgets: allowed.widgets,
              // The unknown-icon check. Documented since M6 as fed by
              // `@adminium/ui`'s `LUCIDE_ICON_NAMES`, and until now fed by
              // nothing: the symbol did not exist and this call never passed the
              // option, so the check silently skipped and a model could store any
              // string it liked as a table's icon. `loadAllowedVocabularies`
              // carries the manifest now, as data (the server may not import ui).
              ...(allowed.icons === undefined ? {} : { allowedIcons: allowed.icons }),
            }),
          };
        })();

  // THE ONE BYTE SEAM. Everything Adminium
  // stores goes through it: exports, imports, scheduled-report snapshots, the
  // branding logo, imported schema files and uploads.
  //
  // With no destination configured it is byte-identical to what shipped before
  // wave 0024 — `<dataDir>/files/<file_ULID>`, the same flat key grammar that
  // IS the traversal guard. Configure a destination in Studio (or seed one from
  // the environment) and every NEW file of every kind follows it, which
  // is what makes a host with no persistent disk viable at all.
  const storageCrypto = storageCryptoFromSecret(env.ADMINIUM_SECRET);
  /*
   * A customer page's players and stores (plan 92, LA3): the video players the owner switched on in Studio go into
   * its `frame-src`, and the S3 stores a signed media link may send a player to into its `media-src`
   * (`public-api/media-players.ts`). Customer pages only; every other reply keeps its policy.
   */
  /*
   * The streaming video service (`ADMINIUM_VIDEO_*`, `video-provider@1`): a media column's `vid_` films are uploaded
   * to it and played from it. Its origin is added from the environment only: to a customer page's policy, where films play,
   * and to a staff page's `connect-src`, where they are uploaded from.
   */
  const videoProvider = videoProviderFrom(env, { warn: (message) => app.log.warn(message) });
  const video = videoProvider === null ? undefined : createVideoService({ meta, crypto: storageCrypto, provider: videoProvider, secret: env.ADMINIUM_SECRET, warn: (message) => app.log.warn(message) });
  const mediaPolicy = createMediaPolicy({
    videoOrigin: videoProvider?.origin ?? null,
    players: () => settingsRepo(meta).get('media.players'),
    storeOrigins: async () =>
      (await destinationsRepo(meta, storageCrypto).list()).flatMap((row) => {
        if (row.driver !== 's3') return [];
        try {
          return [new URL(s3BucketUrl(row.config as S3DestinationConfig)).origin];
        } catch {
          return [];
        }
      }),
  });
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return payload;
    const policy = reply.getHeader('content-security-policy');
    if (typeof policy !== 'string') return payload;
    const next = await mediaPolicy.apply(request.url.split('?', 1)[0] as string, policy);
    if (next !== policy) reply.header('content-security-policy', next);
    return payload;
  });
  const storageRoots = storageRootPolicyFor(env, opts.metaStore);
  const destinationResolver = createDestinationResolver({
    repo: destinationsRepo(meta, storageCrypto),
    localRoot: resolve(env.ADMINIUM_DATA_DIR, FILES_DIR),
    ...(opts.demo === undefined ? {} : { wrapLocal: (local) => demoFileDriver(local, env.ADMINIUM_DATA_DIR) }),
    // As the connections do: the desktop app's storage may be on this machine.
    blockLoopback: manager.blockLoopback,
    // An S3 or WebDAV endpoint on the server's own network is refused under ADMINIUM_NETWORK_POLICY=strict.
    blockPrivate: manager.networkPolicy === 'strict',
    lookup: manager.outboundPolicy.lookup,
    // A `local` root stays off Adminium's own files and folders, and inside ADMINIUM_STORAGE_DIRS when set.
    roots: storageRoots,
  });
  // The first-boot destination seed, and it has TWO CALL SITES
  // deliberately.
  //
  // `cli/commands/start.ts` calls it too, and earlier, because on the CLI path
  // `composeServer` runs late — after the source seed, which generates pages,
  // and a generation run writes files. A destination named in the environment
  // has to be the default BEFORE the first artifact of that boot is written, so
  // the CLI cannot wait for this line.
  //
  // This line is the one that covers everybody else. The desktop app boots
  // `composeServer` directly (`apps/desktop/src/server/index.ts`) and never
  // goes through `start.ts`, so without it `ADMINIUM_STORAGE_URL` and the
  // `AWS_*` quartet were read by nothing outside the CLI — on the one host with
  // the least reason to care and none of the ephemeral-disk hosts the seed was
  // written for. Paying for it twice costs one indexed read: the seed returns
  // before touching the store when nothing is configured, and ANY existing
  // destination row makes it a no-op — and one log line, see below.
  //
  // Best-effort, like the template seed above. The seed catches its own
  // failures — an unmigrated store included — so this is the composition root's
  // own belt rather than the only one: nothing about optional storage
  // configuration is worth refusing to serve CRUD over.
  //
  // `log` goes to DEBUG here, and only here. On the CLI path `start.ts` has
  // already said what happened, in the operator's terminal, before this server
  // existed — so at `info` this second call would print a line contradicting
  // the first ("seeded from ADMINIUM_STORAGE_URL" immediately followed by
  // "ADMINIUM_STORAGE_URL ignored — this instance already has a storage
  // destination"), on every boot of exactly the ephemeral-disk hosts the seed
  // was written for. Anything from this call that an operator must act on is a
  // `warn`, and that still reaches them.
  try {
    await seedStorageDestination({
      meta,
      crypto: storageCrypto,
      env,
      blockLoopback: manager.blockLoopback,
      blockPrivate: manager.networkPolicy === 'strict',
      lookup: manager.outboundPolicy.lookup,
      roots: storageRoots,
      log: (message) => {
        app.log.debug(message);
      },
      warn: (message) => {
        app.log.warn(message);
      },
    });
  } catch (error) {
    app.log.warn({ err: error }, 'could not seed the storage destination from the environment');
  }
  /*
   * Sample data reaches the operator's database, the app store and the Files
   * library, and tells open dashboards when it lands. The Files library's store
   * is created just below, so it is read lazily.
   */
  // Removed sample rows end their pay links and open checkouts (the payment parts are made further down).
  let endPaymentsOnRows: ((connectionId: string, rows: Parameters<NonNullable<SampleDataDeps['onRowsRemoved']>>[1]) => Promise<void>) | null = null;
  // Added sample rows: an app's sample members recorded as Adminium's own test memberships (made further down).
  let recordSampleMembersOnRows: NonNullable<SampleDataDeps['onRowsAdded']> | null = null;
  const sampleDataDeps: SampleDataDeps = {
    meta,
    removalWaits: opts.sampleRemovalWaits,
    manager,
    // Off the request: a removal answers at once, and a failure here is logged, never undoing it.
    onRowsRemoved: async (connectionId, rows) => {
      if (endPaymentsOnRows === null) return;
      void endPaymentsOnRows(connectionId, rows).catch((error: unknown) => {
        app.log.warn({ err: error, connectionId, rows: rows.length }, 'payments: ending the pay links of removed sample rows failed');
      });
    },
    onRowsAdded: async (connectionId, manifest, rows) => {
      if (recordSampleMembersOnRows !== null) await recordSampleMembersOnRows(connectionId, manifest, rows);
      // …and the classes of a sample's weekly timetable are made from its slots (`timetable/run.ts`).
      if (app.hasDecorator('timetableRows')) await app.timetableRows.ask(connectionId);
    },
    store: appStore,
    appFiles,
    // A sample row's `@rule` naming no rule here is written empty, and said in the log.
    warn: (fields, message) => app.log.warn(fields, message),
    // An add-on's own sample is read from its package (made further down; read only when a sample is asked for).
    addOnFiles: { readVerifiedFile: (key, version, relativePath) => addOnStore.readVerifiedFile(key, version, relativePath) },
    // How a receipt names a table (the installs are kept further down; read only when sample rows are looked at).
    storedRefs: async (connectionId) => {
      const installs = await addOnInstalls.fresh();
      return (tableId) => installs.refOf(connectionId, tableId);
    },
    // The moves an app's file asks of an add-on's rows are saves like any other (the service is made further down).
    writes: () => recordWrites,
    get files() {
      return storage;
    },
    publish: async (connectionId) => {
      if (app.hasDecorator('realtime')) {
        app.realtime.publish('config-changed', 'config-changed', {
          connectionId,
          configVersion: await pagesRepo(meta).configVersion(),
        });
      }
    },
  };
  const storage = createFileStore({
    spool: createSpool({ dataDir: env.ADMINIUM_DATA_DIR }),
    destinations: destinationResolver,
    files: filesRepo(meta),
    // A trial's caps: no file past the data folder's limit, no upload larger than the trial's per-file limit.
    ...(sizeCap === null || caps === null ? {} : { guard: { reserve: (bytes: number) => sizeCap.reserve(bytes), uploadMaxBytes: caps.uploadMaxBytes } }),
    // A demo's: small pictures, which is all a stranger puts on a public server.
    ...(app.trialPolicy.profile === 'demo' ? { guard: { reserve: () => null, uploadMaxBytes: DEMO_UPLOAD_MAX_BYTES, picturesOnly: true } } : {}),
  });
  // Which columns hold files, and the hook that keeps `adminium_files` in step
  // with what those columns say. One reader, shared by the upload
  // route (which asks about ONE column) and the reconcile hook (which asks
  // about a whole table), so both see the same cache.
  const columnBlocks = createColumnBlockReader(meta);

  // A project folder's sync. Its write hook is added here, before the API
  // routes are registered, because a Fastify scope only inherits the hooks
  // that existed when it was created.
  const project =
    opts.project === undefined
      ? null
      : createProjectService({
          meta,
          ...opts.project,
          onApplied: () => {
            columnBlocks.clear();
            if (!app.hasDecorator('realtime')) return;
            void pagesRepo(meta)
              .configVersion()
              .then((configVersion) => {
                app.realtime.publish('config-changed', 'config-changed', { connectionId: null, configVersion });
              })
              .catch(() => undefined);
          },
        });
  // Which stored row limits are an owner's, while the running version of each app can still say: before anything here installs.
  app.addHook('onReady', async () => {
    try {
      const marked = await markOwnerRowLimits({ meta, onFailed: (installId, error) => app.log.warn({ err: error, installId }, 'could not sort the stored row limits of an install; trying again at the next start') });
      if (marked > 0) app.log.info({ marked }, 'recorded the row limits owners set');
    } catch (error) {
      app.log.warn({ err: error }, 'could not record the row limits owners set; trying again at the next start');
    }
  });
  if (project !== null) {
    app.addHook('onResponse', async (request, reply) => {
      if (reply.statusCode < 400 && isConfigWrite(request.method, request.routeOptions.url)) {
        project.databaseChanged();
      }
    });
    app.addHook('onReady', async () => {
      project.start();
    });
    app.addHook('onClose', async () => {
      await project.close();
    });
  }
  const fileReconciler = createFileReconciler({
    meta,
    blocks: columnBlocks,
    destinations: destinationResolver,
    logger: app.log,
  });
  app.decorate('fileReconciler', fileReconciler);

  /*
   * The project's own code: hooks around every record write, and actions.
   * Never on the desktop app, which has no project, and never without a
   * project folder, which is how `adminium try` starts. Every write path
   * below is handed `recordWrites`, so the hooks see all of them.
   */
  /*
   * The project's pages and widgets ride the same runtime: each
   * `pages/<slug>.tsx` gets a page row, and under `adminium dev` a rebuild
   * rewrites those rows and tells open dashboards to load the new files.
   */
  const pageProblems: CodeProblem[] = [];
  const applyClientBuild = async (client: ClientBuild): Promise<void> => {
    if (opts.project === undefined) return;
    const { root } = opts.project;
    const applied = await applyProjectPages(meta, client.pages, {
      hasCodePage: (slug) => hasCodePage(root, slug),
      hasPageFile: (slug) => existsSync(join(root, PAGES_DIR, `${slug}.json`)),
    });
    pageProblems.splice(0, pageProblems.length, ...applied.problems.map((problem) => ({ ...problem, at: Date.now() })));
    for (const problem of applied.problems) opts.project.warn(`${problem.source}: ${problem.message}`);
    for (const slug of applied.removed) opts.project.log(`Removed the page /p/${slug}; its file is gone.`);
    for (const slug of applied.adopted) {
      opts.project.log(`The page /p/${slug} now runs its code from pages/; it keeps its grants and views.`);
    }
  };
  const projectCode =
    opts.project === undefined
      ? null
      : createProjectCodeRuntime({
          root: opts.project.root,
          mode: opts.project.mode,
          log: opts.project.log,
          warn: opts.project.warn,
          onClientChanged: async (client) => {
            await applyClientBuild(client);
            if (!app.hasDecorator('realtime')) return;
            app.realtime.publish('config-changed', 'project-changed', { digest: client.digest });
          },
          // The apps were rebuilt: install what is new, apply what changed, tell open pages.
          onAppsChanged: async () => {
            await projectApps?.reconcile();
            publicSidesChanged();
          },
        });
  const projectKeys = new Map<string, { key: string | null; at: number }>();
  const projectKeyOf = async (connectionId: string): Promise<string | null> => {
    const cached = projectKeys.get(connectionId);
    if (cached !== undefined && Date.now() - cached.at < 10_000) return cached.key;
    const key = await manager.mustFind(connectionId).then(
      (connection) => connection.projectKey,
      () => null,
    );
    projectKeys.set(connectionId, { key, at: Date.now() });
    return key;
  };
  const projectLog: ProjectLogFn = (level, message, data) => {
    app.log[level]({ project: data }, message);
  };
  const projectDb = (scope: ProjectDbScope) =>
    createProjectDb({ app, meta, manager, writes: () => recordWrites, files: fileReconciler }, scope);
  const hookRunner =
    projectCode === null
      ? null
      : createHookRunner({
          code: () => projectCode.current(),
          keyOf: projectKeyOf,
          db: ({ database, target, context }) =>
            projectDb({ database, raw: target.db, dialect: target.dialect, context }),
          log: projectLog,
          failures: projectCode.failures,
        });
  /*
   * ONE widget-data result cache for the process: the widget-data routes serve
   * from it, and every write path (`afterRecordWrite`, bulk, undo, public,
   * import) drops the written table from it — otherwise a refetch right after
   * a write is answered from the 30 s cache and the new row stays invisible.
   */
  const widgetDataCache = new WidgetDataCache();
  app.decorate('widgetDataCache', widgetDataCache);
  // Made further down, once the queue exists; the write service asks it only when a write arrives.
  const automationsMatcher: { current?: { watchesChange(connectionId: string, tableId: string): Promise<boolean>; hears(connectionId: string, tableId: string): Promise<boolean> } } = {};
  /*
   * WHAT IS INSTALLED, FOR A SAVE. One instance a process: read again only
   * when an install, an attach, a switch, a table record or a schema read
   * moved (here or in another process). A table's posting asks it, from
   * memory, whether its add-on is there for it; the ledger runtime adds the
   * code that plans the rows.
   */
  const addOnInstalls = keepAddOnInstalls(meta, async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null);
  // The forms add-ons' published forms, as strangers are served them (the forms door) and as the host editor lists them.
  /*
   * A package that declares forms serves them only when vouched for, by the
   * same sources the deciding code needs (a bundled pin, the catalogue's
   * bytes, a developer's key outside production): a hand-uploaded package
   * serves nothing. Its tree is hashed once a minute at most.
   */
  const vouchedForms = new Map<string, { at: number; vouched: boolean }>();
  // The same judgement for a package that declares a live chat (`forms/vouched.ts`), kept the same minute.
  const doorVouched = async (pkg: { key: string; version: string }): Promise<boolean> => {
    const id = `${pkg.key}@${pkg.version}`;
    const kept = vouchedForms.get(id);
    if (kept !== undefined && Date.now() - kept.at < 60_000) return kept.vouched;
    const vouched = await formsPackageVouched(addOnStore, meta, pkg);
    vouchedForms.set(id, { at: Date.now(), vouched });
    return vouched;
  };
  const formsCatalog = createFormsCatalog({
    meta,
    installs: () => addOnInstalls.fresh(),
    data: (connectionId) => manager.data(connectionId),
    vouched: doorVouched,
  });
  // The landing pages add-ons' published pages, as strangers are served them (the pages door), vouched for as forms are.
  const landingCatalog = createLandingCatalog({
    meta,
    installs: () => addOnInstalls.fresh(),
    data: (connectionId) => manager.data(connectionId),
    vouched: doorVouched,
  });
  // A form's `landing` ending: its page looked up as the form is served, under the same vouch as a door (`landing/ending.ts`).
  const landingEndings = createLandingEndings({ meta, installs: () => addOnInstalls.fresh(), data: (connectionId) => manager.data(connectionId), vouched: doorVouched });
  /*
   * Files strangers send (a form's file question): taken by the forms door,
   * attached by the answer that names them, removed with it. The owner is
   * told, once an hour, when the store is full or one address sent its day's.
   */
  // The owner's malware scanner, when one is set up in Settings → Storage: strangers' files are handed to it (`files/clamav.ts`).
  const fileScanner = createClamavScanner({
    meta,
    checkHost: (host) => checkSmtpHost(host),
    manageGrant: PERMISSIONS.storageManage,
    allowed: () => app.trialPolicy.allows('fileScanner').allowed,
    strictNetwork: manager.networkPolicy === 'strict',
    hub: { publish: (channel, event, payload) => app.realtime.publish(channel, event, payload as never) },
    logger: app.log,
  });
  const publicUploads = createPublicUploads({
    meta,
    storage,
    scanner: fileScanner,
    secret: env.ADMINIUM_SECRET,
    tell: (trip, values, at) => tellUploadsRefused({ meta, hub: { publish: (channel, event, payload) => app.realtime.publish(channel, event, payload as never) } }, trip, values, at),
    log: app.log,
  });
  /*
   * What the law protects most: health answers and proofs. Swept before the
   * first request is answered (a restored backup may hold what was due since
   * it was made), and every hour.
   */
  const specialRows = { meta, manager, storage, installs: () => addOnInstalls.fresh(), log: app.log };
  const proofRows = createProofRows(specialRows);
  /** What is kept apart about a person, by their rows: counted for a preview and a download, taken by an erasure. */
  const specialErasure: SpecialErasure = {
    count: async (rows) => (await specialHeldOf(specialRows, rows)).reduce((sum, one) => sum + one.count, 0),
    erase: async (rows) => Object.values(await eraseSpecialOf(specialRows, rows)).reduce((sum, n) => sum + n, 0),
  };
  app.decorate('proofRows', proofRows);
  const sweepSpecial = async (): Promise<void> => {
    // A public demo's own rows are everybody's starting point, and no request asks for this: nothing here is written.
    if (opts.demo !== undefined) return;
    // Nearly every server keeps no special table: one small question, and nothing more is read.
    if (!(await anySpecial(meta))) return;
    const answers = await sweepHealth({ ...specialRows, contact: (connectionId, appKey) => appContact(meta, manager, appKey, connectionId) });
    const proofs = await proofRows.sweep();
    await forgetOlderCopies(specialRows);
    const abandoned = await emptyAbandoned(specialRows);
    if (Object.keys(answers).length > 0 || proofs > 0 || abandoned > 0) app.log.info({ answers, proofs, abandoned }, 'special rows sweep');
  };
  app.addHook('onReady', async () => {
    const pass = sweepSpecial().catch((error: unknown) => app.log.error({ err: error }, 'special rows: the pass at start failed; it runs again within the hour'));
    // A database that does not answer holds nobody's answers out either: the server starts, and the pass goes on beside it.
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([pass, new Promise<void>((resolve) => (timer = setTimeout(resolve, SPECIAL_SWEEP_AT_START_MS)))]);
    clearTimeout(timer);
  });
  const formsFiles = createFormsFiles({ uploads: publicUploads, installs: () => addOnInstalls.fresh(), data: (connectionId) => manager.data(connectionId), log: app.log });
  // A guest's file for an app's file column: held for the public write that names it, then that row's own.
  const columnUploads = createColumnUploads({ meta, data: (connectionId) => manager.data(connectionId), viewFor: (connectionId) => publicViews.viewFor(connectionId), log: app.log });
  app.decorate('formsFiles', formsFiles);
  // The status page a private link opens (`status/`): its page, the staff's link, and the links of a deleted row.
  // Read when a page is opened, once payments are composed further down.
  const statusMoney: { owed?: StatusReadDeps['owed'] } = {};
  const statusReads: StatusReadDeps = { meta, viewFor: (connectionId, locale) => factsViewFor(meta, connectionId, locale), data: (connectionId) => manager.data(connectionId), owed: async (live, rowKey) => (await statusMoney.owed?.(live, rowKey)) ?? null };
  // …and those about somebody who is erased.
  const statusErasure = createStatusErasure(statusReads);
  app.decorate('statusLinks', {
    endForKey: async (connectionId: string, tableName: string, rowKey: string) => {
      try {
        await statusLinksRepo(meta).endForRow(connectionId, tableName, rowKey);
      } catch (error) {
        app.log.warn({ err: error, connectionId, tableName }, 'a row that was deleted or made anew kept a status link');
      }
    },
  });
  // Somebody erased or deleted has no PIN at a shared tablet any more.
  const pinReads = { meta, viewFor: (connectionId: string, locale?: string) => factsViewFor(meta, connectionId, locale), data: (connectionId: string) => manager.data(connectionId) };
  const pinGone = createPinGone({ ...pinReads, warn: (error, connectionId) => app.log.warn({ err: error, connectionId }, 'somebody who is gone may have kept a PIN') });
  app.decorate('pinRows', pinGone);
  app.decorate('shippingRows', {
    onRowDeleted: async (connectionId: string, tableName: string, rowKey: string) => {
      try {
        await retireDeletedRow({ meta, storage }, connectionId, tableName, rowKey, Date.now());
      } catch (error) {
        app.log.warn({ err: error, connectionId, tableName }, 'a deleted row kept its shipping labels');
      }
    },
  });
  // Who hears what an add-on's rows say (`answers/`): made with the jobs below, asked by the ledgers.
  const answerWatch: { current: ReturnType<typeof createAnswerWatch> | null } = { current: null };
  /** Works out what waits in a ledger for a save that needs it first; known once the catch-up is set up, below. */
  const settleWatch: { current: NonNullable<LedgerRuntime['settle']> | null } = { current: null };
  const ledgers = createLedgerRuntime({
    settle: async (view, ledger, options) => (await settleWatch.current?.(view, ledger, options)) ?? 0,
    installs: () => addOnInstalls.current(),
    refresh: () => addOnInstalls.fresh(),
    decider: (addOnKey) => deciderFor(addOnRuntime, addOnKey, 'rows'),
    adjustDecider: (addOnKey) => deciderFor(addOnRuntime, addOnKey, 'adjust'),
    checkDecider: (addOnKey) => deciderFor(addOnRuntime, addOnKey, 'check'),
    // The install the save's database uses: its status is its own, never another copy's.
    versionNow: (addOnKey, connectionId) => addOnStateOn(meta, addOnKey, connectionId),
    watches: async (connectionId, tableId) => (await outboxProducers.hears(connectionId, tableId)) || (await automationsMatcher.current?.hears(connectionId, tableId)) === true || (await answerWatch.current?.watches(connectionId, tableId)) === true,
    // A save an add-on's plan failed, or a table of it that cannot be written: one row an operator can act on. Which check failed is told here alone.
    refused: async (event) => {
      const kind = event.actor?.kind;
      await auditRepo(meta).append({
        actorKind: kind === 'user' || kind === 'api-key' || kind === 'automation' ? kind : 'system',
        actorId: event.actor?.id ?? null,
        actorLabel: event.actor?.label ?? 'System',
        category: 'data',
        action: 'ledger.refused',
        connectionId: event.connectionId,
        changes: { after: { table: event.table, reason: event.reason, cause: event.cause ?? null, detail: event.detail ?? null, ledger: event.ledger ?? null, posting: event.posting ?? null, ledgerTable: event.ledgerTable ?? null } },
      });
    },
  });
  // What a posting did, told after its save: from every door, through the one place that knows who listens.
  app.decorate('ledgerPostings', (input: PostingsTold) => announcePostings(app, { ...input, watches: (connectionId, tableId) => ledgers.watches(connectionId, tableId), manager, meta, kept: (connectionId) => keptRows?.kept(connectionId) ?? Promise.resolve() }));
  // What a save kept without its add-on's answer, asked for again by Adminium itself (made below, with the jobs).
  let keptRows: CatchUpWatch | null = null;
  // A customer's key is made under this server's secret: said once, before any write service is built.
  installCustomerKey(env.ADMINIUM_SECRET);
  // Consent on the write side, made once the consent log is (below); a write before then tells nothing.
  let peopleConsent: PeopleConsent | null = null;
  // Roles that follow the app's data: brought in line whenever a table naming them is written.
  const accountRoles = createAccountRoleWatch({ meta, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId), log: app.log });
  // The leave rules: their mail goes through the outbox made below, so it is reached when a save runs.
  const leaveRuntime = createLeaveRuntime({
    meta,
    isSamplePerson: async (db, connectionId, people, employeeId) => {
      const key = people.primaryKey[0]!;
      const whole = ['integer', 'bigint'].includes(people.columns.get(key)?.logicalType ?? '');
      return (await ledgersListing(meta, db, connectionId, people, { [key]: whole ? Number(employeeId) : employeeId })).length > 0;
    },
    samplePeople: async (db, connectionId, people) => {
      const key = people.primaryKey[0]!;
      const whole = ['integer', 'bigint'].includes(people.columns.get(key)?.logicalType ?? '');
      const keys = await sampleKeysOf(meta, db, connectionId, people);
      return (employeeId) => keys.size > 0 && keys.has(sampleKeyOf(people, { [key]: whole ? Number(employeeId) : employeeId }) ?? '');
    },
    invalidate: (connectionId, tableId) => invalidateWidgetData(app, connectionId, tableId),
    // A leave run posts on its own transaction, and adds the totals up the way a save does.
    settleOn: (db, dialect) => (starts) => settleChain(db, dialect, starts, NO_CURRENCY, { cap: 'strict' }),
    // What a run changes of the requests goes to the add-on that hears of leave, by the person who runs it.
    handOver: async ({ target, by, locks, run }) => {
      const user = await usersRepo(meta).findById(by);
      const actor = { kind: 'user' as const, id: by, label: user?.name ?? user?.email ?? by };
      return recordWrites.handOver({
        target,
        context: { origin: 'leave', hops: 0, actor, request: null },
        locks,
        run: (db, touched) => run(db, { changing: (id) => touched.changing({ id }), removing: (id) => touched.removing({ id }) }),
        announce: (postings) => tellPostings(app, { connectionId: target.connectionId, view: target.view, postings, origin: 'action', actor }),
      });
    },
    // A leaver's access ends through the app's people door, reading their row on the run's own transaction.
    leaverAccess: (db, input) => leaverAccess({ meta, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId) }, db, input),
    // The weekly note's "Open the queue": the app's staff side on its own host, as the outbox's links.
    staffHostFor: async (appKey) => {
      const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
      return Object.entries(settings.domains).find(([, target]) => target.appKey === appKey && target.side === 'staff' && target.instance === undefined)?.[0];
    },
    // A notice's mail, in the save's own transaction.
    queueIn: (db, input) => (app.outbox as unknown as Required<Pick<typeof outboxProducers, 'queueKindIn'>>).queueKindIn(db, input),
    // Whether an expiry notice reached its person: the relay's stamp on its outbox row, read live (the stop list is made below).
    proof: { secret: env.ADMINIUM_SECRET, consent: { stop: { has: (address) => consent.stop.has(address) } } },
    ...(opts.leaveClock === undefined ? {} : { now: opts.leaveClock }),
  });
  // A record class marked `bundle`: each person's closed years past their period, deleted whole by the leave engine.
  const leaveBundle = (input: LeaveBundleInput) => sweepLeaveBundles({ meta, viewFor: (connectionId) => factsViewFor(meta, connectionId), data: (connectionId) => manager.data(connectionId) as never, appKeyOf: (connectionId, tableId) => appKeyOfTable(meta, connectionId, tableId), releases: async (connectionId, tableId) => (await app.outbox.releasing?.(connectionId, tableId)) ?? [], isSample: (target, rule, employeeId) => leaveRuntime.isSample(target, rule, employeeId), log: app.log }, input);
  // A person's leave feed: their own leave and their reports', read again on every fetch.
  const leaveFeed = createLeaveFeed({ meta, secret: env.ADMINIUM_SECRET, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId), leave: () => leaveRuntime, now: () => leaveRuntime.clock() });
  app.decorate('leavePeople', createLeavePeopleWatch({ runtime: leaveRuntime, viewFor: (connectionId) => factsViewFor(meta, connectionId), data: (connectionId) => manager.data(connectionId) as never, warn: (fields, message) => app.log.warn(fields, message) }));
  const recordWrites = createWriteService({
    ledgers,
    leave: () => leaveRuntime,
    // An app's outbox table takes only the moves a person may make: a sent message is never queued again.
    // …and a save that switches found people on before they could be told, or ticks "may be e-mailed" on one, is refused (`leads/guard.ts`).
    // …and an order's legal texts are a version of its own install's, kept once (`legal/order-version.ts`).
    // …and a desk's shared saved replies, and another person's own, are the desk's macros right's (`desk/macros-guard.ts`).
    // …and a customer rates a request once, when it is done (`desk/rating-guard.ts`).
    hooks: () =>
      withDeskRatingGuard(
        withDeskMacrosGuard(
          withLegalVersions(
            withLeadsGuard(withOutboxMoves(hookRunner ?? NO_RECORD_HOOKS, { meta, outboxes: () => outboxProducers.all() }), {
              meta,
              manager,
              secret: env.ADMINIUM_SECRET,
              reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
              // Asked on every create and update (each line of an import): the stamp is read at most once a second.
              installs: () => addOnInstalls.recent(),
            }),
            { meta, onAssumed: (fields) => app.log.info(fields, 'an order sent no legal texts version: the newest was taken and marked as assumed') },
          ),
          { meta },
        ),
      ),
    // A figure an app announces, moved by a save of rows under it (a course's completion as its lessons are done):
    // a change of that row, said to be nobody's, once the save has committed — as a posting's moved figures are (`ledgers/announce.ts`).
    // The rows that follow a changed row (a show's tickets): lists and figures of them are read anew, said once a table.
    followersMoved: ({ connectionId, view, tables }) => publishTablesMoved(app, { connectionId, tables: view === undefined ? [] : tables.map((table) => view.table(table)) }),
    settled: ({ connectionId, moves, context }) => tellSettledMoves(app, { manager, connectionId, moves, context }),
    // A row a course's gate is held by: made, and its read columns moved, by a person only with the enrol right (`crud/holds-source-door.ts`).
    // Who a course is held for (the enrol right), and a guardian link's proofs (Adminium's doors and the office alone).
    holdsSourceDoor: bothDoors(createHoldsSourceDoor({ meta, manifests: appManifests }), createGuardianLinkGuard({ meta, manifests: appManifests })),
    // A sign-in address changed: the guardian links' proofs made from the old one go, for every writer (`crud/guardian-address.ts`).
    addressProofs: createGuardianAddressWatch({ meta, manifests: appManifests }),
    // A running number counts in the meta store; a venue's clock is its connection's.
    ...writeStores(meta),
    // A consent column changed by a write, or a public tick, told to the consent log in the same write (made below, with the log).
    // …and a change to who a role follows, told after the consent log: it never fails the save.
    people: {
      ...writeStores(meta).people!,
      written: async (write) => {
        if (peopleConsent !== null) await peopleConsent.written(write);
        await accountRoles.written(write);
      },
      textBoxesOn: (target) => (peopleConsent === null ? Promise.resolve(false) : peopleConsent.hasTextBoxes(target)),
      // A public tick that asks for confirmation: held always, or by the business's country (made below, with the log).
      holdsTick: (connectionId, tick) => (peopleConsent === null ? Promise.resolve(true) : peopleConsent.holdsTick(connectionId, tick)),
    },
    // An update of a table an app's email watches for a change reads the row first.
    // …and so does one of a table a rule watches for one column's change ("status became paid").
    watched: async (connectionId, tableId) =>
      (await outboxProducers.watches(connectionId, tableId)) || (await automationsMatcher.current?.watchesChange(connectionId, tableId)) === true || (await accountRoles.watches(connectionId, tableId)),
    // What the connection's role may write, whichever door the write came through.
    rights: async (connectionId, tableId) => privilegesOf(await manager.tablePrivilegesById(connectionId), tableId),
    // A message never stops the row it is about from being removed, where the app writes to people about removals.
    // …and an answer's files never stop the answer: they lose the link and go after it (`forms/files.ts`).
    releases: async (connectionId, tableId) => [...(await outboxProducers.releasing(connectionId, tableId)), ...(await formsFiles.releasing(connectionId, tableId))],
    // A forms add-on's answers and their files are written by Adminium alone: staff read and delete them, never write them.
    // …and a chat add-on's conversations, messages and choices: staff act through the chat's own routes (`routes/chat`).
    // …and an add-on's people found and its fields' sources: the engine writes them as a person is kept, told and erased (`leads/`).
    // …and those chat and found people tables are not a person's to delete either (a forms answer is): only the keeping sweeps and an erasure remove them.
    // A landing pages add-on's pages: a page goes live, or its published copy is written, only whole, unmarked and at an address no other page holds.
    // What is installed is read once per write for all of them (`crud/add-on-write-judges.ts`).
    ...addOnWriteJudges(addOnInstalls),
    // A quiz students have taken keeps its published copy, its kind and its row (`quizzes/keys.ts`).
    quizForms: quizFormsJudge(meta, () => addOnInstalls.fresh()),
    // A person's move back or to cancelled on an order with a paid label is asked about first (`shipping/order-guard.ts`).
    paidLabelMove: paidLabelJudge(meta, appManifests),
    // A file column names only a file its writer uploaded and no record holds; a picture, one cleaned as it came in.
    // A page's file column too, when a person saves it: what it newly names is an upload of theirs.
    files: createFileColumnJudge({
      meta,
      bytesOf: storedBytes(storage),
      pageColumns: async (connectionId, table) => new Set((await columnBlocks.forTable(connectionId, table)).byColumn.keys()),
      publicBases: () => destinationResolver.publicBases(),
      // A film on the video service, by the record and column it was uploaded for.
      videoOf: (id) => videoRepo(meta).findById(id),
    }),
  });
  /*
   * AN APP'S EMAILS. The producers queue rows in an installed app's outbox
   * table from its writes and, once a minute, for its reminders. Decorated
   * here, before any route, because every write reaches them through
   * `emitRecordEvent`.
   */
  /** Whether an app takes payments online now: made with the payments further down, read by the outbox here. */
  let publicPayOf: PublicPay | null = null;
  const outboxProducers = createOutboxProducers({
    meta,
    manager,
    // A mail queued only while the app takes payments online for its row (or only while it does not), as its customers are told.
    paymentsOn: async (connectionId, appKey, table, rehearsing) => {
      if (publicPayOf === null) return false;
      return rehearsing ? publicPayOf.hasPayableOn(connectionId, appKey, table) : publicPayOf.takesPaymentsFor(connectionId, appKey, table);
    },
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    writes: recordWrites,
    logger: app.log,
    announce: (connectionId, table, row, action = 'create') => {
      publishChildWrite(app, { connectionId, table, action, pk: Object.fromEntries(table.primaryKey.map((c) => [c, row[c]])), row });
    },
    // A row was queued: send it now rather than at the next minute's sweep.
    onQueued: (appKey) => {
      void jobs.enqueue({ kind: OUTBOX_SEND_JOB_KIND, payload: { app: appKey }, dedupeKey: `${OUTBOX_SEND_JOB_KIND}:${appKey}` }).catch((error: unknown) => {
        app.log.warn({ err: error, appKey }, 'the app email send job could not be queued; the sweep will send it');
      });
    },
    // The outbox was held for longer than a save waits: its message is queued by itself, half a minute on.
    askAgain: (payload) => jobs.enqueue({ kind: OUTBOX_AGAIN_JOB_KIND, payload, runAt: Date.now() + 30_000, maxAttempts: 20 }),
  });
  outboxesChanged = () => {
    outboxProducers.reset();
  };
  // The data routes' own deletes (a bulk delete, a child row, an undo) let go of an answer's files the same way.
  app.decorate('outbox', { ...outboxProducers, releasing: async (connectionId: string, tableId: string) => [...(await outboxProducers.releasing(connectionId, tableId)), ...(await formsFiles.releasing(connectionId, tableId))] });
  // An app's settings switches, shared by the public routes that ask them and every write that changes them.
  const publicSwitches = createSwitches(async (connectionId) => (await manager.data(connectionId)).db);
  app.decorate('publicSwitches', publicSwitches);
  /*
   * A signed-in person's address changed through any write that announces
   * itself: their sessions end, their open sign-in links are taken back and
   * the old address is told. The views are read when an event arrives, by
   * which time they exist.
   */
  app.decorate(
    'publicIdentities',
    createIdentityEmailWatch({ meta, manager, moveHeld: async (connectionId, view, from, to) => moveHeldToAddress({ meta, db: (await manager.data(connectionId)).db, keyOf: installedCustomerKey, log: app.log }, connectionId, view, from, to), views: { viewFor: (connectionId) => publicViews.viewFor(connectionId) }, addressSecret: addressKey(env.ADMINIUM_SECRET), logger: app.log }),
  );
  let signInLinkMinter: ReturnType<typeof createSignInLinkMinter> | undefined;
  // A record's live pay link, for printed invoices and reminders; found once the payment parts exist (below).
  let documentPayLink: ((entity: RecordRef) => Promise<string | null>) | null = null;
  // The same link with the moment it stops opening, for a printed document's "Works until …".
  let printedPayLink: ((entity: RecordRef) => Promise<PayLinkWithExpiry | null>) | null = null;
  // Marketing mail's checks, signature and carry: one for every send path (the outbox, the campaigns, a rule's e-mail step).
  const marketingMail = createMarketingMail({
    meta,
    secret: env.ADMINIUM_SECRET,
    reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
    ...(opts.marketingSeams ?? {}),
  });
  /**
   * The facts the mail door's rule reads (`email/door-reach.ts`): its pages
   * open on them, and every confirmation mail whose button leads to one goes
   * on them too (`forms/mail.ts` `confirmMailBlocked`). So do a status page
   * and whoever gives its link away.
   */
  const mailDoorFacts: MailDoorReachFacts = { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY };
  let textSendPath: TextSendPath | null = null;
  const outboxSender = createOutboxSender({
    keepsMail: opts.demo !== undefined,
    meta,
    manager,
    reach: mailDoorFacts,
    userMail: () => app.trialPolicy.allows('userMail').allowed,
    marketing: marketingMail,
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    writes: recordWrites,
    live: () => outboxProducers.live(),
    timesRight: (box, now) => outboxProducers.timesRight(box, now),
    logger: app.log,
    // A mail that holds only what its reader may read is read through the app's own customer key.
    customerKeyOf: (appKey, connectionId) => customerKeyOf(appKey, connectionId),
    // The app's guest side on its own host, when the operator mapped one.
    hostFor: async (appKey) => {
      const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
      return customerHostIn(settings.domains, appKey);
    },
    // The app's staff side on its own host, for a notice's link to the desk.
    staffHostFor: async (appKey) => {
      const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
      return Object.entries(settings.domains).find(([, target]) => target.appKey === appKey && target.side === 'staff' && target.instance === undefined)?.[0];
    },
    // An invoice's reminder carries the link to pay it (the payment parts are made further down).
    payLinkFor: async (entity) => (documentPayLink === null ? null : documentPayLink(entity)),
    // A rehearsal's mail carries a test link instead, for a row of that rehearsal alone.
    rehearsalPayLinkFor: async (entity, appKey, by) => (publicPayOf === null ? null : publicPayOf.rehearsalMailLink(entity, appKey, by)),
    // The change a sent message makes reaches the rules, the other producers and every screen.
    emit: (event) => emitRecordEvent(app, event),
    // So do the rows its move moved too.
    announceEffects: (input) => announceEffects(app, input),
    // A template's `attach`: the sender draws (or reuses) the document through the same pipeline as every door.
    documents: () => documents,
    // `{{signInLink}}`: a one-use link for the recipient's own identity row, minted at send time.
    // Made at the first send: the public views it reads are composed further down.
    signInLinks: {
      mint: (input) =>
        (signInLinkMinter ??= createSignInLinkMinter({ meta, manager, views: publicViews, crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET), addressSecret: addressKey(env.ADMINIUM_SECRET) })).mint(input),
    },
    announce: (connectionId, table, row) => {
      publishChildWrite(app, { connectionId, table, action: 'update', pk: Object.fromEntries(table.primaryKey.map((c) => [c, row[c]])), row });
    },
    secret: env.ADMINIUM_SECRET,
    // A found person's tell mail: the engine's sentences, its sealed Object link, and their row marked told (`leads/tell.ts`).
    tell: createTellMail({ meta, secret: env.ADMINIUM_SECRET }),
    // …and no other message reaches them until it has gone (one on a database whose found people cannot be read waits).
    untold: (address, on) => untoldBy({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address, { on }),
    // Text kinds: read when one goes, because the send path is composed further down.
    texts: () => textSendPath,
  });
  app.decorate('outboxSender', outboxSender);
  const projectActions =
    projectCode === null
      ? null
      : createActionRunner({ app, meta, manager, code: () => projectCode.current(), db: projectDb, log: projectLog });
  if (projectCode !== null) {
    app.addHook('onReady', async () => {
      projectCode.start();
    });
    app.addHook('onClose', async () => {
      projectCode.close();
    });
  }
  const projectClient = project === null ? null : createProjectClientHost({ meta, runtime: projectCode });
  if (projectClient !== null) app.decorate('projectClient', projectClient);

  // The add-on package store: a sibling of
  // `files/` under the same data dir, so downloaded packages survive an image
  // upgrade on the named volume the way exports and backups already do.
  //
  // Two things happen at boot and neither touches the network. Orphaned temp
  // directories from an unpack that was interrupted (SIGKILL mid-write, a full
  // disk) are pruned, because an atomic-rename staging scheme leaks exactly
  // that on a hard stop. Then the image's bundled set is seeded
  // copy-if-absent, with every hash re-verified on the way in — which is what
  // makes an air-gapped install able to browse and install with no registry at
  // all. Both are best-effort: a data dir that cannot be written is a real
  // problem, but it is not a reason to refuse to start a server whose other
  // features do not need one.
  /*
   * First read of the installed-app registry. AWAITED, not fire-and-forget: a
   * request that arrives before it resolves would see an empty registry and get
   * a 404 for an app that is installed — a boot-time race that would reproduce
   * once in a hundred restarts and read as an install bug.
   */
  try {
    const serving = await installedApps.refresh();
    if (serving.length > 0) {
      app.log.info({ surfaces: serving.length }, 'serving installed app surfaces');
    }
  } catch (error) {
    app.log.warn({ err: error }, 'could not read installed apps; none will be served');
  }

  /*
   * The bundled app set, staged into the store before anything asks for it.
   * Best-effort in the same way the add-on seed below is: a missing directory
   * is the normal case for a from-source run, and a corrupt entry costs its own
   * package rather than the boot.
   *
   * Kept, not voided: the missing-package report at the end of this function
   * waits for it.
   */
  const appSeed = appStore
    .pruneTemp()
    .then(async (pruned) => {
      if (pruned > 0) app.log.info({ pruned }, 'pruned orphaned app staging directories');
      const seed = await seedBundledPackages(
        appStore,
        resolve(BUNDLED_APPS_DIR),
        (m, d) => app.log.warn(d, m),
        'app',
      );
      if (seed.seeded.length > 0) {
        app.log.info({ seeded: seed.seeded }, 'seeded bundled apps');
        /*
         * The registry was read above, BEFORE this seed. On an empty data
         * directory — every redeploy on a host with no persistent disk — an
         * installed app the seed has just put back would otherwise stay
         * unserved until the next install or uninstall.
         */
        try {
          await installedApps.refresh();
        } catch (error) {
          app.log.warn({ err: error }, 'could not read installed apps; none will be served');
        }
      }
      if (seed.failed.length > 0) app.log.warn({ failed: seed.failed }, 'bundled apps failed to seed');
    })
    .catch((error: unknown) => {
      app.log.warn({ err: error }, 'could not seed bundled apps');
    });

  const addOnStore = createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR });
  /*
   * The templates list (`templates/catalog.ts`): the one place a `template-`
   * key resolves, read live at every remix. Constructing it makes no call:
   * every method checks the sites switch, `ADMINIUM_NETWORK_FEATURES` and
   * `templates.catalogEnabled` before a URL exists.
   */
  const templateCatalog = createTemplateCatalog({
    meta,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    store: addOnStore,
    // A staging or local catalog where the operator moved it: what it lists is not credited as reviewed by Adminium.
    endpoint: env.ADMINIUM_TEMPLATES_CATALOG_URL,
    downloadBase: env.ADMINIUM_TEMPLATES_DOWNLOAD_URL?.replace(/\/$/, ''),
    reviewedList: env.ADMINIUM_TEMPLATES_CATALOG_URL === undefined,
    // The launch templates that came with this build: they stand in for the list while it can't be read.
    bundled: opts.bundledTemplates ?? createBundledTemplates({ dir: BUNDLED_TEMPLATES_DIR }),
  });
  // Where a remix reads a catalog template (always the live list), and the templates a site can start from in the
  // server's language (the kept list while young): a test hands in its own of either.
  const resolveCatalogTemplate = opts.resolveCatalogTemplate ?? templateCatalog.resolveCatalogTemplate;
  const listCatalogTemplates =
    opts.listCatalogTemplates ?? createTemplateListing({ catalog: templateCatalog, locale: async () => (await settingsRepo(meta).get('locale.default')) ?? null });
  // What the assistant is told of add-ons: installed here, in this server's store, and in the
  // catalogue as it was last read (never the network, and nothing of the catalogue while its
  // switch is off). The same list the Designer reads, a line an add-on.
  const assistantAddOns = async (): Promise<AssistantAddOn[]> =>
    (
      await addOnLines({
        meta,
        credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
        store: addOnStore,
        catalogEnabled: async () => env.ADMINIUM_NETWORK_FEATURES && (await settingsRepo(meta).get(CATALOG_ENABLED_SETTING)) === true,
      })
    ).map((line) => ({ key: line.key, name: line.name, line: line.line, state: line.state }));
  /*
   * The host's own add-ons (`ADMINIUM_OPERATOR_ADD_ONS`, `add-ons/operator.ts`): seeded and installed
   * after the bundled set, never in its place; null when the host names no folder. The add-on routes
   * read its filenames to refuse an uninstall of one.
   */
  const operatorAddOnsFolder = operatorAddOnsDir(env.ADMINIUM_OPERATOR_ADD_ONS);
  /*
   * What installs an operator add-on that keeps no tables but installs on a database (its roles, say):
   * the app install core and the add-on schema target, handed over once the routes below have made them.
   */
  let onADatabaseReady: (deps: Pick<AddOnInstallerDeps, 'core' | 'schemaTarget'>) => void = () => undefined;
  const onADatabase = new Promise<Pick<AddOnInstallerDeps, 'core' | 'schemaTarget'>>((settle) => {
    onADatabaseReady = settle;
  });
  /*
   * Kept, not voided: the boot-time runtime build waits for it (see
   * `rebuildAddOnRuntime` below), and so does the missing-package report.
   */
  const addOnSeed = addOnStore
    .pruneTemp()
    .then(async (pruned) => {
      if (pruned > 0) app.log.info({ pruned }, 'pruned orphaned add-on staging directories');
      const seed = await seedBundledPackages(
        addOnStore,
        resolve(BUNDLED_ADD_ONS_DIR),
        (m, d) => app.log.warn(d, m),
        'add-on',
        (pkg) => recordDeciderTrust(meta, pkg),
      );
      if (seed.seeded.length > 0) app.log.info({ seeded: seed.seeded }, 'seeded bundled add-ons');
      if (seed.failed.length > 0) app.log.error({ failed: seed.failed }, 'bundled add-ons failed to seed');

      /*
       * THE INVOICE SURFACE'S UPGRADE PATH.
       *
       * It was built into the dashboard through 0.2.11 and is an add-on's page
       * now. A workspace that authored documents keeps its rows either way, so
       * the upgrade installs the bundled add-on for those workspaces and leaves
       * every other one alone. Runs after the seed because it installs what the
       * seed just put on disk; wrapped, because an instance that cannot adopt
       * must still boot.
       */
      try {
        const outcome = await adoptInvoicesAddOn({
          meta,
          store: addOnStore,
          crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
          countDocuments: async () => {
            const row = await meta.db
              .selectFrom('adminium_invoice_documents')
              .select((eb) => eb.fn.countAll<number>().as('count'))
              .executeTakeFirst();
            return Number(row?.count ?? 0);
          },
        });
        if (outcome.adopted) {
          app.log.info(
            { addOn: 'invoices', version: outcome.version },
            'installed the invoices add-on on this server: its documents were authored before the surface moved out of the dashboard',
          );
        }
      } catch (err: unknown) {
        app.log.warn({ err }, 'could not adopt the invoices add-on; install it from Admin');
      }

      /*
       * THE OPERATOR'S OWN ADD-ONS: installed, or brought to the newest version their folder
       * carries, on every boot. Each one's failure is its own log line; the boot goes on.
       */
      if (operatorAddOnsFolder !== null) {
        try {
          const kept = await keepOperatorAddOns({
            meta,
            store: addOnStore,
            credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
            dir: operatorAddOnsFolder,
            log: (level, message, data) => app.log[level](data ?? {}, message),
            onADatabase: () => onADatabase,
          });
          if (kept.failed.length > 0) app.log.error({ failed: kept.failed }, 'operator add-ons failed to seed');
        } catch (err: unknown) {
          app.log.error({ err }, 'could not keep the operator’s add-ons');
        }
      }
    })
    .catch((err: unknown) => {
      app.log.warn({ err }, 'add-on store could not be prepared');
    });

  /*
   * THE LIVE ADD-ON RUNTIME, HELD.
   *
   * `runtime.ts` has always claimed a rebuild on install; the build below was
   * the only one, and its result was not kept anywhere — so nothing could read
   * it "rebuild whole after each of the three routes" had nowhere to put the
   * new state. This holder is that place. It starts null, which is correct
   * rather than a gap: the build is fire-and-forget at boot, and a render that
   * arrives before it finishes gets `provider-missing` — a SKIP with a reason,
   * not a failure.
   */
  let addOnRuntime: AddOnRuntimeState | null = null;

  /**
   * Rebuild the add-on runtime WHOLE.
   *
   * Called at boot and again after every install, upgrade, enable/disable and
   * uninstall. Whole and never patched: a partially-updated provider map is
   * worse than a stale one, because a stale one is at least consistent with
   * itself. The declaration is here, above every caller, because the boot path
   * and the routes must run the SAME function — two rebuild implementations
   * would be two chances to forget a step.
   */
  let rebuildAddOnRuntime: () => Promise<void> = () => Promise.resolve();
  // What installs an add-on "like an app": the app install service, once it exists.
  let installCore: InstallCore | null = null;

  /*
   * The document pipeline. Assembled ONCE and handed to both entry points —
   * the queued job below and the automation step further down — so "the same
   * profile produces the same document however it was asked for" is one
   * object rather than two that agree today.
   */
  const documents = createDocumentPipeline({
    meta,
    manager,
    storage,
    runtime: () => addOnRuntime,
    payLinkFor: async (entity) => (printedPayLink === null ? null : printedPayLink(entity)),
    // Step 8's delivery reports here. The outcome is on the register row
    // either way — this is for whoever is watching the queue.
    logger: app.log,
    // A person a source found is told first: no drawn document is e-mailed to them before (`leads/people.ts`).
    untold: (address) => untoldAddress({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address),
    hub: { publish: (channel, event, payload) => app.realtime.publish(channel, event, payload as never) },
  });

  const jobs = await registerJobsAndRealtime(app, {
    meta,
    documents,
    // `ADMINIUM_SCHEDULER=off`: neither the schedules nor the queue run, so a copy started once to check it
    // runs nothing that is due (it would run again on the original).
    startScheduler: env.ADMINIUM_SCHEDULER,
    startWorker: env.ADMINIUM_SCHEDULER,
    ...(opts.demo === undefined ? {} : { demo: opts.demo.background }),
    resolveUser: (req) => req.user ?? null,
    // Registers the export-run / import-run / report-run handlers on the shared
    // registry — the same instances the exports/imports routes receive below.
    dataIo: { manager, storage, storageCrypto, writes: recordWrites, widgetCache: widgetDataCache, outbox: outboxProducers, imported: async (connectionId: string) => app.hasDecorator('timetableRows') ? app.timetableRows.ask(connectionId) : undefined },
    // The realtime hub authorizes a SUBSCRIBED USER, not a request, so it cannot
    // reuse `request.can()` (which caches per request and needs a principal on
    // one). It goes through the same resolver + the same decision function the
    // route guards use — `resolvePermissionSet` → `permissionSetAllows`, including
    // the super-admin bypass — so a channel can never grant what a route denies.
    can: async (user, permission) =>
      permissionSetAllows(
        // `label` is only ever read for audit `actor_label`; a channel
        // subscription writes no audit entry, so the id is the whole principal.
        await resolvePermissionSet(meta, { kind: 'user', id: user.id, label: user.id }),
        permission,
      ),
    // Claims the `email.send` kind (jobs/email-send.ts). Registered
    // unconditionally: whether mail actually goes out is decided by the
    // `email.smtp` SETTING at enqueue time, not by boot configuration.
    // A message an app's outbox row asked for that fails for good turns the row `failed`.
    // A campaign to a table's people reads the table as its sender at every batch (`email/audience-table.ts`).
    email: {
      secret: env.ADMINIUM_SECRET,
      storage,
      // A desk's reply is told on its message, and its ticket opened again; every other row is the outbox's.
      onGiveUp: async (report, error) => {
        const { event, reason } = deskDeliveryOfError(error);
        if (!(await deskMail.reported(report, event, reason, Date.now()))) await outboxSender.markUndelivered(report, error);
      },
      onAccepted: async (report, at) => {
        if (!(await deskMail.reported(report, 'accepted', 'relay', at))) await outboxSender.markRelayAccepted(report, at);
      },
      marketing: marketingMail,
      campaignSeams: tableAudienceSeams({ meta, manager, consent: marketingMail.consent }),
      // A campaign skips a found person who has not been told yet.
      untold: (address) => untoldAddress({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address),
    },
    ...(llm === null ? {} : { llm: { resolve: llm.resolve } }),
    // The assistant's turn runner. The GUARDED resolver, not the enrichment
    // job's: it re-checks the stored base URL against the outbound guard at the
    // moment it dials, so a metadata address planted in settings is refused
    // rather than fetched.
    ...(llm === null
      ? {}
      : {
          assistant: {
            manager,
            // A board Milo changed: open screens refetch it, as after a person's own edit.
            onBoardChanged: (connectionId: string | null) => {
              columnBlocks.clear();
              if (!app.hasDecorator('realtime')) return;
              void pagesRepo(meta)
                .configVersion()
                .then((configVersion) => app.realtime.publish('config-changed', 'config-changed', { connectionId, configVersion }))
                .catch(() => undefined);
            },
            // The saved connection, else the model the environment selects; the address is checked at the dial.
            // The same connection as a runner, for Anthropic's own tool calls (the job decides when).
            resolveRunner: async () => {
              const chosen = await aiConnections.default();
              if (chosen === null) throw new ProviderNotConfiguredError();
              return aiConnections.runner(chosen.connection.id, chosen.model ?? '');
            },
            resolveClient: async () => {
              const chosen = await aiConnections.default();
              if (chosen === null) throw new ProviderNotConfiguredError();
              return aiConnections.client(chosen.connection.id, chosen.model);
            },
            // The same resolver + decision function the route guards use, for
            // a user rather than a request — a turn runs long after its
            // request is gone.
            can: async (userId: string | null, permission: string) =>
              userId === null
                ? false
                : permissionSetAllows(
                    await resolvePermissionSet(meta, { kind: 'user', id: userId, label: userId }),
                    permission,
                  ),
            addOns: assistantAddOns,
            installs: () => addOnInstalls.fresh(),
          },
        }),
  });

  // The `introspect` job kind: without this, POST
  // /connections/:id/introspect silently falls back to its synchronous
  // dev/test path (30s request-thread budget) in every deployment and the
  // wizard's job-polling branch never runs.
  registerIntrospectJob(jobs.registry, { manager, meta });
  // A schema an earlier version misread is read again, once the server runs: a save goes by the kept one.
  app.addHook('onReady', async () => {
    try {
      const asked = await readMisreadAgain({ meta, manager, enqueue: (job) => jobs.enqueue(job) });
      if (asked.length > 0) app.log.info({ connections: asked }, 'the kept schema was misread by an earlier version; reading it again');
    } catch (error) {
      app.log.warn({ err: error }, 'the kept schemas could not be looked through; trying again at the next start');
    }
  });

  /*
   * THE RULE ENGINE.
   *
   * Decorated BEFORE the data routes are registered, because
   * `crud/after-record-write.ts` guards on `hasDecorator('automations')` and a
   * write that reached the seam before this point would be dispatched to
   * nothing. Two croner names tick every minute alongside the scheduled-report
   * poll, jittered apart so three schedules do not land on the same second.
   */
  const automations = createAutomations({
    meta,
    manager,
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
    log: app.log,
  });
  decorateAutomations(app, automations);
  automationsMatcher.current = automations.matcher;
  // A document mapping writes a rule of its own; the matcher hears of it here.
  onMappingRulesChanged(meta, () => automations.matcher.onRulesChanged());
  // A rule's summary, one job a person: read as that person when it is sent, at the hour they chose.
  registerDigestSendHandler(jobs.registry, { meta, manager, secret: env.ADMINIUM_SECRET });
  // The `company.fill` step's way to a lead source add-on's free registers: the runtime, the keys and the switches as they stand when it runs.
  const companyFillDeps = (): CompanyFillDeps => ({ call: { manifests: appManifests, runtime: () => addOnRuntime, policy: policyOf(app) }, networkFeatures: () => env.ADMINIUM_NETWORK_FEATURES });
  registerAutomationRunHandler(jobs.registry, {
    meta,
    manager,
    app,
    writes: recordWrites,
    // A step an add-on gives is read from the add-on as it is installed when the run walks.
    steps: stepLookupOf(() => addOnInstalls.fresh()),
    secret: env.ADMINIUM_SECRET,
    storage,
    // The `document.render` step's way to the pipeline. Without it a
    // rule with that step refuses with a sentence rather than throwing from
    // inside the renderer.
    documents,
    leadSources: companyFillDeps,
    // A function, because the SMS wiring is built after this handler is registered.
    texts: () => sms.texts ?? undefined,
    // A condition step that asks an add-on's words reads them as the staff's and the public pages' do.
    ledgers,
    hub: jobs.hub,
    marketing: marketingMail,
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
  });
  jobs.scheduler.registerSchedule(
    AUTOMATION_WATCH_SCHEDULE_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      const tick = await pollWatchedTables({
        meta,
        manager,
        enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
        countRelated: automations.countRelated,
        log: app.log,
      });
      if (tick.runsStarted > 0) app.log.info(tick, 'automation watch tick');
    },
    { jitterMs: AUTOMATION_WATCH_JITTER_MS },
  );
  // What an issued row's one original is made of is kept by the save that issues it, and made right after.
  const dues = { meta, manager, pipeline: documents, enqueue: (input: EnqueueJobInput) => jobs.enqueue(input) };
  registerOriginalsHandler(jobs.registry, dues);
  manager.watchCommits(createDuesWatch(dues));
  jobs.scheduler.registerSchedule(ORIGINALS_SCHEDULE_NAME, AUTOMATION_POLL_CRON, async () => void (await enqueueDues(dues)), { jitterMs: AUTOMATION_WATCH_JITTER_MS });
  // Of its own, not a schedule: a server that runs no schedules issues rows all the same. A public demo's store is nobody's to put back.
  if (opts.demo === undefined) {
    let endBeats: (() => void) | undefined;
    app.addHook('onReady', async () => {
      endBeats = await startBeats(meta, (error) => app.log.warn({ err: error }, 'that a server runs could not be written down'));
    });
    app.addHook('onClose', async () => endBeats?.());
  }
  registerOutboxSendHandler(jobs.registry, outboxSender);
  registerOutboxAgainHandler(jobs.registry, outboxProducers);
  jobs.scheduler.registerSchedule(
    OUTBOX_SWEEP_SCHEDULE_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      const settled = await outboxSender.sweep();
      if (settled > 0) app.log.info({ settled }, 'app emails sent');
    },
    { jitterMs: AUTOMATION_WATCH_JITTER_MS },
  );
  jobs.scheduler.registerSchedule(
    OUTBOX_SCAN_SCHEDULE_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      const queued = await outboxProducers.scan();
      if (queued > 0) app.log.info({ queued }, 'app reminders queued');
    },
    { jitterMs: AUTOMATION_WATCH_JITTER_MS },
  );
  // The moves an app's states make by themselves once a moment has passed: one job per connection a minute.
  const timedMoves = {
    meta,
    manager,
    app,
    writes: recordWrites,
    log: app.log,
    ledgers,
    // A hold let go by the clock is told as any posting is.
    released: (input: Pick<PostingsTold, 'connectionId' | 'view'> & { postings: NonNullable<PostingsTold['postings']> }) =>
      tellPostings(app, { connectionId: input.connectionId, view: input.view, postings: input.postings, origin: 'automation', actor: { id: null, label: 'Timed move', kind: 'system' } }),
  };
  registerTimedMovesHandler(jobs.registry, timedMoves);
  jobs.scheduler.registerSchedule(
    TIMED_MOVES_SCHEDULE_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      await enqueueTimedMoves({ ...timedMoves, enqueue: (input: EnqueueJobInput) => jobs.enqueue(input) });
    },
    { jitterMs: TIMED_MOVES_JITTER_MS },
  );
  // Rows kept without their add-on's answer: worked out once there is one, in order.
  const catchUp: CatchUpDeps = {
    meta,
    manager,
    app,
    ledgers,
    writes: recordWrites,
    log: app.log,
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    leftToThem: ({ connectionId, addOn, rows }) => tellRowsLeft({ meta, secret: env.ADMINIUM_SECRET, hub: jobs.hub, logger: app.log }, { name: ledgers.manifestOf(connectionId, addOn)?.name ?? addOn, rows }),
    cannotAsk: ({ connectionId, addOn, ...about }) => tellRuleStops({ meta, secret: env.ADMINIUM_SECRET, hub: jobs.hub, logger: app.log }, { name: ledgers.manifestOf(connectionId, addOn)?.name ?? addOn, ...about }),
  };
  registerCatchUpHandler(jobs.registry, catchUp);
  const catchUpWatch = createCatchUpWatch({ ...catchUp, enqueue: (input) => jobs.enqueue(input) });
  keptRows = catchUpWatch;
  settleWatch.current = async (view, ledger, options) => {
    const waiting = await settleFirst(catchUp, view, ledger, options);
    if (waiting > 0) await catchUpWatch.kept(view.connectionId);
    return waiting;
  };
  jobs.scheduler.registerSchedule(CATCH_UP_SCHEDULE, AUTOMATION_POLL_CRON, async () => void (await catchUpWatch.tick()), { jitterMs: CATCH_UP_JITTER_MS });
  // The dated rows of a weekly timetable: asked for by what is written, and looked for once a minute, one job per connection at a time.
  const timetables = { meta, manager, app, writes: recordWrites, log: app.log, viewFor: (connectionId: string) => publicViews.viewFor(connectionId) };
  registerTimetableHandler(jobs.registry, timetables);
  // An index on each link a total goes over: after an app's tables changed, and once a night.
  registerTotalLinksHandler(jobs.registry, { meta, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId), enqueue: (job) => jobs.enqueue(job), log: app.log });
  jobs.scheduler.registerSchedule(
    TOTAL_LINKS_SCHEDULE,
    TOTAL_LINKS_CRON,
    async () => {
      for (const connection of await manager.connections.list()) if (!connection.disabled) await jobs.enqueue(totalLinksJob(connection.id));
    },
    { jitterMs: 60_000 },
  );
  app.decorate('timetableRows', createTimetableWatch({ meta, manager, viewFor: timetables.viewFor, enqueue: (input) => jobs.enqueue(input), warn: (fields, message) => app.log.warn(fields, message) }));
  jobs.scheduler.registerSchedule(
    TIMETABLE_SCHEDULE_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      await enqueueTimetables({ ...timetables, enqueue: (input: EnqueueJobInput) => jobs.enqueue(input) });
    },
    { jitterMs: TIMETABLE_JITTER_MS },
  );
  // A child who came of age: the guardian links that reach them are asked about again, once an hour.
  const ofAge = { meta, manager, manifests: appManifests, app, writes: recordWrites, log: app.log, viewFor: (connectionId: string) => publicViews.viewFor(connectionId) };
  registerOfAgeHandler(jobs.registry, ofAge);
  jobs.scheduler.registerSchedule(OF_AGE_SCHEDULE_NAME, OF_AGE_CRON, async () => {
    await enqueueOfAge(ofAge, (input: EnqueueJobInput) => jobs.enqueue(input));
  });
  // Payments: the job that records a payment exactly once, and the
  // pickup that queues it again for any attempt a dead job left behind.
  const paymentSources = createPayableSources({ meta, manager });
  // Answers given on a status page: written like every record, told once saved.
  const statusAnswers: AnswerDeps = { meta, sources: paymentSources, writes: () => recordWrites, app };
  const statusDoorKey = answerKey(env.ADMINIUM_SECRET);
  const statusCaps = createFormCaps(meta, capKey(env.ADMINIUM_SECRET));
  // A shared tablet people use with a PIN (`pin/`): its door at `/x/pin`, and what the leads of a place do.
  const pinDoor = createPinDoor({ ...pinReads, sources: paymentSources, writes: () => recordWrites, app, secret: env.ADMINIUM_SECRET, keys: createPinKeys(env.ADMINIUM_SECRET), hub: jobs.hub, logger: app.log });
  // A held press being written is written before the databases close.
  app.addHook('onClose', () => pinDoor.idle());
  // How an install's own settings are read live for its business name: the pay page and the payment mails read it alike.
  const installIdentity = { dataFor: async (connectionId: string) => (await manager.data(connectionId)).db };
  // A coming-soon page names the business as its install's own settings do (`surfaces/coming-soon.ts`).
  if (app.hasDecorator('comingSoon')) app.comingSoon.attach(installIdentity);
  // Consent and the do-not-email list: one door for the mail door, the send
  // ledger, the erasure and the staff routes alike.
  const consentTables = consentTableSource({ meta, manager });
  const consent = createConsentService({ meta, secret: env.ADMINIUM_SECRET, tables: consentTables });
  // …and the declared columns that mirror it: a write told to the log, a log event written into the column.
  // Text messages: the provider account, text consent and the inbound door. Built whether or not an account is
  // connected, and silent until one is: no provider call, no required setting, and the sweep queues nothing.
  // A body past 256 KiB (a mail) is a sealed file in the one file store, on whatever destination is the default.
  const inboundEvents = createInboundWiring({ meta, secret: env.ADMINIUM_SECRET, files: inboundFilesOn(storage) });
  const sms = createSmsWiring({
    meta,
    secret: env.ADMINIUM_SECRET,
    inbound: inboundEvents,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    desktop: env.ADMINIUM_RUNTIME === 'desktop',
    trustProxy: env.ADMINIUM_TRUST_PROXY,
    operator: () => app.trialPolicy.allows('smsProviders'),
    ...(opts.demo === undefined ? {} : { keep: opts.demo.outbox.texts }),
    log: app.log,
    // A text yes counts for the app it was given to: the app a row's table belongs to.
    appOfRow: appOfRow(meta),
    // Conversations: who an answer is from, the business's clock and language, and the `texts` realtime notice.
    conversations: textConversationDeps({ meta, manager, hub: jobs.hub }),
  });
  // Marketing texts: their consent and double opt-in, the audience, runs through the one send path (`sms/marketing/`).
  // Mail that comes in: a channel of the inbound core, silent until a mailbox or a service joins it as a source.
  const mailIn = createMailInboundChannel({ reach: () => mailDoorReach(meta, mailDoorFacts) });
  inboundEvents.addChannel(mailIn);
  // …read in a worker thread of its own: trust, the scrub of our own tokens, the trimmed reply, delivery reports.
  // Nothing acts on a reading until the desk joins it (`mailReader.joinHandler`, below); until then mail waits.
  const mailReader = createMailReader({
    trustRule: (source, account) => mailIn.trustRule(source, account),
    scrubScope: () => mailScrubScope(meta, () => mailIn.ownAddresses()),
  });
  mailIn.joinReader((event) => mailReader.read(event));
  // The files that come with a mail: kept as they arrive for the app that acts on the mail to take, gone with the
  // mail when none does, and served only once a row has them: a checked picture shown, anything else a download.
  const mailFiles = createMailFiles({
    meta,
    storage,
    scanner: fileScanner,
    rowNaming: rowNamingFile({ data: (connectionId) => manager.data(connectionId), viewFor: (connectionId) => publicViews.viewFor(connectionId) }),
    log: app.log,
  });
  const mailInErasure = createMailErasure(inboundEvents.core, mailFiles);
  // Every desk an app keeps, on every connection: what a mailbox or the Resend account may name as the reader of its mail.
  const deskReaders = async (): Promise<{ key: string; name: string }[]> => {
    const out: { key: string; name: string }[] = [];
    for (const connection of await manager.connections.list()) {
      const view = await factsViewFor(meta, connection.id).catch(() => null);
      for (const table of view?.model.tables ?? []) {
        if (table.desk !== undefined) out.push({ key: deskReaderKey(connection.id, table.id), name: `${connection.name} · ${table.label ?? table.name}` });
      }
    }
    return out;
  };
  // The mailboxes this server reads, joined to the mail channel as its `imap`, `graph` and `gmail` sources: read once a minute, from the moment each was connected.
  const mailboxes = createMailboxWiring({
    meta,
    secret: env.ADMINIUM_SECRET,
    channel: mailIn,
    policy: () => {
      const answer = app.trialPolicy.allows('mailboxes');
      return { allowed: answer.allowed, reason: answer.reason === 'hosted-mode' ? 'hosted-mode' : answer.allowed ? null : 'trial-mode' };
    },
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    manageGrant: PERMISSIONS.settingsManage,
    hub: jobs.hub,
    logger: app.log,
    publicOrigin: () => storedPublicOrigin(meta),
    readers: deskReaders,
    ...(opts.mailboxSeams ?? {}),
  });
  // Mail going out through a Microsoft or Google sign-in, when Settings → Email says so.
  configureMailSignIn(meta, () => mailboxes.sendGrant.sender());

  // The Resend account, joined to the mail channel as its `resend` source: read on the channel's minute, and at once when
  // its signed webhook says mail arrived. Off with network features, as every provider is.
  const resend = createResendWiring({
    meta,
    secret: env.ADMINIUM_SECRET,
    channel: mailIn,
    policy: () => {
      const answer = app.trialPolicy.allows('mailboxes');
      return { allowed: answer.allowed, reason: answer.reason === 'hosted-mode' ? 'hosted-mode' : answer.allowed ? null : 'trial-mode' };
    },
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    manageGrant: PERMISSIONS.settingsManage,
    wake: () => inboundEvents.enqueueCatchUp(MAIL_INBOUND_CHANNEL, (input) => jobs.enqueue(input)),
    readers: opts.mailboxSeams?.readers ?? deskReaders,
    hub: jobs.hub,
    logger: app.log,
    ...(opts.resendSeams ?? {}),
  });

  // The staff verbs join a reply's delivery (its clocks, its later state) once they are built just below.
  let deskStaffJoined: DeskStaff | null = null;
  // A received mail, at the desk that reads its mailbox: its thread, what it may do there, and what a reply's fate does to its ticket.
  const deskMail = createDeskMailWiring({
    changed: () => deskStaffJoined?.changed ?? null,
    meta,
    secret: env.ADMINIUM_SECRET,
    manager,
    viewFor: (connectionId) => factsViewFor(meta, connectionId),
    mailboxes: mailboxes.store,
    resend: resend.store,
    addressSecret: addressKey(env.ADMINIUM_SECRET),
    ownAddresses: () => mailIn.ownAddresses(),
    earlierWaiting: (eventId) => inboundEvents.core.earlierWaiting(eventId),
    hub: jobs.hub,
    logger: app.log,
  });
  mailReader.joinHandler(deskMail.handler);
  // The desk's own writer of what comes in: a mail's ticket, its route and its person. Each change is announced as a
  // row's own write is (live screens, the desk's rules, the audit), by the desk itself.
  const deskActor = { kind: 'system' as const, id: null, label: 'Support desk' };
  const announceDesk = async ({ target, action, before, after }: DeskTicketChange): Promise<void> => {
    const pk = { id: after['id'] as string | number };
    await afterRecordWrite(app, {
      request: null,
      actor: deskActor,
      meta,
      connectionId: target.connectionId,
      table: target.tickets,
      action,
      entity: { connectionId: target.connectionId, table: target.tickets.id, pk, label: pkLabel(target.tickets, pk) },
      before,
      after,
      // As a timed move is: a write Adminium made, which the desk's rules hear as one.
      origin: 'automation',
    });
  };
  // A desk message mailed (a reply, an acknowledgement), and the verbs a person works a ticket with.
  const deskSend = createDeskMailSend({
    meta,
    secret: env.ADMINIUM_SECRET,
    keys: deskMail.keys,
    delivery: () => deskMail.delivery,
    mailboxOf: (key) => deskMail.mailboxOf(key),
    // Where a ticket mail's personal link goes: the app's customer host.
    hostFor: async (appKey) => customerHostIn((app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read()).domains, appKey),
    logger: app.log,
  });
  const deskStaff = createDeskStaff({ meta, keys: deskMail.keys, mail: deskSend, ownAddress: (address) => deskMail.ownAddress(address), log: app.log });
  deskStaffJoined = deskStaff;
  // What the desk tells its staff by itself: a ticket assigned, a target at risk, the week's note.
  const deskNotices = createDeskNotices({ meta, hub: jobs.hub, logger: app.log });
  deskStaff.joinAssigned((input) => deskNotices.assigned(input));
  // A change the desk made by itself (the intake, the customer side, a chat): announced, and its new assignee told.
  const announceDeskHeard = async (change: DeskTicketChange): Promise<void> => {
    await announceDesk(change);
    await deskNotices.heard(change);
  };
  // Spam and the senders always let through, and a ticket's Cc's as staff set them.
  const deskSpam = createDeskSpam({ keys: deskMail.keys });
  const deskCc = createDeskCc({ keys: deskMail.keys, ownAddress: (address) => deskMail.ownAddress(address) });
  const deskMacros = createDeskMacros(deskStaff, Date.now, () => deskSpam);
  // A merge, its undo, a split and a follow-up: rows moved between tickets, each ticket's links made again after.
  // …and the chats linked to a merged ticket follow it (joined below, once the live chat's store is made).
  let deskMergeChats: DeskMergeChats | null = null;
  const deskMerge = createDeskMerge({ meta, links: deskMail.links, chats: () => deskMergeChats, log: app.log });
  const deskHeld = createDeskHeld({ meta, keys: deskMail.keys, intake: () => deskIntake, spam: () => deskSpam, files: mailFiles, hub: jobs.hub, logger: app.log });
  // What the desk changes with nobody's request (a reply's delivery, the close sweep), announced as the desk itself.
  deskStaff.joinAnnounce(({ target, before, after, verb }) => announceDesk({ target, action: 'update', before, after, verb }));
  const deskIntake = createDeskIntake({
    acknowledge: () => (input) => deskStaff.acknowledge(input),
    held: () => deskHeld.notice,
    meta,
    addressKey: (address) => deskMail.keys.addressKey(address),
    files: mailFiles,
    // A customer's files from the web form or the portal, judged as a mail's are (`desk/web-files.ts`).
    webFiles: createDeskWebFiles({ meta, log: app.log }),
    log: app.log,
    announce: announceDeskHeard,
  });
  deskMail.joinIntake(deskIntake);
  // The two mails a desk sends a customer by itself (a guest's confirm, a new personal link), through the desk's own sender.
  const deskCustomerMail = createDeskCustomerMail({
    meta,
    secret: env.ADMINIUM_SECRET,
    logger: app.log,
    hostFor: async (appKey) => {
      const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
      return customerHostIn(settings.domains, appKey);
    },
  });
  deskMail.joinLinkMail(deskCustomerMail.link);
  // The customer's side of every desk: their requests in the portal, the web form, and the help centre's search.
  const deskCustomers = createDeskCustomerDoor({
    meta,
    // A trusted request's digest, under the server's own key.
    digestKey: trustedDigestKey(env.ADMINIUM_SECRET),
    intake: deskIntake,
    links: deskMail.links,
    ownAddress: (address) => deskMail.ownAddress(address),
    mailReady: (target) => deskCustomerMail.ready(target),
    announce: announceDeskHeard,
    log: app.log,
  });
  deskCustomers.joinConfirmMail(deskCustomerMail.confirm);
  // "Ask them to confirm": staff send that same mail to an address nothing has proved (a chat's, a mail's From).
  const deskConfirmAsk = createDeskConfirmAsk({ meta, links: deskMail.links, mail: { ready: (target) => deskCustomerMail.ready(target), confirm: deskCustomerMail.confirm }, log: app.log });
  const deskHelp = createDeskHelp({ meta });
  // An erased person's tickets: their links end for good.
  const deskEraseLinks = createDeskEraseLinks({ viewFor: (connectionId) => factsViewFor(meta, connectionId), target: (readerKey) => deskMail.target(readerKey), links: deskMail.links });
  // An erased person's tickets, addresses and held mail on every desk in scope; the mail a connected mailbox keeps is said to stay.
  // A person's support requests in their download, and the notes a person may hold back from it.
  const deskExport = createDeskExport({ meta, viewFor: (connectionId) => factsViewFor(meta, connectionId), target: (readerKey) => deskMail.target(readerKey), keys: deskMail.keys, storage });
  const deskErasure = createDeskErasure({
    meta,
    viewFor: (connectionId) => factsViewFor(meta, connectionId),
    target: (readerKey) => deskMail.target(readerKey),
    keys: deskMail.keys,
    mailConnected: async () => (await mailIn.hasSource?.()) ?? false,
    erasedName: () => erasedNameOf(meta),
    marker: () => removedAtRequestOf(meta),
  });
  // The guests' requests nobody confirmed in time closed, on every desk, a quarter of an hour at a time: a timed move
  // cannot do it, since only the desk writes a ticket.
  jobs.registry.registerJobHandler(
    DESK_UNCONFIRMED_JOB,
    z.object({}).strict(),
    async () => {
      let closed = 0;
      for (const reader of await deskReaders()) {
        const target = await deskMail.target(reader.key);
        if (target !== null) closed += await deskIntake.closeUnconfirmed(target, Date.now());
      }
      return { closed };
    },
    { internal: true },
  );
  jobs.scheduler.registerSchedule(DESK_UNCONFIRMED_JOB, '*/15 * * * *', () => jobs.enqueue({ kind: DESK_UNCONFIRMED_JOB, payload: {}, dedupeKey: DESK_UNCONFIRMED_JOB, maxAttempts: 1 }), { jitterMs: 30_000 });
  // The help centre's missed searches nobody made again in ninety days, removed, once a day on every desk.
  jobs.registry.registerJobHandler(
    DESK_HELP_MISSES_JOB,
    z.object({}).strict(),
    async () => {
      let swept = 0;
      for (const reader of await deskReaders()) {
        const target = await deskMail.target(reader.key);
        if (target !== null) swept += await deskHelp.sweep(target);
      }
      return { swept };
    },
    { internal: true },
  );
  jobs.scheduler.registerSchedule(DESK_HELP_MISSES_JOB, '40 3 * * *', () => jobs.enqueue({ kind: DESK_HELP_MISSES_JOB, payload: {}, dedupeKey: DESK_HELP_MISSES_JOB, maxAttempts: 1 }), { jitterMs: 300_000 });
  // Solved requests closed after the desk's days, and replies left queued handed over again: the desk's own sweeps.
  jobs.registry.registerJobHandler(
    DESK_CLOSE_JOB,
    z.object({}).strict(),
    async () => {
      let closed = 0;
      for (const reader of await deskReaders()) {
        const target = await deskMail.target(reader.key);
        if (target !== null) closed += await deskStaff.closeSolved({ ...target, key: reader.key }, Date.now());
      }
      return { closed };
    },
    { internal: true },
  );
  jobs.scheduler.registerSchedule(DESK_CLOSE_JOB, '*/15 * * * *', () => jobs.enqueue({ kind: DESK_CLOSE_JOB, payload: {}, dedupeKey: DESK_CLOSE_JOB, maxAttempts: 1 }), { jitterMs: 30_000 });
  jobs.registry.registerJobHandler(
    DESK_SEND_SWEEP_JOB,
    z.object({}).strict(),
    async () => {
      let handed = 0;
      for (const reader of await deskReaders()) {
        const target = await deskMail.target(reader.key);
        if (target !== null) handed += await deskStaff.sweepQueued({ ...target, key: reader.key }, Date.now());
      }
      return { handed };
    },
    { internal: true },
  );
  jobs.scheduler.registerSchedule(DESK_SEND_SWEEP_JOB, '*/5 * * * *', () => jobs.enqueue({ kind: DESK_SEND_SWEEP_JOB, payload: {}, dedupeKey: DESK_SEND_SWEEP_JOB, maxAttempts: 1 }), { jitterMs: 30_000 });
  // "Did we help?" a day after a solve, the targets at risk, and the week's note: each desk in turn, one failing stopping none.
  const everyDesk = (kind: string, run: (target: DeskPlace, at: number) => Promise<number>) =>
    jobs.registry.registerJobHandler(
      kind,
      z.object({}).strict(),
      async () => {
        let done = 0;
        for (const reader of await deskReaders()) {
          try {
            const target = await deskMail.target(reader.key);
            if (target !== null) done += await run({ ...target, key: reader.key }, Date.now());
          } catch (error) {
            app.log.warn({ err: error, desk: reader.key, kind }, 'desk: a sweep of one desk failed');
          }
        }
        return { done };
      },
      { internal: true },
    );
  everyDesk(DESK_SURVEY_JOB, (target, at) => deskStaff.askSurveys(target, at));
  jobs.scheduler.registerSchedule(DESK_SURVEY_JOB, '20 * * * *', () => jobs.enqueue({ kind: DESK_SURVEY_JOB, payload: {}, dedupeKey: DESK_SURVEY_JOB, maxAttempts: 1 }), { jitterMs: 60_000 });
  everyDesk(DESK_AT_RISK_JOB, (target, at) => deskNotices.atRisk(target, at));
  jobs.scheduler.registerSchedule(DESK_AT_RISK_JOB, DESK_AT_RISK_CRON, () => jobs.enqueue({ kind: DESK_AT_RISK_JOB, payload: {}, dedupeKey: DESK_AT_RISK_JOB, maxAttempts: 1 }), { jitterMs: 20_000 });
  // Once an hour, so the hour that holds a desk's Monday start of business runs it once.
  everyDesk(DESK_WEEK_JOB, (target, at) => deskNotices.week(target, at));
  jobs.scheduler.registerSchedule(DESK_WEEK_JOB, DESK_WEEK_CRON, () => jobs.enqueue({ kind: DESK_WEEK_JOB, payload: {}, dedupeKey: DESK_WEEK_JOB, maxAttempts: 1 }), { jitterMs: 60_000 });
  // A person who leaves hands their open tickets back to their team, on every desk.
  app.decorate('deskHandBack', async (userId: string, at: number) => {
    for (const reader of await deskReaders()) {
      const target = await deskMail.target(reader.key);
      if (target === null) continue;
      await deskIntake.handBack(target, userId, at).catch((error: unknown) => app.log.warn({ err: error, desk: reader.key }, 'a leaving person’s tickets could not be handed back'));
    }
  });
  const textMarketing = createTextMarketing({
    meta,
    secret: env.ADMINIUM_SECRET,
    manager,
    consent: sms.consent,
    store: sms.marketing,
    sms: sms.service,
    texts: () => sms.texts,
    replyReach: () => sms.channel.replyReach(),
    policy: app.trialPolicy,
    country: sms.defaultCountry,
    // The same settings the send path reads: the console's own setting comes with its page.
    sendPolicy: async () => null,
    phoneKeys: textPhoneKeys(meta, env.ADMINIUM_SECRET),
    enqueue: (job) => jobs.enqueue(job),
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    // The mail door's do-not-email list: a confirmation mail never goes to an address on it.
    mailStopped: (address) => consent.stop.has(address),
    reach: mailDoorFacts,
    logger: app.log,
  });
  textMarketing.registerJobs(jobs.registry);
  const rowApp = appOfRow(meta);
  const tableBoxes = createConsentTicks(meta);
  /*
   * A PUBLIC TICK HELD FOR ITS CONFIRMATION (double opt-in): kept, mailed by a
   * short job, confirmed on the mail door's `/m/s/` page; the click's columns
   * are announced as changes of their rows, so an app's outbox and rules hear them.
   */
  const tickConfirm = createTickConfirm({
    meta,
    secret: env.ADMINIUM_SECRET,
    consent,
    tables: consentTables,
    enqueue: (job) => jobs.enqueue(job),
    reach: mailDoorFacts,
    logger: app.log,
    announce: async ({ connectionId, table, before, after }) => {
      const pk = Object.fromEntries(table.primaryKey.map((column) => [column, after[column]]));
      invalidateWidgetData(app, connectionId, table.id);
      publishPublicWrite(app.hasDecorator('realtime') ? app.realtime : null, { connectionId, table, action: 'update', pk, row: after });
      await emitRecordEvent(app, { connectionId, table, action: 'update', entity: { connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before, after, origin: 'public' });
    },
  });
  tickConfirm.registerJobs(jobs.registry);
  peopleConsent = createPeopleConsent({
    meta,
    consent,
    tables: consentTables,
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    log: app.log,
    // A public form's own box for texts: its yes is kept apart from any yes to mail.
    textConsent: sms.consent,
    textCountry: () => sms.readingCountry(),
    textMarketingYes: (person) => textMarketing.afterFormYes(person),
    // A tick an entry asks to be confirmed: kept, and its mail asked for.
    askToConfirm: (tick) => tickConfirm.ask(tick),
    textAppOf: rowApp,
    // A staff change of a box's column: the boxes the row's app declares on its table.
    textBoxesOn: async (target) => {
      const app = await rowApp({ connectionId: target.connectionId, table: target.tableId, key: '' });
      return app === null ? [] : tableBoxes.textBoxesOn({ connectionId: target.connectionId, app, view: target.view, tableId: target.tableId });
    },
  });
  const consentMirror = peopleConsent;
  inboundEvents.registerJobs(jobs.registry);
  // The send path: an outbox text kind goes prepare, queue, then the sealed `sms.send` job. Never in the ended-trial list.
  textSendPath = createTextSendPath({
    sms: sms.service,
    consent: sms.consent,
    store: sms.deliveries,
    secret: env.ADMINIUM_SECRET,
    phoneKeys: textPhoneKeys(meta, env.ADMINIUM_SECRET),
    // Studio → Texts → Setup's limit and hours. A value that cannot be read is the defaults: 500 a day, 08:00 to 21:00, counted in UTC.
    policy: async () => {
      try {
        return await settingsRepo(meta).get('sms.sendPolicy');
      } catch {
        return null;
      }
    },
    repliesReachUs: async () => (await sms.channel.replyReach()).canReceiveStop,
    operatorAllows: () => opts.demo !== undefined || app.trialPolicy.allows('smsProviders').allowed,
    enqueue: (job) => jobs.enqueue(job),
    callbackUrl: async () => (await sms.channel.replyReach()).address,
    inboundWaiting: (e164) => sms.inbound.waitingFrom(textSubject(e164), SMS_STOP_EVENT_KINDS),
    // A marketing run's text asks its run; every other text its outbox row.
    stillWanted: (report, e164) => (textMarketing.owns(report) ? textMarketing.stillWanted(report, e164) : outboxSender.textStillWanted(report, e164)),
    onSettled: (report, delivery) => (textMarketing.owns(report) ? textMarketing.settled(report, delivery) : outboxSender.markText(report, delivery)),
  });
  registerSmsSendHandler(jobs.registry, textSendPath.handOver);
  sms.joinSendPath(textSendPath);
  // …and keeps conversations to their time: a message after a year, the "not read" marks after their month.
  jobs.registry.registerJobHandler(TEXT_SETTLE_JOB, z.object({}).passthrough(), async () => ({ ended: await textSendPath?.settleAbandoned(Date.now() - TEXT_SETTLE_AFTER_MS), conversations: await sms.threads.sweep() }), { internal: true });
  // A text whose worker died, a source row a failed telling never reached, an envelope a job could not blank.
  jobs.scheduler.registerSchedule(TEXT_SETTLE_SCHEDULE, TEXT_SETTLE_CRON, async () => sms.enqueueTextSettle((input) => jobs.enqueue(input)));
  // Without this a stored event whose job could not be queued is never processed, and a STOP lost while the server was up is never found.
  // …and each channel that asks its source more often has a schedule of its own (mail: once a minute, while a mailbox is connected).
  inboundEvents.registerSchedules((name, cron, run) => jobs.scheduler.registerSchedule(name, cron, run), (input) => jobs.enqueue(input));
  // What the provider took while this server was down. After start-up and never holding it up; a copy told to run nothing asks nothing.
  if (env.ADMINIUM_SCHEDULER) {
    app.addHook('onReady', async () => {
      void sms.catchUpAtBoot().catch(() => {
        app.log.warn('sms catch-up could not run at start');
      });
    });
  }
  // A person's data downloaded for them ("Download everything"): written by a job, deleted once its time is up.
  // "Download everything": their reviews among their data too.
  // An erasure cut short, or one that reached a desk: it goes on by itself a quarter of an hour later, silent, and audited.
  /** One erasure, for the engine's own callers, exactly as the privacy page runs it. */
  const engineErase = (): EraseDeps => ({
    meta,
    manager,
    consent,
    storage,
    secret: env.ADMINIUM_SECRET,
    signIns: (event) => app.publicIdentities.onRecordEvent(event),
    answerFiles: formsFiles.removeAnswerFiles,
    chatForget: (place, id) => chatStore.forget(place, id),
    reviewInstalls: () => addOnInstalls.fresh(),
    calendars: calendarSync,
    deskLinks: deskEraseLinks,
    statusLinks: statusErasure,
    pins: pinGone,
    desk: deskErasure,
    texts: sms.erasure,
    mailIn: mailInErasure,
    memberships: membershipErasure,
    special: specialErasure,
  });
  registerEraseAgainJob(jobs.registry, { meta, secret: env.ADMINIUM_SECRET, erase: (address, scope) => erasePerson(engineErase(), address, scope), goOn: (open) => goOn(engineErase(), open, true) });
  registerPrivacyExportHandler(jobs.registry, { meta, manager, consent, storage, secret: env.ADMINIUM_SECRET, reviewInstalls: () => addOnInstalls.fresh(), texts: sms.textExport, desk: deskExport, memberships: { exportOf: (address, apps, rows, who) => exportMemberships(membershipPrivacy, address, apps, rows, who) }, special: specialErasure });
  // Files strangers sent that no write took: gone once their time is up. First, a guest's file a write held and did
  // not adopt (the process stopped between): made its row's own where the row names it, let go where none does.
  jobs.scheduler.registerSchedule(PUBLIC_UPLOADS_SWEEP_NAME, PUBLIC_UPLOADS_SWEEP_CRON, async () => {
    const { adopted, released } = await columnUploads.recover();
    const { swept, dropped } = await publicUploads.sweep();
    if (swept > 0 || dropped > 0 || adopted > 0 || released > 0) app.log.info({ swept, dropped, adopted, released }, 'public uploads sweep');
    // The files mails brought, the same way: a hold a stopped write left, then those no app took once the mail's keep is over.
    try {
      const held = await mailFiles.recover();
      const done = await mailFiles.sweep();
      if (held.adopted > 0 || held.released > 0 || done.removed > 0 || done.gone > 0) app.log.info({ ...held, ...done }, 'mail files sweep');
    } catch (error) {
      app.log.warn({ err: error }, 'mail files sweep: not finished, tried again on the next run');
    }
  });
  // Strangers' files kept "not scanned" while the owner's scanner was down: sent to it once it answers, each once (`files/rescan.ts`).
  const fileRescan = createFileRescan({ meta, storage, scanner: fileScanner, manageGrant: PERMISSIONS.storageManage, hub: { publish: (channel, event, payload) => app.realtime.publish(channel, event, payload as never) }, logger: app.log });
  jobs.scheduler.registerSchedule(FILE_RESCAN_NAME, FILE_RESCAN_CRON, async () => {
    const run = await fileRescan.sweep();
    if (run.clean > 0 || run.found > 0 || run.passed > 0 || run.skipped > 0 || run.stopped) app.log.info(run, 'files rescan');
  }, { jitterMs: 60_000 });
  // Files nothing names any more: looked for once a week, and deleted only when a Super Admin says so (`files/left`).
  registerLeftFilesJobs(jobs.registry, { meta, manager, storage, projectRoot, dataDir: env.ADMINIUM_DATA_DIR, secret: env.ADMINIUM_SECRET });
  jobs.scheduler.registerSchedule(LEFT_FILES_SCHEDULE, LEFT_FILES_CRON, async () => void (await askForLook({ meta }, (job) => jobs.enqueue(job), Date.now())), { jitterMs: 600_000 });
  jobs.scheduler.registerSchedule(PRIVACY_EXPORTS_SWEEP_NAME, PRIVACY_EXPORTS_SWEEP_CRON, async () => {
    // A download of somebody on hold stays. If who that is cannot be read, none goes this run.
    let held: ReadonlySet<string>;
    try {
      held = await heldExportHashes({ meta, manager, secret: env.ADMINIUM_SECRET });
    } catch (error) {
      app.log.warn({ err: error }, 'privacy downloads sweep: held people could not be read, nothing deleted');
      return;
    }
    const swept = await sweepPrivacyExports(meta, storage, Date.now(), held.size === 0 ? undefined : (row) => held.has(row.address.hash));
    if (swept > 0) app.log.info({ swept }, 'privacy downloads sweep');
  });
  // Health answers and proofs past their time (`health/sweep.ts`, `special/proofs.ts`).
  jobs.scheduler.registerSchedule(SPECIAL_SWEEP_NAME, SPECIAL_SWEEP_CRON, sweepSpecial);
  // A label's file, 90 days after its last state. The booking and tracking number stay.
  jobs.scheduler.registerSchedule(SHIPPING_LABELS_SWEEP_NAME, SHIPPING_LABELS_SWEEP_CRON, async () => {
    const swept = await sweepLabelFiles({ meta, storage, now: Date.now, log: (message, fields) => app.log.warn(fields, message) });
    if (swept.deleted > 0 || swept.failed > 0 || swept.orphans > 0) app.log.info(swept, 'shipping: label files swept');
  }, { jitterMs: 60_000 });
  // Status links that ran out, and those of rows that went without a word.
  jobs.scheduler.registerSchedule(STATUS_LINKS_TIDY_NAME, STATUS_LINKS_TIDY_CRON, async () => {
    const gone = await tidyStatusLinks(statusReads, (error, connectionId) => app.log.warn({ err: error, connectionId }, 'status links: a database did not answer'));
    if (gone > 0) app.log.info({ gone }, 'status links tidied');
  }, { jitterMs: 60_000 });
  // A PIN door's notes past their fortnight, and the PINs of people who are gone.
  jobs.scheduler.registerSchedule(PIN_TIDY_NAME, PIN_TIDY_CRON, async () => {
    const gone = await tidyPinDoors(pinReads, (error, connectionId) => app.log.warn({ err: error, connectionId }, 'PIN doors: a database did not answer'));
    if (gone.notes > 0 || gone.people > 0) app.log.info(gone, 'PIN doors tidied');
  }, { jitterMs: 60_000 });
  // A forms add-on's answers past the time its settings keep them: deleted by the engine, the add-on runs no timer.
  jobs.scheduler.registerSchedule(FORM_ANSWERS_SWEEP_NAME, FORM_ANSWERS_SWEEP_CRON, async () => {
    const swept = await sweepFormAnswers({ meta, manager, answerFiles: formsFiles.removeAnswerFiles, log: app.log });
    if (Object.keys(swept).length > 0) app.log.info({ swept }, 'form answers sweep');
  });
  // An add-on's own rows past the time its table keeps them (`expire`): let go by the engine, their files to the bin,
  // and the messages about them letting go of them (a mailed design goes on its day all the same).
  jobs.scheduler.registerSchedule(ADD_ON_EXPIRE_SWEEP_NAME, ADD_ON_EXPIRE_SWEEP_CRON, async () => {
    const swept = await sweepExpiredRows({ meta, manager, files: fileReconciler, log: app.log, releases: (connectionId, tableId) => outboxProducers.releasing(connectionId, tableId) });
    if (Object.keys(swept).length > 0) app.log.info({ swept }, 'add-on expired rows sweep');
    // In the same daily run: a pack or card kept for someone who asked to be forgotten, once its value has ended.
    const emptied = await sweepKeptHolders({ meta, manager, log: app.log });
    if (Object.keys(emptied).length > 0) app.log.info({ emptied }, 'kept holders sweep');
    // And a membership kept for someone who asked to be forgotten, once it has ended (`memberships/privacy.ts`).
    const forgotten = await sweepForgottenMemberships(membershipPrivacy);
    if (forgotten > 0) app.log.info({ forgotten }, 'forgotten memberships sweep');
  });
  // A refund or a dispute on a membership period's charge: its membership settles again (`memberships/money.ts`).
  const periodMoneyHeard = async (attempt: PaymentAttempt, failing?: RefundFailing): Promise<unknown> => {
    // A refund that fails after all, of a purchase withdrawn from or an ended membership: what is missing again is looked at.
    if (failing !== undefined) return heardRefundFailed(attempt, failing);
    const enqueue = (job: EnqueueJobInput) => jobs.enqueue(job);
    await periodMoneyMoved({ meta, enqueue }, attempt);
    // Money owed back on it: what waited for a dispute is asked for once that is decided, and staff hear where it stands now.
    await disputeMoved({ meta, enqueue, notices: paymentNotices }, attempt.id).catch((err: unknown) => app.log.warn({ err, attemptId: attempt.id }, 'the payment watch looks at money owed on a disputed payment'));
    return undefined;
  };
  // A recorded live payment emails its receipt once, to the record's customer.
  // One receipt per payment: Adminium's, or the app's own where it really mails one (`payments/receipt-mail.ts`).
  const receiptMail = { meta, sources: paymentSources, outboxes: () => outboxProducers.live(), secret: env.ADMINIUM_SECRET, movedLater: (attempt: PaymentAttempt) => movedByPeriodPaid(meta, attempt) };
  const receiptSender = createReceiptSender({
    ...receiptMail,
    enqueue: (input) => jobs.enqueue(input),
    log: app.log,
    receipt: (attempt) => queuePaymentReceipt({ meta, sources: paymentSources, secret: env.ADMINIUM_SECRET, logger: app.log, untold: (address) => untoldAddress({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address), identity: installIdentity }, attempt),
  });
  registerReceiptLookJob(jobs.registry, receiptSender.look);
  const recordDeps: RecordDeps = {
    meta,
    sources: paymentSources,
    writes: recordWrites,
    app,
    log: app.log,
    onMoneyMoved: periodMoneyHeard,
    // The receipt names the install's business as its pay page does: its own settings read live.
    // A membership's period, paid: by link, the member moves; by its service, the app's row reads paid (`memberships/link.ts`). Then the receipt.
    onRecorded: async (attempt) => {
      // Its record was cancelled while it was being written down: given back now.
      await askOnceRecorded({ meta, enqueue: (input) => jobs.enqueue(input) }, attempt).catch((err: unknown) => app.log.warn({ err, attempt: attempt.id }, 'payments: a refund that waited for this payment is looked for by the watch'));
      if (attempt.payable.kind === 'profile') await jobs.enqueue(periodPaidJob(attempt)).catch(() => undefined);
      await receiptSender.recorded(attempt);
    },
  };
  registerPaymentsRecordHandler(jobs.registry, recordDeps);
  // ── The demo payment service ─────────────────────────────────────────────
  // Pretend money in test mode, with no account: the staff preview and a test
  // payment work on every install. Its hosted page is this server's own
  // (`/pay/demo/<attempt>`), on the host the customer comes back to.
  // It remembers by ids of the rows, which are the same in every copy of a public demo: each visitor has one of their own.
  const apart: <T extends object>(make: () => T) => T = opts.demo === undefined ? (make) => make() : visitorOwn;
  const paymentDemo = apart(() => createDemoPaymentBackend({
    pageUrl: (checkout) => `${checkout.successUrl === null ? DEMO_PAYMENT_ORIGIN : new URL(checkout.successUrl).origin}/pay/demo/${encodeURIComponent(checkout.attemptId)}`,
  }));
  // Its recurring half, for memberships: a sign-up page on this server too.
  const subscriptionDemo = apart(() => createDemoSubscriptionBackend({
    pageUrl: (signup) => `${new URL(signup.successUrl).origin}/pay/demo/membership/${encodeURIComponent(signup.id)}`,
  }));
  const subscriptionLookup = async (key: string, mode: PaymentMode) =>
    subscriptionProviderFor(
      { runtime: () => addOnRuntime, manifests: appManifests, httpFor: (manifest) => addOnHttpClientFor(meta, manifest, { policy: app.trialPolicy }), demoSubscriptions: subscriptionDemo, log: (message, fields) => app.log.warn(fields, message) },
      key,
      mode,
    );
  const paymentProviderLookup = async (key: string, mode: PaymentMode) => {
    return paymentProviderFor(
      { runtime: () => addOnRuntime, manifests: appManifests, httpFor: (manifest) => addOnHttpClientFor(meta, manifest, { policy: app.trialPolicy }), demo: paymentDemo, log: (message, fields) => app.log.warn(fields, message) },
      key,
      mode,
    );
  };
  // Card readers at the counter: the demo reader where the demo payment service is, and add-ons providing `card-terminal@1`.
  const terminalDemo = apart(() => createDemoTerminalBackend());
  const terminalLookup = (key: string, mode: PaymentMode) =>
    cardTerminalFor(
      { runtime: () => addOnRuntime, manifests: appManifests, httpFor: (manifest) => addOnHttpClientFor(meta, manifest, { policy: app.trialPolicy }), demoTerminal: terminalDemo, log: (message, fields) => app.log.warn(fields, message) },
      key,
      mode,
    );
  const payLinkDeps = {
    meta,
    sources: paymentSources,
    secret: env.ADMINIUM_SECRET,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    desktop: env.ADMINIUM_RUNTIME === 'desktop',
    trustProxy: env.ADMINIUM_TRUST_PROXY,
    liveOn: () => anyLiveOn({ meta, manifests: appManifests, runtime: () => addOnRuntime }),
  };
  documentPayLink = createPayLinkFor(payLinkDeps);
  printedPayLink = createPayLinkWithExpiryFor(payLinkDeps);
  // Card testing when the public starts payments: declines counted by address, and a pause of every public start.
  const cardTesting = createCardTesting({ meta, secret: env.ADMINIUM_SECRET, hub: { publish: (channel: string, event: string, payload: unknown) => app.realtime.publish(channel, event, payload as never) } });
  // Paying from an app's own screens: only while the operator allows payments (never in a trial), the app is switched on, and public starts are not paused.
  const publicPay: PublicPay = createPublicPay({ ...payLinkDeps, cardTesting, paymentsAllowed: () => app.trialPolicy.allows('paymentProviders').allowed && app.trialPolicy.allows('payPages').allowed });
  publicPayOf = publicPay;
  // What a status page offers to pay: a row of the app's own payable table, while nothing refuses it.
  const statusPayRef = (live: LiveStatusPage, rowKey: string) => ({ connectionId: live.connectionId, table: live.pay!.id, pk: { [live.pay!.primaryKey[0]!]: rowKey } });
  statusMoney.owed = async (live, rowKey) => {
    if (live.pay === null) return null;
    const profile = await payableProfilesRepo(meta).byTable(live.connectionId, live.pay.id);
    if (profile === null || profile.ownerApp !== live.owner || !profile.enabled) return null;
    const payable = await resolvePayable(paymentSources, { kind: profile.shape !== null ? 'shape' : 'profile', connectionId: live.connectionId, tableName: live.pay.id, rowKey });
    if (payable === null || payable.refusal !== null) return null;
    return { label: payable.label, due: payable.due, currency: payable.currency, online: await publicPay.takesPaymentsFor(live.connectionId, live.owner, live.pay.id) };
  };
  const statusStartPay = async (live: LiveStatusPage, rowKey: string): Promise<string | null> => {
    if (live.pay === null) return null;
    const started = await publicPay.start(statusPayRef(live, rowKey) as never, live.owner);
    return started.ok ? started.payUrl : null;
  };
  /*
   * An app's staff screens read whether it takes payments, and what the person may do (E5, the staff config):
   * `on` — someone switched the app on; `online` — customers can pay it online right now; `test` — this person is
   * rehearsing it; `refund` — they may give money back (the install's right, or the app's own).
   */
  app.decorate('appPaymentsState', async (appKey: string, connectionId: string, request: FastifyRequest) => {
    const owned = (await payableProfilesRepo(meta).list(connectionId)).filter((profile) => profile.ownerApp === appKey);
    const userId = request.user?.id ?? null;
    let refund = false;
    try {
      refund = request.apiKeyPrincipal == null && userId !== null && ((await request.can('system:payments:refund')) || (await request.can(`payments:${appKey}:refund`)));
    } catch {
      refund = false;
    }
    return {
      on: owned.some((profile) => profile.enabled),
      online: owned.length > 0 && (await publicPay.available(connectionId, appKey)).online,
      test: userId !== null && (await rehearsalUntil(meta, userId)) !== null,
      refund,
    };
  });
  endPaymentsOnRows = async (connectionId, rows) => {
    await endPaymentsForRows({ meta, providerFor: paymentProviderLookup }, connectionId, rows);
    // A test membership whose member row was a removed sample row ends with it.
    await endRemovedTestMembers(membershipDeps, connectionId, rows);
  };
  recordSampleMembersOnRows = async (connectionId, manifest, rows) => {
    await recordSampleMembers({ ...membershipDeps, warn: (fields, message) => app.log.warn(fields, message) }, connectionId, manifest, rows);
  };
  // Those that had no currency to be recorded in: when one is set, and once an hour (a currency the app itself keeps).
  const recordWaitingMembers = async (connectionId: string): Promise<number> =>
    await recordWaitingSampleMembers({ ...membershipDeps, manifestOf: async (key, on) => (await findSampleApp(meta, key, { connectionId: on }))?.manifest ?? null }, connectionId);
  // Telling payment managers what needs them (every 5 minutes), and the daily check that recorded payments are still there.
  const paymentWatchDeps = {
    meta,
    sources: paymentSources,
    serviceKeys: () => paymentAddOnKeys({ manifests: appManifests }),
    hub: { publish: (channel: string, event: string, payload: unknown) => app.realtime.publish(channel, event, payload as never) },
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
  };
  const paymentNotices = { meta, hub: paymentWatchDeps.hub };
  // Starting and settling checkouts: the pay page, the webhook and the sweep share this one.
  const paymentCheckout = createCheckoutService({
    meta,
    sources: paymentSources,
    providerFor: paymentProviderLookup,
    enqueue: (input) => jobs.enqueue(input),
    notices: paymentNotices,
    onPublicDecline: (attempt, count) => cardTesting.noteDecline(attempt, count),
  });
  // What a webhook queues (settle), and the sweep that stands in for a webhook that never came.
  registerPaymentsSettleHandler(jobs.registry, { meta, checkout: paymentCheckout });
  // A membership's settle: what its service says, written into meta and the app's mirror.
  // What ended or will pause, told to whatever was built on it (`memberships/changes.ts`): register with `.on` here.
  const membershipChanges = createMembershipChanges({ meta, enqueue: (input) => jobs.enqueue(input), registry: jobs.registry });
  // The member's own refund, whenever its charge arrives (`memberships/give-back.ts`).
  const withdrawalMoney = {
    refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) => await membershipRefund(paymentRefundDeps, { attemptId, amount, key, note: giveBackNote(key), requestedBy: null, byMember: true, still }),
    // Asked before money is sent back by itself: what the service gave back of that payment already.
    heard: async (attemptId: string) => await refundsSaid(paymentRefundDeps, attemptId),
    appName: async (connectionId: string, appKey: string) => (await appContact(meta, manager, appKey, connectionId).catch(() => null))?.name ?? appKey,
  };
  const membershipDeps = {
    changes: membershipChanges,
    appName: withdrawalMoney.appName,
    heard: withdrawalMoney.heard,
    withdrawnCharge: async (attemptId: string): Promise<unknown> => await withdrawnChargePaid({ meta, sources: paymentSources, writes: recordWrites, app, ...withdrawalMoney }, attemptId),
    meta,
    sources: paymentSources,
    writes: recordWrites,
    app,
    subscriptionFor: subscriptionLookup,
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
    // How an app speaks for itself in the UK notices (`memberships/uk.ts`): its name, where a reply goes, its phone.
    contact: (connectionId: string, appKey: string) => appContact(meta, manager, appKey, connectionId),
  };
  // An erasure's and a download's half of a person's memberships, by their address.
  const membershipPrivacy = { ...membershipDeps, manager };
  const membershipErasure: MembershipErasure = {
    preview: (address, apps, rows, who) => liveMembershipsOf(membershipPrivacy, address, apps, rows, who),
    keepRows: (address, apps, who) => liveMemberRowsOf(membershipPrivacy, address, apps, who),
    forget: (address, apps, rows, who) => forgetMemberships(membershipPrivacy, address, apps, rows, who),
  };
  // The fee of a pause that never began.
  const refundPauseFee = async (attemptId: string, amount: string, key: string, still?: StillToGive) => await membershipRefund(paymentRefundDeps, { attemptId, amount, key, still, note: 'The fee of a pause that did not begin.', requestedBy: null, byMember: false });
  registerMembershipsSettleHandler(jobs.registry, membershipDeps);
  registerMembershipsStrayHandler(jobs.registry, membershipDeps);
  // The moves time makes: trials and cancellings ending, pay links falling due, stale sign-ups (`memberships/daily.ts`).
  registerMembershipsDailyJob(jobs.registry, {
    ...membershipDeps,
    waitingSample: recordWaitingMembers,
    appName: withdrawalMoney.appName,
    // The days paid for after a member's notice, given back when it has run out.
    giveBack: withdrawalMoney.refund,
    // An owner's refund, pre-filled when they accepted a serious reason for a later day, given when that day comes.
    refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) =>
      await membershipRefund(paymentRefundDeps, { attemptId, amount, key, still, note: 'A serious reason accepted: the unused part of a membership ended on the day asked.', requestedBy: null, byMember: false }),
  });
  registerPauseFeeJob(jobs.registry, { ...membershipDeps, refund: refundPauseFee });
  registerPeriodPaidJob(jobs.registry, membershipDeps, async (attemptId, outcome) => {
    if (outcome === 'not-ours') return pauseFeePaid({ ...membershipDeps, appName: withdrawalMoney.appName, refund: refundPauseFee }, attemptId);
    const back = await withdrawnChargePaid({ ...membershipDeps, ...withdrawalMoney }, attemptId);
    return back === 'not-ours' || back === 'nothing' ? outcome : back;
  });
  registerEndEveryJob(jobs.registry, membershipDeps);
  jobs.scheduler.registerSchedule(MEMBERSHIPS_DAILY_SCHEDULE, MEMBERSHIPS_DAILY_CRON, async () => {
    await enqueueMembershipsDaily(membershipDeps, (input) => jobs.enqueue(input), Date.now());
  });
  registerPaymentsSweepHandler(jobs.registry, {
    meta,
    checkout: paymentCheckout,
    providerFor: paymentProviderLookup,
    terminalFor: terminalLookup,
    enqueue: (input) => jobs.enqueue(input),
    notices: paymentNotices,
    // An open page of a record that may no longer be paid is ended, before the service is asked about it.
    endLeft: (ref) => endLeftPagesNow(ref),
    onMoneyMoved: periodMoneyHeard,
    otherReads: (key, mode, at) => membershipSweepReads(meta, key, mode, at),
  });
  // What a subscription's webhook that never came would have said: its own events list, and the memberships waiting on it.
  registerMembershipsSweepHandler(jobs.registry, { meta, subscriptionFor: subscriptionLookup, enqueue: (input) => jobs.enqueue(input), onDecline: (address) => cardTesting.noteAddressDecline(address, 1) });
  // A record that stopped being payable (its app's `payableWhen`): its open pages end, by a job tried again while a service is away.
  const rowLeftDeps = { meta, sources: paymentSources, providerFor: paymentProviderLookup };
  registerRowLeftHandler(jobs.registry, rowLeftDeps);
  const endLeftPagesNow = async (ref: PayableRef): Promise<number> => endLeftPages(rowLeftDeps, ref);
  // A person rehearsing their app's checkout: the rows they make on its staff screens are sample rows.
  app.decorate(
    'rehearsalRows',
    createRehearsalWatch({
      meta,
      ledgerFor: ledgerMaker(meta, (sampleApp, connectionId) => createSampleDataService(sampleDataDeps).ledgerFor(sampleApp, connectionId)),
      dataFor: async (connectionId) => manager.data(connectionId),
      warn: (fields, message) => app.log.warn(fields, message),
    }),
  );
  app.decorate('payableRows', createRowLeftWatch({ meta, enqueue: (input) => jobs.enqueue(input), warn: (fields, message) => app.log.warn(fields, message) }));
  jobs.scheduler.registerSchedule(
    PAYMENTS_SWEEP_PLAN_NAME,
    PAYMENTS_SWEEP_PLAN_CRON,
    async () => {
      // Every installed service in both modes, stopped or not: an attempt opened before a stop or a
      // switch to live still waits on its answer. A service and mode with nothing waiting is skipped.
      const keys = await paymentAddOnKeys({ manifests: appManifests });
      // Card reader services with no pay page send no webhook: their refunds and disputes are read by the sweep alone.
      const readers = await readerOnlyAddOnKeys({ manifests: appManifests });
      const queued = await planSweeps(
        { meta, enqueue: (input) => jobs.enqueue(input) },
        [...keys.flatMap((key) => PAYMENT_MODES.map((mode) => ({ key, mode }))), ...readers.flatMap((key) => PAYMENT_MODES.map((mode) => ({ key, mode, readersOnly: true })))],
      );
      if (queued > 0) app.log.info({ queued }, 'payments: safety sweeps queued');
      const memberships = await planMembershipSweeps({ meta, enqueue: (input) => jobs.enqueue(input) });
      if (memberships > 0) app.log.info({ queued: memberships }, 'memberships: safety sweeps queued');
    },
    { jitterMs: 30_000 },
  );
  // Refunds: asked of the provider, followed into the record, and asked about again while on their way.
  const paymentRefundDeps = {
    meta,
    sources: paymentSources,
    providerFor: paymentProviderLookup,
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
    writes: recordWrites,
    app,
    log: app.log,
    notices: paymentNotices,
    // A reader payment's refund goes back through its card reader service; a membership period's through its recurring half.
    terminalFor: terminalLookup,
    subscriptionFor: subscriptionLookup,
    onMoneyMoved: periodMoneyHeard,
  };
  registerPaymentsRefundHandler(jobs.registry, paymentRefundDeps);
  // An app's own refund rows: each one that sends money back is asked for, and stamped.
  registerAppRefundHandler(jobs.registry, paymentRefundDeps);
  // A charge on a card reader: the reader asked where it stands, by short jobs that re-queue themselves.
  registerReaderPollHandler(jobs.registry, { meta, sources: paymentSources, terminalFor: terminalLookup, enqueue: (input) => jobs.enqueue(input), log: app.log });
  app.decorate('appRefundRows', createAppRefundWatch({ meta, enqueue: (input) => jobs.enqueue(input), warn: (fields, message) => app.log.warn(fields, message) }));
  // Refunds that start by themselves after a move (`refundOn`): judged at the move, given by a job, or flagged "Refund owed".
  registerAutoRefundHandler(jobs.registry, paymentRefundDeps);
  registerRecordedLateHandler(jobs.registry, paymentRefundDeps);
  app.decorate(
    'refundMoves',
    createRefundMoveWatch({
      ...paymentRefundDeps,
      setting: async (connectionId, table, column) => (await paymentSources.setting?.(connectionId, table, column)) ?? null,
      warn: (fields, message) => app.log.warn(fields, message),
    }),
  );
  // A move whose refund was never asked for (the server stopped right after its save): found as the server starts, and by the payment watch below.
  const pickUpMoves = async (how: { atStart?: boolean } = {}): Promise<void> => {
    const seen = await pickUpRefundNotes({ ...paymentRefundDeps, warn: (fields, message) => app.log.warn(fields, message) }, how);
    if (seen.asked + seen.person > 0) app.log.info(seen, 'payments: refunds left by a move picked up');
  };
  if (opts.demo === undefined) {
    app.addHook('onReady', async () => {
      void pickUpMoves({ atStart: true }).catch((error: unknown) => app.log.warn({ err: error }, 'payments: refunds left by a move could not be looked for'));
    });
  }
  // Bookings paid by what a person holds: a class called off, a membership ended, a place filled again (`book/keep.ts`).
  const bookKeep = {
    meta,
    manager,
    app,
    writes: recordWrites,
    log: app.log,
    viewFor: (connectionId: string) => factsViewFor(meta, connectionId),
    zoneOf: async (connectionId: string) => (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC',
    refund: (input: Parameters<typeof refundHeld>[1]) => refundHeld(paymentRefundDeps, input),
    paysOnline: async (input: { connectionId: string; appKey: string; tableId: string }) => publicPayOf !== null && (await publicPayOf.takesPaymentsFor(input.connectionId, input.appKey, input.tableId)),
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
  };
  registerBookKeepHandler(jobs.registry, bookKeep);
  // A buyer's withdrawal: its refund, and the look that finishes one whose later steps were lost (`payments/withdrawals.ts`).
  registerWithdrawalHandlers(jobs.registry, { ...paymentRefundDeps, manager, viewFor: bookKeep.viewFor, zoneOf: bookKeep.zoneOf, withdrawnCharge: (attemptId) => withdrawnChargePaid({ ...membershipDeps, ...withdrawalMoney }, attemptId) });
  jobs.scheduler.registerSchedule(BOOK_KEEP_SCHEDULE_NAME, AUTOMATION_POLL_CRON, async () => void (await enqueueBookKeep(bookKeep)), { jitterMs: BOOK_KEEP_JITTER_MS });
  const bookWatch = createBookKeepWatch(bookKeep);
  app.decorate('bookKeep', { ...bookWatch, holdSale: <T>(input: Parameters<typeof holdSale>[1], run: (sale: HeldSale | null) => Promise<T>) => holdSale(bookKeep, input, run) });
  membershipChanges.on((change) => bookWatch.onMembershipChange(change));
  // A row an app's `issues` owes when a watched column moves (a certificate on completion): heard at the move, made by a job.
  const issueDeps = { meta, sources: paymentSources, app, writes: recordWrites, enqueue: (input: Parameters<typeof jobs.enqueue>[0]) => jobs.enqueue(input), warn: (fields: Record<string, unknown>, message: string) => app.log.warn(fields, message) };
  registerIssueHandler(jobs.registry, issueDeps);
  app.decorate('issueRows', createIssueWatch(issueDeps));
  // A link matched by columns of its row (`column.linkBy`): filled again when the matched row is made later, by a job.
  registerLinkFillHandler(jobs.registry, issueDeps);
  app.decorate('linkFills', createLinkFillWatch(issueDeps));
  // What an add-on's row says, written back onto the row that posted it (`posting.hears`): heard at the add-on's save, written by a job of its own.
  const answerDeps = {
    meta,
    manager,
    ledgers,
    app,
    writes: recordWrites,
    settings: writeStores(meta).settings,
    viewFor: (connectionId: string) => factsViewFor(meta, connectionId),
    enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
    hub: jobs.hub,
    warn: issueDeps.warn,
  };
  registerAnswerHandlers(jobs.registry, answerDeps);
  answerWatch.current = createAnswerWatch(answerDeps);
  app.decorate('answers', answerWatch.current);
  // Receipts of rows gone since, from before they were set aside as the rows went: looked for once after each start.
  const oldReceipts = createOldReceiptLooks(answerDeps);
  jobs.scheduler.registerSchedule('old-receipts', AUTOMATION_POLL_CRON, () => oldReceipts.turn());
  const checkAnswers = createAnswerChecks(answerDeps);
  jobs.scheduler.registerSchedule('answers-check', AUTOMATION_POLL_CRON, async () => {
    await checkAnswers();
  });
  // An answer given on a status page, told again by a job should the server stop before it was (`status/answer.ts`).
  registerAnswerToldHandler(jobs.registry, () => statusAnswers);
  /*
   * CONNECTED ACCOUNTS: one person's outside account per row of an app (or per
   * install). The engine runs every sign-in and refresh; an add-on's code is
   * handed a client that adds the token, never the token (`connected-accounts/`).
   */
  const connectedAccounts = createConnectedAccounts({
    meta,
    crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
    secret: env.ADMINIUM_SECRET,
    httpFor: (manifest) => addOnHttpClientFor(meta, manifest, { policy: app.trialPolicy }),
    rows: {
      read: async (connectionId, tableId, rowKey) => {
        const view = await factsViewFor(meta, connectionId);
        if (view === null) throw new Error('This database has no schema snapshot to read a row with.');
        // Not "the row is gone": a re-sync under a role that lost its rights drops a table from the snapshot too.
        if (!view.model.tables.some((one) => one.id === tableId)) throw new Error('This table is not in the schema snapshot.');
        const table = view.table(tableId);
        const { db } = await manager.data(connectionId);
        return (await fetchByPk(db, table, parseRecordId(table, rowKey))) as Record<string, unknown> | undefined;
      },
      tableId: async (connectionId, real) => {
        const view = await factsViewFor(meta, connectionId);
        return view === null ? null : tableIdOrNull(view.model, real);
      },
      list: async (connectionId, tableId, limit) => {
        const view = await factsViewFor(meta, connectionId);
        if (view === null || !view.model.tables.some((one) => one.id === tableId)) return [];
        const table = view.table(tableId);
        if (table.primaryKey.length !== 1) return [];
        const { db } = await manager.data(connectionId);
        const rows = (await db.selectFrom(table.id).selectAll().orderBy(db.dynamic.ref(table.primaryKey[0]!)).limit(limit).execute()) as Record<string, unknown>[];
        return rows.map((row) => ({ rowKey: rowKeyOf(table, row), row }));
      },
    },
    publicOrigin: () => storedPublicOrigin(meta),
    reach: async (forwarded) =>
      reachability({
        networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
        desktop: env.ADMINIUM_RUNTIME === 'desktop',
        trustProxy: env.ADMINIUM_TRUST_PROXY,
        forwarded,
        publicOrigin: await storedPublicOrigin(meta),
      }),
    // Never on a server that does not say so itself, and never on one an operator hosts.
    development: () => devTrustHonoured(process.env['NODE_ENV']) && !env.ADMINIUM_TRIAL_MODE && !env.ADMINIUM_HOSTED_MODE,
    notices: { hub: paymentWatchDeps.hub, logger: app.log },
    identity: installIdentity,
  });
  registerConnectedAccountJobs(jobs.registry, connectedAccounts);
  jobs.scheduler.registerSchedule(
    CONNECTED_ACCOUNTS_TICK_NAME,
    CONNECTED_ACCOUNTS_TICK_CRON,
    async () => {
      const done = await runConnectedAccountsTick(connectedAccounts, (input) => jobs.enqueue(input));
      if (done.ending > 0) app.log.info({ ending: done.ending }, 'connected accounts: ending connections whose row went away');
    },
    { jitterMs: 60_000 },
  );
  /*
   * CALENDAR SYNC: bookings out to each person's connected calendar, their busy
   * times in. One planner, one sweep and fixed job kinds (`calendar-sync/`).
   * The demo calendar is never offered on a production server.
   */
  const calendarSync = createCalendarSync({
    meta,
    crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
    accounts: connectedAccounts,
    source: async (connectionId) => {
      const view = await factsViewFor(meta, connectionId);
      if (view === null) return null;
      const { db, dialect } = await manager.data(connectionId);
      return { view, db, dialect, timezone: (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC' };
    },
    runtime: () => addOnRuntime,
    // Like the practice books below: one for the whole server, so none in a public demo.
    demo: demoCalendarFor(opts.demo === undefined ? process.env['NODE_ENV'] : undefined),
    enqueue: (input) => jobs.enqueue(input),
    publicOrigin: () => storedPublicOrigin(meta),
    reach: async () =>
      reachability({
        networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
        desktop: env.ADMINIUM_RUNTIME === 'desktop',
        trustProxy: env.ADMINIUM_TRUST_PROXY,
        forwarded: false,
        publicOrigin: await storedPublicOrigin(meta),
      }),
    connectionIds: async () => (await manager.connections.list()).map((connection) => connection.id),
    notices: { hub: paymentWatchDeps.hub, logger: app.log },
    log: (message, fields) => app.log.warn(fields, message),
  });
  connectedAccounts.addOnConnected((account) => calendarSync.onConnected(account));
  // THE BOOKS: what an app sold and was paid, sent to the business's bookkeeping service exactly once (`books/`, `outside-sends/`).
  const books = createBooks({
    meta,
    accounts: connectedAccounts,
    runtime: () => addOnRuntime,
    sources: opts.booksSources ?? createAppSources({ meta, manager }),
    tables: paymentSources,
    // The practice books are one for the whole server, and a public demo is not a developer's: its visitors have none.
    nodeEnv: opts.demo === undefined ? process.env['NODE_ENV'] : undefined,
    enqueue: (input) => jobs.enqueue(input),
    publicOrigin: () => storedPublicOrigin(meta),
    exportedCopy: projectRoot === null ? null : exportedCopyOf(projectRoot),
    hub: paymentWatchDeps.hub,
    whoReads: createWhoReads({ meta, manager }),
    log: (message, fields) => app.log.warn(fields, message),
  });
  connectedAccounts.addOnConnected((account) => books.onConnected(account));
  // Asked before a person's rows are handed on: what comes back ends the connections those rows held.
  app.decorate('connectionsLeavingWith', async (person: { id: string; email: string }) => {
    const ids = await connectedAccounts.accountsOfPerson(person);
    return async () => {
      for (const accountId of ids) {
        await jobs.enqueue({ kind: CONNECTED_ACCOUNT_END_JOB, payload: { accountId, why: { kind: 'login-removed' } }, dedupeKey: `connected-account-end:${accountId}`, maxAttempts: 5 });
      }
    };
  });
  // Which account is which person's row: settled at each sign-in, ended by the leaving run.
  const personLinkDeps = {
    meta,
    manager,
    viewFor: (connectionId: string) => factsViewFor(meta, connectionId),
    writes: recordWrites,
    log: app.log,
    // The owner's own row, made when they claim one: told to the people table's create rules.
    rules: (made: Omit<Parameters<typeof tellRulesOfCreated>[1], 'origin'>) => tellRulesOfCreated(app, { ...made, origin: 'action' }),
    // The leave rows kept for this person before they had an account. Takes a named lock: settling holds no transaction.
    relinkPersonRows: async (connectionId: string, employeeId: unknown, userId: string, peopleTable: string) => {
      const view = await factsViewFor(meta, connectionId);
      if (view?.model.tables.some((table) => table.leave?.tables.people === peopleTable) !== true) return;
      await relinkPersonRows({ data: (id) => manager.data(id), viewFor: (id) => factsViewFor(meta, id) }, connectionId, String(employeeId), userId);
    },
  };
  app.decorate('settlePersonLinks', (userId: string) => settlePersonLinks(personLinkDeps, userId));
  registerAccessEndJob(jobs.registry, {
    meta,
    closeConnections: (userId) => void (app as unknown as { closeUserConnections?: (id: string) => number }).closeUserConnections?.(userId),
    connectionsLeavingWith: (person) => (app as unknown as { connectionsLeavingWith: (who: { id: string; email: string }) => Promise<() => Promise<void>> }).connectionsLeavingWith(person),
    afterStop: handBackOf(app),
    endPersonLinks: (user, at) => endPersonLinks(personLinkDeps, user, at),
    log: app.log,
  });
  jobs.scheduler.registerSchedule(PEOPLE_ACCESS_END_SCHEDULE, PEOPLE_ACCESS_END_CRON, () => jobs.enqueue(accessEndJob()), { jitterMs: 30_000 });
  // The leave morning: each hour, the people whose clock reads 06:xx, on every connection with a leave word (`leave/daily.ts`).
  const leaveDaily: LeaveDailyDeps = {
    runtime: leaveRuntime,
    viewFor: (connectionId) => factsViewFor(meta, connectionId),
    data: (connectionId) => manager.data(connectionId) as never,
    connectionIds: async () => (await manager.connections.list()).map((connection) => connection.id),
    reconcile: async ({ connectionId, tableId, userIds, known, at }) => {
      const appKey = await appKeyOfTable(meta, connectionId, tableId);
      const installs = await manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
      const install = installs.find((one) => one.row.connectionId === connectionId && one.row.manifestKey === appKey);
      if (appKey === null || install === undefined) return { added: 0, removed: 0, moved: 0, failed: 0 };
      return reconcileEach({ meta, manager, viewFor: (id) => factsViewFor(meta, id), log: app.log }, install, userIds, { known, at });
    },
    log: app.log,
  };
  registerLeaveDailyJob(jobs.registry, leaveDaily);
  jobs.scheduler.registerSchedule(LEAVE_DAILY_SCHEDULE, LEAVE_DAILY_CRON, async () => {
    await enqueueLeaveDaily(leaveDaily, (input) => jobs.enqueue(input), leaveRuntime.clock());
  }, { jitterMs: 60_000 });
  // The weekly team note: each hour of the two UTC days some place's Friday morning falls on, the managers whose clock reads Friday 06:xx (`leave/weekly.ts`).
  registerLeaveWeeklyJob(jobs.registry, leaveDaily);
  jobs.scheduler.registerSchedule(LEAVE_WEEKLY_SCHEDULE, LEAVE_WEEKLY_CRON, async () => {
    await enqueueLeaveWeekly(leaveDaily, (input) => jobs.enqueue(input), leaveRuntime.clock());
  }, { jitterMs: 60_000 });
  // Rows of a read-logged table running out: counted on the install's morning, logged, and told as a number (`privacy/records-expiring.ts`).
  const recordsExpiring: RecordsExpiringDeps = {
    meta,
    viewFor: (connectionId) => factsViewFor(meta, connectionId),
    data: (connectionId) => manager.data(connectionId) as never,
    connectionIds: async () => (await manager.connections.list()).map((connection) => connection.id),
    outbox: outboxProducers,
    clock: () => leaveRuntime.clock(),
    log: app.log,
  };
  registerRecordsExpiringJob(jobs.registry, recordsExpiring);
  jobs.scheduler.registerSchedule(RECORDS_EXPIRING_SCHEDULE, RECORDS_EXPIRING_CRON, async () => {
    await enqueueRecordsExpiring(recordsExpiring, (input) => jobs.enqueue(input), leaveRuntime.clock());
  }, { jitterMs: 60_000 });
  // A file of people, written a person at a time, as its requester stands when it runs.
  registerPeopleImportRunJob(jobs.registry, { ...personLinkDeps, storage, hub: jobs.hub, invalidate: (connectionId, tableId) => invalidateWidgetData(app, connectionId, tableId), rules: (made) => tellRulesOfCreated(app, { ...made, origin: 'bulk' }) });
  app.decorate('calendarRows', { onRecordEvent: (event: Parameters<typeof calendarSync.onRecordEvent>[0]) => calendarSync.onRecordEvent(event) });
  // A person's second factor set up or taken off: every staff row naming them says so, on every connection (`crud/second-factor.ts`).
  app.decorate('secondFactors', {
    changed: async (userId: string, on: boolean) => {
      await syncSecondFactor(
        {
          connections: async () => (await meta.db.selectFrom('adminium_connections').select('id').execute()).map((connection) => connection.id),
          tables: async (connectionId) => {
            const view = await factsViewFor(meta, connectionId).catch(() => null);
            if (view === null) return [];
            return secondFactorTables(view, (table) => tableRulesFor({ view, table }), (tableId, error) =>
              app.log.warn({ err: error, userId, connectionId, tableId }, 'second factor: a staff table was not brought into step'),
            );
          },
          db: async (connectionId) => {
            const handle = await manager.data(connectionId);
            return { db: handle.db as never, dialect: handle.dialect };
          },
        },
        userId,
        on,
        (connectionId, error) => app.log.warn({ err: error, userId, connectionId }, 'second factor: the staff rows of a connection were not brought into step'),
      ).catch((error: unknown) => app.log.warn({ err: error, userId }, 'second factor: the staff rows naming the person were not brought into step'));
    },
  });
  // A desk's hours, closed days or targets edited: its running clocks count on them from that moment, by a job.
  const deskClockDeps = { viewFor: (connectionId: string) => factsViewFor(meta, connectionId), data: (connectionId: string) => manager.data(connectionId) };
  registerDeskClocksJob(jobs.registry, deskClockDeps);
  app.decorate('deskClocks', createDeskClockWatch({ ...deskClockDeps, enqueue: (input) => jobs.enqueue(input), warn: (fields, message) => app.log.warn(fields, message) }));
  registerCalendarSyncJobs(jobs.registry, calendarSync);
  registerOutsideSendsJobs(jobs.registry, books.sends);
  jobs.scheduler.registerSchedule(OUTSIDE_SENDS_TICK_NAME, OUTSIDE_SENDS_TICK_CRON, () => books.sends.tick(), { jitterMs: 30_000 });
  jobs.scheduler.registerSchedule(OUTSIDE_SENDS_LOOK_NAME, OUTSIDE_SENDS_LOOK_CRON, () => books.sends.lookTick(), { jitterMs: 60_000 });
  jobs.scheduler.registerSchedule(CALENDAR_PLAN_NAME, CALENDAR_PLAN_CRON, async () => {
    await calendarSync.plan();
  }, { jitterMs: 5_000 });
  jobs.scheduler.registerSchedule(CALENDAR_SWEEP_NAME, CALENDAR_SWEEP_CRON, async () => {
    await calendarSync.sweep();
  }, { jitterMs: 30_000 });
  jobs.scheduler.registerSchedule(CALENDAR_DAILY_NAME, CALENDAR_DAILY_CRON, async () => {
    await calendarSync.daily();
  }, { jitterMs: 60_000 });
  jobs.scheduler.registerSchedule(PAYMENTS_WATCH_NAME, PAYMENTS_WATCH_CRON, async () => {
    // Each on its own: one that fails keeps none of the others from its turn.
    await eachOnItsOwn(
      [
        ['payments: what needs a look could not be looked for', () => runPaymentWatch(paymentWatchDeps)],
        ['payments: refunds could not be asked about again', async () => {
          const queued = await pickUpRefunds(paymentRefundDeps);
          if (queued > 0) app.log.info({ queued }, 'payments: refunds asked about again');
        }],
        ['payments: charges left on a card reader could not be looked for', async () => {
          const charges = await pickUpReaderCharges({ meta, enqueue: (input) => jobs.enqueue(input) });
          if (charges > 0) app.log.info({ queued: charges }, 'payments: charges on a card reader looked at again');
        }],
        ['payments: refund rows could not be swept', async () => {
          const rows = await pickUpAppRefunds(paymentRefundDeps);
          if (rows > 0) app.log.info({ queued: rows }, 'payments: app refund rows queued');
        }],
        ['payments: refunds left by a move could not be looked for', () => pickUpMoves()],
      ],
      (fields, message) => app.log.warn(fields, message),
    );
  }, { jitterMs: 30_000 });
  jobs.scheduler.registerSchedule(PAYMENTS_INTEGRITY_NAME, PAYMENTS_INTEGRITY_CRON, async () => {
    await runPaymentIntegrity(paymentWatchDeps);
  }, { jitterMs: 60_000 });
  // Memberships are told in counts and app names only, by the name staff know the app by.
  const membershipWatchDeps = {
    meta,
    hub: paymentWatchDeps.hub,
    appName: async (connectionId: string, appKey: string) => {
      const installed = (await appManifests.list('app')).find((one) => one.row.connectionId === connectionId && one.row.manifestKey === appKey);
      const name = (installed?.document as { name?: unknown } | null | undefined)?.name;
      return typeof name === 'string' && name.trim() !== '' ? name.trim().slice(0, 80) : appKey;
    },
  };
  jobs.scheduler.registerSchedule(MEMBERSHIPS_WATCH_NAME, PAYMENTS_WATCH_CRON, async () => {
    await runMembershipWatch(membershipWatchDeps);
  }, { jitterMs: 30_000 });
  jobs.scheduler.registerSchedule(MEMBERSHIPS_INTEGRITY_NAME, MEMBERSHIPS_INTEGRITY_CRON, async () => {
    await runMembershipIntegrity({ ...membershipWatchDeps, sources: paymentSources, writes: recordWrites, app });
  }, { jitterMs: 60_000 });
  // What follows a bought label: the copy and the order's tracking number. Calls no carrier.
  registerShippingApplyHandler(jobs.registry, { meta, manifests: appManifests, sources: paymentSources, writes: recordWrites, app });
  // What a carrier's webhook said. Calls no carrier; polling registers nothing while its code lock is off.
  const shippingTrackDeps = { meta, secret: env.ADMINIUM_SECRET, now: () => Date.now(), enqueueApply: (bookingId: string) => enqueueApply((input) => jobs.enqueue(input), bookingId), log: (message: string, fields: Record<string, unknown>) => app.log.warn(fields, message) };
  registerShippingTracking(jobs, shippingTrackDeps);
  registerShippingPolling({ registry: jobs.registry, scheduler: jobs.scheduler, enqueue: (input) => jobs.enqueue(input) }, { ...shippingTrackDeps, manifests: appManifests, carrierDeps: { runtime: () => addOnRuntime, manifests: appManifests, httpFor: (manifest) => carrierHttpFor(meta, manifest, app.trialPolicy) } });
  jobs.scheduler.registerSchedule(
    SHIPPING_APPLY_PICKUP_NAME,
    SHIPPING_APPLY_PICKUP_CRON,
    async () => {
      const queued = await pickUpApplies(meta, (input) => jobs.enqueue(input));
      if (queued > 0) app.log.info({ queued }, 'shipping: bought labels picked up again');
    },
    { jitterMs: 30_000 },
  );
  jobs.scheduler.registerSchedule(
    PAYMENTS_RECORD_PICKUP_NAME,
    PAYMENTS_RECORD_PICKUP_CRON,
    async () => {
      const queued = await pickUpRecordings(meta, (input) => jobs.enqueue(input));
      if (queued > 0) app.log.info({ queued }, 'payments: recordings picked up again');
    },
    { jitterMs: 30_000 },
  );
  // Rules that could never start on a SQLite database before are held back once; the scan waits for it, the start of the server does not.
  const firstStarts = createFirstStarts({ meta, manager, manageGrant: PERMISSIONS.automationsManage, hub: app.realtime, logger: app.log });
  // What was worked out from people removed before 0.4.20 is worked out again once; a database that cannot be read then, within the hour it can.
  const workedOutAgain = createWorkedOutAgain({ meta, manager, logger: app.log });
  // What add-ons still hold of people removed while they didn't say what their rows hold: once for each, whenever one says it.
  const letGo = { storage, calendars: calendarSync, changed: (connectionId: string, table: string) => invalidateWidgetData(app, connectionId, table) };
  const copiesLeft = createCopiesLeft({ meta, manager, logger: app.log, letGo, enqueue: (input) => jobs.enqueue(input) });
  // The job that makes sure of what those rows let go of: here, as a server without the public API empties them too.
  registerLetGoJob(jobs.registry, { meta, manager, ...letGo });
  if (opts.demo === undefined) {
    app.addHook('onReady', async () => {
      void firstStarts.settle();
      void workedOutAgain.settle();
      void copiesLeft.settle();
      void warnOfBinlogs({ manager, logger: app.log });
      void warnOfClocks({ meta, manager, logger: app.log });
      // Erasures that gave up because an earlier server could not read their list.
      takeUpPlans(meta, env.ADMINIUM_SECRET, Date.now()).then(
        (taken) => taken > 0 && app.log.info({ erasures: taken }, 'erasures that had given up go on'),
        (error: unknown) => app.log.warn({ err: error }, 'erasures that had given up could not be looked at'),
      );
    });
    jobs.scheduler.registerSchedule('privacy.worked-out-again', '23 * * * *', () => workedOutAgain.settle(), { jitterMs: 60_000 });
    jobs.scheduler.registerSchedule('privacy.copies-left', '41 * * * *', () => copiesLeft.settle(), { jitterMs: 60_000 });
  }
  jobs.scheduler.registerSchedule(
    AUTOMATION_SCHEDULE_SCAN_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      const tick = await scanDueSchedules({
        meta,
        manager,
        enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
        log: app.log,
        firstStarts,
      });
      if (tick.runsStarted > 0 || tick.capped > 0) app.log.info(tick, 'automation schedule tick');
    },
    { jitterMs: AUTOMATION_SCHEDULE_JITTER_MS },
  );

  // A figure crossing its line: due checks claimed every minute, each one a job of its own.
  registerFigureCheckHandler(jobs.registry, { meta, manager, enqueue: (input: EnqueueJobInput) => jobs.enqueue(input), hub: app.realtime });
  jobs.scheduler.registerSchedule(
    FIGURE_SCAN_NAME,
    AUTOMATION_POLL_CRON,
    async () => {
      const tick = await scanDueFigures({ meta, enqueue: (input: EnqueueJobInput) => jobs.enqueue(input) });
      if (tick.started > 0 || tick.waiting > 0) app.log.info(tick, 'automation figure tick');
    },
    { jitterMs: FIGURE_SCAN_JITTER_MS },
  );

  // The Insights cards' lines, read once a night over the boards shown lately (`jobs/insights.ts`).
  registerInsightsHandler(jobs.registry, { meta, manager, written: widgetDataCache });
  jobs.scheduler.registerSchedule(INSIGHTS_SCHEDULE_NAME, insightsCron(), async () => jobs.enqueue({ kind: INSIGHTS_JOB_KIND, payload: {}, dedupeKey: INSIGHTS_SCHEDULE_NAME, maxAttempts: 1 }));

  const undoStore = new UndoStore();

  /**
   * THE DESKTOP AUTO-LOGIN DOOR — the one route in the
   * product that mints a super-admin session without a password.
   *
   * Both conditions are load-bearing, and the AND is the point:
   *
   * - `ADMINIUM_RUNTIME=desktop` — registers this "only when" the Electron shell
   *  is the wrapper. Every other deployment (self-host, Docker, npx, and every
   *  test that does not opt in) composes a server with NO such route:
   *  `/auth/desktop-session` 404s there, which is a stronger guarantee than any
   *  runtime check inside a handler could make.
   *  - a boot token — a desktop boot without one has nothing to exchange, so the
   *    route would be an unreachable surface. A fresh token is minted per boot;
   *    absence means the shell chose not to (or could not), and the app lands on
   *    the normal login screen.
   *
   * The mirror runs first so the route's own policy gate reads THIS boot's
   * answer rather than the last one's.
   */
  /*
   * The desktop app's classic server, as against a project folder it opened.
   * The share panel, the local and demo databases, and backup and restore act
   * on the classic server's own data folder and its `config.json`; with a
   * project open they would act on the wrong instance (a restore would unpack
   * over a folder nobody is looking at), so a project's server has none of them.
   * Sharing a project and exporting it are the app's own, in its main process.
   */
  const desktopClassic = env.ADMINIUM_RUNTIME === 'desktop' && opts.project === undefined;
  // A shared project's door takes the token it was handed, and signs in that project's owner; it never reads the
  // environment, which every program this server starts is given.
  const desktopSession =
    env.ADMINIUM_RUNTIME !== 'desktop'
      ? null
      : opts.shared !== undefined
        ? opts.shared.ownerToken === undefined
          ? null
          : { bootToken: opts.shared.ownerToken, projectOwner: true as const }
        : env.ADMINIUM_BOOT_TOKEN !== undefined
          ? { bootToken: env.ADMINIUM_BOOT_TOKEN }
          : null;
  if (env.ADMINIUM_RUNTIME === 'desktop' && env.ADMINIUM_DESKTOP_SINGLE_USER !== undefined) {
    await mirrorDesktopSingleUser(meta, env.ADMINIUM_DESKTOP_SINGLE_USER);
  }

  /**
   * The share panel, behind gate 1 of `routes/desktop-lan/index.ts`.
   *
   * ONE condition, unlike the boot-token door above, and the asymmetry is
   * deliberate. That route needs a token to exchange, so a desktop boot without
   * one has nothing to serve. This one reports on the SOCKET this process is
   * bound to, which every desktop boot has — including (especially) a
   * loopback-only one, where the honest answer `active: false` is what tells the
   * panel that a toggle the user flipped has not taken effect.
   */
  const desktopLan = desktopClassic;

  /**
   * The two server-side source cards — "Create a new local database" (card
   * 1) and "Explore the demo database" (card 4).
   *
   * Both are gated on the runtime for the same reason, and it is not the reason:
   * neither mints a credential, and both do exactly what `POST /connections`
   * does, under the same `system:connections:manage` grant. What makes them
   * desktop-only is their SUBJECT. Both write into `<dataDir>/databases/`, a
   * directory that exists because the Electron shell created it and passed
   * `ADMINIUM_DATA_DIR`. On Docker that path is inside a container, so a
   * database created there is one the user can neither find with a file dialog,
   * back up, nor delete — a button that appears to work and produces something
   * unreachable.
   *
   * The demo carries a second condition, and it is load-bearing in the same way
   * the boot token is for: with no seed script there is nothing to run, so the
   * route would be an unreachable surface and the wizard hides the card instead
   * of offering a demo it cannot seed.
   */
  const desktopLocalDb = desktopClassic;
  // `demoSeedScriptPath` rather than the condition inline: `/system/info`'s
  // `desktopDemo` flag reports whether this route exists, and the wizard gates
  // its fourth source card on that answer. Two spellings of one condition is a
  // card that offers a 404 (or hides a working one) the day they diverge.
  const seedScriptPath = demoSeedScriptPath(env);
  const desktopDemo = seedScriptPath === null ? null : { seedScriptPath };

  /**
   * The backup, behind gate 1 of `routes/desktop/index.ts` (the route's own
   * header documents gates 2 and 3 — loopback peer, then `settings:manage`).
   *
   * One condition, like the LAN panel and for the same reason: every desktop
   * boot has data to back up. What makes it desktop-only is `<dataDir>/backups`
   * and `config.json` — self-host's answer to "back up my instance" is
   * `adminium export-zip` plus whatever backs up its Postgres.
   *
   * `metaPath` is derived rather than passed because makes it an invariant: the
   * meta store is ALWAYS local SQLite on desktop (`ADMINIUM_META_DSN=
   * sqlite:<dataDir>/meta.db`), even when the source DB is a remote Postgres.
   * `metaStore.url` is therefore the one true answer to "which file is the live
   * meta store", and asking the caller to repeat it would let the two drift —
   * the backup would snapshot a file the server is not using.
   */
  const desktopBackup = desktopClassic;

  /**
   * The capability grant table, behind gate 1 of
   * `routes/desktop-capabilities/index.ts`. One condition, like its siblings:
   * every desktop boot can install an app that declares a capability, so the
   * consent/revoke door and the grant reader the `CapabilityHost` calls both
   * need to exist. Off-desktop there is no host and no hardware, so answer there
   * is "every capability `unavailable`" — a claim the SPA makes, not a grant
   * table.
   */
  const desktopCapabilities = env.ADMINIUM_RUNTIME === 'desktop';

  /**
   * The local bridge (`routes/bridge`), which lets adminium.dev hand this
   * instance a connection string instead of dead-ending at "copy this command".
   *
   * OFF unless `ADMINIUM_BRIDGE_ORIGINS` names the origins allowed to do it —
   * `adminium --bridge` is the only thing that sets it. Absent, the routes are
   * never registered, so there is no door to probe rather than a door that
   * refuses. The pairing code is minted here, once per boot: a code that
   * survived a restart would be a long-lived shared secret sitting in a file,
   * which is precisely what a consent token must not be.
   */
  const bridge =
    env.ADMINIUM_BRIDGE_ORIGINS === undefined
      ? null
      : { origins: env.ADMINIUM_BRIDGE_ORIGINS, pairingCode: createPairingCode(), store: createBridgeStore() };

  /*
   * The public API's runtime gate, created here rather than beside the public
   * routes because BOTH namespaces need it: `routes/public` reads it on every
   * request, and `routes/public-admin` must be able to invalidate it the moment
   * an operator flips the toggle — otherwise the control appears not to work
   * for a cache TTL and invites a second click.
   */
  /*
   * The key resolver, for the same reason. `routes/public` resolves every
   * request through it; `routes/public-admin` must empty it on revoke, rotate
   * and scope edit. It used to be built inside the public plugin, where the
   * admin routes' `invalidateResolver` could not reach it, so a revoked key
   * kept working for up to the cache TTL.
   */
  const publicViews = createPublicViews(meta);
  // What each site app's site may read and write, compiled once for the door, Studio and the Designer's canvas alike.
  const siteScopes = createSiteScopes({
    meta,
    modelOf: async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    tenantConfigOf: async (connectionId) => (await connectionTenantConfig(meta, connectionId)) ?? undefined,
    warn: (fields, message) => app.log.warn(fields, message),
  });
  const publicResolver = createPublicResolver(meta, publicViews);
  /** The key an app's customers read with on a database, resolved as the public API does; null when there is none. */
  const customerKeyOf = async (appKey: string, connectionId: string) => {
    const stored = await publicKeysRepo(meta).newestLiveByAppAndConnection(appKey, 'customer', connectionId);
    return stored === null || stored.managedBy !== appKey ? null : ((await publicResolver.resolveId?.(stored.id)) ?? null);
  };
  // The classrooms browser keys name (`public-api/classrooms.ts`): read by the public routes, reloaded by the key admin.
  const publicClassrooms = createClassroomIndex({ list: () => publicKeysRepo(meta).listWithClassrooms() });
  app.addHook('onClose', async () => publicClassrooms.close());
  app.addHook('onClose', async () => packedFiles.close());
  // On the root, so the core backstop (`plugins/core.ts`) and every public route read the same rooms.
  app.decorate('classroomSeatsAt', (ip: string) => publicClassrooms.seatsAt(ip));
  // Saving endpoints and making keys: one service for the API keys page and
  // the app installer, so both check against the same views.
  const endpointService = createEndpointService({
    meta,
    viewFor: publicViews.viewFor,
    tenantConfigOf: async (connectionId) => (await connectionTenantConfig(meta, connectionId)) ?? undefined,
    invalidate: (keyId) => {
      publicResolver.invalidate(keyId);
    },
  });
  /*
   * What `/api-docs` lists. Memoized for ≤ 30 s and emptied by the
   * same events that empty the key cache, since both answer "what may a key
   * call?".
   */
  const apiCatalogue = createApiCatalogue(metaCatalogueSource(meta, (id) => publicViews.viewFor(id)), {
    onError: (connectionId, error) => {
      app.log.warn({ err: error, connectionId }, 'api-docs: a connection was left out; its schema could not be read');
    },
  });
  // Another process's revoke or endpoint save reaches this one's key cache on
  // the gate's next refresh.
  const publicRevision = publicApiStateRepo(meta);
  const watchPublicRevision = createRevisionWatch(
    () => publicRevision.read(),
    () => {
      publicResolver.invalidate();
      apiCatalogue.invalidate();
    },
  );
  /*
   * "Requests · 24h". Counted in memory, flushed every minute and on
   * shutdown by adding to the hour's stored bucket.
   */
  const publicStatsRepo = publicRequestStatsRepo(meta);
  const publicStats = createRequestStats({
    nothing: opts.demo !== undefined,
    add: (count) => publicStatsRepo.add(count),
    onError: (error) => {
      app.log.warn({ err: error }, 'public API request counts could not be written; this minute is dropped');
    },
  });
  /*
   * Visitor counting: views of landing pages and forms per day, and at "Per
   * visitor" the pages one visitor saw. Counted in memory by the doors,
   * flushed every minute and on shutdown (`views/counter.ts`).
   */
  const counting = await createCounting({ meta, secret: env.ADMINIUM_SECRET, log: app.log, trustProxy: env.ADMINIUM_TRUST_PROXY, nothing: opts.demo !== undefined });
  // The country table, read and checked whole once: a missing or damaged one is said here, once.
  startCountryTable(app.log);
  // Every public page's HTML notes where its visitor came from (`views/arrival.ts`), for its first counted read.
  if (!app.hasDecorator('noteArrival')) app.decorate('noteArrival', ((request, doors) => counting.arrivals.note(request, doors)) satisfies NoteArrival);
  const publicGate = createPublicApiGate({
    read: async () => {
      await watchPublicRevision();
      return (await settingsRepo(meta).get('publicApi.enabled')) === true;
    },
  });
  /*
   * The documentation page's own switch, through the same
   * fail-closed, short-TTL gate: the catalogue answers strangers too.
   */
  const docsGate = createPublicApiGate({
    read: async () => (await settingsRepo(meta).get('publicApi.docsEnabled')) === true,
  });

  await app.register(
    async (api) => {
      await api.register(peopleAccountsRoutes(personLinkDeps));
      await api.register(peopleImportRoutes({ ...personLinkDeps, storage, enqueue: (input) => jobs.enqueue(input) }));
      await api.register(calendarFeedRoutes({ meta, secret: env.ADMINIUM_SECRET, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId) }));
      await api.register(statusLinkRoutes({ ...statusReads, secret: env.ADMINIUM_SECRET, reach: mailDoorFacts, caps: statusCaps }));
      await api.register(statusAnswerStaffRoutes({ ...statusReads, key: statusDoorKey, answers: statusAnswers }));
      await api.register(pinStaffRoutes({ ...pinReads, door: pinDoor }));
      await api.register(leaveRoutes({ meta, manager, writes: recordWrites, secret: env.ADMINIUM_SECRET, viewFor: (connectionId) => factsViewFor(meta, connectionId), feed: leaveFeed }));
      await api.register(deskRoutes({ meta, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId), deskExport }));
      await api.register(deskVerbRoutes({ meta, manager, viewFor: (connectionId) => factsViewFor(meta, connectionId), staff: deskStaff, macros: deskMacros, held: deskHeld, merge: deskMerge, spam: deskSpam, cc: deskCc, confirmAsk: deskConfirmAsk }));
      // Another service's requests at a desk, by a key with the desk's intake right alone.
      await api.register(deskIntakeRoutes({ meta, viewFor: (connectionId) => factsViewFor(meta, connectionId), target: (readerKey) => deskMail.target(readerKey), door: deskCustomers }));
      if (desktopSession !== null) {
        await api.register(desktopSessionRoutes({ meta, ...desktopSession }));
      }
      // AFTER `rbacPlugin` above, which is what `app.rbac.require` needs to
      // exist at registration time — the reason this lives here and not in
      // `buildServer`'s route block, where `settingsManage` could not be
      // enforced at all.
      if (desktopLan) {
        await api.register(desktopLanRoutes({ meta, env }));
      }
      // Also after `rbacPlugin`: both guard on `system:connections:manage`.
      if (desktopLocalDb) {
        await api.register(desktopLocalDbRoutes({ manager, dataDir: env.ADMINIUM_DATA_DIR }));
      }
      if (desktopDemo !== null) {
        await api.register(
          desktopDemoRoutes({
            manager,
            dataDir: env.ADMINIUM_DATA_DIR,
            seedScriptPath: desktopDemo.seedScriptPath,
          }),
        );
      }
      // Also after `rbacPlugin`: guards on `system:settings:manage`.
      if (desktopBackup) {
        await api.register(
          desktopRoutes({
            meta,
            crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
            dataDir: env.ADMINIUM_DATA_DIR,
            metaPath: sqlitePathFromUrl(opts.metaStore.url),
          }),
        );
      }
      // Also after `rbacPlugin`: all three verbs guard on `system:settings:manage`.
      if (desktopCapabilities) {
        await api.register(desktopCapabilityRoutes({ meta }));
      }
      // Also after `rbacPlugin`: both verbs guard on `system:settings:manage`.
      // Registered only when a host exists to perform the restart the relocation
      // ends in — see `routes/meta/index.ts`.
      if (opts.onMetaRelocated !== undefined) {
        await api.register(
          metaRoutes({
            metaStore: opts.metaStore,
            env,
            onMetaRelocated: opts.onMetaRelocated,
          }),
        );
      }
      // The rest of `/setup` is registered in `buildServer` (routes/setup/index.ts);
      // these two need the composed env and the relocation host, which only exist
      // here. They gate on the same once-only setup window — see routes/setup/store.ts.
      await api.register(
        setupStoreRoutes({
          service: createSetupService({ meta, hashPassword, tokenRequired: opts.setupTokenRequired, policy: app.trialPolicy }),
          env,
          ...(opts.onMetaRelocated === undefined ? {} : { onMetaRelocated: opts.onMetaRelocated }),
        }),
      );
      if (bridge !== null) {
        await api.register(
          bridgeRoutes({
            meta,
            origins: bridge.origins,
            pairingCode: bridge.pairingCode,
            store: bridge.store,
            version: APP_VERSION,
          }),
        );
      }
      await api.register(
        connectionsRoutes({
          manager,
          meta,
          // Every key's compiled scope carries the connection's zone and currency.
          onTenantChanged: (connectionId) => {
            publicResolver.invalidate();
            apiCatalogue.invalidate();
            void recordWaitingMembers(connectionId).catch((error: unknown) => app.log.warn({ err: error, connectionId }, 'memberships: the waiting sample members could not be recorded'));
          },
        }),
      );
      // "Connect Supabase": the operator hand-off. Registered always; a provider whose variable is unset answers 404.
      await api.register(
        connectRoutes({
          env,
          manager,
          meta,
          redeemCa: opts.connectSeam?.redeemCa,
          redeemTimeoutMs: opts.connectSeam?.redeemTimeoutMs,
          now: opts.connectSeam?.now,
        }),
      );
      await api.register(schemaRoutes({ manager, meta }));
      // The answers a column accepts, named once. Registered
      // beside the schema routes because a list and the rule that names it are
      // edited with the same grant.
      await api.register(optionListsRoutes({ meta }));
      // The rules that hand rows to an add-on's ledger: read by its rules page, drawn and switched by the owner.
      await api.register(ledgerRoutes({ manager, meta, ledgers, writes: recordWrites }));
      await api.register(adjustRuleRoutes({ manager, meta, ledgers, crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET) }));
      // One typed code looked up across an add-on's code tables, as the caller reads them.
      await api.register(addOnLookUpRoutes({ manager, meta }));
      // A pass read at the desk: whether whoever holds it may come in now, or why not.
      await api.register(passRoutes({ manager, meta }));
      await api.register(addOnCodesRoutes({ manager, meta }));
      // What staff are told of the rows a screen shows, in an add-on's stock words: the figure for who reads the stock.
      await api.register(wordsRoutes({ manager, meta, ledgers }));
      // What an add-on's own page may read and write: its tables, the reader's grants on each, the tables that hand it rows.
      await api.register(addOnKitRoutes({ meta }));
      // The files a page that opens without a signal may leave on a phone, for whoever asks.
      await api.register(offlineRoutes({ meta, store: addOnStore }));
      // A forms add-on's results, counted over every answer, under its read grant on the answers.
      await api.register(formSummaryRoutes({ meta, manager }));
      await api.register(
        schemaDdlRoutes({ manager, meta, crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET) }),
      );
      // What the data routes offer to the document routes below: a row nobody has saved, tried and rolled back.
      const unsaved: UnsavedRows = { tryRow: null };
      await api.register(dataRoutes({ manager, meta, undoStore, files: fileReconciler, writes: recordWrites, removeSpecial: createSpecialRemover(specialRows), secret: env.ADMINIUM_SECRET, hub: jobs.hub, unsaved }));
      // M7 data-io + reports/notifications: exports and imports share
      // the jobs pipeline wired above; scheduled reports ride the same registry
      // via the poll schedule below.
      const enqueueDataIo = (input: EnqueueJobInput) => jobs.enqueue(input);
      await api.register(exportsRoutes({ meta, manager, storage, enqueue: enqueueDataIo }));
      await api.register(leaveReportRoutes({ meta, crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET), storage, viewFor: (connectionId) => factsViewFor(meta, connectionId), enqueue: enqueueDataIo }));
      await api.register(importsRoutes({ meta, manager, storage, enqueue: enqueueDataIo, writes: recordWrites }));
      await api.register(notificationsRoutes({ meta, hub: jobs.hub }));
      await api.register(summariesRoutes({ meta, manager, secret: env.ADMINIUM_SECRET }));
      await api.register(scheduledReportsRoutes({ meta, manager }));
      // Milo's changes to a board, and their Undo.
      await api.register(boardChangesRoutes({ meta, onPageChanged: () => { columnBlocks.clear(); } }));
      // `onRulesChanged` is what keeps the matcher's in-memory index honest:
      // a rule saved through this route is matched by the next write.
      await api.register(
        automationsRoutes({
          meta,
          manager,
          secret: env.ADMINIUM_SECRET,
          policy: app.trialPolicy,
          enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
          onRulesChanged: () => automations.matcher.onRulesChanged(),
          runner: { storage, hub: jobs.hub, writes: recordWrites, leadSources: companyFillDeps, ledgers, texts: () => sms.texts ?? undefined },
          // The steps installed add-ons give: offered in the builder, judged at the save, read again by a test run.
          installs: () => addOnInstalls.fresh(),
          // A Send text step says "connect a provider first" when none is.
          textsConnected: async () => (await sms.service.view())?.keyReadable === true,
        }),
      );
      await api.register(automationRunsRoutes({ meta }));
      await api.register(
        emailTemplatesRoutes({
          meta,
          storage,
          reachesRecord: fileRecordCheck(meta, manager),
          cancelRunningJob: (jobId) => jobs.worker.requestCancel(jobId),
          // A campaign to a table's people: its tables, the consent log, and the declared column following the log.
          audience: { manager, consent, mirror: (event) => consentMirror.mirrorEvent(event) },
          // Its sender checks, before a send is made: the same ones the run asks at its first batch.
          marketing: marketingMail,
        }),
      );
      // The authored `/invoices` surface — the same deps shape as the
      // email documents; rendering is a later wave's.
      await api.register(invoicesRoutes({ meta, paymentSources }));
      // The authored `/report-builder` surface — the same deps shape as the
      // invoice documents. NOT scheduled reports.
      await api.register(reportDocumentsRoutes({ meta }));
      await api.register(generateRoutes({ manager, meta }));
      await api.register(schemaImportRoutes());
      // The block cache is derived from page config, so a page write must drop
      // it — otherwise a column configured as a file column is invisible to the
      // next upload for up to 30 seconds.
      await api.register(
        pagesRoutes({
          meta,
          onPageChanged: () => { columnBlocks.clear(); },
          // A page whose connection is gone still loads; it just knows no grants.
          // Never waits on the source: a page draws its buttons from what is known.
          tablePrivileges: async (id) => manager.connections.findById(id).then((row) => (row === null ? null : manager.knownTablePrivileges(row))),
          installs: () => addOnInstalls.fresh(),
          // An add-on's action beside Edit on a declared kind of table (a companies table's "Fill in details").
          recordActions: (asker, view, tableId) => recordActionsFor({ meta, manifests: appManifests, runtime: () => addOnRuntime }, asker, view, tableId),
        }),
      );
      if (project !== null) {
        await api.register(
          projectRoutes({
            project,
            ...(projectCode === null || projectActions === null || projectClient === null
              ? {}
              : {
                  code: {
                    runtime: projectCode,
                    actions: projectActions,
                    client: projectClient,
                    pageProblems: () => pageProblems,
                  },
                }),
          }),
        );
      }
      // ⌘K global search: pages by title + records via the crud quick-search
      // path, RBAC/PII-filtered like the data routes.
      await api.register(searchRoutes({ manager, meta }));
      // Towns by name from the list this server ships, and the way between stops.
      await api.register(geoRoutes({ meta }));
      await api.register(widgetDataRoutes({ manager, meta, cache: widgetDataCache, calendarCounts: (connectionId, tableId) => calendarSync.connectionCounts(connectionId, tableId), leave: () => leaveRuntime }));
      await api.register(
        // `emailKey` is passed explicitly rather than letting the route derive it
        // from `process.env`: the composition root already holds the parsed env,
        // and a route reading process.env directly is invisible to the desktop and
        // CLI wrappers that build their own Env.
        settingsRoutes({ meta, emailKey: emailSecretKey(env.ADMINIUM_SECRET), policy: app.trialPolicy }),
      );
      // Errors of this server's browsers, and what was sent to its operator (`error-reports/reports.ts`).
      await api.register(errorReportRoutes({ accountUrl: env.ADMINIUM_OPERATOR_ACCOUNT_URL ?? null }));
      // "Allow databases on this server": a Super Admin's switch the operator can lock off. Read
      // now, so the guard counts it from the first request; a store not migrated yet holds nothing on.
      const localDatabases = createLocalDatabases({
        meta,
        mode: localDatabasesMode(env),
        policy: app.trialPolicy,
        hosts: env.ADMINIUM_DATABASE_HOSTS,
        loopbackRefused: manager.blockLoopback,
        apply: (on) => {
          manager.localDatabases = on;
        },
      });
      await localDatabases.load().catch((error: unknown) => {
        app.log.warn({ err: error }, 'the “Allow databases on this server” switch could not be read at boot');
      });
      await api.register(localDatabasesRoutes({ meta, localDatabases }));
      // Branding rides with settings but owns the bytes half (logo storage)
      // and the two PUBLIC reads the sign-in screen paints itself with.
      await api.register(brandingRoutes({ meta, storage }));
      // Files (37 Appendix C). The upload route asks `columnBlocks` for the
      // named column's `file` block — its allowlist, its cap, its destination
      // and the reference shape to hand back.
      await api.register(
        filesRoutes({
          meta,
          storage,
          storageCrypto,
          // A mail's file: served once a row has it, a checked picture shown and anything else a download.
          mailFileServed: (fileId) => mailFiles.servedAs(fileId),
          uploadMaxBytes: caps?.uploadMaxBytes ?? null,
          // A file held only in a column the reader's role does not read is not theirs.
          hiddenFile: hiddenFileCheck(meta, manager),
          // …and a file of a record its reader's role does not reach is not theirs either.
          reachesRecord: fileRecordCheck(meta, manager),
          // A read-logged table's file: its content is logged first.
          loggedFile: loggedFileCheck(meta, manager),
          // An app's own file column first (its rule, read fresh), then a page's block.
          columnFileBlock: async (input) => (await ruledFileColumn(meta, input)) ?? columnBlocks.forColumn(input),
          tableIdOf: (connectionId, table) => tableIdOf(meta, connectionId, table),
          // A picture every visitor sees takes no file larger than one served to them.
          publicPicture: (input) => publicPictureColumn(meta, input),
          // A column of product assets every visitor loads takes no file larger than its kind's public cap.
          publicAsset: (input) => publicAssetColumn(meta, input),
          // A file a record keeps in an app's own file column changes only with its record.
          heldByRecord: fileHeldCheck(meta, manager),
          // A file a record keeps in a secret column is copied by nobody; in a personal one, into no other table.
          privateFile: privateFileCheck(meta, manager),
          // A "used in" list asks for a column the caller's role reads, and names each record as their grid does.
          columnReadable: columnReadCheck(meta),
          recordLabels: recordLabelsOf(meta, manager),
          // The sidecar half: `config.attachments` narrows the allowlist, the
          // cap and the destination for an upload that names no column, and
          // enforces the per-record count.
          pageAttachments: (input) => columnBlocks.attachmentsFor(input.connectionId, input.table),
        }),
      );
      /*
       * Adminium Studio, forwarded: an add-on page's presets, credits and runs, as the person,
       * behind `ai.make`. Registered whether or not Studio is on: off, each route answers 404 `STUDIO_OFF`.
       */
      await api.register(
        aiStudioRoutes({
          meta,
          storage,
          config: studioConfig(env),
          uploadMaxBytes: caps?.uploadMaxBytes ?? null,
          // The files routes' own read rule: a picture is sent only by someone who may read it.
          hiddenFile: hiddenFileCheck(meta, manager),
          reachesRecord: fileRecordCheck(meta, manager),
          privateFile: privateFileCheck(meta, manager),
          ...(opts.studioSeam === undefined ? {} : opts.studioSeam),
        }),
      );
      /*
       * Documents — the register, its bytes and the mappings.
       *
       * Registered UNCONDITIONALLY, like the add-on routes above and for the
       * same reason: `GET /documents/providers` is what the record page asks
       * to decide whether to draw a Documents panel at all, and a
       * conditionally-registered route would 404 there instead of answering
       * `{installed: false}` — a 404 being indistinguishable from "this build
       * is too old".
       */
      await api.register(
        documentRoutes({
          meta,
          storage,
          manager,
          runtime: () => addOnRuntime,
          // An app's staff screen draws through the same pipeline as every other door.
          pipeline: documents,
          unsaved,
          enqueue: (input) => jobs.enqueue(input as never),
        }),
      );
      // Storage destinations. Its own grant, `storage.manage`, and the
      // resolver instance the store itself uses — so a credential edit
      // invalidates the driver the next upload gets.
      await api.register(
        storageRoutes({
          meta,
          storageCrypto,
          destinations: destinationResolver,
          enqueue: (input) => jobs.enqueue(input),
          scanner: { scanner: fileScanner, checkHost: (host) => checkSmtpHost(host), strictNetwork: manager.networkPolicy === 'strict' },
        }),
      );
      // Studio → Payments. Its own three keys; setup changes are for a
      // signed-in person only (the routes refuse an API key).
      await api.register(
        paymentsRoutes({
          meta,
          manifests: appManifests,
          runtime: () => addOnRuntime,
          networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
          desktop: env.ADMINIUM_RUNTIME === 'desktop',
          trustProxy: env.ADMINIUM_TRUST_PROXY,
          policy: app.trialPolicy,
        }),
      );
      // Connected accounts: the staff doors on a row and on an install, and the fixed address a provider sends a person back to.
      await api.register(
        connectedAccountRoutes({
          meta,
          crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
          accounts: connectedAccounts,
          maskedColumns: async (connectionId, tableId) => {
            const view = await factsViewFor(meta, connectionId);
            if (view === null || !view.model.tables.some((one) => one.id === tableId)) return new Set<string>();
            return new Set([...view.table(tableId).columns.entries()].filter(([, column]) => column.masked === true).map(([name]) => name));
          },
          lastSyncedOf: (accountId) => calendarSync.lastSyncedOf(accountId),
          reachedRow: async (request, connectionId, tableId, row, action) => {
            const view = await factsViewFor(meta, connectionId);
            if (view === null || !view.model.tables.some((one) => one.id === tableId)) return null;
            const table = view.table(tableId);
            if (table.primaryKey.length !== 1) return null;
            let pk;
            try {
              pk = parseRecordId(table, row);
            } catch {
              return null;
            }
            const limits = await rowLimitContextOf(meta, await app.rbac.resolve(request), connectionId, view.model);
            const { db } = await manager.data(connectionId);
            const found = limits === null ? await fetchByPk(db, table, pk) : await fetchVisible(limits, db, table, pk, action);
            return found === undefined ? null : { rowKey: rowKeyOf(table, found as Record<string, unknown>) };
          },
        }),
      );
      await api.register(connectCallbackRoutes());
      // Where Microsoft and Google send a mailbox sign-in back: no session is read there.
      await api.register(mailboxes.callbackRoutes());
      await api.register(booksRoutes(books));
      // The calendar sync: where a calendar service calls, and what the desk asks.
      await api.register(calendarHookRoutes({ sync: calendarSync }));
      await api.register(
        calendarDeskRoutes({
          meta,
          sync: calendarSync,
          accounts: connectedAccounts,
          maskedColumns: async (connectionId, tableId) => {
            const view = await factsViewFor(meta, connectionId);
            if (view === null || !view.model.tables.some((one) => one.id === tableId)) return new Set<string>();
            return new Set([...view.table(tableId).columns.entries()].filter(([, column]) => column.masked === true).map(([name]) => name));
          },
          ownColumns: async (connectionId, tableId) => {
            const view = await factsViewFor(meta, connectionId);
            if (view === null || !view.model.tables.some((one) => one.id === tableId)) return [];
            return (view.table(tableId).table?.belongs ?? []).flatMap((way) => ('column' in way && way.person === undefined ? [way.column] : []));
          },
          reachedRow: async (request, connectionId, tableId, row, action) => {
            const view = await factsViewFor(meta, connectionId);
            if (view === null || !view.model.tables.some((one) => one.id === tableId)) return null;
            const table = view.table(tableId);
            if (table.primaryKey.length !== 1) return null;
            let pk;
            try {
              pk = parseRecordId(table, row);
            } catch {
              return null;
            }
            const limits = await rowLimitContextOf(meta, await app.rbac.resolve(request), connectionId, view.model);
            const { db } = await manager.data(connectionId);
            const found = limits === null ? await fetchByPk(db, table, pk) : await fetchVisible(limits, db, table, pk, action);
            return found === undefined ? null : { rowKey: rowKeyOf(table, found as Record<string, unknown>) };
          },
        }),
      );
      // Where a payment service calls back: no session, the signature is the gate.
      await api.register(
        paymentWebhookRoutes({
          meta,
          providerFor: paymentProviderLookup,
          enqueue: (input) => jobs.enqueue(input),
          notices: paymentNotices,
          onMoneyMoved: periodMoneyHeard,
          claimMembership: (input) =>
            claimMembershipEvent({ meta, subscriptionFor: subscriptionLookup, enqueue: (job) => jobs.enqueue(job), onDecline: (address) => cardTesting.noteAddressDecline(address, 1) }, input),
        }),
      );
      // The video service: a lesson editor's upload for one record's column, and where the service calls back.
      if (video !== undefined) {
        await api.register(
          videoRoutes({
            video,
            tableIdOf: (connectionId, table) => tableIdOf(meta, connectionId, table),
            columnOf: async (connectionId, tableId, column) => {
              const view = await factsViewFor(meta, connectionId);
              if (view === null || !view.model.tables.some((one) => one.id === tableId)) return null;
              // A film goes only in a file column: one a page plays (`media`), judged as its files are.
              const found = view.table(tableId).columns.get(column);
              return found === undefined || found.file === undefined ? null : { name: column };
            },
            // The record there, and one the person's role reaches for this action.
            meta,
            storage,
            mayReadFile: fileReadRule({ hiddenFile: hiddenFileCheck(meta, manager), reachesRecord: fileRecordCheck(meta, manager) }).canRead,
            publicOrigin: () => env.ADMINIUM_PUBLIC_ORIGIN,
            secret: env.ADMINIUM_SECRET,
            reachesRecord: async (request, record, action) => {
              const view = await factsViewFor(meta, record.connectionId);
              if (view === null || !view.model.tables.some((one) => one.id === record.table)) return false;
              const table = view.table(record.table);
              let pk;
              try {
                pk = parseRecordId(table, record.recordId);
              } catch {
                return false;
              }
              const limits = await rowLimitContextOf(meta, await app.rbac.resolve(request), record.connectionId, view.model);
              const { db } = await manager.data(record.connectionId);
              const found = limits === null ? await fetchByPk(db, table, pk) : await fetchVisible(limits, db, table, pk, action);
              return found !== undefined;
            },
          }),
        );
        await api.register(videoWebhookRoutes({ video, meta, storage, secret: env.ADMINIUM_SECRET }));
      }
      // Where a carrier calls back about a parcel: no session, the token in its address is the gate.
      await api.register(shippingWebhookRoutes({ meta, manifests: appManifests, secret: env.ADMINIUM_SECRET, enqueue: (input) => jobs.enqueue(input) }));
      // Where a mail service tells of bounces, spam reports and its own unsubscribes: no session, its own proof is the gate.
      await api.register(mailNoticeRoutes({ meta, secret: env.ADMINIUM_SECRET, consent, onOutboxBounce: (report) => outboxSender.markUndelivered(report, new Error('The mail service says this message bounced.')), onDeskBounce: (messageId, at) => deskMail.noticed(messageId, 'bounced', 'notice', at), networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY }));
      // Studio → Text messages, and the door a provider hands texts and reports to. Its token is scrubbed from the request log (`log-scrub.ts`).
      await api.register(sms.settingsRoutes());
      await api.register(sms.consoleRoutes());
      // Mail that came in and could not be acted on, under the grant the mail server's settings are.
      await api.register(mailInboundRoutes({ inbound: inboundEvents.core, manageGrant: PERMISSIONS.settingsManage }));
      // Settings → Mailboxes: connect, change and remove the mailboxes this server reads, and their health.
      await api.register(mailboxes.routes());
      // Settings → Mailboxes → Resend: the Resend account this server receives mail through.
      await api.register(resend.routes());
      await api.register(textMarketing.routes());
      // Texts → Conversations, the replies switches, and "Send a text" on a record, read under the person's row limits.
      await api.register(sms.conversationRoutes({ recordPhone: recordPhoneReader({ meta, manager, resolve: (request) => app.rbac.resolve(request) }) }));
      await api.register(inboundEvents.doorRoutes());
      // Refunding a payment: what the dialog shows, and the confirm step.
      await api.register(paymentRefundRoutes(paymentRefundDeps));
      // Admin → Payments → Memberships, and the member panel; a refund goes through the refund flow as the person who asked.
      await api.register(
        membershipStaffRoutes({
          meta,
          sources: paymentSources,
          actions: { ...membershipDeps, appName: withdrawalMoney.appName, hub: paymentWatchDeps.hub },
          refund: async (request, attemptId, amount, key, still) =>
            await membershipRefund(paymentRefundDeps, { attemptId, amount, key, still, note: 'The unused part of a membership ended now.', requestedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null, byMember: false }),
          // A serious reason and the address it came from are sealed with the cancel page's key.
          crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
          policy: policyOf(app),
          app,
          demo: subscriptionDemo,
          plansOf: (connectionId, table) => plansInDatabase({ manager, sources: paymentSources }, connectionId, table),
          subscriptionServices: () => (addOnRuntime === null ? [] : providersFor(addOnRuntime, SUBSCRIPTION_PROVIDER_CONTRACT, SUBSCRIPTION_PROVIDER_VERSION).map((entry) => entry.addOnKey)),
        }),
      );
      await api.register(paymentActivityRoutes({ meta, record: { ...recordDeps, enqueue: (input) => jobs.enqueue(input) } }));
      // Download the app template a shop uploads to its own provider account to make its key.
      await api.register(keyAppRoutes({ meta, runtime: () => addOnRuntime }));
      // Email a record's pay link to its customer, under the links' own rights.
      await api.register(paymentLinkEmailRoutes({ meta, sources: paymentSources, secret: env.ADMINIUM_SECRET, assertMayLink: createLinkRights({ meta, sources: paymentSources }), logger: app.log, networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY, untold: (address) => untoldBy({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address), identity: installIdentity }));
      // Send a test payment, and the pay page's full preview: a throwaway payable and a test link.
      await api.register(
        testPaymentsRoutes({
          meta,
          secret: env.ADMINIUM_SECRET,
          readyInTest: () => readyInMode({ meta, manifests: appManifests, runtime: () => addOnRuntime }, 'test'),
        }),
      );
      // The record page's Payment panel, and recording a payment by hand.
      await api.register(
        paymentPanelRoutes({
          meta,
          manager,
          sources: paymentSources,
          networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
          desktop: env.ADMINIUM_RUNTIME === 'desktop',
          trustProxy: env.ADMINIUM_TRUST_PROXY,
          writes: recordWrites,
        }),
      );
      await api.register(paymentPayablesRoutes({ meta, manager, cardTesting }));
      await api.register(
        paymentTerminalRoutes({
          meta,
          sources: paymentSources,
          terminalFor: terminalLookup,
          enqueue: (input) => jobs.enqueue(input),
          // Each by the name its manifest gives ("Card readers", "Card payments"), the key where none is found.
          services: async () => {
            const names = new Map((await appManifests.list('add-on')).map((one) => [one.row.manifestKey, typeof (one.document as { name?: unknown }).name === 'string' ? ((one.document as { name: string }).name) : one.row.manifestKey] as const));
            return [DEMO_READER_SERVICE, ...(addOnRuntime === null ? [] : providersFor(addOnRuntime, CARD_TERMINAL_CONTRACT, CARD_TERMINAL_VERSION).map((entry) => ({ key: entry.addOnKey, name: names.get(entry.addOnKey) ?? entry.addOnKey })))];
          },
          networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
        }),
      );
      // Consent and the do-not-email list: the list for the e-mail screens' grant, a record's consent for its readers.
      await api.register(
        consentRoutes({
          meta,
          manager,
          service: consent,
          tables: consentTables,
          // The address the app declares for the table's people; the one e-mail column where it declares none.
          addressColumnOf: async (connectionId, table) => (await consentMirror.addressColumnOf(connectionId, table)) ?? emailColumnOf(table),
          mirror: (event) => consentMirror.mirrorEvent(event),
          // A person a source found agreed somehow: their consent needs a note of how.
          foundPerson: (person) => foundPersonBy({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, person),
        }),
      );
      // A person's data by address, the privacy notice and the sender's postal address: the privacy action's.
      // A reviews add-on's holds and its delete (`routes/reviews`).
      await api.register(reviewRoutes({ meta, manager, installs: () => addOnInstalls.fresh() }));
      await api.register(recordKeepingRoutes({ meta, crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET), manager, sweepCron: RETENTION_GC_CRON, bundle: leaveBundle, releases: app.outbox.releasing, files: fileReconciler, storage }));
      await api.register(
        privacyRoutes({
          meta,
          manager,
          consent,
          storage,
          secret: env.ADMINIUM_SECRET,
          enqueue: (input) => jobs.enqueue(input),
          ...(opts.demo === undefined ? { textsLeftLookOn: () => void Promise.all([workedOutAgain.settle(), copiesLeft.settle()]) } : {}),
          // An erased person's rows: the public door's address watch ends their sessions and takes their sign-in links back.
          signIns: (event) => app.publicIdentities.onRecordEvent(event),
          // The reach card reads the forms door's own facts.
          reach: { networkFeatures: receives, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
          // An erasure takes their form answers' files out of the strangers' file store too.
          answerFiles: formsFiles.removeAnswerFiles,
          // …and makes the chat store forget their conversations, so a visitor's poll on one is told it is lost.
          chatForget: (place, id) => chatStore.forget(place, id),
          // …and blanks the name on their reviews, keeping the words.
          reviewInstalls: () => addOnInstalls.fresh(),
        calendars: calendarSync,
          // …and ends their tickets' links for good.
          deskLinks: deskEraseLinks,
          statusLinks: statusErasure,
          pins: pinGone,
          // …and their tickets' words, their addresses and the mail held from them.
          desk: deskErasure,
          // A download may hold back notes on their tickets, once a person has read them.
          deskExport,
          // A phone number's text records, for an erasure.
          texts: sms.erasure,
          // …and the mail a person sent in, by their address.
          mailIn: mailInErasure,
          // …and their memberships: a live one cancelled at its period's end, its member row kept until then.
          memberships: membershipErasure, special: specialErasure,
          mailConnected: async () => (await mailIn.hasSource?.()) ?? false,
          // A new counting level is used by this process's counter at once.
          counting: counting.counter,
        }),
      );
      // A quiz's key, which Forms' builder writes and reads: kept apart, for those who may change the quiz (`routes/quiz-keys`).
      await api.register(quizKeyRoutes({ meta, manager }));
      await api.register(quizAttemptRoutes({ meta, manager, writes: recordWrites, installs: () => addOnInstalls.fresh() }));
      // What the forms builder shows: whether mail a stranger causes goes, and its status read (reach, notice, address, websites, roles).
      await api.register(
        formsStaffRoutes({
          meta,
          secret: env.ADMINIUM_SECRET,
          // The status read's reach answer is the forms door's own, as the Privacy page's card reads it.
          reach: { networkFeatures: receives, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
          installs: () => addOnInstalls.fresh(),
        }),
      );
      // The marketing mail settings: each sender's DKIM key and DNS checks, the reply address, the bounce card's notice addresses.
      await api.register(
        mailSettingsRoutes({
          meta,
          secret: env.ADMINIUM_SECRET,
          reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
          lookup: opts.marketingSeams?.lookup,
        }),
      );
      await api.register(paymentWaysRoutes({ meta, storage, manifests: appManifests, runtime: () => addOnRuntime, policy: app.trialPolicy }));
      await api.register(
        paymentLinksRoutes({
          meta,
          manager,
          sources: paymentSources,
          secret: env.ADMINIUM_SECRET,
          networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
          desktop: env.ADMINIUM_RUNTIME === 'desktop',
          trustProxy: env.ADMINIUM_TRUST_PROXY,
          liveOn: () => anyLiveOn({ meta, manifests: appManifests, runtime: () => addOnRuntime }),
        }),
      );
      // An edit to a word a built-in e-mail uses draws those e-mails again, a few seconds after the last such edit.
      const emailReseed = builtinEmailReseeder(meta, process.env['NODE_ENV'] === 'production' ? APP_VERSION : null, {
        onError: (error) => app.log.warn({ err: error }, 'could not draw the built-in emails again after a translation edit; the next start will'),
      });
      app.addHook('onClose', async () => {
        emailReseed.stop();
      });
      // Installed packages' files by their pinned copies: where their words are read from.
      const installedPackageFiles = {
        app: async (key: string, version: string, path: string) => (await appFiles.readVerifiedFile(key, version, path)).bytes,
        addOn: async (key: string, version: string, path: string) => (await addOnStore.readVerifiedFile(key, version, path)).bytes,
      };
      await api.register(
        i18nRoutes({
          meta,
          version: APP_VERSION,
          emailWordsChanged: () => emailReseed.request(),
          // A package's locked keys are named in its own folder, read from the copy its newest install pinned.
          packageFolder: (scope) => installedFolderOf(meta, installedPackageFiles, scope),
          packageFiles: installedPackageFiles,
          // Export for Adminium flags an install's business identity, read live from its own settings.
          dataFor: installIdentity.dataFor,
          // Fill with AI: a run's batches are jobs, on the connections every AI feature uses.
          fill: { connections: aiConnections, operatorAi, registry: jobs.registry },
          // A site keeps its words in the site: Translations lists its languages and pages.
          siteOf: async (key, version) => {
            let dir: string;
            try {
              dir = appFiles.dirFor(key, version);
            } catch {
              return null;
            }
            if (!isSiteApp(dir)) return null;
            const document = (await workingSite(dir)) ?? (await publishedSite(dir));
            return document === null ? { languages: [], pages: 0 } : { languages: [document.defaultLanguage, ...document.languages.filter((tag) => tag !== document.defaultLanguage)], pages: document.pages.length };
          },
        }),
      );
      await api.register(viewsRoutes({ meta }));
      // Strangers' views per day, for whoever may read what was counted (`views/counter.ts`).
      await api.register(viewCountsRoutes({ meta }));
      // Every install's counts at once, for the Analytics place.
      await api.register(
        analyticsVisitorsRoutes({
          meta,
          // Each thing listed by its own name, and whether strangers can reach this server at all.
          names: thingNameSources({ landing: landingCatalog, forms: formsCatalog, surfaces: () => installedApps.current(), data: (connectionId) => manager.data(connectionId) }),
          reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
        }),
      );
      // What is counted, read and changed with a typed sentence per lowering.
      await api.register(analyticsTrackingRoutes({ meta, counting: counting.counter }));
      await api.register(analyticsTrackingCheckRoutes({ meta, trustProxy: env.ADMINIUM_TRUST_PROXY }));
      await api.register(analyticsActivityRoutes({ meta }));
      // The Analytics place's own facts: the business's zone, and for who may see visitors, reach and counting.
      await api.register(
        analyticsPlaceRoutes({ meta, reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY } }),
      );
      // The place's Overview: the automatic board per database, and saving it as a board of its own.
      await api.register(analyticsOverviewRoutes({ meta, manager, onPageChanged: () => { columnBlocks.clear(); } }));
      // Its Boards: every board the person may open, a new empty one, and where each shows.
      await api.register(analyticsBoardsRoutes({ meta, onPageChanged: () => { columnBlocks.clear(); } }));
      // A person's own figure alerts ("Alert me"), apart from managing automations.
      await api.register(analyticsAlertsRoutes({ meta, manager, onRulesChanged: () => automations.matcher.onRulesChanged() }));
      // The privacy-notice paragraph from the switches, in the reviewed words.
      await api.register(analyticsNoticeRoutes({ meta }));
      await api.register(meViewsRoutes({ meta }));
      await api.register(onboardingRoutes({ meta, connectionsOpen: app.trialPolicy.profile !== 'demo' }));
      // Managing the public surface. Always registered, even when the public
      // namespace itself is not: an operator must be able to author a
      // scope and see WHY the surface is off, and the page reports level 1 as a
      // read-only fact rather than a toggle that would silently do nothing.
      await api.register(
        publicAdminRoutes({
          meta,
          env,
          crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
          invalidateGate: () => {
            publicGate.invalidate();
          },
          invalidateDocsGate: () => {
            docsGate.invalidate();
          },
          invalidateResolver: (keyId) => {
            publicResolver.invalidate(keyId);
          },
          classroomsChanged: () => publicClassrooms.reload(),
          onChange: () => {
            apiCatalogue.invalidate();
          },
          // The same schema cache the public routes read, so an endpoint is
          // checked against exactly what a request will run against.
          views: publicViews,
          service: endpointService,
        }),
      );
      // Hosted app surfaces: placement + domain attachment. Registered
      // whenever a meta store exists — with no surfaces
      // discovered the list is empty and the page says how to add some, which
      // beats a namespace that 404s only on some instances.
      // The public API catalogue behind `/api-docs`. No key, no
      // session; 404 unless `publicApi.docsEnabled`.
      await api.register(
        apiDocsRoutes({
          meta,
          catalogue: apiCatalogue,
          docsEnabled: () => docsGate.isEnabled(),
          apiEnabled: () => publicGate.isEnabled(),
          registered: publicApiRegistrationBlocked(env) === null,
          surfaceForHost: (request) => app.surfaceForHost(request),
        }),
      );
      // The host editor's home picker lists the live forms' addresses.
      await api.register(surfacesAdminRoutes({ meta, addressSecret: addressKey(env.ADMINIUM_SECRET), invite: (input) => sendSurfaceInvite({ meta, manager, views: publicViews, crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET), addressSecret: addressKey(env.ADMINIUM_SECRET) }, input), liveForms: () => formsCatalog.liveSlugs(), livePages: () => landingCatalog.liveSlugs() }));
      // A file a stranger sent with a form, opened by staff who read its answer.
      await api.register(formsFilesRoutes({ uploads: publicUploads, storage, forms: formsFiles, reachesRecord: fileRecordCheck(meta, manager) }));
      // Installing an app. Registered on the same
      // terms as the surfaces admin above: with nothing installed the list is
      // empty, which is a different thing from a namespace that 404s.
      /*
       * The add-on installer, built once: the add-on routes install with it,
       * and so does an app install for the add-ons the app needs — one body,
       * one schema target, one catalogue client.
       */
      const addOnInstaller = {
        meta,
        store: addOnStore,
        credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
        // A reviews add-on's totals, worked out again once it is installed or updated.
        recountReviews: (connectionId: string, addOnKey: string) => recountReviewsOf({ meta, manager, installs: () => addOnInstalls.fresh() }, connectionId, addOnKey),
        // A landing pages add-on's stored pages, moved to the site format when its new version writes it.
        movePages: (install: Parameters<typeof moveLandingPages>[1], actor: Parameters<typeof moveLandingPages>[2]) =>
          moveLandingPages({ meta, installs: () => addOnInstalls.fresh(), data: (connectionId) => manager.data(connectionId) as never, changed: () => landingCatalog.forget() }, install, actor),
        // Where an add-on's tables are planned against and created.
        schemaTarget: createAddOnSchemaTarget({
          meta,
          manager,
          credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
        }),
        rebuildRuntime: () => rebuildAddOnRuntime(),
        mapsAnswered: () => {
          if (app.hasDecorator('maps')) app.maps.drop();
        },
        core: () => installCore,
        // Uploaded bytes the server's operator has not passed are not installed (`add-ons/package-review.ts`).
        packageReviews: app.packageReviews,
      };
      // The same client the acquisition jobs use, so the routes' gate check
      // and the jobs' cannot disagree about whether browsing is on.
      const addOnCatalog = createCatalogClient({
        meta,
        networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
      });
      const appDeps: AppRoutesDeps = {
        meta,
        log: app.log,
        packageReviews: app.packageReviews,
        retireShippingTables: async (connectionId, tableNames) => {
          await forgetNotesOnTables({ meta, manager, viewFor: (id) => factsViewFor(meta, id), warn: (fields, message) => app.log.warn(fields, message) }, connectionId, tableNames);
          await retireDroppedTables({ meta, storage }, connectionId, tableNames, Date.now());
        },
        giveBackHeld: (connectionId, tableRefs) =>
          giveBackHeld(
            {
              meta,
              manager,
              viewFor: (id) => factsViewFor(meta, id),
              ledgers,
              writes: recordWrites,
              released: (told) => tellPostings(app, { connectionId: told.connectionId, view: told.view, postings: told.postings, origin: 'automation', actor: { id: null, label: 'Uninstall', kind: 'system' } }),
              warn: (fields, message) => app.log.warn(fields, message),
            },
            connectionId,
            tableRefs,
          ),
        setReceiptsAside: (connectionId, tableRefs) => dropReceiptsOf({ meta, manager, viewFor: (id) => factsViewFor(meta, id), warn: (fields, message) => app.log.warn(fields, message) }, connectionId, tableRefs),
        store: appStore,
        files: appFiles,
        installed: installedApps,
        forkBuilds,
        mapsAnswered: () => {
          if (app.hasDecorator('maps')) app.maps.drop();
        },
        credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
        // An install may not shadow a surface the operator deployed by hand:
        // those own registered routes the installed-app hook yields to, so it
        // would appear to succeed and then serve nothing.
        directoryKeys: () => (opts.surfaces ?? []).map((surface) => surface.appKey),
        // Where an installed app's tables are planned and created.
        // The same shared core the add-on target runs, given the connection
        // the operator picked instead of one inferred from a host.
        schemaTarget: createAppSchemaTarget({ meta, manager, crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET) }),
        indexTotalLinks: (connectionId) => jobs.enqueue(totalLinksJob(connectionId)).catch((error: unknown) => app.log.warn({ err: error, connectionId }, 'totals: the links they go over could not be looked at now; the nightly look does')),
        catalog: appCatalog,
        addOns: { installer: addOnInstaller, catalog: addOnCatalog, bundledDir: resolve(BUNDLED_ADD_ONS_DIR), seeded: Promise.all([appSeed, addOnSeed]) },
        // Which add-ons are loaded now: an app's documents are on only while theirs is.
        addOnRuntime: () => addOnRuntime,
        sampleData: sampleDataDeps,
        // Where the files an app's emails carry are kept.
        library: storage,
        // What an update carries over once: an old unsubscribe mark onto the do-not-email list, an old tick into the consent column.
        consent,
        // What an app's guests may call: endpoints and a browser key made
        // through the same service the API keys page saves with.
        publicAccess: {
          service: endpointService,
          viewFor: publicViews.viewFor,
          crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
          origins: env.ADMINIUM_PUBLIC_API_ORIGINS ?? [],
          reach: mailDoorFacts,
          onChange: () => {
            apiCatalogue.invalidate();
          },
          invalidateKey: (keyId) => {
            publicResolver.invalidate(keyId);
          },
        },
        // What the environment lacks for this server's own pages to call the public API: the app's page says it.
        publicApiMissing: publicApiMissing(env),
        // Who allows a folder app's public access here, and the queue the folder's own applies run in.
        ...(opts.project === undefined
          ? {}
          : {
              folderAccess: {
                decides: opts.project.mode === 'dev' ? ('dev' as const) : opts.project.operator === true ? ('person' as const) : ('config' as const),
                allowedByConfig: (key) => opts.project?.apps?.[key]?.publicAccess === true,
                inTurn: (work) => (projectApps === null ? work() : projectApps.inTurn(work)),
              },
            }),
      };
      await api.register(appRoutes(appDeps));
      // What a door asks of the live templates list before it offers a remix (the desktop's `adminium://` link).
      await api.register(templatesRoutes({ templates: templateCatalog }));
      // Studio › Templates: the list (the kept copy, or a fresh one when asked) and its switch.
      await api.register(templatesListRoutes({ meta, templates: templateCatalog }));
      // Export everything (Studio): the archive's export variant, made here and downloaded once.
      // Whatever an earlier process left in its folder goes first.
      const everything = createExportEverything({
        meta,
        dataDir: env.ADMINIUM_DATA_DIR,
        projectRoot,
        secret: env.ADMINIUM_SECRET,
        dsnCrypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
        signing: archiveSigningKey(env),
        appName: async () => settingsRepo(meta).get('branding.appName'),
        log: (message, error) => app.log.warn({ err: error }, message),
      });
      await everything.sweep();
      // A file still being made is not waited for: the next boot's sweep removes what it left.
      app.addHook('onClose', async () => {
        everything.close();
      });
      await api.register(exportEverythingRoutes({ exports: everything }));
      // Save as app: a database's configuration made into an app file, kept here and downloaded.
      const saveDialectOf = async (connectionId: string): Promise<SaveDialect | null> => {
        const row = await meta.db.selectFrom('adminium_connections').select('engine').where('id', '=', connectionId).executeTakeFirst();
        return row === undefined || !(SOURCE_ENGINES as readonly string[]).includes(row.engine) ? null : (row.engine as SaveDialect);
      };
      const saveService = createSaveService({
        meta,
        storage,
        masterSecret: env.ADMINIUM_SECRET,
        adminiumVersion: APP_VERSION,
        projectEnvFile: projectRoot === null ? null : join(projectRoot, '.env'),
        dialectOf: saveDialectOf,
        displayName: async () => settingsRepo(meta).get('branding.appName'),
        dataDb: async (connectionId) => (await manager.data(connectionId)).db,
      });
      await api.register(
        appSaveRoutes({
          meta,
          service: saveService,
          // Save workspace: one app per database, each made by the service above, in one file.
          workspaces: createWorkspaceSaveService({
            meta,
            save: saveService,
            adminiumVersion: APP_VERSION,
            masterSecret: env.ADMINIUM_SECRET,
            projectEnvFile: projectRoot === null ? null : join(projectRoot, '.env'),
            dialectOf: saveDialectOf,
            displayName: async () => settingsRepo(meta).get('branding.appName'),
          }),
        }),
      );
      // The owner's own copy of an installed app, or of its customer screens, and the build that serves them.
      await api.register(
        appForkRoutes({
          meta,
          store: appStore,
          files: appFiles,
          builds: forkBuilds,
          installed: installedApps,
          surfacesChanged: () => app.surfaceSettings?.invalidate(),
        }),
      );
      // An app's own screens as a file: Download of a project app, and Make it editable here of an installed one.
      await api.register(
        ownSurfaceRoutes({
          meta,
          store: appStore,
          projectRoot,
          adminiumVersion: APP_VERSION,
          masterSecret: env.ADMINIUM_SECRET,
          projectEnvFile: projectRoot === null ? null : join(projectRoot, '.env'),
          displayName: async () => settingsRepo(meta).get('branding.appName'),
          // A folder made from an installed app is built and applied at once, as a change to the folder is.
          ...(projectRoot === null
            ? {}
            : {
                refreshProject: async () => {
                  await rebuildApps({ root: projectRoot, configFile: join(projectRoot, 'adminium.config.ts') }, { version: APP_VERSION });
                  await projectApps?.reconcile();
                },
              }),
          log: (message) => app.log.warn(message),
        }),
      );
      // One service for the folder's apps, the Designer and the add-on installer: it keeps no state between calls.
      const appService = createAppInstallService(appDeps);
      installCore = appService.core;
      const { workedOut } = appService.core;
      app.addHook('onClose', async () => workedOut.stop());
      // What an add-on's update left empty on the rows from before it. After start-up and never holding it up; a copy told to run nothing fills nothing.
      if (env.ADMINIUM_SCHEDULER) app.addHook('onReady', async () => void addOnSeed.then(() => workedOut.atStart()));
      onADatabaseReady({ core: () => installCore, schemaTarget: addOnInstaller.schemaTarget });
      /*
       * The apps the project folder carries are installed and re-applied by
       * the same service the routes above install with, as a caller with no
       * request: what it may do on its own depends on whether this is
       * `adminium dev` or a server.
       */
      if (opts.project !== undefined && appsBuild !== null) {
        const project = opts.project;
        projectApps = createProjectApps({
          mode: project.mode,
          built: appsBuild,
          service: appService,
          meta,
          apps: project.apps,
          // No config file to say it: a person allows a folder app's public access, on its settings page.
          ...(project.operator === true ? { accessBy: 'person' as const } : {}),
          databases: project.databases ?? [],
          connectionFor: async (key) => (await manager.connections.findByProjectKey(key))?.id ?? null,
          log: project.log,
          warn: project.warn,
          host: {
            log: {
              info: (obj, msg) => {
                app.log.info(obj, msg);
              },
              warn: (obj, msg) => {
                app.log.warn(obj, msg);
              },
            },
            ...(app.hasDecorator('realtime')
              ? {
                  publish: (channel, event, payload) => {
                    app.realtime.publish(channel, event, payload);
                  },
                }
              : {}),
            invalidateSurfaceSettings: () => {
              app.surfaceSettings?.invalidate();
            },
          },
          changed: (key, hash) => {
            if (app.hasDecorator('realtime')) app.realtime.publish('config-changed', 'app-changed', { key, hash });
          },
          addSampleData: async (key) => {
            const target = await findSampleApp(meta, key);
            if (target === null) return;
            await createSampleDataService(sampleDataDeps).add(target, { locale: 'en-US', userId: null, userLabel: 'project folder' });
          },
          sampleEverAdded: async (key) => {
            const target = await findSampleApp(meta, key);
            return target === null ? true : createSampleDataService(sampleDataDeps).everAdded(target);
          },
          refreshServed: () => installedApps.refresh(),
          publicApi: {
            registered: publicApiRegistrationBlocked(env) === null,
            blocked: publicApiRegistrationBlocked(env),
            isEnabled: async () => (await settingsRepo(meta).get('publicApi.enabled')) === true,
            enable: async (key) => {
              await settingsRepo(meta).set('publicApi.enabled', true, { updatedBy: null });
              publicGate.invalidate();
              // The same entry a person's flip in Settings leaves, said to be the folder's.
              await auditRepo(meta).append({
                actorKind: 'system',
                actorId: null,
                actorLabel: 'project folder',
                category: 'system',
                action: 'public-api.toggle',
                changes: { before: { enabled: false }, after: { enabled: true, app: key } },
              });
            },
            reachable: !['127.0.0.1', '::1', 'localhost'].includes(env.HOST),
          },
        });
      }
      /*
       * Adminium Designer: a model that writes the folder's apps, and this
       * server's own check, build and apply after every turn. Only in a
       * server started to run it, and only over a project folder.
       */
      // The live Designer's switch. On every server, so the Settings card has one thing to ask.
      const liveSettings = settingsRepo(meta);
      const live =
        opts.designer !== undefined
          ? null
          : createLive({
              root: projectRoot,
              allowed: liveAllowed,
              settings: {
                get: async () => ({ on: await liveSettings.get('designer.live'), id: await liveSettings.get('designer.liveId') }),
                // The id first when switching on, the switch first when switching off: a write that stops half-way leaves it off.
                set: async (value) => {
                  if (!value.on) await liveSettings.set('designer.live', false);
                  await liveSettings.set('designer.liveId', value.id);
                  if (value.on) await liveSettings.set('designer.live', true);
                },
              },
              hasBundler:
                opts.designerBundler ??
                // The same esbuild `adminium build` would load: the project's own, or one above it.
                (() => projectBundlerManifest(projectRoot ?? process.cwd()) !== null),
              log: (message) => app.log.warn(message),
            });
      // The switch going off by itself is in the audit log beside a person's own on and off.
      const wentOff = await (live?.checkAtBoot() ?? Promise.resolve(false)).catch((error: unknown) => {
        // A meta store that is not migrated yet has no settings to read: nothing was on.
        app.log.warn({ err: error }, 'the Designer’s switch could not be read at boot');
        return false;
      });
      if (wentOff) {
        await auditRepo(meta)
          .append({
            actorKind: 'system',
            actorId: null,
            actorLabel: 'Adminium Designer',
            category: 'settings',
            action: 'designer.live.off',
            changes: { after: { on: false, reason: 'disk-not-kept' } },
          })
          .catch((error: unknown) => {
            app.log.warn({ err: error }, 'the Designer switching off was not recorded in the audit log');
          });
      }
      // A trial's first boot: the operator's Designer switched on for its Super Admin, once, after the check above.
      if (live !== null) {
        const first = await switchLiveOnFirstBoot({ live, meta, profile: app.trialPolicy.profile, wentOffThisBoot: wentOff }).catch((error: unknown) => {
          app.log.warn({ err: error }, 'the Designer could not be switched on at the trial’s first boot');
          return null;
        });
        if (first?.kind === 'refused') app.log.warn(`Adminium Designer was not switched on at the trial’s first boot: ${first.reason}. The next boot tries again.`);
      }
      // A build command still running when the server stops is ended with it; so is the phone preview's door and its bundler.
      app.addHook('onClose', async () => {
        stopOwnBuilds();
        phoneDoor?.stop();
      });
      /** The phone app's key of an app, and its tables' names as its customer side reads them. */
      const phoneAccessOf = async (key: string): Promise<{ token: string; tables: Record<string, string> } | null> => {
        const at = Date.now();
        const row = (await publicKeysRepo(meta).listManagedBy(key)).find((candidate) => storedPhoneKey(candidate.kind) && candidate.revokedAt === null && (candidate.expiresAt === null || candidate.expiresAt > at));
        if (row === undefined || opts.designer === undefined) return null;
        const config = await app.inject({ method: 'GET', url: `/apps/${key}/mobile/surface-config.json`, headers: { host: `localhost:${String(opts.designer.port)}` }, remoteAddress: '127.0.0.1' });
        const tables = config.statusCode === 200 ? ((config.json() as { tables?: Record<string, string> }).tables ?? {}) : {};
        return { token: openPublishableKey(dsnCryptoFromSecret(env.ADMINIUM_SECRET), row.tokenEncrypted), tables };
      };
      await api.register(
        designerLiveRoutes({
          meta,
          live,
          stopRunning: () => {
            const active = designer?.runner.active() ?? null;
            if (active !== null) designer?.runner.stop(active.sessionId);
            // A hand save, a style change or a copy under way is told to stop too: nobody could stop it afterwards.
            designer?.runner.stopHolds();
            stopOwnBuilds();
          },
        }),
      );
      const designerOpts = opts.designer ?? (liveAllowed ? ({ mode: 'live' } as const) : undefined);
      if (designerOpts !== undefined && projectRoot !== null) {
        const root = projectRoot;
        const settings = settingsRepo(meta);
        const limits = async () => ({
          maxSteps: await settings.get('designer.maxSteps'),
          turnTokens: await settings.get('designer.turnTokens'),
          sessionTokens: await settings.get('designer.sessionTokens'),
        });
        const permissionsOf = (userId: string) => resolvePermissionSet(meta, { kind: 'user', id: userId, label: userId });
        // The skills, read once: the same files a coding agent reads.
        const designerSkills = createSkills();
        // The git this host found: by name on a terminal; in the desktop app the path it looked up, or none at all.
        // Asked each time: the app may fetch one while this project is open, and says so through the environment.
        const designerVersions = createVersions(root, { git: () => gitProgram() });
        const designerService = appService;
        /*
         * An add-on from inside a turn: the page's download job and the page's
         * installer, for the person who started the turn. They must hold
         * `manifests.manage`, as the page asks; on a live server, where the
         * Designer is already a Super Admin's, they must be one.
         */
        const designerAddOns = createAddOnGetter({
          meta,
          installer: addOnInstaller,
          catalog: addOnCatalog,
          serverVersion: APP_VERSION,
          // Where the app a turn builds keeps its data: its installed row's database, else the one the project gives it.
          connectionFor: async (appKey) => {
            // A project app is once per server: its one install says which database (several is refused by name, never guessed).
            const installed = await resolveInstall(manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET)), appKey, {}, { kind: 'app' });
            if (installed !== null && installed.row.connectionId !== null) return installed.row.connectionId;
            const database = opts.project?.apps?.[appKey]?.database ?? opts.project?.databases?.[0];
            return database === undefined ? null : ((await manager.connections.findByProjectKey(database))?.id ?? null);
          },
          allowed: async (by) => {
            if (by.id === null) return false;
            const set = await permissionsOf(by.id);
            return designerOpts.mode === 'live' ? set.superAdmin : permissionSetAllows(set, 'system:manifests:manage');
          },
        });
        // The published apps a new session may offer before it builds one: the cached list, read from disk, less what is installed.
        const designerApps = (): ReturnType<typeof appLines> =>
          appLines({
            store: appStore,
            catalogEnabled: () => appCatalog.isEnabled(),
            installedKeys: async () => (await manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET)).list('app')).map((installed) => installed.row.manifestKey),
            // A server that never read the list (a trial's first start asks for nothing): the page's own refresh job, waited for briefly.
            fetchOnce: async () => {
              const job = await enqueueAppCatalogRefresh(meta);
              const until = Date.now() + 8000;
              for (;;) {
                const now = await jobsRepo(meta).findById(job.id);
                if (now === null || now.status === 'succeeded' || now.status === 'failed' || now.status === 'cancelled' || Date.now() > until) return;
                await new Promise((resolve) => setTimeout(resolve, 250));
              }
            },
          });
        // What people attach to a message, and loading an attached CSV's rows: the dashboard's own Import, for one of the app's tables.
        const designerAttachments = createAttachments(root);
        // A site being staged when the server stopped: older than an hour, it is taken away.
        designerAttachments.sweepStaging();
        const designerRows = createRowLoader({
          meta,
          manager,
          storage,
          credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
          enqueue: (input: EnqueueJobInput) => jobs.enqueue(input),
          // The Imports page's own right: using the Designer does not stand in for it.
          mayImport: async (by, connectionId, table) => by.id !== null && permissionSetAllows(await permissionsOf(by.id), `table:${connectionId}:${table}:import`),
        });
        /** The start prompt's run held while the operator's gateway refuses it at its cap (`designer/start-prompt.ts`); made with the Designer. */
        let startPromptRetry: StartPromptRetry | null = null;
        const designerAudit = async (action: string, actor: { id: string | null; label: string } | null, detail: Record<string, unknown>): Promise<void> => {
            await auditRepo(meta).append({
              actorKind: actor === null ? 'system' : 'user',
              actorId: actor?.id ?? null,
              actorLabel: actor?.label ?? 'Adminium Designer',
              category: 'app',
              action,
              changes: { after: detail },
            });
            if (action === 'designer.turn.finished') {
              // A turn's end, told to the operator (`designer.build-finished` / `designer.stopped`), and to the start prompt's wait.
              const end = turnEndOf(detail);
              if (end !== null) {
                if (app.hasDecorator('operatorEvents')) app.operatorEvents?.designerTurnFinished(end);
                await startPromptRetry?.turnFinished(end).catch((error: unknown) => {
                  app.log.warn({ err: error }, 'the start prompt’s wait could not be kept');
                });
              }
            }
        };
        // The sites pages may load pictures from: a person's yes adds one under `adminium design`.
        const pictureSites: PictureSites | undefined = !app.hasDecorator('pictureHosts')
          ? undefined
          : createPictureSites({
              root,
              hosts: app.pictureHosts,
              mode: designerOpts.mode,
              fromEnvironment: process.env['ADMINIUM_CSP_IMG_HOSTS'],
              onAdded: (host, by) => {
                void designerAudit('designer.picture-site.allowed', by, { host }).catch((error: unknown) => {
                  app.log.warn({ err: error }, 'could not audit an allowed picture site');
                });
              },
            });
        // A package's newest version, asked of the registry the project installs from; nothing is asked where this server calls nothing outside.
        const designerRegistry = createRegistry({ root, allowed: () => addOnCatalog.networkFeaturesAllowed() });
        // The design's own pictures a session's Figma imports brought: read once Figma's reader is made, below.
        let designPicturesIn: ((sessionId: string, userId: string | null) => number) | null = null;
        const designerNeeds = createNeedsAsker({
          root,
          version: APP_VERSION,
          newestVersion: designerRegistry,
          ...(pictureSites === undefined ? {} : { pictureSites }),
          designPictures: (sessionId, userId) => designPicturesIn?.(sessionId, userId) ?? 0,
        });
        // Picture search and Figma call outside services: off where this server calls nothing outside, and in trial mode.
        const designerOutside = (): boolean => designerCallsOut(addOnCatalog.networkFeaturesAllowed(), app.trialPolicy);
        // Free pictures for an app's pages, in the picture dialog: Openverse, and Pexels, Unsplash and Pixabay with the project's own keys; none where this server calls nothing outside.
        const pictureKey = (name: PictureKeyName): string => {
          // A host that keeps the keys (the desktop app) is the only place they are: the project's file is not read.
          // Nor is it under trial mode or the hosted profile (`trial/project-env.ts`).
          const host = hostModels();
          return (host !== null ? (host.read()[name] ?? '') : (operatorSecret(name) ?? projectDotEnvValue(app.trialPolicy, root, name) ?? '')).trim();
        };
        const pictureFetch = (url: string, fetchOpts: SafeFetchOptions) => safeFetch(url, { ...fetchOpts, ...(opts.pictureSeams ?? {}) });
        const pictureSources = (): PictureSource[] => {
          if (!designerOutside()) return [];
          const pexelsKey = pictureKey('PEXELS_API_KEY');
          const unsplashKey = pictureKey('UNSPLASH_ACCESS_KEY');
          const pixabayKey = pictureKey('PIXABAY_API_KEY');
          return [
            openverse(pictureFetch),
            ...(pexelsKey === '' ? [] : [pexels(pexelsKey, pictureFetch)]),
            ...(unsplashKey === '' ? [] : [unsplash(unsplashKey, pictureFetch)]),
            ...(pixabayKey === '' ? [] : [pixabay(pixabayKey, pictureFetch)]),
          ];
        };
        // A search's results, kept per session; each source's small copies counted where the source counts them.
        let designerSearch: PictureSearch | null = null;
        const designerShelf = createPictureShelf({ fetcher: pictureFetch, mayFetch: (picture) => designerSearch?.mayFetchThumb(picture) ?? true });
        designerSearch = createPictureSearch({ sources: pictureSources, shelf: designerShelf });
        // Where a host keeps the keys (the desktop app), the picture dialog takes them too: kept there, in use from the next search.
        const pictureKeys: PictureKeys = {
          state: () => {
            const host = hostModels();
            if (host === null || !designerOutside()) return null;
            return { Pexels: pictureKey('PEXELS_API_KEY') !== '', Unsplash: pictureKey('UNSPLASH_ACCESS_KEY') !== '', keeping: host.keeping };
          },
          keep: (source, key) => hostModels()?.keep({ [source === 'Pexels' ? 'PEXELS_API_KEY' : 'UNSPLASH_ACCESS_KEY']: key }),
        };
        // Pictures made with AI: the service a person who may set up AI chose, a day's allowance, jobs whose pictures are kept on disk.
        const pictureJobs = createPictureJobs({
          root,
          meta,
          settings: settingsRepo(meta),
          connections: aiConnections,
          networkFeatures: () => addOnCatalog.networkFeaturesAllowed(),
          target: (sessionId, target) => {
            try {
              const view = designer?.picturesOf(sessionId);
              if (view === undefined || view === null) return null;
              if ('spot' in target) {
                const spot = view.spots.find((one) => one.id === target.spot);
                return spot === undefined ? null : { name: spot.label };
              }
              const table = view.tables.find((one) => one.table === target.table);
              if (table === undefined) return null;
              if ('row' in target) {
                const row = table.rows.find((one) => one.row === target.row);
                return row === undefined ? null : { name: row.label };
              }
              // A group is a value its column holds now: one that changed under a running make is gone.
              const group = table.groups.find((one) => one.column === target.column)?.values.find((one) => one.value === target.value);
              return group === undefined ? null : { name: group.value };
            } catch {
              return null;
            }
          },
          emit: (sessionId, body) => {
            const current = designer;
            if (current === null) return;
            personLog(current.runner.events(sessionId)).emit(current.store.read(sessionId).turns, body);
          },
          audit: (action, actor, detail) => designerAudit(action, actor, detail),
        });
        pictureJobs.sweep();
        // Unused made pictures go after a day while the server runs too, not only at its next start.
        const madeSweep = setInterval(() => {
          try {
            pictureJobs.sweep();
          } catch (error) {
            app.log.warn({ err: error }, 'could not sweep made pictures');
          }
        }, 60 * 60_000);
        madeSweep.unref();
        app.addHook('onClose', async () => {
          clearInterval(madeSweep);
        });
        const pictureDialog = createPictureDialog({
          root,
          search: designerSearch,
          shelf: designerShelf,
          keys: pictureKeys,
          made: { found: (sessionId, shelf, picture) => pictureJobs.found(sessionId, shelf, picture), pin: (sessionId, shelf, picture) => pictureJobs.pin(sessionId, shelf, picture) },
          download: (picture, downloadOpts) => downloadPicture(picture, { ...downloadOpts, fetcher: pictureFetch }),
        });

        // Figma: each person's own token, what was read with it, and frames imported but not sent yet.
        const figmaClient = createFigmaClient({ allowed: designerOutside, ...(opts.figmaSeams === undefined ? {} : { seams: opts.figmaSeams }) });
        const figmaCache = createFigmaCache(root);
        // The project's own token stands in for its owner's under `adminium design` only, read from the process's environment (never the project's .env).
        const figmaEnvToken = (operatorSecret('ADMINIUM_FIGMA_TOKEN') ?? '').trim();
        const figmaTokens = createFigmaTokens({
          meta,
          secret: env.ADMINIUM_SECRET,
          ...(designerOpts.mode === 'local' && figmaEnvToken !== '' ? { environment: { token: figmaEnvToken, ownerId: async () => (await ownerOnThisComputer(meta))?.id ?? null } } : {}),
        });
        const figmaReader = createFigmaReader({ client: figmaClient, cache: figmaCache, tokens: figmaTokens });
        designPicturesIn = (sessionId, userId) => figmaPicturesIn({ reader: figmaReader, attachments: designerAttachments }, sessionId, userId);
        const figmaImports = createFigmaImports();
        // Set where it is not obeyed: said on the Designer's Home with the others.
        const figmaIgnored = (designerOpts.mode !== 'local' && figmaEnvToken !== '') || readDotEnv(root)?.['ADMINIUM_FIGMA_TOKEN'] !== undefined ? ['ADMINIUM_FIGMA_TOKEN'] : [];
        if (designerOpts.mode !== 'local' && figmaEnvToken !== '') app.log.warn('ADMINIUM_FIGMA_TOKEN is used only by `adminium design`: on a server each person connects their own Figma token.');
        // The contract an app's served customer build speaks: what a skin session's skin is held to (`designer/skin/`).
        const skinContractOf = async (appKey: string) => (app.hasDecorator('servedSkinContractOf') ? await app.servedSkinContractOf(appKey) : null);
        // The skins installed here a skin session can start from (`designer/skin/sources.ts`).
        const skinSources = createSkinSources({ addOns: async () => (await appManifests.list('add-on')).map((one) => ({ row: { key: one.row.manifestKey, version: one.row.version, status: one.row.status }, document: one.document })), readFile: (key, version, path) => addOnStore.readFile(key, version, path) });
        // Skins that already fit, offered before a new look is made (`designer/skin/offer.ts`): in a skin session, and in a "Start with an app" copy.
        const skinOffer = () =>
          offerSkinTool({
            root,
            sources: skinSources,
            catalog: () => readSkinsCache(addOnStore),
            contractOf: skinContractOf,
            allowed: async (by) => by.id !== null && permissionSetAllows(await permissionsOf(by.id), 'system:manifests:manage'),
            offered: (id) => {
              const blocks = designer?.store.messages(id).flatMap((entry) => entry.message.content) ?? [];
              const calls = new Set(blocks.flatMap((block) => (block.type === 'tool_call' && block.name === OFFER_SKIN ? [block.id] : [])));
              return blocks.some((block) => block.type === 'tool_result' && calls.has(block.callId) && block.isError !== true);
            },
          });
        designer = createDesigner({
          skinContractOf,
          skinSources,
          // A skin's preview is the shop's own pages: with the public API off they read nothing, and the Designer says why.
          publicApiState: async () => (publicApiMissing(env).length > 0 ? 'unserved' : (await publicGate.isEnabled()) ? 'on' : 'off'),
          installedApps: async () => {
            const seen = new Map<string, string>();
            for (const one of await appManifests.list('app')) {
              const name = (one.document as { name?: unknown } | null)?.name;
              if (!seen.has(one.row.manifestKey)) seen.set(one.row.manifestKey, typeof name === 'string' && name.trim() !== '' ? name.trim().slice(0, 80) : one.row.manifestKey);
            }
            return [...seen].map(([key, name]) => ({ key, name }));
          },
          // A Publish changes what strangers get: the operator's events look again.
          publicChanged: () => publicSidesChanged(),
          root,
          version: APP_VERSION,
          meta,
          needs: designerNeeds,
          findsPictures: () => pictureSources().length > 0,
          pictureDialog,
          ...(opts.designerSeam === undefined ? {} : { seam: opts.designerSeam }),
          ...(opts.designerHoldCapMs === undefined ? {} : { holdCapMs: opts.designerHoldCapMs }),
          reseedSample: async (key) => {
            const target = await findSampleApp(meta, key);
            if (target === null) return;
            const samples = createSampleDataService(sampleDataDeps);
            // Rows a person changed since stay theirs; the rest go and come back as the files now have them.
            await samples.remove(target, { keepChanged: true, userId: null, userLabel: 'Adminium Designer' });
            await samples.add(target, { locale: 'en-US', userId: null, userLabel: 'Adminium Designer' });
          },
          ...(pictureSites === undefined ? {} : { pictureSites }),
          remix: {
            resolveCatalogTemplate,
            // A remix's key is refused when the app list names it (a template's key starts `template-`, refused anyway):
            // what the list said when it was last fetched, never a call out for it.
            listedKeys: async () => {
              const cached = await appStore.readCatalogCache().catch(() => null);
              if (cached === null || !isCurrentAppCatalogFormat(cached.document)) return [];
              const listed = cached.document as { apps: { key?: unknown }[]; unavailable?: { key?: unknown }[] };
              return [...listed.apps, ...(listed.unavailable ?? [])].flatMap((entry) => (typeof entry.key === 'string' ? [entry.key] : []));
            },
            installedKeys: async () => (await designerService.manifests.list('app')).map((installed) => installed.row.manifestKey),
            // An add-on a template needs, by the name the add-on list gives it: else by its key.
            addOnInfo: async (key) => {
              const cached = await addOnStore.readCatalogCache().catch(() => null);
              const row = ((cached?.document as { addOns?: { key?: unknown; name?: unknown; author?: unknown }[] } | undefined)?.addOns ?? []).find((entry) => entry.key === key);
              if (row === undefined) return null;
              const name = typeof row.name === 'object' && row.name !== null ? pickLocalized(row.name as Record<string, string>, 'en-US') : null;
              return { name: name ?? key, publisher: typeof row.author === 'string' ? row.author : '' };
            },
          },
          connections: aiConnections,
          // The operator's AI builds dashboards only, where the operator says so (`designer/operator-scope.ts`).
          ...(env.ADMINIUM_AI_OPERATOR_SCOPE === 'dashboard' ? { operatorScope: true } : {}),
          projectApps: () => projectApps,
          service: designerService,
          installHost: {
            log: {
              info: (obj, msg) => {
                app.log.info(obj, msg);
              },
              warn: (obj, msg) => {
                app.log.warn(obj, msg);
              },
            },
            ...(app.hasDecorator('realtime')
              ? {
                  publish: (channel, event, payload) => {
                    app.realtime.publish(channel, event, payload);
                  },
                }
              : {}),
            invalidateSurfaceSettings: () => {
              app.surfaceSettings?.invalidate();
            },
          },
          actorFor: (by) => ({
            id: by.id,
            label: by.label,
            superAdmin: async () => (by.id === null ? false : (await permissionsOf(by.id)).superAdmin),
            can: async (permission) => (by.id === null ? false : permissionSetAllows(await permissionsOf(by.id), permission)),
          }),
          publish: (event) => {
            if (app.hasDecorator('realtime')) app.realtime.publish(designerChannel(event.sessionId), 'designer', event);
          },
          limits,
          audit: designerAudit,
          log: (message, error) => {
            app.log.warn({ err: error }, message);
          },
          versions: designerVersions,
          prompt: createPrompt({
            root,
            version: APP_VERSION,
            skills: designerSkills,
            providerOf: async (session) => (await aiConnections.find(session.connectionId))?.provider ?? 'openai-compatible',
            attachments: designerAttachments,
            // A model that could not be asked is sent no picture: a request refused for one would end the turn.
            readsImages: (session) => aiConnections.readsImages(session.connectionId as Parameters<typeof aiConnections.readsImages>[0], session.model).catch(() => null),
            needsName: (session) => designer?.needsName(session) === true,
            listApps: designerApps,
            listTemplates: listCatalogTemplates,
            skinContractOf,
            serverLanguages: async () => (await instanceLanguages(meta)).languages.map((language) => language.tag),
          }),
          attachments: designerAttachments,
          windowOf: async (session) => ASSISTANT_INPUT_TOKEN_LIMIT[(await aiConnections.find(session.connectionId))?.provider ?? 'openai-compatible'],
          tools: (session) =>
            session.kind === 'skin'
              ? createSkinTools(
                  {
                    root,
                    skills: designerSkills,
                    contractOf: skinContractOf,
                    // Fonts come from Fontsource's packages on the npm registry, where this server may call outside.
                    ...(designerOutside() ? { fetchFont: (url: string, fetchOpts: { maxBytes: number; timeoutMs: number; signal?: AbortSignal }) => safeFetch(url, fetchOpts) } : {}),
                    offer: skinOffer(),
                    rendered: skinRenderedReports,
                    // Chromium, where Playwright and its browser are installed beside the server (`adminium design`).
                    cssBrowsers: async () => (await import('@adminium/skin-kit/testing')).browsersAvailable(['chromium']),
                  },
                  session,
                )
              : siteTools(
                  session,
                  createDesignerTools(
              {
                root,
                version: APP_VERSION,
                designer: () => {
                  if (designer === null) throw new Error('The Designer is not running.');
                  return designer;
                },
                skills: designerSkills,
                listAddOns: () =>
                  addOnLines({
                    meta,
                    credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
                    store: addOnStore,
                    catalogEnabled: () => addOnCatalog.isEnabled(),
                  }),
                mode: designerOpts.mode,
                listApps: designerApps,
                listTemplates: listCatalogTemplates,
                addOnGetter: designerAddOns,
                attachments: designerAttachments,
                rowLoader: designerRows,
                ...(pictureSites === undefined ? {} : { pictureSites }),
                newestVersion: designerRegistry,
                pictures: { reseed: (key) => designer?.reseedAfterApply(key) },
                makePictures: {
                  jobs: pictureJobs,
                  dialog: pictureDialog,
                  settings: async () => ({ chat: await settingsRepo(meta).get('designer.pictures.chat'), perTurn: await settingsRepo(meta).get('designer.pictures.perTurn') }),
                },
                readAddOn: (key) => readAddOnManifest({ meta, credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET), store: addOnStore }, key),
                figma: { reader: figmaReader, cache: figmaCache, windowOf: async (forSession) => ASSISTANT_INPUT_TOKEN_LIMIT[(await aiConnections.find(forSession.connectionId))?.provider ?? 'openai-compatible'] },
                windowOf: async (forSession) => ASSISTANT_INPUT_TOKEN_LIMIT[(await aiConnections.find(forSession.connectionId))?.provider ?? 'openai-compatible'],
                ...(session.kind === 'site' ? { site: true } : {}),
              },
              session.appKey,
              session.id,
            ).concat(readOrigins(root)[session.appKey] === undefined ? [] : [skinOffer()]),
                  () => createSiteTools({ root, version: APP_VERSION, attachments: designerAttachments, reseed: (key) => designer?.reseedAfterApply(key) }, session.appKey),
                ),
        });
        // A start template where sites are off is never offered: said once at boot, so the operator learns why.
        if (env.ADMINIUM_DESIGNER_START_TEMPLATE !== undefined && !env.ADMINIUM_EXPERIMENTAL_SITES) {
          app.log.warn('ADMINIUM_DESIGNER_START_TEMPLATE is set, but sites are off (ADMINIUM_EXPERIMENTAL_SITES=off): its Remix card is not offered.');
        }
        // Read when asked: a hand-over brings the person's prompt or template later (`operator/hand-over.ts`).
        const startPromptText = (): string | null => env.ADMINIUM_DESIGNER_START_PROMPT_B64 ?? env.ADMINIUM_DESIGNER_START_PROMPT_FILE ?? null;
        if (startPromptText() !== null || env.ADMINIUM_TRIAL_HAND_OVER) {
          const retry = createStartPromptRetry({ meta, designer, connections: aiConnections, get prompt() { return startPromptText(); }, log: (message, error) => app.log.warn({ err: error }, message) });
          startPromptRetry = retry;
          // A run that waited for the operator's cap when the server stopped starts again at its time.
          app.addHook('onReady', async () => {
            await retry.resume().catch((error: unknown) => app.log.warn({ err: error }, 'the start prompt’s wait could not be read'));
          });
          app.addHook('onClose', async () => {
            retry.stop();
          });
        }
        await api.register(
          designerRoutes({
            designer,
            versions: designerVersions,
            // What a site's data elements draw on the canvas: its entries' rows, read by staff (`sites/staff-rows.ts`).
            siteRows: createSiteStaffRows({ scopes: siteScopes, viewFor: (connectionId) => publicViews.viewFor(connectionId), data: (connectionId) => manager.data(connectionId) }),
            connections: aiConnections,
            // The operator's first request, run once after the first-run account step (`designer/start-prompt.ts`).
            startPrompt: { meta, get prompt() { return startPromptText(); }, retry: startPromptRetry },
            // The catalog template a new instance offers to remix once, at the end of setup (`designer/start-template.ts`).
            startTemplate: { meta, get template() { return env.ADMINIUM_DESIGNER_START_TEMPLATE ?? null; } },
            mode: designerOpts.mode,
            ignoredEnv: [...(opts.designer?.ignoredEnv ?? []), ...figmaIgnored],
            attachments: designerAttachments,
            figma: { imports: figmaImports, reader: figmaReader },
            pictures: designerShelf,
            pictureDialog,
            pictureJobs,
            audit: designerAudit,
            ...(live === null ? {} : { live }),
            root,
            limits,
            // A preview needs a second name for this server: `adminium design` has one, a live server only with ADMINIUM_PREVIEW_ORIGIN.
            preview:
              previewTickets === null || previewOrigin() === null
                ? null
                : {
                    tickets: previewTickets,
                    get origin() {
                      return previewOrigin() ?? '';
                    },
                  },
            appCatalog,
            previewRoles: (appKey) => appRoleNames(meta, appKey),
            // The first password of the owner `design` made: offered where the server is that person's own machine only.
            ...(designerOpts.mode === 'local'
              ? {
                  owner: {
                    needsPassword: (userId: string | null) => needsPassword(meta, userId),
                    set: async (input: { email: string; password: string }, by: { id: string | null; label: string }) => {
                      const owner = await setLocalOwnerCredentials(meta, input);
                      await designerAudit('designer.owner.password-set', by, { email: owner.email });
                      return owner.email;
                    },
                  },
                }
              : {}),
            // A phone side is built, and a phone let in, only where the app is designed on this computer.
            ...(designerOpts.mode === 'local' && opts.designer !== undefined
              ? {
                  phone: createPhoneService({
                    root,
                    version: APP_VERSION,
                    door: (phoneDoor = createPhoneDoor({
                      root,
                      app,
                      previewHost: `localhost:${String(opts.designer.port)}`,
                      access: (key) => phoneAccessOf(key),
                    })),
                    hold: () => (designer as Designer).runner.hold('start'),
                    buildAndApply: (key, signal) => (designer as Designer).buildAndApply(key, signal),
                    audit: (action, by, detail) => designerAudit(action, by, detail),
                    log: (message, error) => app.log.warn({ err: error }, message),
                  }),
                }
              : {}),
            templates: listCatalogTemplates,
            starter: createStarter({
              root,
              log: (message, error) => app.log.warn({ err: error }, message),
              // The list, only where the person switched it on: a copy is fetched from the network.
              listed: async (key) => {
                if (!(await appCatalog.isEnabled())) return null;
                const entry = (await appCatalog.fetchCatalog(AbortSignal.timeout(10_000))).apps.find((candidate) => candidate.key === key);
                if (entry === undefined || typeof entry.repo !== 'string') return null;
                return { key: entry.key, version: entry.version, name: pickLocalized(entry.name, 'en-US') ?? entry.key, repo: entry.repo };
              },
              installedKeys: async () => (await designerService.manifests.list('app')).map((installed) => installed.row.manifestKey),
              buildAndApply: (key, signal) => (designer as Designer).buildAndApply(key, signal),
              hold: () => (designer as Designer).runner.hold('start'),
              openSession: async (appKey, input) =>
                (await (designer as Designer).createSession({ appKey, target: 'web', connectionId: input.connectionId, model: input.model }, input.by)).id,
              audit: (action, by, detail) => designerAudit(action, by, detail),
            }),
            architecture: (appKey) =>
              architectureOf(
                {
                  meta,
                  root,
                  version: APP_VERSION,
                  manifests: () => designerService.manifests.list('app'),
                  addOnRows: (manifest, connectionId) => designerService.addOnRowsFor(manifest, connectionId, false),
                  count: async (connectionId, table) => {
                    const count = appDeps.schemaTarget?.count;
                    if (count === undefined) throw new Error('This server cannot count rows.');
                    return count(connectionId, table, { kind: 'all' });
                  },
                },
                appKey,
              ),
          }),
        );
        await api.register(
          figmaRoutes({
            tokens: figmaTokens,
            client: figmaClient,
            reader: figmaReader,
            imports: figmaImports,
            network: designerOutside,
            lasting: cacheOutlivesDeploys(figmaCache.dir, machineFacts),
            ...(live === null ? {} : { live }),
          }),
        );
        // The one-use link, only when `design` made one: a project whose owner has a password signs in as usual.
        if (opts.designer !== undefined && opts.designer.token !== null) {
          await api.register(designSessionRoutes({ meta, token: opts.designer.token, port: opts.designer.port, ...(opts.designer.thisComputer === true ? { thisComputer: true } : {}) }));
        }
      }
      // The add-on runtime. Registered unconditionally: an instance with no
      // add-ons serves an empty list, which is what a host in connected
      // mode expects to read — a conditionally-registered route would 404 there
      // instead, and a 404 is indistinguishable from "this build is too old".
      await api.register(
        addOnRoutes({
          meta,
          store: addOnStore,
          packageReviews: app.packageReviews,
          sampleData: sampleDataDeps,
          // A record panel's code is served for one row the reader reaches, as the data routes judge a row's read.
          panels: {
            installs: () => addOnInstalls.fresh(),
            rowReached: async (request, connectionId, tableId, row) => (await readReachedRow({ meta, data: (id) => manager.data(id), resolve: (one) => app.rbac.resolve(one) }, request, connectionId, tableId, row)) !== undefined,
          },
          // Without this a provider installed at 10am is unreachable until the
          // process restarts, round trip cannot pass.
          rebuildRuntime: () => rebuildAddOnRuntime(),
          core: () => installCore,
          // Rows saved while it could not answer are worked out now, not at the next round.
          answersAgain: (connectionId) => keptRows?.answers(connectionId) ?? Promise.resolve(),
          // Read after that rebuild, so an add-on connected to an installed
          // app makes the app's documents it draws there and then.
          runtime: () => addOnRuntime,
          /*
           * Uninstall's 34 half, run BEFORE the manifest row goes: disable the
           * add-on's document mappings so no write can enqueue a render for a
           * provider that is already gone, and drop its own settings — which
           * is the one place "uninstall keeps data" bends, because an add-on's
           * configuration is part of the add-on, not the customer's data.
           */
          onAddOnRemoved: async (install) => {
            // Its connections end first, while the registration and tokens to undo them are still there.
            await connectedAccounts.endInstall(install.row.id).catch((error: unknown) => app.log.warn({ err: error, addOn: install.row.manifestKey }, 'connected accounts: could not end all of an add-on\'s connections'));
            // One install's: another database's copy of the add-on keeps rendering, firing and its settings.
            // A profile made before the add-on was there carries no install: it is the copy's on its own database.
            const copies = await manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET)).listByKey(install.row.manifestKey);
            const which = {
              addOnKey: install.row.manifestKey,
              installId: install.row.id,
              connectionId: install.row.connectionId,
              ownedElsewhere: copies.flatMap((one) => (one.row.id !== install.row.id && one.row.kind === 'add-on' && one.row.connectionId !== null ? [one.row.connectionId] : [])),
            };
            await documentProfilesRepo(meta).setEnabledForAddOn(which, false);
            // …and through to the RULES those mappings own. Disabling
            // the mapping alone would leave a rule that still fires on every
            // write and skips every time — a run row per write, in Workflow
            // Logs, for an add-on that is gone.
            await syncTriggersForAddOn(meta, which, false);
            await addOnSettingsRepo(meta).clearForInstall(install.row.id);
            // A lead source add-on's sources: what was kept of each (last four, switch, caps) and its daily counts.
            await forgetSources(meta, install.row.id);
            // A carrier add-on's account record: what it said of a key that is gone with the install.
            await shippingRepo(meta).forgetAccount(install.row.id);
          },
          credentialCrypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET),
          schemaTarget: addOnInstaller.schemaTarget,
          movePages: addOnInstaller.movePages,
          mapsAnswered: addOnInstaller.mapsAnswered,
          catalog: addOnCatalog,
          settingsSaved: (saved) => books.onSettings(saved),
          // The host's own add-ons: an admin may switch their pages off, never uninstall them.
          operatorAddOns: () => operatorAddOnKeys(operatorAddOnsFolder),
        }),
      );
      /*
       * THE LEAD DOOR (`routes/leads`): what a lead source add-on's screens ask
       * the engine (search, look up, add, fill, find and keep people). Every
       * call to a source goes through `withLeadSource`; a company's website
       * is read by the engine's own reader, one per process, only where this
       * server calls outside and the profile lets add-ons reach their hosts.
       */
      const websiteReaderState = createWebsiteReaderState(Date.now);
      await api.register(
        leadDoorRoutes({
          meta,
          manifests: appManifests,
          manager,
          runtime: () => addOnRuntime,
          policy: () => policyOf(app),
          networkFeatures: () => addOnCatalog.networkFeaturesAllowed(),
          writes: recordWrites,
          keep: (input) => keepFoundPeople(leadsPeopleDeps, input),
          stopped: (address) => consent.stop.has(address),
          reader: {
            state: websiteReaderState,
            log: app.log,
            outside: () => readerCallsOut(addOnCatalog.networkFeaturesAllowed(), app.trialPolicy),
            ...(opts.pictureSeams === undefined ? {} : { seams: opts.pictureSeams }),
          },
          connectionNames: async () => new Map((await meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name])),
          viewFor: (connectionId) => publicViews.viewFor(connectionId),
        }),
      );
      // An app's carrier, Ship from address and rates: a signed-in person only (the routes refuse an API key).
      await api.register(
        shippingRoutes({
          meta,
          manifests: appManifests,
          secret: env.ADMINIUM_SECRET,
          runtime: () => addOnRuntime,
          networkFeatures: () => addOnCatalog.networkFeaturesAllowed(),
          policy: app.trialPolicy,
          sources: paymentSources,
          storage,
          openBookings: async (carrierInstallId, installId) => {
            const bookings = shippingBookingsRepo(meta);
            const [count, own] = await Promise.all([bookings.countUnresolved(carrierInstallId), bookings.unresolvedOfAppOn(carrierInstallId, installId, 100)]);
            return { count, own };
          },
          ...(opts.shippingQuotesPerMinute === undefined ? {} : { quotesPerMinute: opts.shippingQuotesPerMinute }),
          enqueueApply: (bookingId) => enqueueApply((input) => jobs.enqueue(input), bookingId),
          readRow: (request, connectionId, tableId, row) => readReachedRow({ meta, data: (id) => manager.data(id), resolve: (one) => app.rbac.resolve(one) }, request, connectionId, tableId, row),
        }),
      );
      await api.register(rolesRoutes);
      await api.register(teamsRoutes);
      await api.register(workspacesRoutes);
      await api.register(rowReachRoutes({ meta, manager }));
      // A person named in rows is not removed for good until those rows are somebody's: the users routes ask this.
      api.decorate('rowsNamingUser', (userId: string) => rowsNaming(meta, manager, userId));
      api.decorate('handUserRows', (from: Parameters<typeof handOverRows>[1]['from'], toId: string, audit: Parameters<typeof handOverRows>[1]['audit'], by: Parameters<typeof handOverRows>[1]['by']) => handOverRows({ meta, manager }, { from, toId, audit, by }));
      await api.register(usersRoutes);
      await api.register(permissionsRoutes);
      await api.register(apiKeysRoutes);
      await api.register(auditRoutes);
      if (llm !== null) {
        // A turn left `running` by a process that is gone: with one process, nothing is running
        // it now. Ended here, or its person is told "still working" until the job's lock lapses.
        // Never a reason not to start: a store that has not been migrated yet has no such table,
        // and so no turn to end.
        await assistantSessionsRepo(meta)
          .failRunningTurns({ ...INTERRUPTED_ERROR }, Date.now())
          .catch(() => undefined);
        // The same for a confirm that was writing rows when its process went: what it had
        // written is kept, and the rest is said to be not done, so nobody is left looking at
        // "working" for ever.
        await endInterruptedProposals(assistantSessionsRepo(meta), Date.now()).catch(() => undefined);
        await api.register(
          assistantRoutes({
            meta,
            manager,
            networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
            connections: aiConnections,
            secret: env.ADMINIUM_SECRET,
            cancelJob: (jobId) => {
              jobs.worker.requestCancel(jobId);
            },
            addOns: assistantAddOns,
            installs: () => addOnInstalls.fresh(),
          }),
        );
      }
      if (llm !== null && allowed !== null) {
        await api.register(
          llmRoutes({
            meta,
            policy: app.trialPolicy,
            strictNetwork: manager.networkPolicy === 'strict',
            runService,
            applyService,
            keyCrypto: llm.keyCrypto,
            allowed,
            connections: aiConnections,
            ...(opts.collectStats === undefined ? {} : { collectStats: opts.collectStats }),
          }),
        );
      }
    },
    { prefix: API_PREFIX },
  );

  /*
   * The public namespace.
   *
   * A SIBLING of the block above, not a child. Three reasons, all of which bite
   * if it moves inside:
   *  - it needs a different CORS posture (uncredentialed, its own origin list),
   *    and the `/api/v1` block inherits the credentialed admin one;
   *  - it needs its own limiter, keyed on things `principalKey` cannot see;
   *  - its prefix is what the off switch and the isolation test both key on.
   * It still starts `/api/`, which is what the boot-time schema contract keys
   * on, so every route here is schema-checked like any other.
   *
   * `publicApiRegistrationBlocked` is the level-1 + D21 gate. When it refuses,
   * NOTHING is registered — no door to probe — and the reason is logged once at
   * boot, because an operator who set the env var and got nothing needs to be
   * told why rather than left to guess.
   */
  /*
   * The pay page's API, for whoever holds a pay link. A sibling at the root,
   * like the public namespace: `/pay/*` is served on the pay address (often a
   * customer domain), and every route asks first whether customers can reach
   * it at all.
   */
  const payDeps: PayRoutesDeps = {
    meta,
    sources: paymentSources,
    checkout: paymentCheckout,
    readyProviders: (mode) => readyInMode({ meta, manifests: appManifests, runtime: () => addOnRuntime }, mode),
    secret: env.ADMINIUM_SECRET,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
    desktop: env.ADMINIUM_RUNTIME === 'desktop',
    trustProxy: env.ADMINIUM_TRUST_PROXY,
    receiptSent: createReceiptMail(receiptMail),
    providerFor: paymentProviderLookup,
    cardTesting,
    mayPay: (payable) => mayPayRecord({ meta, sources: paymentSources }, payable),
    // An install's own settings name its business while Studio's Legal texts have none.
    identity: installIdentity,
  };
  await app.register(payRoutes(payDeps));

  // The pay page's HTML, its own files and the demo's hosted page, each with
  // the pay page's own content policy (set last, in its own scope).
  await app.register(
    payPageRoutes({
      meta,
      storage,
      demo: paymentDemo,
      demoSubscriptions: subscriptionDemo,
      noscript: createPayPageReader(payDeps).noscript,
      networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
    }),
  );

  // The mail door (`/m/`): the unsubscribe page, the one-click and counted
  // click links. Always registered, like the pay page: a marketing mail's
  // links must work whether or not the public API is open; every route asks
  // first whether the outside can reach this server.
  /*
   * A form's answer, and a sign-up's confirmation: the engine takes both for
   * a stranger. The forms scope is the tables the apps open to forms
   * (`forms/scope.ts`), read again whenever anything installed moves.
   */
  const formsData = async (connectionId: string) => manager.data(connectionId);
  const formsViews = (connectionId: string) => publicViews.viewFor(connectionId);
  const formsScopes = createFormsScopes({ meta, modelOf: async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null });
  const formsWebsites = framingWebsites(app, listedWebsitesOf(meta));
  const formsConfirm = createFormsConfirm({ meta, secret: env.ADMINIUM_SECRET, consent, installs: () => addOnInstalls.fresh(), data: formsData, viewFor: formsViews });
  // A named survey's invitations: found by the token their links carry, spent by the answer.
  const surveyInvitations = createSurveyInvitations({ installs: () => addOnInstalls.fresh(), viewFor: formsViews, data: formsData, scopes: formsScopes });
  const answerDoor = createAnswerDoor({
    meta,
    secret: env.ADMINIUM_SECRET,
    data: formsData,
    viewFor: formsViews,
    installs: () => addOnInstalls.fresh(),
    scopes: formsScopes,
    writes: recordWrites,
    consent,
    switches: publicSwitches,
    websites: formsWebsites,
    invitations: surveyInvitations,
    reach: mailDoorFacts,
    // The files a file question names: attached in the answer's own transaction.
    files: formsFiles,
    hub: () => (app.hasDecorator('realtime') ? app.realtime : undefined),
    realtime: () => (app.hasDecorator('realtime') ? app.realtime : null),
  });
  // A sign-up waiting for its click lets go after thirty days, and so does a public tick nobody confirmed; the forms' counts older than any cap reads go too.
  jobs.scheduler.registerSchedule(FORMS_SWEEP_NAME, FORMS_SWEEP_CRON, async () => {
    const expired = (await formsConfirm.expirePending()) + (await tickConfirm.sweep());
    const pruned = (await formMarksRepo(meta).prune(Date.now() - 2 * DAY_MS)) + (await chatCaps.prune(Date.now()));
    if (expired > 0 || pruned > 0) app.log.info({ expired, pruned }, 'forms sweep');
  });

  await app.register(
    calendarFeedDoor({
      meta,
      secret: env.ADMINIUM_SECRET,
      manager,
      viewFor: (connectionId) => factsViewFor(meta, connectionId),
      leave: leaveFeed,
      // A person's own feed shows what the app's customer lists would show them now.
      customerKeyOf,
    }),
  );
  await app.register(
    mailDoorRoutes({ meta, secret: env.ADMINIUM_SECRET, consent, mirror: (event, address) => consentMirror.mirrorEvent(event, address), ...mailDoorFacts, confirm: formsConfirm, tickConfirm }),
  );
  /*
   * A PERSON'S ONE ERASURE, for the engine's own callers: the Object page and
   * the found people's keeping sweep erase by address exactly as the privacy
   * page does (their sessions ended, their answers' files and chats gone).
   */
  const eraseAsEngine = (address: string, scope?: EraseScope) => erasePerson(engineErase(), address, scope);
  // The Object page (`/m/o/`): a found person objects, and is erased. Beside the unsubscribe page, by the door's rules.
  await app.register(
    objectDoorRoutes({
      meta,
      manager,
      secret: env.ADMINIUM_SECRET,
      consent,
      networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
      erase: (address, person) => eraseAsEngine(address, { apps: null, by: '', objecting: person }),
    }),
  );
  // The marketing text confirm page (`/m/t/`): double opt-in, by the link in the mail that asks. Beside the unsubscribe page.
  await app.register(
    textConfirmDoorRoutes({
      meta,
      secret: env.ADMINIUM_SECRET,
      consent,
      ...mailDoorFacts,
      texts: textMarketing.confirm,
    }),
  );
  /*
   * THE PEOPLE A SOURCE FOUND (`leads/`): kept by the lead door as the staff
   * member, told at once, and erased by the keeping sweep at their "tell by"
   * day when they could not be told, or once their keeping time is over.
   */
  const leadsPeopleDeps: KeepFoundPeopleDeps = {
    app,
    meta,
    manager,
    consent,
    writes: recordWrites,
    secret: env.ADMINIUM_SECRET,
    reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
    viewFor: (connectionId) => publicViews.viewFor(connectionId),
    // A found person may be told in the language of each switched-on register's country: a purpose is needed in each.
    sourceLanguages: (addOn) => sourceLanguages(meta, { installId: addOn.installId, manifest: addOn.manifest }),
    onQueued: (addOnKey) => {
      void jobs.enqueue({ kind: OUTBOX_SEND_JOB_KIND, payload: { app: addOnKey }, dedupeKey: `${OUTBOX_SEND_JOB_KIND}:${addOnKey}` }).catch((error: unknown) => {
        app.log.warn({ err: error, addOnKey }, 'the tell mail send job could not be queued; the sweep will send it');
      });
    },
  };
  const sweepLeads = () => sweepFoundPeople({ meta, manager, consent, erase: eraseAsEngine, log: app.log });
  jobs.scheduler.registerSchedule(FOUND_PEOPLE_SWEEP_NAME, FOUND_PEOPLE_SWEEP_CRON, async () => {
    await sweepLeads();
  });

  // The pages a stranger sees (`/x/`): forms, drawn by the engine from the
  // forms add-ons' tables. Always registered, like the pay page: a form needs
  // no public API; every route asks first whether the outside can reach this
  // server.
  await app.register(
    formsDoorRoutes({
      meta,
      catalog: formsCatalog,
      secret: env.ADMINIUM_SECRET,
      storage,
      websites: formsWebsites,
      answers: answerDoor,
      invitations: surveyInvitations,
      uploads: publicUploads,
      endings: landingEndings,
      networkFeatures: receives,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
      // A live form's views and sends are counted; at "Per visitor" its own page asks first.
      views: counting.counter,
      visitors: counting.visitors,
      choices: counting.choices,
      // A form block's `?on=`: the live landing page that holds it.
      landing: landingCatalog,
    }),
  );
  // Where a person connects their own outside account (`/x/connect`), signed in or not.
  await app.register(connectDoorRoutes({ meta, accounts: connectedAccounts }));
  // How far one row has come, for whoever holds its private link (`/x/status`).
  const statusPictures = { storage, kept: createPictureStore(storage), cache: createPictureCache() };
  await app.register(statusDoorRoutes({ ...statusReads, key: statusDoorKey, answers: statusAnswers, caps: statusCaps, nudge: () => jobs.nudge(), pictures: statusPictures, startPay: statusStartPay, reach: mailDoorFacts }));
  // A shared tablet people use with a PIN (`/x/pin`).
  await app.register(pinDoorRoutes({ meta, door: pinDoor, reach: mailDoorFacts }));
  // An error a customer page had in its visitor's browser (`/x/errors`), while the operator's switch allows it.
  await app.register(pageErrorRoutes());
  // The visitor banner's "Yes" and "Cookie choice" (`/x/consent/visit`).
  await app.register(
    xConsentRoutes({
      meta,
      key: counting.visitors.key,
      // Read again within the last few seconds: another process's change reaches this one's "yes" at once.
      levelNow: () => counting.counter.levelNow(),
      // What is counted and what each visitor said: `/x/choice`.
      snapshot: () => counting.counter.snapshot(),
      choices: counting.choices,
      // What a page showed and measured (`POST /x/m`).
      counter: counting.counter,
      networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
      // A click is counted only under a name the app's published site gives the button or link.
      clicks: siteClicks(() => installedApps.current()),
      // And on a landing page, only under a name the live page gives it.
      landingClicks: landingClicks(landingCatalog),
    }),
  );

  /*
   * THE PAGES DOOR (`/x/pages/`): a landing page, drawn by the engine from a
   * landing pages add-on's own table, its head written by the server. Always
   * registered, like the forms door, and gated per request by the same reach.
   */
  const pageHosts = async (): Promise<Readonly<Record<string, { home: string }>>> => (app.surfaceSettings === null ? ((await settingsRepo(meta).get('surfaces.pageHosts')) ?? {}) : ((await app.surfaceSettings.read()).pages ?? {}));
  await app.register(
    pagesDoorRoutes({
      meta,
      catalog: landingCatalog,
      forms: formsCatalog,
      storage,
      pageHosts,
      // A live page's views are counted, and at "Per visitor" its data says what the banner reads.
      views: counting.counter,
      visitors: counting.visitors,
      choices: counting.choices,
      networkFeatures: receives,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
    }),
  );
  // THE SITE DOOR (`/x/sites/api/`): what a site's page reads, gated per request like the pages door (`routes/sites-door/`).
  const siteReads = createSiteReadCache();
  app.decorate('sitesDoor', {
    onRecordEvent(event: { connectionId: string; table: { id: string } }) {
      siteReads.forget(event.connectionId, event.table.id);
    },
  });
  await app.register(
    sitesDoorRoutes({
      meta,
      surfaces: () => installedApps.current(),
      open: env.ADMINIUM_SITES,
      networkFeatures: receives,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
      scopes: siteScopes,
      viewFor: (connectionId) => publicViews.viewFor(connectionId),
      data: (connectionId) => manager.data(connectionId),
      switches: publicSwitches,
      surfaceSettings: async () => (app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read()),
      previewHolds: async (request, address, surface) => app.hasDecorator('comingSoon') && (await app.comingSoon.previewHolds(request, address, surface)),
      ...(designPort === undefined ? {} : { thisComputer: (request) => askedOnThisComputer(request, designPort) }),
      cache: siteReads,
      secret: env.ADMINIUM_SECRET,
      writes: recordWrites,
      storage,
      views: counting.counter,
      choices: counting.choices,
    }),
  );
  // The customer sides that read pages the old way on a server with sites, for Studio to name (`landing/format-notes.ts`).
  const oldPageReaders = createOldPageReaders();
  // A shop's own pages: the live Landing pages an app's customer side shows, per install, read beside its skin (`landing/shop-pages.ts`).
  app.decorate('shopPages', createShopPages({ meta, catalog: landingCatalog, storage, views: counting.counter, oldReaders: oldPageReaders }));
  // A write to a landing pages table or a forms table: what the pages door keeps of a page is read again (`crud/after-record-write.ts`).
  app.decorate('landingDoor', {
    onRecordEvent(event: { connectionId: string; table: { id: string } }) {
      const installs = addOnInstalls.current();
      if (landingPagesTable(installs, event.connectionId, event.table.id) || formsTablesOn(installs, event.connectionId).some((tables) => tables.forms === event.table.id)) landingCatalog.forget();
    },
  });
  // Staff: a page's pictures, and where its pages answer (`routes/landing`).
  await app.register(
    async (api) => {
      await api.register(
        landingStaffRoutes({
          meta,
          catalog: landingCatalog,
          storage,
          pageHosts,
          // Who may read a file of Files: the files routes' own rule.
          hiddenFile: hiddenFileCheck(meta, manager),
          reachesRecord: fileRecordCheck(meta, manager),
          privateFile: privateFileCheck(meta, manager),
          reach: { networkFeatures: receives, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
          oldPageReaders,
        }),
      );
      // What Studio says of a site app: what anyone can see of it and where its forms go (`routes/sites-studio`).
      await api.register(sitesStudioRoutes({ surfaces: () => installedApps.current(), scopes: siteScopes }));
      // The legal texts the apps' customers read: per install, beside the server's own set (`routes/legal`).
      await api.register(legalRoutes({ meta, dataFor: async (connectionId) => (await manager.data(connectionId)).db }));
      // What each app and add-on asks a business to have checked in its own country, and its marks (`routes/points`).
      await api.register(pointRoutes({ meta, dataFor: async (connectionId) => (await manager.data(connectionId)).db }));
    },
    { prefix: API_PREFIX },
  );

  /*
   * THE LIVE CHAT'S DOOR (`/x/chat/`): a visitor's conversation, kept by the
   * engine in a chat add-on's own tables. Always registered, like the forms
   * door, and gated per request by the same reach. The store is the only
   * writer of conversations, messages and choices (the staff routes write
   * through it too); the caps count in the forms door's marks.
   */
  const chatCatalog = createChatCatalog({ meta, installs: () => addOnInstalls.fresh(), data: formsData, viewFor: formsViews, vouched: doorVouched });
  const chatCaps = createChatCaps({
    meta,
    secret: env.ADMINIUM_SECRET,
    // The breaker tripped: the people the chat tells learn it once.
    paused: async (addOn, until, at) => {
      const chat = await chatCatalog.forStaff(addOn);
      if (chat !== null) await tellChatPaused({ meta, secret: env.ADMINIUM_SECRET, hub: app.hasDecorator('realtime') ? app.realtime : undefined, chat, until, at });
    },
  });
  // "A chat is waiting": once per conversation until someone opens it (`chat/waiting.ts`).
  const chatWaiting = createChatWaiting({ meta, secret: env.ADMINIUM_SECRET, caps: chatCaps, hub: () => (app.hasDecorator('realtime') ? app.realtime : undefined), logger: app.log });
  // A chat made into a desk's ticket, or added to one: the desk writes the ticket, and keeps the chat's lines on it.
  const deskChat = createDeskChat({ intake: deskIntake, announce: announceDeskHeard, log: app.log });
  let chatTickets: ChatTickets | null = null;
  const chatStore = createChatStore({
    writes: recordWrites,
    hub: () => (app.hasDecorator('realtime') ? app.realtime : null),
    waiting: (chat, conversation) => chatWaiting.heard(chat, conversation),
    // A line of a chat linked to a ticket is copied onto it.
    heard: (chat, conversation, message) => chatTickets?.heard(chat, conversation, message),
  });
  // A chat add-on's conversations past the time its settings keep them: removed by the engine with their messages and choices.
  jobs.scheduler.registerSchedule(CHAT_TRANSCRIPTS_SWEEP_NAME, CHAT_TRANSCRIPTS_SWEEP_CRON, async () => {
    const swept = await sweepChatTranscripts({
      meta,
      manager,
      forget: (place, id) => chatStore.forget(place, id),
      // A chat linked to a ticket hands it whatever lines it is missing before it goes.
      keep: async (addOn, connectionId, id) => {
        const chat = await chatCatalog.forStaff(addOn);
        if (chat === null || chat.connectionId !== connectionId || chatTickets === null) return;
        const conversation = await chatStore.conversation(chat, id);
        if (conversation !== null) await chatTickets.catchUp(chat, conversation);
      },
    });
    if (Object.keys(swept).length > 0) app.log.info({ swept }, 'chat transcripts sweep');
  });
  // A visitor's address hash is read for three hours and kept no longer: swept every hour, the caps' marks and the answerer's notes.
  jobs.scheduler.registerSchedule(CHAT_ADDRESS_SWEEP_NAME, CHAT_ADDRESS_SWEEP_CRON, async () => {
    const at = Date.now();
    const swept = (await chatCaps.prune(at)) + (await chatAiTallyRepo(meta).pruneAddresses(at - CHAT_AI_ADDRESS_KEEP_MS));
    if (swept > 0) app.log.info({ swept }, 'chat address sweep');
  });
  // What staff do in a chat (`chat/staff.ts`): every write through the store.
  const chatStaff = createChatStaff({
    meta,
    secret: env.ADMINIUM_SECRET,
    store: chatStore,
    caps: chatCaps,
    waiting: chatWaiting,
    logger: app.log,
    // A reply is not mailed to a found person who has not been told yet.
    untold: (address) => untoldAddress({ meta, manager, viewFor: (connectionId) => publicViews.viewFor(connectionId) }, address),
    // A chat linked to a ticket whose address nobody confirmed is never mailed.
    mailHeld: async (chat, conversation) => (chatTickets === null ? false : chatTickets.mailHeld(chat, conversation)),
  });
  // The tables apps open to a chat: where a question left outside hours, and an enquiry made in hours, become a row.
  const chatScopes = createFormsScopes({ meta, modelOf: async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null, door: 'chat' });
  // Which app a chat goes to (a desk's ticket, or a row of a table opened to it), and the ticket's side of a chat.
  // A desk's merge moves the chats linked to its ticket, in its own transaction: only a chat on the desk's own database shares it.
  deskMergeChats = {
    async on(target) {
      const table = (await addOnInstalls.fresh()).refOf(target.connectionId, target.tickets.id);
      const chats: LiveChat[] = [];
      for (const stored of await storedChatAddOns(meta)) {
        if (stored.connectionId !== target.connectionId) continue;
        const chat = await chatCatalog.forStaff(stored.key);
        if (chat !== null && chat.connectionId === target.connectionId) chats.push(chat);
      }
      return {
        async relink(input, db) {
          const moved: string[] = [];
          const told: (() => void)[] = [];
          for (const chat of chats) {
            const only = input.only?.filter((one) => one.startsWith(`${chat.addOn}:`)).map((one) => one.slice(chat.addOn.length + 1));
            if (only !== undefined && only.length === 0) continue;
            for (const id of await chatStore.relink(chat, { table, from: input.from, to: input.to, only }, { on: db })) {
              moved.push(`${chat.addOn}:${id}`);
              told.push(() => chatStore.announceLinked(chat, id, { table, key: input.to }));
            }
          }
          return { moved, announce: () => told.forEach((one) => one()) };
        },
      };
    },
  };
  chatTickets = createChatTickets({ meta, store: chatStore, desk: deskChat, target: (readerKey) => deskMail.target(readerKey), scopes: chatScopes, installs: () => addOnInstalls.fresh(), links: deskMail.links, log: app.log });
  /*
   * The automatic answerer (`chat/answerer.ts`): off in a trial and on the
   * operator's AI kept to dashboards; every choice it makes goes into the
   * chat's own choices table through the store.
   */
  const chatAnswererBase = {
    meta,
    connections: aiConnections,
    offHere: chatAiOffHere(() => app.trialPolicy.profile === 'trial', env.ADMINIUM_AI_OPERATOR_SCOPE ?? null, (connectionId) => aiConnections.isOperator(connectionId)),
    once: createFormCaps(meta, capKey(env.ADMINIUM_SECRET)).once,
    budgetFacts: async (installId: string, addOn: string) => {
      const chat = await chatCatalog.forStaff(addOn, installId);
      if (chat === null) return null;
      return {
        people: await chatBudgetPeople(meta, chat.settings.tell, `table:${chat.connectionId}:${chat.settingsTable.table.id}:update`),
        name: chat.name,
        dailyTokens: chat.settings.dailyTokens,
        actionUrl: chatSettingsLink(addOn),
        mail: (await formsMailBlocked(meta, env.ADMINIUM_SECRET)) === null,
      };
    },
    hub: app.hasDecorator('realtime') ? app.realtime : undefined,
    logger: app.log,
  };
  const chatAnswerer = createChatAnswerer({
    ...chatAnswererBase,
    logChoice: async (row) => {
      const chat = await chatCatalog.forStaff(row.addOn, row.installId);
      if (chat !== null) await chatStore.logChoice(chat, row);
    },
  });
  // Who is there to answer a chat: each agent's "Available" switch, and whether a page of theirs is open (`chat/presence.ts`).
  const chatPresence = createChatPresence({ meta, hub: () => (app.hasDecorator('realtime') ? app.realtime : null) });
  // Signed-in visitors: a website vouches only while it may frame the chat here, and holds a key (`chat/identity.ts`).
  const websiteKeys = listedWebsiteKeysOf(meta);
  const chatIdentityKeys = async () => {
    const [keys, framing] = await Promise.all([websiteKeys(), formsWebsites()]);
    return new Map([...keys].filter(([origin]) => framing.includes(origin)));
  };
  const chatIdentityTally = createIdentityTally();
  const chatDoor = createChatDoor({
    meta,
    secret: env.ADMINIUM_SECRET,
    catalog: chatCatalog,
    // While a chat's `needs_someone` is on, its window is told whether someone is there.
    presence: chatPresence,
    store: chatStore,
    caps: chatCaps,
    // A question left outside hours becomes a row through an app's `chat` entry, under the forms door's rules.
    questions: {
      meta,
      secret: env.ADMINIUM_SECRET,
      scopes: chatScopes,
      installs: () => addOnInstalls.fresh(),
      data: formsData,
      viewFor: formsViews,
      writes: recordWrites,
      switches: publicSwitches,
    },
    ai: opts.chatSeams?.ai ?? chatAiFrom({ connections: aiConnections, offHere: chatAnswererBase.offHere }),
    answerer: () => opts.chatSeams?.answerer ?? chatAnswerer,
    tickets: chatTickets,
    // "Came from" keeps a page's path only on one of the business's own listed websites.
    websites: formsWebsites,
    identityKeys: chatIdentityKeys,
    identityTally: chatIdentityTally,
  });
  await app.register(addOnFrameRoutes({ meta, store: addOnStore, vouched: doorVouched, websites: formsWebsites }));
  await app.register(
    chatDoorRoutes({
      meta,
      catalog: chatCatalog,
      door: chatDoor,
      secret: env.ADMINIUM_SECRET,
      websites: formsWebsites,
      networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
      desktop: env.ADMINIUM_RUNTIME === 'desktop',
      trustProxy: env.ADMINIUM_TRUST_PROXY,
    }),
  );
  // Staff: what a chat's automatic answers can do here, and "Try a question" (`routes/chat-ai`).
  await app.register(
    async (api) => {
      await api.register(
        chatAiRoutes({
          meta,
          answerer: chatAnswererBase,
          install: async (addOn, installId) => {
            const chat = await chatCatalog.forStaff(addOn, installId);
            if (chat === null) return null;
            const defaultLanguage = chatLanguageOf(await settingsRepo(meta).get('locale.default'), await offeredLanguages(meta));
            return {
              installId: chat.installId,
              connectionId: chat.connectionId,
              settingsTable: chat.settingsTable.table.id,
              answersTable: chat.answers.table.id,
              dailyTokens: chat.settings.dailyTokens,
              defaultLanguage,
              answers: answererAnswers(await readAnswers(chat), defaultLanguage),
            };
          },
        }),
      );
      // Staff: take, reply (and the reply by mail), close, reopen, an enquiry, a draft, presence, the settings page's status, the breaker (`routes/chat`).
      await api.register(
        chatStaffRoutes({
          meta,
          catalog: chatCatalog,
          store: chatStore,
          staff: chatStaff,
          caps: chatCaps,
          scopes: chatScopes,
          installs: () => addOnInstalls.fresh(),
          ai: { connections: opts.chatSeams?.drafts ?? aiConnections, offHere: chatAnswererBase.offHere },
          secret: env.ADMINIUM_SECRET,
          // The status read's reach answer is the doors' own, as the forms status reads it.
          reach: { networkFeatures: env.ADMINIUM_NETWORK_FEATURES, desktop: env.ADMINIUM_RUNTIME === 'desktop', trustProxy: env.ADMINIUM_TRUST_PROXY },
          tickets: chatTickets,
          handed: (chat, conversationId, to, byName) => chatWaiting.handed(chat, conversationId, to, byName),
          presence: chatPresence,
          identity: { keys: chatIdentityKeys, tally: chatIdentityTally },
        }),
      );
      /*
       * Staff of a landing pages add-on: Milo's draft of a page, the live forms
       * a Form block may name, a funnel's rule (`routes/landing`). A draft is a
       * person's own work on their own key, so a trial lets it run (the
       * operator's AI kept to dashboards does not).
       */
      await api.register(
        landingDraftAndReadsRoutes({
          meta,
          installs: () => addOnInstalls.fresh(),
          data: formsData,
          catalog: formsCatalog,
          endings: landingEndings,
          ai: { connections: opts.landingSeams?.drafts ?? aiConnections, offHere: chatAiOffHere(() => false, env.ADMINIUM_AI_OPERATOR_SCOPE ?? null, (connectionId) => aiConnections.isOperator(connectionId)) },
        }),
      );
      /*
       * An add-on page's own-key words and pictures (`routes/ai-make`), as the person, behind `ai.make`:
       * the person's own work, so a trial lets it run (the operator's AI kept to dashboards does not).
       */
      const makeCatalog = createCatalogClient({ meta, networkFeatures: env.ADMINIUM_NETWORK_FEATURES });
      await api.register(
        aiMakeRoutes({
          meta,
          storage,
          connections: opts.aiMakeSeams?.connections ?? aiConnections,
          offHere: (connection) => env.ADMINIUM_AI_OPERATOR_SCOPE === 'dashboard' && aiConnections.isOperator(connection.id),
          networkFeatures: () => makeCatalog.networkFeaturesAllowed(),
          uploadMaxBytes: caps?.uploadMaxBytes ?? null,
          warn: (fields, message) => app.log.warn(fields, message),
        }),
      );
      // Its funnels' visit steps: a site's pages, product views and counted clicks, per day (`routes/landing/visits.ts`).
      await api.register(
        landingVisitsRoutes({
          meta,
          installs: () => addOnInstalls.fresh(),
          catalog: landingCatalog,
          siteApps: () => installedApps.current().flatMap((one) => (one.site === true && one.side === 'customer' ? [one.appKey] : [])),
          names: thingNameSources({ landing: landingCatalog, forms: formsCatalog, surfaces: () => installedApps.current(), data: (connectionId) => manager.data(connectionId) }),
        }),
      );
    },
    { prefix: API_PREFIX },
  );

  const publicBlocked = publicApiRegistrationBlocked(env);
  if (publicBlocked === null) {
    await app.register(
      async (api) => {
        await api.register(publicRoutes({
      ...(opts.demo === undefined ? {} : { demo: true }),
        env,
        meta,
        video,
        mailFileServed: (fileId) => mailFiles.servedAs(fileId),
        limiter: opts.publicLimiter,
        classrooms: publicClassrooms,
        manager,
        isEnabled: publicGate.isEnabled,
        switches: publicSwitches,
        deskLinks: deskMail.linkRoutes,
        // A customer's requests, the web form and the help centre (`routes/public/desk.ts`).
        desk: { door: deskCustomers, help: deskHelp },
        resolver: publicResolver,
        views: publicViews,
        stats: publicStats,
        // The door. The SAME pipeline the queued job and the automation step
        // use, so "one profile draws one document however it was asked for"
        // survives a third entry point.
        documents,
        storage,
        writes: recordWrites,
        ledgers,
        // A customer's review of a row: the app's word and the add-on that keeps it, as installed now (`reviews/`).
        reviews: { installs: () => addOnInstalls.fresh(), readInstalls: () => addOnInstalls.recent() },
        quizzes: { installs: () => addOnInstalls.fresh() },
        special: { installs: () => addOnInstalls.fresh(), vouched: doorVouched, noticeReady: (installId) => privacyNoticeReady(meta, installId), forget: async (rows) => { const gone = await specialErasure.erase(rows); if ((await specialErasure.count(rows)) > 0) throw new Error('some of what is kept apart is still there'); return gone; }, storage, uploads: publicUploads, columns: columnUploads, log: app.log },
        calendars: calendarSync,
        statusLinks: statusErasure,
        pins: pinGone,
        pay: publicPay,
        cardTesting,
        // Memberships from an app's page: joining, what a member holds, and what they do themselves.
        memberships: {
          signup: { meta, sources: paymentSources, writes: recordWrites, app, changes: membershipChanges, subscriptionFor: subscriptionLookup, enqueue: (input) => jobs.enqueue(input), secret: env.ADMINIUM_SECRET, heard: withdrawalMoney.heard },
          service: { meta, manifests: appManifests, runtime: () => addOnRuntime, subscriptionFor: subscriptionLookup, demo: true, policy: policyOf(app) },
          // The member's own refund, never a person on the staff's.
          refund: async (attemptId, amount, key, still) => await membershipRefund(paymentRefundDeps, { attemptId, amount, key, note: 'Withdrawn within the legal period.', requestedBy: null, byMember: true, still }),
          refundPause: refundPauseFee,
          stillPaying: (row) => stillPaying(membershipPrivacy, row),
          endPaidByOthers: (rows) => endPaidByOthers(membershipPrivacy, rows),
          currencyOf: (connectionId) => paymentSources.connectionCurrency(connectionId),
          settingOf: async (connectionId, table, column) => (await paymentSources.setting?.(connectionId, table, column)) ?? null,
          // A cancel form that matched no membership by itself: the payment managers look it up.
          staff: { hub: membershipWatchDeps.hub, appName: membershipWatchDeps.appName },
        },
        // A rehearsal's rows go in their app's list of sample rows (made first when there is none).
        rehearsal: { ledgerFor: ledgerMaker(meta, (app, connectionId) => createSampleDataService(sampleDataDeps).ledgerFor(app, connectionId)) },
        // "Delete my details" withdraws a yes before it empties the column that held it.
        peopleConsent: consentMirror,
        // A verified person's own standing on the app's texts, for their Prefs.
        texts: { consent: sms.consent, country: () => sms.readingCountry(), ready: () => sms.ready() },
        // A signed-in person's own data, found as the privacy download finds it, within the key's install (plan 92 LA25).
        download: { consent, secret: env.ADMINIUM_SECRET },
        // A guest's file for an app's column, and the holds a write that names it makes.
        uploads: { store: publicUploads, columns: columnUploads },
        // A guest's own draft removed through its link: its files to the bin, as a staff delete sends them.
        files: fileReconciler,
        // A look at one row of an entry marked `counted`, for the Visitors tab.
        counter: counting.counter,
      }));
      },
      { prefix: API_PREFIX },
    );
    app.log.info(
      { origins: env.ADMINIUM_PUBLIC_API_ORIGINS },
      'public API namespace registered (still gated by the publicApi.enabled setting)',
    );
  } else if (env.ADMINIUM_PUBLIC_API_ORIGINS !== undefined) {
    // Only warn when the operator ASKED for it. An instance that never set the
    // variable is not misconfigured and should not be told it is.
    app.log.warn({ reason: publicBlocked }, 'public API not registered');
  }

  // Add-on acquisition. The two job kinds are registered unconditionally;
  // NEITHER of them can reach the network
  // on its own, because the catalog client's gate (`ADMINIUM_NETWORK_FEATURES`
  // AND the default-off `addOns.catalogEnabled` setting) is checked before any
  // URL is constructed — the same shape as telemetry below, and pinned by
  // `add-on-network-isolation.test.ts`. Registering the schedule is not consent.
  const jobsAddOnCatalog = createCatalogClient({
    meta,
    networkFeatures: env.ADMINIUM_NETWORK_FEATURES,
  });
  registerAddOnAcquireHandlers(jobs.registry, {
    meta,
    store: addOnStore,
    catalog: jobsAddOnCatalog,
    // The server starting and the daily tick ask for both lists in one request when both are on.
    both: { apps: appCatalog, appStore },
  });
  jobs.scheduler.registerSchedule(
    CATALOG_REFRESH_SCHEDULE_NAME,
    CATALOG_REFRESH_CRON,
    async () => enqueueCatalogRefresh(meta),
    { jitterMs: CATALOG_REFRESH_JITTER_MS },
  );

  // App acquisition (b G8-D3/D5): the add-on jobs' twins, behind the app
  // catalog's own switch and cached in the app store.
  registerAppAcquireHandlers(jobs.registry, {
    meta,
    store: appStore,
    catalog: appCatalog,
    // Its own daily tick stands down where the add-on refresh just before it asked for both lists.
    coveredByBoth: async () => {
      if (!(await jobsAddOnCatalog.isEnabled())) return false;
      const cached = await appStore.readCatalogCache();
      return cached !== null && Date.now() - cached.fetchedAt < CATALOG_BOTH_FRESH_MS;
    },
  });
  /*
   * A new install lists what adminium.dev offers from its first start, and a
   * server whose list is a day old asks again without waiting for 05:00. A job,
   * never a wait: a firewall that drops instead of refusing must not hold the
   * start. Asked for only by a command that starts a server for people
   * (`start`, `dev`, `design`, the desktop), never by composing one in a test.
   * Not in trial mode: a trial sleeps and wakes many times a day, and each wake
   * should cost a start and nothing more. Its daily tick and the Add-ons page
   * still ask.
   */
  if (opts.catalogBootRefresh === true && app.trialPolicy.profile !== 'trial' && app.trialPolicy.profile !== 'demo') {
    app.addHook('onReady', async () => {
      try {
        const stale = async (store: { readCatalogCache(): Promise<{ fetchedAt: number } | null> }): Promise<boolean> => {
          const cached = await store.readCatalogCache();
          return cached === null || Date.now() - cached.fetchedAt > CATALOG_STALE_MS;
        };
        const addOnsOn = await jobsAddOnCatalog.isEnabled();
        const appsOn = await appCatalog.isEnabled();
        // The add-on refresh asks for both lists when both are on.
        if (addOnsOn && ((await stale(addOnStore)) || (appsOn && (await stale(appStore))))) await enqueueCatalogRefresh(meta);
        else if (appsOn && (await stale(appStore))) await enqueueAppCatalogRefresh(meta);
      } catch (error) {
        app.log.warn({ err: error }, 'the lists of adminium.dev were not asked for at start');
      }
    });
  }
  // An app's sample data is added by a job (its rows and images in one go).
  registerSampleDataHandler(jobs.registry, sampleDataDeps);
  // …and what is left of a removal pressed while Adminium was still writing.
  registerSampleRemoveHandler(jobs.registry, sampleDataDeps);
  jobs.scheduler.registerSchedule(
    APP_CATALOG_REFRESH_SCHEDULE_NAME,
    APP_CATALOG_REFRESH_CRON,
    async () => enqueueAppCatalogRefresh(meta),
    { jitterMs: CATALOG_REFRESH_JITTER_MS },
  );

  /**
   * The add-on runtime — the point at which installed
   * add-on code enters this process.
   *
   * O1 was ratified in-process on 2026-08-29 on the plan's recorded
   * recommendation, so this loads server halves from the installed bundle on
   * local disk and nowhere else, after re-checking each file against the hash
   * recorded when it was unpacked.
   *
   * Best-effort and AFTER everything else is composed: an add-on whose bundle is
   * corrupt must cost its own integration and nothing more. A boot that died
   * here would take an entire instance down for one broken third-party module,
   * which is the opposite of the trade this design is making.
   */
  /*
   * ONE function, called at boot AND from the add-on routes. It was an IIFE
   * that ran once; making it a named function is what lets install, upgrade,
   * enable/disable and uninstall rebuild without a restart — the behaviour
   * `runtime.ts` has claimed since wave 26 and that round trip has been
   * unable to demonstrate.
   */
  /*
   * An add-on's install, update or uninstall goes through its gate: the row
   * says `updating` while it runs, and the add-ons are loaded again after.
   * And code that decides may leave a rejected promise behind: dropped, logged.
   */
  bindDeciderGates({
    // Deciding code is loaded once per key (one version per server), so its gate is the key's: every install of it.
    status: async (addOnKey) => {
      const rows = (await manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET)).listByKey(addOnKey)).filter((entry) => entry.row.kind === 'add-on');
      return rows.find((entry) => entry.row.status === 'updating')?.row.status ?? rows[0]?.row.status ?? null;
    },
    setStatus: async (addOnKey, status) => {
      const repo = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
      for (const row of (await repo.listByKey(addOnKey)).filter((entry) => entry.row.kind === 'add-on')) await repo.setStatus(row.row.id, status);
    },
    rebuild: () => rebuildAddOnRuntime(),
  });
  installRejectionGuard((message, data) => app.log.error(data, message));

  // An add-on whose code ran out of time as it was loaded, on a computer too busy: loaded again until it is there.
  const loadAgain = createLoadAgain({ load: (late) => addOnBuilds.again(late), log: app.log });
  app.addHook('onClose', async () => loadAgain.stop());

  const addOnBuilds = createAddOnBuilds({
    installed: async (first) => {
      const repo = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
      // Only an add-on whose install finished is loaded: one still `installing`, or being changed, answers nothing.
      const parsed = (await repo.list('add-on')).filter((entry) => isLoadable(entry.row.status)).flatMap((entry) => {
        const result = validateManifest(entry.document);
        if (!result.ok || !isAddOnManifest(result.manifest)) {
          if (first) app.log.warn({ key: entry.row.manifestKey }, 'installed add-on manifest no longer validates');
          return [];
        }
        return [{ manifest: result.manifest, version: entry.row.version }];
      });
      // Once per key: every install of an add-on runs the same code (one version per server).
      return parsed.filter((p, at) => parsed.findIndex((other) => other.manifest.key === p.manifest.key) === at);
    },
    build: async (installed, loaded) =>
      buildAddOnRuntime({
        store: addOnStore,
        installed,
        loaded,
        // Read at every build: a download a moment ago is trusted by the time its add-on is installed.
        trust: await trustSources(meta),
        log: (message, data) => app.log.warn(data, message),
      }),
    state: () => addOnRuntime,
    // Published where the document pipeline and `GET /documents/kinds` read it.
    put: (state) => void (addOnRuntime = state),
    heard: (late) => loadAgain.heard(late),
    built: (runtime, installed) => addOnsBuilt(runtime, installed),
  });

  rebuildAddOnRuntime = async () => {
    // An add-on was installed, updated, switched or removed here: what is installed is read again at the next write.
    addOnInstalls.changed();
    // …and what still names tables dropped while it was away is looked for once more.
    oldReceipts.again();
    await addOnBuilds.all();
  };

  /** What a build of all of them found is logged, and their event code is loaded. */
  const addOnsBuilt = async (runtime: AddOnRuntimeState, once: readonly InstalledAddOn[]): Promise<void> => {
    const repo = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
    for (const problem of runtime.problems) {
      app.log.error({ key: problem.addOnKey, reason: problem.reason }, problem.message);
    }
    for (const conflict of runtime.conflicts) {
      // Never silent: an operator looking at a slot filled by an add-on they
      // did not expect has to be able to find out why.
      app.log.warn(conflict, 'add-on slot conflict — the lower `order` wins');
    }

    // Event handlers become job kinds on the SHARED registry, so add-on work
    // gets the worker's retries, cancellation and `jobs:<jobId>` progress.
    // One kind per key and event: the code is loaded once per key (one version per server), and each run
    // names its install, whose credential it then uses.
    // Only from a package Adminium vouches for, as a contract's provider is.
    const trust = await trustSources(meta);
    const halves = await importVouchedEventHalves({
      packages: once.map(({ version, manifest }) => ({ key: manifest.key, version, events: manifest.addOn.events ?? [] })),
      vouched: (key, version) => packageVouched(addOnStore, trust, key, version),
      importHalf: (key, version, server) => importServerHalf(addOnStore, key, version, server),
      log: (message, data) => app.log.error(data, message),
      // Said on the Add-ons page too, beside the providers left out.
      refused: (key, version) =>
        runtime.problems.push({
          addOnKey: key,
          reason: 'UNTRUSTED_PROVIDER',
          message: `"${key}" ${version} has event code, and this package is neither one this build bundles nor one downloaded from the catalogue, so that code was not loaded.`,
        }),
    });
    const events = halves.map((half) => {
      const manifest = once.find((one) => one.manifest.key === half.addOnKey)!.manifest;
      return {
        ...half,
        // Built from the MANIFEST, so no caller can widen the allow-list.
        http: addOnHttpClientFor(meta, manifest, { policy: app.trialPolicy }),
        credential: async (installId: string | undefined) => {
          const install = await installOfRecord(repo, manifest.key, installId);
          if (install === null) return null;
          // Never the whole envelope: an OAuth one holds the client secret and the refresh token.
          const held = await repo.getCredential(install.row.id);
          return held === null ? null : addOnVisibleCredential(held);
        },
      };
    });
    const registered = registerAddOnEventHandlers(jobs.registry, events);
    for (const refusal of registered.refused) {
      app.log.error(refusal, 'add-on event module does not export handle()');
    }
    if (registered.registered.length > 0) {
      app.log.info({ kinds: registered.registered }, 'registered add-on event handlers');
    }
  };

  /*
   * Best-effort and AFTER everything else is composed: an add-on whose bundle
   * is corrupt must cost its own integration and nothing more. A boot that
   * died here would take an entire instance down for one broken third-party
   * module, which is the opposite of the trade this design is making.
   *
   * AND AFTER THE BUNDLED SEED. On an empty data directory — every redeploy on
   * a host with no persistent disk — the seed is what puts a bundled add-on's
   * files back, and a runtime built before it finishes finds no pin, records
   * `IMPORT_FAILED`, and is not built again until something unrelated
   * rebuilds it. 0.2.9 lost that race by 60–90 ms on each of the three such
   * boots measured. The seed settles either way (it catches its own failures),
   * so this always runs.
   */
  /*
   * PUT BACK WHAT THE DEPLOY TOOK, THEN KEEP A COPY OF WHAT IS LEFT.
   *
   * After the bundled seeds, because a package the image carries is already
   * back by now and restoring over it would be work for nothing. BEFORE the
   * runtime build and the missing report below, because both read the store:
   * 0.2.9 built the runtime 60-90 ms ahead of the seed and an add-on restored
   * afterwards stayed dark until an unrelated toggle, which is the same race
   * one step further along.
   *
   * The keep pass runs on every boot and skips any row that already names a
   * copy, so an instance that predates 0037 becomes protected without anyone
   * reinstalling anything, and a later boot costs one `versions()` call per
   * install.
   */
  // The add-ons installed as this boot begins, before any request is served: what the one-time trust carry-over may
  // consider (`add-ons/trust-carry-over.ts`); null once it has run.
  const carryOverCandidates = await trustCarryOverCandidates(meta, manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET))).catch((err: unknown) => {
    app.log.warn({ err }, 'could not read which add-ons were installed before this release');
    return null;
  });
  // …and the rules on the clock an update shows old rows to (`automations/old-matches.ts`): before anything makes a new one.
  // Where it can't be read now, the first tick does it before any rule runs.
  await noteOldMatches(meta).catch((err: unknown) => app.log.warn({ err }, 'could not note yet which rules find old rows only since this version'));
  // `/readyz` answers 503 until both seeds have settled (`routes/system`).
  let packagesSeeding = true;
  void Promise.all([appSeed, addOnSeed]).finally(() => {
    packagesSeeding = false;
  });
  if (!app.hasDecorator('packagesSeeding')) app.decorate('packagesSeeding', () => packagesSeeding);
  const packagesReady = Promise.all([appSeed, addOnSeed])
    .then(async () => {
      const repo = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
      const storeFor = (kind: string): AddOnStore | null =>
        kind === 'app' ? appStore : kind === 'add-on' ? addOnStore : null;
      const copies = createPackageCopies({
        files: storage,
        filesRepo: filesRepo(meta),
        manifests: repo,
        storeFor,
        log: (level, message, data) => {
          app.log[level](data ?? {}, message);
        },
        trust: keptCopyTrust(meta),
        reviews: app.packageReviews,
      });

      let restoredApp = false;
      for (const kind of ['add-on', 'app'] as const) {
        for (const installed of await repo.list(kind)) {
          const store = storeFor(kind);
          if (store === null) continue;
          // An app the project folder carries has no package to keep or put back.
          if (kind === 'app' && (installed.row.source === FOLDER_SOURCE || appFiles.sourceOf(installed.row.manifestKey) === 'folder')) continue;
          const here = await packageIsInStore(store, {
            key: installed.row.manifestKey,
            version: installed.row.version,
          });
          if (here) {
            await copies.keep(installed);
            continue;
          }
          // Missing. A restore that fails is not fatal and not silent: the
          // report below still names the package, and the operator still sees
          // it as Missing in Studio.
          if (await copies.restore(installed) && kind === 'app') restoredApp = true;
        }
      }

      if (restoredApp) {
        // Same reason the bundled app seed refreshes: the registry was read
        // before these files existed, and an app nothing has re-read is an app
        // nothing serves.
        try {
          await installedApps.refresh();
        } catch (error) {
          app.log.warn({ err: error }, 'could not read installed apps after a restore');
        }
      }

      // Once, at the first boot of the release that made every provider need a vouched package: what ran before keeps
      // running. After the restore (a package put back from its copy is the one that ran) and before the runtime is built.
      if (carryOverCandidates !== null) {
        try {
          await carryOverTrust({ meta, manifests: repo, store: addOnStore, log: (message, data) => app.log.info(data, message) }, carryOverCandidates);
        } catch (error) {
          app.log.warn({ err: error }, 'could not carry over the trust of add-ons installed before this release');
        }
      }
    })
    .catch((err: unknown) => {
      // Never fatal: a boot that cannot reach its storage destination is still
      // a boot, and every package it could not bring back reads as Missing.
      app.log.warn({ err }, 'could not restore installed packages from their copies');
    });

  // In the background: the server answers before its add-ons' code is loaded. Settles either way (a caller that
  // must not ask an add-on too early, as a test does, waits on it).
  const addOnsLoaded = packagesReady
    .then(() => rebuildAddOnRuntime())
    .catch((err: unknown) => {
      app.log.error({ err }, 'the add-on runtime could not be built');
    });
  // `/readyz?deep=1` answers 503 until it has settled (`routes/system`): what a waker waits on.
  let addOnsLoading = true;
  void addOnsLoaded.finally(() => {
    addOnsLoading = false;
    // The start is over: from here only a visitor's request writes, and only to their own copy.
    opts.demo?.routing.seal();
  });
  if (!app.hasDecorator('addOnsLoading')) app.decorate('addOnsLoading', () => addOnsLoading);

  /*
   * NAME WHAT DID NOT COME BACK. The meta store remembers every install; the
   * data directory holds its files. After a deploy that emptied the directory,
   * the seeds restore only the exact versions this build bundles, and
   * everything else — an uploaded add-on, a version the build does not carry,
   * any app it does not carry — is gone while Studio still lists it as
   * installed. The log is the one place an operator on such a host looks, so it
   * says which, and what to do.
   */
  const installedChecked = packagesReady
    .then(async () => {
      const repo = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
      const refs = (rows: readonly InstalledManifest[]) =>
        rows.map(({ row }) => ({ key: row.manifestKey, version: row.version }));
      const dataDir = env.ADMINIUM_DATA_DIR;
      for (const { key, version } of await installedNotInStore(
        addOnStore,
        refs(await repo.list('add-on')),
      )) {
        app.log.error(
          { key, version, dataDir },
          'installed add-on is not on this server (its files in the data directory are gone), so none of ' +
            'it loads — upload the same package again, or uninstall it',
        );
      }
      // An app that came from the project folder never had a package, whether its folder is still there or not.
      const packaged = (await repo.list('app')).filter(({ row }) => row.source !== FOLDER_SOURCE && appFiles.sourceOf(row.manifestKey) !== 'folder');
      for (const { key, version } of await installedNotInStore(appStore, refs(packaged))) {
        app.log.error(
          { key, version, dataDir },
          'installed app is not on this server (its files in the data directory are gone), so it is not ' +
            'served — upload or download the same version and install it again, or uninstall it',
        );
      }
    })
    .catch((err: unknown) => {
      app.log.warn({ err }, 'could not check installed add-ons and apps against the data directory');
    });
  /*
   * Both run in the background and read the meta store. A server closed before
   * they settle waits for them, so its store is never closed under one of their
   * queries: a Postgres pool asked to end waits for that connection for ever.
   * Neither rejects.
   */
  app.addHook('onClose', async () => {
    await Promise.all([addOnsLoaded, installedChecked]);
  });

  // Telemetry. OPT-IN: `report()` reads `telemetry.enabled` FIRST and returns
  // before building a payload, so an instance that has not consented
  // makes zero network calls — the property `telemetry-network-isolation.test.ts`
  // pins. Registering the schedule is not consent; the schedule ticking on an
  // opted-out instance is a no-op read of one settings row.
  if (opts.telemetry !== false) {
    const telemetry = createTelemetryService({
      meta,
      version: APP_VERSION,
      envOverride: env.ADMINIUM_TELEMETRY,
    });
    jobs.scheduler.registerSchedule(
      TELEMETRY_SCHEDULE_NAME,
      TELEMETRY_CRON,
      async () => {
        await telemetry.report();
      },
      { jitterMs: TELEMETRY_JITTER_MS },
    );
  }

  // Scheduled-reports poll (M7 T6): every minute, enqueue a `report-run` job
  // per due report. `enqueueDueReports` dedupes per occurrence
  // (`report-run:<id>:<nextRunAt>`), so overlapping ticks collapse; the
  // scheduler's own no-overlap guard rides on top.
  jobs.scheduler.registerSchedule(SCHEDULED_REPORTS_POLL_NAME, SCHEDULED_REPORTS_POLL_CRON, async () => {
    await enqueueDueReports(meta, (input) => jobs.enqueue(input));
  });

  // Export retention: daily `ready` → `expired` sweep past
  // `expires_at`, then byte GC — expired snapshots (potentially
  // unmasked PII)
  // must not persist on disk past the promised retention window. `remove` is
  // idempotent and the worklist re-derives from rows, so a crash mid-pass
  // self-heals on the next tick.
  jobs.scheduler.registerSchedule(EXPORTS_RETENTION_SCHEDULE_NAME, EXPORTS_RETENTION_CRON, async () => {
    const repo = exportsRepo(meta);
    await repo.expireDue();
    const files = filesRepo(meta);
    for (const artifact of await repo.listExpiredArtifacts()) {
      await files.markDeleted(artifact.fileId);
      // Through the FILE's own destination, not the current default: an
      // artifact written before a destination was configured still lives on
      // this server's disk, and removing it from the new bucket would remove
      // nothing while leaving the real bytes behind forever.
      const row = await files.findById(artifact.fileId);
      if (row !== null) await storage.remove(row);
    }
  });

  // Files retention — see FILES_RETENTION_SCHEDULE_NAME for the
  // two halves. Counts are logged for the reason the meta GC logs its own: a
  // sweep that runs silently is indistinguishable from a sweep that is not
  // running.
  jobs.scheduler.registerSchedule(FILES_RETENTION_SCHEDULE_NAME, FILES_RETENTION_CRON, async () => {
    const settings = settingsRepo(meta);
    const repo = filesRepo(meta);
    const at = Date.now();

    /*
     * Both halves walk an id keyset and end on a short page: a file one pass
     * leaves (attached since it was listed, bytes that would not go) is
     * passed, never listed again, so a pass always ends.
     */
    const unattachedHours = await settings.get('files.unattachedHours');
    let trashed = 0;
    // A row that names an upload the write's own reconcile could not attach (it failed after the commit): it is that row's.
    const named = createNamedUploads({ meta, manager, blocks: columnBlocks, destinations: destinationResolver, logger: app.log });
    let claimed = 0;
    let kept = 0;
    let lastStale: string | undefined;
    for (;;) {
      const stale = await repo.listUnattachedBefore(at - unattachedHours * HOUR_MS, 100, lastStale);
      if (stale.length === 0) break;
      for (const file of stale) {
        const by = await named.namedBy(file);
        if (by === 'unsure') {
          kept += 1;
          continue;
        }
        if (by !== null) {
          if ((await repo.attach(file.id, by, at)) !== null) claimed += 1;
          continue;
        }
        // Binned only while still unclaimed, in the statement that bins it: a save that named it since keeps it.
        if (await repo.markDeletedIfUnattached(file.id, at)) trashed += 1;
      }
      lastStale = stale[stale.length - 1]!.id;
      if (stale.length < 100) break;
    }

    const trashDays = await settings.get('retention.filesTrashDays');
    let purged = 0;
    let failed = 0;
    let lastDue: string | undefined;
    // A held person's files stay in the bin. If the holds cannot be read, none is purged this run.
    let heldFiles: HeldKeys | null = null;
    try {
      heldFiles = await holdsRepo(meta).heldKeys();
    } catch (error) {
      app.log.warn({ err: error }, 'files retention sweep: holds could not be read, nothing purged');
    }
    for (; heldFiles !== null; ) {
      // `upload` only, asked in the query: an export's bytes are the exports
      // sweep's business and its retention is a different setting.
      // A mail's file a row let go is in the same bin, with the same days.
      const due = await repo.listTrashedUploadsBefore(at - trashDays * DAY_MS, { afterId: lastDue, limit: 100, kinds: ['upload', 'mail'] });
      if (due.length === 0) break;
      lastDue = due[due.length - 1]!.id;
      for (const file of due) {
        if (isRowHeld(heldFiles, file.entityConnectionId, file.entityTable, file.entityId)) continue;
        try {
          // BYTES FIRST, then the row: a row that survives a failed byte
          // deletion is retried on the next tick, where a byte deletion with no
          // row left is unreachable garbage forever. A picture's cleaned copy goes first of all.
          await removeCleanedPicture(storage, file);
          await storage.remove(file);
          await repo.purge(file.id);
          // Again, for a copy that was being kept while the bytes went.
          await removeCleanedPicture(storage, file).catch(() => undefined);
          purged += 1;
        } catch (error) {
          failed += 1;
          app.log.warn({ err: error, fileId: file.id }, 'could not remove a trashed file’s bytes');
        }
      }
      if (due.length < 100) break;
    }

    if (trashed > 0 || claimed > 0 || kept > 0 || purged > 0 || failed > 0) {
      app.log.info({ trashed, claimed, kept, purged, failed }, 'files retention sweep');
    }

    // The films no row holds any more, off the video service (`video/unused.ts`).
    if (video !== undefined) {
      const films = await sweepUnusedFilms({ meta, manager, blocks: columnBlocks, video, logger: app.log }, { at, unattachedHours });
      if (films.marked > 0 || films.removed > 0 || films.failed > 0) app.log.info(films, 'unused films sweep');
    }
  });

  // Meta-store retention (BRIEF). Every deletion is logged with its count:
  // a GC that runs silently is indistinguishable from a GC that is not running,
  // and "why is adminium_audit_log 4 GB" is exactly the question an operator
  // asks six months in, when there is nothing left to read.
  //
  // `retention.exportsDays` is deliberately absent — the exports sweep above
  // owns that lifecycle, including the artifact bytes on disk, which this pass
  // knows nothing about.
  jobs.scheduler.registerSchedule(
    PUBLIC_STATS_FLUSH_NAME,
    '* * * * *',
    async () => {
      await publicStats.flush();
    },
    { jitterMs: 2_000 },
  );
  // The last minute's counts, before the meta store closes.
  app.addHook('onClose', async () => {
    await publicStats.flush();
  });
  // Strangers' views and visits: written every minute and on shutdown, swept daily past their months.
  registerCountingSchedules(jobs.scheduler, { meta, counting, log: app.log });
  app.addHook('onClose', async () => {
    await counting.counter.flush();
  });
  // What has the project's folder, for whoever is about to stop this server (the desktop app asks before it does).
  if (!app.hasDecorator('designerBusy')) app.decorate('designerBusy', () => designer?.runner.busy() ?? null);
  // A Designer turn that runs is stopped, and its end written, before the store closes.
  app.addHook('onClose', async () => {
    await designer?.shutdown();
  });

  jobs.scheduler.registerSchedule(RETENTION_GC_SCHEDULE_NAME, RETENTION_GC_CRON, async () => {
    const settings = settingsRepo(meta);
    const at = Date.now();

    // FIRST, before anything is deleted: which rows are on hold. If that cannot be read, nothing goes tonight.
    let held: HeldKeys;
    try {
      await refreshHoldKeys({ meta, crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET), manager });
      held = await holdsRepo(meta).heldKeys();
    } catch (error) {
      app.log.error({ err: error }, 'retention sweep did not run: the keys of a hold could not be read');
      await sweepRunsRepo(meta).record({ startedAt: at, finishedAt: Date.now(), state: 'did-not-run', reason: 'hold-keys' });
      return;
    }

    // Fixed-policy, so they read no setting: a session past its own `expires_at`
    // and a used/expired reset token are not retained data, they are dead rows.
    // Both `gc()` implementations keep revoked/expired rows for 24 h so an
    // audit trail of "you were logged out" survives the day it happened.
    const sessions = await sessionsRepo(meta).gc(at);
    const passwordResets = await passwordResetsRepo(meta).gc(at);
    const emailChanges = await emailChangesRepo(meta).gc(at);

    const jobsDays = await settings.get('retention.jobsDays');
    const finishedJobs = await jobsRepo(meta).gc(at, jobsDays);

    // The audit log is the one table where deleting is a policy decision rather
    // than hygiene, so `retention.auditArchive` gets a veto. It promises
    // "archive audit batches to adminium_files before deleting" and no archiver
    // exists yet; honouring the delete half alone would destroy exactly the rows
    // the operator asked to keep. Skipping instead means the table grows — a
    // problem you can still fix — and says so in the log.
    // After the floors (`retention/floors.ts`): never under a year while the read log has anything to answer for.
    const { auditLogDays, readLogDays } = await effectiveDays(meta, at);
    const auditArchive = await settings.get('retention.auditArchive');
    const auditEntries = auditArchive ? null : await auditRepo(meta).gc(at, auditLogDays, held);
    // The removed rows a table keeps (`removal.history`) go with the audit entries they sit beside, under the same veto.
    let removedRows: number | null = null;
    try {
      removedRows = auditArchive ? null : await removedRowsRepo(meta).gc(at, auditLogDays, held);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: removed rows purge failed');
    }

    // `retention.automationRunsDays` has been a registered setting
    // read by nobody since it was added; this is its first reader. Failed runs
    // are kept twice as long and `pending`/`waiting` rows are never
    // swept — they are work that has not happened yet.
    const automationRunsDays = await settings.get('retention.automationRunsDays');
    const automationRuns = await automationRunsRepo(meta).gc(at, automationRunsDays, held);

    // Assistant sessions: close what a closed browser left open, then delete
    // the closed ones past their window, with their turns. A few lines in this
    // callback rather than a schedule of its own — it is the same nightly
    // tidy-up over the same store, and a second 03:00 job would only mean two
    // places to look.
    const assistantSessions = await sweepAssistantSessions(meta, at);
    // A confirm that died with its process is ended here too, so nobody waits for a restart.
    await endInterruptedProposals(assistantSessionsRepo(meta), at).catch(() => 0);

    // Public-surface sessions past their `expires_at` (28). `purgeExpired` was
    // written with the repo and never called, so the table only grew. Last,
    // and in its own catch, so a failure here cannot skip the steps above.
    let publicSessions: number | null = null;
    try {
      publicSessions = await publicSessionsRepo(meta).purgeExpired(at);
      // Remembered devices past their expiry (LA13), ended or not.
      publicSessions += await publicDevicesRepo(meta).purgeExpired(at);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: public session purge failed');
    }
    // Emailed codes and used human checks: a day and more after they were made
    // (the per-person caps read a day back), in its own catch.
    let publicChallenges: number | null = null;
    try {
      publicChallenges = await publicChallengesRepo(meta).purgeBefore(at - 2 * DAY_MS);
      publicChallenges += await publicProofsRepo(meta).purgeExpired(at);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: public code purge failed');
    }
    // Public request counts past `retention.publicRequestStatsDays`,
    // in its own catch for the same reason.
    let publicRequestStats: number | null = null;
    try {
      const days = await settings.get('retention.publicRequestStatsDays');
      publicRequestStats = await publicStatsRepo.purgeBefore(at - days * DAY_MS);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: public request stats purge failed');
    }
    // Payment events once handled, past `retention.paymentEventsDays`, and the
    // card-testing counters past a day. Attempts, payments and refunds are the
    // shop's records and are never swept. In its own catch, like the rest.
    let paymentEvents: number | null = null;
    try {
      const days = await settings.get('retention.paymentEventsDays');
      paymentEvents = await paymentEventsRepo(meta).gc(at, days);
      paymentEvents += await paymentCountersRepo(meta).gc(at);
      paymentEvents += await gcNoticeClaims(meta, at);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: payment event purge failed');
    }
    // Notifications read longer ago than `retention.notificationsDays`, which
    // the privacy screen tells people. Unread ones stay: nobody has seen them.
    let notifications: number | null = null;
    try {
      const days = await settings.get('retention.notificationsDays');
      notifications = await notificationsRepo(meta).gc(at, days, held);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: notification purge failed');
    }
    // Sign-in events of people who only use an app's screens: kept 30 days, whatever the settings say.
    let shortKept: number | null = null;
    try {
      shortKept = await auditRepo(meta).gcShortKeep(at, held);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: short-keep sign-in purge failed');
    }
    // Who opened what: its own period, never under a year, and not under `retention.auditArchive`.
    let readLogRows: number | null = null;
    try {
      readLogRows = await readLogRepo(meta).gc(at, readLogDays, held);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: read log purge failed');
    }
    // An issued document's bytes, once `retention.documentsDays` is set and passed. The row stays.
    let documentBytes: DocumentsSwept | null = null;
    try {
      documentBytes = await sweepDocuments({ meta, storage, log: app.log }, at, await settings.get('retention.documentsDays'), held);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: document purge failed');
    }
    // Words a package stopped using long ago, and the words of a package whose last install went.
    let translationWords: { unused: number; uninstalled: number } | null = null;
    try {
      // First, which words the installed packages no longer have, read from their own files.
      const settled = await settleUnusedWords(
        meta,
        {
          app: async (key, version, path) => (await appFiles.readVerifiedFile(key, version, path)).bytes,
          addOn: async (key, version, path) => (await addOnStore.readVerifiedFile(key, version, path)).bytes,
        },
        at,
      );
      if (Object.keys(settled.unread).length > 0) app.log.warn({ unread: settled.unread }, 'retention sweep: the words of some packages could not be read, and were left as they were');
      // Then whose package is gone (its keeping time starts) or back (it stops), then what is past its time.
      const installed = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'kind']).execute();
      const scopes = installed.flatMap((row) => (row.kind === 'app' ? [`app:${row.manifestKey}`] : row.kind === 'add-on' ? [`addon:${row.manifestKey}`] : []));
      await translationsRepo(meta).settleKeeping(new Set(scopes), at);
      translationWords = await translationsRepo(meta).gc(at);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: translations purge failed');
    }
    // Adminium Studio's runs a week after they were made (0238): a long job is polled within hours.
    let studioRuns: number | null = null;
    try {
      studioRuns = await studioRunsRepo(meta).gc(at - STUDIO_RUN_KEEP_MS);
    } catch (error) {
      app.log.warn({ err: error }, 'retention sweep: Studio runs purge failed');
    }
    // Last: what each app said it keeps, a class at a time. One that fails is said, and the others go on.
    const classes = await sweepRecordClasses({ meta, crypto: addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET), manager, log: app.log, hub: jobs.hub, bundle: leaveBundle, releases: app.outbox.releasing, files: fileReconciler }, at, held);
    const failedClass = Object.values(classes).some((one) => one.failed);
    await sweepRunsRepo(meta).record({ startedAt: at, finishedAt: Date.now(), state: failedClass ? 'partial' : 'ran', classes });

    app.log.info(
      {
        sessions,
        passwordResets,
        emailChanges,
        jobs: finishedJobs,
        auditEntries,
        removedRows,
        automationRuns,
        assistantSessions,
        publicSessions,
        publicChallenges,
        publicRequestStats,
        paymentEvents,
        notifications,
        readLogRows,
        shortKept,
        documentBytes,
        translationWords,
        studioRuns,
        jobsDays,
        auditLogDays,
        automationRunsDays,
      },
      auditArchive
        ? 'retention sweep complete — audit log skipped, retention.auditArchive is on and archiving is not implemented'
        : 'retention sweep complete',
    );
  });

  // The project's hooks and actions load before the server listens, so no
  // write reaches a table ahead of its hooks. A file that fails to load is
  // reported and skipped (`project/code/load.ts`). The pages the build has get
  // their rows now too, and pages whose file is gone lose theirs.
  // The apps the folder carries are installed, or applied again, before the
  // first request too: a server must not answer for an app it has yet to bring
  // to what the committed files say.
  if (projectApps !== null) {
    try {
      // An app may require an add-on that came with this server: the bundled set is in the store first.
      await Promise.all([appSeed, addOnSeed]);
      await (projectApps as ProjectApps).reconcile();
    } catch (error) {
      opts.project?.warn(`Could not apply the project's apps: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (projectCode !== null) {
    await projectCode.load();
    try {
      await applyClientBuild(projectCode.loadClient());
    } catch (error) {
      opts.project?.warn(`Could not add the project's pages: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // The manager owns live source-DB pools; the server owns the manager's
  // lifetime once it is listening (the CLI hands it over at `startServer`).
  app.addHook('onClose', async () => {
    await manager.disposeAll();
  });

  // The page a hidden public page answers with shows the instance's logo, read from wherever files are kept.
  app.operatorHolds.readLogoWith(hiddenPageLogoReader(meta, storage));
  // What the operator's `POST /reinstall` runs: the Download a Missing install needs, for every one of them (`operator/reinstall.ts`).
  const operatorManifests = manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET));
  const operatorReinstaller = createPackageReinstaller({
    sides: [
      addOnReinstallSide(
        { meta, store: addOnStore, catalog: jobsAddOnCatalog, both: { apps: appCatalog, appStore }, actorLabel: OPERATOR_ACTOR_LABEL },
        { installed: () => operatorManifests.list('add-on'), changed: () => rebuildAddOnRuntime() },
      ),
      appReinstallSide(
        { meta, store: appStore, catalog: appCatalog, actorLabel: OPERATOR_ACTOR_LABEL },
        {
          installed: () => operatorManifests.list('app'),
          // An app the project folder carries never had a package.
          skip: ({ row }) => row.source === FOLDER_SOURCE || appFiles.sourceOf(row.manifestKey) === 'folder',
          changed: async () => {
            await installedApps.refresh();
          },
        },
      ),
    ],
    ready: () => packagesReady,
    keepCopy: (installed) =>
      createPackageCopies({
        files: storage,
        filesRepo: filesRepo(meta),
        manifests: operatorManifests,
        storeFor: (kind) => (kind === 'app' ? appStore : kind === 'add-on' ? addOnStore : null),
        log: (level, message, data) => {
          app.log[level](data ?? {}, message);
        },
        trust: keptCopyTrust(meta),
        reviews: app.packageReviews,
      }).keep(installed),
    log: (message, data) => app.log.warn(data, message),
  });
  // A published site's hosts as the operator reads them: every host mapped to the app's own customer side.
  const siteHosts = async (appKey: string): Promise<string[]> => {
    const settings = app.surfaceSettings === null ? NO_SURFACE_SETTINGS : await app.surfaceSettings.read();
    return Object.entries(settings.domains)
      .filter(([, mapping]) => mapping.appKey === appKey && mapping.side === 'customer' && mapping.instance === undefined)
      .map(([host]) => host);
  };
  // The live landing pages as the operator reads them: their words, the pictures they show and where their buttons lead.
  const landingPublic = {
    liveSlugs: () => landingCatalog.liveSlugs(),
    find: (slug: string) => landingCatalog.find(slug),
    picture: (owner: { connectionId: string; pagesTable: string; page: string }, file: string) => pagePictureOf(meta, owner, file),
    forget: (slug?: string) => landingCatalog.forget(slug),
  };
  /*
   * The packages the operator checks before they are served (`add-ons/package-review.ts`): what the operator
   * endpoint answers of them, what their event carries, and the skins attached to customer sides that the
   * public content lists.
   */
  const packageReviews = app.packageReviews;
  const reviewStores = { 'add-on': addOnStore, app: appStore } as const;
  const packageFilePaths = async (kind: 'add-on' | 'app', key: string, version: string): Promise<string[]> => {
    const pin = await reviewStores[kind].verifyTree(key, version);
    return Object.keys(pin.files);
  };
  const customerMounts = async (appKey: string): Promise<string[]> => {
    if (!app.surfaces.some((surface) => surface.appKey === appKey && surface.side === 'customer')) return [];
    // key-wide: every install of the app, each one's customer mount.
    const rows = await meta.db.selectFrom('adminium_manifests').select(['instanceSlug']).where('kind', '=', 'app').where('manifestKey', '=', appKey).where('status', '=', 'installed').execute();
    return rows.map((row) => (row.instanceSlug === '' ? `/apps/${appKey}/customer/` : `/apps/${appKey}/${row.instanceSlug}/customer/`)).sort();
  };
  const reviewedPackages = {
    async contentOf(reviewId: string): Promise<Record<string, unknown> | null> {
      const review = await packageReviewsRepo(meta).get(reviewId);
      if (review === null) return null;
      // The bytes on disk must still be the ones the row names: other bytes are another review.
      if ((await packageReviews.integrityOf(review.kind, review.key, review.version)) !== review.sha512) return null;
      let manifest: unknown = null;
      try {
        manifest = JSON.parse((await reviewStores[review.kind].readFile(review.key, review.version, 'manifest.json')).toString('utf8'));
      } catch {
        return null;
      }
      const skin = skinBlockOf(manifest);
      const read = await packageFiles(await packageFilePaths(review.kind, review.key, review.version), (path) => reviewStores[review.kind].readFile(review.key, review.version, path), { left: PUBLIC_CONTENT_TEXT_MAX });
      return {
        review: { id: review.id, kind: review.kind, key: review.key, version: review.version, sha512: review.sha512, source: review.source, createdAt: review.createdAt },
        skinOf: skin?.of.app ?? null,
        pages: skin === null ? [] : await customerMounts(skin.of.app),
        ...read,
      };
    },
  };
  const publicPackages = {
    async list() {
      const rows = await meta.db
        .selectFrom('adminium_manifest_attachments as a')
        .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
        .select(['m.manifestKey as key', 'm.version', 'm.manifest', 'a.attachedTo'])
        .where('a.disabledAt', 'is', null)
        .where('m.kind', '=', 'add-on')
        .where('m.status', '=', 'installed')
        .execute();
      const byPackage = new Map<string, { kind: 'add-on'; key: string; version: string; sha512: string | null; attachedTo: string[]; held: boolean }>();
      for (const row of rows) {
        const document = typeof row.manifest === 'string' ? (JSON.parse(row.manifest) as unknown) : (row.manifest as unknown);
        if (skinBlockOf(document) === null) continue;
        const id = `${row.key}@${row.version}`;
        const seen = byPackage.get(id);
        if (seen !== undefined) {
          if (!seen.attachedTo.includes(row.attachedTo)) seen.attachedTo.push(row.attachedTo);
          continue;
        }
        byPackage.set(id, {
          kind: 'add-on',
          key: row.key,
          version: row.version,
          sha512: await packageReviews.integrityOf('add-on', row.key, row.version),
          attachedTo: [row.attachedTo],
          held: (await packageReviews.held('add-on', row.key, row.version)) !== null,
        });
      }
      return [...byPackage.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    },
    paths: packageFilePaths,
    read: (kind: 'add-on' | 'app', key: string, version: string, path: string) => reviewStores[kind].readFile(key, version, path),
  };
  // The operator endpoint, on a listener of its own and only with the operator's token (`operator/endpoint.ts`).
  const operatorToken = env.ADMINIUM_OPERATOR_TOKEN ?? operatorSecret('ADMINIUM_OPERATOR_TOKEN');
  const operatorListen = env.ADMINIUM_OPERATOR_LISTEN;
  const operatorEndpoint =
    operatorToken === undefined || operatorListen === undefined
      ? null
      : await buildOperatorEndpoint({
          meta,
          token: operatorToken,
          holds: app.operatorHolds,
          status: () => operatorStatus({ meta, dataDir: env.ADMINIUM_DATA_DIR, projectRoot, publicPages: () => app.operatorHolds.publicPages(), errorReports: () => app.errorReports?.state() ?? null }),
          publicContent: () => buildPublicContent({ surfaces: () => app.surfaces, forms: formsCatalog, pages: landingPublic, packages: publicPackages, siteHosts }),
          reinstall: () => operatorReinstaller.reinstall(),
          handOver: createHandOver({ env, meta, hosts: app.operatorHosts, preview: app.livePreview }),
          packages: packageReviews.on
            ? operatorPackages({
                reviews: packageReviews,
                list: (state) => packageReviewsRepo(meta).list(state === undefined ? {} : { state }),
                get: (id) => packageReviewsRepo(meta).get(id),
                manifestOf: async (key, version) => JSON.parse((await addOnStore.readFile(key, version, 'manifest.json')).toString('utf8')) as unknown,
                customerMounts,
                previewOrigin: () => app.livePreview?.origin ?? null,
              })
            : null,
          errorReports: app.errorReports ?? null,
          logger: app.log.child({ listener: 'operator' }),
        });
  app.decorate('operatorEndpoint', operatorEndpoint === null || operatorListen === undefined ? null : operatorListener(operatorEndpoint, operatorListen));
  app.addHook('onClose', async () => {
    await operatorEndpoint?.close();
  });
  // Signed instance events, pushed to the operator while this instance is awake (`operator/events.ts`). The
  // handler is there on every server, so an event queued before the address was taken away is let go unsent.
  const operatorEventsOptions = {
    meta,
    url: env.ADMINIUM_OPERATOR_EVENTS_URL ?? null,
    token: operatorToken ?? null,
    surfaces: () => app.surfaces,
    forms: formsCatalog,
    // What is kept of the add-ons' installs, read without a query: a write to a forms table may change a form.
    formsTable: async (connectionId: string, tableId: string) => formsTablesOn(addOnInstalls.current(), connectionId).some((tables) => tables.forms === tableId),
    // ...and a write to a landing pages table, a page.
    pages: landingPublic,
    // A published site's hosts, read when the scan runs.
    siteHosts,
    landingPagesTable: async (connectionId: string, tableId: string) => landingPagesTable(addOnInstalls.current(), connectionId, tableId),
    // A package to check: its review and its files, read when the event is sent.
    packages: reviewedPackages,
    // The switch of the error reports, asked again as a batch is sent.
    errorReports: app.errorReports ?? null,
    log: app.log,
  };
  registerOperatorEventsHandler(jobs.registry, operatorEventsOptions);
  const operatorEvents = operatorEventsOptions.url === null || operatorEventsOptions.token === null ? null : createOperatorEvents(operatorEventsOptions);
  app.decorate('operatorEvents', operatorEvents);
  if (operatorEvents !== null) {
    publicSidesChanged = () => operatorEvents.publicMayHaveChanged();
    app.errorReports?.sendWith((batch) => operatorEvents.errorsReported(batch));
    const stopCaps = onEmailCapReached((event) => operatorEvents.emailCapReached(event));
    const stopReadings = sizeCap?.listen((event) => operatorEvents.storageReading(event)) ?? null;
    // A schema-assistant run's end; the run on the user's own database (`yours`) is the one started from their notes.
    // The notes run on `yours` says how it ended itself, once (below), never once per try.
    const stopAssist = opts.runService.onEnded(
      assistEndedReporter({
        projectKeyOf: async (connectionId) => (await manager.connections.findById(connectionId))?.projectKey ?? null,
        assistFinished: (event) => operatorEvents.assistFinished(event),
      }),
    );
    // The user's own database changing state: a state and a class, never its host or login.
    const stopSource = YOUR_DATABASE_STATUS.onChange((state) => operatorEvents.sourceStatusChanged({ state: state.state, reason: state.reason }));
    // A package to check is told as its row is made; a verdict may change what strangers are served.
    packageReviews.setTeller((reviewId) => operatorEvents.packageUploaded(reviewId));
    const stopDecided = packageReviews.onDecided(() => operatorEvents.publicMayHaveChanged());
    app.addHook('onClose', async () => {
      packageReviews.setTeller(null);
      stopDecided();
    });
    app.addHook('onReady', async () => {
      await operatorEvents.start();
    });
    app.addHook('onClose', async () => {
      stopCaps();
      stopReadings?.();
      stopAssist();
      stopSource();
      await operatorEvents.stop();
    });
  }

  // Installed packages held for the operator's check and never told (restored, put back, from before the switch): told now.
  if (packageReviews.on) {
    app.addHook('onReady', async () => {
      try {
        const installed = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'version']).where('kind', '=', 'add-on').execute();
        const unique = [...new Map(installed.map((row) => [`${row.manifestKey}@${row.version}`, { kind: 'add-on' as const, key: row.manifestKey, version: row.version }])).values()];
        const told = await packageReviews.sweep(unique);
        if (told > 0) app.log.info({ told }, 'installed packages held for the operator\'s check were told to it');
      } catch (error) {
        app.log.warn({ err: error }, 'the installed packages could not be checked for a verdict');
      }
    });
  }

  /*
   * The schema assistant's one run on the user's own database (an operator project's `yours`): once
   * the database is ready and the owner's account exists, on the operator's AI, with the visitor's notes.
   */
  const yoursDatabase = env.ADMINIUM_YOUR_DATABASE;
  if (yoursDatabase !== undefined && llm !== null && allowed !== null) {
    const yoursAssist = createYoursAssist({
      meta,
      yoursConnectionId: async () => (await manager.connections.findByProjectKey(YOURS_KEY))?.id ?? null,
      notes: yoursDatabase.notes,
      operatorKey: hasOperatorBuildKey(env),
      status: YOUR_DATABASE_STATUS,
      promptService: createPromptService({
        meta,
        runService,
        allowed,
        ...(opts.collectStats === undefined ? {} : { collectStats: opts.collectStats }),
        defaultModel: async () => {
          const chosen = await aiConnections.default();
          return chosen === null ? null : { provider: chosen.connection.provider, model: chosen.model };
        },
      }),
      runService,
      applyService,
      resolve: llm.resolve,
      onFinished: (outcome) => {
        operatorEvents?.assistFinished({
          runId: outcome.runId ?? 'none',
          connectionId: outcome.connectionId,
          status: outcome.state === 'applied' ? 'applied' : 'failed',
          tokens: outcome.tokens,
          notes: yoursDatabase.notes !== null,
        });
      },
      log: (message, data) => {
        app.log.info({ yoursAssist: data }, message);
      },
    });
    let stopYoursAssist: (() => void) | null = null;
    app.addHook('onReady', async () => {
      stopYoursAssist = yoursAssist.watch();
    });
    app.addHook('onClose', async () => {
      stopYoursAssist?.();
      yoursAssist.stop();
    });
  }

  return {
    app,
    jobs,
    llmEnabled: llm !== null,
    desktopSessionEnabled: desktopSession !== null,
    desktopLanEnabled: desktopLan,
    desktopLocalDbEnabled: desktopLocalDb,
    desktopDemoEnabled: desktopDemo !== null,
    desktopBackupEnabled: desktopBackup,
    desktopCapabilitiesEnabled: desktopCapabilities,
    bridgePairingCode: bridge?.pairingCode ?? null,
    packagesSeeded: Promise.all([appSeed, addOnSeed]).then(() => undefined),
    addOnsLoaded,
    chat: { catalog: chatCatalog, store: chatStore, caps: chatCaps, door: chatDoor, staff: chatStaff, waiting: chatWaiting, tickets: chatTickets, presence: chatPresence },
    leads: { deps: leadsPeopleDeps, keep: (input) => keepFoundPeople(leadsPeopleDeps, input), sweep: sweepLeads, step: companyFillDeps },
    calendarSync,
    books,
  };
}
