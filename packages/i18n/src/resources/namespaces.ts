// SPDX-License-Identifier: MIT
/**
 * The namespace axis, and which side of the bundle split each one is
 * on.
 *
 * DATA-FREE ON PURPOSE. `create-i18n.ts` needs the namespace list, and it is
 * on the dashboard's boot path — so if these constants lived beside
 * `EN_US_RESOURCES` (./index.ts), importing the list would pull every en-US
 * mirror into the entry chunk and leave the split depending on whether Rollup
 * happened to shake the unused binding out. Nothing here imports a bundle, so
 * there is nothing to shake.
 */

/** Every authored namespace. The editor, the parity gate and the translation
 *  routes all work across the whole set, regardless of how it is delivered. */
export const NAMESPACES = [
  'common',
  'ui',
  'studio',
  'generated',
  'errors',
  'email',
  'automations',
  'dataio',
  'files',
  'reportBuilder',
  'onboarding',
  'project',
  'assistant',
  'addOns',
  'apiDocs',
  'roles',
  'designer',
  'desktop',
  'pay',
  'payments',
  'mailDoor',
  'x',
  'xChat',
  // The connect page's words: its own chunk, so a form's page never carries them.
  'xConnect',
  // A row's status page's words: its own chunk too.
  'xStatus',
  'xPin',
  // What is counted about visitors: Studio's Tracking and Analytics' read-only list.
  'tracking',
  'analytics',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** Spoken only by the pages outside the dashboard (and by the server for them). Deferred like the rest, with loaders of their own (./lazy-pages.ts). */
export const PAGE_NAMESPACES = ['pay', 'mailDoor', 'x', 'xChat', 'xConnect', 'xStatus', 'xPin'] as const satisfies readonly Namespace[];
export type PageNamespace = (typeof PAGE_NAMESPACES)[number];

/**
 * Bundled into the caller's main chunk for en-US and loaded at init for every
 * locale: this is the text the first paint needs, and the fallback chain that
 * stands behind a partially-translated locale. It must never be async.
 */
export const EAGER_NAMESPACES = ['common', 'ui', 'generated', 'errors'] as const;
export type EagerNamespace = (typeof EAGER_NAMESPACES)[number];

/**
 * Loaded on demand, en-US included (the split this file's header
 * in./index.ts promised from the first wave).
 *
 * `studio` is the whole admin console: 975 messages, ~36 KiB of the en-US
 * catalogue, behind a role gate that most users never pass and route bodies
 * that are already lazy. Every other locale was already paying for it twice —
 * once as English in the entry chunk, once as their own translation over the
 * wire — and an en-US operator was downloading a console they may never open.
 *
 * `email` is the Email templates manager and editor (39-email-templates-and-
 * campaigns.md): a few hundred messages behind two lazy routes that most
 * sessions never open, and a surface that keeps growing — every string it
 * gained while it lived under `common` landed in the entry chunk of every
 * route.
 *
 * `invoices` is the Invoices manager and editor: the same shape as
 * `email` — two lazy routes, a few hundred messages, a surface most
 * sessions never open — and the same bargain.
 *
 * `automations` is Automation rules and Workflow logs (42-automations-and-
 * workflow-logs.md): two lazy admin routes behind a permission most users
 * never hold, carrying the flow builder's whole vocabulary — every node kind,
 * operator, unit, status and picker tile — which is a lot of text for a page
 * the majority of sessions never open.
 *
 * `reportBuilder` is the report builder — the Reports manager and its block
 * editor: two lazy routes carrying a 25-kind block vocabulary, its
 * inspector's field labels and twelve starter cards, for a surface most
 * sessions never open. NOT `reports`, which is the `common:` block
 * Scheduled Reports reads.
 *
 * `dataio` is the import wizard, the exports manager and the export builder,
 * and `files` is the Files library and its upload dialog — three lazy route
 * bodies and one dialog. Both lived under `common` until 2026-09-08, which
 * meant every route downloaded them; the entry-chunk ratchet is what noticed.
 * Two keys did NOT come along: `dataio.import.title`/`dataio.exports.title`
 * were read by the statically imported `data-io/routes.tsx` and are
 * byte-identical to `common:nav.imports` /`nav.exports`, so that module reads
 * the `common:` twins instead — the same Topbar problem the `studio` split
 * hit. `files.uploadsUnavailable` went the same way: its reader is the
 * page-files TEMPLATE, which renders inside a user-built page and would never
 * await this namespace, and the widget already falls back to a byte-identical
 * `ui:templates.files.uploadsUnavailable`.
 *
 * `email` gained 143 keys in the same change, and they are the reason the
 * SERVER loads the whole deferred set (packages/i18n/src/server.ts): every one
 * of those call sites is in apps/server's email-template machinery, and they
 * had been sitting in `common` since before `email.json` existed — shipping
 * server-only text in every dashboard user's boot chunk.
 *
 * `onboarding` is the six-step first-run wizard: 107 messages for the ONE
 * screen an instance shows once in its life. Measured at 2.5 KiB gzipped — four
 * times the entry ratchet's remaining headroom — for a surface no session ever
 * returns to, which is the same bargain every namespace above it took. It is
 * the only deferred namespace whose surface renders BEFORE anyone signs in, so
 * `setup/onboarding/onboardingMessages.ts` awaits it under the Suspense
 * boundary that already waits on `setup.state`. Two blocks did NOT come along:
 * `common:setup.account.*` and `common:setup.consent.*` are read by
 * `setup/accountValidation.ts` and `setup/TelemetryConsent.tsx`, which the
 * DESKTOP setup host renders too — a surface that would never await this
 * namespace.
 *
 * `project` is what the dashboard says about a project's own browser code:
 * a page or widget that did not load, a cell that could not be drawn, the
 * UI kit's empty table. A handful of messages, for the few servers that run
 * a project folder at all; its readers are the lazily loaded project
 * modules, which await it before they render.
 *
 * `assistant` is the page assistant's modal: everything it says on the four
 * pages it can be opened from, including four sets of per-page copy. It is
 * behind a `lazy()` import inside three already-lazy routes, and most sessions
 * never open it — so the entry chunk pays only for this namespace's loader
 * entries, which is the same bargain every namespace above it took. Its two
 * BUTTON strings are the exception that shapes the rule: a host page renders
 * the button before the modal's chunk exists, so each host route awaits this
 * namespace beside its own.
 *
 * The contract a deferred namespace owes: nothing outside its own surface may
 * read a key from it, and that surface must await {@link Namespace} loading
 * before it renders. See `apps/dashboard/src/studio/routes.tsx`,
 * `apps/dashboard/src/email/emailMessages.ts`,
 * `apps/dashboard/src/automations/automationsMessages.ts`,
 * `apps/dashboard/src/data-io/dataIoMessages.ts`,
 * `apps/dashboard/src/files/filesMessages.ts`,
 * `apps/dashboard/src/report-builder/reportBuilderMessages.ts` and
 * `apps/dashboard/src/project/projectMessages.ts`,
 * `apps/dashboard/src/assistant/assistantMessages.ts`,
 * `apps/dashboard/src/api-docs/apiDocsMessages.ts` and
 * `apps/dashboard/src/team/rolesMessages.ts`.
 */
export const DEFERRED_NAMESPACES = [
  'studio',
  'email',
  'automations',
  'dataio',
  'files',
  'reportBuilder',
  'onboarding',
  'project',
  'assistant',
  /*
   * What the DASHBOARD says about an add-on's own pages — the states a host
   * draws when the add-on is absent, switched off, or its module will not load
   * (51d). Deferred because every one of those strings is rendered by the lazy
   * page host and by nothing else: in `common` they were 0.85 KiB of an entry
   * chunk that is measured to the byte.
   */
  'addOns',
  /*
   * The public API explorer at `/api-docs`: a page for people
   * who call this deployment's API, drawn with NO session, by one lazy route
   * and nothing else. It awaits this namespace the way `/setup` awaits
   * `onboarding` — the other pre-auth surface.
   */
  'apiDocs',
  /*
   * The Roles & permissions editor at `/settings/roles`: its matrix rows,
   * category names and the create/rename/delete dialogs. It lived under
   * `common.roles.*` until 2026-09-24 — 76 messages, ~3.2 KiB raw of en-US, in
   * every user's entry chunk for one lazy admin route behind `roles.manage`,
   * a permission the built-in Admin does not even hold. The ratchet went red
   * by 25 bytes on two new strings, and this is what paid for them. Its only
   * reader is `team/RolesPage.tsx`; the route body awaits the namespace.
   */
  'roles',
  /*
   * Adminium Designer (`/design`): its home, the model picker, the build page,
   * the preview and the Architecture tab. Every string is drawn by those lazy
   * routes and by nothing else — they sit outside the app shell and await
   * this namespace before they render.
   */
  'designer',
  /*
   * The desktop app's own pages (Start, a new project, the question before a
   * folder is opened): drawn by the app's own small bundle before any server
   * runs, and by nothing in the dashboard. That bundle awaits this namespace
   * before its first render.
   */
  'desktop',
  /*
   * The customer's pay page: its own small bundle under `/pay/assets/`, which
   * loads this one namespace before its first render, and nothing of the
   * dashboard's. No dashboard screen reads a `pay:` key.
   */
  'pay',
  /*
   * The record page's Payment panel and its Record-a-payment dialog: drawn
   * only on a record that takes payments, by a lazy part that awaits this
   * namespace first. Its title alone is a `ui:` word, read by the record page.
   */
  'payments',
  /*
   * The mail door's pages (unsubscribe, "not available"): drawn by the
   * server, with no script, for a stranger who opened a link in a mail. No
   * dashboard screen reads a `mailDoor:` key.
   */
  'mailDoor',
  /*
   * The pages a stranger sees at `/x/` (a form, a survey, their endings):
   * their own small bundle under `/x/assets/`, which loads this one
   * namespace before its first render, and the server's words for a browser
   * with no script. No dashboard screen reads an `x:` key.
   */
  'x',
  /*
   * A live chat's window on the owner's website: a chunk of the `/x/` page of
   * its own, which adds these words itself when it loads. Kept out of `x` so a
   * form's page, whose first load carries `x`, never carries the chat's words.
   */
  'xChat',
  // The connect page's words: its own chunk, so a form's page never carries them.
  'xConnect',
  // A row's status page's words: its own chunk too.
  'xStatus',
  'xPin',
  /*
   * What is counted about visitors and how they are asked: Studio › Privacy ›
   * Tracking, and the read-only list Analytics shows. Kept out of `studio`
   * because a screen outside Studio reads it.
   */
  'tracking',
  /*
   * The Analytics place: what visitors looked at, where they came from and
   * the figures on its boards. Lazy screens behind a grant most sessions do
   * not hold, which wait for these words before they render.
   */
  'analytics',
] as const;
export type DeferredNamespace = (typeof DEFERRED_NAMESPACES)[number];

/**
 * The groups of en-US `ui` that do NOT ship eagerly: `ui.widgets.*` and
 * `ui.templates.*`, the widget and page-template vocabulary — 1,170 call
 * sites, all in lazily loaded widget and template code, none on the first
 * paint and none on the server. They were ~20 KiB gz of every user's entry
 * chunk. Unlike a deferred namespace the KEYS stay in `ui` (no codemod of
 * the call sites): en-US's copy of the two groups is its own chunk
 * (`en-us/ui-deferred.ts`), merged into the store's `ui` by
 * {@link uiWordsReady} (`../ui-words.ts`), which every widget waits for
 * before it renders (`useUiWords`). Every other locale's `ui` still loads
 * whole at init, so only the English fallback moved.
 *
 * The contract, as a deferred namespace's: nothing on the first paint may
 * read a key in these groups (the dashboard's entry-budget check refuses a
 * build whose entry names one), and every call site's inline fallback is the
 * catalogue's text byte for byte (the dashboard's `uiWordsNamespace.test.ts`).
 */
export const UI_DEFERRED_GROUPS = ['widgets', 'templates', 'pages'] as const;

/**
 * The groups of en-US `common` that do not ship eagerly either: the words of
 * the dashboard builder, the knowledge base, the About page and the Team
 * page — four screens behind lazy routes, whose English was about 5.8 KiB gz
 * of every user's entry chunk. As with `ui`, the KEYS keep their address
 * (`common:builder.…`), no other locale changes, and en-US's copy is its own
 * chunk (`en-us/common-deferred.ts`), merged in by `wordsReady(i18n,
 * 'common')`, which each of those screens waits for before it renders.
 *
 * The same contract: nothing on the first paint and nothing on the server
 * reads a key in these groups (the entry-budget check refuses a build whose
 * entry names one).
 *
 * `security`, `reports` and `changelog` joined on 2026-10-13: the words of
 * `/account/security` and the password card, of Scheduled Reports and of the
 * changelog page, each read by one lazy screen (the card by two) and by
 * nothing else. `reports.manage` on the server is a permission's name, not
 * a key of the group.
 *
 * `onboarding` and `audit` joined after them: the words of the setup
 * checklist (`/welcome`, and its banner on the Studio's settings) and of the
 * audit log, each read by a lazy screen and by nothing else. `audit.read` in
 * the router, the sidebar and the server is a permission's name, not a key
 * of the group. With them, `capabilities` (the desktop app's card of what an
 * add-on may use, on its settings page) and `palette` (the command palette,
 * whose code is itself fetched when it is first opened). And `account`: the
 * words of `/account` and `/account/preferences`, two lazy screens, moved out
 * to make room for the People and Teams entries of the rail (plan 67, T30). Then
 * `templates`, the words of three page templates (a directory, a queue inbox,
 * a master and detail list), each drawn by a binding fetched with its page.
 * And `consent`: the e-mail consent panel of a people table's record (and
 * its Record consent dialog), a part the record page fetches only for a
 * table an app declares as people. And `shownIn`: where an email template, a
 * report layout or an invoice layout is listed, read by those lazy screens,
 * the rule builder's template select and a workspace's delete confirm. And
 * `workspaces`: the menu grouped by workspace and the lists that follow it,
 * read by the grouped rail and those screens, each a chunk of its own. And
 * `operatorLock`: "Set by the operator" on a setting the server's environment
 * decides (plan 75), drawn only by settings screens and the first-run consent,
 * each lazy. And the words of five page templates (`board`, `calendar`,
 * `scheduler`, `chat`, `planning`), each read by one binding the page fetches
 * with its template and by nothing else. And `trial`: the trial's strips, its
 * Upgrade and its read-only state, drawn by a chunk the shell asks for only on
 * a trial. Then `setup` (the first-run wizard's account checks and its
 * consent card, both on the lazy `/setup` screen) and `prefs` (the theme,
 * accent, density and language controls of the preferences screen, the
 * server defaults page and the desktop wizard's account step, each lazy), and
 * `notifications` (the notification settings screen's events and channels).
 * And `desktop`: the desktop app's settings, chip, banner and quit questions,
 * which a browser never draws. `slipCode` and `confirmPerson`: the two sign-in
 * screens a person reaches from a printed slip or a mailed link. And
 * `settings`: the words of the server defaults, the notification settings and
 * the languages and translations screens, each lazy (`settings.manage` in the
 * router, the rail and the Studio is a permission's name, not a key). And
 * `projectAction` and `views`: a page's project actions and its saved views,
 * read only by the page screens, which load after the first paint. And
 * `analytics`: the Analytics place's words, read by that lazy screen alone
 * (the rail's row is `nav.analytics`, eager with the rest of the rail). And
 * `statusLink`: a record's status page's private link, a panel the record page
 * fetches only for a table a status page opens.
 * `signOutKept`: the question a sign-out asks while saves on this device were
 * never sent, fetched only then.
 */
export const COMMON_DEFERRED_GROUPS = ['builder', 'kb', 'about', 'team', 'quietHours', 'security', 'reports', 'changelog', 'onboarding', 'audit', 'capabilities', 'palette', 'account', 'templates', 'consent', 'shownIn', 'workspaces', 'appFiles', 'appCopies', 'operatorLock', 'operatorSwitches', 'demo', 'board', 'calendar', 'scheduler', 'chat', 'planning', 'trial', 'setup', 'prefs', 'notifications', 'desktop', 'slipCode', 'confirmPerson', 'settings', 'projectAction', 'views', 'analytics', 'statusLink', 'signOutKept'] as const;

/**
 * The groups of en-US `errors` that come later: why an add-on refused a save,
 * a price or a design, about fifty sentences. They are read in one place,
 * which is itself fetched when a save is refused (the dashboard's
 * `api/ledgerRefusal.ts`), and most sessions never see one. `landing`: why a
 * public page cannot be published, met only while one is made. The same contract.
 */
export const ERRORS_DEFERRED_GROUPS = ['POSTING_REASON', 'CHECK_REASON', 'ADJUST_REASON', 'landing'] as const;

/** The namespaces en-US delivers in two parts, and the groups of each that come later. */
export const DEFERRED_GROUPS = { ui: UI_DEFERRED_GROUPS, common: COMMON_DEFERRED_GROUPS, errors: ERRORS_DEFERRED_GROUPS } as const;
export type SplitNamespace = keyof typeof DEFERRED_GROUPS;

/** A single namespace's message tree (nested string leaves). */
export type ResourceBundle = { readonly [key: string]: string | ResourceBundle };
