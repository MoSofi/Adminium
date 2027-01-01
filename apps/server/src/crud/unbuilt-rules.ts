// SPDX-License-Identifier: MIT
/**
 * RULES ADMINIUM READS BUT DOES NOT RUN YET.
 *
 * A manifest may declare a rule before the server that keeps it is built: the
 * words land first, so an app can be written, validated and installed against
 * them, and the rule's behaviour follows. Until it does, a table that carries
 * one refuses every create and change — 501 `RULE_NOT_BUILT {table, rule}` —
 * rather than write rows the rule would have refused: a limit that counts
 * nothing sells what is not there, and a condition that is never checked lets
 * any move through. A delete is let through (it can break no limit), so sample
 * rows and an uninstall still clear up.
 *
 * A public entry that declares such a rule refuses its requests the same way,
 * before anything is read: an entry whose filter is not built yet would
 * otherwise answer as a plain list of the whole table.
 *
 * A WORD OF THE MANIFEST ITSELF may be ahead of the server too: a block an
 * add-on declares, a key of a public entry. A manifest that uses one is
 * refused before anything is made of it — install, update, a folder apply and
 * the folder check all ask `unbuiltInManifest` — with the release that runs
 * the word, so the answer is "needs Adminium <release>", never half an app.
 *
 * Each detector is removed in the change that builds its rule. A release
 * ships with no word it claims to run itself (a test says so).
 */
