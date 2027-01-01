# @adminium/docs

## 0.4.34

No changes in this release.

## 0.4.33

No changes in this release.

## 0.4.32

No changes in this release.

## 0.4.31

### Patch Changes

- fba2eb4: Sites: a site's menu can stand at the top, at either side or at the foot of the window, narrow over the page or as wide as it, and be a line, a list, keys or soft pads. A phone never takes over a menu at a side: without a place of its own it has the menu at the top. A form can be boxes, lines to write on, one sentence or tiles to pick from. A picture or a stack can stay in view while the longer part beside it goes by, a row of parts can move past sideways as the page scrolls, and a thing can drop into its place. In a language written from the right, a section, stack or grid can keep its places beside a picture that can't be turned over (`mirror: false`). A price, a time or a size that is a word of its own never breaks over two lines. The Designer's Style panel has all of it.

## 0.4.30

No changes in this release.

## 0.4.29

### Patch Changes

- e8ea6fb: An app can say which values a role, or a visitor's page, may give a column of a new row. Such a column that is left out is now judged as if its default had been sent: when the default is not one of the allowed values, the save is refused, and the form says at the field that a choice is needed. Until now the default was taken, although it could not have been sent. A column without a default, and a record's first state, are left out as before. A price can still be asked for before every choice is made: only the save asks for it. Forms you have published go on taking answers: one that has no question for such a column writes the default as before, and the form's page says that a question is missing.
  
  If you built a website of your own on an app's public access, check that it sends these columns. Two apps have one that a page could leave out until now, and is refused without it from this release on: Bookings, where a new booking must say its `channel` (`page` or `embed`), and Clubs & Associations, where somebody who puts their name down for a duty must send `state` (`coming`). The apps' own pages send both already.
  
  An import into a table is refused before it starts when the person's role may not give the default of a column it cannot bring in. And a new app that limits the values of a column Adminium works out itself is refused when it is installed or updated, because that limit would not be kept; apps installed already go on running.
- 508db9a: Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.

## 0.4.28

No changes in this release.

## 0.4.27

No changes in this release.

## 0.4.26

No changes in this release.

## 0.4.25

No changes in this release.

## 0.4.24

No changes in this release.

## 0.4.23

No changes in this release.

## 0.4.22

No changes in this release.

## 0.4.21

No changes in this release.

## 0.4.20

No changes in this release.

## 0.4.19

No changes in this release.

## 0.4.18

### Patch Changes

- 7c6949b: A new server is lighter and speaks one language first. The setup wizard asks for the language; the dashboard and the email templates start in it, and **Languages** on the Email templates page adds any of the others. The Docker image carries a ready-made database, so a first start no longer runs every migration. Servers already set up keep every template they have.
  
  After too many tries, setup says to wait a minute instead of asking to check the connection.

## 0.4.17

No changes in this release.

## 0.4.16

No changes in this release.

## 0.4.15

No changes in this release.

## 0.4.14

No changes in this release.

## 0.4.13

No changes in this release.

## 0.4.12

No changes in this release.

## 0.4.11

No changes in this release.

## 0.4.10

No changes in this release.

## 0.4.9

No changes in this release.

## 0.4.8

No changes in this release.

## 0.4.7

No changes in this release.

## 0.4.6

No changes in this release.

## 0.4.5

### Patch Changes

- 8e42ddb: The admin console is called Admin, not Studio, in every word a person reads: the user menu, "Go to Admin", paths such as "Admin → Settings → AI", the server's and the CLI's messages, the docs and the skills. Each language uses its own word: Verwaltung, Administration, Administrace, 管理后台, 管理後台, لوحة الإدارة. Addresses (`/studio/…`) and code names do not change.

## 0.4.4

No changes in this release.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.4.0-rc.20

No changes in this release.

## 0.4.0-rc.19

No changes in this release.

## 0.4.0-rc.18

No changes in this release.

## 0.4.0-rc.17

No changes in this release.

## 0.4.0-rc.16

No changes in this release.

## 0.4.0-rc.15

No changes in this release.

## 0.4.0-rc.14

No changes in this release.

## 0.4.0-rc.13

No changes in this release.

## 0.4.0-rc.12

No changes in this release.

## 0.4.0-rc.11

No changes in this release.

## 0.4.0-rc.10

No changes in this release.

## 0.4.0-rc.9

No changes in this release.

## 0.4.0-rc.8

No changes in this release.

## 0.4.0-rc.7

No changes in this release.

## 0.4.0-rc.6

No changes in this release.

## 0.4.0-rc.5

No changes in this release.

## 0.4.0-rc.4

No changes in this release.

## 0.4.0-rc.3

No changes in this release.

## 0.4.0-rc.2

No changes in this release.

## 0.4.0-rc.1

No changes in this release.

## 0.4.0-rc.0

No changes in this release.

## 0.3.99

No changes in this release.

## 0.3.98

No changes in this release.

## 0.3.97

No changes in this release.

## 0.3.96

No changes in this release.

## 0.3.95

No changes in this release.

## 0.3.94

No changes in this release.

## 0.3.93

### Patch Changes

- 3078b20: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).

## 0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- 8db33fc: **Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).

## 0.3.92

### Patch Changes

- 83dc64d: **A customer accepting an order under the legal texts it already holds is now stamped as accepted.** A quote staff made takes the newest texts with no acceptance time; when the customer then accepts it and the texts have not changed, their change names that same version. It used to be dropped as a repeat, so `terms_accepted_at` stayed empty for the most common acceptance. The first such change by the customer now stamps it (not assumed); the version is kept, and a time already stamped never moves.
- cc14ddf: **The EU switch can start at no, the cancellation link column is named, and a mail can carry no withdrawal parts at all.** `euSettingsColumns(columns, { default: false })` makes the owner's switch not nullable with a default of no, so the EU parts stay off until the owner says yes (Client Portal and Sales CRM patched this by hand). `receiptLinkColumn()` carries the kit's own "Cancellation" label in the eight languages. `legalEmailParts(source, locale, { withdrawal: "none" })` gives only the terms, for a contract the right of withdrawal does not cover at all, such as a medical treatment.
- 7fe6627: **A skin's text reads right in a right-to-left page, the contract button can be pinned under a built-in look, and the page checks run in a browser.** A prop's text drawn by a skin is isolated (`<bdi>`), and a value with no letter (a phone number) runs left to right, so `+44 20 7946 0142` no longer reads backwards in an Arabic page. `contractButtonCss(important, scope)` puts the contract button's pinned rules under an app's own selector, for an app with built-in themes and no skin package. A list slot whose elements don't match a reusable slot's item now says which field is missing. New in `/testing`: `sameFace(a, b)`, two `font-family` values compared as lists. New entry `/testing/dom`: the page checks with no Node module, and `testing/dom.iife.js`, one file a Playwright page adds.

## 0.3.91

### Patch Changes

- a0508b7: **An app may declare 64 e-mail templates (32 before), and a public entry may show six pictures (four before).** An app with many reminders no longer merges two templates to fit, and a settings row can serve its logo beside four photos. An older server refuses a manifest past its own cap, so an app that uses the room asks for 0.3.91.
- a0508b7: **A staff screen's row can be offered to one of the app's roles, or to whoever may write one column.** A staff side's `nav.json` row may now name in `requires` one of the roles its manifest declares (`role:@manager`), offered to whoever holds that role on that install and to Super Admin, or a write of one column (`column:@settings.theme:update`, or `:create`), offered to whoever holds the table right with that column among what their role may write: a role whose `limits` name `writable` (`creatable`) without it does not hold it. So an app can keep its Skin row from a box office that holds the same table rights as a manager. A role, table or column the install does not have offers the row to nobody. A server of 0.3.89 or 0.3.90 offers such a row to nobody, so an app naming one asks for 0.3.91.
- a0508b7: **The customer surface's gate, written once, and who a session is signed in as.** `@adminiumjs/public-client/gate` carries what each app wrote in its own `gate.ts`: the served surface (`surfaceOf`), the served config with its closed answer (`readSurfaceConfig`), the gate as a small store every surface refusal moves (`createGate`, the client's new `onSurfaceRefused` option, `listenForSurface` for a page's own fetches), the screen drawn (`drawnView`, `OPEN_PAST_GATE`) and the safe leave to another surface (`leaveForHome`). Apps that keep their own `gate.ts` keep working. `GET /public/session`, a sign-in door, answers the session held (its level, its surface and the address it proved), so a page on a surface for invited customers can say who is signed in; the client asks it with `signedInAs()`.
- a0508b7: **An in-site page is served with its own head, a gated surface names no pages, and a skin refused for an old app says what to do.** For an app whose skin contract names `pages.prefix`, a live Landing page's own address in the shop is served with the page's title, description and a canonical link to its `/x/pages/` address, so a link preview or a crawler reads the page, not the site. A customer surface open only to signed-in or invited customers, or switched off, leaves `pages` out of its config and answers its `_pages/` reads with 404, so a stranger can't read its page list (members don't see Landing pages there either: those reads can't tell a member from a stranger). Attaching a skin to an app whose build takes none now reads "Event Ticketing 0.2.7 takes no skin: update the app first."
- a0508b7: **A box's own corner token, a page head hook, hosts read when drawn, and which theme's accent the owner moved.** `--radius-block` is the corner of a box that is no control: a skin may set it, and where it doesn't the kit writes `min(var(--radius-control), 14px)`, so pill controls never round a box into an ellipse; `SHAPE_RADII` sets it per shape. `usePageHead(page, siteName)` sets the tab's title and description while a page is drawn and puts them back after. `createSkinBoot` takes `hosts` as a function too, read when a screen is drawn, so an app whose nav host names the skin's pages has no import cycle. `holdOwnerTheme` says per theme whether the accent in `accentPair` is the owner's (`moved`). The skins guide now says when to hand a host as `HOST_OFF` and that `--shadow-color` is held to 60% even where every shadow is `none`.
- 49f2304: **An app's staff side can list its own Landing pages, drafts included, and open one in the editor.** `GET /api/v1/apps/<key>/landing-pages` (the side module's `staff.landingPages()`) answers, to anybody who may open that copy's staff screens, every page of each Landing pages add-on attached to that copy on its database: its add-on, key, name, address, state (draft, live, off), language and when it was changed and published, never its content. Each page and each add-on carries `href`, the dashboard path of the Landing pages editor on it (`/add-ons/pages/pages/page/<key>`), or null for a reader who could not open it there. A reader held to some pages, or a pages table kept private or read-logged, is told of none. An older server has no such route.

## 0.3.90

### Patch Changes

- d5d8675: **A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the server's logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.

## 0.3.89

### Patch Changes