import { installFloorWords, type ManifestWordName } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../errors.js';
import type { EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';

export interface UnbuiltTableRule {
  /** The rule's name as the refusal gives it (`capacity`, `states.timed`, …). */
  rule: string;
  /**
   * Whether a write to this table meets the rule: its own stored rules, or
   * (with the model) another table's rule that this table's rows feed.
   */
  on: (table: EffectiveTable, model?: Pick<EffectiveModel, 'tables' | 'relations'>) => boolean;
}

export interface UnbuiltEntryRule {
  rule: string;
  /** Whether this stored public entry (its parsed definition) uses it. */
  on: (entry: Readonly<Record<string, unknown>>) => boolean;
}

export const UNBUILT_TABLE_RULES: readonly UnbuiltTableRule[] = [];

/** The public entry keys whose behaviour is not built yet. */
export const UNBUILT_ENTRY_RULES: readonly UnbuiltEntryRule[] = [];

/**
 * The words of a manifest this server reads and does not run yet, each with
 * the release that runs it. The change that builds a word moves it from here
 * to {@link MANIFEST_WORDS_RUN}: every word the manifest package can name is
 * in one of the two, and a test says so.
 */
export const UNBUILT_MANIFEST_WORDS: Readonly<Partial<Record<ManifestWordName, string>>> = {};

/** The newer words of a manifest this server runs: nothing is refused for using one. */
export const MANIFEST_WORDS_RUN: readonly ManifestWordName[] = [
  // An app's memberships: the tables, the door, sign-up, renewals and the holds gate.
  'memberships',
  // A step an add-on gives to Automations (a named write of one row of its own), and a rule that uses one.
  'addOn.steps',
  'automations.addOnStep',
  // What an add-on tells the assistant: read with the schema, and as starters on its pages.
  'addOn.assistant',
  // What a template writes when a value is missing: a block tied to a value, a backup after a bar. The email renderer's.
  'email.showWhen',
  'placeholder.backup',
  // A phone side: its key is made at install, and its preview built in a project being designed.
  'frontend.mobile',
  // The price question: a host's rule on its orders, and the add-on's side of it. Asked inside every save that moves an order's price.
  'table.adjust',
  'addOn.adjuster',
  // An amount a ledger's action decides (a card pays what is due, as far as it goes): the save answers what it took.
  'ledger.decides',
  // The last four characters of a code, kept beside it: cut by Adminium whenever the code is made.
  'column.codeLast4',
  // Whether a staff member has a second factor, kept by Adminium (crud/second-factor.ts).
  'column.secondFactor',
  // A column only a ledger's own code writes: left out of every other writer's save (crud/column-rules.ts `withoutReadOnly`).
  'column.ledgerOnly',
  // A code a ledger's own answer brings on a row it adds (an older card, under the code its holder has): kept as given, after its checks.
  'code.givenByLedger',
  // A row named by a signed-in person who holds it (crud/code-lookup.ts, crud/adjust/load.ts).
  'lookup.held',
  // Served in its own sandbox (routes/add-on-frame).
  'addOn.framedPage',
  'adjuster.vouchers.held',
  'adjuster.vouchers.unheld',
  // A column that keeps a table's name: a rename of that table rewrites its rows.
  'column.tableRef',
  // The rows an add-on's tables start with, its one settings row, and an index a table declares over a set of columns.
  'seeds',
  'addOn.settingsTable',
  'table.indexes',
  // What an add-on declares in an app's words and Adminium writes at its install: its tables under its own prefix,
  // its option lists, its generated pages and its section of the rail, its roles (a page of its code is opened only
  // by a role that holds it), the documents its rows print.
  'requiredSchema.prefixed',
  'optionLists',
  'pages',
  'navGroups',
  'roles',
  'documents',
  // An add-on's own sample rows, added to its own tables and taken out again.
  'sampleData',
  // The rows an app ships for an add-on it names: added with the app's sample while that add-on is here for it.
  'sampleData.addOns',
  // The buttons of a record page: which a caller is offered, and a move or a set made through the record's own action.
  'states.actions',
  // One typed code looked up across an add-on's code tables, as the caller reads them.
  'addOn.lookUp',
  // Pages built on the data kit: the dashboard publishes it to a page whose add-on asks for it.
  'addOn.hostApi.2',
  // What a related tab says while it is empty, and whether it offers a new row: carried to the page at install.
  'config.tabs',
  // A list's own bulk action: one row of a child table for each row ticked, offered to who may make it.
  'config.bulk',
  // A board's columns as its page names them: the rows of a table its cards link to, or an enum's values, written to the page at install.
  'config.board',
  // A board's toolbar (the server's total, a filter by person), a card's second money line, and what its days are.
  'board.toolbar',
  'board.secondAmount',
  'board.daysLabel',
  // The rules an app or an add-on ships: bound to its install, the owner's once they change one.
  'automations',
  // An add-on's stock words, and a public entry they answer: in, low or out for the rows a page asks about.
  'addOn.words',
  'availability.words',
  // An add-on's rows listed on another table's record page: a tab there, for who reads them.
  'addOn.recordTabs',
  // A date column such a tab says only "there" or "not" of, the date itself never sent to it.
  'recordTab.presence',
  // Two links on a dashboard's toolbar, one of them the page's main action: each drawn for who may open its page.
  'toolbar.links',
  // What an app's role holds of a table of an add-on it names: written while the add-on is there for the app, taken back when it is not.
  'roles.tables',
  // What an add-on lets an app's role hold of its tables: every grant above is cut to it, and a grant on such a table carries its columns.
  'table.appGrants',
  // An update a role's limit lets reach a row only while a column of it holds some value: judged on the stored row.
  'roles.writableFrom',
  // An add-on that may use another (`addOns.suggests`): a document the other draws waits for it, and is mailed without it meanwhile.
  'addOns',
  // A mail block sent only with a value, or only without it; and an add-on's mail that links into a page of the app it serves.
  'email.onlyWith',
  'email.onlyWithout',
  'outbox.pages.app',
  // Stamped when the relay accepts a mail, emptied by a bounce (outbox/sender.ts).
  'outbox.relayAcceptedAt',
  // Rows found by a table and a row: an add-on's rows for an order, listed in mail and in a document.
  'rows.pair',
  // A row opened by its own code: a code of another length is refused before the lookup, and a miss is held against the cards' count.
  'unlockBy.self',
  // An add-on whose people each connect their own outside account, the table they are rows of, and what a role may do about it (`connected-accounts/`).
  'addOn.connect.accounts',
  'table.connectedAccounts',
  'roles.accounts',
  // An add-on's public entries, served through the key of an app that names it, and its one link key of its own.
  'publicAccess',
  'publicKeys',
  // An add-on's own outbox table and its email templates: sent by the sender that sends an app's.
  'outbox',
  'emailTemplates',
  // A ledger an add-on keeps and the rules that hand rows to it: a save that crosses a rule's point writes the ledger's rows with it.
  // With them: a move only a ledger's own change makes, a cap a row may lift, a total whose change is told after the save.
  'addOn.ledgers',
  'table.postings',
  'states.planned',
  // A move refused once a date of its row has passed: judged under the write's locks, for every writer.
  'states.notPast',
  // The latest of several moments a move waits for (`moments.ts` `momentOf`).
  'states.latest',
  // A new child row moves its parent by the parent's own listed move (states.ts `moveParentsOnCreate`).
  'states.moveOnCreate',
  // A new row moves the earlier rows sharing its link on (states.ts `supersedeOnCreate`).
  'states.supersedes',
  // A sample's own files: an add-on section's (`apps/sample-data.ts`), and an SVG or model for a product-asset column.
  'sampleData.addOns.assets',
  // An app's sample quiz keys: kept marked sample with the rows for the forms add-on (quizzes/sample-keys.ts).
  'sampleData.addOns.quizKeys',
  'sampleData.productAssets',
  'sampleData.pdfAssets',
  // A link that names a row further down the file: written once that row is in (apps/sample-data.ts).
  'sampleData.pointsAhead',
  // A column a public write fills only with some values of another: asked for then, refused at any other time.
  'publicAccess.requiresWhen',
  'rollup.capUnless',
  'column.announce',
  // A link from a table into an add-on's, judged as it is written; text held to a name or a note; a customer's key made from an address.
  'column.addOnLink',
  // Such a link filled from the settings row's own link when nobody chooses one: left empty while the add-on is away.
  'column.addOnLink.default',
  'column.plainText',
  'column.customerKey',
  // A column that holds a staff member: marked on the column, and what a row's people are read from.
  'column.staff',
  // Text in which people are mentioned: each one named is somebody who signs in, and is told after the save.
  'column.mentions',
  // A position on the map and an area, each in a json column: read, checked and made alike on every write.
  'column.place',
  'column.area',
  // A link that may name only a row meeting some conditions: judged when a write sets or moves it, on every door but an undo.
  'column.linkable',
  // Such a link whose named row must hold what the row written holds: judged also when a write moves what the row's side reads.
  'linkable.same',
  // A column that holds files a signed-in person uploaded: judged by the upload and by every write that names one.
  'column.file',
  // Whose a row is, and a role whose read, update or delete reaches only some rows: the test every read and write of a row carries.
  'table.belongs',
  'roles.rows',
  // Several reaches for one action, any one enough; a listing that counts only while a column of it holds some values:
  // both inside that same test, on every door that carries it.
  'rows.several',
  'listing.while',
  // A column that says who a row is about: the hand-over skips it (crud/rows-naming.ts).
  'belongs.identity',
  // …and who may put another person in such a column: a role at the row's place, judged by every write of a row (crud/row-writes.ts mayStandIn).
  'belongs.standIn',
  // Who may invite and stop the app's staff: a grant of its own, judged by the people door.
  'roles.peopleManage',
  'roles.leaveReport',
  // What a business has checked in its own country, and its marks (`points/`).
  'points',
  // The legal texts an app shows, kept per install (`legal/`), and an app role that writes its own.
  'legal',
  'roles.legalEdit',
  // An earlier version's legal texts copied in once per install (`legal/import.ts`).
  'legal.import',
  // The legal texts an order was placed under (`legal/order-version.ts`).
  'column.legalVersion',
  // A producer's daily cap (`outbox/producers.ts`) and a mail's must-carry blocks (`outbox/must-carry.ts`).
  'outbox.dailyCap',
  // A message made in the quiet hours waits for their end (outbox/producers.ts).
  'outbox.quiet',
  'emailTemplates.mustCarry',
  // A link to its own table that may not make a row its own ancestor (`crud/change-guards.ts`).
  'changes.notLoop',
  // A copy emptied when its link is (`crud/decided-columns.ts`).
  'copy.clearsWithLink',
  'copy.followsTotal',
  // A date a followed copy moves, worked out again in the follow (`crud/follow.ts`).
  'stamp.follows',
  // A row made from a template gets the template's tasks in the same write (`crud/from-template.ts`).
  'table.fromTemplate',
  'table.fromTemplate.lists',
  // A read-logged table's rows counted each morning, the count logged and told to its holders (`privacy/records-expiring.ts`).
  'table.expiryNotice',
  // The app's table of people and the roles its door gives: read by the door (`people-accounts/`).
  'staffAccounts',
  'roles.invitedByApp',
  // A role held by whoever a staff column names (`people-accounts/reconcile.ts`).
  'roles.followsFrom',
  // A record's button that hands its row to anybody a role could not otherwise name.
  'states.handOver',
  // …and the old owner's child rows it moves in the same write, each as its own update (routes/data/index.ts carriedChildren).
  'states.carries',
  // A total that is the newest child row's value, settled by the statement that settles a sum.
  'rollup.latest',
  // Sample data's own people and teams: made as staff who cannot sign in, named by the sample's rows, removed with them.
  'sampleData.people',
  // An app's starting rows (`seeds`): written by its install as an add-on's are, into empty tables only.
  'app.seeds',
  // A row takes a resource for a time: no two overlap, within the resource's hours; held by the lock a booking's write holds.
  'table.occupies',
  // A place booked by what a person holds: the judge and the one save (book/), and every other writer kept out (book/gate.ts).
  'table.book',
  // …with the class's own figure of the spots that can be used (book/keep.ts writeUsable).
  'table.book.usable',
  // …or two resources at once, each under its own lock (crud/booking-guard.ts plainNeed).
  'table.occupies.two',
  // Dated rows made from weekly slots by a job (timetable/run.ts), their moments worked out in every save (timetable/fill.ts).
  'table.timetable',
  // A table of leave requests: held to its one door, which answers 501 for a person's write until the leave save is built (crud/write-service.ts, leave/gate.ts).
  'table.leave',
  // The setting behind HR's absence-by-team report and the Overview's figure by team (leave/figures.ts absenceByTeamOn).
  'table.leave.absenceByTeam',
  // A table of tickets: held to the desk door (desk/gate.ts), which refuses every writer but the desk's own, an app's sample and its seeds.
  'table.desk',
  // A desk's rights for an app's roles (rbac/permissions.ts appDeskPermission), read by the desk's verbs.
  'roles.desk',
  // A key's desk right that opens requests through the trusted door (routes/desk/intake.ts), and reads nothing.
  'roles.deskIntake',
  // A running number a sample's rows may take: only the check of a sample file reads the mark, the write path already numbers them.
  'sequence.sample',
  // The parts of an app: a switch per part, read wherever something of a part is served or run.
  'app.modules',
  'roles.names',
  // An app that shows maps: its install asks, once for the install, whether they are shown.
  'app.maps',
  // A rule tells the person a staff column of its record names (or of a linked row); nobody there is a line in the run's log.
  'automations.staffRecipient',
  // A row visited once for each spell it matches: kept per rule and row, closed when the row stops matching.
  'automations.perSpell',
  // A notice told at once, also in the reader's quiet hours.
  'automations.urgent',
  // A summary for each person, read as that person when it is sent.
  'automations.digest',
  // A section of one: the rows of the people its reader leads now, a column added up over every row, a line a person, a sum against a target, the rows of this year or of the last days.
  'digest.reach',
  'digest.sum',
  'digest.by',
  'digest.target',
  'digest.within',
  // A row a step makes, kept in the run's trace for the steps after it.
  'automations.stepName',
  // More than twelve rules in one manifest: each is installed as the first twelve are.
  'automations.many',
  // A reply to the person a staff column names: their sign-in address, looked up when the message goes; nobody there is no header.
  'automations.replyTo',
  'outbox.replyTo',
  // A notice to the people who lead a team of the person a staff column names, who can open the record; roles when there is none.
  'automations.lead',
  'automations.leadAlone',
  // A notice or an e-mail to the people a table lists against the record, of them only who sign in and can open it when it goes (automations/listed-recipients.ts).
  'automations.listed',
  // A person's name read from a staff column in a rule's text and e-mail; the record's address in a rule's e-mail to a person who can open it.
  'automations.staffName',
  'automations.recordUrl',
  // A rule run by a change reads its record as it was: kept with the run for its steps, never served, dropped when it ends.
  'automations.was',
  // An amount of time read from the app's settings row when a scan's or a step's conditions are read.
  'automations.settingAmount',
  // A value a step writes read from the settings row as the rule reads it (a person only while they sign in); a day so many days on, on the business's calendar.
  'automations.settingValue',
  'automations.daysAfter',
  // A person for that staff column when the setting names nobody who signs in: the record's own staff column, or one a link further (record-write.ts).
  'automations.settingElse',
  // A message about a row that was removed, with the row's own values kept for it; a message no longer stops its row being removed.
  'outbox.onDelete',
  // Where a table's record opens on the app's staff side: a notice, its email and a search hit open there (apps/record-address.ts).
  'frontend.records',
  // An add-on kept once per server (installs/resolve.ts addOnIsServerWide); a side that serves every install of its app (its config names its install).
  'addOn.scope',
  'frontend.instances',
  // The screens a listed website may frame: read when the page is served and when the snippet maker lists them (plugins/surface-frame.ts, privacy/embeds.ts).
  'frontend.embed',
  // A page of an add-on's, or routes of a staff side, that open again without a signal (offline/files.ts, plugins/surfaces.ts).
  'frontend.offline',
  'addOn.pages.offline',
  // A page kept off the sidebar, and an entry of the app's section that is not a page: both read when the menu is built.
  'nav.offRail',
  'navLinks',
  // An app's e-mail naming the person a staff column names: their name as the people list gives it, nothing else of them (outbox/sender.ts).
  'outbox.staffName',
  // A dashboard card of a part (hidden while it is off, left out with it), its column headings by language, a link to one staff screen.
  'card.module',
  'card.columnLabels',
  'link.staffPath',
  // When, and by whom, a column may change: judged on every write but history (crud/change-guards.ts).
  'column.changes',
  // A change a role's reach leaves to everybody but the person a staff column names: judged in the row test (crud/row-limit.ts).
  'rows.notBy',
  // A child table's reach judged by a staff column of its parent and nothing else: in the row test (crud/row-limit.ts role()).
  'rows.via',
  // A change a role's reach does not count a listing for: the listing's way is skipped in the row test (crud/row-limit.ts belongs()).
  'rows.notThrough',
  // A listing a reach counts only while its row holds a value: the listing's way narrowed in the row test (crud/row-limit.ts belongs()).
  'rows.listedWhile',
  // A reach of an add-on's table through the app's own rows: judged on those rows in the row test (crud/row-limit.ts hosted()).
  'rows.host',
  // Rows read by the people they belong to and by nothing else: not in the view a rule, a public door, a kiosk's key or an owner's
  // code reads through, and refused by name as a file out, a file in, a scheduled report and a document.
  'table.private',
  // What an app keeps and for how long: read by the nightly sweep (retention/record-classes.ts).
  'app.recordClasses',
  // Reached only by a role that names the table (rbac/permissions.ts grantApplies); every open logged first (crud/read-log-door.ts).
  'table.access',
  'table.readLog',
  // What happened to a row, told only to a role that names it (rbac/row-history.ts): a record's history, its removed rows', the activity log, who last changed a field.
  'table.history',
  'roles.history',
  // The logged door made narrower, and every other way out shut (special/wall.ts); its rows written and deleted by the health and proof doors alone.
  'table.special',
  'health',
  'addOn.forms.health',
  // A row hung on a private row, read and written by the people that private row names (crud/row-limit.ts someone()).
  'belongs.throughPrivate',
  // A listing counted around the day of a moment, on the business's calendar: in the row test (crud/row-limit.ts listed()).
  'belongs.near',
  // A shape-built table's create held to a condition on a column the app added (shapes.ts createDifferences).
  'shape.create',
  // A removal's reason, taken by every person's door and written into its audit entry; a removed row read through a row it linked
  // to that the reader reads now (crud/removals.ts); a column whose earlier values only the audit log keeps.
  'table.removal',
  'column.history',
  // A number or a time of day against another column, a span of days, a moment not before now: judged with the dates (write-service `boundIssues`).
  'bounds.other',
  'bounds.now',
  // A stamp no writer gives: dropped from every write, refused on a brought file's line (crud/decide.ts).
  'stamp.strict',
  // A stamp beside `requiredWhen`: a brought line is judged as sent, before stamps (crud/decide.ts `stampLeftOut`).
  'requiredWhen.stamp',
  // Marketing or service, the app's people tables and a table the law keeps: accepted and stored with the manifest (the
  // document, the outbox's definition and a rule's e-mail step keep them), and read by what is built on them: the people
  // tables by people/declared.ts, the classes by the outbox sender and the rule's e-mail step (email/marketing.ts), which
  // stop marketing mail for the do-not-email list and those with no basis, and never stop service mail.
  'outbox.classes',
  'automations.emailClass',
  'people',
  'table.keep',
  // A stranger's consent tick: stored with the entry's manifest; the consent log row it writes comes with the log.
  'publicAccess.consent',
  // Up to sixty-four rules in one manifest: each is installed as the first twenty-four are.
  'automations.more',
  'automations.upTo64',
  // Up to sixteen suggested add-ons: each is resolved, offered and installed as the first eight are.
  'addOns.manySuggested',
  // An add-on's forms block, stored with its manifest and read by the forms door; a table an app opens to forms, which the
  // public API never serves (no key of that name is made, and the install plans no endpoint for it: apps/manifest-public.ts).
  'addOn.forms',
  'publicAccess.forms',
  // A table an app opens to a chat's question left outside hours: the public API never serves it (no key of that name is
  // made, and the install plans no endpoint for it: apps/manifest-public.ts), and only a chat add-on's door writes through it.
  'publicAccess.chat',
  // What an app's site shows: the public API never serves it (no key of that name is made), only the site door reads it
  // (sites/scope.ts).
  'publicAccess.site',
  // A look at one row counted for the Visitors tab: the public record read counts it (routes/public `GET /public/records/:ref/:id`).
  'publicAccess.counted',
  // An add-on's live chat: its tables are written by the chat door alone (routes/chat-door, chat/store.ts).
  'addOn.chat',
  // A kind's consent purpose and a survey's link: read by the outbox sender (outbox/sender.ts `prepare`, outbox/survey-link.ts).
  'outbox.purposes',
  'outbox.surveyLinks',
  // A forms entry's source column: read by the add-on kit (routes/add-ons/kit.ts `sourceColumn`) for the builder's Source row.
  'publicAccess.forms.source',
  // An add-on step's person, a record named by a column and held to some rows, an input's and a choice's help, the record's table and key:
  // run by automations/actions/add-on-step.ts, offered by the rule editor (routes/automations `sources`).
  'step.person',
  'step.recordBy',
  'step.recordWhere',
  'step.help',
  'step.recordTokens',
  // An add-on's entry held to the app whose key serves it: the key's scope is derived with the app's filter and value
  // (public-api/derive.ts); a person's copy on an add-on's table, found, exported and blanked with them (privacy/copy-rows.ts);
  // an add-on's rows let go when they expire (add-ons/expire.ts, run daily by the job runner).
  'publicAccess.appColumn',
  // Filtered to the address the session proved (routes/public, public-api/proved-address.ts).
  'publicAccess.heldBy',
  // "Delete my details" also blanks the person's linked copies, in its own transaction (privacy/forget-copies.ts).
  'publicAccess.forget.copies',
  // What becomes of what the person made, by the choice they send with the delete (privacy/forget-choice.ts).
  'publicAccess.forget.choices',
  'people.addOnCopies',
  'table.expire',
  // What "delete my details" keeps on an add-on's row of value, and empties once its value ends (privacy/held-values.ts).
  'table.holders',
  // …and who is known on it by their number alone (privacy/held-who.ts).
  'holders.phone',
  // A band link picked by the write (crud/band.ts), a stamp counted in working days (crud/working-days.ts), and a
  // formula's ceil and floor (worked out by the manifest's own evaluator).
  'column.band',
  'stamp.addWorkingDays',
  'formula.ceilFloor',
  // A design checked inside the save and the dry run (crud/check/step.ts), with the add-on's keyed reads; an add-on's
  // panel on a record page, shown and served behind the three gates (add-ons/panels.ts).
  'table.check',
  'addOn.checker',
  'addOn.panels',
  // A guest's file uploaded into an app's file column (routes/public/uploads.ts), held and adopted by the write that
  // names it (public-uploads/columns.ts); TIFF kept and handed back as a download; file columns up to 100 MiB.
  'publicAccess.uploads',
  'file.upload',
  'file.tiff',
  'file.large',
  // A file column that takes a cleaned SVG, a model or a web font (files/svg.ts, files/models.ts, read whole as they are
  // uploaded), and an entry's product assets served to every visitor (routes/public/assets.ts).
  'file.assetKinds',
  'publicAccess.assets',
  // Captions and M4A in a file column (files/sniff.ts), and a guest's Office document, zip or recording
  // (public-uploads/store.ts), kept and handed to staff as a download, a recording played.
  'file.mediaKinds',
  'file.guestKinds',
  // A file column of films and recordings up to the install's ceiling (files/store.ts holds every upload to it).
  'file.mediaLarge',
  // Media played by a signed link bound to its key, session, row, column and file (routes/public/media.ts).
  'publicAccess.media',
  'legal.accessibility',
  'legal.identity.numbers',
  // A shopper's draft changed through its own link while it is in a state; a design read by its code by whoever the app
  // signed in; a person's details kept as JSON, found, exported and erased with them.
  'publicAccess.ownLink',
  'publicAccess.sessionRead',
  'people.copyDetails',
  // A guest's own draft removed through its own link while it is in a state, its files to the bin.
  'publicAccess.ownDelete',
  // An app role given an add-on's page or panel while the add-on is here for the app (apps/manifest-role-tables.ts).
  'roles.addOnPages',
  // An agreement on how many characters a text has, refused as `too-long` (public-api/tree-checks.ts).
  'agrees.length',
  // A person's copy one or two links further into an add-on, erased with its files (privacy/copy-rows.ts, privacy/erase.ts).
  'people.addOnCopyFrom',
  // A picture from a row's file column in an email, checked and carried at the send (outbox/row-pictures.ts).
  'email.rowPicture',
  // An app role's personal-column read and remove on an add-on's table, and up to twenty-four of them (apps/manifest-role-tables.ts).
  'roles.addOnActions',
  // An add-on's appGrants allowing those, and an add or a change on a table its ledger writes (@adminium/manifest app-grants.ts).
  'appGrants.more',
  // An app role that finds, downloads and erases a person's data (apps/manifest-roles.ts, routes/privacy).
  'roles.privacyPeople',
  // An app role that refunds the app's own online payments (apps/manifest-roles.ts, rbac/permissions.ts payments:<app>:refund).
  'roles.paymentsRefund',
  // An app role's rights on the app's own labels (apps/manifest-roles.ts, rbac/permissions.ts shipping:<install>:<action>).
  'roles.shippingGrants',
  // The columns a records page's list opens on, written to the page at install (apps/manifest-page-config.ts).
  'config.columns',
  // A form's reference picker narrowed by another field: kept in the form at install, read by the picker (widgets reference.tsx).
  'form.referenceScope',
  // A form field's help in the reader's language, and a field shown only while another holds a value (page-config/crud-form.ts).
  'form.helpByLocale',
  'form.showWhen',
  // A stamp that keeps the later of the date it gives and the one held (crud/decide.ts `notEarlier`).
  'stamp.notEarlier',
  // Where a self-made app was saved: stored with its manifest, read by nothing that runs.
  'app.provenance',
  // A page as a person arranged it and its shared views: made the target's own at install (apps/manifest-envelopes.ts,
  // apps/manifest-views.ts), its tables resolved through one walk (apps/envelope-refs.ts).
  'page.envelope',
  'page.views',
  // The other apps a self-made app needs on its database: matched by publisher and key at plan, their tables
  // recorded as shared so their uninstall drops none of them (apps/required-apps.ts).
  'apps.requires',
  // A time of day and a decimal's digits in all: made by the installer on every engine (add-ons/install-ddl.ts).
  'column.time',
  'column.precision',
  // A column kept off forms, an int read as a yes or a no, a table left out, postings kept switched off, a link's
  // name, a link Adminium does not show and one no foreign key keeps: the app's rules on its tables (apps/manifest-rules.ts).
  'column.hidden',
  'column.yesNo',
  // A self-made app's column under its own name: created, ruled and read by that name (add-ons/install-ddl.ts, apps/manifest-rules.ts).
  'column.name',
  // A self-made app's icon: stored with its manifest and drawn on its page (apps/save, studio/apps).
  'app.icon',
  // A remix's credit: stored with its manifest, read by Studio's update lookup (routes/apps) and the Designer.
  'app.remix',
  'table.exclude',
  'table.switchedOff',
  'relation.label',
  'relation.remove',
  'relation.noConstraint',
  // A self-made app's table under its real name and in its Postgres schema: planned and made there (add-ons/install-ddl.ts).
  'table.name',
  'table.schema',
  // Existing customers mailed at the source: never switched on by an install, and said so (manifest-rules.ts EXISTING_CUSTOMERS_KEPT).
  'table.existingCustomers',
  // An answer's line under it, and a mail's kind, purpose, brand and files: written by the install (apps/manifest-outbox.ts).
  'optionList.description',
  'email.kind',
  'email.category',
  'email.brand',
  'email.attachments',
  // A rule's webhook, typed addresses, document, purpose and watch: installed empty and off where they send out (apps/manifest-automations.ts).
  'automations.webhook',
  'automations.documentRender',
  'automations.fixedAddress',
  'automations.purpose',
  'automations.watch',
  // A document's options, trigger and delivery, given to its profile when it is made (documents/app-profiles.ts).
  'documents.options',
  'documents.trigger',
  'documents.deliver',
  // Whom an issued row is for: its original opens to nobody else (documents/holders.ts).
  'documents.issuedTo',
  // A file's reports, invoice layouts, scheduled reports and payments (apps/saved-parts.ts).
  'reports',
  'invoiceLayouts',
  'scheduledReports',
  'payments',
  // A catalog app's payable tables, made switched off, and what a payable says beyond the mapping: read by the
  // record job, the pay page and the links (apps/saved-parts.ts, payments/payables.ts, payments/record.ts).
  'payments.appPayables',
  'payments.payableExtras',
  // A new row made in another first state (crud/states.ts), a timed move that waits for a payment on its way
  // (states/timed-moves.ts), and an entry open while a settings choice holds some values (public-api/switches.ts).
  'states.starts',
  'states.waitsForPayment',
  'publicAccess.requireSettingIn',
  // A public create that answers the new row's pay link (routes/public/index.ts, payments/public-pay.ts).
  'publicAccess.pay',
  // A move refused while a payment is on its way (crud/states.ts, payments/in-flight.ts); an entry open only while
  // payments are on or off (routes/public/index.ts); a mail queued only while they are on or off, and more than 24
  // producers (outbox/producers.ts); further columns the paid move writes (payments/record.ts).
  'states.noPaymentInFlight',
  'publicAccess.requirePayments',
  // A public entry open only to a person who holds a membership, or a row of the app's that names them.
  'publicAccess.holds',
  // The holds gate's conditions, link paths, drip, requirements, rows held through another, gated changes and files
  // (public-api/holds.ts), released-row filters (relative-filters.ts momentBound) and the wider entry cap.
  'publicAccess.holds.conditions',
  'publicAccess.holds.requires',
  'publicAccess.holds.via',
  'publicAccess.holds.changes',
  'publicAccess.holds.files',
  'publicAccess.filters.released',
  'publicAccess.many',
  // The front desk's right on an app's members (rbac/permissions.ts appMembershipsPermission), read by the staff routes.
  'roles.membershipsManage',
  // Who may enrol outside the public door (rbac/permissions.ts appHoldsEnrolPermission), read by the source door (crud/holds-source-door.ts).
  'roles.holdsEnrol',
  // A school's people: a guardian's reach (public-api/guardians.ts, crud/guardian-links.ts), seats (public-api/seats.ts),
  // a session's code (public-api/session-code.ts), a person's own calendar (calendar/customer-feed.ts), one message to
  // each of many (outbox/each.ts) and a bounce stamped on the person (outbox/sender.ts markBounced).
  'publicAccess.guardians',
  'publicAccess.guardian',
  'publicAccess.seats',
  'publicAccess.sessionCode',
  'publicAccess.calendar',
  'outbox.each',
  'outbox.recipient.bounced',
  // A person out of a price add-on's group while its row says so (crud/adjust/load.ts), and a ledger of up to 24 actions.
  'adjuster.person.groups.active',
  'ledger.manyActions',
  // A posting given back and posted again when a column it reads changes while it stands (crud/ledger-points.ts reposted).
  'posting.onChange',
  // The give-back's own inputs (crud/ledger-write.ts mapOrRefuse); a link as an offer's tag (crud/adjust/load.ts).
  'posting.reverse.map',
  'adjust.what.link-tag',
  // The plan a period pays for, written with the period (memberships/mirror.ts periodValues), and a no-card trial's
  // credits written as a trial period (memberships/signup.ts).
  'memberships.periodPlan',
  'memberships.trialPeriods',
  // A reminder before a renewal led by the member table's days (outbox/producers.ts), and leads beyond 14 days.
  'outbox.beforeMemberships',
  'outbox.beforeLong',
  'outbox.producerPayments',
  'outbox.manyProducers',
  'payments.statusSet',
  // A public entry's wider methods, address, pages, rate and reply (apps/manifest-public.ts).
  'publicAccess.put',
  'publicAccess.delete',
  // A document handed out only while its row stands in a state the app names (routes/public/documents.ts, documents/holders.ts).
  'publicAccess.documents.when',
  'publicAccess.batch',
  'publicAccess.path',
  'publicAccess.pagination',
  'publicAccess.rateLimit',
  'publicAccess.response',
  // A self-made app's deployment-wide part: applied only when ticked, by who may change the settings, in one
  // transaction with what it replaced kept for the undo (apps/manifest-instance.ts).
  'instance',
  // An add-on's landing pages: drawn for strangers by the pages door (routes/pages-door), their publish sealed (landing/seal.ts).
  'addOn.landing',
  // The format its pages are written in: 1 read as before, 2 read as site documents and moved over on update
  // (landing/format.ts, landing/move-pages.ts).
  'addOn.landing.format',
  // An add-on's sources and the contract they answer by: each source's key, switch and caps, and one call to one
  // source with its own key and hosts (lead-sources/, routes/add-ons/sources.ts).
  'addOn.sources',
  'provides.lead-source',
  // An add-on's tables for the people its sources found and its fields' sources: Adminium alone writes them, keeps a
  // found person in a person's data, tells them at once, and erases them on objection or at the end of their keeping time.
  'addOn.leads',
  // Where a found company's details go on a companies table: the lead door adds and fills through those columns only,
  // and decides "already here" by them (routes/leads, leads/).
  'people.lead',
  // Where an app's orders keep what a carrier needs: the address of a quote is read from those columns (routes/shipping).
  'shipping',
  // Where an order's goods are for a customs declaration, the line state that leaves one out, and the refund that
  // stops one (shipping/customs.ts, routes/shipping/customs.ts).
  'shipping.customs',
  'shipping.customs.lineUnless',
  'shipping.customs.refunded',
  // A person's copy erased with them even from a row the law keeps, such as a phone on an order (privacy/erase-rows.ts).
  'people.copyEvenIfKept',
  // A person's copy reached through its row's parent rows, such as the words on a line of their order (privacy/copy-rows.ts).
  'people.copyThroughParents',
  // A record action the generated record page shows on a kind of declared table, and the notes under the fields a
  // source filled (leads/record-actions.ts, routes/leads/notes.ts).
  'addOn.slots.on',
  // A shopper's lists on a list anyone reads (each filter's operators, a search on its own counter, an order by a column
  // never empty, a filter through another list's rows as ONE EXISTS, a capped count), and pages from any file.
  'publicAccess.filterable',
  'publicAccess.searchable',
  'publicAccess.orderable',
  'publicAccess.via',
  'publicAccess.count',
  // The same words on a member's list, asked only of the rows its reader may read (public-api/shopper.ts, visible-with.ts).
  'publicAccess.memberLists',
  // How many rows one signed-in person makes in an hour and a day (public-api/person-caps.ts).
  'publicAccess.perPerson',
  // Child rows seen only where their parent's own holds lets the person in (public-api/visible-with.ts `held`).
  'publicAccess.visibleWith.holds',
  // Pictures of an entry read at `verified`, by links bound to their reader (routes/public/member-pictures.ts).
  'publicAccess.memberPictures',
  'publicAccess.appPagination',
  // A rule's condition or branch step that asks an add-on's words about a link of the record (automations/words-condition.ts).
  'automations.words',
  // A customer's review of a row, kept by an add-on (routes/public review, reviews/); its tables; an app's role held to its app's rows.
  'table.review',
  // A student's go at a quiz: made, moved and scored by the quiz door alone (quizzes/gate.ts, plan 92 LA4/LA5).
  'table.quiz',
  // Who proved who they are on a reviewed row: a row's own link reviews only a proved one (routes/public review, reviews/take.ts).
  'table.review.proved',
  // How a review goes out, the site's switch over the public read and Publish, a person's own yes and the name shown
  // (reviews/publish.ts, reviews/take.ts, public-api/derive.ts); whether a row's person was signed in (crud/decide.ts).
  'table.review.publish',
  'stamp.proved',
  // A staff create finding or making its person by the address typed (crud/staff-person.ts, routes/data).
  'publicAccess.identity.staff',
  // A booking's buffer, busy sources, "anyone" pick, capped hours and guests-only window (crud/booking-guard.ts).
  'table.booking.buffer',
  'table.booking.busy',
  'table.booking.anyone',
  'table.booking.hours.within',
  'table.booking.windowFor',
  'table.booking.placedFrom',
  // The review link only the review mails carry (outbox/review-link.ts); a booking's calendar entry, on its mail and its
  // feed (calendar/); a public box that says no (people/consent-writes.ts); a studio's cancel refunded (payments/refund-moves.ts).
  'outbox.reviewLinks',
  'table.booking.calendar',
  'emailTemplate.calendar',
  'publicAccess.consent.no',
  'publicAccess.consent.confirm',
  'payments.refundOnStaff',
  // A sum the app worked out goes back after a move, instead of everything (payments/refund-moves.ts, refund-amount.ts).
  'payments.refundOnAmount',
  // Bookings out to, and busy times in from, each person's connected calendar (calendar-sync/).
  'table.booking.sync',
  'addOn.reviews',
  'appGrants.appColumn',
  // Text messages: a kind sent as a text through the outbox sender and the `sms.send` job (outbox/sender.ts, sms/send/),
  // to a person's number; a kind the customer is waiting for, which may go outside the sending hours.
  'textTemplates',
  'outbox.channels',
  'outbox.recipient.phone',
  'outbox.waiting',
  // A person's number, found and erased by it (privacy/erase.ts); a public form's own unticked box for texts (people/consent-writes.ts).
  'people.phone',
  'publicAccess.textConsent',
  // A rule's text step, sent through the same path by the automation runner (automations/actions/text.ts).
  'automations.text',
  // An edited copy of the mail that asks a person to confirm marketing texts (sms/marketing/confirm.ts).
  'instance.textMarketingConfirm',
  // Whether an app's replies are kept or answered "not read", and an app role's conversations (sms/threads/).
  'textReplies',
  'roles.texts',
  // The name automatic texts give the business by (sms/text-name.ts), a text kind sent to the number typed on the row it
  // is about (outbox/recipient.ts), and the code beside each text's sentence on its outbox row (outbox/sender.ts).
  'outbox.settings.textName',
  'outbox.recipient.textPhone',
  'outbox.columns.textReason',
  // A file of people at the app's people door: each person written whole with their parts, then managers set and roles brought in line.
  'personImport',
  // Keep me signed in on this device (public-api/remember.ts, routes/public session renew); dated money events an app's
  // ledger hears (payments/money-events.ts); the payer's country and the service's fee on the payment row (payments/record.ts).
  'publicAccess.claim.remember',
  'payments.events',
  'payments.evidence',
  // Plan 92's smaller asks: a record class of rows that belong to no person, swept as any (retention/record-classes.ts).
  'recordClasses.noPerson',
  // Rows kept while a membership, a pack or a booking holds their person, and so many days after (retention/record-classes.ts, retention/held.ts).
  'recordClasses.while',
  // A role that grants nothing to a person without a second factor (rbac/resolver.ts resolveForRoles).
  'roles.secondFactor',
  // A membership's withdrawal by what its plan sells (memberships/actions.ts withdrawalEnded; public-api/holds.ts firstAccessOf).
  'memberships.content',
  // A membership that starts after the withdrawal period (memberships/terms.ts startAfterWithdrawal; memberships/signup.ts).
  'memberships.startsAt',
  // A payer who is not the member (routes/public/memberships.ts start `for`; memberships/who.ts payerOf).
  'memberships.payer',
  // A pause the member makes themself, resumed by the hourly run (memberships/pauses.ts).
  'memberships.memberPause',
  // A serious-reason cancel told to the app (memberships/request-rows.ts).
  'memberships.requests',
  'memberships.requestsCounted',
  // A person let in before they join and pay (memberships/admitted.ts; routes/public/memberships.ts; routes/pay).
  'memberships.startRequires',
  // A notice after the first term, its unused days given back (memberships/notice-end.ts), and the day a membership ends (memberships/mirror.ts).
  'memberships.noticeMonths',
  'memberships.endsAt',
  // A signed-in person's own data downloaded (routes/public/index.ts GET /public/account/data).
  'publicAccess.download',
  // A child of a list anyone reads (public-api/visible-with.ts visibilityOf, an open chain).
  'publicAccess.visibleWith.open',
  // A row issued when another moves (issues/watch.ts, by a job).
  'issues',
  // A sample's member rows recorded as test memberships (memberships/sample.ts recordSampleMembers).
  'sampleData.memberships',
  // Plan 92's next asks: an entry named by its children (apps/manifest-public.ts parentOf, holdsWire); a row held
  // through two others (public-api/holds.ts, a step budget); the enrol door (public-api/enrol.ts); a link filled by
  // matching columns (crud/link-by.ts); a person's short name (manifest formula.ts, worked out as any formula).
  'publicAccess.name',
  'publicAccess.holds.viaTwo',
  'publicAccess.enrol',
  // The booking door on a person's own entry (routes/public/book.ts).
  'publicAccess.book',
  'rules.linkBy',
  'formula.shortName',
  // Plan 92's mail asks: past 32 producers (outbox/producers.ts reads any number the manifest allows).
  'outbox.moreProducers',
  'outbox.mostProducers',
  // `each` on a reminder and a producer by the clock (outbox/producers.ts reminders, everyTime).
  'outbox.eachByClock',
  'outbox.every',
  // Mail judged for its reader (outbox/as-reader.ts, sender.ts judgedFor); who is left out (outbox/except.ts); a clock kept in a setting (outbox/clock-moment.ts clockOf).
  'outbox.readsAs',
  'outbox.except',
  'outbox.onlyWithRows',
  'outbox.everySetting',
  'emailTemplates.rowsAsReader',
  // A message to staff through the app's staff rows (outbox/staff-recipients.ts).
  'outbox.staff',
  // A guardian invitation that ends (crud/guardian-links.ts invitationExpired; the guardian doors).
  'publicAccess.guardians.expires',
  // A minor by birth date (public-api/minors.ts; the doors that sell, routes/public/buyer.ts).
  'publicAccess.guardians.age',
  // A guardian's own child, and what a family sees (routes/public/family.ts, public-api/child-login.ts); of age (family/of-age.ts).
  'publicAccess.guardians.adds',
  'publicAccess.guardians.comesOfAge',
  'publicAccess.family',
  // The ways staff record money by hand (payments/hand-ways.ts).
  'payments.handWays',
  // Who records a payment by hand (payments/record-right.ts; crud/payment-rows.ts, routes/payments).
  'payments.recordBy',
  'payments.receipt',
  // A pass read at the door (passes/judge.ts, routes/passes, routes/public/passes.ts); a screen held to its staff member's rows (public-api/visible-with.ts).
  'lookUp',
  'publicAccess.ofStaff',
  // Plan 92's review asks: a role's row limit reached through a link to another row (crud/row-limit.ts); a
  // guardian's write methods kept for the guardian (public-api/guardians.ts); an address change sends a link back
  // to invited (crud/guardian-address.ts); time on a row the server measures (public-api/measured.ts).
  'belongs.throughVia',
  'publicAccess.guardian.only',
  'publicAccess.guardians.invited',
  'publicAccess.measured',
  // Plan 92's last app asks: a summary's section of every row its reader reaches (automations/digest.ts); a text
  // formula that chooses between texts (manifest formula.ts, worked out by the write service); a list of files a
  // signed-in person reads back one by one (routes/public, public-api/private-file.ts).
  'digest.readable',
  'formula.textIf',
  'publicAccess.files.list',
  // Plan 92 LA54: an app's reads of an add-on's rows through a person's own app row (apps/manifest-public.ts plannedRead,
  // public-api/visible-with.ts), and the add-on's table that lets them.
  'publicReads',
  'table.publicRead',
  // Plan 92 LA56: one issued row per distinct key and a month's first day (issues/watch.ts), a total between two of
  // its row's dates (crud/write-service.ts withinConditions).
  'issues.per',
  'issues.monthOf',
  'rollup.within',
  // A tax added up by rate (crud/settle-many.ts sumsByPercent).
  'rollup.percentBy',
  // A credit note of one rate goes to the books at it (books/takings/invoices.ts uncredited).
  'addOn.shapes.books.credits.rate',
  // An invoice's tax worked out once for each rate (books/takings/invoices.ts read).
  'addOn.shapes.books.lines.taxBy',
  // The rows of what the document's row hangs on (documents/compose.ts linesOf).
  'documents.of',
  // An add-on's ledger action an app's sample rows post into once the app's rows for it are in
  // (apps/sample-data.ts postSampleRows).
  'ledger.sample',
  // An add-on's row answers the posting that made it: written back onto the app's row, by a job (answers/).
  'ledger.tells',
  // Wrong proofs of who somebody is are counted (ledgers/proof-tries).
  'ledger.proof',
  // Two addresses for a person: the search, the export and the erasure find them by either (privacy/whose).
  'people.signIn',
  // An add-on's table no wildcard reaches: the same rule as an app's (rbac/permissions grantApplies), told on an update (add-ons/tables-closed).
  'addOn.access',
  'posting.hears',
  // The enrol door's way in by a membership whose plan opens the course (routes/public/index.ts, the enrol door).
  'publicAccess.enrol.membership',
  // A part's outbox producer reading the settings of an add-on the part needs, and its mail carrying that add-on's
  // document through a link of the part (outbox/timing.ts reads the setting; the sender draws the document).
  'outbox.settingInPart',
  'emailTemplates.attachInPart',
  // Two columns of a row compared by a formula, links included (manifest formula.ts `same`, worked out by crud/formulas.ts).
  'formula.same',
  // A buyer's withdrawal from a purchase, made online (routes/public/withdraw.ts).
  'payments.withdraw',
  // Whose a row of an add-on's table is, and an app's role held to the person's rows there (crud/row-limit.ts reads the
  // add-on's tables as any other; apps/manifest-role-tables.ts writes the reach, held to the add-on's words).
  'addOn.belongs',
  'addOn.maps',
  'roles.tables.own',
  // A create for the address a session proved, and rows seen with a held row (routes/public, public-api/visible-with).
  'publicAccess.heldBy.create',
  'ledger.timestampInput',
  // The add-on's rows that hold a person a posting is about (ledgers/copies-by-receipt).
  'ledger.holdsPeople',
  // A row that produced nothing, worked out again when a person asks (crud/ledger-write, routes/ledgers).
  'ledger.again',
  // A save from outside kept though the code failed; a save that needs every row before it worked out (crud/ledger-write, ledgers/catch-up).
  'ledger.unavailable.public',
  'ledger.unavailable.unless',
  'ledger.settledFirst',
  'people.copies.posting',
  // Rows working-time law keeps (privacy/what-stays, privacy/records-statement).
  'table.keep.workingTime',
  'recordClasses.workingTime',
  'publicAccess.visibleWith.heldBy',
  // A move that hands a value over to other rows (crud/exchange, crud/mover).
  'states.exchange',
  'states.hand',
  // A shared tablet people use with a PIN (pin/, routes/pin-door).
  'pinDoors',
  // A page that says how far a row has come, by its private link (status/, routes/status-door, routes/status-links),
  // and the mails and texts that carry the link (outbox/status-link.ts).
  'statusPages',
  // …what its reader answers there and what they pay from it (status/answer.ts), and the staff who note an answer given otherwise.
  'statusPages.answers',
  'statusPages.pay',
  // `books/takings/` reads them: a day of an app's orders and the money of it, and its invoices one by one.
  'books',
  'addOn.shapes.books',
  'books.cards',
  'books.takings.unentered',
  'books.takings.refunds.done',
  'books.takings.refunds.beforeSale',
  'books.cards.way.brought',
  'books.takings.parts.again',
  'books.takings.parts.back',
  'books.takings.ownRate',
  // `documents/originals.ts` reads them, where it reads a shape's.
  'books.invoices',
  // `crud/column-rules.ts` judges it: a new row, and a value that changes.
  'column.validation.not',
  // `crud/ledger-reads.ts` runs them, however many and however deep, within the same rows a call.
  'ledger.manyReads',
  'ledger.deepReads',
  // Only the columns a read asks for, and up to 3,000 rows of one, within what a call may read.
  'ledger.readColumns',
  'ledger.largeReads',
  // …and `mapInputs` there hands an empty one over as empty.
  'ledger.optionalRowInput',
  'roles.answersNote',
  'outbox.statusLinks',
  // …sent without it where nobody could open it.
  'outbox.statusLinks.orWithout',
  // A reminder that is not sent for a row made after its moment (outbox/producers.ts).
  'outbox.beforeMadeAt',
];

/**
 * The newer words a plan reads and an install does not write yet: a manifest
 * that uses one plans like any other (a dashboard's save checks its file with
 * a dry plan), and its install, update or apply is refused before anything is
 * made. Each moves to {@link MANIFEST_WORDS_RUN} in the change that installs it.
 */
export const MANIFEST_WORDS_PLANNED: Readonly<Partial<Record<ManifestWordName, string>>> = {};

/** Refuses to install a manifest that uses a word only planned so far: 422, naming each with its place. */
export function refusePlannedOnly(document: unknown, subject: string, words: Readonly<Record<string, string>> = MANIFEST_WORDS_PLANNED): void {
  const found = installFloorWords(document).filter((word) => words[word.word] !== undefined);
  if (found.length === 0) return;
  const what = [...new Set(found.map((word) => words[word.word]!))].join(' and ');
  throw new ValidationFailedError(
    `${subject} carries ${what}, which this Adminium reads and cannot install yet: it needs a newer install path. Take ${found.length === 1 ? 'it' : 'them'} out of the file to install the rest.`,
    { reason: 'INSTALL_PATH_NOT_BUILT', words: found },
  );
}

export interface UnbuiltWord {
  /** The word as the manifest writes it (`pages`, `column.addOnLink`). */
  word: string;
  /** Dotted path to where the document writes it. */
  path: string;
  /** The release of Adminium that runs it. */
  release: string;
}

/**
 * Every word of a manifest document, of either kind, that this server does
 * not run yet. Pure: no database, no server — the folder check calls it too.
 */
export function unbuiltInManifest(document: unknown, words: Readonly<Record<string, string>> = UNBUILT_MANIFEST_WORDS): UnbuiltWord[] {
  return installFloorWords(document).flatMap((found) => {
    const release = words[found.word];
    return release === undefined ? [] : [{ ...found, release }];
  });
}

/**
 * Refuses a manifest that uses a word this server does not run yet: 422, the
 * same reason an older server gives a newer app, naming the release to move
 * to and each word with its place.
 */
export function refuseUnbuiltManifest(document: unknown, subject: string, serverVersion: string, words?: Readonly<Record<string, string>>): void {
  const found = unbuiltInManifest(document, words);
  if (found.length === 0) return;
  const release = found.map((word) => word.release).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0] as string;
  const named = [...new Set(found.map((word) => `"${word.word}"`))].join(', ');
  throw new ValidationFailedError(
    `${subject} uses ${named}, which Adminium ${release} runs and this Adminium ${serverVersion} does not. Take ${found.length === 1 ? 'it' : 'them'} out, or move to Adminium ${release}.`,
    { reason: 'REQUIRES_NEWER_ADMINIUM', minAdminiumVersion: release, serverVersion, words: found },
  );
}