- acdc867: **A customer's change can be accepted under newer legal texts.** A table that records the legal texts an order or a booking was placed under took a version only when the row was made. Now a customer's own change, through a public door, may name a newer version: a change of dates that makes a new duty to pay is then recorded under the texts the page showed, taken as on a create (the newest, or the one it replaced for two hours) and stamped with the moment again. A version older than the one the row keeps is still refused (`409 LEGAL_VERSION_FIXED`), staff, rules and imports still never change it, and naming the same version again changes nothing.
- 78fbf64: **An app can say what its legal texts still need, in Adminium's own words.** `legalNeedLines(needs, locale)` turns the needs Adminium reads out for an install into a heading, a line per missing text (legal notice, privacy notice, terms, withdrawal information), one when no business is named and one when earlier texts were not copied yet, and "Write them in Adminium: Studio › Legal texts.", in all eight languages: the words of Adminium's own Studio card, so an app's desk and Studio agree. `null` when nothing is needed.
- ceeebf5: **The contract button's corners no longer clip its icon, and a wrong soft-fill share is refused.** What is inside the contract button (its lock icon, its words) takes no corners and no fill of its own, with or without a skin, so the button's rounded corners never cut into the icon. `holdOwnerTheme`'s `accentSoft` is a fraction per theme (0.1 is 10%); a value outside 0–1, such as a percent, now throws a `RangeError` instead of quietly pushing the accent to black or white. The docs say to give a look's own `--accent-2` among its tokens.
- fbf75c8: **An app's staff screen can be offered only to the roles that use it.** A row of a staff side's `nav.json` (and its `surface.json`) may name the right it needs, `requires`: one of the app's own table rights (`table:@settings:update`) or `app:@:staff`. The sidebar, the search and the app's own entry then offer the row only to someone who holds that right on that install; a row naming a right no install can grant is offered to nobody. The screen still opens by its address. `adminium app build` refuses a `requires` it cannot read. A server before this ignores the field.

## 0.3.88

### Patch Changes

- 990c5e5: **The legal kit words "How your contract is made" from an app's own facts.** Before an online order the shop must tell the customer the technical steps to the contract, whether it keeps the contract text and whether the customer can reach it, how to correct an entry, the languages and its codes of conduct (§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). `contractSteps(kind, locale, facts)` gives that block for ordering goods, booking a service, buying a gift card or a pack and accepting a quote, in the eight languages, with the kind's own button words. The app passes only facts: its checkout's steps (or none for the kit's), whether the text is kept, whether the confirmation e-mail carries it, the page where the customer finds it, the shop's languages and the owner's codes of conduct. A fact left out is not said, and `missing` names it. The block comes as plain words, as the small Markdown's blocks and as Markdown text, so an app draws it like a legal text.

## 0.3.87

### Patch Changes

- 65f3972: **An app update can make a column optional again.** When a new version of an app lets a column of its own table be empty that the version before required (often asked for only on a condition, `requiredWhen`), the update now makes the column nullable in your database before it writes the new rules, and the update's review lists it as "may be left empty again". It changes no value and loses nothing; an update never makes a column required. Before, such an update stopped with "is never empty already" (the Online Shop's optional order email, updating from 0.2.27 or earlier), and running it again failed the same way: run it again now and it finishes.
- 3d3a602: **A shop outside the EU is no longer told it lacks EU-only legal texts.** The legal kit's EU switch (`eu_on`) is 1 while the EU parts show and empty while they do not, and Adminium read that empty value as "not said", so it counted the terms and withdrawal information as needed for a business with a country outside the EU. An empty value of a column Adminium works out itself (a formula, like `eu_on`) now reads as "off"; an empty yes/no the owner fills in still reads as "not said". No country set still shows the EU parts. The legal kit adds `euLegalSwitch()` for the manifest's `legal.eu` and `EU_SWITCH_FLOOR` (0.3.87).
- 71f5419: **An app's earlier legal texts are copied after its starting rows.** An update that brings a table of legal-text versions together with its first rows now copies them into Adminium: the copy used to run before the rows were written, found the table empty, and was never tried again. A copy that finds nothing now runs again on the next update, as long as the install has no version of its texts in Adminium yet.
- 50e9293: **The legal kit's e-mail parts can go only to an order with a version.** `legalEmailParts(source, locale, { onlyVersioned: true })` (and `legalEmailIntro`) send every block only to an order placed under a version of the legal texts, so an order taken before the shop kept its texts with Adminium gets none of them instead of a withdrawal heading over "not written yet". `versionSource()` now names that variable (`order.legal.version` for `versionSource('order.legal')`); a string names another one. Apps no longer edit the blocks by hand.
- 0fb19b3: **The public client reads an install's legal texts and knows their refusals.** `client.legal()` reads the newest published version and `client.legal({ version })` one by its number; `config().legal` is typed. An order refused because the legal texts changed while the page was open now arrives as `LEGAL_VERSION_MOVED` (with `error.legalVersionMoved.latest`, the newest number) and a change of an order's version as `LEGAL_VERSION_FIXED`; before, both arrived as `PUBLIC_UPSTREAM_UNAVAILABLE`, which reads as "try again later". The review refusals `PUBLIC_REVIEW_DONE` and `PUBLIC_REVIEW_NOT_YET` are known too.
- 0caebe5: **The contract button keeps keyboard and screen-reader users in place.** `ContractButton` is never natively disabled any more: while a press runs (`busy`) it keeps focus, says it is busy and takes no second press, and focus is still on it when the press fails; while it can't be pressed (`unavailable`, or `disabled`) it stays in the tab order, is announced as unavailable with the app's reason (`reasonId`) as its description, and sends no form. An optional decorative `icon` goes before its words, hidden from screen readers and pinned like the rest of the button.
- 0caebe5: **A rules screen keeps the app's own font under a skin.** An app that sets its font once on an outer wrapper had its rules screens (pay, accept, a legal text) drawn in the skin's font wherever the text named no font of its own. With a skin on, the kit now sets the app's text face on the rules screen's main content itself; an app's own rule there still wins. The guide also says where the container a contract names belongs: on an element of the app that holds the slots, never on one that holds its toasts or sheets.

## 0.3.86

### Patch Changes

- a9aa51d: **A staff side knows the person's language and light or dark look, and a screens-only sign-in lands on its screens.** The staff side's `surface-config.json` already carried the signed-in person's `locale` and `dir`; it now carries their `theme` too (`system`, `light` or `dark`, the server's when they chose none), so a staff side opened on its own, outside the dashboard, can follow it. The side SDK's staff session (`@adminiumjs/adminium/side`) gains `locale` (a BCP 47 tag such as `de-DE`), `dir` and `theme`, and `savePrefs({ locale?, theme? })`, which saves the person's own choice through `PATCH /api/v1/me/prefs` with the session's CSRF token and answers what is now in force; someone who opens only an app's screens may save their own. And someone whose every role opens only an app's screens, signing in with nowhere named to go, is now taken straight to their screens (or the app's own staff address) from the sign-in and the two-step page, instead of through a dashboard that only sent them on.
- 772990b: **Legal texts kept by Adminium, per app install.** An app's legal notice, privacy notice, terms and withdrawal information can now live in Adminium instead of in each app's own settings. Each install of an app keeps its own texts, so a server that runs one shop per database gives every shop its own legal notice and its own business details. Beside them the server keeps a set of its own for the legal notice and the privacy notice, which an install uses only when its owner switches "use this server's text" on; terms and withdrawal information are always the install's own. A new install starts with no texts: it never shows another business's legal notice.
  
  Texts are written as drafts and published as numbered versions. One number covers every text of an install ("Publish as version 4"), numbers never skip, and a published version is never changed or deleted, so an order can name the exact terms it was placed under. When the server publishes a new legal notice, every install that uses it gets its next version at the same moment. Uninstalling an app keeps its versions (they are no longer shown anywhere), and an archive carries them.
  
  Each install also has a business identity: name, address, e-mail, phone, the person responsible, VAT ID, register and, for regulated trades, the title, chamber, awarding state and where the rules can be read. While the owner has not written one, the business name and address the app's own settings hold are used, read live; never another install's.
  
  For app makers, a new manifest block `legal` (read from Adminium 0.3.86) names the texts an app shows, which of them are needed only while it sells to consumers in the EU, the setting that says so, and the settings columns that hold the business name, address and e-mail. An app that carries it has its texts readable through the new public read `GET /public/legal` (and `GET /public/legal/versions/:number`) on every customer surface, including one that is switched off or open to signed-in customers only. A new role grant `legal:@:edit` lets an app's own role (a shop owner) write and publish its own install's texts and business, and nobody else's; the server's own set needs the privacy permission. Updating an app to a version that gives a role this grant asks first.
  
  Staff routes under `/api/v1/legal` serve the overview of every install and kind, drafts, publishing, history, the "use the server's text" switch, the business identity, and one answer for "which needed texts are still empty". The pay page and the payment e-mails of an install's records now name that install's own business; a partner's shop on a shared server never borrows the server's name. Order e-mails use the business name written in Studio before the app's own settings name. An install's own pages (`/pages/`) may show once the install has its own published privacy notice and business name, even while the server's privacy notice is not set. Meta wave `0161_legal_texts` adds the tables.
  
  **An order keeps the legal texts it was placed under.** A new column rule `legalVersion` (with optional `acceptedAt` and `assumed` columns) lets an app record, on an order or a booking, which version of its install's texts the customer was shown. The customer's page sends the version number it showed; Adminium keeps that version's id, and only for the install's newest version or the one it replaced less than two hours ago, so a tab left open through a publish still works and an old or another shop's version is refused (`409 LEGAL_VERSION_MOVED`, with the newest number). An order sent without a version (a page opened before the update) takes the newest one and is marked as assumed; this release accepts such orders, and a later one will refuse them. Orders made by staff, rules or imports take the newest version without an acceptance time. The version is written once and never changed.
  
  **Each install says what it takes.** `surface-config.json` and `/public/config` now carry `legal: {scope, version, legalVersion}` for an app that keeps its texts with Adminium. On a server that runs one app for several businesses, one customer build serves every install, so a build sends the order's version only where its own install's config says it takes one: an install not updated yet keeps taking orders as before. Update every copy of an app back to back.
  
  **Order e-mails print the accepted texts.** Templates can read `{{order.legal.terms}}`, `.privacy`, `.withdrawal_info`, `.legal_notice`, `.version` and `.accepted_at` for any row with a `legalVersion` column: always the version the order was placed under, never one published later. An order without a version prints nothing there; an order whose version this install does not hold prints a line saying the business keeps the texts and sends a copy on request. Mails of an app with a `legal` block also read `{{legal.<kind>}}`, `{{legal.version}}` and `{{legal.business.name|address|email|phone}}`.
  
  **Edited e-mails keep their legal lines.** A template's new `mustCarry` names blocks every copy must carry. When an operator's edited copy drops one, or changes what it reads, the app's own block is added at the end of the sent mail, in the copy's language. The stored copy is left as the operator wrote it.
  
  **Earlier legal texts are copied in once.** `legal.import` names where an earlier version of an app kept its texts: columns of its settings row, which become version 1, or a table of numbered versions, copied with the same numbers, dates and publishers so old orders keep their record. An optional `identity` copies the business name, address and e-mail from columns the earlier version kept, while Studio has none. The copy runs on the install or update that brings it, once per install (a marker remembers it), skips empty texts, can be run again without making anything twice, and never stops an update: a failure is logged, remembered and tried again on the next update. If the owner already published texts in Studio, the old texts become drafts instead, and a draft the owner is writing is kept.
  
  **A daily cap on a message.** An outbox producer's new `dailyCap` limits how many messages of that kind one install sends per day (on the venue's clock), for messages anyone can trigger by typing an address, such as a withdrawal receipt. Past the cap the message is still recorded, held with "Not sent: the daily limit for this message is reached", and goes once staff release it. The visitor's answer is the same either way.

## 0.3.86-rc.0

### Patch Changes

- 772990b: **Legal texts kept by Adminium, per app install.** An app's legal notice, privacy notice, terms and withdrawal information can now live in Adminium instead of in each app's own settings. Each install of an app keeps its own texts, so a server that runs one shop per database gives every shop its own legal notice and its own business details. Beside them the server keeps a set of its own for the legal notice and the privacy notice, which an install uses only when its owner switches "use this server's text" on; terms and withdrawal information are always the install's own. A new install starts with no texts: it never shows another business's legal notice.
  
  Texts are written as drafts and published as numbered versions. One number covers every text of an install ("Publish as version 4"), numbers never skip, and a published version is never changed or deleted, so an order can name the exact terms it was placed under. When the server publishes a new legal notice, every install that uses it gets its next version at the same moment. Uninstalling an app keeps its versions (they are no longer shown anywhere), and an archive carries them.
  
  Each install also has a business identity: name, address, e-mail, phone, the person responsible, VAT ID, register and, for regulated trades, the title, chamber, awarding state and where the rules can be read. While the owner has not written one, the business name and address the app's own settings hold are used, read live; never another install's.
  
  For app makers, a new manifest block `legal` (read from Adminium 0.3.86) names the texts an app shows, which of them are needed only while it sells to consumers in the EU, the setting that says so, and the settings columns that hold the business name, address and e-mail. An app that carries it has its texts readable through the new public read `GET /public/legal` (and `GET /public/legal/versions/:number`) on every customer surface, including one that is switched off or open to signed-in customers only. A new role grant `legal:@:edit` lets an app's own role (a shop owner) write and publish its own install's texts and business, and nobody else's; the server's own set needs the privacy permission. Updating an app to a version that gives a role this grant asks first.
  
  Staff routes under `/api/v1/legal` serve the overview of every install and kind, drafts, publishing, history, the "use the server's text" switch, the business identity, and one answer for "which needed texts are still empty". The pay page and the payment e-mails of an install's records now name that install's own business; a partner's shop on a shared server never borrows the server's name. Order e-mails use the business name written in Studio before the app's own settings name. An install's own pages (`/pages/`) may show once the install has its own published privacy notice and business name, even while the server's privacy notice is not set. Meta wave `0161_legal_texts` adds the tables.
  
  **An order keeps the legal texts it was placed under.** A new column rule `legalVersion` (with optional `acceptedAt` and `assumed` columns) lets an app record, on an order or a booking, which version of its install's texts the customer was shown. The customer's page sends the version number it showed; Adminium keeps that version's id, and only for the install's newest version or the one it replaced less than two hours ago, so a tab left open through a publish still works and an old or another shop's version is refused (`409 LEGAL_VERSION_MOVED`, with the newest number). An order sent without a version (a page opened before the update) takes the newest one and is marked as assumed; this release accepts such orders, and a later one will refuse them. Orders made by staff, rules or imports take the newest version without an acceptance time. The version is written once and never changed.
  
  **Each install says what it takes.** `surface-config.json` and `/public/config` now carry `legal: {scope, version, legalVersion}` for an app that keeps its texts with Adminium. On a server that runs one app for several businesses, one customer build serves every install, so a build sends the order's version only where its own install's config says it takes one: an install not updated yet keeps taking orders as before. Update every copy of an app back to back.
  
  **Order e-mails print the accepted texts.** Templates can read `{{order.legal.terms}}`, `.privacy`, `.withdrawal_info`, `.legal_notice`, `.version` and `.accepted_at` for any row with a `legalVersion` column: always the version the order was placed under, never one published later. An order without a version prints nothing there; an order whose version this install does not hold prints a line saying the business keeps the texts and sends a copy on request. Mails of an app with a `legal` block also read `{{legal.<kind>}}`, `{{legal.version}}` and `{{legal.business.name|address|email|phone}}`.
  
  **Edited e-mails keep their legal lines.** A template's new `mustCarry` names blocks every copy must carry. When an operator's edited copy drops one, or changes what it reads, the app's own block is added at the end of the sent mail, in the copy's language. The stored copy is left as the operator wrote it.
  
  **Earlier legal texts are copied in once.** `legal.import` names where an earlier version of an app kept its texts: columns of its settings row, which become version 1, or a table of numbered versions, copied with the same numbers, dates and publishers so old orders keep their record. An optional `identity` copies the business name, address and e-mail from columns the earlier version kept, while Studio has none. The copy runs on the install or update that brings it, once per install (a marker remembers it), skips empty texts, can be run again without making anything twice, and never stops an update: a failure is logged, remembered and tried again on the next update. If the owner already published texts in Studio, the old texts become drafts instead, and a draft the owner is writing is kept.
  
  **A daily cap on a message.** An outbox producer's new `dailyCap` limits how many messages of that kind one install sends per day (on the venue's clock), for messages anyone can trigger by typing an address, such as a withdrawal receipt. Past the cap the message is still recorded, held with "Not sent: the daily limit for this message is reached", and goes once staff release it. The visitor's answer is the same either way.

## 0.3.85

## 0.3.84

## 0.3.83

### Patch Changes

- 9fd829a: **A confirmation mail goes only while the page its button opens can open.** The pages a confirmation mail links to (a public tick held for its click, `/m/s/`; a marketing text yes, `/m/t/`; a form's sign-up, `/m/c/`) open only while the server is reachable from outside: network features on, not the desktop app, and a public address that is `https` and not `localhost`, a loopback, private or `.local` address. The mails were sent on a looser rule (any public address and a mail server), so a server with an `http://` or loopback public address, or network features off, mailed a link that said "This page isn't available", and the yes waited for a click nobody could give. Every confirmation mail now asks the mail door's own rule first. A held tick that cannot be mailed is dropped as before for a server with no mail server: nothing is logged, its column stays off, nothing is mailed later, and the person can tick again once the page opens (the job's outcome is `not-reachable`, with a warning in the server log). A staff request to confirm marketing texts answers `not-reachable` (`POST /sms/marketing/consent/confirm-request`), and the console says why. A form's sign-up was never affected: the form itself is served on the same facts, so it is shut whenever the confirm page would be. The app install check's `NO_EMAIL_CONFIRM` now reads the same rule and says why in a new `reason` (`no-mail-server`, `not-set`, `not-https`, `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`), and Studio words each one.

- 1fd528d: **A closed customer surface can take a cancellation, and a sign-in link opened on the wrong address is no longer spent.** On a customer surface that is switched off (or whose host names a surface that is gone), an app that keeps entries open on every surface (`everySurface`) now gets two more answers there. `GET /public/config` answers with only those entries, the shop's zone and currency, and no sign-in or documents, so the closed page can draw its legal pages. Every config now also marks such an entry `everySurface: true` (the reply used to drop the mark). `GET /public/challenge?purpose=write` answers when one of those entries asks for the human check ("Cancel a contract"), and the proof it hands out is marked, inside its signature, so it is spent only on an entry kept open everywhere; any other purpose is still refused with `SURFACE_CLOSED`. The write check a signed-in or invited-only surface gives a visitor it keeps out is marked the same way. A shop that keeps nothing open everywhere answers neither, as before. `POST /public/claim/link/verify` with a link for another surface of the same install, opened on this surface's address, no longer spends the link or opens a session that would not work there: it answers `409 SURFACE_ELSEWHERE` with `params.home` (the link's surface's address) and `params.surface`, so the page takes the same link to `<home>/c#<token>`. The code from the same e-mail, typed on the wrong surface's address, is handled the same way: the right code is not used up and opens no session, and the same `409 SURFACE_ELSEWHERE` sends the page to `home` to type it there. Both are decided on the link alone, before its person is read, so a decoy's link or code answers exactly as a real one does; a surface with no address to send anyone to opens the link or code where it is used, as before. `@adminium/public-client` now knows `SURFACE_CLOSED`, `SURFACE_SIGN_IN_REQUIRED`, `SURFACE_NOT_MEMBER`, `SURFACE_ELSEWHERE` and `SURFACE_INVITE_REFUSED`, which it used to report as `PUBLIC_UPSTREAM_UNAVAILABLE`, each with its status and `params.surface`. `openLink` now answers `{ surface, home }` on success instead of `true` (still `false` for a used link, so `if (!opened)` keeps working; a check for `=== true` must change), and throws `SURFACE_ELSEWHERE` with `error.elsewhere` holding `{ surface, home }`; `verifyLinkCode` throws the same.

- 59601f8: **Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
- fda3413: **Uploads the server's operator checks before they are served.** With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default, so an ordinary server is unchanged), a package uploaded by hand is held until the operator passes its bytes on the operator endpoint (`GET /api/v1/operator/packages`, `POST …/packages/<id>/verdict` naming the package's `sha512`). A held version cannot be installed or updated to, so the version that is live stays live; an installed package with no verdict (restored from an archive, put back after a redeploy, installed before the switch) is not drawn for visitors, and its dashboard code reaches only the installation's admins. Each held package is told to the operator in a signed `package.uploaded` event, and a held skin can be looked at through a one-use preview ticket on `ADMINIUM_PREVIEW_ORIGIN` only. Under trial mode and the hosted profile, uploads without server code are allowed while the switch is on; a package with a part that would run on the server is refused with `SERVER_CODE_NOT_ALLOWED`, and uploads are capped per day (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default, `UPLOAD_LIMIT_REACHED`). An installed add-on whose bytes are the release the catalogue publishes is never held (a catalogue add-on installed before downloads recorded their hash), and a kept copy of passed bytes is passed with them, so a redeploy that puts a package back from its copy serves it at once. Studio says on an installed add-on that it is held, and tells the admin of an upload the operator refused, with the operator's words. The public content the operator reads lists the skin packages attached to customer sides with their files. Verdicts are never archived.
- 3a89173: **A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the business is in the EU or the EEA: by the shop country set on the pay page, else by the database's time zone, else always. A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and a person's ticks (waiting or confirmed, with the address and browser of the tick and of the click) are listed in their data download, counted in the erasure preview and deleted by the erasure. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0155).
- d4bd5c0: **An app update can retire a column and turn its values into links.** A table of an app may list `retired` columns: ones the app no longer declares and the database still keeps. The update that first retires one makes it optional (Postgres drops NOT NULL, MySQL modifies the column, SQLite rebuilds the table), so new rows are no longer refused for leaving it out. With a `link`, it also writes the declared rows into the linked table while that table is empty, named in the language of the person who runs the update, and links each existing row to the row whose key column holds its old value. A value that names no row is left unlinked; a link already set is never moved; running the update again writes and links nothing twice; a fresh install never runs the step. The manifest check refuses a column the table still declares, a link that is not a nullable link of the table, a key column that may find two rows, rows that do not carry their key, and `retired` on an add-on.

## 0.3.82

## 0.3.81

### Patch Changes

- 012fd52: **HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.

## 0.3.80

## 0.3.79

### Patch Changes