/** 501: the table (or entry) declares a rule this server cannot keep yet. */
export class RuleNotBuiltError extends AppError {
  override readonly name = 'RuleNotBuiltError';

  constructor(table: string, rule: string) {
    super(501, 'RULE_NOT_BUILT', `"${table}" declares a rule this server does not run yet (${rule}), so it takes no writes.`, { table, rule });
  }
}

/** The first rule of this table's that is not built yet, or null. */
export function unbuiltRuleOf(
  table: EffectiveTable | undefined,
  rules: readonly UnbuiltTableRule[] = UNBUILT_TABLE_RULES,
  model?: Pick<EffectiveModel, 'tables' | 'relations'>,
): string | null {
  if (table === undefined) return null;
  return rules.find((candidate) => candidate.on(table, model))?.rule ?? null;
}

/** Throws `RULE_NOT_BUILT` for a table that carries a rule not built yet. */
export function refuseUnbuiltTable(
  target: { table: { id: string; table: EffectiveTable | undefined }; view?: { model: Pick<EffectiveModel, 'tables' | 'relations'> } | undefined },
  rules?: readonly UnbuiltTableRule[],
): void {
  const rule = unbuiltRuleOf(target.table.table, rules, target.view?.model);
  if (rule !== null) throw new RuleNotBuiltError(target.table.id, rule);
}

/** The first rule of this public entry's that is not built yet, or null. */
export function unbuiltEntryRuleOf(
  entry: Readonly<Record<string, unknown>>,
  rules: readonly UnbuiltEntryRule[] = UNBUILT_ENTRY_RULES,
): string | null {
  return rules.find((candidate) => candidate.on(entry))?.rule ?? null;
}