- 0f7049b: Building from a site template, from a walk on a real model:
  
  - A page and its stylesheet attached one by one are one template with one plan. Before, the stylesheet got an empty plan card of its own ("From style: 0 tables, 0 forms…"), and building it replaced the plan already approved, so the check before going live called things on that plan "not on the plan you approved". A stylesheet attached by itself is now brought in with no plan at all, beside whatever the side already has.
  - Every plan a person approves for an app is kept. A second template's plan no longer takes away what the first approved, and an empty plan never takes the place of one with something on it.
  - The plan lists only what the template has. Each thing it reports says where the template has it, and the server looks: a card payment or a search the template never had is refused. The model is also told which of the usual things the server did not find.
  - Rows the template shows are called the template's own, also where no repeated block was found for them (the reviews of a slider), not "made up".
  - A row's `id` goes with the columns a plan approves for reading, so a product page that links by id is no longer asked for as "beyond the plan".
  - "Check this before it goes live" says what more a role could do: each table with the actions, the pages, a change of its limits. Before it said only "could do more than before".
  - A refused step whose reason is a list shows the list's first lines. Before it showed only the heading ("The plan does not read:").
  - An app made from a template is named after the business its pages name. When the name the model picks has nothing to do with the pages' titles or the person's words, it is handed the titles once before a name is taken.
  - New checks, said to the model before a person meets them: `client.create` on a table whose public entry asks for rows below it (an order and its lines) is told to use `client.createTree`; `event.currentTarget` read after an `await` (or in a callback that runs later) is told to keep the element first; a field with no label and a link that holds only a picture with no `alt` are told to name it.
  - A basket's total says what it takes in: the build instructions and the template guide now say a total is the sum of its lines, with delivery, tax or a discount as its own figure.
  - Radio groups choose on an arrow key also when the key is pressed and released at once (a switch device, remote desktop or automation). Before, the focus moved and nothing was chosen.
  - The sample-data guide says a sample row agrees with itself (no price beside "price on request").
  - From a template, the plan comes before the app. In a new app, a model that starts writing tables, access and sample rows, or adds the side, before it has proposed the plan is told to propose it first (said in one reply, never a wall).
  - A template's checkout is planned as an order with its lines, and a plan may not let a customer's page send a price or a total.
  - A person who asks for no sample rows gets none: the rule for a first preview and the end-of-turn reminder both give way to their words.
  - Rewriting the sample file tells the model the rows already added stay as they are, so it does not say the page changed.
  - A zip refused for a file name in an old encoding names the file and says to rename it (on Windows, zipping again gives the same zip).
  - The steps of a template build are said as what they are: reading the template, the plan approved or sent back, then building. Before, each read "Built N screens". A side that was not added no longer reads "Added screens".
  - "Check this before it goes live" now sees what strangers may write to the rows below an entry's own (an order's lines). A manifest names them by their table, and they were read only as a list, so widening what a create writes to its lines was never asked.
  - The manifest check refuses a row's key among what a public entry lets a browser write. Before, the check passed it and the apply stopped part way ("is the primary key and cannot be writable").
  - The template finder sees a slider of reviews as a repeated block: who said a quote (`<cite>`) is a field of its own, so the plan can count the reviews as rows from the template.
  - An app made from a template takes the business's own name: a name that only shares a word with it ("Fernhill Pottery" for "Fernhill Ceramics") is handed the page titles once, as an unrelated name is.
  - Small wording for the model: a basket kept in the browser works and is not "not available"; a build names tables and columns as its plan does; rows keep the template's order on the page; the reminder about an empty first page leaves it empty when the person asked for no sample rows, in any language.
  - An app stored before this release with a public entry the check now refuses (one that adds rows and leaves a browser nothing to set, or one that lets a browser write a row's key) is still read by what reads it: its forms, the record of a consent box, an add-on's settling. The entry is left out, as no endpoint was ever made for it, and the app's next apply says what to fix.
  - A radio group inside a form reports an arrow-key choice once. The said-once note about a template's checkout is said per app, not once for every app built from the same template. Only the person's own words count as theirs for an app's name and for "no sample rows": the server's notes about an attached file do not, and "I have no sample data, make some up" asks for rows.

## 0.3.78

## 0.3.77

## 0.3.76

## 0.3.75

## 0.3.74

## 0.3.73

## 0.3.72

## 0.3.71

## 0.3.70

## 0.3.69

## 0.3.68

## 0.3.67

## 0.3.66

## 0.3.65

## 0.3.64

## 0.3.63

## 0.3.62

## 0.3.61

## 0.3.60

### Patch Changes

- 8a64589: An app's payable may now say how it keeps refunds (`refunds`). The column model (the default) writes the refunded total onto the payment row, as before. The rows model (`{ "model": "rows", "table", "payment", "amount", "when", "providerRef", "state", "openIn", "auto" }`) is for an app that keeps a refund as a row of its own refund table: its staff write the row as they always did, a row that sends money back (`when`) may be made only by someone who may refund (`PAYMENT_REFUND_NOT_ALLOWED` otherwise, before the write commits), and Adminium then sends the money back for that row, once, with the amount read once, and stamps the row with the provider's reference and where the refund stands (`asked`, `pending`, `done`, `not-sent`); it never writes an amount into the app's formulas. A refund that cannot be sent is stamped `not-sent` and kept for a person in Activity, and a sweep picks up a row nothing asked for. Refunds asked from Activity for such a payment are refused (`IN_APP`) and say to refund it in the app. Money given back with no row of the app's (a refund made in the provider's dashboard, a lost dispute) is written to the payment row's `refundedElsewhere` column. A refund of money already taken now reaches its record even after the app was switched off. Meta migration 0091 adds `refunds.app_connection`, `app_table` and `app_row_key`.
- 8a64589: Payments an app's own screens start are now guarded against card testing. A public start gets a pay link of its own, current beside the link the shop sent and never in its place, so a card tester's declines lock only theirs; once its five declines lock it, starting again gives no fresh link. Public checkouts have their own hourly budget (600), apart from the shop's links. Each payment started from an app's screens (`payments/start`, or a create that answers a pay link) is counted too: 30 an hour from one address and 600 for the install, after which `start` answers `429 PUBLIC_RATE_LIMITED` and a create answers no `payUrl`. A public checkout keeps a keyed hash of the address it started from (an IPv6 address by its /64), never the address, forgotten after three hours: an address with five declined cards over the last hour or two gets no new public checkout, and declines from ten different addresses pause every public start for an hour. While paused, the apps read as not taking payments online, links the shop sends keep working, the payment managers are told once (`payments.card-testing`), and Studio → Payments says so with **Resume now** (`GET /api/v1/payments/public-starts`, `POST /api/v1/payments/public-starts/resume`); a resume counts the addresses afresh. Meta migration 0090 adds `payment_links.audience` and `payment_attempts.start_address`. The payments guide gains a Card testing section, with a Stripe Radar velocity rule to turn on.

## 0.3.59

## 0.3.58

## 0.3.57

## 0.3.56

## 0.3.55

## 0.3.54

## 0.3.53

## 0.3.52

### Patch Changes

- d163620: `/api/v1/readyz` answers 503 with `checks.packages: "seeding"` until the boot has put the apps and add-ons that come with Adminium in its store, and an app's install check waits for them too: a script that installed an app a few seconds after a first boot was checked against a store still filling, and the install was then refused with "The database changed since this install was checked". When only the app's add-ons moved between the check and the install, the refusal now says so (`details.changed: "add-ons"`) instead of blaming the database. The check's checksum now carries those two parts, so an install checked on an earlier release and sent to this one is refused as a changed database: check it again after the update.
- 38b3cdc: The app check holds an app's floor at Adminium 0.3.51 when its sample ships files that release was the first to add: files in its rows for an add-on (their own `assets`, or a row naming one), and an SVG or a model given to a column of product assets. An app declaring an older floor installed there, and its sample section could not be added.

## 0.3.51

### Patch Changes

- 73c6577: An app's sample rows for an add-on can ship their own files (`assets` and `{"@asset": …}`, as the app's own sample file does), including 3D models (`.glb`, `.stl`, `.3mf`) and SVG pieces for a column of one product asset that takes their kind; the files are checked against their sha256 and leave with the rows. Each is held to what an upload of it is held to: an SVG is cleaned (one the cleaner refuses refuses the sample), a model is read whole and refused when it is not the kind its name says, and both keep to the public cap of their kind; `adminium app check` says the same.

## 0.3.50

### Patch Changes

- 856332f: A test server can widen every request limit with `ADMINIUM_RATE_LIMIT_SCALE` (a whole number from 1 to 1000): the API's per-person and per-address budgets and the public API's are multiplied by it, so a browser suite that drives one server as a few people no longer spends most of its time waiting for a person's minute to end. Unset, nothing changes. It is ignored when `NODE_ENV` is `production`, and the boot log says whether it applied.

## 0.3.49

### Patch Changes

- c68b49c: An app saved from your own database keeps its columns' own names, such as `orderDate`, `Order Total` or `driver-name`. The new server creates them under the same names, and pages, views, roles' column limits, rules, public access and rows all name them the same way. A name the file cannot hold, such as one with a dot, is a question in Check. Apps from adminium.dev and add-ons keep snake_case names. Installing such a file needs Adminium 0.3.49 or newer.
- c68b49c: Installing an app file someone saved shows a fuller review: where and when it was made, a check against the fingerprint shown when it was saved (a mismatch keeps Install off), Use the existing tables to install onto tables already there with no change to them, a choice for each page whose address is taken, the rules that send data out (they arrive switched off and empty), and the list of things to fill in after installing. That list stays on the app's page, ticked off as each is done, with Upload a newer version in place of Update. A file saved from the database you are installing onto, an older version, or a different app under the same key is refused in a plain sentence. An update that stops part way says where, and Finish the update completes it, even after a reload. The upload no longer asks for a fingerprint up front: paste it on the review instead.
- c68b49c: Save as app turns what you built on one database into an app file of your own. Start it from Hosted apps or from a connection's card: the quick save takes everything on the database in one press, and More choices lets you pick what goes in, which rows travel as starting or sample rows, and the app's name, key, version and icon. Before anything is written, Check lists what blocks saving (a secret of this server found in the file, named but never shown), what needs a choice, what the new owner fills in after installing, and what is only for your information. People, secrets and history never go in. The download shows the file's fingerprint, and Saved from here keeps every version you saved, with Download again and Save a newer version. `adminium app save` does the same from the command line. Saving needs the right to install apps, and rows, personal values, other people's files and the server's look each need their own right.
- c68b49c: Save workspace puts one app per database of a workspace into a single file, with one review of every app's choices and a fingerprint for the file and each app inside. Uploading it opens one review: choose a database for each app, create or add to a workspace (for people who manage connections), and unfold each app's own review. A newer app in the file updates every copy already installed. An app that is refused does not stop the others, and an install that stops part way waits on Hosted apps with Install the rest, even after a reload. `adminium workspace list` and `adminium workspace save` do the saving from the command line. A workspace file holds up to eight apps and 128 MB, and an older Adminium refuses it with the version it needs.
- c68b49c: Each workspace can have its own mail sender: a name, a From address, a reply-to and a postal address. Mail about a record (a rule's email, an app's outbox, a document, a campaign to a table's people, an invoice's pay link, a form or booking confirmation) goes from the sender of its database's workspace, and a database in several workspaces uses the first one. Marketing mail prints that sender's postal address, and is signed for its domain when the server holds that domain's key. Sign-in links, invitations and other system mail still go from the server's sender. A template can name who it always goes as with Send as. The From address must be one the server's mail settings can already send for, and the form lists which. The do-not-email list stays one for the whole server: someone who unsubscribes from one business hears from none.
- c68b49c: Workspaces group a server's databases, one per team or business, and the menu follows them. An administrator chooses one view for everyone: All in one menu, with a folding block per workspace, or One at a time, with a switcher at the top. Each tab keeps its own current workspace, a link to another business's page switches it, and databases in no workspace show under Other databases. Library pages such as automations, files, exports and the audit log follow the view, with a workspace filter and chips. Workspaces are managed on Data connections: create, rename, reorder and delete them, and choose each connection's workspaces. A server with no workspace looks exactly as before. A workspace organises the menu and is not a security wall: roles still decide who sees what, a database shared by two workspaces shows both to whoever reaches it, and server-wide rights reach every business.

## 0.3.48

## 0.3.47

## 0.3.46

## 0.3.45

## 0.3.44

## 0.3.43

## 0.3.42

## 0.3.41

## 0.3.40

## 0.3.39

### Patch Changes

- a2c7ed4: An erasure now reaches every copy of the person, not only the declared columns that link to them or hold their address. A copy row with no link back is found by their phone number too (a booking taken on the phone, with no address; a number written with a leading 0 or a country code is the same number), and loses that number alone, since a number may be shared (a household's). On a row theirs by a link or the address every copy of theirs goes (the name and the phone on a booking found by its address, an unlinked enquiry's name) along with every column marked personal when nobody else is on the row (a stay's note, an enquiry's message). Where a copy links to another person, only what is theirs by a link, the address or the number goes. Tables kept by law stay whole and "What stays" counts their rows there; "What goes" and the person's search and download count and show the rows found this way.
- 0cfeb5e: The Postgres guide has a "Supabase, step by step" section: the role, `BYPASSRLS`, and the session pooler string with the user written `adminium_rw.<project-ref>` (with the role name alone the login fails). It also says the direct connection is IPv6-only unless you buy Supabase's IPv4 add-on, and that an app on Lovable Cloud has no connection string. The `auth.users` grant is now marked as one that does nothing on hosted Supabase: the SQL editor says "Success" while Postgres skips it. The guide gives the query that shows what the role really has.
- 1b2e9e6: `npx @adminiumjs/adminium try` no longer stops at once asking for `ADMINIUM_SECRET`. With none set, it makes one for a new data folder and keeps it in `<data dir>/secret`, readable by you only, and says where. `adminium start` and the other commands read it back from the same folder, and `new --import` copies it into the project's `.env`. A secret in the environment always wins. A folder that already holds an instance never gets a new one, since that would leave its stored connection strings unreadable: `try` asks you to set the secret the instance was made with. The quickstart and the environment variables page say so.

## 0.3.38

### Patch Changes

- 564cb03: A PostgreSQL role that may not read a table no longer breaks the admin over it. Introspection leaves out every table the role may not read and every schema it may not use (Supabase's `auth` and `storage`, to a role of the app's own), names them in `schemas-unusable` and `tables-unreadable` warnings, and drops the keys that point at them, so no page is generated over a table whose every query would fail. A list or record whose looked-up column the database refuses now loads, with that column empty and marked, instead of failing whole. A read the database refuses answers `403 SOURCE_READ_REFUSED`, naming the schema or table, instead of saying the role may not change the table. The PostgreSQL guide has a new section on Row Level Security: why a Supabase or Lovable app's tables look empty to the recipes' roles, and how to give Adminium's role `BYPASSRLS` or a policy.

## 0.3.37

## 0.3.36

## 0.3.35

### Patch Changes

- 7fa7fec: An add-on's document can show a picture the row keeps, such as a drawn signature: a `picture` slot mapped to a file column of the document's own row is filled by Adminium with the file as a PNG or JPEG data URL and its size, only when the file is the row's own, a picture, within the column's size limit and read as the reader may read that row and column, and the add-on never reads the file store.
  An app's document of a kind its attached add-on does not draw yet no longer refuses the app's install or update: the document and its email attachment are left off, the install and update replies list it under `documents.waiting` (shown in the console), and it is made when the add-on is updated to a version that draws it.

## 0.3.34

## 0.3.33

## 0.3.32

## 0.3.31

## 0.3.30

## 0.3.29

## 0.3.28

## 0.3.27

## 0.3.26

## 0.3.25

## 0.3.24

## 0.3.23

## 0.3.22

## 0.3.21

## 0.3.20

## 0.3.19

## 0.3.18

## 0.3.18-rc.0

## 0.3.17

## 0.3.16

## 0.3.15

## 0.3.14

## 0.3.13

## 0.3.12

## 0.3.11

## 0.3.10

## 0.3.9

## 0.3.8

## 0.3.7

## 0.3.6

### Patch Changes

- 67ff162: An app's email can now wait for a feature and a setting at once: `gate: { feature, setting: { table, column } }` queues the message only while the feature is on (its add-ons attached) and that switch of the app's settings row is on. A restaurant's receipt is queued only while Invoices & Receipts is attached and the manager has receipts switched on. Each half is checked as it is when used alone, and the gates that name one thing behave as before. Like every gate, it is judged when the message is queued: a message already waiting still goes if the feature or the switch is turned off afterwards, and only its producer's `dropWhen` drops it.
  
  A move that takes back another (`undo: true`) now works out of a locked state. What it empties, its `clearOnBack` stamps and the new `clears` list of further columns it names (how a hand-over taken back was paid), is open to the table's lock for that move only, and only to be emptied. A manager taking back a picked-up order used to be refused with `RECORD_LOCKED`; now the order is ready and unpaid again, its hand-over stamps are empty and its held receipt is dropped. A value sent for a column the move empties is refused with `STATE_MOVE_REFUSED` (`details.clears`). The same columns changed on their own stay locked. `clears` is allowed only on an undo, and only for columns of the table that may be empty, named once, and that no other rule writes; a states rule saved in Studio is held to the same checks. A second move between the same two states is refused when either is an undo or names `clears`, since only the first listed is ever made. In Studio, these checks apply when a save changes a table's states: a states rule saved before this release is still accepted as it is, and is held to them once it is edited. The dashboard's Undo of a hand-over that filled such a column from empty makes the move back, and is offered only to a person who may make it. A take-back whose row was moved back and on again by someone else meanwhile is refused with `WRITE_CONFLICT` to be made again, rather than leaving the row unemptied.
- 873dcfe: The online add-on and app catalogues read adminium.dev's marketplace API (`/api/v1/marketplace/add-ons` and `/apps`) instead of the static feeds the site published at each build, so a new release is offered as soon as the site has checked it. The request names this server's Adminium version and the site answers with the newest release of each item that version can install: an older server is offered an older release it can use, where it used to be told only that the newest needed an upgrade. An item whose every release needs a newer Adminium is still listed, with the version it needs. An item the site lists as coming soon shows a Coming soon badge and "Not available yet" in place of its button, and a download of one is refused with `NOT_RELEASED`. Cards show the catalogue's own icon (an app's drawing, an add-on's monogram), who publishes it, when it last changed, and which add-ons an app needs. A price in a release is refused, and one anywhere else is dropped, so none reaches a card. An item the server cannot read is skipped and named in the refresh's audit row, and the rest are still offered. A catalogue cached by 0.3.5 or earlier reads as none until the next refresh. `@adminium/manifest` exports the API's wire schema.
- 765bc4f: Adminium now has the shared core that apps for online ordering, event tickets and hotel stays are built on. An app can put a limit on what it sells (the orders in a pickup slot, the tickets of a type, a room type's nights), take an order together with its lines and price it before it is saved, move a record on its own once a time has passed, let a guest find their own orders by address or by a link of their own, send emails that list an order's rows with a QR code for each ticket, and show dashboard cards that count what is left. It is all declared in the app's manifest and checked wherever a row is written. Every released app still validates and installs on SQLite, Postgres and MySQL. What a running install will notice is listed at the end.
  
  **For app makers: the manifest.** The reference and six new app guides (orders with their lines, identity and own links, timed moves, undo of a status move, a shared menu, public pictures) cover each key. In short:
  
  - **Tables and columns.** A table's `unique` holds 1–8 sets of 2–4 columns that no two rows may share, made on install and on update. `index: true` puts a plain index on a foreign key that a limit or a total counts by. An install's check lists both (`add-unique`, `add-index`). New column rules: `lookup` (a code a guest types, such as a discount or presale code, finds its row), `normalize: "code"`, `code.renew` (a new code when a row changes hands), `copy.follow`, `perNight` (a stay's price night by night, with weekday and date adjustments), `rollup.count`, and totals that climb up to three rows high (options into a line, the line into the order). New formulas: `daysBetween` and `join`. Stamps gain `addMinutes`, `deadline` and `moment` (each with an optional `notAfter`), `on` a column's change, and `clearOnBack`.
  - **Limits.** `capacity` takes up to three rules of three kinds: `slot` (a rule with no `kind` reads as it always has), `parent` (a limit held on the row a line points at, with `window`, `perWrite`, `also`, `day`, `lockBy` and `reserved`), and `night` (rooms of a type, counted per night, with `pool`, `outOfService`, `fits`, `given`, `nights` and `arrived`). Any kind can take a `hold` that counts a row only until it runs out.
  - **Moments and states.** A moment is a time worked out from a row or a row it links to (`column`, `via`, `time`, `plus`/`minus`, fallbacks in `or`), and a time of day may be kept on the row (`time: { column }`). States gain `strict` (a ticket let in once is refused a second time), `late` (flag or refuse a move made close to a moment), `timed` (moves Adminium makes once a moment has passed, checked every minute), `effects` (a move, or a change of a link, that moves the linked row), `create.requires`, move conditions `requires.linked`, `requires.time` and `requires.setting`, `undo: true` moves, and `createIn`/`changeIn` for a parent's child rows.
  - **Public entries.** A create may carry its child rows two levels down (`children`, `agrees`, `counts`, `sumMax`, `plainText`) and may be tried without saving (`dryRun`). `expect` holds a save to the price the guest was shown, and `clientKey` makes a retried create land on the order already made. Also new: `identity` (find or make the person by the address typed), `shareLink` and `newLink` (a row's own link), `forget` ("delete my details", with `links: true` to stop their own links), `withhold` (with `unlessHolder` and `when`), `limits` on a guest's change, `unlockBy` (rows read only with a code), `pictures`, windows keyed to a moment, availability entries per limit kind (`rule`, `showLeft`, `under`), and `anonymous.perIpHour`. A token claim takes `own` and `address`.
  - **Emails and documents.** Outbox producers gain `onChange.changed`, `repeat`, `repeatBy`, `was` (`{{was.<column>}}`), `holdSeconds`, `recipient: { setting }` and `before.lead.at`. There is also `outbox.settings.replyTo`, `attach.optional` with blocks marked `withAttachment`, a rows block that lists an order's lines, `{{<link>.<column>.qr}}` and `.grouped` on code columns. Documents gain a nightly source, `collections`, `where`/`unless` on a collection and `form: "grouped"`, and add-on renderers get a `qr` slot type (`documentQrValueSchema` in `@adminium/add-on-contracts`).
  - **Roles, shared tables, sample data.** `roles[].limits[table].readable` limits what a role reads of a table, and `writable` is now optional. `shape: "menu@1"` lets two apps use one table; uninstalling either names the other and hands its rules over, and `SHAPE_IN_USE` refuses an update that would drop a shape the other app still uses. Sample data gains `weekAnchor` with `@week`, `@byStay`, `@slot` and `skipWhenShared`.
  - **Cards.** Filter groups (`or`/`and`, two deep, 16 conditions) and `day: "today" | "today±n" | "YYYY-MM-DD"`. Rankings with two or more figures answer paired bars (`values`, `aggregates`), and a ranking's `orderBy` can name a figure, the group or a column of the linked row. There are capacity KPIs (`taken`, `held`, `left`, `size`, `occupancy`, `earnings`), a list's `counts` with a `capacity-bar` cell ("N over" when over-sold), an `hour-of-day` bucket, `mini-table.secondary`, and nine new KPI icons. `subtitles`, `metricLabels`, `emptyState.titles`/`bodies` and `series[].labels` translate like `titles`, and an install checks a card's filters as every read does.
  
  **The public API and `@adminiumjs/public-client`.** `POST /api/v1/public/records/:ref` takes `children`, `expect` and, on an entry that keeps one, a retry key in its `clientKey` column (22–64 letters, digits, `-` or `_`); the reply carries `children` and `replayed`. Also new: `POST /public/records/:ref/dry-run` and `/:ref/:id/dry-run`, `POST /public/records/:ref/:id/new-link` (a verified sign-in, 5 a day per row), `POST /public/session/revoke-all` (sign out everywhere), `DELETE /public/account` (delete my details), the picture route, and availability per limit kind. New codes: `PUBLIC_SOLD_OUT`, `PUBLIC_NO_ROOM` (`night`), `PUBLIC_TOO_EARLY` (`at`, `from`) and `PUBLIC_PRICE_CHANGED` (`total`, and `lines` on a create). A refusal about a child row names it by `child`, `index` and `path`. A code a guest types travels in the `x-adminium-code` header, and a session ended from elsewhere is told once by `x-adminium-session-ended` (`elsewhere` or `forgotten`). The client adds `createTree`, `quote`, `quoteChange` (`{ data, exact, nights, children }`), `slotDays`, `parentAvailability`, `nightAvailability`, `newLink`, `signOutEverywhere`, `forgetMe`, `sessionEnded`, `adoptSession`, `now()`, the `session`, `onSessionChange` and `onSessionEnded` options, `newClientKey()`, `pictureUrl()`, and a `./qr` entry that draws a code as SVG.
  
  **Staff routes and the dashboard.** New data routes: `POST /api/v1/data/:connectionId/:table/dry-run` and `/:recordId/dry-run` (a create or change quote that takes no lock and keeps nothing; each night carries `base`), `GET …/capacity-counts` (`under=<column>&value=<v>`, or `ids=`), `GET …/:recordId/nightly` and `POST …/person` (the desk's find or add person). Creates and changes take `expect` (409 `PRICE_CHANGED`, with `column` and `total`), `clientKey` (answers `replayed: true`), `occurredAt` (a device's own time for a write sent late: at most six hours back and a minute ahead, kept in the audit row), and a PATCH takes `from`, the state the writer saw. New staff codes: `STATE_UNCHANGED`, `STATE_TOO_LATE`, `WRITE_WINDOW_CLOSED`, `FOLLOW_TOO_MANY`, `NIGHTLY_RATE_UNREADABLE`, the `CAPACITY_*` reasons on `VALIDATION_FAILED`, `UNIQUE_VIOLATION.details.columns`, and `COLUMN_FORBIDDEN` with `reason: "read-limit"`. The new Error codes page lists them all. A read limit holds on every staff read: lists, exports, search, cards, documents, the audit log, files and live updates. In the dashboard a record says when it will move on its own, and to what. The install wizard offers a menu another app already keeps, the page builder warns before it drops a card's day, counts or capacity binding, and every chart and map card has a **Show data** button that swaps the chart for a table of its figures (and a table screen readers read). The words of widgets and templates now load just after boot, which makes the dashboard's first download about 18 KB (gzip) smaller. Every new screen and message is in all eight languages.
  
  **Changes a running install will notice**
  
  - **Upgrading is one way.** Two meta migrations run on the first start: `0045_app_table_shapes` records the shape of each app table (and fills it in for apps installed before, so a Point of Sale menu is found by the next app that shares it) and `0046_public_sessions_ended` keeps why a guest's session ended. Once they have run, 0.3.4 refuses to start on that meta store ("migrated by a newer Adminium"). Going back means restoring the backup taken before the upgrade, so take one. Adminium snapshots only an embedded SQLite meta store for you: on Postgres or MySQL, run `pg_dump` or `mysqldump` of the meta database before you start this version.
  - **Deploy every server at once.** A slot limit now locks a whole venue day, not one slot, under a new lock name, so while servers of both versions run a slot can be oversold. An older server still running also drops an email's Reply-To, fails a template that reads `{{was.*}}` ("nothing fills"; set the message back to `queued` once every server is upgraded), and does not know a role's read limit. Emails with a QR code are queued in a newer form that an older worker dead-letters; every other email stays in the form both versions deliver.
  - **A lost race answers 409 `PUBLIC_SLOT_BUSY`.** A public write that lost to another writer at the same instant (the next number of a series, two writers on one row, a deadlock) used to answer 400 `PUBLIC_WRITE_REFUSED`; send it again. A public batch whose row is refused answers 400 `PUBLIC_WRITE_REFUSED` rather than 503. `PUBLIC_TOO_LATE` now reads "It is too late to make this change online."
  - **Lock waits end.** On Postgres, a write waiting for a slot's or a booking day's lock gives up after 10 seconds with 409 `CAPACITY_BUSY` or `BOOKING_BUSY`, as on MySQL. It used to wait as long as it took.
  - **`?code=` is refused.** A public list or availability read with `?code=` answers 400 `PUBLIC_QUERY_REFUSED`; a list used to ignore it. On Point of Sale's table availability, the new availability parameters are refused after the key is checked, so a bad key with one of them now answers 401.
  - **Point of Sale's slot limit.** A status step on a slot that is already over a lowered limit now goes through, and so does a bulk cancel. Everything else is judged as in 0.3.4.
  - **Creates nobody signed in for** through an entry with `anonymous` caps are also limited to 60 an hour from one visitor (409 `PUBLIC_LIMIT_REACHED`), and a per-address cap counts `ana+1@…` and Gmail's dotted spellings as one mailbox.
  - **Database details stay out of refusals.** On the staff data routes `UNIQUE_VIOLATION.details.detail` is always `null`: on Postgres it spelled out the other row's values, masked ones included. `constraint` stays.
  - **A child row under a locked parent** (Client Portal, Invoices) is refused with "…can be added only while…" when it is new, and `RECORD_LOCKED` carries `on: "create" | "change"`. The code and status are unchanged.
  - **A records-page save that changes a state** sends the state the form loaded. A row another screen has moved since is refused `STATE_MOVE_REFUSED`, where before it moved from wherever it was.
  - **`POST /exports` with an API key** answers 403 `FORBIDDEN`, not 500: an export belongs to a person.
  - **`GET /public/config`** answers `now`, the server's clock, and is never cached (`cache-control: no-store`).
  - **Three new reply fields.** `GET /bootstrap` answers `hasConnections`, true once any database is connected, so an empty home says there are no pages yet rather than asking for a database. A connection's schema lists each table's limits in `capacityRules`, each with its kind. In `GET /public/config`, an availability entry over a limit says which kind it answers in `capacity` (`slot`, `parent` or `night`); an app installed before this version answers without it until the app is next updated, and an update to the same version will do.
  - **Live updates follow role changes at once.** Each live update of a table is checked against the subscriber's roles when it is sent, so a role taken away holds from the next update. Card answers are also cached per venue day, so "today" moves at the venue's midnight.
  - **Grants for a least-privilege Postgres role.** A limit now reads the app's settings row whole (`SELECT *`), so a role granted only some of its columns needs `SELECT` on the whole table. The rows a limit counts from (ticket types, room types, a slot limit's hours) are read whole too. A total that climbs writes its parents' columns, and needs `UPDATE` on them: a write the role cannot finish is refused 403 `READ_ONLY_MODE` with `details.reason: "privileges"` before its first statement.
  - **Stricter manifest check.** An entry anyone may call cannot select a column marked personal, or read as personal by its name (say `personal: false` on one that is not). A copy, a stamp's copy or a formula that reads such a column lands it only in a column kept the same way, as the install already required: the check used to pass it, and the install then skipped the rule. Every released app passes.
  - **Packaging.** The npm package grows from about 19.3 MB to 20.2 MB. The server has a new runtime dependency, `qr`, and `@adminiumjs/public-client`, which had none, takes it for its new `./qr` entry; a page that does not import `./qr` bundles nothing more. Three dependencies move up a major version: nodemailer 10, intl-messageformat 12, and Electron 44 in the desktop app.
  - **Fixes.**
    - Installing an app that renames one of your tables out of its way no longer points the app's new links at your renamed table: Online Ordering over a Northwind-shaped database failed on Postgres and MySQL and was half-installed on SQLite.
    - A code rule on a column whose name reads as a secret (`link_token`) now makes its code. No released app is affected.
    - A formula, a copy or a stamp's copy into a column marked personal, reading personal data, is now written on install and on update. It was skipped when the column's own mark came after it, so the column stayed empty (a joined guest name, say). No released app is affected.
    - On SQLite a total over child rows is added up exactly: 1.500 × 0.33 now totals 0.50, as on Postgres and MySQL. A stored total is set right the next time one of its rows changes.
    - On Postgres an empty figure ranks last in a chart, as on MySQL and SQLite; it used to rank first. A ranking's `orderBy` now sets the main order; before, it only broke ties.
    - On MySQL and SQLite, hour and day buckets on the venue's clock stay right across a daylight-saving change.
    - Renaming a table in Studio carries the new name into the dashboard cards that read it.
    - A labelled KPI card at the default size keeps its value inside the card.
    - A board card with an empty `format.locale` no longer crashes, and an impossible `format.referenceTime` is refused instead.
- f8fd136: Public API: a name or note sent to a public form may no longer hold a web address. A column an entry lists under `anonymous.plainText` (a stranger's name on a booking, an order or an enquiry) already refused digits, `@`, `/`, `://` and `www.`; it is now judged by the same rule as a line's note and a change through a guest's own link, which also refuses a dotted word ending in a known web ending, so `refund-desk.com Smith` is refused where it used to pass and be printed in the venue's own confirmation email. The rule refuses web and email addresses in their common forms, not every way of writing one: the endings it knows are a list, now widened with the ones a venue or shop is often called by (`.cafe`, `.restaurant`, `.hotel`, `.clinic`, `.menu`, `.events` and more) and common ones in other scripts (`.中国`, `.москва`). An ending is read as a reader sees it, so fullwidth letters, an accent or an invisible mark on it, or a hyphen after it no longer slip past; this applies to a line's note and to a guest's change too. Initials before a surname pass ("W.Hu", "K.Y.Ng", "M.De Vries"), except before an ending an address is always read in (`X.Com`, `J.Co`); a word joined to another by a dot with no space ("Wong.Ng", "Birthday.Gift wrap") can still be refused. Such a column is now judged on every write of it: a create signed in or not (including a name the person's account fills in), and any change of the row that writes it, through its own link, a signed-in person's rows or a batch. A person's own column that such a create fills it from (an account's name copied into an order's buyer name) is judged the same way when the person changes it on their account, so a name the order would refuse is refused where the person can fix it. The refusal is unchanged, `400` `PUBLIC_WRITE_REFUSED` with `params.column` (and `params.index` in a batch), and its message now says "no web or email address". Clinic Desk 0.2.1 (a first visit's name, a registration's name) and Client Portal 0.2.1 (an enquiry's name) refuse such names where they took them before; no released app's change, signed-in create or account fills or writes such a column, so nothing else changes for them. A batch of creates through an endpoint that holds a column to plain text now judges each row the same way.
- 7775af3: A guest can ask for a confirmation email again from the row's own link. An app puts `newLink` on a row's own-link entry. It names another link of the same row (such as the link in a "Confirm your order" email), the outbox message that carries it, and `when`, the conditions the row must meet. `when` is required here. `POST /public/records/{ref}/{id}/new-link` then makes that link again, so the old one stops opening anything, and the link the guest asked from keeps working. The email follows the message's own producer: it goes where that producer sends it, read from the row and never to an address in the request, and only while the producer's gate is open. The app may not let a guest change that address.
  
  The new code and its email are saved together. When the email cannot be queued, nothing changes and the old link still works. Asks are limited to 5 a day per row and 5 a day per mailbox across the table, and one a minute per row. An ask over a limit, while the row does not meet `when`, or while that link is stopped is refused with `409`, and nothing is sent or counted. A message that waits for a person's approval, or whose producer repeats by another column, cannot be sent from a link. `when` and the gate also apply to the signed-in "Make a new link".

## 0.3.5

### Patch Changes

- 092fad5: Two new environment variables size Adminium's database pools. `ADMINIUM_META_POOL_MAX` sets how many connections a Postgres or MySQL meta store's pool may open (10 until now, and still by default). `ADMINIUM_SOURCE_POOL_MAX` sets the size of every pool Adminium opens against a source database — the long-lived one pages and the API use, and the short-lived ones that read the schema and collect statistics — which together could reach 25 connections to one database. A source behind a pooler or an SSH tunnel, a managed database with a small connection limit, or a role with a `CONNECTION LIMIT` could not be kept inside its limit before: a pool larger than the limit has its extra connections refused, not queued, and the page that needed one failed. Both take a whole number from 1 to 100; unset, nothing changes. The environment variables page explains how to choose them.
- 6cabc6c: The PostgreSQL connection guide explains how to reach a database through an SSH tunnel: the `ssh -N -L` command, a key that can open that one forward and nothing else, and why the npm CLI (`npx @adminiumjs/adminium`) can use the tunnel's `127.0.0.1` while the Docker image, which runs with `NODE_ENV=production` and refuses loopback sources, needs the host's address instead. The read-write role recipe is now the recommended least-privilege role: it explains `ALTER DEFAULT PRIVILEGES FOR ROLE` for tables created by a migration role, how tables granted `SELECT` only and columns granted one by one appear in Adminium, and that the `GRANT CREATE ON DATABASE` workaround for older releases can be revoked.

## 0.3.4

## 0.3.3

## 0.3.2

## 0.3.1

### Patch Changes

- 71d90e0: The manifest reference covers formulas, numbers without gaps, states, tables built on an add-on's shape, add-ons an app needs, documents, held outbox messages and the new public access claims, and a guide walks through an app built on the Invoices & Receipts add-on.

## 0.3.0

### Patch Changes

- ae41762: **A public API documentation page at `/api-docs`, switched on from Workspace settings.**
  
  Workspace settings gains a **Public API** card for holders of `api-keys.manage`, with two
  switches that apply the moment you click them:
  
  - **Public API** turns the public API on or off. It moved here from the old public API page.
  - **API documentation page** publishes `/api-docs`. It is off by default and does not travel in
    a config bundle.
  
  If `ADMINIUM_PUBLIC_API_ORIGINS` is not set, the card says so and how to fix it.
  `GET/PUT /api/v1/public-api` report and accept `docsEnabled`, and a PUT may change either
  switch on its own.
  
  `/api-docs` works without signing in. It lists only endpoints that a live key can call, with
  the methods keys were granted, and for each one its path, auth level, limits and column
  names and types. It never shows a table name, a filter, a row count or a key. While the page is
  off, the page and `GET /api/v1/api-docs` answer the ordinary not-found response. On a domain
  mapped to a hosted app they are not served at all.
  
  The page has a playground. Paste a browser key and it sends a real request with that key only.
  The key is never stored, never put in a URL or code sample, and your session cookie is not
  sent. The page shows the real status, the time taken and the response body. Code samples in
  cURL, JavaScript (`@adminiumjs/public-client`) and Python use the real paths and headers.
- ae41762: **The old API keys page at `/api-keys` is gone.** Role-bound keys (`adm_sk_…`) still work and can
  still be created and revoked through `/api/v1/api-keys`. There is no page for them now.
  _Guides → Public API → Endpoints and keys_ shows how to create one with `curl`. The sidebar no
  longer has an "API keys" row. Keys for your own pages are under Workspace settings → API keys.
- c451e7d: **A page assistant that drafts in the page's own format, and never saves.**
  
  The pages that build documents — Email templates and Report builder — gain an
  **Ask** button in the header. It opens an assistant
  that already knows what that page holds: its documents, the format they are
  written in, your branding, and the tables your role can read. Describe what you
  need and it drafts it, showing its work: every tool it ran, every table it
  touched, and what the draft would be.
  
  **It never writes.** The model's last move is a draft. Every button that would
  change something is locked until you turn actions on for that session, needs the
  same permission the page's own Save needs, and asks once more before it runs.
  What it saves is a draft — an email template disabled, a report with status
  `draft` — and every write leaves an audit row naming the session that proposed
  it.
  
  **Reading rows is opt-in.** By default it works from your documents and schema
  alone. An administrator can let it read rows your role can read — masked, at
  most 50 per request, and listed under *Sources read* on every result. That
  switch is not carried by an exported bundle: importing somebody else's
  configuration can never turn it on for you.
  
  The permission is seeded to Super Admin and Admin only, and a role that may
  draft but not save is the ordinary case: it can look, draft, preview, and put a
  draft straight onto an editor's screen, with the writing buttons locked and a
  sentence saying why.
  
  Settings → AI names the assistant and holds the row-data switch. It needs the
  same AI provider schema enrichment uses; there is no copy-paste path here,
  because a conversation is many round trips.
- ae41762: **Public API keys can be made from endpoints instead of a hand-written scope.**
  
  Every table and view of a connection now has a generated public endpoint:
  its columns (none marked secret or personal data), its filters, page size,
  order, rate limit and response shape, and the methods its source supports.
  An operator can store an edited endpoint or a new custom one, and a key can
  be given several endpoints with different methods on each. Adminium writes the
  key's scope from those grants.
  
  New admin routes, all behind the API-keys permission:
  
  - `GET /api/v1/public-endpoints?connectionId=` lists the endpoints, the
    source tables and their columns, and any table without a generated endpoint
    with the reason.
  - `POST /api/v1/public-endpoints/check` compiles a definition without saving
    it. It reports every issue, the live keys a save would break, and the
    browser keys that would gain columns, methods or rows.
  - `PUT /api/v1/public-endpoints/:connectionId/:ref` saves an endpoint and
    rewrites the scope of every live key that uses it in the same step. A save
    that would break one of those keys is refused, and the reply names the key.
  - `POST …/:ref/rename` and `DELETE …/:ref` are refused while a live key uses
    the endpoint. Deleting a generated endpoint switches it off instead of
    removing it, so its default does not come back.
  - `POST /api/v1/public-keys` also accepts `connectionId` with `access` (the
    endpoints and methods), next to the existing `scopeId`.
  
  `GET /api/v1/public-keys` now returns each key's connection, kind, what it can
  call on each endpoint (and any method the endpoint no longer offers), and any
  issue that stops the key from working today.
  
  A key's derived scope is not listed by `GET /api/v1/public-scopes` and cannot
  be edited, deleted or reused by another key.
  
  Scopes also gain a default page size (`defaultLimit`), a default order
  (`defaultOrder`), a per-resource rate (`rate`) and a list response shape
  (`response`), and the `replace`, `delete` and `batch` actions. All are
  optional; a scope written before this change behaves as it did. The routes
  that serve the three new actions come in a later release.
  `GET /public/config` reports each resource's response shape.
  
  With more than one server process, a revoke, rotate, key create or endpoint
  save now reaches the other processes within 5 seconds (it was 30).
- ae41762: **The public API gains one-row reads, PUT, DELETE and BATCH, per-endpoint rate limits, list shapes, request counts and server keys.**
  
  New public routes, each allowed only when the key was granted that method on the endpoint:
  
  - `GET /public/records/:ref/:id` reads one row. It returns the same columns as the list and
    hides the same personal data. A row that doesn't exist and a row outside the key's scope both
    answer the same 404.
  - `PUT /public/records/:ref/:id` replaces a row. The body must include every column the key may
    write. The scope is part of the UPDATE statement itself.
  - `DELETE /public/records/:ref/:id` deletes a row. The scope is part of the DELETE statement
    itself. A row outside the scope answers 404 and is not deleted. When the database refuses a
    delete because of a foreign key, the caller gets one refusal that names nothing. Each delete
    writes an audit row showing the removed row, with personal data masked.
  - `POST /public/records/:ref/batch` takes 1 to 500 rows in one transaction, and either all of
    them are written or none are.
    - A row without its primary key is inserted, and the server chooses the key.
    - A row with its primary key updates that row, and the key must also hold PATCH.
    - If any keyed row is missing or outside the scope, the whole batch is refused, without saying
      which case it was.
  
  An endpoint's own rate limit now replaces its class limit. For browser keys it counts per
  visitor, and for server keys it counts across the whole key. A batch uses up one request per row.
  A request too large to ever fit is refused with 400 rather than 429. Scopes written before this
  change keep the limits they had.
  
  An address whose keys keep failing to match is refused after 30 failures a minute, before the
  server looks the key up.
  
  A list can be returned wrapped (as before), as a bare array with the next cursor in
  `X-Next-Cursor`, or as exactly one row. `Retry-After` and `X-Next-Cursor` can now be read by
  pages on other origins.
  
  "Requests · 24h" is counted per key, endpoint and hour. The counts are written every minute and
  when the server shuts down, and kept for `retention.publicRequestStatsDays`. The new admin route
  `GET /api/v1/public-api/stats` returns the total.
  
  **Server keys** (`adm_srv_`) work without an `Origin` header. They are refused when a request
  comes from a browser, are shown only once, and cannot be revealed. Rotating one gives another
  server key. Only a server key can be granted a service-role endpoint. A hosted app is never
  given a server key.

## 0.3.0-rc.4

## 0.3.0-rc.3

### Patch Changes

- ae41762: **A public API documentation page at `/api-docs`, switched on from Workspace settings.**
  
  Workspace settings gains a **Public API** card for holders of `api-keys.manage`, with two
  switches that apply the moment you click them:
  
  - **Public API** turns the public API on or off. It moved here from the old public API page.
  - **API documentation page** publishes `/api-docs`. It is off by default and does not travel in
    a config bundle.
  
  If `ADMINIUM_PUBLIC_API_ORIGINS` is not set, the card says so and how to fix it.
  `GET/PUT /api/v1/public-api` report and accept `docsEnabled`, and a PUT may change either
  switch on its own.
  
  `/api-docs` works without signing in. It lists only endpoints that a live key can call, with
  the methods keys were granted, and for each one its path, auth level, limits and column
  names and types. It never shows a table name, a filter, a row count or a key. While the page is
  off, the page and `GET /api/v1/api-docs` answer the ordinary not-found response. On a domain
  mapped to a hosted app they are not served at all.
  
  The page has a playground. Paste a browser key and it sends a real request with that key only.
  The key is never stored, never put in a URL or code sample, and your session cookie is not
  sent. The page shows the real status, the time taken and the response body. Code samples in
  cURL, JavaScript (`@adminiumjs/public-client`) and Python use the real paths and headers.
- ae41762: **The old API keys page at `/api-keys` is gone.** Role-bound keys (`adm_sk_…`) still work and can
  still be created and revoked through `/api/v1/api-keys`. There is no page for them now.
  _Guides → Public API → Endpoints and keys_ shows how to create one with `curl`. The sidebar no
  longer has an "API keys" row. Keys for your own pages are under Workspace settings → API keys.
- ae41762: **Public API keys can be made from endpoints instead of a hand-written scope.**
  
  Every table and view of a connection now has a generated public endpoint:
  its columns (none marked secret or personal data), its filters, page size,
  order, rate limit and response shape, and the methods its source supports.
  An operator can store an edited endpoint or a new custom one, and a key can
  be given several endpoints with different methods on each. Adminium writes the
  key's scope from those grants.
  
  New admin routes, all behind the API-keys permission:
  
  - `GET /api/v1/public-endpoints?connectionId=` lists the endpoints, the
    source tables and their columns, and any table without a generated endpoint
    with the reason.
  - `POST /api/v1/public-endpoints/check` compiles a definition without saving
    it. It reports every issue, the live keys a save would break, and the
    browser keys that would gain columns, methods or rows.
  - `PUT /api/v1/public-endpoints/:connectionId/:ref` saves an endpoint and
    rewrites the scope of every live key that uses it in the same step. A save
    that would break one of those keys is refused, and the reply names the key.
  - `POST …/:ref/rename` and `DELETE …/:ref` are refused while a live key uses
    the endpoint. Deleting a generated endpoint switches it off instead of
    removing it, so its default does not come back.
  - `POST /api/v1/public-keys` also accepts `connectionId` with `access` (the
    endpoints and methods), next to the existing `scopeId`.
  
  `GET /api/v1/public-keys` now returns each key's connection, kind, what it can
  call on each endpoint (and any method the endpoint no longer offers), and any
  issue that stops the key from working today.
  
  A key's derived scope is not listed by `GET /api/v1/public-scopes` and cannot
  be edited, deleted or reused by another key.
  
  Scopes also gain a default page size (`defaultLimit`), a default order
  (`defaultOrder`), a per-resource rate (`rate`) and a list response shape
  (`response`), and the `replace`, `delete` and `batch` actions. All are
  optional; a scope written before this change behaves as it did. The routes
  that serve the three new actions come in a later release.
  `GET /public/config` reports each resource's response shape.
  
  With more than one server process, a revoke, rotate, key create or endpoint
  save now reaches the other processes within 5 seconds (it was 30).
- ae41762: **The public API gains one-row reads, PUT, DELETE and BATCH, per-endpoint rate limits, list shapes, request counts and server keys.**
  
  New public routes, each allowed only when the key was granted that method on the endpoint:
  
  - `GET /public/records/:ref/:id` reads one row. It returns the same columns as the list and
    hides the same personal data. A row that doesn't exist and a row outside the key's scope both
    answer the same 404.
  - `PUT /public/records/:ref/:id` replaces a row. The body must include every column the key may
    write. The scope is part of the UPDATE statement itself.
  - `DELETE /public/records/:ref/:id` deletes a row. The scope is part of the DELETE statement
    itself. A row outside the scope answers 404 and is not deleted. When the database refuses a
    delete because of a foreign key, the caller gets one refusal that names nothing. Each delete
    writes an audit row showing the removed row, with personal data masked.
  - `POST /public/records/:ref/batch` takes 1 to 500 rows in one transaction, and either all of
    them are written or none are.
    - A row without its primary key is inserted, and the server chooses the key.
    - A row with its primary key updates that row, and the key must also hold PATCH.
    - If any keyed row is missing or outside the scope, the whole batch is refused, without saying
      which case it was.
  
  An endpoint's own rate limit now replaces its class limit. For browser keys it counts per
  visitor, and for server keys it counts across the whole key. A batch uses up one request per row.
  A request too large to ever fit is refused with 400 rather than 429. Scopes written before this
  change keep the limits they had.
  
  An address whose keys keep failing to match is refused after 30 failures a minute, before the
  server looks the key up.
  
  A list can be returned wrapped (as before), as a bare array with the next cursor in
  `X-Next-Cursor`, or as exactly one row. `Retry-After` and `X-Next-Cursor` can now be read by
  pages on other origins.
  
  "Requests · 24h" is counted per key, endpoint and hour. The counts are written every minute and
  when the server shuts down, and kept for `retention.publicRequestStatsDays`. The new admin route
  `GET /api/v1/public-api/stats` returns the total.
  
  **Server keys** (`adm_srv_`) work without an `Origin` header. They are refused when a request
  comes from a browser, are shown only once, and cannot be revealed. Rotating one gives another
  server key. Only a server key can be granted a service-role endpoint. A hosted app is never
  given a server key.

## 0.3.0-rc.2

## 0.3.0-rc.1

## 0.3.0-rc.0

### Patch Changes

- c451e7d: **A page assistant that drafts in the page's own format, and never saves.**
  
  The pages that build documents — Email templates and Report builder — gain an
  **Ask** button in the header. It opens an assistant
  that already knows what that page holds: its documents, the format they are
  written in, your branding, and the tables your role can read. Describe what you
  need and it drafts it, showing its work: every tool it ran, every table it
  touched, and what the draft would be.
  
  **It never writes.** The model's last move is a draft. Every button that would
  change something is locked until you turn actions on for that session, needs the
  same permission the page's own Save needs, and asks once more before it runs.
  What it saves is a draft — an email template disabled, a report with status
  `draft` — and every write leaves an audit row naming the session that proposed
  it.
  
  **Reading rows is opt-in.** By default it works from your documents and schema
  alone. An administrator can let it read rows your role can read — masked, at
  most 50 per request, and listed under *Sources read* on every result. That
  switch is not carried by an exported bundle: importing somebody else's
  configuration can never turn it on for you.
  
  The permission is seeded to Super Admin and Admin only, and a role that may
  draft but not save is the ordinary case: it can look, draft, preview, and put a
  draft straight onto an editor's screen, with the writing buttons locked and a
  sentence saying why.
  
  Settings → AI names the assistant and holds the row-data switch. It needs the
  same AI provider schema enrichment uses; there is no copy-paste path here,
  because a conversation is many round trips.

## 0.2.9

## 0.2.8

## 0.2.7

## 0.2.6

## 0.2.5

## 0.2.4

### Patch Changes

- a44a0ff: The ghcr image and the desktop build now carry the six first-party add-ons as
  a pre-verified bundled set.
  
  The boot seed has existed since the store landed, but nothing ever put a bundle
  where it looks — every image and installer shipped an empty Add-ons page and
  called the air-gap story done. Now a release script
  (`scripts/release/fetch-add-ons-bundle.mjs`) downloads the six tarballs at build
  time against exact version + sha512 pins (`scripts/release/add-ons-bundle.json`,
  copied from the release ledger — never `latest`, no redirects, timing-safe
  digest comparison, refusal on any unpinnable entry), and writes the flat
  `<key>-<version>.tgz` + `.tgz.integrity` layout the seed reads. The Docker build
  parks it at `/app/add-ons-bundle`, which the runtime stage's CWD makes the
  server's own default; desktop-release.yml parks it in `resources/add-ons-bundle`
  next to the demo seed.
  
  The desktop shell now closes the loop in both directions: `buildServerEnv`
  points `ADMINIUM_BUNDLED_ADD_ONS` at the packaged directory (only when it
  actually exists — dev checkouts ship no bundle), and the variable joins
  `STRIPPED_INHERITED_ENV_KEYS`, because it names a directory the server installs
  packages FROM, hashes and all — an inherited value was a whole package set
  chosen by whoever can set an environment variable.
  
  Seeding stays copy-if-absent with every hash re-verified on the way in, so the
  build-time verification is the first check, not the only one. A new
  self-hosting docs page (Installing add-ons) states the rest of the story
  plainly: the bundled set browses with zero network, the online catalog is a
  default-off opt-in that contacts exactly two hosts and discloses the
  deployment's IP and exact package@version to npm, and air-gapped installs
  sideload with a hash from the release ledger.

## 0.2.3

## 0.2.2

### Patch Changes

- docs: correct four claims the code does not support
  
  - **Desktop.** `Settings → Desktop` renders exactly three cards (Sign-in,
    Share on local network, App permissions). The install page's update-mode
    table and the backups page's "change the depth or turn it off in Settings →
    Desktop" both pointed at controls that have never existed. Both settings are
    real — `updates.mode` and `autoBackup.{enabled,keep}` in `config.json` — so
    the pages now say where they actually live, that the file is read once at
    launch, and which read-only surfaces (Help → About, Help → Check for
    Updates…) exist instead. Also records how the updater resolves its release
    (the releases list, filtered to `desktop-v*`, never GitHub's repository-wide
    "latest" pointer), the auto-backup schedule, and that `export-zip` is
    portability rather than a backup.
  - **`anatomy/index.md`.** "Nothing in the repository sends mail" was false end to
    end: `email.smtp` drives a real nodemailer transport, `email.send` is a
    registered job kind, and password resets, invitations, notifications and the
    template test-send all queue through it. Rewritten to name the absences that are
    real — no provider adapters, no `/settings/email` screen, no outbox table — and
    to correct `smtpConfigured` from "the whole of it" to the read-only consequence
    it is.
  - **`anatomy/packages.md`.** Every row of the per-package table recomputed
    under the convention the page states; 13 of 15 were wrong, several by a whole
    package's worth of files. The page now prints the commands that produce the
    figures and says plainly that nothing in CI holds them.
  - **The axe baseline count.** Dropped rather than refreshed. It is a debt
    counter with no CI tie — the quoted 162 had drifted well past the file — so
    the note points at `packages/ui/a11y-baseline.json` instead.

## 0.2.1

## 0.2.0

## 0.1.0

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
